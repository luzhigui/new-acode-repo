export const VER = 'tests/health-rules/9032-bloodthirst-leech.js V6.1.25';
import { collectNodes, plain } from '../9003health-utils.js';
import { FACT_TYPES, BUFF_TYPES } from '../../infra/106-battle-enums.js';
import { CONFIG, getSisterHexEnhance } from '../../core/201-config-5v5.js';
function bloodthirstCfg() {
    var c = null;
    try {
        c = (CONFIG.BUFFS && CONFIG.BUFFS.bloodthirst) || null;
    } catch (e) { c = null; }
    var s = null;
    try { s = getSisterHexEnhance('bloodthirst') || null; } catch (e) { s = null; }
    return {
        pct: (c && typeof c.leechRatio === 'number') ? Math.round(c.leechRatio * 100) : null,
        ratio: (c && typeof c.leechRatio === 'number') ? c.leechRatio : null,
        sisterPct: (s && typeof s.leechRatio === 'number') ? Math.round(s.leechRatio * 100) : null,
        sisterRatio: (s && typeof s.leechRatio === 'number') ? s.leechRatio : null
    };
}
function sisterUidSet(beforeA, beforeE, afterA, afterE) {
    var set = [];
    var rosters = [beforeA, beforeE, afterA, afterE];
    for (var r = 0; r < rosters.length; r++) {
        var arr = rosters[r];
        if (!arr || !arr.length) continue;
        for (var i = 0; i < arr.length; i++) {
            var u = arr[i];
            if (u && u.isXiaoZhaoSister && u.uid != null && set.indexOf(u.uid) === -1) set.push(u.uid);
        }
    }
    return set;
}
function parentGroupOf(node, log) {
    if (!node) return null;
    if (typeof node._dmg === 'number') return node;
    for (var i = 0; i < log.length; i++) {
        var g = log[i];
        if (!g || !Array.isArray(g.entries)) continue;
        if (g.entries.indexOf(node) !== -1) return g;
    }
    return null;
}
function fullDmgOf(group, factsArr) {
    if (!group || typeof group._dmg !== 'number') return null;
    var net = group._dmg;
    var aName = group.attackerName || null;
    var tName = group.targetName || null;
    var uidA = group.uidA != null ? group.uidA : null;
    var uidD = group.uidD != null ? group.uidD : null;
    var candidates = [];
    for (var i = 0; i < factsArr.length; i++) {
        var f = factsArr[i];
        if (!f || f.factType !== FACT_TYPES.ATTACK) continue;
        var d = f.data || {};
        var dc = d.dmgCalc || null;
        if (!dc || typeof dc.dmg !== 'number') continue;
        var atk = d.attacker || {};
        var tgt = d.target || {};
        if (uidA != null && atk.uid != null && atk.uid !== uidA) continue;
        if (uidD != null && tgt.uid != null && tgt.uid !== uidD) continue;
        if (aName != null && atk.name !== aName) continue;
        if (tName != null && tgt.name !== tName) continue;
        var dr = d.dmgResult || {};
        var shown = typeof dr.displayDamage === 'number'
            ? dr.displayDamage
            : Math.max(0, dc.dmg - (typeof dc.hpBonus === 'number' ? dc.hpBonus : 0));
        if (Math.abs(shown - net) > 0.051) continue;
        candidates.push(dc.dmg);
    }
    if (!candidates.length) return null; // 配不上：交给调用方跳过判据，宁漏勿误
    // 同名同目标多次攻击且展示伤害相同（常见于 hpBonus 抵扣到 0）时，取候选最大伤害作为合法上限，
    // 避免错配到更早的弱击制造假红；真实比例超限仍会超过最大候选上限而判红。
    var maxDmg = candidates[0];
    for (var k = 1; k < candidates.length; k++) if (candidates[k] > maxDmg) maxDmg = candidates[k];
    return maxDmg;
}
export const rule98 = {
    group: '数值回归',
    name: '嗜血狂刀吸血(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var n = log ? log.length : 0;
        if (n === 0) return 'skip';
        var cfg = bloodthirstCfg();
        var nodes = collectNodes(log);
        var checked = 0;
        var factsArr = (facts && facts.length) ? facts : ((ctx && ctx.facts) || []);
        var sisterUids = sisterUidSet(beforeA, beforeE, afterA, afterE);
        var btSisterRound = {}; // round -> bool
        var fRound = 0;
        for (var fq = 0; fq < factsArr.length; fq++) {
            var ff = factsArr[fq];
            if (!ff || typeof ff !== 'object') continue;
            if (ff.factType === FACT_TYPES.ROUND_START) {
                fRound = (ff.data && typeof ff.data.round === 'number') ? ff.data.round : fRound + 1;
                continue;
            }
            if (ff.factType !== FACT_TYPES.BUFF_SUMMARY || !ff.data || !ff.data.buff) continue;
            if (ff.data.buff.key !== BUFF_TYPES.BLOODTHIRST) continue;
            var uids = ff.data.allyTeamUids || [];
            var hasSis = false;
            for (var su = 0; su < sisterUids.length; su++) {
                if (uids.indexOf(sisterUids[su]) !== -1) { hasSis = true; break; }
            }
            if (hasSis) btSisterRound[fRound] = true;
            else if (!(fRound in btSisterRound)) btSisterRound[fRound] = false;
        }
        var roundOf = new Map(); // 节点 -> 回合
        var curRound = 0;
        for (var ri = 0; ri < n; ri++) {
            var re = log[ri];
            if (!re) continue;
            var rlist = Array.isArray(re) ? re : [re];
            for (var rk = 0; rk < rlist.length; rk++) {
                var rit = rlist[rk];
                if (!rit) continue;
                if (typeof rit.text === 'string') {
                    var rtm = plain(rit.text).match(/第(\d+)回合开始/);
                    if (rtm) curRound = parseInt(rtm[1], 10);
                }
                roundOf.set(rit, curRound);
                if (Array.isArray(rit.entries)) {
                    for (var rj = 0; rj < rit.entries.length; rj++) {
                        if (rit.entries[rj]) roundOf.set(rit.entries[rj], curRound);
                    }
                }
            }
        }
        var snapshotSister = false;
        var sides0 = (afterA || []).concat(afterE || []);
        for (var ss0 = 0; ss0 < sides0.length; ss0++) {
            var su0 = sides0[ss0];
            if (!su0) continue;
            if (su0.isXiaoZhaoSister || (typeof su0.name === 'string' && su0.name.indexOf('小昭') !== -1 && su0.name.indexOf('姊') !== -1)) { snapshotSister = true; break; }
        }
        for (var i = 0; i < nodes.length; i++) {
            var e = nodes[i];
            if (!e || typeof e.text !== 'string') continue;
            var t = plain(e.text);
            var sm = t.match(/嗜血狂刀：([^ ]+)\s*攻击吸血(\d+)%/);
            if (sm) {
                var rNow = roundOf.get(e);
                var sisRound = (rNow != null && Object.prototype.hasOwnProperty.call(btSisterRound, rNow))
                    ? btSisterRound[rNow] : snapshotSister;
                var gotPct = parseInt(sm[2], 10);
                if (sisRound && cfg.sisterPct == null) continue;
                var allowedPct = [];
                if (cfg.pct != null) allowedPct.push(cfg.pct);
                if (sisRound && cfg.sisterPct != null) allowedPct.push(cfg.sisterPct);
                if (allowedPct.length > 0 && allowedPct.indexOf(gotPct) === -1) {
                    var wantLabel = sisRound
                        ? 'CONFIG.BUFFS.bloodthirst.leechRatio（' + cfg.pct + '%）/ 002 sister.bloodthirst（' + cfg.sisterPct + '%）'
                        : 'CONFIG.BUFFS.bloodthirst.leechRatio（' + cfg.pct + '%）';
                    return { fail: true, msg: '复发：嗜血狂刀摘要文案「攻击吸血' + sm[2] + '%」与配置 '
                        + wantLabel + '不符（渲染被写死或配置未收口）' };
                }
                continue;
            }
            var lm = t.match(/([^\s：:]+)\s*的?嗜血狂刀吸血\+(-?\d+(?:\.\d+)?)/);
            if (!lm) continue;
            checked++;
            var unitName = lm[1];
            var raw = lm[2];
            var leech = parseFloat(raw);
            var decOk2 = isFinite(leech) && Math.abs(leech * 10 - Math.round(leech * 10)) <= 1e-6;
            if (!(leech >= 0) || !decOk2) {
                return { fail: true, msg: '复发：嗜血狂刀吸血量为「+' + raw + '」（引擎实落值是 0 或正数、0.1 精度，'
                    + '负数/超过一位小数说明夹取被改或结算改道）' };
            }
            if (!(leech > 0)) {
                var _pd = fullDmgOf(parentGroupOf(e, log), factsArr);
                var blockedByNoHeal = false;
                for (var bf = 0; bf < factsArr.length; bf++) {
                    var bfc = factsArr[bf];
                    if (!bfc || bfc.factType !== FACT_TYPES.BLOOD_THIRST_LEECH || !bfc.data) continue;
                    var bfd = bfc.data;
                    if (bfd.unitName !== unitName) continue;
                    if (bfd.healActual === 0 && typeof bfd.healNominal === 'number' && bfd.healNominal > 0
                        && typeof bfd.hpBefore === 'number' && typeof bfd.hpAfter === 'number'
                        && Math.abs(bfd.hpBefore - bfd.hpAfter) <= 1e-6) {
                        blockedByNoHeal = true;
                        break;
                    }
                }
                if (!(leech === 0 && (_pd === 1 || blockedByNoHeal))) {
                    return { fail: true, msg: '复发：嗜血狂刀吸血量非法归零：为「+' + raw + '」（唯一合法 +0 是本次伤害恰好 1、'
                        + 'floor(1×0.8)=0；或本次伤害>0、原值>0 但被禁疗（断锤三式 _dmgCap）实落 0；其余 0 说明 dmg=0 仍登记）' };
                }
            }
            var dmg = fullDmgOf(parentGroupOf(e, log), factsArr);
            if (dmg != null && dmg > 0) {
                var sisterPresent = false;
                var sides = (afterA || []).concat(afterE || []);
                for (var ss = 0; ss < sides.length; ss++) {
                    var su = sides[ss];
                    if (!su) continue;
                    if (su.isXiaoZhaoSister || (typeof su.name === 'string' && su.name.indexOf('小昭') !== -1 && su.name.indexOf('姊') !== -1)) { sisterPresent = true; break; }
                }
                var baseRatio = (cfg.ratio != null ? cfg.ratio : 0.8);
                var maxRatio = sisterPresent ? baseRatio * 2 : baseRatio; // 姊强化：core/04 翻倍
                var cap = maxRatio + 0.05;
                if (leech > dmg * cap) {
                    return { fail: true, msg: '复发：嗜血狂刀吸血 +N 超过本次伤害的合法上限（上限 = 配置比例×100%（含小昭·姊强化翻倍时再乘 2）＋0.05 容差，说明比例被写大或翻倍被重复叠加）' };
                }
            }
        }
        for (var g = 0; g < n; g++) {
            var ag = log[g];
            if (!ag || ag.type !== 'attack-group' || !Array.isArray(ag.entries)) continue;
            var cnt = 0;
            for (var p = 0; p < ag.entries.length; p++) {
                var en = ag.entries[p];
                if (!en || typeof en.text !== 'string') continue;
                var em = plain(en.text).match(/嗜血狂刀吸血\+(-?\d+(?:\.\d+)?)/);
                if (!em) continue;
                cnt++;
                if (cnt >= 2) {
                    return { fail: true, msg: '复发：同一次攻击里登记了 ' + cnt + ' 次嗜血狂刀吸血（'
                        + '一次攻击只应结算一次 → 吸血翻倍膨胀）' };
                }
            }
        }
        if (checked === 0) return 'skip'; // 本场没选到嗜血狂刀 / 没有战士出手
        return { fail: false };
    }
};
