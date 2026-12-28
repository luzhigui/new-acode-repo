export const VER = 'tests/health-rules/9150-damage-printed-vs-hp.js V1.0.1';
import { collectNodesGrouped, plain } from '../9003health-utils.js';
import { isNum } from '../_lib/health-rule-helpers.mjs';
const TOL = 1; // 显示颗粒度（点）
const ABSORB_RE = /护盾吸收\s*(\d+(?:\.\d+)?)\s*点伤害|抵挡\s*(\d+(?:\.\d+)?)\s*点|全部抵挡（(\d+(?:\.\d+)?)\s*点/;
export const rule303 = {
    group: '伤害数值与取整',
    name: '伤害印数与血条实落同源(回归)',
    test: function (ctx, log) {
        const nodes = collectNodesGrouped(log);
        if (nodes.length === 0) return 'skip';
        function absorbNear(gi, amount) {
            const top = Array.isArray(log) ? log : [];
            for (let k = gi + 1; k <= gi + 3 && k < top.length; k++) {
                const t = plain(top[k] && top[k].text);
                const m = t.match(ABSORB_RE);
                if (!m) continue;
                const v = Number(m[1] !== undefined ? m[1] : (m[2] !== undefined ? m[2] : m[3]));
                if (isNum(v) && Math.abs(v - amount) <= TOL + 1e-9) return true;
            }
            return false;
        }
        let saw = 0;
        const fails = [];
        for (const { e, gi } of nodes) {
            if (!e || e.type !== 'damage-text') continue;
            const printed = Number(e.dmg);
            const hpBefore = Number(e.hpBefore);
            const hpAfter = Number(e.hpAfterReal);
            if (!isNum(printed) || !isNum(hpBefore) || !isNum(hpAfter)) continue;
            saw++;
            const txt = plain(e.text);
            const m = txt.match(/造成\s*(-?\d+(?:\.\d+)?)\s*伤害/);
            if (m) {
                const printedText = Number(m[1]);
                if (Math.abs(printedText - printed) > 0.05) {
                    fails.push(`正文印 ${m[1]} ≠ dmg 字段 ${printed}（同一行两套数）`);
                }
            }
            if (e.deadFlag || hpAfter <= 0) continue;
            if (printed > hpBefore + TOL) continue;
            const drop = hpBefore - hpAfter;
            const gap = Math.abs(drop - printed);
            if (gap <= TOL + 1e-9) continue;
            if ((isNum(e._shield) && e._shield > 0) || (isNum(e._permShield) && e._permShield > 0)) continue;
            if (isNum(e.shieldAbsorb) && e.shieldAbsorb > 0 && Math.abs(e.shieldAbsorb - (printed - drop)) <= TOL + 1e-9) continue;
            if (printed > drop && absorbNear(gi, printed - drop)) continue;
            fails.push(`印 ${printed} 而血条实落 ${Math.round(drop * 10) / 10}（差 ${Math.round(gap * 10) / 10} 点，超显示颗粒度 ${TOL} 点）`);
        }
        if (saw === 0) return 'skip';
        if (fails.length) return { fail: true, msg: fails.slice(0, 4).join('；') };
        return 'pass';
    }
};
