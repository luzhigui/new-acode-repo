import { isPos } from '../_lib/health-rule-helpers.mjs';
export const VER = 'tests/health-rules/9101-swap-permutation-closure.js V1.0.0';
export const rule250 = {
    group: '选靶与站位回归',
    name: '换位置换闭合(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var fs = facts || [];
        if (!fs.length) return 'skip';
        var checked = 0;
        var singleMoves = 0;
        var errs = [];
        for (var i = 0; i < fs.length; i++) {
            var f = fs[i];
            if (!f || f.factType !== 'mindControlSwap') continue;
            var d = f.data || {};
            var swaps = Array.isArray(d.swaps) ? d.swaps : [];
            if (!swaps.length) continue;
            checked++;
            if (swaps.length === 1) {
                singleMoves++;
                var only = swaps[0] || {};
                if (isPos(only.fromPos) && isPos(only.toPos) && only.fromPos === only.toPos) {
                    errs.push('单人换位原地未动：' + (only.name || only.uid) + ' 停在 ' + only.toPos);
                }
                continue;
            }
            var fromSet = [], toSet = [], uids = [], bad = [];
            for (var k = 0; k < swaps.length; k++) {
                var s = swaps[k] || {};
                if (s.uid == null) bad.push('第 ' + (k + 1) + ' 条换位缺 uid');
                uids.push(String(s.uid));
                fromSet.push(s.fromPos);
                toSet.push(s.toPos);
            }
            if (uids.length !== new Set(uids).size) bad.push('同一单位在一次换位里重复出现');
            if (fromSet.length !== new Set(fromSet).size) bad.push('来源格重复：' + fromSet.join(','));
            if (toSet.length !== new Set(toSet).size) bad.push('落点格重复：' + toSet.join(','));
            var a = fromSet.slice().sort(function (x, y) { return x - y; }).join(',');
            var b = toSet.slice().sort(function (x, y) { return x - y; }).join(',');
            if (a !== b) bad.push('来源/落点不闭合：[' + a + '] ≠ [' + b + ']');
            if (bad.length) errs.push('第?回合惑心换位：' + bad.join('；'));
        }
        if (checked === 0) return 'skip';
        if (errs.length) {
            return {
                fail: true,
                msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 次换位不闭合）' : '')
            };
        }
        return { fail: false, msg: '换位置换闭合：核对 ' + checked + ' 次惑心换位（其中单人挪空位 ' + singleMoves + ' 次）' };
    }
};
