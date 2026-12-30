export const VER = 'tests/health-rules/9071-chengkun-phantom.js V1.1.1';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { getGameData } from '../../core/201-config-5v5.js';
function chengkunConfig() {
    try {
        var gd = getGameData();
        var c = gd && gd.characters && gd.characters['成昆'];
        var ms = (c && c.mechanics) || [];
        var thunderRatio = 0.2, healRatio = 0.06;
        for (var i = 0; i < ms.length; i++) {
            var eff = (ms[i] && ms[i].beforeDamageEffects) || [];
            for (var j = 0; j < eff.length; j++) {
                if (eff[j].type === 'bonusLostHp' && eff[j].ratio != null) thunderRatio = eff[j].ratio;
            }
            if (ms[i] && ms[i].type === 'phantomDisguise' && ms[i].healRatio != null) healRatio = ms[i].healRatio;
        }
        return { thunderRatio: thunderRatio, healRatio: healRatio };
    } catch (e) { return { thunderRatio: 0.2, healRatio: 0.06 }; }
}
function calcLostHpOf(f, atk, snapLost) {
    var back = 0;
    var ents = (f && f.data && f.data.entries) || [];
    for (var i = 0; i < ents.length; i++) {
        var d = ents[i] && ents[i].data;
        if (!d || d.attackerUid == null || atk.uid == null || d.attackerUid !== atk.uid) continue;
        if (typeof d.rebound === 'number' && isFinite(d.rebound)) back += d.rebound;
        else if (typeof d.reboundDmg === 'number' && isFinite(d.reboundDmg)) back += d.reboundDmg;
    }
    return Math.max(0, snapLost - back);
}
export const rule194 = {
    group: '技能效果回归',
    name: '成昆混元霹雳劲与幻影治疗(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!facts || facts.length === 0) return 'skip';
        var cfg = chengkunConfig();
        var lastAttack = null;
        var attacksByUid = {};
        var healSamples = 0;
        var samples = 0;
        for (var i = 0; i < facts.length; i++) {
            var f = facts[i];
            if (!f || !f.data) continue;
            if (f.factType === FACT_TYPES.ATTACK) {
                var atk = f.data.attacker;
                if (atk && atk.uid != null) attacksByUid[String(atk.uid)] = f;
                if (atk && atk.name === '成昆') {
                    lastAttack = f;
                    samples++;
                    var calc = f.data.dmgCalc || {};
                    if (atk.maxHp == null || atk.hp == null) continue;
                    var lostHp = calcLostHpOf(f, atk, Math.max(0, atk.maxHp - atk.hp));
                    var expect = Math.floor(lostHp * cfg.thunderRatio);
                    var bonus = null;
                    var be = calc.bonusDmgEntries || [];
                    for (var b = 0; b < be.length; b++) {
                        if (!be[b]) continue;
                        if (be[b].label && /混元|霹雳/.test(be[b].label)) { bonus = be[b]; break; }
                        if (expect > 0 && Math.abs(be[b].value - expect) <= 1) bonus = be[b];
                    }
                    if (expect > 1) {
                        if (!bonus) {
                            return { fail: true, msg: '复发：混元霹雳劲漏发 — 成昆已损失 ' + lostHp + ' 点生命，但本击没有「混元霹雳劲」加伤声明（应 floor(' + lostHp + '×' + cfg.thunderRatio + ')=' + expect + '）' };
                        }
                        if (Math.abs(bonus.value - expect) > 1) {
                            return { fail: true, msg: '复发：混元霹雳劲=' + bonus.value + ' ≠ floor(已损失 ' + lostHp + '×' + cfg.thunderRatio + ')=' + expect };
                        }
                    } else if (bonus && bonus.value > expect + 1) {
                        return { fail: true, msg: '复发：混元霹雳劲不该出现 — 成昆已损失 ' + lostHp + ' 点却出现混元霹雳劲 ' + bonus.value + '（比例口径不符）' };
                    }
                }
                continue;
            }
            if (f.factType !== FACT_TYPES.PHANTOM_DISGUISE_HEAL) continue;
            var d = f.data;
            healSamples++;
            // 伪装治疗由该单位最近一次攻击触发（空智偷学同技能卡后也走本事实，不再硬绑名字=成昆）
            var recentAttack = d.unitUid != null ? attacksByUid[String(d.unitUid)] : null;
            if (!recentAttack) {
                return { fail: true, msg: '复发：幻影伪装治疗无对应单位攻击记录（unitName=' + d.unitName + ' unitUid=' + String(d.unitUid) + '）' };
            }
            var healVal = (typeof d.healNominal === 'number' && isFinite(d.healNominal)) ? d.healNominal : d.heal;
            var snap = recentAttack.data && recentAttack.data.attacker;
            if (!snap) continue;
            var lost = Math.max(0, snap.maxHp - snap.hp);
            var per = lost * cfg.healRatio;
            if (per <= 0) {
                return { fail: true, msg: '复发：成昆满血却出现幻影伪装治疗 ' + healVal + '（治疗不该触发）' };
            }
            var ok = false;
            var missing = Math.max(0, snap.maxHp - snap.hp);
            if (Math.abs(healVal - missing) <= 1) ok = true;
            for (var k = 1; k <= 12 && !ok; k++) {
                if (Math.floor(per * k) === healVal || Math.abs(Math.floor(per * k) - healVal) <= 1) ok = true;
            }
            if (!ok) {
                return { fail: true, msg: '复发：幻影治疗量不符公式 — ' + healVal + ' 无法用 floor(已损失 ' + lost + '×' + cfg.healRatio + '×k)（k=1..12，或缺口 ' + missing + ' 截断）解释（比例/人数口径写死）' };
            }
        }
        if (samples === 0 && healSamples === 0) return 'skip';
        return { fail: false };
    }
};
