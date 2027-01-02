export const VER = 'tests/health-rules/9078-buff-lifecycle.js V1.0.1';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { CONFIG } from '../../core/201-config-5v5.js';
function buffCfg(key) {
    try {
        return CONFIG.BUFFS ? (CONFIG.BUFFS[key] || null) : null;
    } catch (e) {
        return null;
    }
}
function legalInitial(key) {
    const cfg = buffCfg(key);
    const base = (cfg && typeof cfg.duration === 'number') ? cfg.duration : (CONFIG.BUFF_DURATION || 4);
    if (cfg && cfg.permanent) return [CONFIG.MAX_ROUND, base, base + 1];
    return [base, base + 1]; // +1 = 小昭·姊 extraDuration 上限
}
export const rule227 = {
    group: 'buff生命周期',
    name: 'buff时长递减与到期清理(回归)',
    test: function (ctx) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        const fails = [];
        const seen = {}; // id -> { round, rem, infinite }
        let round = 0;
        let summaryN = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || typeof f !== 'object') continue;
            if (f.factType === FACT_TYPES.ROUND_START) {
                round = (f.data && typeof f.data.round === 'number') ? f.data.round : round + 1;
                continue;
            }
            if (f.factType !== FACT_TYPES.BUFF_SUMMARY) continue;
            summaryN++;
            const b = f.data && f.data.buff;
            if (!b || typeof b.key !== 'string' || b.key === '') {
                fails.push(`buff时长递减与到期清理：第${round}回合 摘要缺 key`);
                continue;
            }
            const camp = b.target || 'ALLY';
            const id = camp + '|' + b.key;
            const rem = b.remaining;
            if (rem === Infinity) {
                seen[id] = { round: round, rem: rem, infinite: true };
                continue;
            }
            if (typeof rem !== 'number' || !isFinite(rem)) {
                fails.push(`buff时长递减与到期清理：第${round}回合 ${b.key} 剩余回合非数字（${String(rem)}）`);
                continue;
            }
            if (rem <= 0) {
                fails.push(`buff时长递减与到期清理：第${round}回合 ${b.key} 剩余=${rem}，应已到期移除`);
                continue;
            }
            const prev = seen[id];
            if (prev && prev.round === round) {
                continue;
            }
            if (prev && prev.infinite) {
                const legal = legalInitial(b.key);
                if (legal.indexOf(rem) < 0) {
                    fails.push(`buff时长递减与到期清理：第${round}回合 ${b.key} 初值 ${rem} 与配置时长 ${legal.join('/')} 不符`);
                }
                seen[id] = { round: round, rem: rem, perm: b.permanent === true };
                continue;
            }
            if (prev && prev.round === round - 1) {
                const legal = legalInitial(b.key);
                const isPermCopy = b.permanent === true;
                const newInstance = (prev.rem === 1 || prev.perm === true)
                    && (legal.indexOf(rem) >= 0 || (isPermCopy && rem === CONFIG.MAX_ROUND));
                if (!newInstance) {
                    if (rem > prev.rem) {
                        fails.push(`buff时长递减与到期清理：第${round}回合 ${b.key} 剩余回升 ${prev.rem}→${rem}（同一条未过期却加时长）`);
                    } else if (rem < prev.rem - 1) {
                        fails.push(`buff时长递减与到期清理：第${round}回合 ${b.key} 剩余跳减 ${prev.rem}→${rem}（一回合扣了多回合）`);
                    } else if (prev.rem === 1) {
                        fails.push(`buff时长递减与到期清理：第${round}回合 ${b.key} 上一回合剩余=1 仍在摘要（到期未清理）`);
                    }
                }
            } else {
                const legal = legalInitial(b.key);
                if (legal.indexOf(rem) < 0) {
                    fails.push(`buff时长递减与到期清理：第${round}回合 ${b.key} 初值 ${rem} 与配置时长 ${legal.join('/')} 不符`);
                }
            }
            seen[id] = { round: round, rem: rem, perm: b.permanent === true };
        }
        if (summaryN === 0) return 'skip';
        if (fails.length > 0) return { fail: true, msg: `buff时长递减与到期清理：${fails[0].slice('buff时长递减与到期清理：'.length)}（共 ${fails.length} 条）` };
        return 'pass';
    }
};
export function selftest() {
    const mk = (remaining) => ({ facts: [
        { factType: FACT_TYPES.ROUND_START, data: { round: 1 } },
        { factType: FACT_TYPES.BUFF_SUMMARY, data: { buff: { key: 'holyFire', name: '圣火不熄', permanent: true, remaining } } }
    ] });
    const failCase = rule227.test(mk(undefined), []);
    const passCase = rule227.test(mk(4), []);
    const ok = !!(failCase && failCase.fail === true && passCase === 'pass');
    console.log((ok ? '✅' : '❌') + ' 9078 --selftest 2/2 PASS（holyFire 摘要缺 remaining 判红 / 有数字 remaining 放行）');
    return ok;
}
if (process.argv.includes('--selftest')) process.exit(selftest() ? 0 : 1);
