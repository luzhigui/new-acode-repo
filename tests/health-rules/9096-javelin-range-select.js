export const VER = 'tests/health-rules/9096-javelin-range-select.js V1.1.0';
import { getGameData } from '../../core/201-config-5v5.js';
var JAVELIN = '标枪';
function rowKeyOf(pos) {
    if (pos >= 7) return 'back';
    if (pos >= 4) return 'mid';
    return 'front';
}
function rangeByRowNow() {
    var data = getGameData();
    var row = data && data.roles && data.roles[JAVELIN] && data.roles[JAVELIN].rangeByRow;
    return row && Array.isArray(row.front) ? row : null;
}
export const rule245 = {
    group: '选靶与站位回归',
    name: '标枪选靶射程(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var fs = facts || [];
        if (!fs.length) return 'skip';
        var table = rangeByRowNow();
        if (!table) return 'skip';
        var checked = 0;
        var errs = [];
        for (var i = 0; i < fs.length; i++) {
            var f = fs[i];
            if (!f || !f.factType) continue;
            if (f.factType !== 'attack' && f.factType !== 'miss' && f.factType !== 'dodge') continue;
            var d = f.data || {};
            var a = d.attacker;
            var t = d.target || d.dodger;
            if (!a || !t) continue;
            if (a.role !== JAVELIN) continue;
            if (d.isDashStrikeFx) continue;
            if (d.snap && d.snap.linkReason) continue;
            if (typeof a.pos !== 'number' || typeof t.pos !== 'number') continue;
            checked++;
            var range = table[rowKeyOf(a.pos)];
            if (Array.isArray(range) && range.indexOf(t.pos) < 0) {
                errs.push('第?回合 ' + (a.name || a.uid) + '（' + rowKeyOf(a.pos) + '·' + a.pos + '号位→' + t.pos + '号位）');
            }
        }
        if (checked === 0) return 'skip';
        if (errs.length) {
            var subFront = errs.filter(function (e) { return e.indexOf('（front·') !== -1; });
            if (subFront.length) return { fail: true, msg: '标枪前排射程外选靶 ' + subFront.length + '/' + checked + ' 次：' + subFront.slice(0, 3).join('；') };
            var subMid = errs.filter(function (e) { return e.indexOf('（mid·') !== -1; });
            if (subMid.length) return { fail: true, msg: '标枪中排射程外选靶 ' + subMid.length + '/' + checked + ' 次：' + subMid.slice(0, 3).join('；') };
            var subBack = errs.filter(function (e) { return e.indexOf('（back·') !== -1; });
            if (subBack.length) return { fail: true, msg: '标枪后排射程外选靶 ' + subBack.length + '/' + checked + ' 次：' + subBack.slice(0, 3).join('；') };
            return { fail: true, msg: '标枪出手站位行无法归类 ' + errs.length + '/' + checked + ' 次：' + errs.slice(0, 3).join('；') };
        }
        return { fail: false, msg: '标枪选靶射程成立：核对 ' + checked + ' 次标枪出手' };
    }
};
