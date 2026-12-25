// core/212-battle-attack-chain.js — 攻击流程主干兼容入口（选敌/命中/承伤/攻击组已拆 247~250，纯数值段在 core/231）
// 预估字节数：约 0.7 KB（751 字节）
// V1.2.1 | 2026-12-25 #428 编号重复收口：转口同步 257-attack-select-target / 258-attack-hit / 259-attack-group；212 保留全部同名导出与 231 转口
export const VER = 'core/212-battle-attack-chain.js V1.2.1';
export { selectAttackTarget } from './257-attack-select-target.js';
export { resolveAttackHit } from './258-attack-hit.js';
export { calcFinalDamage, resolveDodgeEffects } from './231-attack-damage.js';
export { applyAttackResult } from './249-attack-apply-result.js';
export { buildAttackGroup } from './259-attack-group.js';
