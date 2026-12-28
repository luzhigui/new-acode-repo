export const VER = 'tests/health-rules/9148-disciple-rebound-account.js V1.0.1';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { fmtNum } from '../../infra/102-core-utils.js';
import { getGameData } from '../../core/201-config-5v5.js';
import { plain } from '../9003health-utils.js';
import { isNum, pairGroups } from '../_lib/health-rule-helpers.mjs';
function findReflectRatio(charName) {
    const gd = getGameData && getGameData();
    const char = gd && gd.characters && gd.characters[charName];
    const mech = char && char.mechanics;
    if (!mech) return null;
    const list = Array.isArray(mech) ? mech : [mech];
    for (const m of list) {
        if (!m || m.type !== 'damageReflect') continue;
        if (isNum(m.reflectRatio)) return m.reflectRatio;
    }
    return null;
}
export const rule301 = {
    group: '伤害数值与取整',
    name: '反伤弟子反弹数值与归属自洽(回归)',
    test: function (ctx, log) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        const attacks = facts.filter(f => f && f.factType === FACT_TYPES.ATTACK);
        const groups = pairGroups(log);
        const pairOk = groups.length === attacks.length;
        const ratioCache = {};
        let saw = 0;
        const fails = [];
        attacks.forEach((f, ai) => {
            const d = f.data || {};
            const entries = Array.isArray(d.entries) ? d.entries : [];
            const attackerUid = d.attacker ? d.attacker.uid : null;
            const attackerName = d.attacker ? d.attacker.name : '';
            const targetName = d.target ? d.target.name : '';
            const dmg = d.dmgCalc && d.dmgCalc.dmg;
            const grp = pairOk ? groups[ai] : null;
            const grpText = grp ? grp.entries.map(e => plain(e && e.text)).filter(Boolean) : [];
            for (const e of entries) {
                if (!e || e.factType !== FACT_TYPES.DISCIPLE_REBOUND) continue;
                saw++;
                const ed = e.data || {};
                const rebound = ed.rebound;
                if (!isNum(rebound)) {
                    fails.push(`反伤条目缺数值（sourceName=${String(ed.sourceName)}）`);
                    continue;
                }
                if (rebound < 1 || Math.abs(rebound - Math.round(rebound)) > 1e-9) {
                    fails.push(`反伤 ${rebound} 非「floor 后 ≥1 的整数」（取整/下限失守）`);
                }
                const src = String(ed.sourceName || targetName);
                if (!(src in ratioCache)) ratioCache[src] = findReflectRatio(src);
                const ratio = ratioCache[src];
                if (!isNum(ratio)) {
                    fails.push(`content/001 缺 ${src} 的 damageReflect.reflectRatio（反弹比例无真源）`);
                } else if (!isNum(dmg)) {
                    fails.push('反伤所在 ATTACK 缺 dmgCalc.dmg（无法对账反弹基数）');
                } else {
                    const expect = Math.floor(dmg * ratio);
                    if (Math.abs(rebound - expect) > 1e-9) {
                        fails.push(`反伤 ${rebound} ≠ floor(${fmtNum(dmg)}×${ratio})=${expect}`);
                    }
                }
                if (attackerUid != null && ed.unitUid != null && String(ed.unitUid) !== String(attackerUid)) {
                    fails.push(`反伤承受者 uid=${ed.unitUid} ≠ 本击进攻者 uid=${attackerUid}（归属串了）`);
                }
                if (targetName && src && src !== targetName) {
                    fails.push(`反伤来源 ${src} ≠ 本击目标 ${targetName}（归属串了）`);
                }
                const line = grpText.find(t => t.indexOf('反伤护盾') !== -1);
                if (line) {
                    const m = line.match(/反弹\s*(-?\d+(?:\.\d+)?)\s*点/);
                    if (m && Math.abs(Number(m[1]) - fmtNum(rebound)) > 1e-9) {
                        fails.push(`战报印数 ${m[1]} ≠ 反弹值 ${fmtNum(rebound)}（印数不同源）`);
                    }
                    if (attackerName && line.indexOf(attackerName) === -1) {
                        fails.push(`反伤行未落在进攻者 ${attackerName} 头上（文案归属错）`);
                    }
                }
            }
        });
        if (saw === 0) return 'skip';
        if (fails.length) return { fail: true, msg: fails.slice(0, 4).join('；') };
        return 'pass';
    }
};
