// core/248-effect-instances.js — 效果卡实例容器 + 每回合重挂驱动（已生效效果不随技能卡归还变孤儿）
// 预估字节数：约 7.5 KB
// V1.0.0 | 2026-12-25 技能交互骨架第 1 期
export const VER = 'core/248-effect-instances.js V1.0.0';
//
// 为什么要有独立一层「效果卡实例」：
//   技能卡是「谁还能放什么」（持有者）；效果卡实例是「已经落在谁身上、还要活几回合」（载体）。
//   例：彭莹玉的女装（落在某单位身上倒数几回合、增伤、改打队友）、庄铮断锤形态（n/m 成长与每回合耗血）、
//   范遥潜伏（挂着潜伏、累计血仇、到点现身）。它们必须脱离「当前技能持有者」独立存活——
//   空智偷学到期后效果照常走完自身寿命；效果也不会因为技能卡不在了变成没人清理的孤儿。
//
// 结构：unit.state._effects = [{ kind, owner, label, rounds, ...负载 }]（BATTLE schema ARRAY）；
//   行为注册：registerEffectBehavior(kind, { mount(ctx), mountGlobal(env) })；
//   每回合 installAbilityCardsForRound 前后调 mountEffectInstancesForRound 扫描存活单位的实例并重挂行为。
//   挂载带本回合去重令牌（同一实例一回合只挂一次）；效果行为里 register 的钩子也走 247 出招账本。

import { noteEffect, runAbilityTrigger } from './247-ability-context.js';
import { eventBus } from '../infra/101-event-bus.js';

// ═══════════════════════════════════════════════════════════
// 一、效果行为注册表
// ═══════════════════════════════════════════════════════════
const _behaviors = new Map();

export function registerEffectBehavior(kind, behavior) {
    if (!kind) throw new Error('[248] registerEffectBehavior: kind 必填');
    _behaviors.set(kind, behavior || {});
    return behavior;
}
export function getEffectBehavior(kind) { return _behaviors.get(kind) || null; }

// ═══════════════════════════════════════════════════════════
// 二、实例读写查询（核心 render / 模块统一走这里，不直读历史私有字段）
// ═══════════════════════════════════════════════════════════
export function getEffectInstances(unit) {
    return (unit && unit.state && Array.isArray(unit.state._effects)) ? unit.state._effects : [];
}
export function getEffectInstance(unit, kind) {
    const list = getEffectInstances(unit);
    for (const e of list) if (e && e.kind === kind) return e;
    return null;
}
/** 是否有某效果；opts.live=true 要求 rounds 为空或 >0（已倒数到 0 的不算） */
export function hasEffectInstance(unit, kind, opts) {
    const e = getEffectInstance(unit, kind);
    if (!e) return false;
    if (opts && opts.live && typeof e.rounds === 'number' && e.rounds <= 0) return false;
    return true;
}

/** 新增或合并一份效果实例 */
export function addEffectInstance(unit, kind, data) {
    if (!unit || !unit.state) return null;
    if (!Array.isArray(unit.state._effects)) unit.state._effects = [];
    let inst = unit.state._effects.find(e => e && e.kind === kind);
    if (inst) {
        Object.assign(inst, data || {});
    } else {
        inst = Object.assign({ kind, owner: '', label: '' }, data || {});
        unit.state._effects.push(inst);
    }
    noteEffect('effect', { targetUid: unit.uid, targetName: unit.name, effectKind: kind });
    return inst;
}

/** 局部更新实例；有字段真变了才记一笔 */
export function updateEffectInstance(unit, kind, patch) {
    const inst = getEffectInstance(unit, kind);
    if (!inst || !patch) return null;
    let changed = false;
    for (const k of Object.keys(patch)) {
        if (inst[k] !== patch[k]) { inst[k] = patch[k]; changed = true; }
    }
    if (changed) noteEffect('effect', { targetUid: unit.uid, targetName: unit.name, effectKind: kind });
    return inst;
}

export function removeEffectInstance(unit, kind) {
    if (!unit || !unit.state || !Array.isArray(unit.state._effects)) return false;
    const before = unit.state._effects.length;
    unit.state._effects = unit.state._effects.filter(e => !(e && e.kind === kind));
    if (unit.state._effects.length !== before) {
        noteEffect('effect', { targetUid: unit.uid, targetName: unit.name, effectKind: kind, removed: true });
        return true;
    }
    return false;
}

