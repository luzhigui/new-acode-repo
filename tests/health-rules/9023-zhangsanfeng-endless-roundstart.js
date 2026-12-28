export const VER = 'tests/health-rules/9023-zhangsanfeng-endless-roundstart.js V6.1.11';
import { firstActiveRoundOf } from '../9003health-utils.js';
export const rule89 = {
    group: '精英技能回归',
    name: '张三丰生生不息回合开始触发缺失(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var zhang = null;
        var teams = [afterA, afterE];
        for (var t = 0; t < teams.length; t++) {
            var arr = teams[t] || [];
            for (var i = 0; i < arr.length; i++) {
                if (arr[i] && arr[i].isZhangSanfeng) { zhang = arr[i]; break; }
            }
            if (zhang) break;
        }
        if (!zhang) return 'skip'; // 没张三丰这场不触发该机制
        if (!zhang.alive) return 'skip';
        var n = log ? log.length : 0;
        if (n === 0) return 'skip';
        var inOpening = false;
        var openTeams = [beforeA, beforeE];
        for (var ot = 0; ot < openTeams.length && !inOpening; ot++) {
            var oa = openTeams[ot] || [];
            for (var oi = 0; oi < oa.length; oi++) { if (oa[oi] && oa[oi].isZhangSanfeng) { inOpening = true; break; } }
        }
        var activeFrom = inOpening ? 1 : firstActiveRoundOf(log, '张三丰');
        if (activeFrom <= 0) activeFrom = 1;   // 定位不到进场回合 ⇒ 按开战在场（宁漏勿误）
        var curRoundStartIdx = -1, curRoundNo = 0, curIa = -1, curIe = -1;
        var missing = 0, missingRounds = [];
        function isRoundStart(e) { return !!e && e.type === 'round-start'; }
        function isZhangHeal(e) {
            return !!e && e.type === 'info' && typeof e.text === 'string' && e.text.indexOf('☯ 生生不息：张三丰') !== -1;
        }
        function settleWindow() {
            if (curRoundNo > 0 && curRoundNo < activeFrom) return;
            var ia = (curIa === -1) ? n : curIa;
            if (!(curIe !== -1 && curIe < ia)) {
                missing++;
                if (missingRounds.length < 8) missingRounds.push(curRoundNo);
            }
        }
        for (var k = 0; k < n; k++) {
            var e = log[k];
            if (!e) continue;
            if (isRoundStart(e)) {
                if (curRoundStartIdx !== -1) settleWindow();
                curRoundStartIdx = k;
                var m = (typeof e.text === 'string') ? e.text.match(/第(\d+)回合开始/) : null;
                curRoundNo = m ? parseInt(m[1], 10) : 0;
                curIa = -1; curIe = -1;
                continue;
            }
            if (curRoundStartIdx === -1) continue; // 还没进入第一个回合
            if (e.type === 'attack-group' && curIa === -1) curIa = k;
            if (isZhangHeal(e) && curIe === -1) curIe = k;
        }
        if (curRoundStartIdx !== -1) settleWindow();
        if (missing > 0) {
            return { fail: true, msg: '复发：张三丰存活到终局，但第' + missingRounds[0] + '回合开始环节缺少生生不息（应回合开始即回血，疑似 ON_ROUND_START 触发点被删回 V6.1.8）' };
        }
        return { fail: false };
    }
};
