export const VER = 'tests/health-rules/9131-battle-end-race.js V1.1.0';
import { FACT_TYPES, CAMP_TYPES } from '../../infra/106-battle-enums.js';
const SIDE_CN = { [CAMP_TYPES.ALLY]: '我方', [CAMP_TYPES.ENEMY]: '敌方' };
export const rule284 = {
    group: '行动与目标回归',
    name: '终局全链与复活判死竞争(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = (facts && facts.length) ? facts : ((ctx && ctx.facts) || []);
        if (!fs.length) return 'skip';
        const finalAlive = new Map();                       // uid -> 终局 alive
        const campAlive = { [CAMP_TYPES.ALLY]: 0, [CAMP_TYPES.ENEMY]: 0 };
        for (const u of (afterA || [])) if (u && u.uid != null) { finalAlive.set(u.uid, !!u.alive); if (u.alive) campAlive[CAMP_TYPES.ALLY]++; }
        for (const u of (afterE || [])) if (u && u.uid != null) { finalAlive.set(u.uid, !!u.alive); if (u.alive) campAlive[CAMP_TYPES.ENEMY]++; }
        const lastDeathByCamp = new Map();                  // camp -> 最后一条 UNIT_DEATH 下标
        const lastDeath = new Map();                        // uid -> 最后一次死亡下标
        const lastRevive = new Map();                       // uid -> 最后一次复活公告下标
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (f.factType === FACT_TYPES.UNIT_DEATH) {
                if (d.uid != null) lastDeath.set(d.uid, i);
                if (d.camp) lastDeathByCamp.set(d.camp, i);
            } else if (f.factType === FACT_TYPES.SKILL_ANNOUNCE) {
                if (d.skillName === '圣火不熄' && d.unitUid != null) lastRevive.set(d.unitUid, i);
            }
        }
        const errs = [];
        for (const camp of [CAMP_TYPES.ALLY, CAMP_TYPES.ENEMY]) {
            if (campAlive[camp] !== 0) continue;
            const di = lastDeathByCamp.get(camp);
            if (di == null) continue;
            for (let i = di + 1; i < fs.length; i++) {
                const f = fs[i];
                if (!f || f.factType !== FACT_TYPES.ATTACK) continue;
                const a = f.data && f.data.attacker;
                if (a && a.camp === camp) {
                    errs.push(`终局0活后仍出手：${SIDE_CN[camp]} 单位 ${a.name || a.uid} 在最后死亡@${di} 之后仍出手@${i}`);
                    break;
                }
            }
        }
        for (const [uid, ri] of lastRevive) {
            const di = lastDeath.get(uid);
            if (di != null && di > ri) continue;
            if (finalAlive.has(uid) && finalAlive.get(uid) === false) {
                errs.push(`复活后被终局覆盖：uid ${uid} 最后一次复活@${ri} 之后无死亡，终局却仍阵亡（复活被覆盖/落位失败）`);
            }
        }
        if (errs.length) {
            for (const camp of [CAMP_TYPES.ALLY, CAMP_TYPES.ENEMY]) {
                const hit = errs.find(e => e.startsWith(`终局0活后仍出手：${SIDE_CN[camp]} `));
                if (hit) return { fail: true, msg: '终局0活后仍出手：' + hit.slice('终局0活后仍出手：'.length) };
            }
            for (const e of errs) {
                if (e.startsWith('复活后被终局覆盖：uid ')) return { fail: true, msg: '复活后被终局覆盖：' + e.slice('复活后被终局覆盖：'.length) };
            }
            return { fail: true, msg: '未识别病因：' + errs.slice(0, 4).join('；') };
        }
        return {
            fail: false,
            msg: '终局全链一致：0 活一侧无后续出手，复活公告全部活到终局（终局存活 我方 ' + campAlive[CAMP_TYPES.ALLY] + ' / 敌方 ' + campAlive[CAMP_TYPES.ENEMY] + '）'
        };
    }
};
