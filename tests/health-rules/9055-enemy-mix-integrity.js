export const VER = 'tests/health-rules/9055-enemy-mix-integrity.js V1.1.0';
import { CONFIG as C, getGameData, loadGameData } from '../../core/201-config-5v5.js';
import { ROLE_TYPES } from '../../infra/106-battle-enums.js';
import { squadsOfStage } from '../_lib/health-rule-helpers.mjs';
loadGameData().catch(() => { });
export const rule179 = {
    group: '阵容生成回归',
    name: '额外混入不增员·不重名(回归)',
    test: function (ctx, log, beforeA, beforeE) {
        var stage = ctx && ctx.currentStage;
        var E = beforeE || (ctx && ctx.snapshot && ctx.snapshot.enemy) || [];
        if (!E.length) return 'skip';
        var squads = squadsOfStage(stage);
        if (!squads) return 'skip';
        var names = {};
        E.forEach(function (u) { if (u && u.name) names[u.name] = true; });
        var bothXuanming = !!(names['鹿杖客'] && names['鹤笔翁']);
        // 玄冥二老配对组占 1 坑出 2 人（modules/363 L98-103）：第1关随机精英关同样会 5 坑出 6 人，不能只按第5关算。
        var extra = bothXuanming ? 1 : 0;
        var lenOk = squads.some(function (sq) { return E.length === sq.length + extra; });
        if (!lenOk) {
            return { fail: true, msg: '复发：额外混入导致增员 — 第' + stage + '关敌方阵容 ' + E.length + ' 人（变体长度 ' + squads.map(function (s) { return s.length; }).join('/') + (extra ? ' +1玄冥补员' : '') + '，额外混入只许替换不增员）' };
        }
        var seen = {}, dup = null;
        for (var i = 0; i < E.length; i++) {
            var n = E[i] && E[i].name;
            if (!n) continue;
            if (seen[n]) { dup = n; break; }
            seen[n] = true;
        }
        if (dup) return { fail: true, msg: '复发：额外混入出现重名 — 第' + stage + '关敌方阵容出现重名「' + dup + '」（混入/玄冥补员去重守卫漏登记）' };
        return { fail: false };
    }
};
export const rule180 = {
    group: '阵容生成回归',
    name: '具名敌方职业与身份一致(回归)',
    test: function (ctx, log, beforeA, beforeE) {
        var stage = ctx && ctx.currentStage;
        var E = beforeE || (ctx && ctx.snapshot && ctx.snapshot.enemy) || [];
        if (!E.length) return 'skip';
        var chars;
        try { chars = getGameData().characters || {}; } catch (e) { return 'skip'; }
        var ROLES = [ROLE_TYPES.WARRIOR, ROLE_TYPES.DEFENDER, ROLE_TYPES.RANGED, ROLE_TYPES.FLYER];
        for (var i = 0; i < E.length; i++) {
            var u = E[i];
            if (!u || !u.name) continue;
            var ch = chars[u.name];
            if (!ch) continue;
            var idRole = ch.role || (ch.tags || []).find(function (t) {
                return ROLES.indexOf(t) !== -1 || t === ROLE_TYPES.JAVELIN;
            });
            if (!idRole) continue;   // 无职业身份（武当/峨眉等纯门派 tag 的杂兵）→ 允许随机，不判
            if (u.name === '何太冲') {
                if (u.role !== ROLE_TYPES.WARRIOR && u.role !== ROLE_TYPES.RANGED) {
                    return { fail: true, msg: '复发：何太冲职业越界 — 第' + stage + '关何太冲职业 ' + u.role + '（双修只允许战士/远程）' };
                }
                continue;
            }
            if (u.role !== idRole) {
                return { fail: true, msg: '复发：具名敌方职业与身份不符 — 第' + stage + '关具名敌方「' + u.name + '」职业与身份不符（身份 ' + idRole + ' / 实站 ' + u.role + '）' };
            }
        }
        return { fail: false };
    }
};
