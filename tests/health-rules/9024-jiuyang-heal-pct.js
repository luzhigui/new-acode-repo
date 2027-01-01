export const VER = 'tests/health-rules/9024-jiuyang-heal-pct.js V6.3.8';
import { entryTextsDeep } from '../9003health-utils.js';
import { getGameData } from '../../core/201-config-5v5.js';
/** 九阳回血比例唯一真源：content 张无忌 mechanics 里的 healMaxHpPct.pct（2026-12-25 起 16%，不再写死 12%） */
function readNineYangPct() {
    try {
        var gd = getGameData();
        var chr = gd && gd.characters && gd.characters['张无忌'];
        var mechs = chr && chr.mechanics;
        if (Array.isArray(mechs)) {
            for (var i = 0; i < mechs.length; i++) {
                var blocks = mechs[i] && mechs[i].blocks;
                if (!Array.isArray(blocks)) continue;
                for (var k = 0; k < blocks.length; k++) {
                    var p = blocks[k] && blocks[k].params;
                    if (p && p.kind === 'healMaxHpPct' && typeof p.pct === 'number' && p.pct > 0) return p.pct;
                }
            }
        }
    } catch (e) { /* 取不到内容表走兜底 */ }
    return 0.16; // 兜底与 content/001-game-data.json 当前值一致
}
export function overflowShieldFacts(facts) {
    var out = [];
    if (!Array.isArray(facts)) return out;
    for (var i = 0; i < facts.length; i++) {
        var f = facts[i], d = f && f.data;
        if (!d) continue;
        var txt = String(d.note || '') + ' ' + String(d.skillName || '') + ' ' + String(d.text || '');
        if (txt.indexOf('九阳') === -1) continue;
        var m = txt.match(/溢出转盾\s*\+(\d+(?:\.\d+)?)/);
        if (!m) continue;
        var amt = parseFloat(m[1]);
        if (!(amt > 0)) continue;
        out.push({ fidx: i, uid: d.unitUid || null, amount: amt });
    }
    return out;
}
function fullHpOverflowShielded(pin, h, factHeals, shields, maxHp, startMaxHp) {
    if (h.heal !== 0) return false;
    if (h.hpBefore !== h.hpAfter) return false;   // 血线动了却报 0 = 真矛盾，不许放
    var atFull = (maxHp > 0 && h.hpAfter >= maxHp - 2) || (startMaxHp > 0 && h.hpAfter >= startMaxHp - 2);
    var hf = factHeals[pin];
    if (hf && typeof hf.maxHp === 'number' && hf.maxHp > 0 && h.hpAfter >= hf.maxHp - 2) atFull = true;
    if (!atFull) return false;                    // 非满血没有"溢出"可言（防掩盖真结算 bug）
    if (!hf || typeof hf.fidx !== 'number') return false;
    for (var i = 0; i < shields.length; i++) {
        var s = shields[i];
        if (hf.uid && s.uid && hf.uid !== s.uid) continue;
        if (Math.abs(s.fidx - hf.fidx) <= 3) return true;
    }
    return false;
}
var NINE_YANG_HIST_PCT = [0.12, 0.10, 0.08];   // 历史比例（仅用于识别「被回退到旧比例」）
var POISON_HEAL_REDUCE = 0.34;
export function factHealValues(facts) {
    var out = [];
    if (!Array.isArray(facts)) return out;
    for (var i = 0; i < facts.length; i++) {
        var f = facts[i];
        var d = f && f.data;
        if (!d || typeof d.label !== 'string' || d.label.indexOf('九阳神功回复') === -1) continue;
        if (typeof d.heal !== 'number') continue;
        out.push({
            fidx: i,
            uid: d.unitUid || null,
            heal: d.heal,
            actual: (typeof d.healActual === 'number' && d.healActual > 0) ? d.healActual : d.heal,
            mods: Array.isArray(d.healMods) ? d.healMods : null,
            hpBefore: d.hpBefore,
            hpAfter: d.hpAfter,
            maxHp: (typeof d.maxHp === 'number' && d.maxHp > 0) ? d.maxHp : null
        });
    }
    return out;
}
export const rule90 = {
    group: '数值回归',
    name: '张无忌九阳神功回复量(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var n = log ? log.length : 0;
        if (n === 0) return 'skip';
        if (!Array.isArray(facts) && ctx && Array.isArray(ctx.facts)) facts = ctx.facts;
        var heals = [];
        var switchIdx = -1, switchCount = 0;
        var hasOtherMaxHpGain = false;
        var hasHealReduceSignal = false;
        for (var i = 0; i < n; i++) {
            var texts = entryTextsDeep(log[i]);
            for (var tk = 0; tk < texts.length; tk++) {
                var t = String(texts[tk]);
                if (t.indexOf('张无忌切换近战形态') !== -1) {
                    switchCount++;
                    if (switchIdx === -1) switchIdx = i;
                    continue;
                }
                if (t.indexOf('carry：张无忌') !== -1 && t.indexOf('血上限+') !== -1) hasOtherMaxHpGain = true;
                if (t.indexOf('蝶变') !== -1 && t.indexOf('附身于 张无忌') !== -1 && t.indexOf('血上限+') !== -1) hasOtherMaxHpGain = true;
                if (t.indexOf('截脉') !== -1 || t.indexOf('寒毒') !== -1 || t.indexOf('玄冥') !== -1) hasHealReduceSignal = true;
                var m = t.match(/九阳神功回复\+(\d+(?:\.\d+)?)，(\d+)→(\d+)/);
                if (!m) continue;                // V6.3.5：渲染条目只有 { type, text, fx, isHealEntry, healAmount, healUnitUid }，
                heals.push({ idx: i, heal: parseFloat(m[1]), hpBefore: parseInt(m[2], 10), hpAfter: parseInt(m[3], 10) });
            }
        }
        if (heals.length === 0) return 'skip'; // 本场没触发九阳（张无忌未上场/未造成伤害），不触发该机制
        var factHeals = factHealValues(facts);
        var shields = overflowShieldFacts(facts);
        for (var pin = 0; pin < heals.length; pin++) {
            var lf = factHeals[pin];
            var hh = heals[pin];
            var dispGain = hh.hpAfter - hh.hpBefore;
            hh.landed = (dispGain > 0) ? dispGain : ((lf && lf.actual > 0) ? lf.actual : hh.heal);
            hh.hasMods = !!(lf && lf.mods && lf.mods.length > 0);
        }
        var maxHp = 0;
        var zhangCount = 0;
        var teams = [afterA, afterE];
        for (var ti = 0; ti < teams.length; ti++) {
            var arr = teams[ti] || [];
            for (var k = 0; k < arr.length; k++) {
                var u = arr[k];
                if (u && (u.isZhang || (u.name && u.name.indexOf('张无忌') !== -1))) {
                    zhangCount++;
                    if (maxHp === 0) maxHp = u.maxHp || 0;
                }
            }
        }
        var canCheckPct = maxHp > 0 && zhangCount === 1 && !hasOtherMaxHpGain && switchCount <= 1;
        var startMaxHp = 0;
        var startZhangCount = 0;
        var teams0 = [beforeA, beforeE];
        for (var t0 = 0; t0 < teams0.length; t0++) {
            var arr0 = teams0[t0] || [];
            for (var k0 = 0; k0 < arr0.length; k0++) {
                var u0 = arr0[k0];
                if (u0 && (u0.isZhang || (u0.name && u0.name.indexOf('张无忌') !== -1))) {
                    startZhangCount++;
                    if (startMaxHp === 0) startMaxHp = u0.maxHp || 0;
                }
            }
        }
        var canUseStart = startMaxHp > 0 && startZhangCount === 1 && zhangCount === 1 && !hasOtherMaxHpGain;
        var lineGap = null;   // 第 185 轮：文案 heal 与落地 healActual 分叉的首条（收集后统一报）
        for (var j = 0; j < heals.length; j++) {
            var h = heals[j];
            var NINE_YANG_PCT = readNineYangPct();
            var pctTxtNow = Math.round(NINE_YANG_PCT * 100) + '%';
            if (!(h.heal > 0)) {
                if (!fullHpOverflowShielded(j, h, factHeals, shields, maxHp, startMaxHp)) {
                    return { fail: true, msg: '复发：九阳神功回复量为' + h.heal + '（应 >0，出现非正回复说明 healMaxHpPct 结算异常）' };
                }
            }
            var LINE_TOL = 2;
            var lf3 = factHeals[j];
            if (lf3 && typeof lf3.actual === 'number' && typeof lf3.heal === 'number'
                && Math.abs(lf3.heal - lf3.actual) > LINE_TOL) {
                if (!lineGap) lineGap = { heal: lf3.heal, actual: lf3.actual, hpB: h.hpBefore, hpA: h.hpAfter };
            }
            var beforeSwitch = (switchIdx === -1) || (h.idx < switchIdx);
            var maxHpAt = 0;
            if (beforeSwitch) maxHpAt = canUseStart ? startMaxHp : 0;
            else maxHpAt = canCheckPct ? maxHp : 0;
            if (beforeSwitch && canUseStart && maxHp > 0 && Math.abs(maxHp - startMaxHp) > 2) maxHpAt = 0;
            if (!(maxHpAt > 0)) continue; // 归因不了（多张无忌/变身多次/有额外增益/上限浮动）→ 只保留上面的算术一致性
            var landed = h.landed;
            var raw = Math.floor(maxHpAt * NINE_YANG_PCT);
            var softSlack = 2;   // 显示取整 + 单条 heal 取整的工程容差
            if (landed <= raw + softSlack) {
                var hitCeil = false;
                if (maxHp > 0 && Math.abs(h.hpAfter - maxHp) <= 2) hitCeil = true;           // 触到终局上限
                if (maxHpAt > 0 && Math.abs(h.hpAfter - maxHpAt) <= 2) hitCeil = true;       // 触到本条归因上限
                if (maxHpAt > 0 && h.hpAfter > maxHpAt + 2) hitCeil = true;
                var regressedPct = null;
                for (var hi = 0; hi < NINE_YANG_HIST_PCT.length; hi++) {
                    var histPct = NINE_YANG_HIST_PCT[hi];
                    if (Math.abs(histPct - NINE_YANG_PCT) < 1e-9) continue;
                    var histExpect = Math.floor(maxHpAt * histPct);
                    if (histExpect !== 0 && landed === histExpect && histExpect !== raw && (raw - landed) > softSlack && !h.hasMods && !hitCeil) {
                        regressedPct = histPct;
                        break;
                    }
                }
                if (regressedPct != null) {
                    return { fail: true, msg: '复发：九阳神功回复疑似被回退：' + landed + '=floor(血上限' + Math.round(maxHpAt) + '×' + Math.round(regressedPct * 100) + '%)，低于内容表当前 ' + pctTxtNow + '（落地应为 ' + raw + '）' };
                }
                continue;
            }
            var ratioUp = raw > 0 ? (landed / raw) : 0;
            var looksRaised = (Math.abs(ratioUp - 1.25) <= 0.06) || (Math.abs(ratioUp - 1.5) <= 0.08) || (Math.abs(ratioUp - 1.2) <= 0.05);
            if (looksRaised) {
                return { fail: true, msg: '复发：九阳神功回复与落地期望不符：' + landed + '≠落地期望' + raw + '（当时血上限' + Math.round(maxHpAt) + '×' + pctTxtNow + '=' + raw + '，比例疑似被调高）' };
            }
            continue;
        }
        if (lineGap) {
            return { fail: true, msg: '复发：九阳神功回复+' + Math.round(lineGap.heal * 10) / 10 + ' 与血线 ' + lineGap.hpB + '→' + lineGap.hpA + ' 不一致（文案 heal 与落地 healActual=' + Math.round(lineGap.actual * 10) / 10 + ' 分叉，回血没写进血量）' };
        }
        return { fail: false };
    }
};
