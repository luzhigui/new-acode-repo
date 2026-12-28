export const VER = 'tests/health-rules/9035-endless-breath-gain.js V6.2.2';
import { collectNodes, plain } from '../9003health-utils.js';
import { getSkillParams } from '../../core/201-config-5v5.js';
const P_FALLBACK = { healAtkDiv: 20, healDefDiv: 10, overflowAtkDiv: 10, overflowDefDiv: 5, minBonus: 1 };
const EPS = 0.2;          // 渲染只保留 1 位小数 + 引擎侧 Math.round 落账
const MIN_SAMPLES = 8;    // 系数核对最少样本（少于这个数中位比不稳，宁可只做逐条校验）
const DIV_TOL = 0.12;     // 「实际/期望」中位比允许偏离 1 的幅度（12%，与 EPS 同量级）
function params() {
    let s = null;
    try { s = getSkillParams('张三丰', 'endlessBreath') || null; } catch (e) { s = null; }
    const out = {};
    for (const k of Object.keys(P_FALLBACK)) {
        out[k] = (s && typeof s[k] === 'number' && isFinite(s[k])) ? s[k] : P_FALLBACK[k];
    }
    out._fromContent = !!(s && typeof s.healAtkDiv === 'number');
    return out;
}
function gainOf(amount, div, minBonus) { return amount > 0 ? Math.max(minBonus, amount / div) : 0; }
export const rule101 = {
    group: '精英技能回归',
    name: '张三丰生生不息回血转攻防量(回归)',
    test: function(ctx, log) {
        var p = params();
        var nodes = collectNodes(log);
        var rows = [];
        for (var i = 0; i < nodes.length; i++) {
            var t = plain(nodes[i] && nodes[i].text);
            if (!t || t.indexOf('☯ 生生不息：') === -1) continue;
            var healM = t.match(/回复(\d+(?:\.\d+)?)点生命/);
            var heal = healM ? parseFloat(healM[1]) : 0;   // 「生命已满」→ 0
            var ovM = t.match(/，溢出(\d+(?:\.\d+)?)点/);
            var ov = ovM ? parseFloat(ovM[1]) : 0;
            var ovPos = t.indexOf('，溢出');
            var selfSeg = ovPos >= 0 ? t.substring(0, ovPos) : t;
            var sbp = selfSeg.lastIndexOf('（'), sbpe = selfSeg.indexOf('）', sbp);
            var bonusTxt = (sbp >= 0 && sbpe > sbp) ? selfSeg.substring(sbp + 1, sbpe) : '';
            var aM = bonusTxt.match(/攻\+([\d.]+)/);
            var dM = bonusTxt.match(/防\+([\d.]+)/);
            if (!aM && !dM) continue; // 解析不出加成（格式变了）→ 不猜
            var atk = aM ? parseFloat(aM[1]) : 0;
            var def = dM ? parseFloat(dM[1]) : 0;
            var who = t.substring(t.indexOf('☯ 生生不息：') + 6).split(' ')[0];
            if (atk > 0 && def > 0) {
                return { fail: true, msg: '复发：生生不息同时给攻防：第' + i + '条 ' + who + ' 生生不息同时给了 攻+' + atk + ' 防+' + def
                    + '（V6.14.7 起每次触发应只给一边）' };
            }
            if (heal === 0 && ov === 0 && (atk > 0 || def > 0)) {
                return { fail: true, msg: '复发：生生不息无源加成：第' + i + '条 ' + who + ' 生生不息在「无回血且无溢出」时仍给了加成（攻+'
                    + atk + ' 防+' + def + '，无源之水）' };
            }
            rows.push({ i: i, who: who, heal: heal, ov: ov, atk: atk, def: def, gain: atk > 0 ? atk : def, side: atk > 0 ? 'atk' : 'def' });
        }
        if (rows.length === 0) return 'skip'; // 本场没有可校验的生生不息加成
        var violations = [];
        for (var r = 0; r < rows.length; r++) {
            var row = rows[r];
            var exp = row.side === 'atk'
                ? gainOf(row.heal, p.healAtkDiv, p.minBonus) + gainOf(row.ov, p.overflowAtkDiv, p.minBonus)
                : gainOf(row.heal, p.healDefDiv, p.minBonus) + gainOf(row.ov, p.overflowDefDiv, p.minBonus);
            if (row.gain > 0 && row.gain - exp > Math.max(EPS, exp * 0.05)) {
                violations.push('第' + row.i + '条 ' + row.who + ' 回复' + row.heal + '/溢出' + row.ov + ' 得' + row.side + '+' + row.gain
                    + '，按 content（' + (row.side === 'atk' ? 'atk ' + p.healAtkDiv + '/' + p.overflowAtkDiv : 'def ' + p.healDefDiv + '/' + p.overflowDefDiv)
                    + '，地板' + p.minBonus + '）应为 ' + Math.round(exp * 10) / 10);
            }
        }
        var sideStats = {};
        for (var s = 0; s < rows.length; s++) {
            var rw = rows[s];
            var divH = rw.side === 'atk' ? p.healAtkDiv : p.healDefDiv;
            var divO = rw.side === 'atk' ? p.overflowAtkDiv : p.overflowDefDiv;
            if (rw.heal < p.minBonus * divH || rw.ov < p.minBonus * divO) continue;  // 触地板 → 非线性，不入回归
            var key = rw.side;
            (sideStats[key] = sideStats[key] || { xs: [], ys: [] });
            sideStats[key].xs.push([rw.heal, rw.ov]);
            sideStats[key].ys.push(rw.gain);
        }
        var drift = [];
        for (var k in sideStats) {
            var st = sideStats[k];
            if (st.xs.length < MIN_SAMPLES) continue;
            var ratios = [];
            for (var q = 0; q < st.xs.length; q++) {
                var x1 = st.xs[q][0], x2 = st.xs[q][1], y = st.ys[q];
                var pred = x1 / (k === 'atk' ? p.healAtkDiv : p.healDefDiv) + x2 / (k === 'atk' ? p.overflowAtkDiv : p.overflowDefDiv);
                if (pred > 0) ratios.push(y / pred);
            }
            ratios.sort(function(a, b) { return a - b; });
            var med = ratios.length ? ratios[Math.floor(ratios.length / 2)] : 1;
            if (Math.abs(med - 1) > DIV_TOL) {
                drift.push('侧=' + k + ' 实际/期望 中位比 ' + Math.round(med * 1000) / 1000 + '（' + st.xs.length
                    + ' 条触底以上样本，偏离 ±' + Math.round(DIV_TOL * 100) + '% 即判）');
            }
        }
        if (violations.length > 0) {
            return { fail: true, msg: '复发：生生不息加成与 content 公式不符 ' + violations.length + '/' + rows.length + ' 条 —— '
                + violations.slice(0, 3).join(' ； ') };
        }
        if (drift.length > 0) {
            return { fail: true, msg: '复发：生生不息系数与 content 不符（引擎或 fact 用了旧系数）—— ' + drift.join(' ； ') };
        }
        return { fail: false };
    }
};
