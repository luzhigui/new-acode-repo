import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const VER = 'tests/health-rules/9139-control-stacking-crazy.js V1.2.3';
const RE_OPEN = /🤪 (.+?) 受到「癫(?:·[^」]*)?」的影响/;
const RE_OPEN_TARGET = /🤪 (.+?) 受到「癫(?:·[^」]*)?」的影响，不分敌友地向 (.+?) 发起攻击/;
const RE_TRANSFER = /🤪 (.+?) 将「癫(?:·[^」]*)?」传染给了 (.+?)$/;
const RE_DEATH = /🤪 「癫(?:·[^」]*)?」随着 (.+?) 的死亡传给了 (.+?)$/;
const RE_BACK = /🤪 「癫(?:·[^」]*)?」找不到(?:可接的)?攻击者，回到了 (.+?) 身上$/;
const RE_RANDOM = /🤪 周颠(?:已阵亡且攻击者也带癫|已阵亡)，「癫(?:·[^」]*)?」随机传给了 (.+?)$/;
const TARGET_EVENTS = [FACT_TYPES.ATTACK, FACT_TYPES.MISS, FACT_TYPES.DODGE, FACT_TYPES.IMMUNE];
function stripTags(s) {
    return String(s || '').replace(/<[^>]+>/g, '');
}
export const rule292 = {
    group: '控制与意识回归',
    name: '控制叠加一致性·癫必中与报幕(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || (ctx && ctx.facts) || [];
        if (!Array.isArray(fs) || fs.length === 0) return 'skip';
        const holderUids = new Set();
        const holderNames = new Set();
        for (const u of (beforeA || [])) {
            if (u && u.state && Array.isArray(u.state._effects) && u.state._effects.some(e => e && e.kind === 'crazyState')) {
                if (u.uid != null) holderUids.add(u.uid);
                if (u.name) holderNames.add(u.name);
            }
        }
        for (const u of (beforeE || [])) {
            if (u && u.state && Array.isArray(u.state._effects) && u.state._effects.some(e => e && e.kind === 'crazyState')) {
                if (u.uid != null) holderUids.add(u.uid);
                if (u.name) holderNames.add(u.name);
            }
        }
        const isHolder = (u) => {
            if (!u) return false;
            if (u.uid != null) return holderUids.has(u.uid);
            return !!(u.name && holderNames.has(u.name));
        };
        const roundAt = new Array(fs.length);
        const openSet = new Set();      // 回合|名字（拒马这类无稳定 uid 的召唤物兜底）
        const openUidSet = new Set();   // 回合|uid（成昆/圆真这类会改名的单位按 uid 认）
        let round = 0;
        let announceN = 0;
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            const d = (f && f.data) || {};
            if (f && f.factType === FACT_TYPES.ROUND_START) {
                round = (typeof d.round === 'number') ? d.round : round + 1;
            }
            roundAt[i] = round;
            if (f && f.factType === FACT_TYPES.SKILL_ANNOUNCE && d.skillName === '癫') {
                announceN++;
                const note = stripTags(d.note);
                const m = note.match(RE_OPEN);
                if (m) openSet.add(round + '|' + m[1]);
                if (d.unitUid != null) openUidSet.add(round + '|' + d.unitUid);
            }
        }
        if (announceN === 0 && holderUids.size === 0 && holderNames.size === 0) return 'skip';
        if (typeof process !== 'undefined' && process.env && process.env.D11_DEBUG) {
            for (const f of fs) {
                const d = f && f.data || {};
                if (f && f.factType === FACT_TYPES.SKILL_ANNOUNCE && d.skillName === '癫') console.log('[D11] ANN', JSON.stringify(d));
                if (f && f.factType === FACT_TYPES.ATTACK && d.attacker && d.attacker.name === '成昆') console.log('[D11] ATK', JSON.stringify(d.attacker));
            }
        }
        const fails = [];
        let holderAttacks = 0;
        let lastStrike = null;   // 最近一次出手（含非持有者），供 ④ 对齐报幕与最终目标
        let unpairedN = 0;       // 报幕前后找不到对应出手 → observe，不染红
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;
            const d = f.data || {};
            const r = roundAt[i];
            if (TARGET_EVENTS.indexOf(f.factType) >= 0) {
                const a = f.factType === FACT_TYPES.ATTACK ? (d.attacker || d.unit) : d.attacker;
                const t = (f.factType === FACT_TYPES.DODGE ? d.dodger : d.target) || d.target;
                if (a && t) {
                    const pd = (d.phantomFact && d.phantomFact.data) || null;
                    lastStrike = {
                        round: r, name: a.name, uid: a.uid,
                        targetName: t.name,
                        phantomTargetName: pd ? pd.targetName : null,
                        phantomSource: pd ? pd.sourceSkill : null
                    };
                }
            }
            if (f.factType === FACT_TYPES.SKILL_ANNOUNCE && d.skillName === '癫') {
                const note = stripTags(d.note);
                let m;
                if ((m = note.match(RE_OPEN))) {
                    if (d.unitUid != null) holderUids.add(d.unitUid);
                    if (m[1]) holderNames.add(m[1]);
                    const mt = note.match(RE_OPEN_TARGET);
                    if (!mt || !lastStrike || lastStrike.round !== r || lastStrike.name !== m[1]) {
                        unpairedN++;
                    } else {
                        if (mt[2] !== lastStrike.targetName) {
                            fails.push('第' + r + '回合 癫报幕点名「' + mt[2] + '」，实际出手目标是「'
                                + lastStrike.targetName + '」（叠加改写后报幕口径错位）');
                        }
                        if (lastStrike.phantomSource && lastStrike.phantomTargetName !== lastStrike.targetName) {
                            fails.push('第' + r + '回合 癫叠加「' + lastStrike.phantomSource + '」后留痕指向「'
                                + lastStrike.phantomTargetName + '」，实际最终目标是「' + lastStrike.targetName
                                + '」（惑心+癫叠加最终目标不一致）');
                        }
                    }
                } else if ((m = note.match(RE_TRANSFER))) {
                    if (d.unitUid != null) holderUids.delete(d.unitUid);
                    if (d.floatUid != null) holderUids.add(d.floatUid);
                    if (m[1]) holderNames.delete(m[1]);
                    if (m[2]) holderNames.add(m[2]);
                    if (d.unitUid != null && d.floatUid != null && d.unitUid === d.floatUid) {
                        fails.push('癫传染源与目标同一单位（uid=' + d.unitUid + '，自我传染＝癫卡死）');
                    }
                } else if ((m = note.match(RE_DEATH))) {
                    if (d.unitUid != null) holderUids.delete(d.unitUid);
                    if (d.floatUid != null) holderUids.add(d.floatUid);
                    if (m[1]) holderNames.delete(m[1]);
                    if (m[2]) holderNames.add(m[2]);
                } else if ((m = note.match(RE_BACK)) || (m = note.match(RE_RANDOM))) {
                    if (d.floatUid != null) holderUids.add(d.floatUid);
                    if (m[1]) holderNames.add(m[1]);
                }
                continue;
            }
            if (f.factType === FACT_TYPES.MISS || f.factType === FACT_TYPES.DODGE) {
                const a = d.attacker;
                if (!isHolder(a)) continue;
                if (a && a.state && a.state._isDead) continue; // 死后出手：unit.alive=false 时 333 的报幕钩子本就不发，归 D10
                fails.push('第' + r + '回合 癫持有者「' + (a && a.name) + '」' +
                    (f.factType === FACT_TYPES.MISS ? '未命中' : '被闪避') + '（必中/无视闪避失效）');
                continue;
            }
            if (f.factType === FACT_TYPES.ATTACK) {
                const a = d.attacker || d.unit;
                if (!isHolder(a)) continue;
                if (a && a.state && a.state._isDead) continue; // 同上：阵亡后仍排队的攻击不再走 333 报幕
                holderAttacks++;
                const hasOpen = (a && a.uid != null)
                    ? openUidSet.has(r + '|' + a.uid)
                    : openSet.has(r + '|' + (a && a.name));
                if (!hasOpen) {
                    fails.push('第' + r + '回合 癫持有者「' + (a && a.name) + '」出手但没有「受到「癫」的影响」报幕');
                }
            }
        }
        if (fails.length) {
            return { fail: true, msg: '癫（控制叠加）违规 ' + fails.length + ' 处：' + fails.slice(0, 4).join('；') };
        }
        if (holderAttacks === 0 && announceN === 0) return 'skip';
        const observe = unpairedN > 0
            ? '癫开场白前后找不到对应出手 ' + unpairedN + ' 条（采集顺序/报幕时机待核，按 observe 记账）'
            : null;
        return { fail: false, observe, msg: '癫必中/无视闪避与报幕一致：持有者出手 ' + holderAttacks + ' 次，报幕 ' + announceN + ' 条' };
    }
};
