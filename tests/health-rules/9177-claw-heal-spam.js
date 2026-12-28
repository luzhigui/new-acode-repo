export const VER = 'tests/health-rules/9177-claw-heal-spam.js V6.1.15';
import { collectNodesGrouped as collectNodes } from '../9003health-utils.js';
function isClawHealEntry(e, songUid) {
    var t = (e && typeof e.text === 'string') ? e.text : '';
    if (t.indexOf('白骨爪') !== -1 && t.indexOf('宋青书') !== -1
        && (t.indexOf('回复') !== -1 || t.indexOf('回血') !== -1)) return true;
    if (songUid != null && e && e.isHealEntry && e.healUnitUid === songUid
        && t.indexOf('白骨爪') !== -1) return true;
    return false;
}
export const rule70 = {
    group: '精英技能回归',
    name: '白骨爪回血刷屏(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var clawEvs = [];
        var healEvs = [];
        var allBefore = (beforeA || []).concat(beforeE || []);
        var songUid = null;
        for (var i = 0; i < allBefore.length; i++) {
            if (allBefore[i] && allBefore[i].name === '宋青书') { songUid = allBefore[i].uid; break; }
        }
        var nodes = collectNodes(log);
        for (var j = 0; j < nodes.length; j++) {
            var n = nodes[j];
            var e = n.e;
            if (!e) continue;
            if (e.isClawHit) clawEvs.push(n);
            if (isClawHealEntry(e, songUid)) healEvs.push(n);
        }
        if (clawEvs.length === 0) return 'skip';
        var issues = [];
        for (var h = 0; h < healEvs.length; h++) {
            var hn = healEvs[h];
            for (var k = 0; k < clawEvs.length; k++) {
                var cn = clawEvs[k];
                if (cn.gi === hn.gi && cn.i > hn.i) {
                    issues.push('复发：第' + hn.i + '条白骨爪回血日志后面还排着第' + cn.i + '条爪击（同组' + hn.gi + '），说明又改回循环内逐条 push，修复后应在序列末尾统一输出一条汇总');
                    break;
                }
            }
            if (issues.length > 0) break;
        }
        var pursueByGroup = {}, healByGroup = {};
        for (var p = 0; p < clawEvs.length; p++) {
            var txt = clawEvs[p].e.text || '';
            if (txt.indexOf('追击') !== -1) pursueByGroup[clawEvs[p].gi] = (pursueByGroup[clawEvs[p].gi] || 0) + 1;
        }
        for (var q = 0; q < healEvs.length; q++) healByGroup[healEvs[q].gi] = (healByGroup[healEvs[q].gi] || 0) + 1;
        for (var g in healByGroup) {
            var pc = pursueByGroup[g] || 0;
            if (pc > 0 && healByGroup[g] > pc) {
                issues.push('复发：同组' + g + '内白骨爪回血日志' + healByGroup[g] + '条 > 追击序列数' + pc + '条，修复后每序列应≤1条汇总回血');
                break;
            }
        }
        if (issues.length > 0) {
            return { fail: true, msg: '复发：白骨爪回血刷屏：' + issues.slice(0, 2).join(' | ') };
        }
        return { fail: false };
    }
};
