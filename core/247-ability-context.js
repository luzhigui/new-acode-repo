// core/247-ability-context.js — 统一技能卡注册表 + 出招账本（谁在放哪张卡、这次发动真正改变了什么）
// 预估字节数：约 14 KB
// V1.4.0 | 2026-12-30 技能卡新增声明式 targetFilters：装卡层统一注册进 core/207 注册面，core/257 统一执行（#486）
// V1.3.0 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V1.3.0，此前漏写日志行；本次仅补日志、逻辑零改）
// V1.1.0 | 2026-12-25 技能交互骨架第 3 期（存量搬家）：core/216 安装的存量旧机制统一套「存量出招单」作用域，
//   钩子触发经写入窗口真改状态后自动广播 ABILITY_EXECUTED（冷谦能咬存量技能、空智偷来的存量机制也记账）；
//   回合开始/结束/选敌这类自动结算信号视为被动（不广播）；旧 handler 数值公式与 RNG 顺序零改动。
// V1.2.0 | 2026-12-26 主梁 1：新增通用触发器名册 registerTriggerSpec / getTriggerSpecs / resolveTriggerSpec；
//   业务模块「按条件从若干实现里选一个执行」的触发器（能量奥义等）统一登记到本册，不再各自私建数组注册表。
export const VER = 'core/247-ability-context.js V1.4.0';
//
// 设计要点（取代「给每个技能贴能偷/能被咬标签」+「每个技能手动喊一声信号」）：
//   1. 所有技能都登记成同一本名册里的「技能卡」：唯一英文 id + 原主 owner + 中文显示 label + 触发钩子列表。
//      逻辑判断只认 id/uid，不认中文名、不认角色身份胎记。
//   2. 钩子由安装器统一挂；每次触发自动开一张「出招单」（execution frame），上面写着：谁持有的哪张卡。
//   3. 所有状态写入窗口（applyStatChange / addMod / writeState / 护盾 …）在出招单开着时自动记账，不需要技能自己喊。
//   4. 关单时若「实际改变清单」非空，统一广播 ABILITY_EXECUTED；没摇中 / 全被免疫挡掉 → 清单为空 → 不广播。
//   5. 冷谦、偷学这类交互方只查账本（订阅 ABILITY_EXECUTED / 读敌方技能卡列表），自己不再要求技能改代码。
//
// 分层：core 层公共设施（core/236、core/237 的写入窗口都要调 noteEffect），不 import 任何 modules。

import { eventBus, subscribeSignal } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES } from '../infra/106-battle-enums.js';
import { registerTargetFilter } from './207-target-strategies.js';

// ═══════════════════════════════════════════════════════════
// 一、技能卡注册表
// @typedef {Object} AbilityTrigger
// @property {string} when 信号名（SIGNAL_TYPES.*）
// @property {number} priority 执行层优先级（EXECUTION_LAYER.*）
// @property {(ctx: Object, data: Object) => any} handler 触发逻辑；ctx.holder = 当前持有者
// @property {boolean} [reactive] 反应型（如冷谦反噬）：框架不把这次执行再当成一张新出招单去广播（防套娃）
// @property {string} [key] 钩子身份键（eventBus 判重用）
// @typedef {Object} AbilityCard
// @property {string} id 唯一英文机器编号（禁止中文）
// @property {string} owner 原主角色名（参数读 content characters[owner].skills）
// @property {string} label 中文显示名（只作战报/公告/偷学提示）
// @property {AbilityTrigger[]} [triggers]
// @property {(ctx: Object) => void} [onInstall] 卡片装上那一刻（如空见开局挂护罩、杨逍自带选敌旗）
// @property {string[]} [mechanicType] 该卡接管的内容表 mechanics[].type（空智偷学池据此把该 type 让位给卡）
// ═══════════════════════════════════════════════════════════
const _cards = new Map();

export function registerAbilityCard(card) {
    if (!card || typeof card.id !== 'string' || !card.id || !card.owner || !card.label) {
        throw new Error('[247] registerAbilityCard: 必须有 id / owner / label');
    }
    if (/[\u4e00-\u9fff]/.test(card.id)) {
        throw new Error(`[247] 技能卡 id 必须是英文机器编号（不得含中文）：${card.id}`);
    }
    _cards.set(card.id, card);
    return card;
}

