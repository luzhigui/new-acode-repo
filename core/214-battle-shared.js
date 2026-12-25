// core/214-battle-shared.js — 战斗共享 API 兼容转口（实现已按职责拆至 core/235~239）
// 预估字节数：约 1.3 KB（1313 字节）
// V7.1.0 | 2026-12-25 转口新增 withStatWrite（属性直写放行唯一入口）
// V7.0.1 | 2026-12-25 转口新增 getUnitShieldTotal（四池护盾合计）
// V7.0.0 | 2026-12-24 按职责拆分为 235 统计广播/236 属性词条/237 状态变更/238 位移/239 运行时上下文；本文件只做兼容 re-export
export const VER = 'core/214-battle-shared.js V7.1.0';

export { grantTimedShield, absorbTimedShield, absorbDamageViaHooks, tickTimedShields, getTimedShieldTotal, getUnitShieldTotal } from './229-battle-shield-ops.js';
export { recordCombatStat, emitFullUnitState, emitCoreEvent as emitEvent, emitHpChange } from './235-combat-stats.js';
export { addMod, recordHpAudit, removeModsByTTL, removeModsByGroup, getStat, statMulFactor, withStatWrite } from './236-stat-mods.js';
export { finalizeDeaths, canTrigger, markTriggered, previewHeal, setHpLossHook, setHealStealHook, stealHealByHook, setShieldStealHook, stealShieldByHook, setPoisonBlockedHook, poisonBlockedByHook, applyStatChange, killUnit, refreshMaxHp, rebasePanel } from './237-battle-state-ops.js';
export { swapUnitPositions, moveUnitPosition, resolvePushOrStun } from './238-position-ops.js';
export { setBattleRng, getBattleRng, setPresentationRng, getPresentationRng, registerQuery, query } from './239-battle-runtime-context.js';
export { isSisterHexEnhanced } from './232-unit-kind.js';
