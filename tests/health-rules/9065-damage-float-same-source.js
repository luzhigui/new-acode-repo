export const VER = 'tests/health-rules/9065-damage-float-same-source.js V1.0.0';
import { collectNodes } from '../9003health-utils.js';
import { fmtNum } from '../../infra/102-core-utils.js';
export const rule187 = {
    group: '战报与渲染一致性',
    name: '飘字伤害数值与正文同源',
    test: function(ctx, log) {
        var nodes = collectNodes(log);
        var saw = false;
        for (var i = 0; i < nodes.length; i++) {
            var e = nodes[i];
            if (!e || e.type !== 'damage-text' || typeof e.dmg !== 'number') continue;
            var text = String(e.text || '').replace(/<[^>]+>/g, '');
            var m = text.match(/造成\s*(-?\d+(?:\.\d+)?)\s*伤害/);
            if (!m) continue;
            saw = true;
            var shown = parseFloat(m[1]);
            if (fmtNum(shown) !== e.dmg) {
                return { fail: true, msg: '飘字与正文不同源：dmg 字段=' + e.dmg + '，正文显示=' + m[1] + '（fmtNum=' + fmtNum(shown) + '）——同一结算值两处各取整一次' };
            }
        }
        if (!saw) return 'skip'; // 本场没有带 dmg 字段的伤害行
        return { fail: false };
    }
};
