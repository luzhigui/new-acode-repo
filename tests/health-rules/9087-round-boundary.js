// tests/health-rules/9087-round-boundary.js
// 体检规则：回合末结算链的位置与跨回合衔接（原始 fact 视角）
//
// 为什么再补一条（与 131/181 的分工）：
//   131 读的是**渲染文本**（"第N回合结束"）判重复，181 判**序号连续 + 开始/结束配对**；
//   两者都不管结束符在回合内的位置、也不管两个回合之间夹没夹东西。回合结算（finalizeRoundEnd）一旦
//   漏到最后一条之前，就会出现「结束符之后还有伤害行」的错账，渲染文本上看不出来。
//   140 场实测：roundEnd 全部是本回合最后一条引擎 fact（0 例越位）、结束符与下一 roundStart 之间 0 条引擎 fact。
//
// 判据（全部 0 误报）：
//   ① 同一回合内 roundEnd 最多一条（原始 fact 视角，不依赖渲染文案）；
//   ② roundEnd 必须是本回合最后一条**引擎** fact（回合结算全跑完才落结束符）；
//   ③ roundEnd 之后若还有 fact，只能是下一回合的 roundStart；两回合之间不许夹任何结算/行动行。
//   ④（V1.1.0）回合号上界：roundStart / roundEnd 的 round 必须 1..MAX_ROUND 的正整数，
//      且到达封顶回合后不许再开新回合 —— 181 只判序号连续，回合推进一旦写错（自增溢出、判胜后没退出）
//      会出现「第 36 回合」而 181 照样绿。
// ★ 豁免（roundEnd 之后合法的尾随 fact）：
//   ① BUFF_SUMMARY：回放器 V6.13.0 的 appendPermanentSummaries 会把妹妹 _permanentBuffs
//      每回合补一条摘要挂在回合末尾（rules-replay.mjs L340-368），这是回放侧建模、不是引擎行为；
//      实测 9 场在 roundEnd 之后各有 1 条该摘要，不豁免会整批误报。
//   ②（V1.2.0 第332轮）回合末结算族：core/210 finalizeRound() 的真实顺序是
//      `pushFact(ROUND_END)` → `flushBattleEvents()`（L914→L916）。背水一战/成长类词条在
//      ON_ROUND_END 里声明，经 eventBuffer 在 ROUND_END **之后** flush 出 LAST_STAND_APPLY /
//      STAT_CHANGE_APPLY / SKILL_ANNOUNCE。规则 V1.1.0 注释说「140 场 0 例越位」是旧引擎顺序，
//      现浏览器/回放实测每场都有该结算链（seed=6 s2 第7/8回合、seed=8 s2 第4回合等）。
//      这三类是回合结算声明、不是出手，豁免它们不改判据本质；出手类（ATTACK/MISS/DODGE/
//      IMMUNE/PASS）仍判越位，真「结束符后还在打」照样红。
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { CONFIG } from '../../core/201-config-5v5-test.js';

const HARNESS_TAIL = FACT_TYPES.BUFF_SUMMARY;
const TURN_TYPES = [FACT_TYPES.ATTACK, FACT_TYPES.MISS, FACT_TYPES.DODGE, FACT_TYPES.IMMUNE, FACT_TYPES.PASS];
// 回合末结算声明族：ROUND_END 后由 flushBattleEvents 合法落盘，不算结束符越位
const ROUND_END_SETTLEMENT = [FACT_TYPES.LAST_STAND_APPLY, FACT_TYPES.STAT_CHANGE_APPLY, FACT_TYPES.SKILL_ANNOUNCE];
const MAX_ROUND = (typeof CONFIG.MAX_ROUND === 'number' ? CONFIG.MAX_ROUND : 35);
export const VER = 'tests/health-rules/9087-round-boundary.js V1.2.0';

export const rule236 = {
    group: '行动与目标回归',
    name: '回合末结算链与边界衔接(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        if (!fs.length) return 'skip';

        const starts = [];
        for (let i = 0; i < fs.length; i++) {
            if (fs[i] && fs[i].factType === FACT_TYPES.ROUND_START) starts.push(i);
        }
        if (!starts.length) return 'skip';

        const errs = [];
        let ends = 0;

        // ④ 回合号上界与封顶
        let cappedStart = -1;
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || (f.factType !== FACT_TYPES.ROUND_START && f.factType !== FACT_TYPES.ROUND_END)) continue;
            const r = f.data && f.data.round;
            if (!(typeof r === 'number' && isFinite(r) && r >= 1 && Math.floor(r) === r)) {
                errs.push(f.factType + '@' + i + ' 的 round 非法：' + r);
                continue;
            }
            if (r > MAX_ROUND) errs.push('第' + r + '回合超过 MAX_ROUND=' + MAX_ROUND + '（回合推进失控）');
            if (f.factType === FACT_TYPES.ROUND_START) {
                if (cappedStart >= 0 && r !== cappedStart) {
                    errs.push('已到封顶回合第' + cappedStart + '回合，之后又开始了第' + r + '回合');
                }
                if (r === MAX_ROUND) cappedStart = r;
            }
        }

        for (let k = 0; k < starts.length; k++) {
            const from = starts[k];
            const to = (k + 1 < starts.length) ? starts[k + 1] : fs.length;
            const round = (fs[from].data && typeof fs[from].data.round === 'number') ? fs[from].data.round : k + 1;

            const endIdx = [];
            for (let i = from; i < to; i++) {
                if (fs[i] && fs[i].factType === FACT_TYPES.ROUND_END) endIdx.push(i);
            }
            if (endIdx.length === 0) continue;      // 最后一回合允许没有结束符（胜负中途判出，见 181）
            ends++;
            if (endIdx.length > 1) {
                errs.push('第' + round + '回合出现 ' + endIdx.length + ' 条回合结束符（@' + endIdx.join(',') + '）');
            }
            const lastEnd = endIdx[endIdx.length - 1];
            const isLastRound = (k === starts.length - 1);
            // ② 结束符之后只允许回放侧补发的永久摘要（非摘要 = 结束符越位或回合间夹层，同一处只报一次）
            for (let i = lastEnd + 1; i < to; i++) {
                const t = fs[i] && fs[i].factType;
                if (t === FACT_TYPES.ROUND_START) break;
                if (t === HARNESS_TAIL) continue;
                // V1.2.0：回合末结算声明族（背水/成长/报幕）由 flushBattleEvents 在 ROUND_END 后合法落盘
                if (ROUND_END_SETTLEMENT.indexOf(t) >= 0) continue;
                // 终局段：清场/收尾事实合法（出手类仍判越位，见 round-order-check 的终局段判据）
                if (isLastRound && TURN_TYPES.indexOf(t) < 0) continue;
                errs.push('第' + round + '回合的结束符不是最后一条：@' + lastEnd + ' 之后还有 ' + t + '@' + i);
                break;
            }
        }

        if (errs.length) {
            return { fail: true, msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '') };
        }
        return { fail: false, msg: '回合末边界成立：检查 ' + starts.length + ' 个回合、' + ends + ' 条结束符，全部落在本回合末尾且与下回合无缝衔接' };
    }
};
