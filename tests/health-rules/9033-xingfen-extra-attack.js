export const VER = 'tests/health-rules/9033-xingfen-extra-attack.js V6.1.15';
import { collectNodes, plain } from '../9003health-utils.js';
function countByRound(list) {
    var m = {};
    for (var i = 0; i < list.length; i++) m[list[i].round] = (m[list[i].round] || 0) + 1;
    return m;
}
export const rule99 = {
    group: '精英技能回归',
    name: '宋青书性奋额外攻击配额(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var nodes = collectNodes(log);
        var grants = [];
        var uses = [];
        var round = 0;
        for (var j = 0; j < nodes.length; j++) {
            var e = nodes[j];
            if (!e) continue;
            var t = plain(e.text);
            if (!t) continue;
            var rm = t.match(/第(\d+)回合开始/);
            if (rm) { round = parseInt(rm[1], 10); continue; }
            if (t.indexOf('性奋：') === -1) continue;
            var gm = t.match(/性奋：(.+?) 受(.+?)激励/);
            if (gm) { grants.push({ i: j, round: round, songName: gm[1], zhouName: gm[2] }); continue; }
            var um = t.match(/性奋：(.+?) 获得额外攻击机会/);
            if (um) uses.push({ i: j, round: round, unitName: um[1] });
        }
        if (grants.length === 0 && uses.length === 0) return 'skip';
        if (uses.length > grants.length) {
            return { fail: true, msg: '复发：性奋消耗超配额：' + uses.length + '次 > 授予' + grants.length + '次（consumeXingFen 失效，_xingFenActive 未被清掉 → 性奋无限触发）' };
        }
        var useByRound = countByRound(uses);
        for (var r in useByRound) {
            if (useByRound[r] >= 2) {
                return { fail: true, msg: '复发：性奋单回合重复消耗：第' + r + '回合出现' + useByRound[r] + '次「性奋：获得额外攻击机会」（一回合只应授予一次额外攻击，疑 consumeXingFen/递归防护失效导致无限连击）' };
            }
        }
        var grantByRound = countByRound(grants);
        for (var r2 in grantByRound) {
            if (grantByRound[r2] >= 2) {
                return { fail: true, msg: '复发：性奋单回合重复授予：第' + r2 + '回合出现' + grantByRound[r2] + '条性奋授予（一回合只应授予一次，疑 ON_ROUND_START 信号重复注册）' };
            }
        }
        for (var u = 0; u < uses.length; u++) {
            if (uses[u].unitName.indexOf('宋青书') === -1) {
                return { fail: true, msg: '复发：性奋额外攻击给了「' + uses[u].unitName + '」（只能给宋青书，isSongQingshu 守卫失效）' };
            }
        }
        for (var g = 0; g < grants.length; g++) {
            if (grants[g].songName.indexOf('宋青书') === -1 || grants[g].zhouName.indexOf('周芷若') === -1) {
                return { fail: true, msg: '复发：性奋授予对象错误（受激励者「' + grants[g].songName + '」/ 激励者「' + grants[g].zhouName + '」，应为 宋青书 受 周芷若 激励）' };
            }
        }
        if (uses.length > 0 && (grants.length === 0 || uses[0].i < grants[0].i)) {
            return { fail: true, msg: '复发：性奋消耗早于授予：第' + uses[0].i + '条性奋消耗出现在任何授予之前（_xingFenActive 残留或未授予就触发）' };
        }
        return { fail: false };
    }
};
