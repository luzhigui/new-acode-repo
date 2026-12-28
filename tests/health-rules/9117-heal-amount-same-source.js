export const VER = 'tests/health-rules/9117-heal-amount-same-source.js V1.3.1';
import { collectNodesGrouped as collectNodes } from '../9003health-utils.js';
function stripTags(s) { return String(s || '').replace(/<[^>]*>/g, ''); }
export const rule266 = {
    group: '战报与渲染一致性',
    name: '治疗演出数值与血量迁移同源(回归)',
    test: function(ctx, log) {
        var nodes = collectNodes(log || []);
        var checked = 0, judged = 0, badCount = 0;
        var bad = [];
        for (var i = 0; i < nodes.length; i++) {
            var e = nodes[i] && nodes[i].e;
            if (!e || typeof e !== 'object') continue;
            if (!e.isHealEntry || typeof e.healAmount !== 'number') continue;
            checked++;
            if (!isFinite(e.healAmount) || e.healAmount < 0) {
                return { fail: true, msg: '治疗条目 healAmount 非法（' + String(e.healAmount) + '）：演出飘字会哑火或反向，正文=' + stripTags(e.text).slice(0, 40) };
            }
            var text = stripTags(e.text);
            if (text.indexOf('%') !== -1) continue;   // 百分比口径不可判
            var mDisp = text.match(/(?:回复|吸血|治疗)\s*[+＋]?\s*(-?\d+(?:\.\d+)?)/);
            if (!mDisp) continue;   // 正文没写回复数字 = 不可判
            var hpText = text.replace(/上限\s*[+＋]?\s*-?\d+(?:\.\d+)?\s*→\s*\d+(?:\.\d+)?/g, ' ');
            var mTrans = hpText.match(/(-?\d+(?:\.\d+)?)\s*→\s*(-?\d+(?:\.\d+)?)/);
            if (!mTrans) continue;  // 没有血量迁移端点 = 不可判
            judged++;
            var disp = Number(mDisp[1]);
            var delta = Math.abs(Number(mTrans[2]) - Number(mTrans[1]));
            if (Math.abs(delta - disp) > 1) {
                badCount++;
                if (bad.length < 3) bad.push('显示 ' + disp + ' / 血量迁移 ' + delta + '（' + text.slice(0, 45) + '）');
            }
        }
        if (badCount) return { fail: true, msg: '治疗显示值与血量迁移偏离 >1 点：' + badCount + '/' + judged + ' 例，样例：' + bad.join(' | ') };
        if (checked === 0) return 'skip';
        return { fail: false, msg: '治疗条目 ' + checked + ' 条（可判 ' + judged + ' 条），显示值与血量迁移差一致（≤1 点取整容差）' };
    }
};
