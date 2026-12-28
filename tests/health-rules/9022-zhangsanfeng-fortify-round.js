export const VER = 'tests/health-rules/9022-zhangsanfeng-fortify-round.js V6.1.27';
import { getSkillParams } from '../../core/201-config-5v5.js';
import { firstActiveRoundOf } from '../9003health-utils.js';
export const rule88 = {
    group: '精英技能回归',
    name: '张三丰核心机制回归(严阵以待/如沐春风/生生不息)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var zhang = null, zhangTeam = null;
        var endTeams = [afterE, afterA];
        for (var t = 0; t < endTeams.length && !zhang; t++) {
            var arr = endTeams[t] || [];
            for (var i = 0; i < arr.length; i++) {
                if (arr[i] && arr[i].isZhangSanfeng) { zhang = arr[i]; zhangTeam = arr; break; }
            }
        }
        if (!zhang) return 'skip'; // 没张三丰这场不触发该机制
        var zhangCount = 0;
        for (var zc = 0; zc < endTeams.length; zc++) {
            var zca = endTeams[zc] || [];
            for (var zci = 0; zci < zca.length; zci++) if (zca[zci] && zca[zci].isZhangSanfeng) zhangCount++;
        }
        for (var s = 0; s < log.length; s++) {
            var se = log[s];
            if (se && se.text && se.text.indexOf('如沐春风') !== -1) {
                return { fail: true, msg: '复发：战报重现「如沐春风」（V6.1.7 已取消该技能，疑似 springBreeze 分支被误加回）' };
            }
        }
        var tfRound = null;
        try {
            var tf = getSkillParams('张三丰', 'tenRoundFortify');
            if (tf && typeof tf.round === 'number') tfRound = tf.round;
        } catch (err) { tfRound = null; }
        if (tfRound == null) return 'skip';
        var inOpening = false;
        var openTeams = [beforeA, beforeE];
        for (var oi = 0; oi < openTeams.length && !inOpening; oi++) {
            var oa = openTeams[oi] || [];
            for (var oj = 0; oj < oa.length; oj++) {
                if (oa[oj] && oa[oj].isZhangSanfeng) { inOpening = true; break; }
            }
        }
        var arrivalRound = inOpening ? 1 : firstActiveRoundOf(log, '张三丰');
        if (arrivalRound <= 0) return 'skip'; // 既不在开战阵容、战报里也定位不到进场回合 ⇒ 无法断言
        var expectedRound = arrivalRound + tfRound;
        if (!zhang.alive) return 'skip';
        var campFortify = false;
        var teamBuffs = (ctx && ctx.activeBuffs) || [];
        for (var bi = 0; bi < teamBuffs.length; bi++) {
            if (teamBuffs[bi] && teamBuffs[bi].key === 'fortify') { campFortify = true; break; }
        }
        if (zhangTeam !== afterA) campFortify = false;
        var maxRound = 0, curRound = 0, fortifyFirstRound = -1;
        for (var r = 0; r < log.length; r++) {
            var e = log[r];
            if (!e) continue;
            if (e.type === 'round-start' && typeof e.text === 'string') {
                var m = e.text.match(/第(\d+)回合开始/);
                if (m) { curRound = parseInt(m[1], 10); if (curRound > maxRound) maxRound = curRound; }
                continue;
            }
            if (e.type === 'buff-summary' && typeof e.text === 'string'
                && e.text.indexOf('严阵以待：张三丰') !== -1
                && fortifyFirstRound < 0) {
                fortifyFirstRound = curRound;
            }
        }
        if (zhangCount > 1) return { fail: false };
        if (campFortify) return { fail: false }; // 团队版已挂 ⇒ 时序无法归因（见 3.5）
        if (maxRound < expectedRound) return 'skip';
        if (fortifyFirstRound < 0) {
            return { fail: true, msg: '复发：张三丰存活到第' + maxRound + '回合仍未触发严阵以待（第' + arrivalRound + '回合起在场，配置 tenRoundFortify.round=' + tfRound + '，应第' + expectedRound + '回合开始触发，疑似 tenRoundFortify 机制被撤或 round 回退）' };
        }
        if (fortifyFirstRound !== expectedRound) {
            return { fail: true, msg: '复发：严阵以待首次出现在第' + fortifyFirstRound + '回合（第' + arrivalRound + '回合起在场，配置 tenRoundFortify.round=' + tfRound + '，应恰为第' + expectedRound + '回合开始；提前=触发点被改小，推迟=round 被改大）' };
        }
        for (var ob = 0; ob < log.length; ob++) {
            var obe = log[ob];
            if (!obe || typeof obe.text !== 'string' || obe.text.indexOf('☯ 生生不息：') === -1) continue;
            if (obe.text.indexOf('张三丰') === -1) continue; // 只认张三丰自身触发的生生不息行
            if (obe.text.indexOf('生命已满') !== -1 && obe.text.indexOf('溢出') === -1) {
                return { fail: true, msg: '复发：张三丰满血触发生生不息却无溢出转嫁（「生命已满」且无「溢出」，V6.1.7 溢出转嫁分支疑似被回退成纯回血）' };
            }
        }
        return { fail: false };
    }
};
