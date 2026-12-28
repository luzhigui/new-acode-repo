export const VER = 'tests/health-rules/9015-zhang-switch.js V6.3.3';
import { entryTextsDeep, swapMovedUids } from '../9003health-utils.js';
function isSwitchEntry(e) {
    if (!e) return false;
    if (e.isZhangSwitch === true) return true;
    var texts = entryTextsDeep(e);
    for (var i = 0; i < texts.length; i++) {
        if (texts[i].indexOf('张无忌切换近战形态') !== -1) return true;
    }
    return false;
}
function isClawExecuteOn(e, targetName) {
    if (!e || !targetName) return false;
    var texts = entryTextsDeep(e);
    for (var i = 0; i < texts.length; i++) {
        var t = texts[i];
        if (t.indexOf('九阴白骨爪斩杀！') === -1) continue;
        var m = t.match(/对 (.+?) 造成/);
        if (m && m[1] === targetName) return true;
    }
    return false;
}
function roundAt(log, idx) {
    for (var i = idx; i >= 0; i--) {
        var e = log[i];
        if (e && e.type === 'round-start') {
            var m = (e.text || '').match(/第(\d+)回合/);
            if (m) return parseInt(m[1], 10);
        }
    }
    return 0;
}
export const rule81 = {
    group: '技能时机回归',
    name: '张无忌近身切换时机(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var switches = [];
        var curRound = 0;
        for (var i = 0; i < log.length; i++) {
            var e = log[i];
            if (!e) continue;
            if (e.type === 'round-start') {
                var m = (e.text || '').match(/第(\d+)回合/);
                if (m) curRound = parseInt(m[1], 10);
            }
            if (isSwitchEntry(e)) {
                switches.push({ idx: i, round: curRound, uid: (e.unitUid != null ? e.unitUid : null) });
            }
        }
        if (switches.length === 0) return 'skip';
        var byUid = {};
        for (var s = 0; s < switches.length; s++) {
            var key = switches[s].uid;
            (byUid[key] = byUid[key] || []).push(switches[s]);
        }
        for (var gk in byUid) {
            if (byUid[gk].length > 1) {
                return { fail: true, msg: '复发：张无忌(' + gk + ')近战形态切换' + byUid[gk].length + '次（每个张无忌每场应仅1次）' };
            }
        }
        var snap = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.ally)) ? ctx.snapshot.ally : null;
        if (!snap) return { fail: false };
        for (var gk2 in byUid) {
            var sw = byUid[gk2][0];
            var zhangUid = sw.uid;
            var zhangInitPos = null;
            for (var k = 0; k < snap.length; k++) {
                if (snap[k] && snap[k].isZhang && snap[k].uid === zhangUid) zhangInitPos = snap[k].pos;
            }
            if (zhangInitPos == null) continue;   // 快照定位不到该张无忌：不判其时机
            var frontPos = ((zhangInitPos - 1) % 3) + 1;
            var frontUid = null, frontName = null;
            for (var k2 = 0; k2 < snap.length; k2++) {
                var u2 = snap[k2];
                if (u2 && !u2.isHorse && !u2.isLionCub && u2.pos === frontPos && u2.uid !== undefined && u2.uid !== zhangUid) { frontUid = u2.uid; frontName = u2.name || null; }
            }
            if (frontUid == null) continue;
            var selfMoved = false;
            for (var m = 0; m < log.length; m++) {
                var er = log[m];
                if (!er) continue;
                if (er.type === 'buff-swap' && swapMovedUids(er).indexOf(zhangUid) !== -1) { selfMoved = true; break; }
                if (er.type === 'buff-swap' && (er.uidA === zhangUid || er.uidB === zhangUid)) { selfMoved = true; break; }
                if (er.type === 'buff-push' && (er.pushTargetUid === zhangUid || er.behindUid === zhangUid)) { selfMoved = true; break; }
            }
            if (selfMoved) continue;
            var frontDead = null, posChanged = false;
            for (var j = 0; j < sw.idx; j++) {
                var f = log[j];
                if (!f) continue;
                if (frontDead === null && f.isDead === true && f.uidD === frontUid) {
                    frontDead = { round: roundAt(log, j), idx: j };
                }
                if (frontDead === null && isClawExecuteOn(f, frontName)) {
                    frontDead = { round: roundAt(log, j), idx: j };
                }
                if (f.type === 'buff-push' || f.type === 'buff-swap') posChanged = true;
            }
            if (frontDead === null && sw.round <= 1 && !posChanged) {
                return { fail: true, msg: '复发：第' + sw.round + '回合同列前排队友存活，张无忌(' + zhangUid + ')却切换近战（切换时机过早）' };
            }
            if (frontDead !== null && !posChanged && sw.round >= frontDead.round + 2) {
                return { fail: true, msg: '复发：前排队友第' + frontDead.round + '回合阵亡，张无忌(' + zhangUid + ')第' + sw.round + '回合才切换近战（切换时机过晚）' };
            }
        }
        return { fail: false };
    }
};
