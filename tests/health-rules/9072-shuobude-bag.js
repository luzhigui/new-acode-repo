export const VER = 'tests/health-rules/9072-shuobude-bag.js V1.2.0';
import { FACT_TYPES, CAMP_TYPES } from '../../infra/106-battle-enums.js';
import { getGameData } from '../../core/201-config-5v5.js';
import { plain } from '../9003health-utils.js';
import { namesOf } from '../_lib/health-rule-helpers.mjs';
function bagConfig() {
    try {
        var gd = getGameData();
        var c = gd && gd.characters && gd.characters['说不得'];
        var sk = (c && c.skills && c.skills.bagTrap) || {};
        var p = sk.params || {};
        var healPct = Number(p.protectMaxHpPct);
        var capturePct = Number(p.captureMaxHpPct);
        if (!isFinite(healPct) || !isFinite(capturePct)) {
            var desc = String(sk.desc || '');
            for (var k in p) desc = desc.split('{' + k + '}').join(String(p[k]));
            if (!isFinite(healPct)) {
                var mHeal = desc.match(/回\s*(\d+(?:\.\d+)?)\s*%\s*最大生命/);
                if (mHeal) healPct = parseFloat(mHeal[1]) / 100;
            }
            if (!isFinite(capturePct)) {
                var mCap = desc.match(/扣\s*(\d+(?:\.\d+)?)\s*%\s*最大生命/);
                if (mCap) capturePct = parseFloat(mCap[1]) / 100;
            }
            if (!isFinite(healPct) || !isFinite(capturePct)) return null;
        }
        var chance = Number(p.triggerChance);
        if (!isFinite(chance)) {
            var mChance = String(sk.desc || '').match(/命中后\s*(\d+(?:\.\d+)?)\s*%/);
            chance = mChance ? parseFloat(mChance[1]) / 100 : 0.5;
        }
        return { chance: chance, healPct: healPct, capturePct: capturePct };
    } catch (e) { return null; }
}
function bagTargetOf(note, prefix) {
    if (typeof note !== 'string' || note.indexOf(prefix) === -1) return null;
    var m = note.match(/把\s*(\S+?)\s*装进布袋/);
    return m ? m[1] : null;
}
function numAfter(note, re) {
    if (typeof note !== 'string') return null;
    var m = note.match(re);
    return m ? parseInt(m[1], 10) : null;
}
export const rule195 = {
    group: '技能效果回归',
    name: '说不得布袋阵营与放出数值(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!facts || facts.length === 0) return 'skip';
        var cfg = bagConfig();
        if (!cfg) return 'skip';
        var snap = (ctx && ctx.snapshot) || {};
        var allyNames = namesOf(snap.ally);
        var enemyNames = namesOf(snap.enemy);
        var samples = 0;
        for (var i = 0; i < facts.length; i++) {
            var f = facts[i];
            if (!f || f.factType !== FACT_TYPES.SKILL_ANNOUNCE || !f.data) continue;
            if (f.data.skillName !== '布袋') continue;
            var note = plain(f.data.note || '');
            if (!note) continue;
            var casterCamp = f.data.camp;
            var sameSet = (casterCamp === CAMP_TYPES.ALLY) ? allyNames : enemyNames;
            var foeSet = (casterCamp === CAMP_TYPES.ALLY) ? enemyNames : allyNames;
            function sideOf(name) {
                var s = !!sameSet[name], e = !!foeSet[name];
                if (s && e) return 'both';
                if (s) return 'same';
                if (e) return 'foe';
                return 'unknown';
            }
            var protectTarget = bagTargetOf(note, '🛍️ 保护：');
            var captureTarget = bagTargetOf(note, '🛍️ 装袋：');
            if (protectTarget) {
                if (protectTarget === (f.data.unitName || '说不得')) {
                    samples++;
                    return { fail: true, msg: '复发：说不得布袋「保护」把自己装进袋（' + protectTarget + '），应装己方最残队友' };
                }
                var pSide = sideOf(protectTarget);
                if (pSide === 'foe') {
                    samples++;
                    return { fail: true, msg: '复发：说不得布袋「保护」装进了敌方 ' + protectTarget + '（阵营判定写反）' };
                }
                if (pSide === 'same' || pSide === 'both') samples++;
            }
            if (captureTarget) {
                var cSide = sideOf(captureTarget);
                if (cSide === 'same') {
                    samples++;
                    return { fail: true, msg: '复发：说不得布袋「抓敌」装进了己方 ' + captureTarget + '（阵营判定写反）' };
                }
                if (cSide === 'foe' || cSide === 'both') samples++;
            }
            if (note.indexOf('布袋放生') !== -1) {
                var hpct = numAfter(note, /回复\s*(\d+)\s*%\s*最大生命/);
                if (hpct != null) {
                    samples++;
                    var wantHealPct = Math.round(cfg.healPct * 100);
                    if (hpct !== wantHealPct) {
                        return { fail: true, msg: '复发：布袋放生回血 ' + hpct + '% ≠ content 文案 ' + wantHealPct + '%（引擎写死旧值 / 文案改了没跟）' };
                    }
                }
            }
            if (note.indexOf('布袋憋死') !== -1) {
                var pct = numAfter(note, /扣\s*(\d+)\s*%\s*最大生命/);
                if (pct != null) {
                    samples++;
                    var wantPct = Math.round(cfg.capturePct * 100);
                    if (pct !== wantPct) {
                        return { fail: true, msg: '复发：布袋憋死扣血 ' + pct + '% ≠ content 文案 ' + wantPct + '%（引擎写死旧值 / 文案改了没跟）' };
                    }
                }
            }
        }
        if (samples === 0) return 'skip';
        return { fail: false };
    }
};
