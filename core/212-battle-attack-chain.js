// core/212-battle-attack-chain.js — 攻击流程主干兼容入口（选敌/命中/承伤/攻击组已拆 247~250，纯数值段在 core/231）
// 预估字节数：约 0.8 KB（824 字节）
// V1.2.0 | 2026-12-25 拆为 core/247（选敌）/248（命中与闪避）/249（承伤落地）/250（攻击事实构建）；212 保留全部同名导出与 231 转口
export const VER = 'core/212-battle-attack-chain.js V1.2.0';
export { selectAttackTarget } from './247-attack-select-target.js';
export { resolveAttackHit } from './248-attack-hit.js';
export { calcFinalDamage, resolveDodgeEffects } from './231-attack-damage.js';
export { applyAttackResult } from './249-attack-apply-result.js';
export { buildAttackGroup } from './250-attack-group.js';
