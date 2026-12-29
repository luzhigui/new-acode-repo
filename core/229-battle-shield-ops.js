// core/229-battle-shield-ops.js — 限时护盾账本 + 通用承伤代挡钩子派发（原 core/214 护盾段拆出）
// 预估字节数：约 3.0 KB
// V1.3.0 | 2026-12-29 限时护盾队列（timedShields.items）与强化独立盾池（extraShieldPool.amount）迁入 core/248 效果实例
// V1.2.0 | 2026-12-25 新增 getUnitShieldTotal：四池合计（蓄力 _shield + 强化独立池 _shieldExtra + 九阳永久 _permShield + 限时盾）统一口径，供 UI 实时刷盾/斩杀有效血/快照共用
// V1.1.0 | 2026-12-25 3be5e55c 技能交互骨架：接入 core/247-ability-context.js 的 noteEffect 记账
// V1.0.0 | 2026-12-24 从 core/214 拆出：护盾/承伤代挡独立成文件，214 保留 re-export 兼容调用方
export const VER = 'core/229-battle-shield-ops.js V1.2.1';

import { getDamageAbsorbHooks } from './219-mechanic-registry.js';
import { noteEffect } from './247-ability-context.js';
import { getEffectInstance, addEffectInstance, removeEffectInstance } from './248-effect-instances.js';

// ── 限时护盾（胡青牛·见死不救）──
// 每笔独立记账：扣盾只扣 amount，remaining 是剩余回合；到期整笔移除，
// 已被消耗的部分不会二次扣除。
function readTimedQueue(unit) {
    const inst = getEffectInstance(unit, 'timedShields');
    return (inst && Array.isArray(inst.items)) ? inst.items : [];
}

function writeTimedQueue(unit, list) {
    const items = (list || []).map(e => Object.assign({}, e));
    if (items.length === 0) { removeEffectInstance(unit, 'timedShields'); return; }
    addEffectInstance(unit, 'timedShields', { owner: '胡青牛', label: '限时护盾', items });
}

export function grantTimedShield(unit, amount, rounds) {
    if (!unit || !unit.state) return;
    if (!(amount > 0)) return;
    writeTimedQueue(unit, readTimedQueue(unit).concat([{ amount, remaining: rounds > 0 ? rounds : 1 }]));
    noteEffect('shield', { targetUid: unit.uid, targetName: unit.name, amount });
}

// 扣盾：按笔先进先出，返回本次吃掉多少
export function absorbTimedShield(unit, hpLoss) {
    const q = readTimedQueue(unit);
    if (q.length === 0 || hpLoss <= 0) return 0;
    let absorbed = 0;
    for (const entry of q) {
        if (hpLoss <= 0) break;
        if (!entry || !(entry.amount > 0)) continue;
        const a = Math.min(entry.amount, hpLoss);
        entry.amount -= a;
        hpLoss -= a;
        absorbed += a;
    }
    writeTimedQueue(unit, q.filter(e => e && e.amount > 0));
    return absorbed;
}

// 承伤代挡统一入口：core 只按注册顺序询问钩子，不点名任何角色/机制。
//   钩子签名 (target, hpLoss, allySide, enemySide, log) → 本次代挡点数；按注册顺序依次扣减剩余伤害。
export function absorbDamageViaHooks(target, hpLoss, allySide, enemySide, log) {
    if (!target || !(hpLoss > 0)) return 0;
    let remaining = hpLoss;
    for (const hook of getDamageAbsorbHooks()) {
        const a = hook(target, remaining, allySide, enemySide, log) || 0;
        if (a > 0) remaining -= Math.min(a, remaining);
        if (!(remaining > 0)) break;
    }
    return hpLoss - remaining;
}

// 回合开始：remaining-1，到 0 整笔移除；返回本次到期消散的总点数（供回合清理补日志）
export function tickTimedShields(unit) {
    const q = readTimedQueue(unit);
    if (q.length === 0) return 0;
    let expired = 0;
    for (const entry of q) {
        if (!entry || !(entry.remaining > 0)) continue;
        entry.remaining -= 1;
        if (entry.remaining <= 0 && entry.amount > 0) expired += entry.amount;
    }
    writeTimedQueue(unit, q.filter(e => e && e.remaining > 0 && e.amount > 0));
    return expired;
}

// 限时护盾当前总量（UI 白条 / 斩杀有效血量共用）：每笔独立记账，这里只做求和展示，不改账本
export function getTimedShieldTotal(unit) {
    const q = readTimedQueue(unit);
    return q.reduce((s, e) => s + (e && e.amount > 0 ? e.amount : 0), 0);
}

// 强化独立护盾池（_shieldExtra → extraShieldPool 效果实例 amount）
export function getExtraShieldPool(unit) {
    const inst = getEffectInstance(unit, 'extraShieldPool');
    return (inst && inst.amount > 0) ? inst.amount : 0;
}

export function setExtraShieldPool(unit, value) {
    if (!unit || !unit.state) return;
    const v = Math.max(0, value || 0);
    if (v <= 0) { removeEffectInstance(unit, 'extraShieldPool'); return; }
    addEffectInstance(unit, 'extraShieldPool', { owner: '护盾强化', label: '独立护盾池', amount: v, rounds: 0 });
}

// 单位当前全部护盾合计（四池同口径）：蓄力临时盾 + 强化独立池 + 九阳永久盾 + 限时盾。
//   UI 白条、斩杀有效血量、战报快照、伤害步即时刷新全部走这里，避免各算各的漏 _shieldExtra。
export function getUnitShieldTotal(unit) {
    const st = (unit && unit.state) || {};
    return (st._shield || 0) + getExtraShieldPool(unit) + (st._permShield || 0) + getTimedShieldTotal(unit);
}
