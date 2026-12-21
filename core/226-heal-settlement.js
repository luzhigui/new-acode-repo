// core/226-heal-settlement.js — 回血 / 吸血统一结算结果纯函数（实落 / 前后端点 / 上限增量 / 减疗原因）
// 预估字节数：约 3.3 KB（3398 字节）
// V1.0.0 | 2026-12-21 HEAL/LEECH 共用同一结果结构：core/217 产出，账本、fact、战报只读实落值
export const VER = 'core/226-heal-settlement.js V1.0.0';

import { fmtHp } from '../infra/102-core-utils.js';

/**
 * @typedef {Object} HealSettlementInput
 * @property {number} hpBefore 应用前真实血量
 * @property {number} hpAfter 应用后真实血量
 * @property {number} [nominal] 应发额度（缺口夹取 / 减疗前的声明值）
 * @property {number} [maxHpBefore] 应用前上限（仅上限成长通道）
 * @property {number} [maxHpAfter] 应用后上限（仅上限成长通道）
 */

/**
 * @typedef {Object} HealSettlement
 * @property {number} actual 真实落地量（应用前后实数差取整）
 * @property {number} hpBefore 应用前真实血量
 * @property {number} hpAfter 应用后真实血量
 * @property {number} nominal 应发额度
 * @property {number|null} maxHpDelta 上限实际增量（非上限通道为 null）
 * @property {number|null} newMaxHp 应用后上限取整（非上限通道为 null）
 * @property {string[]} mods 减疗原因清单
 */

/**
 * 回血 / 吸血结果唯一计算口。只做数学，不读写单位、事件、RNG 或日志。
 * @param {HealSettlementInput} input
 * @returns {HealSettlement}
 */
export function resolveHealSettlement({ hpBefore, hpAfter, nominal = 0, maxHpBefore, maxHpAfter }) {
    const actual = Math.max(0, Math.round(hpAfter - hpBefore));
    const trackedMaxHp = typeof maxHpBefore === 'number' && typeof maxHpAfter === 'number';
    return {
        actual,
        hpBefore,
        hpAfter,
        nominal,
        maxHpDelta: trackedMaxHp ? Math.max(0, maxHpAfter - maxHpBefore) : null,
        newMaxHp: trackedMaxHp ? Math.floor(maxHpAfter) : null,
        mods: []
    };
}

/**
 * 补上减疗原因。nearFullFallback=true 时，无减疗但实落小于应发 → 记「接近满血」（HEAL 口径）。
 * @param {HealSettlement} settled
 * @param {string[]} mods
 * @param {{ nearFullFallback?: boolean }} [opts]
 * @returns {HealSettlement}
 */
export function attachHealMods(settled, mods, opts = {}) {
    let list = Array.isArray(mods) ? mods.slice() : [];
    if (opts.nearFullFallback && list.length === 0 && settled.nominal > settled.actual) list = ['接近满血'];
    return { ...settled, mods: list };
}

/**
 * 把统一结果写进 factData：heal 恒为实落值，端点取结算后真实血量。
 * @param {Object} factData
 * @param {HealSettlement} settled
 * @param {{ writeNominal?: boolean, writeMaxHp?: boolean }} [opts]
 */
export function writeHealFactData(factData, settled, opts = {}) {
    if (!factData) return;
    factData.heal = settled.actual;
    factData.hpBefore = fmtHp(settled.hpBefore);
    factData.hpAfter = fmtHp(settled.hpAfter);
    if (opts.writeNominal) {
        factData.healActual = settled.actual;
        factData.healNominal = settled.nominal;
    }
    if (opts.writeMaxHp) {
        factData.maxHpDelta = settled.maxHpDelta;
        factData.newMaxHp = settled.newMaxHp;
    }
    if (settled.mods.length > 0) factData.healMods = settled.mods;
}