export function getAbilityCard(id) { return _cards.get(id) || null; }
export function getAllAbilityCards() { return Array.from(_cards.values()); }
export function getAbilityCardsByOwner(owner) { return Array.from(_cards.values()).filter(c => c.owner === owner); }
/** 内容表 mechanics[].type → 接管它的技能卡（用于空智偷学池：该机制已归卡，不再当 mechanism handler 偷） */
export function getAbilityCardByMechanicType(type) {
    if (!type) return null;
    return Array.from(_cards.values()).find(c => Array.isArray(c.mechanicType) && c.mechanicType.indexOf(type) >= 0) || null;
}

// ═══════════════════════════════════════════════════════════
// 二、出招单（execution frame）栈
// ═══════════════════════════════════════════════════════════
const _frames = [];
// 当前本回合安装的技能卡实例清单（供效果卡查「这个单位此刻是不是某张卡的持有者」）
let _roundEntries = [];

export function getCurrentAbilityFrame() { return _frames.length ? _frames[_frames.length - 1] : null; }

/**
 * 状态写入窗口在「有出招单开着」时自动调用：把这次真发生的改变记到当前出招单上。
 * 不在出招单里（回合安装/回合清理等）时静默忽略。
 * @returns {object|null} 当前出招单
 */
export function noteEffect(kind, detail) {
    const f = getCurrentAbilityFrame();
    if (!f || f.reactive) return f;
    f.changes.push(detail ? Object.assign({ kind }, detail) : { kind });
    return f;
}

function _emitFrame(frame) {
    if (!frame || frame.reactive || frame.suppress || !frame.changes.length) return;
    const holder = frame.holder;
    if (!holder || !holder.uid || !holder.alive) return;
    const payload = {
        unit: holder,
        unitUid: holder.uid,
        unitName: holder.name,
        camp: holder.camp,
        abilityId: frame.abilityId,
        owner: frame.owner,
        label: frame.label,
        skillKey: frame.abilityId,
        instId: frame.instId || null,
        stolen: !!frame.stolen,
        changes: frame.changes.slice(),
        log: frame.log || null
    };
    eventBus.emit(SIGNAL_TYPES.ABILITY_EXECUTED, payload);
}

/**
 * 在一张出招单里执行一段非钩子驱动的技能逻辑（安装期发护罩、偷学嫁接、第三击倍率声明等）。
 * @param {{abilityId?:string, owner?:string, label?:string, holder?:object, log?:object, stolen?:boolean, reactive?:boolean, suppress?:boolean, instId?:string}} meta
 * @param {(frame: object) => any} fn
 */
export function withAbilityFrame(meta, fn) {
    const m = meta || {};
    const frame = {
        abilityId: m.abilityId || 'adhoc',
        owner: m.owner || (m.holder && m.holder.name) || '',
        label: m.label || '',
        holder: m.holder || null,
        log: m.log || null,
        instId: m.instId || null,
        stolen: !!m.stolen,
        reactive: !!m.reactive,
        suppress: !!m.suppress,
        changes: []
    };
    _frames.push(frame);
    let out;
    try { out = fn(frame); } finally { _frames.pop(); }
    _emitFrame(frame);
    return out;
}

/**
 * 触发一张技能卡（由安装器挂到 eventBus 的包装函数调用，技能作者不直接调）。
 */
export function runAbilityTrigger(inst, trigger, data, fn) {
    const holder = inst && inst.holder;
    if (!holder) return;
    if (!holder.alive && !(inst.card && inst.card.allowDead)) return;
    const tr = trigger || {};
    const frame = {
        abilityId: inst.card.id,
        owner: inst.card.owner,
        label: inst.card.label,
        holder,
        log: (data && data.log) || null,
        instId: inst.instId || null,
        stolen: !!inst.stolen,
        reactive: !!tr.reactive || !!(inst.card && inst.card.reactive),
        suppress: false,
        changes: []
    };
    _frames.push(frame);
    let out;
    try { out = fn(frame, data); } finally { _frames.pop(); }
    _emitFrame(frame);
    return out;
}

// ═══════════════════════════════════════════════════════════
// 三、统一状态写入窗口（写入 + 有出招单时自动记账）
// ═══════════════════════════════════════════════════════════
/**
 * 统一写单位 state 字段：值真的变了（或 always=true）就在当前出招单记一笔。
 */
