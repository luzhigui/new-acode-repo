export const VER = 'tests/health-rules/9036-meteor-growth-dup.js V1.2.1';
import { collectNodes, plain } from '../9003health-utils.js';
export function assessFacts(facts) {
    if (!Array.isArray(facts) || facts.length === 0) return null;
    var rows = [];
    for (var i = 0; i < facts.length; i++) {
        var f = facts[i];
        if (!f || f.factType !== 'meteorSplashGrowth') continue;
        var d = f.data || {};
        // V1.2.1：保留原始 fact 下标；只有真相邻两条才是同一笔重复发射。
        //   每次攻击各发一条 meteorSplashGrowth（中间隔着 attack / meteorShowerSplash）属正常成长。
        rows.push({ idx: i, name: d.unitName, growth: d.growth });
    }
    if (rows.length === 0) return null;
    for (var a = 0; a < rows.length; a++) {
        var nm = rows[a].name;
        if (typeof nm !== 'string' || !nm.trim() || nm === 'undefined' || nm === 'null') {
            return { fail: true, msg: '复发：流星成长 fact 缺 unitName（growth=' + rows[a].growth
                + '）—— render/412 会渲染成「⚡ undefined 攻击+N」，玩家看不出是谁加了攻' };
        }
    }
    for (var b = 1; b < rows.length; b++) {
        if (rows[b].idx !== rows[b - 1].idx + 1) continue;
        if (rows[b].name === rows[b - 1].name && rows[b].growth === rows[b - 1].growth) {
            return { fail: true, msg: '复发：同一笔流星成长被发了两遍 fact（' + rows[b].name
                + ' 攻击+' + rows[b].growth + ' 两条紧邻）—— 战报会重复、数值看着像翻倍；应只保留一个发射口' };
        }
    }
    return { fail: false };
}
export const rule102 = {
    group: '战报渲染回归',
    name: '流星溅射成长渲染形态(单位名/重复)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var factSide = assessFacts(facts);
        if (factSide && factSide.fail) return { fail: true, msg: `流星溅射成长渲染形态：${factSide.msg}` };
        if (factSide && !factSide.fail) return { fail: false };
        var nodes = collectNodes(log);
        var growths = [];  // { idx, name, n, kind:'info'|'splash' }
        for (var i = 0; i < nodes.length; i++) {
            var t = plain(nodes[i] && nodes[i].text);
            if (!t) continue;
            var gm = t.match(/⚡\s*(.*?)\s*攻击([+＋\-−])\s*(\d+(?:\.\d+)?)/);
            if (!gm) continue;
            growths.push({
                idx: i,
                name: String(gm[1] || '').trim(),
                n: Math.abs(parseFloat(gm[3])),
                kind: t.indexOf('溅射') !== -1 ? 'splash' : 'info'
            });
        }
        if (growths.length === 0) {
            return { fail: false, observe: '本场零样本：既无 METEOR_SPLASH_GROWTH fact，也无「⚡ X 攻击±N」成长行 —— 本规则当前无法取证（见转交：主代码引用的 atkPerSplash 键已不存在）' };
        }
        for (var a = 0; a < growths.length; a++) {
            var g0 = growths[a];
            if (!g0.name || g0.name === 'undefined' || g0.name === 'null') {
                return { fail: true, msg: '复发：第' + g0.idx + '条战报的成长行「⚡ ' + (g0.name || '')
                    + ' 攻击+' + g0.n + '」缺少单位名（factData 未带 unitName，玩家看不出是谁加了攻）' };
            }
        }
        for (var b = 0; b < growths.length; b++) {
            if (growths[b].kind !== 'info') continue;
            var gi = growths[b];
            for (var c = 0; c < growths.length; c++) {
                var gs = growths[c];
                if (gs.kind !== 'splash' || gs.n !== gi.n) continue;
                if (Math.abs(gs.idx - gi.idx) > 2) continue;
                return { fail: true, msg: '复发：同一笔流星成长被渲染了两遍（溅射行尾「⚡ ' + gs.name + ' 攻击+' + gs.n
                    + '」+ 紧随的独立行「⚡ ' + gi.name + ' 攻击+' + gi.n + '」）'
                    + ' —— 战报重复、数值看着像翻倍；应只保留一处渲染出口' };
            }
        }
        return { fail: false };
    }
};

// V1.2.1 自检：每次独立攻击各发一条成长（中间隔 attack/splash）不算重复；真相邻双发仍红；缺名仍红。
export function selftest() {
    var ok = 0, total = 3;
    var separated = [
        { factType: 'attack', data: {} },
        { factType: 'meteorShowerSplash', data: {} },
        { factType: 'meteorSplashGrowth', data: { unitName: '彭莹玉', growth: 2 } },
        { factType: 'attack', data: {} },
        { factType: 'meteorShowerSplash', data: {} },
        { factType: 'meteorSplashGrowth', data: { unitName: '彭莹玉', growth: 2 } }
    ];
    var r1 = assessFacts(separated);
    if (r1 && r1.fail === false) ok++; else console.log('❌ selftest1 跨攻击同名同成长应过:', JSON.stringify(r1));
    var adjacent = [
        { factType: 'meteorSplashGrowth', data: { unitName: '彭莹玉', growth: 2 } },
        { factType: 'meteorSplashGrowth', data: { unitName: '彭莹玉', growth: 2 } }
    ];
    var r2 = assessFacts(adjacent);
    if (r2 && r2.fail === true) ok++; else console.log('❌ selftest2 真相邻双发应红:', JSON.stringify(r2));
    var noName = [
        { factType: 'meteorSplashGrowth', data: { unitName: '', growth: 2 } }
    ];
    var r3 = assessFacts(noName);
    if (r3 && r3.fail === true) ok++; else console.log('❌ selftest3 缺 unitName 应红:', JSON.stringify(r3));
    console.log((ok === total ? '✅' : '❌') + ' 9036 --selftest ' + ok + '/' + total + ' PASS（跨攻击独立成长不误报 / 真相邻双发仍红 / 缺 unitName 仍红）');
    return ok === total;
}
if (process.argv.includes('--selftest')) process.exit(selftest() ? 0 : 1);
