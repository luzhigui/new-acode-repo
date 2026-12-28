export const VER = 'tests/health-rules/9047-mind-control-swap.js V6.2.0';
import { isSilentRelocate } from '../9003health-utils.js';
function stripTags(s) { return (s == null ? '' : String(s)).replace(/<[^>]+>/g, ''); }
function uidByName(name, pools) {
    if (!name) return null;
    var found = null, cnt = 0;
    for (var p = 0; p < pools.length; p++) {
        var arr = pools[p] || [];
        for (var k = 0; k < arr.length; k++) {
            if (arr[k] && arr[k].name === name) { found = arr[k].uid; cnt++; }
        }
    }
    return cnt === 1 ? found : null;
}
function isImmune(uid, pools) {
    if (uid == null) return false;
    for (var p = 0; p < pools.length; p++) {
        var arr = pools[p] || [];
        for (var k = 0; k < arr.length; k++) {
            var u = arr[k];
            if (u && u.uid === uid && u.state && u.state._ctrlImmune) return true;
        }
    }
    return false;
}
function isRelocationOf(entry, uid) {
    if (!entry || uid == null) return false;
    if (entry.type === 'buff-swap' && Array.isArray(entry.swaps)) {
        return entry.swaps.some(function (s) { return s && s.uid === uid; });
    }
    if (entry.type === 'buff-push') {
        return entry.pushTargetUid === uid || entry.behindUid === uid;
    }
    return false;
}
export const rule113 = {
    group: '技能效果回归',
    name: '惑心换位配对与落地(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE) {
        var n = log ? log.length : 0;
        if (n === 0) return 'skip';
        var poolsForSide = function (side) {
            return side === '敌方' ? [beforeE || [], afterE || []] : [beforeA || [], afterA || []];
        };
        var immPools = [beforeA || [], beforeE || [], afterA || [], afterE || []];
        var mc = [];
        for (var i = 0; i < n; i++) {
            var e = log[i];
            if (!e || typeof e.text !== 'string') continue;
            if (e.text.indexOf('惑人心智') === -1) continue;
            if (e.text.indexOf('惑人心智：') !== -1 && e.text.indexOf('扰乱') !== -1) continue; // 宣告横幅
            var txt = stripTags(e.text);
            var swaps = [], isSwap = false, failReason = null, side = null;
            var mNew = txt.match(/🌀\s*惑人心智(敌方|己方)：(.+?) 位置重排！/);
            var mOld = txt.match(/🌀\s*惑人心智(敌方|己方)：(?:(\d+)号位(\S+)与(\d+)号位(\S+)互换位置！|换位失败（(\S+)）)/);
            if (mNew) {
                side = mNew[1];
                var body = mNew[2];
                var re = /(\d+)号位(\S+?)→(\d+)号位/g, mm;
                while ((mm = re.exec(body)) !== null) {
                    swaps.push({ fromPos: parseInt(mm[1], 10), name: mm[2], toPos: parseInt(mm[3], 10) });
                }
                isSwap = swaps.length > 0;
            } else if (mOld) {
                side = mOld[1];
                if (mOld[2]) { // 旧 2 单位互换：A↔B
                    swaps.push({ fromPos: parseInt(mOld[2], 10), name: mOld[3], toPos: parseInt(mOld[4], 10) });
                    swaps.push({ fromPos: parseInt(mOld[4], 10), name: mOld[5], toPos: parseInt(mOld[2], 10) });
                    isSwap = true;
                } else { failReason = mOld[6]; isSwap = false; }
            } else {
                return { fail: true, msg: '复发：惑心条目文本格式无法解析（渲染模板漂移）：' + e.text.slice(0, 80) };
            }
            var entrySwaps = (e.swaps && Array.isArray(e.swaps)) ? e.swaps : null;
            for (var si = 0; si < swaps.length; si++) {
                if (entrySwaps && entrySwaps[si] && entrySwaps[si].uid) swaps[si].uid = entrySwaps[si].uid;
                else swaps[si].uid = uidByName(swaps[si].name, poolsForSide(side));
            }
            mc.push({ idx: i, entry: e, side: side, isSwap: isSwap, failReason: failReason, swaps: swaps });
        }
        if (mc.length === 0) return 'skip'; // 本场没抽到「惑人心智」团队 Buff
        var pOdd = null, pSame = null, pLead = null, pReason = null, pName = null,
            pRange = null, pFrom = null, pTo = null, pLandSeen = null, pLandEnd = null;
        if (mc.length % 2 !== 0) {
            pOdd = '惑心条目数为 ' + mc.length + '（奇数）：一次执行应产出「敌方+己方」两条，出现断链/丢失';
        }
        var segStart = 0;
        for (var k = 0; k < mc.length; k++) {
            var isLast = (k === mc.length - 1);
            var nextSame = !isLast && (mc[k + 1].side === mc[k].side);
            if (!isLast && !nextSame) continue;
            var segLen = k - segStart + 1;
            if (segLen % 2 !== 0) {
                if (!pLead) pLead = '第' + (segStart + 1) + '~' + (k + 1) + '条惑心（连续「' + mc[segStart].side
                    + '」段）共 ' + segLen + ' 条，成不了「敌方+己方」的整组（一次执行应为两条一敌一己）';
            }
            if (segLen === 2 && mc[segStart].side === mc[k].side) {
                if (!pSame) pSame = '第' + (segStart + 1) + '、' + (k + 1) + '条惑心同为「' + mc[segStart].side
                    + '」（一次执行应为一条敌方 + 一条己方）';
            }
            segStart = k + 1;
        }
        for (var k2 = 0; k2 < mc.length; k2++) {
            var it = mc[k2];
            var tag = '第' + (k2 + 1) + '条惑心(' + it.side + ')';
            if (!it.isSwap) {
                if (it.failReason !== '未触发' && it.failReason !== '可用单位不足' && it.failReason !== '无变化') {
                    if (!pReason) pReason = tag + ' FAIL 理由越界：「' + it.failReason + '」（应为 未触发/可用单位不足/无变化）';
                }
                continue;
            }
            var seenFrom = {}, seenTo = {};
            for (var w = 0; w < it.swaps.length; w++) {
                var sw = it.swaps[w];
                if (!sw.name) { if (!pName) pName = tag + ' SWAP 单位名为空'; }
                if (!(sw.fromPos >= 1 && sw.fromPos <= 9) || !(sw.toPos >= 1 && sw.toPos <= 9)) {
                    if (!pRange) pRange = tag + ' SWAP 位置越界：' + sw.fromPos + '→' + sw.toPos + '（应在 1~9）';
                }
                if (sw.fromPos != null) { if (seenFrom[sw.fromPos]) { if (!pFrom) pFrom = tag + ' 多条 swap 共用来源位 ' + sw.fromPos + '号位'; } else seenFrom[sw.fromPos] = 1; }
                if (sw.toPos != null) { if (seenTo[sw.toPos]) { if (!pTo) pTo = tag + ' 多条 swap 共用目标位 ' + sw.toPos + '号位'; } else seenTo[sw.toPos] = 1; }
            }
            for (var w3 = 0; w3 < it.swaps.length; w3++) {
                var swp = it.swaps[w3];
                if (swp.uid == null) continue; // 同名不唯一/定位不到 ⇒ 宁漏勿误
                if (isImmune(swp.uid, immPools)) continue; // 免疫方不落地，跳过判据5
                var exp = { uid: swp.uid, pos: swp.toPos, name: swp.name };
                var seen = 0, hit = false;
                for (var r = it.idx + 1; r < n; r++) {
                    var a = log[r];
                    if (!a || a.type !== 'attack-group' || !a._fxSnapshot) continue;
                    var actual = null;
                    if (a.uidA === exp.uid) actual = a._fxSnapshot.attackerPos;
                    else if (a.uidD === exp.uid) actual = a._fxSnapshot.defenderPos;
                    if (actual == null) continue;
                    var interrupted = false;
                    for (var s = it.idx + 1; s < r; s++) {
                        var mid = log[s];
                        if (!mid) continue;
                        if (isSilentRelocate(mid, exp)) { interrupted = true; break; }
                        if (isRelocationOf(mid, exp.uid)) { interrupted = true; break; }
                    }
                    if (interrupted) break;
                    seen++;
                    if (actual === exp.pos) { hit = true; break; }
                }
                if (seen > 0 && !hit) {
                    if (!pLandSeen) pLandSeen = tag + ' ' + exp.name + ' 换位后位置未生效：预期' + exp.pos + '号位（' + seen + '次出场均未落到该位）';
                }
                if (seen === 0) {
                    var interruptedAll = false;
                    for (var s2 = it.idx + 1; s2 < n; s2++) {
                        var mid2 = log[s2];
                        if (!mid2) continue;
                        if (isSilentRelocate(mid2, exp)) { interruptedAll = true; break; }
                        if (isRelocationOf(mid2, exp.uid)) { interruptedAll = true; break; }
                    }
                    if (!interruptedAll) {
                        var endU = null;
                        var pools93 = [afterA || [], afterE || []];
                        for (var p93 = 0; p93 < pools93.length && !endU; p93++) {
                            var arr93 = pools93[p93] || [];
                            for (var u93 = 0; u93 < arr93.length; u93++) {
                                if (arr93[u93] && arr93[u93].uid === exp.uid) { endU = arr93[u93]; break; }
                            }
                        }
                        if (endU && typeof endU.pos === 'number' && endU.pos !== exp.pos) {
                            if (!pLandEnd) pLandEnd = tag + ' ' + exp.name + ' 换位后位置未生效：预期' + exp.pos
                                + '号位（无后续出场快照，终局站位为 ' + endU.pos + '）';
                        }
                    }
                }
            }
        }
        if (pOdd) return { fail: true, msg: '复发：惑心配对断链 — ' + pOdd };
        if (pSame) return { fail: true, msg: '复发：惑心组内同侧 — ' + pSame };
        if (pLead) return { fail: true, msg: '复发：惑心执行段不成组 — ' + pLead };
        if (pReason) return { fail: true, msg: '复发：惑心失败理由越界 — ' + pReason };
        if (pName) return { fail: true, msg: '复发：惑心换位单位名为空 — ' + pName };
        if (pRange) return { fail: true, msg: '复发：惑心换位位置越界 — ' + pRange };
        if (pFrom) return { fail: true, msg: '复发：惑心多条共用来源位 — ' + pFrom };
        if (pTo) return { fail: true, msg: '复发：惑心多条共用目标位 — ' + pTo };
        if (pLandSeen) return { fail: true, msg: '复发：惑心换位未落地 — ' + pLandSeen };
        if (pLandEnd) return { fail: true, msg: '复发：惑心换位未落地（终局兜底）— ' + pLandEnd };
        return { fail: false };
    }
};
