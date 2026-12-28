export const VER = 'tests/health-rules/9080-buff-permanent.js V1.0.0';
import { FACT_TYPES, CAMP_TYPES } from '../../infra/106-battle-enums.js';
import { CONFIG } from '../../core/201-config-5v5.js';
const MAX_R = () => (typeof CONFIG.MAX_ROUND === 'number' ? CONFIG.MAX_ROUND : 35);
export const rule229 = {
    group: 'buff生命周期',
    name: '妹永久海克斯整局不消失(回放建模)',
    test: function (ctx) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        let round = 0;
        let afterRoundEnd = false;   // 回合结束符之后 = 回放器补发摘要的位置
        const rounds = {};     // camp|key -> Set(round)
        const permanent = {};  // camp|key -> true（出现过后补发的永久副本）
        const fails = [];
        let permanentN = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || typeof f !== 'object') continue;
            if (f.factType === FACT_TYPES.ROUND_START) {
                round = (f.data && typeof f.data.round === 'number') ? f.data.round : round + 1;
                afterRoundEnd = false;
                continue;
            }
            if (f.factType === FACT_TYPES.ROUND_END) { afterRoundEnd = true; continue; }
            if (f.factType !== FACT_TYPES.BUFF_SUMMARY) continue;
            const b = f.data && f.data.buff;
            if (!b || typeof b.key !== 'string' || b.key === '') continue;
            const camp = b.target || CAMP_TYPES.ALLY;
            const id = camp + '|' + b.key;
            if (!rounds[id]) rounds[id] = new Set();
            rounds[id].add(round);
            if (b.permanent !== true || !afterRoundEnd) continue;
            permanentN++;
            permanent[id] = true;
            if (camp !== CAMP_TYPES.ALLY) fails.push(`妹永久海克斯：${b.key} 永久副本挂到 ${camp}（真路径只给明教妹）`);
            if (b.remaining !== MAX_R()) fails.push(`妹永久海克斯：${b.key} 永久副本剩余=${String(b.remaining)}，应恒为 MAX_ROUND(${MAX_R()})`);
        }
        if (permanentN === 0) return 'skip';
        for (const id in permanent) {
            const set = rounds[id];
            const arr = [...set].sort((a, b) => a - b);
            for (let r = arr[0]; r <= arr[arr.length - 1]; r++) {
                if (!set.has(r)) {
                    fails.push(`妹永久海克斯：${id} 第${r}回合没有任何摘要（永久副本中途消失）`);
                    if (fails.length >= 6) break;
                }
            }
        }
        if (fails.length) return { fail: true, msg: `妹永久海克斯整局不消失：${fails[0]}（共 ${fails.length} 条）` };
        return 'pass';
    }
};
