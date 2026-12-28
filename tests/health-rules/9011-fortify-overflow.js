export const VER = 'tests/health-rules/9011-fortify-overflow.js V6.1.11';
import { entryTexts } from '../9003health-utils.js';
export const rule77 = {
    group: '数值回归',
    name: '坚盾叠加超上限(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var found = false;
        for (var j = 0; j < log.length; j++) {
            var texts = entryTexts(log[j]);
            for (var t = 0; t < texts.length; t++) {
                var s = texts[t];
                if (s.indexOf('🛡️') === -1) continue;
                var m = s.match(/已叠(\d+)\/(\d+)/);
                if (!m) continue;
                found = true;
                var cur = parseInt(m[1], 10);
                var cap = parseInt(m[2], 10);
                if (cur > cap) {
                    return { fail: true, msg: '复发：坚盾叠加' + cur + '/' + cap + ' 超过上限（触发前未校验溢出）' };
                }
                break; // 同一条战报只取首个匹配，避免重复计数
            }
        }
        if (!found) return 'skip';
        return { fail: false };
    }
};
