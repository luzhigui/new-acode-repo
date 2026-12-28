export const VER = 'tests/health-rules/9007-xuanming-link.js V6.1.0';
export const rule73 = {
    group: '精英技能回归',
    name: '玄冥联动吞回合(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var linkPartners = []; // 联动日志里的跟随者名字
        for (var j = 0; j < log.length; j++) {
            var e = log[j];
            if (!e) continue;
            if (e.type === 'info' && (e.text || '').indexOf('联动攻击') !== -1) {
                var m = (e.text || '').match(/跟随\s*(.+?)\s*发动联动/);
                if (m) linkPartners.push(m[1]);
            }
        }
        if (linkPartners.length === 0) return 'skip';
        var allUnits = (beforeA || []).concat(beforeE || []).concat(afterA || []).concat(afterE || []);
        var partnerUids = {};
        for (var p = 0; p < linkPartners.length; p++) {
            for (var u = 0; u < allUnits.length; u++) {
                if (allUnits[u] && allUnits[u].name === linkPartners[p]) {
                    partnerUids[allUnits[u].uid] = true;
                }
            }
        }
        var soloAttackCount = 0;
        for (var j2 = 0; j2 < log.length; j2++) {
            var e2 = log[j2];
            if (e2 && e2.type === 'attack-group' && e2.uidA && partnerUids[e2.uidA]) {
                soloAttackCount++;
            }
        }
        if (soloAttackCount === 0 && linkPartners.length >= 2) {
            return { fail: true, msg: '复发：玄冥联动' + linkPartners.length + '次但搭档' + linkPartners[0] + '从无单独攻击，可能 partner.state._acted 被无条件设 true（吞回合）' };
        }
        return { fail: false };
    }
};
