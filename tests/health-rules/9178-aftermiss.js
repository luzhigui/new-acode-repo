export const VER = 'tests/health-rules/9178-aftermiss.js V6.1.10';
export const rule71 = {
    group: '精英技能回归',
    name: '宋青书未命中重试(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var songUid = null;
        var hasZhou = false;
        var allBefore = (beforeA || []).concat(beforeE || []);
        for (var i = 0; i < allBefore.length; i++) {
            var u = allBefore[i];
            if (!u) continue;
            if (u.name === '宋青书' && songUid === null) songUid = u.uid;
            if (u.name === '周芷若') hasZhou = true;
        }
        if (songUid === null) return 'skip';
        if (!hasZhou) return 'skip';
        var missCount = 0;
        var fenGrant = 0;
        var fenTrigger = 0;
        for (var j = 0; j < log.length; j++) {
            var e = log[j];
            if (!e) continue;
            if (e.isMiss && e.uidA === songUid) missCount++;
            var txt = e.text || '';
            if (txt.indexOf('性奋') !== -1) {
                if (txt.indexOf('获得额外攻击机会') !== -1) fenTrigger++;
                else if (txt.indexOf('受周芷若激励') !== -1) fenGrant++;
            }
        }
        if (missCount === 0) return 'skip';
        if (fenGrant > 0 && fenTrigger === 0) {
            return { fail: true, msg: '复发：宋青书未命中' + missCount + '次且性奋授权' + fenGrant + '次却整场零次性奋触发，afterMiss/攻击后信号链可能断裂' };
        }
        return { fail: false };
    }
};
