export const VER = 'tests/health-rules/9170-d6-summon-death-exit.js V1.0.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const rule328 = {
    group: '召唤契约',
    name: '召唤物阵亡单一出口对账(回归)',
    test: function (ctx) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        const summonNames = new Map();   // uid -> name（召唤物）
        const horseNames = new Map();    // uid -> name（拒马）
        for (const f of facts) {
            const d = (f && f.data) || {};
            if (!f) continue;
            if (f.factType === FACT_TYPES.SUMMON_UNIT && typeof d.summonUid === 'string' && d.summonUid !== '') {
                summonNames.set(d.summonUid, d.summonName || '召唤物');
            } else if ((f.factType === FACT_TYPES.HORSE_SUMMON || f.factType === FACT_TYPES.XIAO_ZHAO_HORSE)
                && typeof d.horseUid === 'string' && d.horseUid !== '') {
                horseNames.set(d.horseUid, d.horseName || '拒马');
            }
        }
        if (summonNames.size === 0 && horseNames.size === 0) return 'skip';
        const watched = new Map([...horseNames, ...summonNames]);
        const killAt = new Map();        // uid -> 第一条「被打死」攻击下标
        const deaths = new Map();        // uid -> [UNIT_DEATH 下标]
        const fails = [];
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f) continue;
            const d = f.data || {};
            if (f.factType === FACT_TYPES.ATTACK) {
                const tgt = d.target && d.target.uid;
                if (typeof tgt === 'string' && watched.has(tgt)
                    && d.dmgResult && d.dmgResult.dead === true && !killAt.has(tgt)) {
                    killAt.set(tgt, i);
                }
                continue;
            }
            if (f.factType === FACT_TYPES.UNIT_DEATH && typeof d.uid === 'string' && watched.has(d.uid)) {
                if (!deaths.has(d.uid)) deaths.set(d.uid, []);
                deaths.get(d.uid).push({ index: i, reason: d.reason || '' });
            }
        }
        let killed = 0, accounted = 0, preAccounted = 0;
        for (const [uid, name] of watched) {
            const list = deaths.get(uid) || [];
            if (killAt.has(uid)) {
                killed++;
                if (list.length === 0) {
                    fails.push(`${name}(${uid}) 被打死后没有 UNIT_DEATH（死亡未走 resolveDeaths 统一出口）`);
                } else {
                    accounted++;
                    if (list.length > 1) fails.push(`${name}(${uid}) UNIT_DEATH 重复落账 ${list.length} 条`);
                }
                if (list.length && list[0].index < killAt.get(uid)) {
                    fails.push(`${name}(${uid}) UNIT_DEATH 早于判死攻击（第二出口提前落账）`);
                }
            } else if (list.length > 1) {
                fails.push(`${name}(${uid}) 未被打死却有多条 UNIT_DEATH（重复落账 ${list.length} 条）`);
            }
            if (list.some(x => x.reason.indexOf('复活前补账') !== -1)) {
                preAccounted++;
                fails.push(`${name}(${uid}) 走了「复活前补账」出口（该出口只服务真角色，召唤物/拒马不该命中）`);
            }
        }
        if (killed === 0 && deaths.size === 0) return 'skip';
        const observe = `召唤/拒马 ${watched.size} 只，被打死 ${killed} 只，UNIT_DEATH 对账 ${accounted} 只，异常出口 ${preAccounted} 只，违规 ${fails.length} 条`;
        if (fails.length) return { fail: true, msg: fails.slice(0, 3).join('；') };
        return { fail: false, observe: observe };
    }
};
