export const VER = 'tests/health-rules/9077-group-entry-order.js V1.0.0';
import { plain } from '../9003health-utils.js';
export const rule200 = {
    group: '战报与渲染一致性',
    name: '组内条目顺序(时序改写不错位)',
    test: function(ctx, log) {
        var flat = [];
        for (var i = 0; i < (log || []).length; i++) {
            var e0 = log[i];
            if (Array.isArray(e0)) { for (var j = 0; j < e0.length; j++) if (e0[j]) flat.push(e0[j]); }
            else if (e0) flat.push(e0);
        }
        var sawGroup = false;
        for (var g = 0; g < flat.length; g++) {
            var e = flat[g];
            if (!e || e.type !== 'attack-group') continue;
            sawGroup = true;
            var entries = e.entries || [];
            var combatIdx = -1, combatCount = 0;
            var dmgFirst = -1, dmgCount = 0;
            var waveIdx = -1, calcIdx = -1;
            for (var k = 0; k < entries.length; k++) {
                var s = entries[k];
                if (!s) continue;
                if (s.type === 'combat-text') {
                    combatCount++;
                    if (combatIdx < 0) combatIdx = k;
                } else if (s.type === 'damage-text') {
                    dmgCount++;
                    if (dmgFirst < 0) dmgFirst = k;
                } else if (s.type === 'detail') {
                    var txt = plain(s.text);
                    if (s.isDamageCalc) { if (calcIdx < 0) calcIdx = k; }
                    else if (/波动/.test(txt)) { if (waveIdx < 0) waveIdx = k; }
                }
            }
            if (combatCount > 1) {
                return { fail: true, msg: '报幕行重复：组内出现 ' + combatCount + ' 条 combat-text（时序改写把条目插错位，' + (e.attackerName || e.uidA) + '）' };
            }
            if (dmgCount > 1) {
                return { fail: true, msg: '结算行重复：组内出现 ' + dmgCount + ' 条 damage-text（同一次攻击的结果被写两遍，' + (e.attackerName || e.uidA) + '）' };
            }
            if (combatIdx > 0) {
                for (var b = 0; b < combatIdx; b++) {
                    var lead = entries[b];
                    if (!lead) continue;
                    var leadIsAnnounce = lead.type === 'info' && String(lead.text || '').indexOf('class="gold"') !== -1;
                    var leadIsBreakDef = lead.type === 'detail' && /破防/.test(plain(lead.text));
                    if (!leadIsAnnounce && !leadIsBreakDef) {
                        return { fail: true, msg: '组首越位：报幕行之前出现 ' + (lead.type || '?') + ' 条目「' + plain(lead.text).slice(0, 40) + '」（只允许金色报幕/破防前置，' + (e.attackerName || e.uidA) + '）' };
                    }
                }
            }
            if (dmgFirst >= 0) {
                if (combatIdx < 0) {
                    return { fail: true, msg: '结算行没有对应报幕：组内有 damage-text 却无 combat-text（' + (e.attackerName || e.uidA) + '）' };
                }
                if (dmgFirst <= combatIdx) {
                    return { fail: true, msg: '结算行抢在报幕之前：damage-text 位于 combat-text 前（' + (e.attackerName || e.uidA) + '）' };
                }
            }
            if (waveIdx >= 0 && combatIdx >= 0 && waveIdx < combatIdx) {
                return { fail: true, msg: '波动行抢在报幕之前：波动 detail 位于 combat-text 前（' + (e.attackerName || e.uidA) + '）' };
            }
            if (calcIdx >= 0) {
                if (combatIdx >= 0 && calcIdx < combatIdx) {
                    return { fail: true, msg: '计算行抢在报幕之前：isDamageCalc detail 位于 combat-text 前（' + (e.attackerName || e.uidA) + '）' };
                }
                if (waveIdx >= 0 && calcIdx < waveIdx) {
                    return { fail: true, msg: '计算行抢在波动行之前：isDamageCalc detail 位于波动 detail 前（' + (e.attackerName || e.uidA) + '）' };
                }
                if (dmgFirst >= 0 && calcIdx > dmgFirst) {
                    return { fail: true, msg: '计算行落到伤害行之后：isDamageCalc detail 位于 damage-text 后（' + (e.attackerName || e.uidA) + '）' };
                }
            }
        }
        if (!sawGroup) return 'skip'; // 本场没有任何攻击组
        return { fail: false };
    }
};
