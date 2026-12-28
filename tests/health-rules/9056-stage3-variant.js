export const VER = 'tests/health-rules/9056-stage3-variant.js V1.1.1';
import { CONFIG as C, getGameData, loadGameData } from '../../core/201-config-5v5.js';
loadGameData().catch(() => { });
function namedElitesOf(squad, chars) {
    return (squad || []).filter(function (it) {
        if (!it || typeof it !== 'object' || !it.name) return false;
        var c = chars[it.name];
        if (!c) return false;
        return c.named === true || !!c.fixedStats;
    }).map(function (it) { return it.name; });
}
export const rule181 = {
    group: '阵容生成回归',
    name: '关卡变体可辨识性(回归)',
    test: function (ctx, log, beforeA, beforeE) {
        var data;
        try { data = getGameData(); } catch (e) { return 'skip'; }
        var chars = data.characters || {};
        var byStage = C.ENCOUNTER_VARIANTS || {};
        var stageKeys = Object.keys(byStage).filter(function (k) { return byStage[k] && byStage[k].length; });
        if (!stageKeys.length) return 'skip';
        for (var i = 0; i < stageKeys.length; i++) {
            var st = stageKeys[i];
            var vars = byStage[st];
            var sets = vars.map(function (v) { return namedElitesOf(v && v.squad, chars); });
            for (var j = 0; j < sets.length; j++) {
                if (!sets[j].length) {
                    return { fail: true, msg: '复发：变体缺具名精英 — 第' + st + '关变体' + (j + 1) + ' 未配具名（不可替换）精英（该变体无法被任何名字反推，跑批分桶口径失效）' };
                }
                for (var k = 0; k < j; k++) {
                    if (sets[k].join('|') === sets[j].join('|')) {
                        return { fail: true, msg: '复发：变体具名精英完全重合 — 第' + st + '关变体' + (k + 1) + ' 与变体' + (j + 1) + ' 的具名精英完全相同（按名反推必然打架）' };
                    }
                }
            }
        }
        var stage = ctx && ctx.currentStage;
        var mine = byStage[stage];
        if (!mine || !mine.length) return { fail: false };
        var E = beforeE || (ctx && ctx.snapshot && ctx.snapshot.enemy) || [];
        if (!E.length) return 'skip';
        var names = {};
        E.forEach(function (u) { if (u && u.name) names[u.name] = true; });
        var mineSets = mine.map(function (v) { return namedElitesOf(v && v.squad, chars); });
        var matched = mineSets.some(function (set) { return set.every(function (n) { return names[n]; }); });
        if (!matched) {
            return { fail: true, msg: '复发：变体未成套下发 — 第' + stage + '关变体未成套下发（两套变体自带的具名精英都不在场）' };
        }
        return { fail: false };
    }
};
