export const VER = 'tests/health-rules/9034-meteor-growth-render.js V6.1.19';
import { collectNodes, plain } from '../9003health-utils.js';
const ATK_PER_SPLASH = 2; // content 小昭.hexEnhance.params.meteorShower.atkPerSplash
export const rule100 = {
    group: '战报渲染回归',
    name: '流星溅射成长渲染(单位名/唯一性/成长量)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var nodes = collectNodes(log);
        var growths = [];  // { idx, name, n, kind:'info'|'splash' }
        var splashes = []; // { idx, hits }
        for (var i = 0; i < nodes.length; i++) {
            var t = plain(nodes[i] && nodes[i].text);
            if (!t) continue;
            var gm = t.match(/⚡\s*(.*?)\s*攻击\+(\d+)/);
            var isSplash = t.indexOf('溅射') !== -1;
            if (isSplash) {
                var body = t.substring(t.indexOf('溅射') + 2);
                var cut = body.indexOf('，');
                var namePart = cut === -1 ? body : body.substring(0, cut);
                var colon = namePart.indexOf('：');
                var names = colon === -1 ? namePart : namePart.substring(colon + 1);
                var hits = names ? names.split('、').length : 0;
                splashes.push({ idx: i, hits: hits });
                if (gm) growths.push({ idx: i, name: String(gm[1] || '').trim(), n: parseInt(gm[2], 10), kind: 'splash' });
            } else if (gm) {
                growths.push({ idx: i, name: String(gm[1] || '').trim(), n: parseInt(gm[2], 10), kind: 'info' });
            }
        }
        if (splashes.length === 0 && growths.length === 0) return 'skip'; // 本场无流星溅射/成长
        for (var d = 0; d < growths.length; d++) {
            var gd = growths[d];
            if (gd.kind !== 'info') continue;
            var near = null;
            for (var e = 0; e < splashes.length; e++) {
                var sp = splashes[e];
                if (sp.idx < gd.idx && gd.idx - sp.idx <= 3) {
                    if (near === null || gd.idx - sp.idx < gd.idx - near.idx) near = sp;
                }
            }
            if (!near || !near.hits) continue; // 解析不出命中人数就不猜
            var expect = near.hits * ATK_PER_SPLASH;
            if (gd.n !== expect) {
                return { fail: true, msg: '复发：流星溅射命中' + near.hits + '人，成长行却写「⚡ ' + gd.name
                    + ' 攻击+' + gd.n + '」，应为 ' + expect + '（命中人数×atkPerSplash=' + ATK_PER_SPLASH + '，成长量口径漂移）' };
            }
        }
        return { fail: false };
    }
};
