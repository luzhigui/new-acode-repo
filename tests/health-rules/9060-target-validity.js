export const VER = 'tests/health-rules/9060-target-validity.js V1.1.2';
import { FACT_TYPE_MISS as TARGET_FACT_TYPES } from '../_lib/static-truth-slice.mjs';
const FRIENDLY_FIRE_EXEMPT_WORDS = ['癫', '惑心', '心智', '混乱', '幻影'];
const PHANTOM_CONFUSE_TYPE = 'phantomConfuse';
function collectText(node, out, depth, seen) {
    if (!node || depth > 8) return out;
    if (typeof node === 'string') { out.push(node); return out; }
    if (Array.isArray(node)) { node.forEach(n => collectText(n, out, depth + 1, seen)); return out; }
    if (typeof node !== 'object') return out;
    if (!seen) seen = new WeakSet();
    if (seen.has(node)) return out;    // fact 里存在回指（data.entries 的 item 又指回父 data），必须防环
    seen.add(node);
    if (typeof node.text === 'string') out.push(node.text);
    if (Array.isArray(node.entries)) node.entries.forEach(n => collectText(n, out, depth + 1, seen));
    if (node.data && typeof node.data === 'object') collectText(node.data, out, depth + 1, seen);
    return out;
}
export const rule182 = {
    group: '行动与目标回归',
    name: '目标选择合法性(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        if (!fs.length || !Array.isArray(log)) return 'skip';
        let battleText = '';
        try { battleText = collectText(log, [], 0).concat(collectText(fs, [], 0)).join(' '); } catch (e) { battleText = ''; }
        const friendlyExempt = FRIENDLY_FIRE_EXEMPT_WORDS.some(w => battleText.indexOf(w) >= 0);
        const redirectRounds = Object.create(null);
        const nameCamp = Object.create(null);
        for (const f of fs) {
            if (!f || !f.factType) continue;
            const d = f.data || {};
            const us = [d.attacker, d.target, d.dodger];
            for (const u of us) if (u && u.name && u.camp) nameCamp[u.name] = u.camp;
        }
        let pr = null;
        for (const f of fs) {
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (f.factType === 'roundStart') { pr = d.round; continue; }
            if (f.factType !== PHANTOM_CONFUSE_TYPE || !d.unitName) continue;
            const decCamp = d.deceiverCamp || nameCamp[d.deceiver];
            if (!decCamp) continue;   // 施术者阵营查不到就不放宽（宁可漏报，不给假绿）
            redirectRounds[pr == null ? '?' : pr] = decCamp;
        }
        const dead = Object.create(null);
        let checked = 0;
        let exempted = 0;
        let round = null;
        const errs = [];
        for (const f of fs) {
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (f.factType === 'roundStart') { round = d.round; continue; }
            if (f.factType === 'roundEnd') continue;
            if (f.factType === 'skillAnnounce' && d.skillName === '圣火不熄' && d.unitUid) {
                delete dead[d.unitUid];   // 复活后解除死亡标记
                continue;
            }
            if (TARGET_FACT_TYPES.indexOf(f.factType) < 0) continue;
            const a = d.attacker;
            const t = d.target || d.dodger;
            if (!a || !a.uid || !t || !t.uid) continue;
            checked++;
            if (dead[t.uid]) {
                errs.push('第' + (round == null ? '?' : round) + '回合：' + (a.name || a.uid) + ' 攻击了已经阵亡的 ' + (t.name || t.uid) + '（鞭尸）');
            }
            if (a.uid === t.uid) {
                errs.push('第' + (round == null ? '?' : round) + '回合：' + (a.name || a.uid) + ' 攻击了自己（自伤）');
            }
            if (a.camp && t.camp && a.camp === t.camp) {
                const decCamp = redirectRounds[(round == null ? '?' : round)];
                if (friendlyExempt || (decCamp && a.camp !== decCamp)) {
                    exempted++;   // 该回合已证实施术者强制改目标生效，敌对阵营的同阵营出手不算误伤
                } else {
                    errs.push('第' + (round == null ? '?' : round) + '回合：' + (a.name || a.uid) + ' 攻击了同阵营的 ' + (t.name || t.uid) + '（误伤）');
                }
            }
            if (f.factType === 'attack' && t.uid) {
                const snap = d.snap || {};
                const dmg = d.dmgResult || {};
                if (snap.targetAlive === false || dmg.dead === true) dead[t.uid] = true;
            }
        }
        if (checked === 0) return 'skip';
        if (errs.length) {
            return {
                fail: true,
                msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处目标异常）' : '') +
                    (exempted ? '；另有 ' + exempted + ' 次同阵营出手已按机制豁免（' +
                        (friendlyExempt ? '癫/惑心类词表' : 'phantomConfuse') + '）' : '')
            };
        }
        return { fail: false, msg: '目标选择合法：核对 ' + checked + ' 次出手的指目标' + (exempted ? '（' + exempted + ' 次同阵营出手按机制豁免）' : '') };
    }
};