// ═══════════════════════════════════════════════════════════
// 三、每回合重挂驱动
// ═══════════════════════════════════════════════════════════
const _mountedThisRound = new Set();

export function resetEffectMountRound() { _mountedThisRound.clear(); }

/**
 * 扫描全部存活单位的 _effects，按 kind 调行为注册的 mount / mountGlobal。
 * 同一实例（uid + kind）一回合只挂一次，可安全调用多次（技能卡安装前一次、onInstall 后再一次）。
 */
export function mountEffectInstancesForRound(bus, A, B, log) {
    const b = bus || eventBus;
    const all = [...(A || []), ...(B || [])].filter(u => u && u.alive);
    const byKind = new Map();
    for (const u of all) {
        for (const inst of getEffectInstances(u)) {
            if (!inst || !inst.kind) continue;
            const token = `${u.uid}:${inst.kind}`;
            if (_mountedThisRound.has(token)) continue;
            _mountedThisRound.add(token);
            if (!byKind.has(inst.kind)) byKind.set(inst.kind, []);
            byKind.get(inst.kind).push({ unit: u, inst });
        }
    }
    for (const [kind, list] of byKind) {
        const beh = _behaviors.get(kind);
        if (!beh) continue;
        if (typeof beh.mount === 'function') {
            for (const entry of list) _mountOne(beh, kind, entry, A, B, log, b);
        }
        if (typeof beh.mountGlobal === 'function') {
            beh.mountGlobal({
                kind, instances: list, A, B, log,
                on: (when, priority, handler, key) => {
                    b.on(when, priority, handler, key || `effect:${kind}#global:${when}`);
                }
            });
        }
    }
}

function _mountOne(beh, kind, entry, A, B, log, bus) {
    const effCard = {
        id: `effect:${kind}`,
        owner: entry.inst.owner || entry.unit.name,
        label: entry.inst.label || kind,
        allowDead: false
    };
    const effInst = {
        cardId: effCard.id,
        card: effCard,
        owner: effCard.owner,
        holder: entry.unit,
        stolen: false,
        instId: `${effCard.id}@${entry.unit.uid}`,
        A, B, log
    };
    const baseCtx = (extra) => Object.assign({
        unit: entry.unit,
        holder: entry.unit,
        inst: entry.inst,
        kind,
        owner: effCard.owner,
        label: effCard.label,
        A, B, log
    }, extra || {});
    const ctx = baseCtx({});
    /** 效果行为注册触发钩子：回调套出招单（状态变更记账、可被冷谦咬）；handler(ctx, data) */
    ctx.register = function (trigger) {
        const key = trigger.key || `effect:${kind}#${trigger.when || ''}@${entry.unit.uid}`;
        bus.on(trigger.when, trigger.priority, (data) => {
            return runAbilityTrigger(effInst, trigger, data, (frame, d) => {
                return trigger.handler(baseCtx({ frame, card: effCard, inst: effInst }), d);
            });
        }, key);
    };
    /** 直挂事件（不计账，纯被动修正，如女装增伤倍率） */
    ctx.on = function (trigger) {
        const key = trigger.key || `effect:${kind}#raw:${trigger.when || ''}@${entry.unit.uid}`;
        bus.on(trigger.when, trigger.priority, (data) => trigger.handler(ctx, data), key);
    };
    beh.mount(ctx);
}

/**
 * 立即挂载某单位刚新增的效果实例（如断锤保命触发的同一瞬间就要开始「每次出手 +N/+M」）。
 * 已挂过（本回合令牌命中）则跳过。
 */
export function ensureEffectMounted(unit, kind, A, B, log, bus) {
    if (!unit || !unit.alive) return false;
    const token = `${unit.uid}:${kind}`;
    if (_mountedThisRound.has(token)) return false;
    const inst = getEffectInstance(unit, kind);
    if (!inst) return false;
    const beh = _behaviors.get(kind);
    if (!beh || typeof beh.mount !== 'function') return false;
    _mountedThisRound.add(token);
    _mountOne(beh, kind, { unit, inst }, A, B, log, bus || eventBus);
    return true;
}