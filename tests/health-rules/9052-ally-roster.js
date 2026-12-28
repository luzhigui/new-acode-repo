export const VER = 'tests/health-rules/9052-ally-roster.js V1.0.0';
import { CONFIG as C, getGameData, loadGameData } from '../../core/201-config-5v5.js';
import { GlobalStore } from '../../infra/104-global-store.js';
loadGameData().catch(() => { });
const FORCE_KEYS = ['forceZhang', 'forceWei', 'forceXieXun', 'forceHanLiSa', 'forceSoloWeakElite',
    'forceXiaoZhao', 'forceMingUnit', 'forceWeakElite', 'forcePang'];
function anyForce() {
    try {
        for (var i = 0; i < FORCE_KEYS.length; i++) { if (GlobalStore.get(FORCE_KEYS[i])) return true; }
    } catch (e) { /* 存储未就绪按无强制处理 */ }
    return false;
}
function eliteTierMatch(unit, cfg) {
    if (!unit) return false;
    if (cfg.name === unit.name) return true;
    if (cfg.flag && unit[cfg.flag]) return true;
    if (cfg.flag === 'isXiaoZhaoBrother' && unit.isXiaoZhaoSister) return true;
    return false;
}
export const rule174 = {
    group: '阵容生成回归',
    name: '明教阵容规模与分层(回归)',
    test: function (ctx, log, beforeA) {
        var stage = ctx && ctx.currentStage;
        var A = beforeA || (ctx && ctx.snapshot && ctx.snapshot.ally) || [];
        if (!A.length) {
            return { fail: true, msg: '复发：明教阵容为空 — 第' + stage + '关明教阵容为空（initBattleTeams 未产出我方单位）' };
        }
        if (A.length > 5) {
            return { fail: true, msg: '复发：明教阵容超过 5 人 — 实 ' + A.length + ' 人，建队上限被破坏）' };
        }
        var seen = {}, dup = null;
        for (var i = 0; i < A.length; i++) {
            var n = A[i] && A[i].name;
            if (!n) continue;
            if (seen[n]) { dup = n; break; }
            seen[n] = true;
        }
        if (dup) return { fail: true, msg: '复发：明教阵容出现重名 — 「' + dup + '」（同档抽取去重失效）' };
        var bossCount = 0, xzCount = 0;
        for (var j = 0; j < A.length; j++) {
            var u = A[j];
            if (u && (u.isZhang || u.name === '张无忌')) bossCount++;
            if (u && (u.isXiaoZhaoSister || u.isXiaoZhaoBrother)) xzCount++;
        }
        if (bossCount > 1) {
            return { fail: true, msg: '复发：Boss 张无忌数量越界 — 明教出现 ' + bossCount + ' 个 Boss 张无忌（Boss 独一档被破坏）' };
        }
        if (xzCount > 1) {
            return { fail: true, msg: '复发：小昭形态单位互斥失效 — 明教出现 ' + xzCount + ' 个小昭形态单位（姊/妹互斥失效）' };
        }
        if (anyForce()) return { fail: false };
        var cfgs = C.ELITE_CONFIGS || [];
        var strongCfgs = cfgs.filter(function (c) { return c.tier === 'strong'; });
        var chars;
        try { chars = getGameData().characters || {}; } catch (e) { return 'skip'; }
        var eliteNames = {};
        cfgs.forEach(function (c) { eliteNames[c.name] = true; });
        var weakNames = {};
        for (var wn in C.MING_M) {
            if (chars[wn] && chars[wn].flag && !eliteNames[wn]) weakNames[wn] = true;
        }
        var sc = 0, wc = 0;
        for (var k = 0; k < A.length; k++) {
            if (strongCfgs.some(function (c) { return eliteTierMatch(A[k], c); })) sc++;
            else if (weakNames[A[k] && A[k].name]) wc++;
        }
        if (sc > 2) {
            return { fail: true, msg: '复发：强精英档位越界 — 明教强精英 ' + sc + ' 名（上限 2 名，双强档位被破坏）' };
        }
        if (wc > 2) {
            return { fail: true, msg: '复发：弱精英档位越界 — 明教弱精英 ' + wc + ' 名（上限 2 名，M104 档位被破坏）' };
        }
        return { fail: false };
    }
};
export const rule175 = {
    group: '阵容生成回归',
    name: '明教阵容名字来源(回归)',
    test: function (ctx, log, beforeA) {
        var stage = ctx && ctx.currentStage;
        var A = beforeA || (ctx && ctx.snapshot && ctx.snapshot.ally) || [];
        if (!A.length) return 'skip';
        var chars;
        try { chars = getGameData().characters || {}; } catch (e) { return 'skip'; }
        var allowed = {};
        (C.ELITE_CONFIGS || []).forEach(function (c) { allowed[c.name] = true; });
        var eliteNames = {};
        (C.ELITE_CONFIGS || []).forEach(function (c) { eliteNames[c.name] = true; });
        for (var wn in C.MING_M) {
            if (chars[wn] && chars[wn].flag && !eliteNames[wn]) allowed[wn] = true;
        }
        ['周颠', '说不得', '彭莹玉', '张中', '反伤弟子'].forEach(function (n) { allowed[n] = true; });
        for (var pn in C.MING_POOL_TIER) {
            var t = C.MING_POOL_TIER[pn];
            if (t >= 95 && t <= 104 && !(chars[pn] && chars[pn].flag)) allowed[pn] = true;
        }
        allowed['小昭·姊'] = true;
        allowed['小昭·妹'] = true;
        try {
            if (GlobalStore.get('forceMingUnit')) allowed[GlobalStore.get('forceMingUnit')] = true;
        } catch (e) { /* 忽略 */ }
        for (var i = 0; i < A.length; i++) {
            var n = A[i] && A[i].name;
            if (!n) continue;
            if (!allowed[n]) {
                return { fail: true, msg: '复发：阵容出现池外名字 — 明教第' + stage + '关出现池外名字「' + n + '」（不在精英/弱精英/带技能兵/普通池名单）' };
            }
        }
        return { fail: false };
    }
};