export function writeState(unit, field, value, kind, opts) {
    if (!unit || !unit.state) return value;
    const prev = unit.state[field];
    unit.state[field] = value;
    const changed = (opts && opts.always) || prev !== value;
    if (changed) noteEffect(kind || 'state', { targetUid: unit.uid, targetName: unit.name, field });
    return value;
}

// ═══════════════════════════════════════════════════════════
// 四、回合安装：技能卡 → 钩子（带出招单包装）
// ═══════════════════════════════════════════════════════════
function _makeInst(card, holder, stolen, A, B, log) {
    return {
        cardId: card.id,
        card,
        owner: card.owner,
        holder,
        stolen: !!stolen,
        instId: `${card.id}@${holder.uid}${stolen ? '@stolen' : ''}`,
        A, B, log
    };
}

function _makeCtx(inst, frame) {
    return {
        holder: inst.holder,
        owner: inst.owner,
        card: inst.card,
        inst,
        A: inst.A,
        B: inst.B,
        log: inst.log,
        frame,
        all() { return [...(inst.A || []), ...(inst.B || [])]; },
        on(when, priority, handler, key) {
            inst._dynSeq = (inst._dynSeq || 0) + 1;
            const k = key || `card:${inst.card.id}#dyn${inst._dynSeq}@${inst.holder.uid}${inst.stolen ? '@stolen' : ''}`;
            const tr = { when, priority, reactive: false };
            subscribeSignal(eventBus, when, priority, (data) => runAbilityTrigger(inst, tr, data, (frame, d) => handler(d)), k);
        }
    };
}

/** 回合开始清：上回合被授予的技能卡（如空智偷学）作废，技能卡/效果卡安装清单归零 */
export function beginAbilityRound(A, B) {
    _roundEntries = [];
    for (const u of [...(A || []), ...(B || [])]) {
        if (u && u.state) u.state._grantedAbilities = [];
    }
}
export function resetAbilityRoundRegistry() { _roundEntries = []; }

/** 给某单位授予一张技能卡（本回合有效；如空智偷学）。返回是否成功 */
export function grantAbilityCard(holder, cardId, meta) {
    if (!holder || !holder.state) return false;
    const card = _cards.get(cardId);
    if (!card) return false;
    if (!Array.isArray(holder.state._grantedAbilities)) holder.state._grantedAbilities = [];
    holder.state._grantedAbilities.push({
        cardId,
        owner: (meta && meta.owner) || card.owner,
        label: (meta && meta.label) || card.label
    });
    noteEffect('grant', { targetUid: holder.uid, targetName: holder.name, abilityId: cardId });
    return true;
}

export function getRoundAbilityInstances() { return _roundEntries.slice(); }
/** 这个单位此刻是不是某张技能卡的持有者（含偷学授予的卡） */
export function isCardHolder(cardId, unit) {
    return _roundEntries.some(e => e.card.id === cardId && e.inst.holder === unit);
}

/**
 * 分段安装①：为本回合存活单位挂技能卡触发器（只挂监听，不跑 onInstall）。
 *   opts.native=true   只挂「角色原生卡」（按 u.name 匹配 owner）
 *   opts.granted=true  只挂「本回合被授予的卡」（空智偷学等，读 state._grantedAbilities）
 * 先挂监听再跑安装期效果：冷谦这类监听出招账本的被动卡先就位，后触发的安装期效果才接得住。
 */
