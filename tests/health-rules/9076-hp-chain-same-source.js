export const VER = 'tests/health-rules/9076-hp-chain-same-source.js V1.0.0';
import { fmtNum, fmtHpText } from '../../infra/102-core-utils.js';
import { plain } from '../9003health-utils.js';
function sameDisplay(shown, raw, tol) {
    return Math.abs(shown - fmtHpText(raw)) <= tol || Math.abs(shown - fmtNum(raw)) <= tol;
}
export const rule199 = {
    group: '战报与渲染一致性',
    name: '血量链四处同源(正文/伤害行/格子/组)',
    test: function(ctx, log) {
        var tol = 1e-6;
        var flat = [];
        for (var i = 0; i < (log || []).length; i++) {
            var e0 = log[i];
            if (Array.isArray(e0)) { for (var j = 0; j < e0.length; j++) if (e0[j]) flat.push(e0[j]); }
            else if (e0) flat.push(e0);
        }
        var saw = false;
        for (var g = 0; g < flat.length; g++) {
            var e = flat[g];
            if (!e || e.type !== 'attack-group') continue;
            var entries = e.entries || [];
            var combat = null;
            var dmgRows = [];
            for (var k = 0; k < entries.length; k++) {
                var s = entries[k];
                if (!s) continue;
                if (combat === null && s.type === 'combat-text') combat = plain(s.text);
                if (s.type === 'damage-text') dmgRows.push(s);
            }
            if (combat === null || !dmgRows.length) continue; // 空组/未命中组没有血量链
            var mc = combat.match(/血([\d.]+)[\s\S]*?血([\d.]+)/);
            if (!mc) continue;                                // 「无法选择目标」类报幕没有血量
            var hpA = parseFloat(mc[1]), hpD = parseFloat(mc[2]);
            if (!isFinite(hpA) || !isFinite(hpD)) continue;
            saw = true;
            var affectedBefore = e.isDodge ? hpA : hpD;
            var judgeGroup = !!e.isDodge || (typeof e._dmg === 'number' && !e.isImmune && !e.isBlock && !e.isRest);
            for (var m = 0; m < dmgRows.length; m++) {
                var row = dmgRows[m];
                var t = plain(row.text);
                var chain = t.match(/([\d.]+)\s*→\s*([\d.]+)/);
                if (!chain) continue;
                var cb = parseFloat(chain[1]), ca = parseFloat(chain[2]);
                if (!isFinite(cb) || !isFinite(ca)) continue;
                if (Math.abs(cb - affectedBefore) > tol) {
                    return { fail: true, msg: '演出层反推历史值：正文血=' + affectedBefore + ' 与伤害行链前值=' + cb + ' 不同源（' + (e.isDodge ? '闪避反击攻方' : '受击目标') + ' ' + (e.isDodge ? e.attackerName : e.targetName || '?') + '）' };
                }
                if (typeof e.hpAfter === 'number' && !sameDisplay(ca, e.hpAfter, tol)) {
                    return { fail: true, msg: '结算值不同源：链后显示=' + ca + '，组 hpAfter=' + e.hpAfter + '（显示应为 ' + fmtHpText(e.hpAfter) + '）' };
                }
                if (typeof row.hpAfter === 'number') {
                    if (!sameDisplay(ca, row.hpAfter, tol)) {
                        return { fail: true, msg: '格子血条与正文不同源：链后显示=' + ca + '，伤害行 hpAfter=' + row.hpAfter + '（显示应为 ' + fmtHpText(row.hpAfter) + '）' };
                    }
                    if (judgeGroup && typeof e.hpAfter !== 'number') {
                        return { fail: true, msg: '组结算字段缺失：伤害行带 hpAfter=' + row.hpAfter + '，attack-group 却没有 hpAfter' };
                    }
                }
            }
        }
        if (!saw) return 'skip'; // 本场没有「报幕+结算」完整攻击组
        return { fail: false };
    }
};
