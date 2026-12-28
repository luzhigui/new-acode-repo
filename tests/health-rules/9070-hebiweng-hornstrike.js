export const VER = 'tests/health-rules/9070-hebiweng-hornstrike.js V1.0.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { getGameData } from '../../core/201-config-5v5.js';
import { entryTextsDeep, plain } from '../9003health-utils.js';
function hornConfig() {
    try {
        var gd = getGameData();
        var c = gd && gd.characters && gd.characters['鹤笔翁'];
        var ms = (c && c.mechanics) || [];
        var defRatio = null, bonus = null;
        for (var i = 0; i < ms.length; i++) {
            var eff = (ms[i] && ms[i].beforeDamageEffects) || [];
            for (var j = 0; j < eff.length; j++) {
                if (eff[j].type === 'ignoreDef' && eff[j].ratio != null) defRatio = eff[j].ratio;
                if (eff[j].type === 'damageMultiplierIfPoisoned' && eff[j].bonus != null) bonus = eff[j].bonus;
            }
        }
        return { defRatio: (defRatio == null ? 0.3 : defRatio), bonus: (bonus == null ? 0.3 : bonus) };
    } catch (e) { return { defRatio: 0.3, bonus: 0.3 }; }
}
export const rule193 = {
    group: '技能效果回归',
    name: '鹤笔翁鹿角杖法中毒增伤(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!facts || facts.length === 0) return 'skip';
        var cfg = hornConfig();
        var expectMult = 1 + cfg.bonus;
        var samples = 0;
        for (var i = 0; i < facts.length; i++) {
            var f = facts[i];
            if (!f || f.factType !== FACT_TYPES.ATTACK || !f.data || !f.data.attacker) continue;
            if (f.data.attacker.name !== '鹤笔翁') continue;
            var calc = f.data.dmgCalc || {};
            var entries = calc.dmgMultiplierEntries || [];
            var horn = null;
            for (var e = 0; e < entries.length; e++) {
                if (entries[e] && typeof entries[e].label === 'string' && entries[e].label.indexOf('鹿角杖法') !== -1) horn = entries[e];
            }
            if (!horn) continue;   // 目标没中毒：不走增伤分支
            samples++;
            if (Math.abs(horn.value - expectMult) > 0.005) {
                return { fail: true, msg: '复发：鹿角杖法中毒增伤倍率=' + horn.value + ' ≠ 1+配置 ' + cfg.bonus + '=' + expectMult };
            }
        }
        if (samples === 0) return 'skip';
        if (log && log.length) {
            for (var k = 0; k < log.length; k++) {
                var ts = entryTextsDeep(log[k]);
                for (var t = 0; t < ts.length; t++) {
                    var s = plain(ts[t]);
                    var m = s && s.match(/鹿角杖法伤害\+(\d+)%/);
                    if (!m) continue;
                    var pct = Math.round(cfg.bonus * 100);
                    if (parseInt(m[1], 10) !== pct) {
                        return { fail: true, msg: '复发：鹿角杖法金句写 +' + m[1] + '%，配置中毒增伤=+' + pct + '%（render 写死旧值）' };
                    }
                }
            }
        }
        return { fail: false };
    }
};
