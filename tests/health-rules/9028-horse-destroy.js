export const VER = 'tests/health-rules/9028-horse-destroy.js V6.1.16';
import { CONFIG } from '../../core/201-config-5v5.js';
function baseProb() {
    var b = null;
    try {
        var hf = CONFIG.BUFFS && CONFIG.BUFFS.horseFormation;
        if (hf) b = hf.destroyProb;
    } catch (e) { b = null; }
    if (typeof b !== 'number') b = 0.5;
    return Math.round(b * 100);
}
function buildDecaySet(base) {
    var set = {}, p = base;
    for (var i = 0; i < 16 && p > 0; i++) {
        set[p] = true;
        p = Math.floor(p / 2);
    }
    return set;
}
export const rule94 = {
    group: '数值回归',
    name: '拒马阵生成销毁判据(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var n = log ? log.length : 0;
        if (n === 0) return 'skip';
        var BASE_PROB = baseProb();
        var decaySet = buildDecaySet(BASE_PROB);
        var curRound = 0;
        var seenThisRound = {};
        var checked = 0;
        for (var i = 0; i < n; i++) {
            var e = log[i];
            if (!e) continue;
            if (e.type === 'round-start') {
                var rm = (e.text || '').match(/第(\d+)回合/);
                if (rm) { curRound = parseInt(rm[1], 10); seenThisRound = {}; }
                continue;
            }
            var list = Array.isArray(e) ? e : [e];
            for (var k = 0; k < list.length; k++) {
                var it = list[k];
                if (!it || typeof it.text !== 'string') continue;
                var m = it.text.match(/🐴\s*拒马阵：(\d+)号位拒马(消散|未消散)（成功率(\d+)%，(\d+)）/);
                if (!m) continue;
                var pos = parseInt(m[1], 10);
                var success = (m[2] === '消散');
                var prob = parseInt(m[3], 10);
                var roll = parseInt(m[4], 10);
                checked++;
                if (!(roll >= 1 && roll <= 100)) {
                    return { fail: true, msg: '复发：拒马判定roll越界：第' + curRound + '回合 ' + pos + '号位拒马判定 roll=' + roll
                        + ' 越界（应在 1~100，destroyHorse 的 nextInt 边界被改动）' };
                }
                if (success !== (roll <= prob)) {
                    return { fail: true, msg: '复发：拒马判定写反：第' + curRound + '回合 ' + pos + '号位拒马 roll=' + roll + '、成功率'
                        + prob + '%，却判为"' + m[2] + '"（判定写反，应为 roll<=' + prob + ' 才消散）' };
                }
                if (!decaySet[prob]) {
                    return { fail: true, msg: '复发：拒马销毁概率递减链断点：第' + curRound + '回合 ' + pos + '号位拒马销毁概率为' + prob
                        + '%，既非基值 ' + BASE_PROB + '% 也不在递减序列（递减链断点，或被写死成别的常数）' };
                }
                var uid = (it.horseUid != null && it.horseUid !== '') ? String(it.horseUid) : null;
                var dedupKey = uid != null ? ('uid:' + uid) : ('pos:' + pos);
                if (seenThisRound[dedupKey]) {
                    return { fail: true, msg: '复发：拒马同回合重复清算：第' + curRound + '回合 '
                        + (uid != null ? ('uid=' + uid + ' 的拒马') : (pos + '号位拒马'))
                        + '被清算两次（同一只拒马重复进入销毁判定）' };
                }
                seenThisRound[dedupKey] = true;
                if (!(pos >= 1 && pos <= 9)) {
                    return { fail: true, msg: '复发：拒马出现在' + pos + '号位（站位越界，可用位应取 1~9 的空位）' };
                }
            }
        }
        if (checked === 0) return 'skip'; // 本场没抽到「巨马阵」团队 Buff，未生成拒马
        return { fail: false };
    }
};
