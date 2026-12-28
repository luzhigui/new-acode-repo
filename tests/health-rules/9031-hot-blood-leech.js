export const VER = 'tests/health-rules/9031-hot-blood-leech.js V6.1.18';
import { collectNodes, maxHpOf, plain } from '../9003health-utils.js';
import { CONFIG } from '../../core/201-config-5v5.js';
function hotBloodCfg() {
    var c = null;
    try {
        c = (CONFIG.BUFFS && CONFIG.BUFFS.hotBlood) || null;
    } catch (e) { c = null; }
    return {
        pct: (c && typeof c.leechRatio === 'number') ? Math.round(c.leechRatio * 100) : null
    };
}
export const rule97 = {
    group: '数值回归',
    name: '热血奋战攻击回血(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var n = log ? log.length : 0;
        if (n === 0) return 'skip';
        var cfg = hotBloodCfg();
        var nodes = collectNodes(log);
        var checked = 0;
        for (var i = 0; i < nodes.length; i++) {
            var e = nodes[i];
            if (!e || typeof e.text !== 'string') continue;
            var t = plain(e.text);
            var sm = t.match(/热血奋战：([^ ]+)\s*攻击回血(\d+)%/);
            if (sm) {
                if (cfg.pct != null && parseInt(sm[2], 10) !== cfg.pct) {
                    return { fail: true, msg: '复发：热血奋战摘要文案「攻击回血' + sm[2] + '%」与配置 '
                        + 'CONFIG.BUFFS.hotBlood.leechRatio（' + cfg.pct + '%）不符（渲染被写死或配置未收口）' };
                }
                continue;
            }
            var hm = t.match(/热血奋战(?:[(（]翻倍[)）])?：(.+?)\s*回复\+(-?\d+(?:\.\d+)?)/);
            if (!hm) continue;
            checked++;
            var who = String(hm[1]).trim();
            var leechRaw = hm[2];
            var leech = parseFloat(leechRaw);
            var decOk = isFinite(leech) && Math.abs(leech * 10 - Math.round(leech * 10)) <= 1e-6;
            if (!(leech > 0) || !decOk) {
                return { fail: true, msg: '复发：热血奋战回血量为「+' + leechRaw + '」（引擎实落值是正数、0.1 精度，'
                    + '出现 0/负数/超过一位小数说明夹取被改或计算改道）' };
            }
            var mh = maxHpOf(who, afterA, afterE);
            var mhStart = maxHpOf(who, beforeA, beforeE);
            var mhStable = (mh != null && mhStart != null && mhStart === mh);
            if (mhStable && leech > mh) {
                return { fail: true, msg: '复发：热血奋战给 ' + who + ' 回复 +' + leech + '，超过其血量上限 ' + mh
                    + '（min(缺口) 兜底失效 → 回血越过上限）' };
            }
            if (mhStable && leech > 2 && leech > mh * 0.6) {
                return { fail: true, msg: '复发：热血奋战回血量级膨胀：给 ' + who + ' 单次回复 +' + leech + '，占其血量上限 ' + mh
                    + ' 的 ' + Math.round(leech / mh * 100) + '%（合法上限是 leechPct×2，超过 60% 说明比例被写大'
                    + '或翻倍被重复叠加）' };
            }
        }
        for (var g = 0; g < n; g++) {
            var ag = log[g];
            if (!ag || ag.type !== 'attack-group' || !Array.isArray(ag.entries)) continue;
            var cnt = {};
            for (var p = 0; p < ag.entries.length; p++) {
                var en = ag.entries[p];
                if (!en || typeof en.text !== 'string') continue;
                var em = plain(en.text).match(/热血奋战(?:[(（]翻倍[)）])?：(.+?)\s*回复\+(-?\d+(?:\.\d+)?)/);
                if (!em) continue;
                var w = String(em[1]).trim();
                cnt[w] = (cnt[w] || 0) + 1;
                if (cnt[w] >= 2) {
                    return { fail: true, msg: '复发：热血奋战单次攻击重复登记：' + w + ' 在同一次攻击里被登记了 ' + cnt[w]
                        + ' 次热血奋战回血（一次攻击只应结算一次 → 回血翻倍膨胀）' };
                }
            }
        }
        if (checked === 0) return 'skip'; // 本场没选到热血奋战 / 全程满血未触发
        return { fail: false };
    }
};
