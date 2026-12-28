export const VER = 'tests/health-rules/9099-landing-snapshot-consistency.js V1.1.0';
function addExpected(map, uid, pos, label) {
    if (uid == null || typeof pos !== 'number') return;
    map[uid] = { pos: pos, label: label };
}
function snapshotsOf(f, out) {
    var d = f.data || {};
    if (f.factType === 'attack' || f.factType === 'miss' || f.factType === 'dodge') {
        if (d.attacker && d.attacker.uid != null && typeof d.attacker.pos === 'number') out.push([d.attacker.uid, d.attacker.pos, d.attacker.name || d.attacker.uid]);
        var t = d.target || d.dodger;
        if (t && t.uid != null && typeof t.pos === 'number') out.push([t.uid, t.pos, t.name || t.uid]);
    } else if (f.factType === 'pass' && d.unit && d.unit.uid != null && typeof d.unit.pos === 'number') {
        out.push([d.unit.uid, d.unit.pos, d.unit.name || d.unit.uid]);
    }
}
export const rule248 = {
    group: '选靶与站位回归',
    name: '位移落位后快照一致(观测)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var fs = facts || [];
        if (!fs.length) return 'skip';
        var expected = {};
        var verified = 0;
        var mismatches = [];
        for (var i = 0; i < fs.length; i++) {
            var f = fs[i];
            if (!f || !f.factType) continue;
            var d = f.data || {};
            if (f.factType === 'skillAnnounce' && d.advanceTo != null) {
                addExpected(expected, d.unitUid, d.advanceTo, '前压');
            } else if (f.factType === 'windAssaultPush') {
                if (d.target) addExpected(expected, d.target.uid, d.behindPos, '击退');
                if (d.behindUnit) addExpected(expected, d.behindUnit.uid, d.oldPos, '被换位');
            } else if (f.factType === 'mindControlSwap' && Array.isArray(d.swaps)) {
                for (var s = 0; s < d.swaps.length; s++) {
                    addExpected(expected, d.swaps[s] && d.swaps[s].uid, d.swaps[s] && d.swaps[s].toPos, '惑心换位');
                }
            }
            var snaps = [];
            snapshotsOf(f, snaps);
            for (var k = 0; k < snaps.length; k++) {
                var uid = snaps[k][0], pos = snaps[k][1], name = snaps[k][2];
                var exp = expected[uid];
                if (!exp) continue;
                delete expected[uid];
                verified++;
                if (pos !== exp.pos) {
                    mismatches.push(name + ' 宣告' + exp.label + '到 ' + exp.pos + ' 号位，下一次露面在 ' + pos + ' 号位');
                }
            }
        }
        if (verified === 0) return 'skip';
        if (mismatches.length) {
            return {
                fail: false,
                observe: '位移落位与后续快照不一致 ' + mismatches.length + '/' + verified + ' 次：' + mismatches.slice(0, 3).join('；')
            };
        }
        return { fail: false, msg: '位移落位与后续快照一致：核对 ' + verified + ' 次宣告移动' };
    }
};
