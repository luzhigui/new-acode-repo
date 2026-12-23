// modules/351-team-hex-effects.js — 团队海克斯效果实现转口（按职责拆为 355 团队增益 / 356 背水实时+飞行再生 / 357 圣火不熄）
// 预估字节数：约 0.8 KB（810 字节）
// V2.0.0 | 2026-12-23 按职责拆为 354/355/356 三个实现文件，本文件只做转口兼容既有导入
export const VER = 'modules/351-team-hex-effects.js V2.0.0';

export { applyHolyFlameBonus, applyFortifyBonus, applySoulDrain, preparePermanentSoulDrain, applyCarryBonus, applyLastStandBonus, applyUnityBonus } from './355-team-hex-bonuses.js';
export { setLastStandTeams, drainLastStandFacts, registerLastStand, onUnitDeathFlyerRegen } from './356-last-stand.js';
export { submitHolyFireRecord, flushHolyFire, flushHolyFireRoundStart, registerHolyFire } from './357-holy-fire-revive.js';
