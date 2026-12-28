export const VER = 'tests/health-rules/9184-heal-settlement-hp-consistency.js V1.0.1';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { isEmptyList } from '../_lib/health-assert-base.js';
const HEAL_FAMILY = new Set([
    FACT_TYPES.HEAL, FACT_TYPES.KUAI_LE_HEAL, FACT_TYPES.ENDLESS_BREATH,
    FACT_TYPES.HOT_BLOOD_HEAL, FACT_TYPES.BLOOD_THIRST_LEECH, FACT_TYPES.WEI_LEECH,
    FACT_TYPES.CLAW_HEAL, FACT_TYPES.FLYER_REGEN, FACT_TYPES.PHANTOM_DISGUISE_HEAL,
    FACT_TYPES.WEI_DODGE_LEECH, FACT_TYPES.TAIJI_PUSH_HEAL, FACT_TYPES.SHAOLIN_YIJIN_HEAL
]);
const TOL = 1.05;
export function auditHealSettlementFacts(facts) {
    const fs = facts || [];
    if (isEmptyList(fs)) return 'skip';
    const errs = [];
    let judged = 0;
    for (const f of fs) {
        if (!f || !HEAL_FAMILY.has(f.factType)) continue;
        const d = f.data || {};
        const hb = d.hpBefore, ha = d.hpAfter, he = d.heal;
        if (typeof hb !== 'number' || typeof ha !== 'number' || typeof he !== 'number'
            || !isFinite(hb) || !isFinite(ha) || !isFinite(he)) continue;
        judged++;
        const tag = String(f.factType);
        const who = (d.unitName || d.unitUid || '?');
        if (he < 0) {
            errs.push(tag + ' 负回血 heal=' + he + '（' + who + '）');
            continue;
        }
        if (ha < -0.11) {
            errs.push(tag + ' 回血后血量<0 hpAfter=' + ha + '（' + who + '）');
            continue;
        }
        if (he > 0 && ha <= 0) {
            errs.push(tag + ' 回血>0 但 hpAfter≤0：' + who + ' heal=' + he + ' hpAfter=' + ha);
            continue;
        }
        const diff = ha - hb;
        if (Math.abs(diff - he) > TOL) {
            errs.push(tag + ' 血量差与实落 heal 不一致：' + who + ' hp ' + hb + '→' + ha
                + '（差 ' + diff.toFixed(2) + '）≠ heal ' + he);
        }
    }
    if (judged === 0) return 'skip';
    if (errs.length) {
        return { fail: true, msg: '治疗/吸血结算 HP 对账异常 ' + errs.length + ' 处：' + errs.slice(0, 3).join('；')
            + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '') };
    }
    return { fail: false, msg: '治疗/吸血结算 HP 对账成立：核对 ' + judged + ' 条实落 heal' };
}
export const rule339 = {
    group: '治疗结算账实同源',
    name: '治疗吸血结算HP与实落数值对账(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const r = auditHealSettlementFacts(facts);
        if (r === 'skip') return 'skip';
        if (r && r.fail === true) {
            return { fail: true, msg: '治疗吸血结算HP对账异常：' + r.msg };
        }
        return { fail: false, msg: (r && r.msg) || '' };
    }
};
