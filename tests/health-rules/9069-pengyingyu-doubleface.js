export const VER = 'tests/health-rules/9069-pengyingyu-doubleface.js V1.0.3';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { getSkillParams, getGameData } from '../../core/201-config-5v5.js';
import { entryTextsDeep, plain } from '../9003health-utils.js';
function collectTexts(log) {
    var texts = [];
    for (var i = 0; i < log.length; i++) {
        var ts = entryTextsDeep(log[i]);
        for (var t = 0; t < ts.length; t++) {
            var s = plain(ts[t]);
            if (s) texts.push(s);
        }
    }
    return texts;
}
function descMultiplier() {
    try {
        var gd = getGameData();
        var c = gd && gd.characters && gd.characters['彭莹玉'];
        var sk = c && c.skills && c.skills.doubleFace;
        var desc = sk && sk.desc;
        var m = typeof desc === 'string' ? desc.match(/×(\d+(?:\.\d+)?)/) : null;
        return m ? parseFloat(m[1]) : null;
    } catch (e) { return null; }
}
export const rule192 = {
    group: '技能效果回归',
    name: '彭莹玉双面观音女装真值(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!log || log.length === 0) return 'skip';
        var texts = collectTexts(log);
        var joined = texts.join('\n');
        var hasUnit = joined.indexOf('彭莹玉') !== -1;
        var attacks = [];
        if (facts) {
            for (var i = 0; i < facts.length; i++) {
                var f = facts[i];
                if (f && f.factType === FACT_TYPES.ATTACK && f.data && f.data.attacker && f.data.attacker.name === '彭莹玉') attacks.push(f);
            }
        }
        if (!hasUnit && attacks.length === 0) return 'skip';
        var params = getSkillParams('彭莹玉', 'doubleFace') || {};
        var duration = (params.duration != null) ? params.duration : 2;
        var openingChance = (params.openingChance != null) ? params.openingChance : 1;
        var disguiseCount = 0;
        var disguisedNames = {};
        for (var k = 0; k < texts.length; k++) {
            var dm = texts[k].match(/(\S+) 女装上阵，众人不忍下手（(\d+) 回合）/);
            if (dm && dm[1]) disguisedNames[dm[1]] = true;
            var m = texts[k].match(/彭莹玉 女装上阵，众人不忍下手（(\d+) 回合）/);
            if (!m) continue;
            disguiseCount++;
            if (parseInt(m[1], 10) !== duration) {
                return { fail: true, msg: '复发：双面观音报幕持续 ' + m[1] + ' 回合 ≠ 配置 duration=' + duration };
            }
        }
        if (openingChance >= 1 && disguiseCount === 0) {
            return { fail: true, msg: '复发：彭莹玉在场且 openingChance=1，整场却没有一次「女装上阵」（首回合必进女装失效）' };
        }
        var descMult = descMultiplier();
        for (var a = 0; a < attacks.length; a++) {
            var calc = attacks[a].data.dmgCalc;
            var entries = (calc && calc.dmgMultiplierEntries) || [];
            for (var e = 0; e < entries.length; e++) {
                var ent = entries[e];
                if (!ent || typeof ent.label !== 'string' || ent.label.indexOf('双面观音') === -1) continue;
                var lm = ent.label.match(/×(\d+(?:\.\d+)?)/);
                if (lm && Math.abs(parseFloat(lm[1]) - ent.value) > 0.005) {
                    return { fail: true, msg: '复发：双面观音 label 写 ×' + lm[1] + '，引擎实际倍率=' + ent.value + '（文案与声明脱钩）' };
                }
                if (descMult != null && Math.abs(ent.value - descMult) > 0.005) {
                    return { fail: true, msg: '复发：双面观音女装增伤=' + ent.value + ' ≠ 技能说明 ×' + descMult + '（硬编码常量和 desc 不同步）' };
                }
            }
        }
        if (facts) {
            for (var j = 0; j < facts.length; j++) {
                var pf = facts[j];
                if (!pf || pf.factType !== FACT_TYPES.PHANTOM_CONFUSE || !pf.data) continue;
                if (pf.data.sourceSkill !== '双面观音') continue;   // 只管彭莹玉这条，成昆的归 307 规则
                var dec = pf.data.deceiver;
                if (!dec) {
                    return { fail: true, msg: '复发：双面观音误攻队友事实缺少 deceiver' };
                }
                if (!disguisedNames[dec]) {
                    return { fail: true, msg: '复发：双面观音误攻队友事实的 deceiver=' + dec + '，本场无该单位「女装上阵」报幕（空智偷学也应先有本人女装报幕）' };
                }
                if (pf.data.targetName === dec || pf.data.unitName === dec) {
                    return { fail: true, msg: '复发：双面观音误攻队友却指向施术者本人「' + dec + '」（目标剔除/唯一目标逻辑反了）' };
                }
            }
        }
        return { fail: false };
    }
};
