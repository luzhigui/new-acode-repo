export const VER = 'tests/health-rules/9020-spider-butterfly-target.js V6.1.28';
function findMarker(e, key, val) {
    if (!e) return null;
    if (e[key] === val) return e;
    if (e.entries) {
        for (var j = 0; j < e.entries.length; j++) {
            if (e.entries[j] && e.entries[j][key] === val) return e.entries[j];
        }
    }
    return null;
}
function collectSpiderMarkers(e, out) {
    if (!e || typeof e !== 'object') return out;
    if (e.spiderAction === 'fly' || e.spiderAction === 'return') out.push(e);
    if (Array.isArray(e.entries)) {
        for (var j = 0; j < e.entries.length; j++) collectSpiderMarkers(e.entries[j], out);
    }
    return out;
}
function isHostDeadReturn(e) {
    if (!e || typeof e.text !== 'string') return false;
    return e.text.indexOf('蝶变') !== -1 && e.text.indexOf('宿主已阵亡') !== -1;
}
export const rule86 = {
    group: '精英技能回归',
    name: '小昭妹/姐不可选期被打(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var problems = [];
        var spiderWindows = {};   // spiderUid -> 本次飞天起点 log 下标（多复制体各记各的）
        var sawSpiderMark = false;
        var attachIdx = -1;
        var enemyUids = {};
        for (var q = 0; q < beforeE.length; q++) {
            if (beforeE[q] && beforeE[q].uid !== undefined) enemyUids[beforeE[q].uid] = true;
        }
        var sisterUid = null;
        for (var q2 = 0; q2 < afterA.length; q2++) {
            if (afterA[q2] && afterA[q2].isXiaoZhaoSister) { sisterUid = afterA[q2].uid; break; }
        }
        var sisterTargeted = 0, enemyAttacks = 0;
        function isSpiderTriggerHit(f) {
            if (!f || !f.entries) return false;
            for (var k = 0; k < f.entries.length; k++) {
                var tt = f.entries[k] && typeof f.entries[k].text === 'string' ? f.entries[k].text : '';
                if (tt.indexOf('化为蜘蛛遁走') !== -1 && (tt.indexOf('被吸收') !== -1 || tt.indexOf('免疫本次攻击') !== -1)) return true;
            }
            return false;
        }
        function isImmuneGroup(f) {
            if (f.isImmune === true) return true;
            if (!f.entries) return false;
            for (var k2 = 0; k2 < f.entries.length; k2++) {
                var tx = f.entries[k2] && typeof f.entries[k2].text === 'string' ? f.entries[k2].text : '';
                if (tx.indexOf('免疫') !== -1 || tx.indexOf('被吸收') !== -1 || tx.indexOf('无效') !== -1) return true;
            }
            return false;
        }
        function checkWindow(from, to, uid, label) {
            for (var j = from; j < to; j++) {
                var f = log[j];
                if (!f || f.type !== 'attack-group') continue;
                if (f.uidD === uid && !isImmuneGroup(f) && !isSpiderTriggerHit(f)) {
                    problems.push(label + '期间仍被攻击（第' + (j + 1) + '条日志）');
                }
            }
        }
        for (var i = 0; i < log.length; i++) {
            var e = log[i];
            if (!e) continue;
            if (e.type === 'attack-group') {
                if (enemyUids[e.uidA]) enemyAttacks++;
                if (sisterUid != null && (e.uidD === sisterUid || (e.isDodge === true && e.uidA === sisterUid))) {
                    sisterTargeted++;
                }
            }
            var sm = collectSpiderMarkers(e, []);
            if (sm.length) {
                sawSpiderMark = true;
                for (var mi = 0; mi < sm.length; mi++) {
                    var mk = sm[mi], muid = mk.spiderUid;
                    if (mk.spiderAction === 'fly') {
                        if (muid != null && spiderWindows[muid] == null) spiderWindows[muid] = i;
                    } else if (mk.spiderAction === 'return') {
                        if (muid != null && spiderWindows[muid] != null) {
                            checkWindow(spiderWindows[muid] + 1, i, muid, '妹妹飞天');
                            delete spiderWindows[muid];
                        } else if (muid == null) {
                            for (var wu in spiderWindows) checkWindow(spiderWindows[wu] + 1, i, wu, '妹妹飞天');
                            spiderWindows = {};
                        }
                    }
                }
            }
            var attachM = findMarker(e, 'butterflyAction', 'attach');
            if (attachM) {
                attachIdx = i;
                if (attachM.sisterUid != null) sisterUid = attachM.sisterUid;
                continue;
            }
            if (findMarker(e, 'butterflyAction', 'return') || isHostDeadReturn(e)) {
                if (attachIdx !== -1 && sisterUid != null) checkWindow(attachIdx + 1, i, sisterUid, '姐姐附身');
                attachIdx = -1;
                continue;
            }
        }
        for (var endUid in spiderWindows) checkWindow(spiderWindows[endUid] + 1, log.length, endUid, '妹妹飞天');
        if (attachIdx !== -1 && sisterUid != null) checkWindow(attachIdx + 1, log.length, sisterUid, '姐姐附身');
        var snap = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.ally)) ? ctx.snapshot.ally : null;
        var sisterAfter = null;
        for (var r = 0; r < afterA.length; r++) {
            if (afterA[r] && afterA[r].isXiaoZhaoSister) sisterAfter = afterA[r];
        }
        if (snap && sisterAfter && sisterTargeted === 0 && enemyAttacks >= 5 && (sisterAfter.dmgTaken || 0) === 0) {
            var sisInit = null;
            for (var s = 0; s < snap.length; s++) {
                if (snap[s] && snap[s].isXiaoZhaoSister) sisInit = snap[s];
            }
            if (sisInit && sisInit.pos != null && sisInit.pos <= 3) {
                problems.push('姐姐开局' + sisInit.pos + '号位前排，敌方攻击' + enemyAttacks + '次却整场零承伤零被选（附身前疑似提前不可选）');
            }
        }
        if (problems.length > 0) return { fail: true, msg: '复发：小昭妹/姐不可选期被打：' + problems.slice(0, 3).join(' | ') };
        if (!sawSpiderMark && attachIdx === -1 && enemyAttacks === 0) return 'skip';
        return { fail: false };
    }
};
