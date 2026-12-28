import { isEmptyList } from '../_lib/health-assert-base.js';
export const VER = 'tests/health-rules/9006-fortify-timing.js V6.0.1';
export const rule72 = {
    group: '精英技能回归',
    name: '坚盾计数时序(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var fortifyTexts = [];
        for (var j = 0; j < log.length; j++) {
            var e = log[j];
            if (!e) continue;
            var entries = e.entries || [];
            for (var k = 0; k < entries.length; k++) {
                var en = entries[k];
                if (en && en.type === 'detail' && (en.text || '').indexOf('坚盾') !== -1) {
                    fortifyTexts.push(en.text);
                }
            }
            if (e.type === 'detail' && (e.text || '').indexOf('坚盾') !== -1) {
                fortifyTexts.push(e.text);
            }
        }
        if (isEmptyList(fortifyTexts)) return 'skip';
        for (var m = 0; m < fortifyTexts.length; m++) {
            if (fortifyTexts[m].indexOf('已叠0/') !== -1) {
                return { fail: true, msg: '复发：坚盾日志显示"已叠0/N"，_fortifyThisRound 未更新就读取（时序回退，修复后日志应在监听器内生成）' };
            }
        }
        return { fail: false };
    }
};
