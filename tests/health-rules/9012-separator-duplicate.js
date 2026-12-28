export const VER = 'tests/health-rules/9012-separator-duplicate.js V6.0.0';
export const rule78 = {
    group: '日志回归',
    name: '回合分隔符重复(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var startSeen = {};
        var endSeen = {};
        var dup = null;
        var sawSeparator = false;
        for (var j = 0; j < log.length; j++) {
            var e = log[j];
            if (!e || !e.text) continue;
            var t = String(e.text).replace(/<[^>]+>/g, '');
            var m = t.match(/第(\d+)回合(开始|结束)/);
            if (!m) continue;
            sawSeparator = true;
            var round = parseInt(m[1], 10);
            if (m[2] === '开始') {
                if (startSeen[round]) { dup = '第' + round + '回合出现两次开始分隔符'; break; }
                startSeen[round] = true;
            } else {
                if (endSeen[round]) { dup = '第' + round + '回合出现两次结束分隔符'; break; }
                endSeen[round] = true;
            }
        }
        if (!sawSeparator) return 'skip';
        if (dup) return { fail: true, msg: '复发：回合分隔符重复：' + dup + '（双分隔符）' };
        return { fail: false };
    }
};
