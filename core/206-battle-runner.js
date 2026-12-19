// core/206-battle-runner.js — 无头整局跑（headless full-battle runner）
// 预估字节数：约 7.0 KB（7195 字节）
// ⚠️⚠️ 三条死守（防止 UI 提前剧透 / 演出错序）——改本文件前先把这三条读完 ⚠️⚠️

export const VER = 'core/206-battle-runner.js V1.4.0';

import { createRoundStepper } from './210-battle-round.js';
import { CONFIG } from './201-config-5v5-test.js';
import { SeededRNG } from '../infra/102-core-utils.js';

// factType 递归采集：ATTACK 组的结算 fact（回血/吸血/溅射……）挂在 data.entries 嵌套层，
//   只扫顶层会让这些机制的「实测产出」恒为 0 条。口径与 tests/_lib/fact-collect.mjs 一致。
function collectFactTypes(log, out, depth = 0) {
    if (!Array.isArray(log) || depth > 8) return out;
    for (const node of log) {
        if (!node || !node.factType) continue;
        out.push(node.factType);
        const d = node.data;
        if (!d) continue;
        if (d.phantomFact) collectFactTypes([d.phantomFact], out, depth + 1);
        const inner = Array.isArray(d.entries) ? d.entries : (Array.isArray(node.entries) ? node.entries : null);
        if (inner) collectFactTypes(inner, out, depth + 1);
    }
    return out;
}

/**
 * 跑完一整局（无头）。
 *
 * @param {Object}   o
 * @param {Unit[]}   o.ally          明教侧初始阵容（内部会 clone，不改原数组）
 * @param {Unit[]}   o.enemy         六大派侧初始阵容（同上）
 * @param {number}   o.seed          随机种子（决定同 seed 同结果）
 * @param {number}   [o.maxRounds]   回合上限，默认 CONFIG.MAX_ROUND=35
 * @param {Array}    [o.initialBuffs] 开局 buff 列表，默认空
 * @param {Function} [o.hexPicker]   每 hexInterval 回合补一个 buff 的回调：(activeBuffs, allySide, rng) => buff|null
 *                                   传 null 表示本局不补海克斯（裸机基线）
 * @param {Function} [o.enemyHexPicker] 双海克斯专用：与 hexPicker 同一时机给敌方补一个：
 *                                   (activeBuffs, enemySide, allySide, rng) => buff|null；传 null = 只有明教带海克斯
 * @param {number}   [o.hexInterval] 补海克斯的间隔，默认 3
 * @param {string}   [o.firstSide]   先手阵营，默认引擎规则（'ally' | 'enemy'）
 * @param {boolean}  [o.collectFacts] 是否收集 factType 序列，默认 false
 * @param {Function} [o.onStep]      每步回调：(step) => void。step 见 core/210 makeStep。
 *                                   给调用方读「本步为止的日志/画面数据」用（如 demo 页扫 group.data.entries 里的文案）。
 *                                   注意：引擎每回合会 eventBus.clearAll()，页面级 eventBus 监听器活不过第一回合，
 *                                   所以「读日志」必须走本回调，不能自己在页面里 eventBus.on。
 * @param {Function} [o.onRoundEnd]  回合结束回调：(ctx) => void，ctx 见下。供调用方记账（如收集选了哪些海克斯）
 * @returns {{ winner:string|null, ally:Unit[], enemy:Unit[], rounds:number, facts:string[], meta:any }}
 *          winner 为 null = 到达回合上限仍未分出胜负
 */
export function runBattle(o) {
    const {
        ally, enemy, seed,
        maxRounds = CONFIG.MAX_ROUND,
        initialBuffs = [],
        hexPicker = null,
        enemyHexPicker = null,
        hexInterval = CONFIG.HEX_INTERVAL,
        firstSide = null,
        collectFacts = false,
        onStep = null,
        onRoundEnd = null
    } = o || {};

    const facts = [];
    const rng = new SeededRNG(seed);

    // 初始状态：引擎的 createRoundStepper 会 clone 一份，这里给的就是"干净起点"
    let state = {
        ally: ally.map(u => u.clone()),
        enemy: enemy.map(u => u.clone()),
        round: 1,
        activeBuffs: initialBuffs.map(b => ({ ...b })),
        allAllies: ally.map(u => u.clone()),
        _rng: rng
    };
    if (firstSide) state._firstSide = firstSide;

    let winner = null;
    let lastStep = null;
    let round = 1;

    for (; round <= maxRounds; round++) {
        const stepper = createRoundStepper(state, { ui: false });
        lastStep = null;
        for (const step of stepper) {
            lastStep = step;
            if (onStep) {
                try { onStep(step); }
                catch (e) { console.error('[06battle-runner] onStep 回调出错:', e); }
            }
            if (collectFacts && step.log) {
                collectFactTypes(step.log, facts);
            }
            if (step.winner) break;
        }
        if (!lastStep) break;
        if (lastStep.winner) { winner = lastStep.winner; break; }

        // 下一回合的起点：引擎回传的 A/B 就是权威
        // 注意：不再手工搬 allAllies —— createRoundStepper 内部已自行与 ally 对齐（实测空操作）
        state.ally = lastStep.ally;
        state.enemy = lastStep.enemy;

        // buff 递减：引擎不递减（core/210 全文无 remaining），递减在消费方——
        // 真游戏 player/503 每回合 remaining-1，此处必须同口径，否则 buff 永不失效。
        // 双海克斯（V1.3.0）：两侧 buff 都要续存。旧版只捞 ally._activeBuffs，
        //   敌方 buff 会在下一回合被引擎整批丢弃（state.activeBuffs 重建时丢掉 B 那一份）。
        state.activeBuffs = [...(lastStep.ally._activeBuffs || []), ...(lastStep.enemy._activeBuffs || [])]
            .filter(b => b && b.remaining > 0)
            .map(b => ({ ...b, remaining: b.remaining - 1 }))
            .filter(b => b.remaining > 0);

        // 补海克斯（可选）：按 hexInterval 间隔，用同一个 rng，保证同 seed 同序列
        let picked = null;
        if (hexInterval > 0 && state.round % hexInterval === 0) {
            if (hexPicker) {
                picked = hexPicker(state.activeBuffs, lastStep.ally, rng);
                if (picked) state.activeBuffs.push(picked);
            }
            // 双海克斯：明教选完后给六大派也选一个（与主游戏 player/503 的 enemyAutoHex 时机一致）
            if (enemyHexPicker) {
                const enemyPicked = enemyHexPicker(state.activeBuffs, lastStep.enemy, lastStep.ally, rng);
                if (enemyPicked) state.activeBuffs.push(enemyPicked);
            }
        }

        if (onRoundEnd) {
            try { onRoundEnd({ round: state.round, lastStep, activeBuffs: state.activeBuffs, picked, rng }); }
            catch (e) { console.error('[06battle-runner] onRoundEnd 回调出错:', e); }
        }

        state.round = round + 1;
    }

    return {
        winner,
        ally: (lastStep && lastStep.ally) || state.ally,
        enemy: (lastStep && lastStep.enemy) || state.enemy,
        // 循环正常跑满 maxRounds 后 round 已自增到 maxRounds+1，不能直接回传；
        // winner 提前 break 时 round 是当前轮次，用 min 兜住两种路径
        rounds: Math.min(round, maxRounds),
        facts,
        meta: { seed, maxRounds, firstSide: firstSide || null }
    };
}