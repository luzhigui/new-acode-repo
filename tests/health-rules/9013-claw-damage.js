export const VER = 'tests/health-rules/9013-claw-damage.js V6.3.2';
import { collectNodesGrouped as collectNodes } from '../9003health-utils.js';
import { getGameData } from '../../core/201-config-5v5.js';
import { MECHANIC_TYPES, FACT_TYPES } from '../../infra/106-battle-enums.js';
function getDesignFloor() {
    try {
        var gd = getGameData();
        var zhou = gd && gd.characters && gd.characters['周芷若'];
        var ms = (zhou && zhou.mechanics) || [];
        for (var i = 0; i < ms.length; i++) {
            if (!ms[i] || ms[i].type !== MECHANIC_TYPES.CHAIN_CLAW) continue;
            var a = ms[i].baseDmg;
            var b = ms[i].jealous && ms[i].jealous.baseDmg;
            var vals = [];
            if (typeof a === 'number' && isFinite(a)) vals.push(a);
            if (typeof b === 'number' && isFinite(b)) vals.push(b);
            if (vals.length) return Math.floor(Math.min.apply(null, vals) * 10) / 10;
        }
    } catch (e) { /* 数据未就绪：走兜底 */ }
    return 2;
}
function getLostHpRatio() {
    try {
        var gd = getGameData();
        var zhou = gd && gd.characters && gd.characters['周芷若'];
        var ms = (zhou && zhou.mechanics) || [];
        for (var i = 0; i < ms.length; i++) {
            if (!ms[i] || ms[i].type !== MECHANIC_TYPES.CHAIN_CLAW) continue;
            var r = ms[i].lostHpRatio;
            if (typeof r === 'number' && isFinite(r) && r > 0) return r;
        }
    } catch (e) { /* 数据未就绪：走兜底 */ }
    return 0.015;
}
function hasFloatTail(v) { return String(v) !== String(Math.round(v * 10) / 10); }
export const rule79 = {
    group: '数值回归',
    name: '九阴白骨爪伤害(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var floorDmg = getDesignFloor(); // 设计下限（content 现读，兜底 2）
        var lostHpRatio = getLostHpRatio(); // 判据 3 的回血容差系数（content 现读，兜底 0.015）
        var EPS = 1e-9;
        var prev = null; // { name, designed, hpAfter }
        var saw = false;
        var nodes = collectNodes(log);
        var execHitGroups = {};   // gi -> 有标记斩杀的 hit（isExecute 且带 dmg 字段）
        var execHitUid = {};      // gi -> 被斩目标 uid（hit 节点 clawTargetUid）
        var execEntryGroups = {}; // gi -> 有处决条目（renderClawExecuteFact，文本固定含「九阴白骨爪斩杀！」）
        var cancelTextGroups = {}; // gi -> 同组渲染出合法免斩原因（掌门傀儡/断锤三式）
        for (var cj = 0; cj < nodes.length; cj++) {
            var ce = nodes[cj].e;
            var ct = ce && ce.text ? String(ce.text) : '';
            if (ct && /掌门傀儡|断锤三式/.test(ct)) cancelTextGroups[nodes[cj].gi] = true;
        }
        var cancelFacts = [];
        if (facts && facts.length) {
            for (var cf = 0; cf < facts.length; cf++) {
                var cff = facts[cf];
                if (!cff || cff.factType !== FACT_TYPES.SKILL_ANNOUNCE) continue;
                var cfd = cff.data || {};
                if (cfd.skillName === '免疫斩杀' && /掌门傀儡|断锤三式/.test(String(cfd.note || ''))) {
                    cancelFacts.push({ uid: cfd.unitUid != null ? cfd.unitUid : cfd.floatUid });
                }
            }
        }
        for (var j = 0; j < nodes.length; j++) {
            var e = nodes[j].e;
            var gi = nodes[j].gi;
            if (!e || !e.text) continue;
            if (e.text.indexOf('九阴白骨爪') === -1) continue;
            if (e.text.indexOf('九阴白骨爪斩杀！') !== -1) { execEntryGroups[gi] = true; continue; }
            if (e.isExecute === true && e.dmg !== undefined) {
                execHitGroups[gi] = true;
                if (e.clawTargetUid != null) execHitUid[gi] = e.clawTargetUid;
            }
            var m = e.text.match(/对 (.+?) 造成 (-?\d+(?:\.\d+)?|NaN) 点伤害/);
            if (!m) continue;
            saw = true;
            var name = m[1];
            var raw = m[2];
            var dmg = (raw === 'NaN') ? NaN : parseFloat(raw);
            var hpAfter = e.hpAfter;
            if (!isFinite(dmg)) {
                return { fail: true, msg: '复发：九阴白骨爪落地伤害非有限数「' + raw + '」（设计值/减伤计算断链，'
                    + '如 modules/26 chainClaw 的 decl.jealous?.baseDmg 缺失 → NaN）' };
            }
            if (dmg < 0) {
                return { fail: true, msg: '复发：九阴白骨爪落地伤害为负数 ' + dmg
                    + '（core/16 CLAW_CHAIN 的 Math.round(Math.max(0, 伤害-减伤)*10)/10 下限守卫被破坏）' };
            }
            if (typeof e.designedDmg !== 'number' || !isFinite(e.designedDmg)) {
                return { fail: true, msg: '复发：九阴白骨爪条目缺设计值 designedDmg（core/16 未回填：'
                    + 'decl 被跳过或字段断链，落地值 0~设计值 的下限守护不可还原）' };
            }
            if (hasFloatTail(e.designedDmg)) {
                return { fail: true, msg: '复发：九阴白骨爪设计值带浮点尾巴 ' + e.designedDmg
                    + '（应恒为一位小数，modules/26 bonusDmg 的 floor(×10)/10 收敛被破坏）' };
            }
            if (e.designedDmg < floorDmg - EPS) {
                return { fail: true, msg: '复发：九阴白骨爪设计值低于下限：' + e.designedDmg + ' 低于设计下限 ' + floorDmg
                    + '（content 周芷若 chainClaw 声明下界；如 decl.jealous?.baseDmg 缺失或改错）' };
            }
            var curDesigned = (typeof e.designedDmg === 'number' && isFinite(e.designedDmg)) ? e.designedDmg : dmg;
            if (prev && prev.name === name && typeof prev.designed === 'number'
                && typeof prev.hpAfter === 'number' && typeof e.hpAfter === 'number'
                && Math.abs((prev.hpAfter - dmg) - e.hpAfter) < 0.05) {
                var healGain = Math.max(0, (e.hpAfter + dmg) - prev.hpAfter);
                var allowDrop = lostHpRatio * healGain + 0.11;
                if (curDesigned < prev.designed - allowDrop) {
                    return { fail: true, msg: '复发：九阴白骨爪同一次连锁内设计伤害递减 ' + prev.designed + '→' + curDesigned
                        + '（未按已损失血量递增调血；期间回血 ' + Math.round(healGain * 10) / 10 + ' 点，容差 ' + (Math.round(allowDrop * 100) / 100) + '）' };
                }
            }
            prev = { name: name, designed: curDesigned, hpAfter: e.hpAfter };
        }
        for (var g in execHitGroups) {
            if (!execEntryGroups[g]) {
                var lawfulCancel = !!cancelTextGroups[g];
                if (!lawfulCancel && execHitUid[g] != null) {
                    for (var ci = 0; ci < cancelFacts.length; ci++) {
                        if (cancelFacts[ci].uid != null && String(cancelFacts[ci].uid) === String(execHitUid[g])) { lawfulCancel = true; break; }
                    }
                }
                if (!lawfulCancel) {
                    return { fail: true, msg: '复发：九阴白骨爪标记斩杀但同组无处决条目（第' + g + '组，execute 声明缺失/被吞）' };
                }
            }
        }
        if (facts && facts.length) {
            for (var k = 0; k < facts.length; k++) {
                var f = facts[k];
                if (!f || f.factType !== FACT_TYPES.CLAW_HIT || !f.data) continue;
                var fd = f.data;
                if (typeof fd.dmg !== 'number' || !isFinite(fd.dmg) || fd.dmg < 0) {
                    return { fail: true, msg: '复发：clawHit 原始 fact 的 data.dmg 非法（' + fd.dmg + '，应有限且≥0）' };
                }
                if (hasFloatTail(fd.dmg)) {
                    return { fail: true, msg: '复发：clawHit 原始 fact 的 data.dmg 带浮点尾巴 ' + fd.dmg
                        + '（core/16 源头收敛被撤；显示出口洗白不顶用）' };
                }
                if (typeof fd.designedDmg !== 'number' || !isFinite(fd.designedDmg)) {
                    return { fail: true, msg: '复发：clawHit 原始 fact 缺 data.designedDmg（core/16 未回填设计值）' };
                }
                if (hasFloatTail(fd.designedDmg)) {
                    return { fail: true, msg: '复发：clawHit 原始 fact 的 data.designedDmg 带浮点尾巴 ' + fd.designedDmg };
                }
                if (fd.designedDmg < floorDmg - EPS) {
                    return { fail: true, msg: '复发：clawHit 原始 fact 的设计值 ' + fd.designedDmg + ' 低于设计下限 ' + floorDmg };
                }
                if (fd.dmg > fd.designedDmg + EPS) {
                    return { fail: true, msg: '复发：clawHit 原始 fact 的落地值 ' + fd.dmg + ' 超过设计值 ' + fd.designedDmg };
                }
            }
        }
        if (!saw) return 'skip';
        return { fail: false };
    }
};
