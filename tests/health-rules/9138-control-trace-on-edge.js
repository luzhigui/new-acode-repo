import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const VER = 'tests/health-rules/9138-control-trace-on-edge.js V1.1.0';
const TARGET_EVENTS = [FACT_TYPES.ATTACK, FACT_TYPES.MISS, FACT_TYPES.DODGE, FACT_TYPES.IMMUNE];
const RE_CRAZY_OPEN = /🤪 (.+?) 受到「癫(?:·[^」]*)?」的影响/;
function stripTags(s) {
    return String(s || '').replace(/<[^>]+>/g, '');
}
export const rule291 = {
    group: '控制与意识回归',
    name: '改目标一击边裁分支留痕不丢(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || (ctx && ctx.facts) || [];
        if (!Array.isArray(fs) || fs.length === 0) return 'skip';
        const roundAt = new Array(fs.length);
        const crazySet = new Set();
        let round = 0;
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            const d = (f && f.data) || {};
            if (f && f.factType === FACT_TYPES.ROUND_START) {
                round = (typeof d.round === 'number') ? d.round : round + 1;
            }
            roundAt[i] = round;
            if (f && f.factType === FACT_TYPES.SKILL_ANNOUNCE && d.skillName === '癫') {
                const m = stripTags(d.note).match(RE_CRAZY_OPEN);
                if (m) crazySet.add(round + '|' + m[1]);
            }
        }
        const confPairs = new Set();
        let confN = 0;
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || f.factType !== FACT_TYPES.PHANTOM_CONFUSE) continue;
            const d = f.data || {};
            if (!d.unitName || !d.targetName) continue;
            confN++;
            confPairs.add(roundAt[i] + '|' + d.unitName + '|' + d.targetName);
        }
        const fails = [];
        const immuneLost = [];
        let sameCampN = 0;
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || TARGET_EVENTS.indexOf(f.factType) < 0) continue;
            const d = f.data || {};
            const a = f.factType === FACT_TYPES.ATTACK ? (d.attacker || d.unit) : d.attacker;
            const t = (f.factType === FACT_TYPES.DODGE ? d.dodger : d.target) || d.target;
            if (!a || !t) continue;
            const r = roundAt[i];
            const pair = r + '|' + a.name + '|' + t.name;
            if (d.phantomFact) {
                const pf = d.phantomFact;
                const pd = pf.data || {};
                if (pf.factType === FACT_TYPES.PHANTOM_CONFUSE) {
                    if (pd.unitName !== a.name || pd.targetName !== t.name) {
                        fails.push('第' + r + '回合 ' + a.name + '→' + t.name + ' 的 phantomConfuse 挂错一击（留痕指向 ' + pd.unitName + '→' + pd.targetName + '）');
                    }
                } else if (pf.factType === FACT_TYPES.PHANTOM_REVEAL) {
                    if (pd.unitName !== a.name) {
                        fails.push('第' + r + '回合 ' + a.name + '→' + t.name + ' 的 phantomReveal 挂错一击（留痕指向 ' + pd.unitName + '）');
                    }
                } else {
                    fails.push('第' + r + '回合 ' + a.name + '→' + t.name + ' 挂的 phantomFact 类型未登记（' + pf.factType + '）');
                }
            }
            if (a.camp !== t.camp) continue; // 只盯同阵营误伤
            if (d.snap && d.snap.linkReason) continue;
            sameCampN++;
            if (confPairs.has(pair)) continue;
            if (crazySet.has(r + '|' + a.name)) continue; // 癫随机选敌，报幕归 292
            if (f.factType === FACT_TYPES.IMMUNE) immuneLost.push('第' + r + '回合 ' + a.name + '→' + t.name);
            else {
                const branch = f.factType === FACT_TYPES.MISS ? '未命中' : (f.factType === FACT_TYPES.DODGE ? '闪避' : '命中');
                fails.push('第' + r + '回合 ' + a.name + '→' + t.name + ' 同阵营一击（' + branch + '）没有 phantomConfuse 留痕');
            }
        }
        if (confN === 0 && sameCampN === 0) return 'skip';
        if (fails.length) {
            return { fail: true, msg: '改目标留痕丢失 ' + fails.length + ' 处：' + fails.slice(0, 4).join('；') };
        }
        const observe = immuneLost.length
            ? '免疫分支未挂 phantomFact ' + immuneLost.length + ' 处（主代码缺口，已登记 known-transfers）：' + immuneLost.slice(0, 3).join('、')
            : null;
        return { fail: false, observe, msg: '改目标边裁分支留痕完整：同阵营出手 ' + sameCampN + ' 次逐条配对' };
    }
};
