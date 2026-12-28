export const VER = 'tests/health-rules/9185-hp-loss-settlement-consistency.js V1.0.1';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { isEmptyList } from '../_lib/health-assert-base.js';
const TOL = 0.11;
const EPS_DEAD = 1e-6;
function num(x) { return typeof x === 'number' && isFinite(x); }
export function auditHpLossSettlementFacts(facts) {
    const fs = facts || [];
    if (isEmptyList(fs)) return 'skip';
    const errs = [];
    let judged = 0;
    for (const f of fs) {
        if (!f || f.factType !== FACT_TYPES.ATTACK) continue;
        const d = f.data || {};
        const dr = d.dmgResult;
        if (!dr || typeof dr !== 'object') continue;
        const { hpBefore, hpAfterHit, hpLossApplied, cappedLoss, dead, shieldAbsorbed, displayDamage } = dr;
        if (!num(hpBefore) || !num(hpAfterHit) || !num(hpLossApplied)) continue;
        judged++;
        const who = ((d.attacker && d.attacker.name) || '?') + '→' + ((d.target && d.target.name) || '?');
        if (hpLossApplied < -TOL) {
            errs.push('负实扣 hpLossApplied=' + hpLossApplied + '（' + who + '）');
            continue;
        }
        if (num(cappedLoss) && cappedLoss < -TOL) {
            errs.push('负上限截断 cappedLoss=' + cappedLoss + '（' + who + '）');
            continue;
        }
        const expectAfter = hpBefore - hpLossApplied;
        if (Math.abs(expectAfter - hpAfterHit) > TOL) {
            errs.push('hpLossApplied 与血量链不一致：' + who + ' hpBefore=' + hpBefore
                + ' - hpLossApplied=' + hpLossApplied + ' ≠ hpAfterHit=' + hpAfterHit
                + '（差 ' + (expectAfter - hpAfterHit).toFixed(3) + '）');
            continue;
        }
        if (num(shieldAbsorbed) && num(displayDamage)) {
            const expectDisplay = hpLossApplied + shieldAbsorbed;
            if (Math.abs(expectDisplay - displayDamage) > TOL) {
                errs.push('displayDamage 与实扣+护盾不守恒：' + who + ' display=' + displayDamage
                    + ' ≠ hpLossApplied+shieldAbsorbed=' + expectDisplay);
                continue;
            }
        }
        if (typeof dead !== 'boolean') {
            errs.push('dmgResult.dead 非布尔：' + who + ' dead=' + String(dead));
            continue;
        }
        if (dead === true && hpAfterHit > EPS_DEAD) {
            errs.push('死亡边界错误：' + who + ' dead=true 但 hpAfterHit=' + hpAfterHit + '（应 ≤0）');
            continue;
        }
        if (dead === false && hpAfterHit <= EPS_DEAD) {
            errs.push('死亡边界错误：' + who + ' dead=false 但 hpAfterHit=' + hpAfterHit + '（应 >0）');
            continue;
        }
        const snap = d.snap;
        if (snap && num(snap.targetHpAfterReal) && Math.abs(snap.targetHpAfterReal - hpAfterHit) > TOL) {
            errs.push('snap.targetHpAfterReal 与 hpAfterHit 不一致：' + who + ' snap='
                + snap.targetHpAfterReal + ' hpAfterHit=' + hpAfterHit);
            continue;
        }
    }
    if (judged === 0) return 'skip';
    if (errs.length) {
        return { fail: true, msg: '伤害结算 hpLossApplied 对账异常 ' + errs.length + ' 处：'
            + errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '') };
    }
    return { fail: false, msg: '伤害结算 hpLossApplied 血量链与死亡边界一致：核对 ' + judged + ' 条 ATTACK' };
}
export const rule340 = {
    group: '伤害结算账实同源',
    name: '伤害结算hpLossApplied与血量链一致(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const r = auditHpLossSettlementFacts(facts);
        if (r === 'skip') return 'skip';
        if (r && r.fail === true) {
            return { fail: true, msg: '伤害结算hpLossApplied对账异常：' + r.msg };
        }
        return { fail: false, msg: (r && r.msg) || '' };
    }
};
