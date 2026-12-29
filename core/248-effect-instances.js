// core/248-effect-instances.js — 效果卡实例容器 + 每回合重挂驱动（已生效效果不随技能卡归还变孤儿）
// 预估字节数：约 7.5 KB
// V1.2.0 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.2.0（本轮核心改动为架构迁移/拆分收口）
// V1.0.0 | 2026-12-25 技能交互骨架第 1 期
// V1.1.0 | 2026-12-26 主梁 3：新增参数化效果积木注册表（registerEffectBlock / validateEffectBlocks / runEffectBlocks），
//   纯数据机制可用「积木 key + 参数」组合，不必再写 registerMechanicHandler；积木实现由 modules/381 等模块侧注册。
export const VER = 'core/248-effect-instances.js V1.2.0';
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

// 毒类负载映射：历史 stateKey 只作「机制寻址键」保留给 dotTick/poisonBlockedByHook，数据本体存 core/248 效果实例。
export const POISON_KIND_BY_STATE_KEY = {
    _xuanmingPoison: 'xuanmingPoison',
    _hlsHanDu: 'hlsHanDu',
    _bengHanDu: 'bengHanDu',
    _baiGuHanDu: 'baiGuHanDu'
};

/** 读毒负载：返回效果实例（含 remaining/dotPercents/stacks），无则 null */
export function getPoisonPayload(unit, stateKey) {
    const kind = POISON_KIND_BY_STATE_KEY[stateKey];
    if (kind) return getEffectInstance(unit, kind);
    return (unit && unit.state) ? (unit.state[stateKey] || null) : null;
}

/** 写/清毒负载：data 为 null/undefined 时移除实例；否则写入并同步 rounds = remaining */
export function setPoisonPayload(unit, stateKey, data, ownerName) {
    const kind = POISON_KIND_BY_STATE_KEY[stateKey];
    if (!kind) {
        if (unit && unit.state) unit.state[stateKey] = data || null;
        return;
    }
    if (!data) { removeEffectInstance(unit, kind); return; }
    const prev = getEffectInstance(unit, kind);
    addEffectInstance(unit, kind, Object.assign({}, data, {
        owner: (prev && prev.owner) || ownerName || '毒素',
        label: (prev && prev.label) || '毒素',
        rounds: data.remaining || 0
    }));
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
// ═══════════════════════════════════════════════════════════
// 四、参数化效果积木（主梁 3）
//   积木 = 一个可复用的最小效果原语（伤害/治疗/词条/护盾/控制/位移/能量/公告…），由模块侧 registerEffectBlock 注册；
//   content mechanics 或机制模块只需声明 { key, params }，不用为每个角色再写一份 registerMechanicHandler。
//   每个积木声明 fields 参数契约，校验规则与 core/216 一致（number/string/boolean/nonEmptyArray）。
// ═══════════════════════════════════════════════════════════
const _blocks = new Map();

function _checkBlockKind(value, kind) {
    if (kind === 'number') return typeof value === 'number' && Number.isFinite(value);
    if (kind === 'string') return typeof value === 'string' && value.length > 0;
    if (kind === 'boolean') return typeof value === 'boolean';
    if (kind === 'nonEmptyArray') return Array.isArray(value) && value.length > 0;
    if (kind === 'object') return !!value && typeof value === 'object' && !Array.isArray(value);
    return false;
}

export function registerEffectBlock(key, def) {
    if (!key || typeof key !== 'string') throw new Error('[248] registerEffectBlock: key 必须是非空字符串');
    if (!def || typeof def.run !== 'function') throw new Error(`[248] 效果积木 "${key}" 必须提供 run(ctx, params)`);
    if (def.fields && typeof def.fields !== 'object') throw new Error(`[248] 效果积木 "${key}" 的 fields 必须是对象`);
    _blocks.set(key, { key, label: def.label || key, fields: def.fields || {}, run: def.run });
    return def;
}
export function getEffectBlock(key) { return _blocks.get(key) || null; }
export function hasEffectBlock(key) { return _blocks.has(key); }
export function getEffectBlockKeys() { return Array.from(_blocks.keys()); }

/** 校验一条积木声明 {key, params?}；where 用于报错定位。未注册 key / 缺字段立即抛错 */
export function validateEffectBlocks(blocks, where) {
    if (!Array.isArray(blocks)) throw new Error(`[248] 效果积木声明必须是数组（${where || '未知位置'}）`);
    for (const b of blocks) {
        const key = b && typeof b === 'object' ? b.key : null;
        if (typeof key !== 'string' || !key) throw new Error(`[248] 效果积木缺少 key（${where || '未知位置'}）`);
        const def = _blocks.get(key);
        if (!def) throw new Error(`[248] 未知效果积木 "${key}"（${where || '未知位置'}）：未在模块侧 registerEffectBlock 注册`);
        const params = b.params === undefined ? {} : b.params;
        if (!params || typeof params !== 'object' || Array.isArray(params)) {
            throw new Error(`[248] 效果积木 "${key}" 的 params 必须是对象（${where || '未知位置'}）`);
        }
        for (const [field, kind] of Object.entries(def.fields || {})) {
            if (!_checkBlockKind(params[field], kind)) {
                let got;
                try { got = JSON.stringify(params[field]); } catch { got = String(params[field]); }
                throw new Error(`[248] 效果积木 "${key}" 参数 "${field}" 缺失或类型错（${where || '未知位置'}，应为 ${kind}）：${got}`);
            }
        }
    }
    return true;
}

/** 依次执行一条或多条积木声明；ctx 由调用方给（至少含 A/B/log/source/target/unit） */
export function runEffectBlocks(blocks, ctx, where) {
    validateEffectBlocks(blocks, where);
    const out = [];
    for (const b of blocks) {
        const def = _blocks.get(b.key);
        const params = b.params === undefined ? {} : b.params;
        out.push(def.run(ctx || {}, params));
    }
    return out;
}

/** 执行单条积木（调用方已知道 key 合法时省一次数组包装） */
export function runEffectBlock(key, ctx, params) {
    const def = _blocks.get(key);
    if (!def) throw new Error(`[248] 未知效果积木 "${key}"`);
    return def.run(ctx || {}, params || {});
}