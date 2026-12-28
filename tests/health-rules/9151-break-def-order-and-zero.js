export const VER = 'tests/health-rules/9151-break-def-order-and-zero.js V1.0.1';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { collectNodesGrouped, plain } from '../9003health-utils.js';
import { isNum } from '../_lib/health-rule-helpers.mjs';
const DAMAGE_AFTER = new Set([
    FACT_TYPES.RONG_HUI_BONUS,
    FACT_TYPES.METEOR_SHOWER_SPLASH,
    FACT_TYPES.WIND_ASSAULT_SPLASH,
    FACT_TYPES.DISCIPLE_REBOUND,
    FACT_TYPES.HORSE_REBOUND,
    FACT_TYPES.FORTIFY_REBOUND,
    FACT_TYPES.WEI_LEECH
]);
export const rule304 = {
    group: '伤害数值与取整',
    name: '破防条目时序与零减防静默(回归)',
    test: function (ctx, log) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        const groups = collectNodesGrouped(log);
        const badGroups = new Set();
        {
            const byGi = new Map();
            for (const { e, gi } of groups) {
                if (!byGi.has(gi)) byGi.set(gi, []);
                byGi.get(gi).push(e);
            }
            for (const list of byGi.values()) {
                let bdIdx = -1, dmgIdx = -1;
                list.forEach((e, i) => {
                    const t = plain(e && e.text);
                    if (bdIdx < 0 && /破防：/.test(t)) bdIdx = i;
                    if (dmgIdx < 0 && e && e.type === 'damage-text') dmgIdx = i;
                });
                if (bdIdx >= 0 && dmgIdx >= 0 && bdIdx > dmgIdx) badGroups.add(list);
            }
        }
        let saw = 0;
        const fails = [];
        for (const f of facts) {
            if (!f || f.factType !== FACT_TYPES.ATTACK) continue;
            const d = f.data || {};
            const calc = d.dmgCalc || {};
            const entries = Array.isArray(d.entries) ? d.entries : [];
            const bdIdx = entries.findIndex(e => e && e.factType === FACT_TYPES.BREAK_DEF);
            const defReduced = calc.defReduced;
            const round = isNum(d.round) ? d.round : '';
            if (bdIdx >= 0) {
                saw++;
                const bd = entries[bdIdx].data || {};
                const reduce = bd.reduce;
                const before = entries.slice(0, bdIdx);
                const badBefore = before.filter(x => x && (DAMAGE_AFTER.has(x.factType) || (x.type === 'damage-text')));
                if (badBefore.length > 0) {
                    fails.push(`本击破防排在第 ${bdIdx} 位，前有伤害结算条目 ${badBefore.length} 条（破防必须早于命中结算）`);
                }
                if (!isNum(reduce) || reduce <= 0) {
                    fails.push(`破防 reduce=${String(reduce)} 非法（必须 >0；0 应静默不产条目）`);
                } else {
                    if (Math.abs(reduce - Math.round(reduce)) > 1e-9) {
                        fails.push(`破防 reduce=${reduce} 非整数（取整口径失守）`);
                    }
                    if (!isNum(defReduced) || Math.abs(defReduced - reduce) > 1e-9) {
                        fails.push(`破防声明 ${reduce} ≠ 实际减防 ${String(defReduced)}（条目与实落不同源）`);
                    }
                }
            } else {
                if (isNum(defReduced) && defReduced > 0) {
                    saw++;
                    fails.push(`本击实际减防 ${defReduced} 却没有 BREAK_DEF 条目（漏账）`);
                }
            }
        }
        if (badGroups.size > 0) {
            saw += badGroups.size;
            fails.push(`${badGroups.size} 个攻击组的破防行排在伤害行之后（应在前）`);
        }
        if (saw === 0) return 'skip';
        if (fails.length) return { fail: true, msg: fails.slice(0, 4).join('；') };
        return 'pass';
    }
};
