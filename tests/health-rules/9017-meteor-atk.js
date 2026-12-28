export const VER = 'tests/health-rules/9017-meteor-atk.js V6.2.1';
import { collectNodes, plain } from '../9003health-utils.js';
export const rule83 = {
    group: 'Buff效果回归',
    name: '流星溅射成长来源合法性(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var nodes = collectNodes(log);
        var splashes = [];  // { label }  —— 只用来确认「本场有流星/蝶星溅射」
        var growths = [];   // { name, n } —— 独立 info 行的成长
        for (var i = 0; i < nodes.length; i++) {
            var t = plain(nodes[i] && nodes[i].text);
            if (!t) continue;
            var isMeteor = t.indexOf('☄️ 流星赶月') !== -1;
            var isBrother = t.indexOf('🦋 蝶星') !== -1;
            if (t.indexOf('溅射') !== -1 && (isMeteor || isBrother)) {
                splashes.push({ label: isBrother ? '蝶星' : '流星赶月' });
                continue; // 溅射行：主代码收口后它已不带 ⚡，只看它存在与否
            }
            var gm = t.match(/⚡\s*(.*?)\s*攻击\+(\d+)/);
            if (gm) growths.push({ name: String(gm[1] || '').trim(), n: parseInt(gm[2], 10) });
        }
        if (splashes.length === 0) return 'skip';            // 本场没有流星/蝶星溅射
        if (growths.length === 0) return { fail: false };    // 溅射了但没加攻 —— 这才是正常形态
        var hasSister = false;
        var pools = [afterA || [], afterE || [], beforeA || [], beforeE || []];
        for (var p = 0; p < pools.length && !hasSister; p++) {
            var arr = pools[p] || [];
            for (var u = 0; u < arr.length; u++) {
                var un = arr[u];
                if (un && (un.isXiaoZhaoSister || un.name === '小昭·姊')) { hasSister = true; break; }
            }
        }
        if (!hasSister) {
            return { fail: true, msg: '复发：本场无小昭·姊（无海克斯增强来源），溅射却给单位加攻（加攻被误接到普通路径，攻击数值膨胀）' };
        }
        return { fail: false };
    }
};
