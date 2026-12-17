// core/211-battle-attack-steps.js — 攻击流程入口（装配 + 出口）
// V7.0.1 | 2026-12-17 飞行职业加成新增 +5% 闪避（独立掷骰）
export const VER = 'core/211-battle-attack-steps.js V7.0.1';

import { CONFIG } from './201-config-5v5-test.js';
import { registerDodgeRule, sealBaseDodgeRules } from './221-registry-dodge.js';
import { ROLE_TYPES } from '../infra/106-battle-enums.js';
import { getRoleBonus } from './202-unit.js';

registerDodgeRule((unit, attacker) => {
    if (unit.role === ROLE_TYPES.FLYER) return CONFIG.BASE_DODGE_FLY || 0.15;
    return 0;
});

registerDodgeRule((unit, attacker) => {
    if (unit.role !== ROLE_TYPES.FLYER) return CONFIG.BASE_DODGE_GROUND || 0.05;
    return 0;
});

// 飞行职业加成里的闪避（content roles.飞行.bonus.dodgeBonus=0.03）：与基础闪避各自独立掷骰，
//   综合约 1-(1-0.15)(1-0.03)≈17.55%（不是直接相加）
registerDodgeRule((unit) => {
    if (unit.role === ROLE_TYPES.FLYER) return getRoleBonus(ROLE_TYPES.FLYER).dodgeBonus || 0;
    return 0;
});

// 基础规则到此为止：把基数封印住。
//   之后模块加的（韦一笑残血幻影等）都算精英规则，clearEliteDodgeRules 时只清那一批。
sealBaseDodgeRules();

// 攻击链主干：selectAttackTarget / resolveAttackHit / calcFinalDamage / applyAttackResult / buildAttackGroup / resolveDodgeEffects
export * from './212-battle-attack-chain.js';
// 边裁与纯工具：computeDodgeChance / snapshotUnitForFact / resolveDamageImmune / resolveAfterDamageEffects / resolveDeaths / isUnitStunned
export * from './213-battle-attack-edge.js';