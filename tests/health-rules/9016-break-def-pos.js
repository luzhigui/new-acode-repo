export const VER = 'tests/health-rules/9016-break-def-pos.js V6.1.9';
import { CONFIG } from '../../core/201-config-5v5.js';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
const KONG_WEN_BREAK_CAP = 30;   // content yeHuo.params.breakDef（空闻不再慈悲）
function breakCapByDef(targetDef) {
    var tiers = CONFIG && CONFIG.WARRIOR_BREAK_DEF_TIERS;
    var maxTier = 0;
    if (Array.isArray(tiers)) {
        for (var ti = 0; ti < tiers.length; ti++) {
            if (tiers[ti] && typeof tiers[ti].reduce === 'number') {
                if (tiers[ti].reduce > maxTier) maxTier = tiers[ti].reduce;
                if (tiers[ti].defMax !== null && targetDef <= tiers[ti].defMax) return tiers[ti].reduce;
            }
        }
    }
    var ext = CONFIG && CONFIG.WARRIOR_BREAK_DEF_EXTEND;
    if (ext && typeof ext.fromDef === 'number' && typeof ext.baseReduce === 'number'
        && typeof ext.stepDef === 'number' && ext.stepDef > 0 && typeof ext.stepReduce === 'number'
        && targetDef > ext.fromDef) {
        return ext.baseReduce + Math.ceil((targetDef - ext.fromDef) / ext.stepDef) * ext.stepReduce;
    }
    return maxTier || 6;
}
function findTargetDef(name, beforeA, beforeE, afterA, afterE) {
    var lists = [beforeA, beforeE, afterA, afterE], best = -1;
    for (var li = 0; li < lists.length; li++) {
        var arr = lists[li];
        if (!Array.isArray(arr)) continue;
        for (var ui = 0; ui < arr.length; ui++) {
            var u = arr[ui];
            if (u && u.name === name && typeof u.def === 'number' && isFinite(u.def) && u.def > best) best = u.def;
        }
    }
    return best;
}
export const rule82 = {
    group: '战报渲染回归',
    name: '破防显示位置/破防量(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var misplace = 0, latePos = 0, badReduce = 0, total = 0, badSamples = [];
        var brkFacts = (ctx && Array.isArray(ctx.facts) ? ctx.facts : [])
            .filter(function(f) { return f && f.factType === FACT_TYPES.BREAK_DEF && f.data; })
            .map(function(f) { return f.data; });
        var factCursor = 0;
        for (var i = 0; i < log.length; i++) {
            var e = log[i];
            if (!e || e.type !== 'attack-group' || !e.entries) continue;
            var brk = null, brkIdx = -1, waveIdx = -1;
            for (var j = 0; j < e.entries.length; j++) {
                var en = e.entries[j];
                if (!en) continue;
                var t = en.text || '';
                if (waveIdx === -1 && t.indexOf('波动：') !== -1) waveIdx = j;
                if (!brk && t.indexOf('🗡️') !== -1 && t.indexOf('破防') !== -1) { brk = en; brkIdx = j; }
            }
            if (!brk) continue;
            total++;
            if (waveIdx !== -1 && brkIdx > waveIdx) latePos++;
            var plain = (brk.text || '').replace(/<[^>]+>/g, '');
            var ma = plain.match(/🗡️\s*(\S+)\s*破防：(\S+)\s*防御/);
            if (ma) {
                var head = '';
                for (var hj = 0; hj < e.entries.length; hj++) {
                    var ht = (e.entries[hj] && e.entries[hj].text || '').replace(/<[^>]+>/g, '');
                    if (ht.indexOf('破防：') !== -1) continue;   // 破防行自身不能当 head（会自证通过）
                    if (ht.indexOf('→') !== -1 && ht.indexOf('(攻') !== -1) { head = ht; break; }
                }
                if (!head) head = plain;
                if (head.indexOf(ma[1]) === -1 || head.indexOf(ma[2]) === -1) misplace++;
            }
            var mr = plain.match(/防御\s*-(\d+(?:\.\d+)?)/);
            if (mr) {
                var reduce = parseFloat(mr[1]);
                var confirmed = false;
                if (ma) {
                    for (var fc = factCursor; fc < brkFacts.length; fc++) {
                        var bf = brkFacts[fc];
                        if (bf.attackerName === ma[1] && bf.targetName === ma[2] && Number(bf.reduce) === reduce) {
                            confirmed = true;
                            factCursor = fc + 1;
                            break;
                        }
                    }
                }
                var brkCap = -1;
                if (ma && ma[1] === '空闻') {
                    brkCap = KONG_WEN_BREAK_CAP;
                } else if (!confirmed) {
                    var tDef = ma ? findTargetDef(ma[2], beforeA, beforeE, afterA, afterE) : -1;
                    brkCap = breakCapByDef(tDef >= 0 ? tDef : 80);
                    if (tDef >= 0) brkCap = Math.min(brkCap, Math.floor(tDef));
                }
                if (confirmed) {
                    // 显示值已与战中落地的 BREAK_DEF 事实逐条一致：上限用本组抬头「战后防御」反推战前防御（含小数容差 +1）
                    // 校验，不再拿开局/终局快照（会漏掉战中临时加防导致合法破防被误报，#511）。
                    if (!(reduce > 0)) {
                        badReduce++; badSamples.push('第' + i + '组破防显示归零或非法：' + plain.slice(0, 80));
                    } else if (!(ma && ma[1] === '空闻')) {
                        var hm = head.match(/防\s*(\d+(?:\.\d+)?)/);
                        if (hm) {
                            var preDefUpper = parseFloat(hm[1]) + reduce + 0.999;
                            var trueCap = Math.min(breakCapByDef(preDefUpper), Math.floor(preDefUpper));
                            if (reduce > trueCap) {
                                badReduce++;
                                badSamples.push('第' + i + '组「' + plain.slice(0, 80) + '」→ 解析值 ' + reduce + '，战中防御反推上限 ' + trueCap);
                            }
                        }
                    }
                } else if (!(reduce > 0 && reduce <= brkCap)) {
                    badReduce++; badSamples.push('第' + i + '组「' + plain.slice(0, 80) + '」→ 解析值 ' + reduce + '，上限 ' + brkCap);
                } else if (ma) {
                    var mismatch = null;
                    for (var fd = factCursor; fd < Math.min(brkFacts.length, factCursor + 4); fd++) {
                        var bf2 = brkFacts[fd];
                        if (bf2.attackerName === ma[1] && bf2.targetName === ma[2]) { mismatch = bf2; break; }
                    }
                    if (mismatch && Number(mismatch.reduce) !== reduce) {
                        badReduce++;
                        badSamples.push('第' + i + '组显示 ' + reduce + ' 与战中破防事实 ' + mismatch.reduce + ' 不一致');
                    }
                }
            }
        }
        for (var i2 = 0; i2 < log.length; i2++) {
            var e2 = log[i2];
            if (e2 && e2.type !== 'attack-group' && (e2.text || '').indexOf('破防：') !== -1 && (e2.text || '').indexOf('🗡️') !== -1) misplace++;
        }
        if (total === 0 && misplace === 0 && badReduce === 0) return 'skip';
        var msgs = [];
        if (latePos > 0) msgs.push(latePos + '/' + total + '处破防显示位置靠后（应在攻击组最前面、波动行之前）');
        if (misplace > 0) msgs.push(misplace + '处破防行与所在攻击组攻击者/目标不一致或游离在攻击组外');
        if (badReduce > 0) msgs.push(badReduce + '处破防量超过当时合法上限（按 core/201 破防分档表 + core/203 夹取；空闻≤30；归零或越界）：' + badSamples.slice(0, 3).join('；'));
        if (msgs.length > 0) return { fail: true, msg: '复发：破防显示位置/破防量：' + msgs.join(' | ') };
        return { fail: false };
    }
};
