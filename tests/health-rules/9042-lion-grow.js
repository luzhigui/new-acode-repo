export const VER = 'tests/health-rules/9042-lion-grow.js V1.0.0';
import { plain } from '../9003health-utils.js';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const rule108 = {
    group: '数值回归',
    name: '幼狮成长数值(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        const grows = [];
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (f && f.factType === FACT_TYPES.LION_GROW) grows.push(f.data || {});
        }
        if (grows.length === 0) return 'skip';
        const logText = (Array.isArray(log) ? log : []).map(e => plain(e && e.text)).join('\n');
        const renderSet = new Set();
        const renderPosSeen = new Set();
        const gr = /幼狮成长为[^\n（]*（(\d+) 号位）：攻 (\d+) \/ 防 (\d+) \/ 血 (\d+)/g;
        let gm;
        while ((gm = gr.exec(logText)) !== null) {
            const p = parseInt(gm[1], 10), a = parseInt(gm[2], 10), b = parseInt(gm[3], 10), c = parseInt(gm[4], 10);
            renderSet.add(p + '|' + a + '|' + b + '|' + c);
            renderPosSeen.add(p);
        }
        let checked = 0;
        for (let i = 0; i < grows.length; i++) {
            const d = grows[i];
            if (typeof d.atkDelta !== 'number' || !isFinite(d.atkDelta) || d.atkDelta <= 0) {
                return { fail: true, msg: '复发：幼狮成长 atkDelta=' + d.atkDelta + '（非正/非数）' };
            }
            if (typeof d.defDelta !== 'number' || !isFinite(d.defDelta) || d.defDelta <= 0) {
                return { fail: true, msg: '复发：幼狮成长 defDelta=' + d.defDelta + '（非正/非数）' };
            }
            if (typeof d.maxHpDelta !== 'number' || !isFinite(d.maxHpDelta) || d.maxHpDelta <= 0) {
                return { fail: true, msg: '复发：幼狮成长 maxHpDelta=' + d.maxHpDelta + '（非正/非数）' };
            }
            if (typeof d.pos !== 'number' || !Number.isInteger(d.pos) || d.pos < 1 || d.pos > 9) {
                return { fail: true, msg: '复发：幼狮成长落点 pos=' + d.pos + '（合法 1~9 整数）' };
            }
            const sig = d.pos + '|' + d.atk + '|' + d.def + '|' + d.maxHp;
            if (renderSet.has(sig)) {
            } else if (renderPosSeen.has(d.pos)) {
                return { fail: true, msg: '复发：幼狮成长渲染文案漂移：落点 ' + d.pos + ' 的渲染文案 攻/防/血 与 fact 绝对目标 '
                    + d.atk + '/' + d.def + '/' + d.maxHp + ' 不符（渲染漂移）' };
            }
            checked++;
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
