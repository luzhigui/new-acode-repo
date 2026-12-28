export const VER = 'tests/health-rules/9110-summon-uid-trace.js V1.0.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const rule259 = {
    group: '召唤物生命周期',
    name: '召唤物 uid 唯一与落点合法(回归)',
    test: function (ctx) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        let round = 0;
        const fails = [];
        const summons = [];
        const seen = new Set();
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f) continue;
            if (f.factType === FACT_TYPES.ROUND_START) {
                round = (f.data && typeof f.data.round === 'number') ? f.data.round : round + 1;
                continue;
            }
            if (f.factType !== FACT_TYPES.SUMMON_UNIT) continue;
            const d = f.data || {};
            const uid = d.summonUid;
            summons.push({ i: i, uid: uid, name: d.summonName, pos: d.pos });
            if (typeof uid !== 'string' || uid === '') {
                fails.push(`第${round}回合召唤「${d.summonName || '?'}」缺 summonUid`);
            } else if (seen.has(uid)) {
                fails.push(`第${round}回合召唤 uid 重复：${uid}（${d.summonName || '?'}）`);
            } else {
                seen.add(uid);
            }
            if (!(typeof d.pos === 'number' && Number.isInteger(d.pos) && d.pos >= 1 && d.pos <= 9)) {
                fails.push(`召唤「${d.summonName || '?'}」落点 pos=${String(d.pos)}（合法 1~9 整数）`);
            }
            if (typeof d.summonName !== 'string' || d.summonName === '') {
                fails.push(`召唤 fact 缺 summonName（uid=${String(uid)}，渲染与统计都读它）`);
            }
        }
        if (summons.length === 0) return 'skip';
        const containsUid = (o, uid, depth) => {
            if (depth > 4 || o == null) return false;
            if (typeof o === 'string') return o === uid;
            if (Array.isArray(o)) return o.some(x => containsUid(x, uid, depth + 1));
            if (typeof o === 'object') {
                for (const k in o) if (containsUid(o[k], uid, depth + 1)) return true;
            }
            return false;
        };
        let neverRef = 0;
        for (const s of summons) {
            if (typeof s.uid !== 'string' || s.uid === '') continue;
            let ref = false;
            for (let i = s.i + 1; i < facts.length && !ref; i++) {
                if (containsUid(facts[i] ? facts[i].data : null, s.uid, 0)) ref = true;
            }
            if (!ref) neverRef++;
        }
        const observe = `召唤 ${summons.length} 只，其中 ${neverRef} 只此后事实流零出现（战报里只有召唤那一行）`;
        if (fails.length) return { fail: true, msg: fails.slice(0, 3).join('；') };
        return { fail: false, observe: observe };
    }
};
