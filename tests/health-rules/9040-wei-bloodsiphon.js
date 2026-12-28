export const VER = 'tests/health-rules/9040-wei-bloodsiphon.js V1.2.5';
import { collectNodes, plain } from '../9003health-utils.js';
import { getMechanicField } from '../../core/201-config-5v5.js';
import { MECHANIC_EFFECT_TYPES, FACT_TYPES } from '../../infra/106-battle-enums.js';
function weiLeechField(field) {
    try {
        var v = getMechanicField('韦一笑', MECHANIC_EFFECT_TYPES.ON_HIT.LEECH, field);
        return typeof v === 'number' ? v : null;
    } catch (e) { return null; }
}
function parentDmgOf(node, log) {
    if (!node) return null;
    if (typeof node._dmg === 'number') return node._dmg;
    for (var i = 0; i < log.length; i++) {
        var g = log[i];
        if (!g || !Array.isArray(g.entries)) continue;
        if (g.entries.indexOf(node) !== -1 && typeof g._dmg === 'number') return g._dmg;
    }
    return null;
}
function leechSnapshots(facts) {
    var out = [];
    if (!Array.isArray(facts)) return out;
    var last = null;
    for (var i = 0; i < facts.length; i++) {
        var f = facts[i];
        if (!f || !f.factType) continue;
        if (f.factType === 'attack' || String(f.factType).indexOf('attack') === 0) {
            var d = f.data || {};
            var atk = d.attacker || {};
            var snap = d.snap || {};
            var dmgR = d.dmgResult;
            var dmg = typeof dmgR === 'number' ? dmgR
                : (dmgR && typeof dmgR.dmg === 'number' ? dmgR.dmg : null);
            last = {
                hp: typeof atk.hp === 'number' ? atk.hp : (typeof snap.attackerHp === 'number' ? snap.attackerHp : null),
                maxHp: typeof atk.maxHp === 'number' ? atk.maxHp : (typeof snap.attackerMaxHp === 'number' ? snap.attackerMaxHp : null),
                dmg: dmg,
                unitName: atk.name || null,
                uid: atk.uid || null
            };
            continue;
        }
        if (f.factType === FACT_TYPES.WEI_LEECH) out.push({ fact: f.data || {}, snap: last });
    }
    return out;
}
function hasSuppressEvidence(nodes, unitName) {
    for (var i = 0; i < nodes.length; i++) {
        var t = plain(nodes[i] && nodes[i].text);
        if (!t) continue;
        if (t.indexOf(unitName) === -1) continue;
        if (t.indexOf('禁疗') !== -1 || t.indexOf('中毒') !== -1) return true;
    }
    return false;
}
export const rule106 = {
    group: '数值回归',
    name: '韦一笑蝠影汲血吸血(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var n = log ? log.length : 0;
        if (n === 0) return 'skip';
        var maxRatio = weiLeechField('maxRatio');
        var nodes = collectNodes(log);
        var checked = 0;
        var suppress = hasSuppressEvidence(nodes, '韦一笑');
        var snaps = leechSnapshots(facts);
        for (var s = 0; s < snaps.length; s++) {
            var fr = snaps[s].fact, sn = snaps[s].snap;
            if (typeof fr.heal !== 'number') continue;
            checked++;
            var heal = fr.heal;
            if (!Number.isInteger(heal) || heal < 0) {
                return { fail: true, msg: '复发：青翼蝠王命中吸血落地值为「' + heal + '」（必须为非负整数；'
                    + '小数说明 previewHeal 出口取整被改，负数说明方向写反）' };
            }
            var nominal = (typeof fr.healNominal === 'number') ? fr.healNominal : null;
            if (nominal != null) {
                var nominalInt = Math.round(nominal);
                if (heal > nominalInt + 1e-6) {
                    return { fail: true, msg: '复发：青翼蝠王命中吸血 +' + heal + ' 超过落地可补缺口 '
                        + nominal + '（healNominal=min(声明值, maxHp-hp)；落地值须 ≤ 该缺口取整）' };
                }
                if (heal === 0 && nominalInt >= 1 && !suppress) {
                    return { fail: true, msg: '复发：青翼蝠王命中吸血为「+0」，但落地仍有缺口 '
                        + nominal + ' 且本场无抑疗证据；'
                        + '引擎是 max(1, floor(dmg×rate)) 后过 previewHeal，缺口充足时归零 = 取整被改或 max(1) 漏守' };
                }
            } else if (sn && typeof sn.hp === 'number' && typeof sn.maxHp === 'number') {
                var gap = sn.maxHp - sn.hp;
                if (heal > gap + 1e-6) {
                    return { fail: true, msg: '复发：青翼蝠王命中吸血 +' + heal + ' 超过出手瞬间可补缺口 '
                        + gap + '（hp=' + sn.hp + ' maxHp=' + sn.maxHp + '；落地值须 ≤ maxHp-hp）' };
                }
                if (heal === 0 && gap > 0 && !suppress) {
                    return { fail: true, msg: '复发：青翼蝠王命中吸血为「+0」，但出手瞬间仍有缺口 '
                        + gap + '（hp=' + sn.hp + ' maxHp=' + sn.maxHp + '）且本场无抑疗证据；'
                        + '引擎是 max(1, floor(dmg×rate)) 后过 previewHeal，缺口充足时归零 = 取整被改或 max(1) 漏守' };
                }
            }
            if (sn && typeof sn.dmg === 'number' && sn.dmg > 0 && maxRatio != null && heal > 0) {
                var cap = Math.floor(sn.dmg * maxRatio) + Math.max(1, Math.floor(sn.dmg * 0.06));
                if (heal > cap) {
                    return { fail: true, msg: '复发：青翼蝠王命中吸血超上限：+' + heal + ' 超过本次伤害 ' + sn.dmg
                        + ' 的 ' + Math.round(heal / sn.dmg * 100) + '%（合法上限 floor(dmg×' + maxRatio
                        + ')，说明 leechMax 被写大或 rate 公式越界）' };
                }
            }
        }
        if (snaps.length > 0) {
            var healSet = snaps.map(function (s) { return s.fact.heal; })
                .filter(function (v) { return typeof v === 'number'; });
            for (var ci = 0; ci < nodes.length; ci++) {
                var ct = plain(nodes[ci] && nodes[ci].text);
                if (!ct) continue;
                var cm = ct.match(/青翼蝠王[·.]?(?!闪避反击)吸血\+(-?\d+(?:\.\d+)?)/);
                if (!cm) continue;
                var cv = parseFloat(cm[1]);
                if (!healSet.some(function (h) { return Math.abs(h - cv) < 1e-6; })) {
                    return { fail: true, msg: '复发：青翼蝠王吸血渲染文本显示「+N」，但本场 WEI_LEECH 事实流中无对应 heal=N 记录（渲染文本数值与底层 fact 不一致，疑似 render 层把展示数值写错，如「吸血+{heal*2}」）' };
                }
            }
        }
        var textZeroCount = 0, textPosCount = 0;
        for (var i = 0; i < nodes.length; i++) {
            var e = nodes[i];
            if (!e || typeof e.text !== 'string') continue;
            var t = plain(e.text);
            var bm = t.match(/青翼蝠王[·.]?闪避反击吸血\+(-?\d+(?:\.\d+)?)，上限(\d+)→(\d+)/);
            if (bm) {
                checked++;
                var bHeal = parseFloat(bm[1]);
                var bOld = parseInt(bm[2], 10);
                var bNew = parseInt(bm[3], 10);
                if (!/^\d+$/.test(bm[1]) || !(bHeal > 0)) {
                    return { fail: true, msg: '复发：青翼蝠王闪避反击吸血量为「+' + bm[1] + '」（该通道不经落地夹取，'
                        + '引擎是 max(1, floor(dmg×rate))，出现 0/负数/小数说明取整被改或 max(1) 漏守）' };
                }
                if (bNew - bOld !== bHeal) {
                    return { fail: true, msg: '复发：青翼蝠王闪避反击吸血 +' + bHeal + ' 但上限 ' + bOld + '→' + bNew
                        + '（增量 ' + (bNew - bOld) + ' ≠ 吸血量，破坏「等量提升生命上限和当前血量」契约）' };
                }
                var bdmg = parentDmgOf(e, log);
                if (bdmg != null && bdmg > 0 && maxRatio != null) {
                    var bcap = Math.floor(bdmg * maxRatio) + Math.max(1, Math.floor(bdmg * 0.06));
                    if (bHeal > bcap) {
                        return { fail: true, msg: '复发：青翼蝠王闪避反击吸血超上限：+' + bHeal + ' 超过本次伤害 ' + bdmg
                            + ' 的 ' + Math.round(bHeal / bdmg * 100) + '%（合法上限 floor(dmg×' + maxRatio
                            + ')，说明 leechMax 被写大或 rate 公式越界）' };
                    }
                }
                continue;
            }
            var am = t.match(/青翼蝠王[·.]?吸血\+(-?\d+(?:\.\d+)?)/);
            if (!am) continue;
            if (snaps.length > 0) continue; // 已由通道 A 按 fact 判过，避免同一条判两遍
            checked++;
            var aHeal = parseFloat(am[1]);
            if (!/^\d+$/.test(am[1])) {
                return { fail: true, msg: '复发：青翼蝠王吸血量为「+' + am[1] + '」（无原始 fact 可归因，退回文案判据；'
                    + '引擎是 max(1, floor(dmg×rate)) 后过落地夹取，出现负数/小数说明取整被改）' };
            }
            if (aHeal === 0) { textZeroCount++; continue; }
            textPosCount++;
            var admg = parentDmgOf(e, log);
            if (admg != null && admg > 0 && maxRatio != null) {
                var acap = Math.floor(admg * maxRatio) + Math.max(1, Math.floor(admg * 0.06));
                if (aHeal > acap) {
                    return { fail: true, msg: '复发：青翼蝠王吸血 +' + aHeal + ' 超过本次伤害 ' + admg
                        + ' 的 ' + Math.round(aHeal / admg * 100) + '%（合法上限 floor(dmg×' + maxRatio
                        + ')，说明 leechMax 被写大或 rate 公式越界）' };
                }
            }
        }
        if (checked === 0) return 'skip'; // 本场韦一笑未出手 / 未触发吸血
        return { fail: false };
    }
};
