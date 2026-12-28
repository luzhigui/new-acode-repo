export const VER = 'tests/health-rules/9073-tangwenliang-huichun.js V1.0.0';
import { FACT_TYPES, ROLE_TYPES } from '../../infra/106-battle-enums.js';
import { getSkillParams } from '../../core/201-config-5v5.js';
import { getRoleBonus } from '../../core/202-unit.js';
function num(v) {
    if (typeof v === 'number') return v;
    if (typeof v !== 'string') return null;
    var s = v.replace(/[^\d.\-]/g, '');
    if (!s) return null;
    var n = parseFloat(s);
    return isNaN(n) ? null : n;
}
function foldTotals(hpStart, maxHp, hc, limit) {
    var out = [];
    var vhp = hpStart;
    var total = 0;
    for (var k = 1; k <= limit; k++) {
        var ratio = (vhp < maxHp * hc.lowHpThreshold) ? hc.lostHpPctLow : hc.lostHpPct;
        var healed = Math.floor((maxHp - vhp) * ratio);
        total += healed;
        vhp = Math.min(maxHp, vhp + healed);
        out.push(total);
        if (healed <= 0) break;
    }
    return out;
}
function latestMaxHp(facts, idx, unitName) {
    for (var i = idx - 1; i >= 0; i--) {
        var f = facts[i];
        if (!f || !f.data) continue;
        if (f.factType !== FACT_TYPES.ATTACK) continue;
        var d = f.data;
        if (d.attacker && d.attacker.name === unitName && d.attacker.maxHp != null) return d.attacker.maxHp;
        if (d.target && d.target.name === unitName && d.target.maxHp != null) return d.target.maxHp;
    }
    return null;
}
export const rule196 = {
    group: '技能效果回归',
    name: '唐文亮回春术逐层回血(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!facts || facts.length === 0) return 'skip';
        var hc = getSkillParams('唐文亮', 'huiChunShu') || {};
        var lostHpPct = (hc.lostHpPct != null) ? hc.lostHpPct : 0.15;
        var lostHpPctLow = (hc.lostHpPctLow != null) ? hc.lostHpPctLow : 0.25;
        var lowHpThreshold = (hc.lowHpThreshold != null) ? hc.lowHpThreshold : 0.3;
        var p = { lostHpPct: lostHpPct, lostHpPctLow: lostHpPctLow, lowHpThreshold: lowHpThreshold };
        var samples = 0, debuffed = 0;
        for (var i = 0; i < facts.length; i++) {
            var f = facts[i];
            if (!f || f.factType !== FACT_TYPES.HEAL || !f.data) continue;
            if (f.data.label !== '回春术') continue;
            var heal = num(f.data.heal);
            if (heal == null || heal <= 0) continue;
            var hpBefore = num(f.data.hpBefore);
            var hpAfter = num(f.data.hpAfter);
            if (hpBefore != null && hpAfter != null) {
                samples++;
                if (Math.abs((hpAfter - hpBefore) - heal) > 1) {
                    return { fail: true, msg: '复发：回春术 hpAfter−hpBefore=' + (hpAfter - hpBefore) + ' ≠ heal=' + heal + '（播报/落账不同源）' };
                }
            } else {
                continue;
            }
            var maxHp = latestMaxHp(facts, i, f.data.unitName || '唐文亮');
            if (maxHp == null || !(maxHp > 0) || maxHp < hpBefore) continue;   // 观测缺口，跳过
            samples++;
            var wb = 0;
            try { wb = getRoleBonus(ROLE_TYPES.WARRIOR).maxHp || 0; } catch (e) { wb = 0; }
            var candidates = [maxHp];
            if (wb > 0) candidates.push(maxHp + wb);
            var matched = false, bestMsg = '';
            var minAll = Infinity;
            for (var ci = 0; ci < candidates.length; ci++) {
                var M = candidates[ci];
                if (!(M > 0) || M < hpBefore) continue;
                var folds = foldTotals(hpBefore, M, p, 30);
                var minFold = folds.length ? folds[0] : 0;
                if (minFold < minAll) minAll = minFold;
                for (var k = 0; k < folds.length; k++) {
                    if (Math.abs(heal - folds[k]) <= 1) { matched = true; break; }
                }
                if (matched) break;
                if (!bestMsg) {
                    var ratio = (hpBefore < M * lowHpThreshold) ? lostHpPctLow : lostHpPct;
                    var one = Math.floor((M - hpBefore) * ratio);
                    bestMsg = '回血 ' + heal + ' 不在配置复利档位（maxHp=' + M + '，hp=' + hpBefore + '，单层应为 ' + one + '，档位上限 ' + folds[folds.length - 1] + '，配置 ' + lostHpPct + '/' + lostHpPctLow + '）';
                }
            }
            if (!matched && heal < minAll && minAll > 0) { debuffed++; continue; }
            if (!matched) {
                return { fail: true, msg: '复发：回春术逐层回血异常 — ' + bestMsg };
            }
        }
        if (samples === 0) return 'skip';
        return { fail: false };
    }
};
