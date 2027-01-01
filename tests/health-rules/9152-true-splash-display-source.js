export const VER = 'tests/health-rules/9152-true-splash-display-source.js V1.0.2';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { fmtNum } from '../../infra/102-core-utils.js';
import { plain } from '../9003health-utils.js';
import { isNum, pairGroups } from '../_lib/health-rule-helpers.mjs';
function isInteger(v) { return isNum(v) && Math.abs(v - Math.round(v)) <= 1e-9; }
export const rule305 = {
    group: '伤害数值与取整',
    name: '真伤/溅射印数与归属同源(回归)',
    test: function (ctx, log) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        const attacks = facts.filter(f => f && f.factType === FACT_TYPES.ATTACK);
        const groups = pairGroups(log);
        const pairOk = groups.length === attacks.length;
        let saw = 0;
        const fails = [];
        attacks.forEach((f, ai) => {
            const d = f.data || {};
            const entries = Array.isArray(d.entries) ? d.entries : [];
            const attackerName = d.attacker ? d.attacker.name : '';
            const targetUid = d.target ? d.target.uid : null;
            const grp = pairOk ? groups[ai] : null;
            const grpText = grp ? grp.entries.map(e => plain(e && e.text)).filter(Boolean) : [];
            for (const e of entries) {
                if (!e || !e.factType) continue;
                const ed = e.data || {};
                if (e.factType === FACT_TYPES.RONG_HUI_BONUS) {
                    saw++;
                    const extra = ed.extra;
                    if (!isInteger(extra)) {
                        fails.push(`融会贯通额外 ${String(extra)} 非整数（floor 出口失守）`);
                    }
                    if (targetUid != null && ed.targetUid != null && String(ed.targetUid) !== String(targetUid)) {
                        fails.push(`融会贯通 targetUid=${ed.targetUid} ≠ 本击目标 uid=${targetUid}（归属串了）`);
                    }
                    const lines = grpText.filter(t => /融会贯通额外/.test(t));
                    if (lines.length > 0) {
                        const nums = lines
                            .map(t => t.match(/融会贯通额外\s*[+\-＋－]?\s*(\d+(?:\.\d+)?)/))
                            .filter(Boolean).map(m => Number(m[1]));
                        if (nums.indexOf(fmtNum(extra)) === -1 && nums.every(n => Math.abs(n - fmtNum(extra)) > 1e-9)) {
                            fails.push(`战报印「额外${nums.join('/')}」≠ 真伤值 ${fmtNum(extra)}（印数不同源）`);
                        }
                    }
                }
                if (e.factType === FACT_TYPES.METEOR_SHOWER_SPLASH || e.factType === FACT_TYPES.WIND_ASSAULT_SPLASH) {
                    saw++;
                    const splashDmg = ed.splashDmg;
                    if (!isInteger(splashDmg) || splashDmg < 1) {
                        fails.push(`溅射 ${String(splashDmg)} 非「floor 后 ≥1 的整数」（取整/下限失守）`);
                    }
                    const targets = Array.isArray(ed.targets) ? ed.targets : [];
                    const tNames = targets.map(t => (t && t.name) || '').filter(Boolean);
                    if (attackerName && tNames.indexOf(attackerName) !== -1) {
                        fails.push(`溅射名单包含本击进攻者 ${attackerName}（归属串了，自伤）`);
                    }
                    const label = String(ed.label || '');
                    const lines = grpText.filter(t => /溅射|波及/.test(t) && (!label || t.indexOf(label) !== -1));
                    if (lines.length > 0) {
                        let matched = false;
                        for (const t of lines) {
                            const m = t.match(/(?:各)?-(\d+(?:\.\d+)?)/);
                            if (m && isNum(splashDmg) && Math.abs(Number(m[1]) - fmtNum(Math.abs(splashDmg))) <= 1e-9) matched = true;
                        }
                        if (!matched && isNum(splashDmg)) {
                            fails.push(`战报印数 ≠ 溅射值 ${fmtNum(Math.abs(splashDmg))}（印数不同源）`);
                        }
                        for (const n of tNames) {
                            if (lines.some(t => t.indexOf(n) !== -1)) continue;
                            fails.push(`溅射名单 ${n} 未出现在战报行（名册与条目不一致）`);
                        }
                    }
                }
            }
        });
        if (saw === 0) return 'skip';
        if (fails.length) return { fail: true, msg: fails.slice(0, 4).join('；') };
        return 'pass';
    }
};
export function selftest() {
    const mkFact = (targets) => ({
        factType: FACT_TYPES.ATTACK,
        data: {
            attacker: { name: '张无忌' }, target: { uid: 'u41' },
            entries: [{ factType: FACT_TYPES.METEOR_SHOWER_SPLASH, data: { splashDmg: 11, targets, label: '☄️ 流星赶月' } }]
        }
    });
    const failCase = rule305.test({ facts: [mkFact([{ uid: 'u1', name: '张无忌' }])] }, []);
    const passCase = rule305.test({ facts: [mkFact([{ uid: 'u2', name: '金毛狮王谢逊' }])] }, []);
    const ok = !!(failCase && failCase.fail === true && (passCase === 'pass' || (passCase && passCase.fail === false)));
    console.log((ok ? '✅' : '❌') + ' 9152 --selftest 2/2 PASS（溅射含本击进攻者判红 / 仅溅射他人放行）');
    return ok;
}
if (process.argv.includes('--selftest')) process.exit(selftest() ? 0 : 1);
