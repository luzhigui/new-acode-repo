export const VER = 'tests/health-rules/9010-spider-fly-count.js V6.1.15';
import { collectNodes } from '../9003health-utils.js';
export const rule76 = {
    group: '精英技能回归',
    name: '小昭妹飞天免疫次数超限(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var cap = 3; // 与 317-elite-mingjiao.js 的 _spiderRemaining||3 一致（每单位每场限 3 次）
        var perUnit = {}; // uid -> { count, lastRem }
        var nodes = collectNodes(log);
        for (var j = 0; j < nodes.length; j++) {
            var e = nodes[j];
            if (!e || !e.text) continue;
            if (e.text.indexOf('🕷️ 飞天') === -1) continue;
            var uid = (e.spiderUid != null) ? e.spiderUid : '__unknown__';
            var m = e.text.match(/剩余次数：(-?\d+)/);
            var rem = (m) ? parseInt(m[1], 10) : null;
            var st = perUnit[uid];
            if (!st) { st = { count: 0, lastRem: null }; perUnit[uid] = st; }
            st.count++;
            if (rem !== null && rem < 0) {
                return { fail: true, msg: '复发：小昭妹飞天"剩余次数"出现负数' + rem + '（次数超限/未正确递减）' };
            }
            if (st.lastRem !== null && rem !== null) {
                if (rem > st.lastRem) {
                    return { fail: true, msg: '复发：小昭妹飞天剩余次数由' + st.lastRem + '回退到' + rem + '（计数被重置/重复授权，溢出）' };
                }
                if (rem === st.lastRem && st.lastRem > 0) {
                    return { fail: true, msg: '复发：小昭妹飞天剩余次数停留于' + st.lastRem + '未递减（次数未正确扣减）' };
                }
            }
            st.lastRem = rem;
        }
        for (var u in perUnit) {
            if (perUnit[u].count > cap) {
                return { fail: true, msg: '复发：小昭妹飞天免疫' + perUnit[u].count + '次，超过每单位上限' + cap + '（飞天误触发/次数未递减）' };
            }
        }
        if (Object.keys(perUnit).length === 0) return 'skip';
        return { fail: false };
    }
};
