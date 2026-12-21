// core/225-damage-settlement.js — 普通攻击结算结果纯函数（减伤 / 护盾 / 上限 / 实扣 / 展示同源）
// 预估字节数：约 2.6 KB（2662 字节）
// V1.0.0 | 2026-12-21 统一结算出口：core/212 生成展示伤害，render/407 不再反推
export const VER = 'core/225-damage-settlement.js V1.0.0';

const EPSILON = 1e-7;

/**
 * @typedef {Object} DamageSettlementInput
 * @property {number} dmg 修正后的原始结算伤害，供吸血/反伤等机制继续使用
 * @property {number} hpBonus 本次波动减伤
 * @property {number} hpLossAfterShield 护盾吸收后的待扣血量
 * @property {number} shieldAbsorbed 本次全部护盾池合计吸收量
 * @property {number} [dmgCap] 单次受伤上限；无上限时传 0 或 undefined
 * @property {number} hpBefore 本击应用前真实血量
 */

/**
 * @typedef {Object} DamageSettlement
 * @property {number} dmg 原始结算伤害
 * @property {boolean} dead 本击是否直接致死
 * @property {number} cappedLoss 被单次受伤上限截断的部分
 * @property {number} hpLossApplied 真正落到血条上的扣血
 * @property {number} shieldAbsorbed 护盾合计吸收量
 * @property {number} hpAfterHit 本击扣血落定当刻血量（同帧后续回血之前）
 * @property {number} hpBefore 本击应用前真实血量
 * @property {number} displayDamage 战报与飘字共用的展示伤害
 */

/**
 * 普通攻击结果唯一计算口。只做数学，不读写单位、事件、RNG 或日志。
 * 展示伤害 = 实际扣血 + 护盾吸收；上限截断在两边同扣，不重复计算。
 * @param {DamageSettlementInput} input
 * @returns {DamageSettlement}
 */
export function resolveDamageSettlement(input) {
    const {
        dmg,
        hpBonus = 0,
        hpLossAfterShield,
        shieldAbsorbed = 0,
        dmgCap = 0,
        hpBefore
    } = input;
    const hpLossBeforeCap = Math.max(0, hpLossAfterShield);
    const hpLossApplied = dmgCap > 0 ? Math.min(hpLossBeforeCap, dmgCap) : hpLossBeforeCap;
    const cappedLoss = Math.max(0, hpLossBeforeCap - hpLossApplied);
    const hpAfterHit = hpBefore - hpLossApplied;
    const dead = hpAfterHit <= 0;
    const displayDamage = Math.max(0, dmg - hpBonus - cappedLoss);
    const displayedLoss = hpLossApplied + shieldAbsorbed;
    if (Math.abs(displayDamage - displayedLoss) > EPSILON) {
        throw new Error(`[core/225] 伤害结算不守恒: 展示=${displayDamage}, 实扣+护盾=${displayedLoss}`);
    }
    return { dmg, dead, cappedLoss, hpLossApplied, shieldAbsorbed, hpAfterHit, hpBefore, displayDamage };
}
