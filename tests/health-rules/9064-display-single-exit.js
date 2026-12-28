export const VER = 'tests/health-rules/9064-display-single-exit.js V1.0.0';
import { collectNodes } from '../9003health-utils.js';
export const rule186 = {
    group: '战报与渲染一致性',
    name: '显示数值单一出口(浮点尾巴)',
    test: function(ctx, log) {
        var nodes = collectNodes(log);
        if (!nodes.length) return 'skip'; // 本场没有任何渲染条目
        for (var i = 0; i < nodes.length; i++) {
            var e = nodes[i];
            if (!e) continue;
            var text = String(e.text || '').replace(/<[^>]+>/g, '');
            var m = text.match(/\d+\.\d{4,}/);
            if (m) {
                return { fail: true, msg: '显示未过唯一出口：正文出现浮点尾巴 ' + m[0] + '（应走 fmtNum/fmtHpText）：' + text.slice(0, 100) };
            }
        }
        return { fail: false };
    }
};
