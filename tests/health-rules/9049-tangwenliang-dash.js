export const VER = 'tests/health-rules/9049-tangwenliang-dash.js V2.0.3';
import { entryTextsDeep, isSilentRelocate, swapMovedUids } from '../9003health-utils.js';
function isOtherRelocate(mid, name) {
    if (!mid || !name) return false;
    var texts = entryTextsDeep(mid);
    for (var i = 0; i < texts.length; i++) {
        var tk = String(texts[i]);
        if (tk.indexOf('唐文亮冲刺·七伤齐发') !== -1 && tk.indexOf(name) !== -1) return true;
    }
    return false;
}
export const rule171 = {
    group: '技能效果回归',
    name: '唐文亮冲刺落地(回归)',
    test: function(ctx, log, beforeA, beforeE) {
        var n = log ? log.length : 0;
        if (n === 0) return 'skip';
        var dashes = [];
        for (var i = 0; i < n; i++) {
            var e = log[i];
            if (!e) continue;
            var texts = entryTextsDeep(e);
            for (var t = 0; t < texts.length; t++) {
                var tk = String(texts[t]);
                var di = tk.indexOf('唐文亮冲刺·七伤齐发：');
                if (di === -1) continue;
                var body = tk.slice(di);
                var cut = body.indexOf('。');
                if (cut !== -1) body = body.slice(0, cut);
                var moves = [];
                var mre = /([^\s、；。，：]+?) (\d)→(\d)/g;
                var mm;
                while ((mm = mre.exec(body)) !== null) {
                    moves.push({ name: mm[1], from: parseInt(mm[2], 10), to: parseInt(mm[3], 10) });
                }
                dashes.push({ idx: i, moves: moves });
                break;   // 一条报幕只落一个 text，命中即收
            }
        }
        if (dashes.length === 0) return 'skip';   // 本场唐文亮没冲刺（未出阵/未满 7 次出手）
        var tangUid = null;
        var snapE = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.enemy)) ? ctx.snapshot.enemy : (beforeE || []);
        for (var s = 0; s < snapE.length; s++) {
            if (snapE[s] && snapE[s].name === '唐文亮') { tangUid = snapE[s].uid; break; }
        }
        if (tangUid == null) return 'skip';   // 快照定位不到（此时已有冲刺，不应发生）；宁漏勿误
        var uidByName = function (nm) {
            if (!nm) return null;
            var pools = [snapE, (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.ally)) ? ctx.snapshot.ally : (beforeA || [])];
            var found = null, cnt = 0;
            for (var p = 0; p < pools.length; p++) {
                for (var k = 0; k < (pools[p] || []).length; k++) {
                    if (pools[p][k] && pools[p][k].name === nm) { found = pools[p][k].uid; cnt++; }
                }
            }
            return cnt === 1 ? found : null;
        };
        var roundAt = function (idx) {
            for (var q = idx; q >= 0; q--) {
                var e2 = log[q];
                if (e2 && e2.type === 'round-start') {
                    var mm2 = (e2.text || '').match(/第(\d+)回合/);
                    if (mm2) return parseInt(mm2[1], 10);
                }
            }
            return 0;
        };
        var checkLanding = function (uid, name, idx, expectPos, tag) {
            var seen = 0, hit = false;
            for (var r = idx + 1; r < n; r++) {
                var a = log[r];
                if (!a || a.type !== 'attack-group' || !a._fxSnapshot) continue;
                var actual = null;
                if (a.uidA === uid) actual = a._fxSnapshot.attackerPos;
                else if (a.uidD === uid) actual = a._fxSnapshot.defenderPos;
                if (actual == null) continue;
                var interrupted = false;
                for (var s2 = idx + 1; s2 < r; s2++) {
                    var mid = log[s2];
                    if (mid && (mid.type === 'buff-push' || mid.type === 'buff-swap')) {
                        if (mid.pushTargetUid === uid || mid.behindUid === uid ||
                            mid.uidA === uid || mid.uidB === uid) { interrupted = true; break; }
                        if (mid.type === 'buff-swap') {
                            var movedUids = swapMovedUids(mid);
                            if (uid != null && movedUids.indexOf(uid) !== -1) { interrupted = true; break; }
                            var sw = mid.swaps;
                            if (Array.isArray(sw)) {
                                for (var si = 0; si < sw.length; si++) {
                                    if (sw[si] && name && sw[si].name === name) { interrupted = true; break; }
                                }
                                if (interrupted) break;
                            } else if (name && typeof mid.text === 'string' && mid.text.indexOf(name) !== -1) {
                                interrupted = true; break;
                            }
                        }
                    }
                    if (isSilentRelocate(mid, { name: name, pos: expectPos })) { interrupted = true; break; }
                    if (isOtherRelocate(mid, name)) { interrupted = true; break; }
                }
                if (interrupted) break;
                seen++;
                if (actual === expectPos) { hit = true; break; }
            }
            if (seen > 0 && !hit) return tag + '未落到宣告位 ' + expectPos + ' 号位（' + seen + ' 次出场均未落到）';
            return null;
        };
        var outOfRange = null, notLanded = null;
        for (var d = 0; d < dashes.length; d++) {
            var da = dashes[d];
            var tag = '第' + roundAt(da.idx) + '回合冲刺';
            if (da.moves.length === 0) continue;   // 全被挡/免疫/原地未动：无宣告移动，不判位置（照实报幕）
            var nameCount = {};
            for (var nc = 0; nc < da.moves.length; nc++) {
                var nmc = da.moves[nc] && da.moves[nc].name;
                if (nmc) nameCount[nmc] = (nameCount[nmc] || 0) + 1;
            }
            for (var mv = 0; mv < da.moves.length; mv++) {
                var mo = da.moves[mv];
                if (mo && mo.name && nameCount[mo.name] > 1) continue;
                if (!(mo.to >= 1 && mo.to <= 9)) {
                    if (!outOfRange) outOfRange = tag + ' ' + mo.name + ' 宣告位越界：' + mo.to;
                    continue;
                }
                var uid = (mo.name === '唐文亮') ? tangUid : uidByName(mo.name);
                if (uid == null) continue;   // 同名多实例/定位不到 ⇒ 宁漏勿误
                var p = checkLanding(uid, mo.name, da.idx, mo.to, mo.name + '落位');
                if (p && !notLanded) notLanded = tag + ' ' + p;
            }
        }
        if (outOfRange) return { fail: true, msg: '复发：唐文亮冲刺宣告位越界 — ' + outOfRange };
        if (notLanded) return { fail: true, msg: '复发：唐文亮冲刺未落到宣告位 — ' + notLanded };
        return { fail: false };
    }
};
