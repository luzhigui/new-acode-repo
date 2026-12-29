export const VER = 'tests/health-rules/9054-enemy-stage-roster.js V1.0.1';
import { CONFIG as C, getGameData, loadGameData } from '../../core/201-config-5v5.js';
import { GlobalStore } from '../../infra/104-global-store.js';
import { squadsOfStage } from '../_lib/health-rule-helpers.mjs';
loadGameData().catch(() => { });
function namedOfSquad(squad, chars) {
    return squad.filter(function (it) {
        return it && typeof it === 'object' && it.name && chars[it.name] && chars[it.name].named === true;
    }).map(function (it) { return it.name; });
}
export const rule177 = {
    group: '阵容生成回归',
    name: '六大派关卡固定精英必到(回归)',
    test: function (ctx, log, beforeA, beforeE) {
        var stage = ctx && ctx.currentStage;
        var E = beforeE || (ctx && ctx.snapshot && ctx.snapshot.enemy) || [];
        if (!E.length) return 'skip';
        var squads = squadsOfStage(stage);
        if (!squads) return 'skip';
        var chars;
        try { chars = getGameData().characters || {}; } catch (e) { return 'skip'; }
        var requiredSets = squads.map(function (sq) { return namedOfSquad(sq, chars); });
        if (requiredSets.every(function (s) { return s.length === 0; })) return { fail: false };
        var names = {};
        E.forEach(function (u) { if (u && u.name) names[u.name] = true; });
        var matched = requiredSets.some(function (set) { return set.every(function (n) { return names[n]; }); });
        if (matched) return { fail: false };
        var missText = requiredSets.map(function (set, i) {
            var miss = set.filter(function (n) { return !names[n]; });
            return (requiredSets.length > 1 ? '变体' + (i + 1) + ' 缺 ' : '缺 ') + miss.join(',');
        }).join(' / ');
        return { fail: true, msg: '复发：第' + stage + '关该出的具名固定精英缺席（' + missText + '，额外混入顶掉了关卡固定精英）' };
    }
};
export const rule178 = {
    group: '阵容生成回归',
    name: '关卡解锁闸·后段精英不得提前(回归)',
    test: function (ctx, log, beforeA, beforeE) {
        var stage = ctx && ctx.currentStage;
        var E = beforeE || (ctx && ctx.snapshot && ctx.snapshot.enemy) || [];
        if (!E.length) return 'skip';
        // 第1关是随机精英关（content encounters.randomEliteStages=[1]）：M100~M115 全开放，任意具名精英都可出，解锁闸不适用。
        if (Array.isArray(C.RANDOM_ELITE_STAGES) && C.RANDOM_ELITE_STAGES.indexOf(stage) !== -1) return 'skip';
        var data;
        try { data = getGameData(); } catch (e) { return 'skip'; }
        var pools = C.ELITE_POOL || {};
        var first = {};
        for (var key in pools) {
            var st = Number(key);
            var list = pools[key] || [];
            for (var i = 0; i < list.length; i++) {
                var n = list[i] && list[i].name;
                if (!n) continue;
                if (first[n] == null || st < first[n]) first[n] = st;
            }
        }
        if (Object.keys(first).length === 0) return 'skip';
        var forced = null;
        try { forced = GlobalStore.get('forceWeakElite'); } catch (e) { /* 忽略 */ }
        for (var j = 0; j < E.length; j++) {
            var u = E[j];
            if (!u || !u.name) continue;
            if (forced && u.name === forced) continue;   // dev 强制通道不受关卡过滤（330 L457-458）
            var from = first[u.name];
            if (from != null && stage < from) {
                return { fail: true, msg: '复发：第' + stage + '关提前出现第' + from + '关专属精英「' + u.name + '」（stageAllows 关卡解锁闸被绕过）' };
            }
        }
        return { fail: false };
    }
};
