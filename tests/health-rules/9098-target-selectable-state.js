export const VER = 'tests/health-rules/9098-target-selectable-state.js V2.0.2';
var FULL_SNAPSHOT_FACTS = { attack: true, miss: true, dodge: true };
function badState(t) {
    var st = (t && t.state) || {};
    if (t.alive !== true) return '目标快照 alive=false';
    if (st._isDead === true) return '目标快照 _isDead=true';
    if (st._flyMode === 'butterfly') return '目标处于蝶附身态(flyMode=butterfly)';
    if (st._flyMode === 'spider') return '目标处于蛛飞态(flyMode=spider)';
    if (st._spiderFlying === true) return '目标处于蛛飞天(spiderFlying)';
    if (st._butterflyHost) return '目标处于附身态(butterflyHost)';
    return null;
}
export const rule247 = {
    group: '选靶与站位回归',
    name: '目标可选性统一口径(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var fs = facts || [];
        if (!fs.length) return 'skip';
        var round = null;
        var crossdressEnd = Object.create(null);   // uid → 最后一个仍受女装保护的回合
        var baggedUntil = Object.create(null);     // uid → 最后一个不可选回合
        var checked = 0;
        var crossChecked = 0;
        var bagChecked = 0;
        var errs = [];
        for (var i = 0; i < fs.length; i++) {
            var f = fs[i];
            if (!f || !f.factType) continue;
            var d = f.data || {};
            if (f.factType === 'roundStart') { round = d.round; continue; }
            if (f.factType === 'skillAnnounce') {
                var note = d.note || '';
                if (d.skillName === '双面观音' && d.unitUid) {
                    if (note.indexOf('女装上阵') >= 0) {
                        var m = note.match(/（(\d+)\s*回合/);
                        var n = m ? parseInt(m[1], 10) : 1;
                        crossdressEnd[d.unitUid] = (round == null ? 0 : round) + n - 1;
                    }
                }
                if (d.skillName === '布袋' && d.floatUid) {
                    if (note.indexOf('装进布袋') >= 0) {
                        baggedUntil[d.floatUid] = (round == null ? 0 : round) + 1;
                    } else if (note.indexOf('布袋放生') >= 0 || note.indexOf('布袋憋死') >= 0) {
                        delete baggedUntil[d.floatUid];
                    }
                }
                continue;
            }
            if (!FULL_SNAPSHOT_FACTS[f.factType]) continue;
            var a = d.attacker;
            var t = d.target || d.dodger;
            if (!a || !t) continue;   // 字段缺失归 246
            checked++;
            var why = badState(t);
            if (why) {
                errs.push('攻击目标不可选：' + (a.name || a.uid) + ' 的 ' + f.factType + ' 指向了 ' + (t.name || t.uid) + '：' + why);
            }
            if (t.uid != null && crossdressEnd[t.uid] != null && round != null && round <= crossdressEnd[t.uid]) {
                if (a.camp && t.camp && a.camp !== t.camp) crossChecked++;
            }
            if (t.uid != null && baggedUntil[t.uid] != null && round != null && round <= baggedUntil[t.uid]) {
                bagChecked++;
                errs.push('第' + round + '回合：' + (a.name || a.uid) + ' 攻击了仍在布袋中的 ' + (t.name || t.uid) + '（_untargetable 期间）');
            }
        }
        if (checked === 0) return 'skip';
        if (errs.length) {
            return {
                fail: true,
                msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 次选中不可选目标）' : '') +
                    '；女装窗口核对 ' + crossChecked + ' 次 / 布袋窗口核对 ' + bagChecked + ' 次'
            };
        }
        return { fail: false, msg: '目标可选性统一口径成立：核对 ' + checked + ' 条攻击事实（女装窗口 ' + crossChecked + ' 次 / 布袋窗口 ' + bagChecked + ' 次）' };
    }
};
