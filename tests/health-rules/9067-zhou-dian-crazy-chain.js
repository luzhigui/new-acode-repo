export const VER = 'tests/health-rules/9067-zhou-dian-crazy-chain.js V1.2.2';
import { plain } from '../9003health-utils.js';
export const rule190 = {
    group: '技能效果回归',
    name: '周颠癫传染链一致性(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var list = facts || [];
        var RE_ATTACK = /^🤪 (.+?) 受到「癫(?:·[^」]*)?」的影响，不分敌友地向 (.+?) 发起攻击！?$/;
        var RE_TRANSFER = /^🤪 (.+?) 将「癫(?:·[^」]*)?」传染给了 (.+?)$/;
        var RE_DEATH = /^🤪 「癫(?:·[^」]*)?」随着 (.+?) 的死亡传给了 (.+?)$/;
        var RE_BACK = /^🤪 「癫(?:·[^」]*)?」找不到(?:可接的)?攻击者，回到了 (.+?) 身上$/;
        var RE_RANDOM = /^🤪 周颠(?:已阵亡且攻击者也带癫|已阵亡)，「癫(?:·[^」]*)?」随机传给了 (.+?)$/;
        var chain = {};
        var seed = function (u, nm) { if (u != null && nm) chain[u] = nm; };
        var pools = [beforeA || [], beforeE || []];
        for (var p = 0; p < pools.length; p++) {
            for (var q = 0; q < pools[p].length; q++) {
                var u0 = pools[p][q];
                if (u0 && u0.name === '周颠') seed(u0.uid, u0.name);
            }
        }
        var hits = 0;
        for (var i = 0; i < list.length; i++) {
            var f = list[i];
            var d = f && f.data;
            if (!d || d.skillName !== '癫' || typeof d.note !== 'string') continue;
            var s = plain(d.note);
            var m;
            if ((m = s.match(RE_ATTACK))) {
                hits++;
                seed(d.unitUid, m[1]);
            } else if ((m = s.match(RE_TRANSFER))) {
                hits++;
                if (d.unitUid != null && d.floatUid != null && d.unitUid === d.floatUid) {
                    return { fail: true, msg: '复发：癫传染源与目标是同一单位「' + m[1] + '」（自我传染 = 癫卡死）' };
                }
                if (d.unitUid != null && !chain[d.unitUid] && m[1] !== '周颠') {
                    return { fail: true, msg: '复发：癫传染源「' + m[1] + '」不在已追踪链中（报幕与真实传递脱节）' };
                }
                seed(d.unitUid, m[1]);
                seed(d.floatUid, m[2]);
            } else if ((m = s.match(RE_DEATH))) {
                hits++;
                if (d.unitUid != null && !chain[d.unitUid] && m[1] !== '周颠') {
                    return { fail: true, msg: '复发：死亡传递的死者「' + m[1] + '」不在已追踪链中（报幕与真实传递脱节）' };
                }
                seed(d.unitUid, m[1]);
                seed(d.floatUid, m[2]);
            } else if ((m = s.match(RE_BACK))) {
                hits++;
                if (m[1] !== '周颠') {
                    return { fail: true, msg: '复发：癫回收到「' + m[1] + '」身上，应回周颠' };
                }
                seed(d.floatUid, m[1]);
            } else if ((m = s.match(RE_RANDOM))) {
                hits++;
                seed(d.floatUid, m[1]);
            }
        }
        if (hits === 0) return 'skip';
        return { fail: false };
    }
};