export function stageAbilityTriggersForRound(bus, A, B, log, opts) {
    const o = opts || {};
    const all = [...(A || []), ...(B || [])].filter(u => u && u.alive);
    const fresh = [];
    for (const u of all) {
        if (o.granted) {
            const granted = Array.isArray(u.state._grantedAbilities) ? u.state._grantedAbilities.slice() : [];
            for (const g of granted) {
                const card = g && _cards.get(g.cardId);
                if (!card) continue;
                fresh.push({ card, inst: _makeInst(card, u, true, A, B, log) });
            }
        } else {
            for (const card of getAbilityCardsByOwner(u.name)) {
                fresh.push({ card, inst: _makeInst(card, u, false, A, B, log) });
            }
        }
    }
    for (const e of fresh) {
        const { card, inst } = e;
        (card.triggers || []).forEach((tr, i) => {
            const key = tr.key || `card:${card.id}#${i}@${inst.holder.uid}`;
            bus.on(tr.when, tr.priority, (data) => {
                return runAbilityTrigger(inst, tr, data, (frame, d) => tr.handler(_makeCtx(inst, frame), d));
            }, key);
        });
        // 2026-12-30 「强制改目标」统一执行层（老板拍板合并两套嘲讽）：
        //   卡片声明 targetFilters（候选池过滤器），装卡层统一注册进 core/207 注册面，core/257 统一执行。
        //   机制只声明「我要收窄候选池」，不再自带 BEFORE_SELECT_TARGET 钩子写 targetResult——
        //   与 registerTargetFilter（寒离飒强化嘲讽 319）同层同生命周期：209 每回合清 → 247 每回合重装。
        //   语义统一：候选池收窄先于 BEFORE_SELECT_TARGET 声明钩子跑（core/257 V7.4.0）⇒ 嘲讽压制 targetRule。
        (card.targetFilters || []).forEach((tf, i) => {
            if (!tf || typeof tf.id !== 'string' || typeof tf.fn !== 'function') {
                throw new Error(`[247] 卡 ${card.id} 的 targetFilters[${i}] 需要 { id, fn }`);
            }
            registerTargetFilter(tf.id, (unit, candidates, fctx) => tf.fn(_makeCtx(inst, {}), unit, candidates, fctx));
        });
        _roundEntries.push(e);
    }
    return fresh;
}

/** 分段安装②：对本回合已登记、尚未装过的卡跑 onInstall（空见开局挂护罩、杨逍选敌旗、范遥挂潜伏效果卡等） */
export function runAbilityCardInstalls() {
    for (const e of _roundEntries) {
        if (e._installRan) continue;
        e._installRan = true;
        const { card, inst } = e;
        if (typeof card.onInstall !== 'function') continue;
        runAbilityTrigger(inst, { reactive: false }, { log: inst.log }, (frame) => card.onInstall(_makeCtx(inst, frame)));
    }
}

/** 一步到位安装本回合全部技能卡（先全部触发器、再全部 onInstall） */
export function installAbilityCardsForRound(bus, A, B, log) {
    stageAbilityTriggersForRound(bus, A, B, log, { granted: false });
    runAbilityCardInstalls();
    return _roundEntries.slice();
}

// ═══════════════════════════════════════════════════════════
// 五、安装作用域：偷学/效果卡安装期间注册的钩子自动套上出招单
//    （如偷来的机制 handler 内部自己 eventBus.on 的钩子，之后每次触发也记在账上、词条归属也能自动打标）
// ═══════════════════════════════════════════════════════════
export function withInstallScope(inst, fn) {
    eventBus.pushTriggerScope({ inst, trigger: { reactive: false } });
    try { return fn(); } finally { eventBus.popTriggerScope(); }
}

// ═══════════════════════════════════════════════════════════
// 六、存量机制（第 3 期「存量搬家」）：还没改成技能卡的旧机制统一套本作用域
//   · 身份用「legacy:角色.机制type」合成卡，不改旧 handler 一行代码；
//   · 旧 handler 用 registerSettlementHook / eventBus.on 挂的钩子自动包出招单；
//     回调里经 addMod / applyStatChange / grantTimedShield 真改了场上状态 → 关单广播 ABILITY_EXECUTED；
//   · 回合开始/结束/选敌这类自动结算信号视为被动（不广播），避免常驻光环每回合被当成一次出招；
//   · 持有者阵亡也照常跑（allowDead），保持旧机制原行为（反伤、遗言、持续光环等）。
// ═══════════════════════════════════════════════════════════
export const LEGACY_PASSIVE_SIGNALS = Object.freeze([
    SIGNAL_TYPES.ON_ROUND_START,
    SIGNAL_TYPES.ON_ROUND_END,
    SIGNAL_TYPES.ROUND_SETTLED,
    SIGNAL_TYPES.BEFORE_ACTION_SELECT,
    SIGNAL_TYPES.BEFORE_SELECT_TARGET,
    SIGNAL_TYPES.AFTER_SELECT_TARGET
]);

