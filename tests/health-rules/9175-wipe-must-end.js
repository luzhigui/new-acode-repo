export const VER = 'tests/health-rules/9175-wipe-must-end.js V1.1.5';
import { FACT_TYPES, CAMP_TYPES } from '../../infra/106-battle-enums.js';
const SIDE_CN = { [CAMP_TYPES.ALLY]: '我方', [CAMP_TYPES.ENEMY]: '敌方' };
const CONTINUE_TYPES = new Set([
    FACT_TYPES.ROUND_START,
    FACT_TYPES.BUFF_SUMMARY,
    FACT_TYPES.ATTACK,
    FACT_TYPES.PASS
]);
export const rule333 = {
    group: '行动与目标回归',
    name: '团灭后不得继续(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = (facts && facts.length) ? facts : ((ctx && ctx.facts) || []);
        if (!fs.length) return 'skip';
        if (!Array.isArray(afterA) || !Array.isArray(afterE)) return 'skip';
        const campAlive = { [CAMP_TYPES.ALLY]: 0, [CAMP_TYPES.ENEMY]: 0 };
        for (const u of afterA) if (u && u.alive) campAlive[CAMP_TYPES.ALLY]++;
        for (const u of afterE) if (u && u.alive) campAlive[CAMP_TYPES.ENEMY]++;
        let round = 0;
        let sawRoundStart = false;
        const lastDeath = { [CAMP_TYPES.ALLY]: null, [CAMP_TYPES.ENEMY]: null };
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (f.factType === FACT_TYPES.ROUND_START) {
                round = (typeof d.round === 'number') ? d.round : round + 1;
                sawRoundStart = true;
            } else if (f.factType === FACT_TYPES.UNIT_DEATH) {
                const c = d.camp;
                if (c === CAMP_TYPES.ALLY || c === CAMP_TYPES.ENEMY) {
                    lastDeath[c] = { idx: i, round, uid: d.uid, name: d.name, reason: d.reason || '' };
                }
            }
        }
        if (!sawRoundStart) return 'skip';   // 非战斗日志
        const deadSides = [CAMP_TYPES.ALLY, CAMP_TYPES.ENEMY].filter(c => campAlive[c] === 0);
        if (deadSides.length !== 1) return 'skip';
        const camp = deadSides[0];
        const ld = lastDeath[camp];
        if (!ld) return 'skip';   // 该阵营整场无死亡事实（空名单），不判
        for (let i = ld.idx + 1; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;
            if (f.factType === FACT_TYPES.SKILL_ANNOUNCE && (f.data || {}).reviveTier != null
                && (f.data || {}).camp === camp) return 'skip';
            if (!CONTINUE_TYPES.has(f.factType)) continue;
            const d = f.data || {};
            if (f.factType === FACT_TYPES.ROUND_START) {
                const r = (typeof d.round === 'number') ? d.round : '?';
                return {
                    fail: true,
                    msg: '团灭后仍继续：' + SIDE_CN[camp] + ' 第 ' + ld.round + ' 回合已团灭（最后死亡 uid '
                        + (ld.uid != null ? ld.uid : '?') + ' @' + ld.idx + '），之后又进入第 ' + r + ' 回合'
                };
            }
            if (f.factType === FACT_TYPES.BUFF_SUMMARY) {
                return {
                    fail: true,
                    msg: '团灭后仍继续：' + SIDE_CN[camp] + ' 第 ' + ld.round + ' 回合团灭（最后死亡@' + ld.idx
                        + '，原因 ' + (ld.reason || '?') + '）之后仍弹选 Buff（buffSummary@' + i
                        + '，buff=' + ((d.buff && d.buff.key) || '?') + '，存活名单 ' + ((d.allyTeamUids || []).length) + '，区间序列 ' + fs.slice(ld.idx, i + 1).map(x => (x && x.factType) + (x && x.data && x.data.skillName ? '[' + x.data.skillName + ',camp=' + x.data.camp + ',tier=' + x.data.reviveTier + ']' : '')).join('>') + '）'
                };
            }
            if (f.factType === FACT_TYPES.ATTACK) {
                const a = d.attacker;
                // V1.1.2：胜负在回合末统一判定（core/210-battle-round.js:439），另一侧当回合内收尾出手属现行设计，
                // 不算「团灭后继续」；只判被团灭阵营自己继续行动。
                if (a && a.camp && a.camp !== camp) continue;
                return {
                    fail: true,
                    msg: '团灭后仍继续：' + SIDE_CN[camp] + ' 团灭（最后死亡@' + ld.idx + '）之后仍有单位出手'
                        + '（' + ((a && (a.name || a.uid)) || '?') + '@' + i + '）'
                };
            }
            if (f.factType === FACT_TYPES.PASS) {
                const un = d.unit;
                if (un && un.camp && un.camp !== camp) continue;
                return {
                    fail: true,
                    msg: '团灭后仍继续：' + SIDE_CN[camp] + ' 团灭（最后死亡@' + ld.idx + '）之后仍有单位行动'
                        + '（PASS ' + ((un && (un.name || un.uid)) || '?') + '@' + i + '）'
                };
            }
        }
        return {
            fail: false,
            msg: '团灭即收场：' + SIDE_CN[camp] + ' 最后死亡@' + ld.idx + ' 之后无续跑流程'
        };
    }
};
