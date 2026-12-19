// V1.1.1 | 2026-12-19 看板 #243：团灭后复活豁免判据改用真实事实 FACT_TYPES.SKILL_ANNOUNCE + reviveTier != null（旧写法 FACT_TYPES.REVIVE 在枚举表里不存在 = undefined，该豁免分支是死代码，复活续战会被误判为「团灭后仍继续」；由 9004 静态快检第四类复明后抓出）。
// tests/health-rules/9175-wipe-must-end.js | 2026-12-06（第 333 轮·存活胜负与结算链域）
// 体检规则：一方团灭后不得继续（进入下一回合 / 继续出手 / 继续弹选 Buff） | 预估字节数：约 5.6 KB
//
// 背景：core/210 V6.4.2 修的是「回合末毒死最后一人仍进下一回合」——ROUND_SETTLED 的毒发/炎爆只挂
//   state._pendingDeath，alive 仍为 true；判胜负只认 alive 就会漏判继续跑。V6.5.0 在每个 phase 收尾
//   补调 resolveDeaths，让死亡当步落地。本规则是那条修复的守门，只看回放侧 fact 流，不碰运行时私有状态。
//
// 判据：
//   ① 终局快照里恰好一方 0 活人（campAlive=0，含召唤物；双活/双灭归 233，不在此判）；
//   ② 取该阵营最后一条 UNIT_DEATH 作为「团灭点」；团灭点之后若再出现
//      ROUND_START / BUFF_SUMMARY / ATTACK / PASS 任一 ⇒ 红
//      （= 团灭后仍进入下一回合、或仍有单位继续出手/弹选 Buff）。
//   · 终局清场（reason「终局清场」）与「复活前补账」也是 UNIT_DEATH；若团灭点恰是收尾记账且其后
//     只有 ROUND_END 之类非流程事实，天然不报（ROUND_END 不在续跑集合里）。
//   · 数据全部来自 facts / afterA / afterE，与 283/284/285 同一取数口径。
// 基线口径：先量再立规 —— 默认样本 0 反例才保持硬判。
export const VER = 'tests/health-rules/9175-wipe-must-end.js V1.1.1';
import { FACT_TYPES, CAMP_TYPES } from '../../infra/106-battle-enums.js';

const SIDE_CN = { [CAMP_TYPES.ALLY]: '我方', [CAMP_TYPES.ENEMY]: '敌方' };

// 团灭点之后仍出现 = 流程没有收场。ROUND_END 是正常收尾，不列入。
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

        // 终局存活数：只认 alive 标记（与 233/235 同口径）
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
        // 双方都活着 = 没团灭；双方都 0 活 = 同归于尽（归 233）
        if (deadSides.length !== 1) return 'skip';

        const camp = deadSides[0];
        const ld = lastDeath[camp];
        if (!ld) return 'skip';   // 该阵营整场无死亡事实（空名单），不判

        for (let i = ld.idx + 1; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;
            // 圣火不熄/复活：团灭后原地复活属合法续战（每局首次阵亡单位复活），不算「团灭后仍继续」
            //   V1.1.1：复活事实是 SKILL_ANNOUNCE + reviveTier（core/204 reviveHolyFireUnit 发射），枚举无 REVIVE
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
                    msg: '团灭后仍继续：' + SIDE_CN[camp] + ' 团灭（最后死亡@' + ld.idx + '）之后仍弹选 Buff'
                        + '（buffSummary@' + i + '）'
                };
            }
            if (f.factType === FACT_TYPES.ATTACK) {
                const a = d.attacker;
                return {
                    fail: true,
                    msg: '团灭后仍继续：' + SIDE_CN[camp] + ' 团灭（最后死亡@' + ld.idx + '）之后仍有单位出手'
                        + '（' + ((a && (a.name || a.uid)) || '?') + '@' + i + '）'
                };
            }
            if (f.factType === FACT_TYPES.PASS) {
                const un = d.unit;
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
