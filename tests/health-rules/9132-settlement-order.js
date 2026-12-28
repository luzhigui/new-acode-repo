export const VER = 'tests/health-rules/9132-settlement-order.js V1.0.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
const FRAME_BOUNDARY = new Set([
    FACT_TYPES.ATTACK,
    FACT_TYPES.ROUND_START,
    FACT_TYPES.ROUND_END
]);
export const rule285 = {
    group: '行动与目标回归',
    name: '帧内结算链顺序(死亡→复活→反弹→再生)(回归)',
    test: function (ctx) {
        const fs = (ctx && Array.isArray(ctx.facts)) ? ctx.facts : [];
        if (!fs.length) return 'skip';
        const dead = new Map();        // uid -> 死亡下标（未复活）
        let frameDeaths = new Map();   // uid -> 本帧死亡下标
        let frameHasDeath = false;
        const errs = [];
        let regenN = 0, reboundN = 0;
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (FRAME_BOUNDARY.has(f.factType)) {
                frameDeaths = new Map();
                frameHasDeath = false;
                if (f.factType === FACT_TYPES.ATTACK) continue;
            }
            if (f.factType === FACT_TYPES.UNIT_DEATH) {
                if (d.uid != null) {
                    dead.set(d.uid, i);
                    frameDeaths.set(d.uid, i);
                    frameHasDeath = true;
                }
                continue;
            }
            if (f.factType === FACT_TYPES.SKILL_ANNOUNCE) {
                if (d.skillName === '圣火不熄' && d.unitUid != null) {
                    const fd = frameDeaths.get(d.unitUid);
                    if (fd != null && fd > i) {
                        errs.push(`复活公告早于同帧死亡：${d.unitName || d.unitUid} 复活公告@${i} 早于同帧死亡@${fd}`);
                    }
                    dead.delete(d.unitUid);
                }
                continue;
            }
            if (f.factType === FACT_TYPES.DISCIPLE_REBOUND) {
                reboundN++;
                const uid = d.unitUid;
                if (uid != null) {
                    const di = dead.get(uid);
                    if (di != null) {
                        errs.push(`已死亡仍被结算反弹：${d.unitName || uid} 已死亡@${di}，仍在@${i} 被结算反弹 ${d.rebound}`);
                        if (errs.length >= 4) break;
                    }
                }
                continue;
            }
            if (f.factType === FACT_TYPES.FLYER_REGEN) {
                regenN++;
                const uid = d.unitUid;
                if (!frameHasDeath) {
                    errs.push(`再生之前本帧无死亡登记：再生@${i} 之前本帧没有任何死亡登记（顺序漂移）`);
                }
                if (uid != null && dead.has(uid)) {
                    errs.push(`再生目标已死未复活：再生@${i} 的目标 ${uid} 处于已死未复活状态（回血给尸体）`);
                }
                if (errs.length >= 4) break;
            }
        }
        if (regenN === 0 && reboundN === 0) return 'skip';
        if (errs.length) return { fail: true, msg: errs.join('；') };
        return { fail: false, msg: '帧内顺序成立：再生 ' + regenN + ' 条、反弹 ' + reboundN + ' 条，无死亡/复活/反弹漂移' };
    }
};
