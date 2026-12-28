export const VER = 'tests/health-rules/9039-fact-anchor-align.js V2.1.0';
import { collectNodesGrouped as collectNodes } from '../9003health-utils.js';
function fxHead(text) {
    var s = String(text || '').replace(/<[^>]*>/g, ' ').trim();
    s = s.replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '');
    var m = s.match(/[^\s，,。、·:：]+\s+的\s*([^\s，,。、·:：+0-9]+)/);
    if (m && m[1]) return m[1];
    var m1 = s.match(/^[^\s，,。、·:：+0-9]+/);
    return (m1 && m1[0]) ? m1[0] : '（无首段）';
}
var FX_KINDS = ['heal', 'atk', 'dmg', 'def'];
function amountTextForms(amount) {
    var forms = [String(amount)];
    var rounded = String(Math.round(amount));
    if (forms.indexOf(rounded) === -1) forms.push(rounded);
    var one = String(Math.round(amount * 10) / 10);
    if (forms.indexOf(one) === -1) forms.push(one);
    return forms;
}
export const rule105 = {
    group: '渲染与特效契约',
    name: '飘字fx数值对账(契约)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var nodes = collectNodes(log || []);
        var fxEntries = 0;
        var bBad = null, bKind = null, bNaN = null, bNeg = null;
        var bSyncByHead = new Map();
        for (var i = 0; i < nodes.length; i++) {
            var e = nodes[i] && nodes[i].e;
            if (!e || typeof e !== 'object') continue;
            var fx = e.fx;
            if (!Array.isArray(fx) || fx.length === 0) continue;
            fxEntries++;
            var text = (typeof e.text === 'string') ? e.text : '';
            for (var k = 0; k < fx.length; k++) {
                var item = fx[k];
                if (!item || typeof item !== 'object') {
                    if (!bBad) bBad = 'fx#' + k + ' 非法(空/非对象): ' + text.slice(0, 40);
                    continue;
                }
                if (FX_KINDS.indexOf(item.kind) === -1) {
                    if (!bKind) bKind = 'fx#' + k + ' kind 未知「' + item.kind + '」(认得: ' + FX_KINDS.join('/') + ')，特效将静默不播: ' + text.slice(0, 50);
                    continue;
                }
                var amt = item.amount;
                if (typeof amt !== 'number' || !isFinite(amt)) {
                    if (!bNaN) bNaN = 'fx#' + k + '(' + item.kind + ') amount 非有限数「' + amt + '」，飘字将哑火: ' + text.slice(0, 50);
                    continue;
                }
                if (amt === 0) continue;
                if (amt < 0) {
                    if (!bNeg) bNeg = 'fx#' + k + '(' + item.kind + ') amount 为负「' + amt + '」，飘字将飘出负数值: ' + text.slice(0, 50);
                    continue;
                }
                var forms = amountTextForms(amt);
                var hit = false;
                for (var f = 0; f < forms.length; f++) {
                    if (text.indexOf(forms[f]) !== -1) { hit = true; break; }
                }
                if (!hit) {
                    var head = fxHead(text);
                    if (!bSyncByHead.has(head)) {
                        bSyncByHead.set(head, 'fx 数值不在正文（文案与特效不同源，飘字数值将对不上）: ' + text.slice(0, 60));
                    }
                }
            }
        }
        if (fxEntries === 0) return 'skip';
        if (bBad) return { fail: true, msg: '飘字 fx 条目非法（特效将静默失效）: ' + bBad };
        if (bKind) return { fail: true, msg: '飘字 fx kind 未知（特效将静默不播）: ' + bKind };
        if (bNaN) return { fail: true, msg: '飘字 fx amount 非有限数（特效将哑火）: ' + bNaN };
        if (bNeg) return { fail: true, msg: '飘字 fx amount 为负（特效将飘负值）: ' + bNeg };
        if (bSyncByHead.size > 0) {
            var syncMsg = [...bSyncByHead.entries()]
                .map(function(kv) { return '【' + kv[0] + '】' + kv[1]; })
                .join(' ‖ ');
            return { fail: true, msg: '飘字 fx 数值不在正文（不同源）: ' + syncMsg };
        }
        return { fail: false };
    }
};
