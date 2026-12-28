export const VER = 'tests/health-rules/9018-kulian-prompt.js V6.1.13';
export const rule84 = {
    group: '战报渲染回归',
    name: '苦练提示数值错误/异常高频(回归)',
    test: function(ctx, log) {
        var count = 0, zeroVal = 0, tripleText = 0, badVal = 0, badDetail = '';
        var curRound = 0, perRound = {};
        for (var i = 0; i < log.length; i++) {
            var e = log[i];
            if (!e) continue;
            if (e.factType === 'roundStart' && e.data && typeof e.data.round === 'number') {
                curRound = e.data.round;
            } else if (e.type === 'round-start') {
                var rm = (e.text || '').match(/第(\d+)回合/);
                if (rm) curRound = parseInt(rm[1], 10);
            } else if ((e.text || '').indexOf('回合开始') !== -1) {
                var rm2 = (e.text || '').match(/第(\d+)回合/);
                if (rm2) curRound = parseInt(rm2[1], 10);
            }
            if (!e.text) continue;
            if (e.text.indexOf('🏋️ 苦练') === -1) continue;
            count++;
            if (curRound > 0) perRound[curRound] = (perRound[curRound] || 0) + 1;
            if (e.text.indexOf('+0攻') !== -1 || e.text.indexOf('+0防') !== -1) zeroVal++;
            if (e.text.indexOf('自身三倍') !== -1) tripleText++;
            var m = e.text.match(/激励全体队友\+(\d+)攻\+(\d+)防\+(\d+)血上限/);
            if (m) {
                var a = parseInt(m[1], 10), d = parseInt(m[2], 10), h = parseInt(m[3], 10);
                if (a !== 1 || d !== 2 || h !== 5) {
                    badVal++;
                    badDetail = '(' + a + '攻/' + d + '防/' + h + '血上限)';
                }
            }
        }
        if (count === 0) return 'skip';
        if (zeroVal > 0) {
            return { fail: true, msg: '复发：苦练提示占位未过滤：' + zeroVal + '处数值为+0攻/+0防（占位提示未过滤，数值不对）' };
        }
        if (tripleText > 0) {
            return { fail: true, msg: '复发：苦练提示仍写"自身三倍"（V6.1.8 应改"自身双倍"，render/30 文案回退）' };
        }
        if (badVal > 0) {
            return { fail: true, msg: '复发：苦练提示数值与版本不符：' + badDetail + '与当前版本(+1攻/+2防/+5血上限，V6.1.7)不符' };
        }
        var dupRound = 0, dupCount = 0;
        for (var rk in perRound) {
            if (perRound[rk] >= 2) { dupRound = parseInt(rk, 10); dupCount = perRound[rk]; break; }
        }
        if (dupRound > 0) {
            return { fail: true, msg: '复发：第' + dupRound + '回合出现' + dupCount + '次苦练提示（本应每回合每单位仅1次，疑刷屏/死循环）' };
        }
        var maxRound = 0;
        for (var rk2 in perRound) { var rn = parseInt(rk2, 10); if (rn > maxRound) maxRound = rn; }
        var upper = maxRound > 0 ? maxRound + 1 : 24;
        if (count > upper) {
            return { fail: true, msg: '异常：苦练提示出现' + count + '次 > 本场回合数' + maxRound
                + '（每回合叠加设计，一场应≤回合数，疑死循环）' };
        }
        return { fail: false };
    }
};
