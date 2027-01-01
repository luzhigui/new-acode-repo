export const VER = 'tests/health-rules/9175-wipe-must-end.js V1.1.9';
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
        const defections = [];   // 掌门傀儡策反改阵营：记录原阵营与下标，区分「被打光」与「最后一人被策反走」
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
            } else if (f.factType === FACT_TYPES.SKILL_ANNOUNCE
                && typeof d.note === 'string'
                && d.note.indexOf('掌门傀儡') !== -1 && d.note.indexOf('被策反为傀儡') !== -1
                && (d.camp === CAMP_TYPES.ALLY || d.camp === CAMP_TYPES.ENEMY)) {
                const newCamp = d.camp;
                const oldCamp = newCamp === CAMP_TYPES.ALLY ? CAMP_TYPES.ENEMY : CAMP_TYPES.ALLY;
                defections.push({ idx: i, from: oldCamp });
            }
        }
        if (!sawRoundStart) return 'skip';   // 非战斗日志
        const deadSides = [CAMP_TYPES.ALLY, CAMP_TYPES.ENEMY].filter(c => {
            if (campAlive[c] !== 0) return false;
            const ld = lastDeath[c];
            // V1.1.8：最后一名成员被掌门傀儡策反到敌方后终局原阵营存活数也为 0，不是「团灭」；
            //   只有死亡之后再无本阵营策反换边，才按团灭后继续判定。
            if (ld && defections.some(df => df.from === c && df.idx > ld.idx)) return false;
            return true;
        });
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
                        + '，区间序列 ' + fs.slice(ld.idx, i + 1).map(x => x && x.factType).join('>')
                };
            }
            // V1.1.6：BUFF_SUMMARY 只是回合开始「当前生效词条播报」（render/411），不是选 Buff 弹窗。
            //   实测区间 unitDeath>skillAnnounce[癫]>buffSummary 且同回合无 ROUND_START：死亡发生在回合开始的词条/DOT 结算里，
            //   播报紧接其后属同一回合收尾；真正的「团灭后继续」由下一回合 ROUND_START 或本阵营再行动捕获。
            if (f.factType === FACT_TYPES.BUFF_SUMMARY) continue;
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

export function selftest() {
    const A = [{ uid: 'a', alive: false }];
    const E = [{ uid: 'e', alive: true }];
    const base = [
        { factType: FACT_TYPES.ROUND_START, data: { round: 22 } },
        { factType: FACT_TYPES.UNIT_DEATH, data: { uid: 'a', name: 'A', camp: CAMP_TYPES.ALLY } },
        { factType: FACT_TYPES.ROUND_END, data: { round: 22 } }
    ];
    const lateDefect = { factType: FACT_TYPES.SKILL_ANNOUNCE, data: { skillName: '免疫斩杀', camp: CAMP_TYPES.ENEMY, note: '🪆 掌门傀儡：A 被策反为傀儡（3 回合后消散）' } };
    const r1 = rule333.test(null, [], [], [], A, E, [...base, lateDefect, { factType: FACT_TYPES.ROUND_START, data: { round: 23 } }]);
    const r2 = rule333.test(null, [], [], [], A, E, [...base, { factType: FACT_TYPES.ROUND_START, data: { round: 23 } }]);
    const earlyDefect = rule333.test(null, [], [], [], A, E, [
        base[0], lateDefect, base[1], base[2], { factType: FACT_TYPES.ROUND_START, data: { round: 23 } }
    ]);
    const ok1 = r1 === 'skip' || (r1 && r1.fail === false);
    const ok2 = r2 && r2.fail === true;
    const ok3 = earlyDefect && earlyDefect.fail === true;
    if (!ok1 || !ok2 || !ok3) {
        console.error('❌ 9175 --selftest 失败', JSON.stringify({ r1, r2, earlyDefect }));
        process.exit(1);
    }
    console.log('✅ 9175 --selftest 3/3 PASS（死后策反换边豁免 / 真团灭仍红 / 策反前真团灭仍红）');
}
if (process.argv.includes('--selftest')) selftest();