/**
 * 存量机制安装作用域：把旧 handler 在 install 期注册的钩子全部包进「存量出招单」。
 * @param {{owner:string, type:string, label?:string, holder:Object, A:Object[], B:Object[], log:Object}} meta
 * @param {() => any} fn
 */
export function withLegacyAbilityScope(meta, fn) {
    const type = meta.type || 'mech';
    const cardId = `legacy:${meta.owner}.${type}`;
    const inst = {
        cardId,
        card: { id: cardId, owner: meta.owner, label: meta.label || type, allowDead: true },
        owner: meta.owner,
        holder: meta.holder || null,
        stolen: false,
        instId: `${cardId}@${meta.holder && meta.holder.uid}`,
        A: meta.A, B: meta.B, log: meta.log
    };
    eventBus.pushTriggerScope({ inst, trigger: { reactive: false }, passiveSignals: LEGACY_PASSIVE_SIGNALS });
    try { return fn(); } finally { eventBus.popTriggerScope(); }
}

// 账本接管 eventBus 的钩子包装：安装作用域里注册的回调 = runAbilityTrigger(inst, ...)
eventBus.setTriggerWrapper((scope, callback, signal) => (data) => {
    const base = scope.trigger || {};
    const passive = !!(signal && scope.passiveSignals && scope.passiveSignals.indexOf(signal) >= 0);
    const tr = passive ? Object.assign({}, base, { reactive: true }) : base;
    return runAbilityTrigger(scope.inst, tr, data, (frame, d) => callback(d));
});
// ═══════════════════════════════════════════════════════════
// 七、通用触发器名册（主梁 1）
//   用途：同一类「按条件从多个实现里选一个执行」的触发器组（如能量奥义：专属奥义优先、职业通用奥义兜底）。
//   与技能卡的区别：技能卡管「谁持有、什么时候触发、改了什么要记账」；触发器名册只负责「谁匹配、选哪个实现」，
//   由调用方在统一入口执行。禁止业务模块再自建 const _xx = [] + export function registerXx 的私有注册表。
//   spec: { key?, name?, priority?, match(subject) => boolean, cast|run(subject, ...args), ...额外字段原样保留 }
// ═══════════════════════════════════════════════════════════
const _triggerSpecs = new Map(); // kind -> Map(key, spec)

export function registerTriggerSpec(kind, spec) {
    if (!kind || typeof kind !== 'string') throw new Error('[247] registerTriggerSpec: kind 必须是非空字符串');
    if (!spec || typeof spec !== 'object') throw new Error(`[247] registerTriggerSpec("${kind}"): spec 必须是对象`);
    if (typeof spec.match !== 'function') throw new Error(`[247] registerTriggerSpec("${kind}"): 必须提供 match(subject)`);
    if (typeof spec.cast !== 'function' && typeof spec.run !== 'function') {
        throw new Error(`[247] registerTriggerSpec("${kind}"): 必须提供 cast 或 run`);
    }
    if (!_triggerSpecs.has(kind)) _triggerSpecs.set(kind, new Map());
    const table = _triggerSpecs.get(kind);
    const key = (typeof spec.key === 'string' && spec.key) ? spec.key : `${kind}#${table.size}`;
    const entry = Object.assign({}, spec, {
        key,
        name: spec.name || spec.label || key,
        priority: typeof spec.priority === 'number' ? spec.priority : 0
    });
    table.set(key, entry);
    return entry;
}

export function getTriggerSpecs(kind) {
    const table = _triggerSpecs.get(kind);
    return table ? Array.from(table.values()) : [];
}

/** 按 match(subject) 选出 priority 最大的一个实现；同优先级先注册者胜（与原各模块手写循环一致） */
export function resolveTriggerSpec(kind, subject) {
    const table = _triggerSpecs.get(kind);
    if (!table) return null;
    let best = null;
    for (const spec of table.values()) {
        let ok = false;
        try { ok = !!spec.match(subject); } catch (e) { ok = false; }
        if (ok && (!best || spec.priority > best.priority)) best = spec;
    }
    return best;
}

/** 清空（测试/热重载用）；不传 kind 则清全部 */
export function clearTriggerSpecs(kind) {
    if (kind) _triggerSpecs.delete(kind);
    else _triggerSpecs.clear();
}