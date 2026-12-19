// core/224-hex-actions.js — 圣火令主动队列（UI 入队 → 回合侧消费 → 治疗/打击/斩杀结算）
// 预估字节数：约 4.1 KB（3270 字节）
// V1.0.0 | 2026-12-19 从 core/210 整组搬出（纯搬家，零逻辑改动）：回合编排归 210，海克斯领域归 224
export const VER = 'core/224-hex-actions.js V1.0.0';

import { getStat, applyStatChange, killUnit } from './214-battle-shared.js';
import { FACT_TYPES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { pushFact } from '../infra/102-core-utils.js';

// ═══════════════════════════════════════════════════════════════
// 圣火令主动使用（2026-11-13 · 一局一次）
//   玩家拖圣火令落到红血单位 → ui/723 调 submitHexAction 入队
//   → 下一次 makeStep 时 consumeHexActions 消费 → 本步 log 末尾追加 fact
//   为什么是队列：UI 层只有 UI 镜像、拿不到引擎活体单位，
//   必须等 generator 的 A/B 拿得到时再结算。
// ═══════════════════════════════════════════════════════════════
let _pendingHexActions = [];

export function submitHexAction(uid, mode) {
    if (!uid || (mode !== 'heal' && mode !== 'dmg')) return false;
    _pendingHexActions.push({ uid, mode });
    return true;
}

export function clearPendingHexActions() {
    _pendingHexActions = [];
}

export function consumeHexActions(A, B, log) {
    if (_pendingHexActions.length === 0) return;
    const batch = _pendingHexActions;
    _pendingHexActions = [];
    for (const { uid, mode } of batch) {
        const target = [...A, ...B].find(u => u.uid === uid && u.alive);
        if (!target) continue;
        applyHexActive(A, B, target, mode, log);
    }
}

// 直接结算（供消费队列或未来直接调用；本函数不做次数校验，由 UI 层保证一局一次）
export function applyHexActive(A, B, target, mode, log) {
    if (!target || !target.alive) return false;
    const maxHp = getStat(target, 'maxHp');
    if (maxHp <= 0) return false;
    const hpBefore = target.hp;
    if (mode === 'heal') {
        const heal = Math.floor(maxHp * 0.30);
        applyStatChange(target, 'hp', heal, null, '圣火令·救援');
        pushFact(log, FACT_TYPES.HEX_ACTIVE_HEAL, {
            unitUid: target.uid, unitName: target.name, camp: target.camp,
            heal, hpBefore, hpAfter: target.hp, maxHp
        });
        return true;
    }
    if (mode === 'dmg') {
        const dmg = Math.floor(maxHp * 0.15);
        const isExecute = (hpBefore / maxHp) < 0.10;
        applyStatChange(target, 'hp', -dmg, null, '圣火令·打击');
        if (isExecute && target.hp > 0) {
            target._lastDamageType = DAMAGE_TYPES.EXECUTE;
            killUnit(target, null, '圣火令斩杀');
        }
        pushFact(log, FACT_TYPES.HEX_ACTIVE_DMG, {
            unitUid: target.uid, unitName: target.name, camp: target.camp,
            dmg, hpBefore, hpAfter: target.hp, maxHp, isExecute
        });
        return true;
    }
    return false;
}
