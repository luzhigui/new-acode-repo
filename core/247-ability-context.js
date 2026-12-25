// core/247-ability-context.js — 统一技能卡注册表 + 出招账本（谁在放哪张卡、这次发动真正改变了什么）
// 预估字节数：约 12 KB
// V1.0.0 | 2026-12-25 技能交互骨架第 1 期：技能卡统一注册/安装；出招单栈自动记录状态变更；结算广播 ABILITY_EXECUTED
export const VER = 'core/247-ability-context.js V1.0.0';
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

import { eventBus } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES } from '../infra/106-battle-enums.js';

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
        all() { return [...(inst.A || []), ...(inst.B || [])]; }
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

// 账本接管 eventBus 的钩子包装：安装作用域里注册的回调 = runAbilityTrigger(inst, ...)
eventBus.setTriggerWrapper((scope, callback) => (data) => {
    return runAbilityTrigger(scope.inst, scope.trigger || {}, data, (frame, d) => callback(d));
});