export const VER = 'tests/health-rules/9019-wind-push.js V6.2.4';
import { isSilentRelocate, swapMovedUids } from '../9003health-utils.js';
export const rule85 = {
    group: '技能效果回归',
    name: '乘风击退换位异常(回归)',
    test: function(ctx, log) {
        var pushes = [];
        for (var i = 0; i < log.length; i++) {
            var e = log[i];
            if (e && e.type === 'buff-push') pushes.push({ idx: i, entry: e });
        }
        if (pushes.length === 0) return 'skip';
        var windPushes = pushes.filter(function (p) {
            var t = p.entry && p.entry.text;
            return !(typeof t === 'string' && t.indexOf('蓄意轰拳') !== -1);
        });
        if (windPushes.length === 0) return 'skip';
        var pDist = null, pDesc = null, pLand = null;
        for (var p = 0; p < windPushes.length; p++) {
            var pu = windPushes[p].entry;
            var oldPos = pu.oldPos, newPos = pu.newPos;
            if (oldPos != null && newPos != null && newPos !== oldPos + 3) {
                if (!pDist) pDist = '击退距离异常：' + oldPos + '→' + newPos + '号位（应+3）';
                continue;
            }
            if (pu.behindUid != null && pu.text && pu.text.indexOf('移至') === -1) {
                if (!pDesc) pDesc = '击退换位缺身后单位移位描述';
            }
            var pt = typeof pu.text === 'string' ? pu.text : '';
            var pnM = pt.match(/击退！(\S+?)从\d+号位被击退至\d+号位/);
            var bnM = pt.match(/(\S+?)被迫从\d+号位移至\d+号位/);
            var expect = [{ uid: pu.pushTargetUid, pos: newPos, tag: '被击退者', name: pnM ? pnM[1] : null }];
            if (pu.behindUid != null) expect.push({ uid: pu.behindUid, pos: oldPos, tag: '被迫换位者', name: bnM ? bnM[1] : null });
            for (var q = 0; q < expect.length; q++) {
                var exp = expect[q];
                var seen = 0, hit = false;
                for (var r = windPushes[p].idx + 1; r < log.length; r++) {
                    var a = log[r];
                    if (!a || a.type !== 'attack-group' || !a._fxSnapshot) continue;
                    var actual = null;
                    if (a.uidA === exp.uid) actual = a._fxSnapshot.attackerPos;
                    else if (a.uidD === exp.uid) actual = a._fxSnapshot.defenderPos;
                    if (actual == null) continue;
                    var interrupted = false;
                    for (var s = windPushes[p].idx + 1; s < r; s++) {
                        var mid = log[s];
                            if (mid && (mid.type === 'buff-push' || mid.type === 'buff-swap')) {
                                if (mid.pushTargetUid === exp.uid || mid.behindUid === exp.uid ||
                                    mid.uidA === exp.uid || mid.uidB === exp.uid) { interrupted = true; break; }
                                if (swapMovedUids(mid).indexOf(exp.uid) !== -1) { interrupted = true; break; }
                            }
                            if (isSilentRelocate(mid, exp)) { interrupted = true; break; }
                    }
                    if (interrupted) break;
                    seen++;
                    if (actual === exp.pos) { hit = true; break; } // 落到宣告位置即算生效
                }
                if (seen > 0 && !hit) {
                    if (!pLand) pLand = exp.tag + '击退后位置未生效：预期' + exp.pos + '号位（' + seen + '次出场均未落到该位）';
                }
            }
        }
        if (pDist) return { fail: true, msg: '复发：乘风击退距离异常 — ' + pDist };
        if (pDesc) return { fail: true, msg: '复发：乘风击退缺移位描述 — ' + pDesc };
        if (pLand) return { fail: true, msg: '复发：乘风击退未落地 — ' + pLand };
        return { fail: false };
    }
};
