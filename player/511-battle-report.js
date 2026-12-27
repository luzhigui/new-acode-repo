// V6.2.2 | 2026-12-27 平局也生成战报数据（buildBattleReportData 放行 平局）
// 预估字节数：约 6.6 KB（6792 字节）
import { isDeadFlag } from '../core/218-state-keys.js';
export const VER = 'player/511-battle-report.js V6.2.2';

import { GlobalStore } from '../infra/104-global-store.js';
import { CONFIG } from '../core/201-config-5v5.js';
import { getBattleRng } from '../core/214-battle-shared.js';
import { renderVictoryLine, showScoreFloat } from './510-renderer.js';

// 召唤单位补行：战报名单原先只映射开局 snapshot 两队，谢逊召唤出来的幼狮/雄狮/母狮
//   压根不在 snapshot 里，输出与承伤全被丢掉。此处把「结束态队伍里 uid 不在 snapshot」的单位
//   （即召唤物）原样补到队尾，统计字段直接取结束态单位自身的记账。
function collectSummons(finalState, snapshotList) {
    const known = new Set((snapshotList || []).map(u => u.uid));
    return (finalState || [])
        .filter(u => u && !known.has(u.uid))
        .map(u => ({ ...u, _isDead: !!(u.state && isDeadFlag(u)) }));
}

// 构建战报数据（纯函数）
export function buildBattleReportData(finalStep, snapshot, winner) {
    if (winner !== '明教' && winner !== '六大派' && winner !== '平局') return null;
    const finalAllyState = finalStep ? finalStep.ally : [];
    const finalEnemyState = finalStep ? finalStep.enemy : [];
    const allyMap = new Map(finalAllyState.map(u => [u.uid, u]));
    const enemyMap = new Map(finalEnemyState.map(u => [u.uid, u]));
    const reportAllies = (snapshot.ally || []).map(u => {
        const final = allyMap.get(u.uid);
        return final ? { ...u, hp: final.hp, maxHp: final.maxHp, alive: final.alive, pos: final.pos, dmgDealt: final.dmgDealt, dmgTaken: final.dmgTaken, healDone: final.healDone, reboundDone: final.reboundDone, leechDone: final.leechDone, dodgeCount: final.dodgeCount, critCount: final.critCount, survivedRounds: final.survivedRounds, _isDead: isDeadFlag(final) } : { ...u, alive: false, _isDead: true };
    });
    const reportEnemies = (snapshot.enemy || []).map(u => {
        const final = enemyMap.get(u.uid);
        return final ? { ...u, hp: final.hp, maxHp: final.maxHp, alive: final.alive, pos: final.pos, dmgDealt: final.dmgDealt, dmgTaken: final.dmgTaken, healDone: final.healDone, reboundDone: final.reboundDone, leechDone: final.leechDone, dodgeCount: final.dodgeCount, critCount: final.critCount, survivedRounds: final.survivedRounds, _isDead: isDeadFlag(final) } : { ...u, alive: false, _isDead: true };
    });
    return { winner, ally: reportAllies.concat(collectSummons(finalAllyState, snapshot.ally)), enemy: reportEnemies.concat(collectSummons(finalEnemyState, snapshot.enemy)) };
}

// 积分结算（纯函数）
export function computeVoteResult(winner, voteChoice, battleHasZhang, currentScore) {
    if (!voteChoice || voteChoice === 'skip' || winner === '平局') {
        return { earnPoints: 0, newScore: currentScore, voteMsg: null, isCorrect: false, shouldPersist: false };
    }
    const isCorrect = voteChoice === winner;
    const earnPoints = isCorrect ? (battleHasZhang ? 3 : 2) : -1;
    const newScore = currentScore + earnPoints;
    
    // localStorage 保护：写入前读取旧值，异常下降超过 50 分拒绝写入
    let shouldPersist = true;
    try {
        const oldScoreStr = localStorage.getItem('ming_vote_score_5v5_test');
        const oldScore = oldScoreStr ? parseInt(oldScoreStr, 10) : 0;
        if (oldScore !== 0 && newScore < oldScore && (oldScore - newScore) > 50) {
            shouldPersist = false;
            console.error(`🚨 阻止可疑积分覆盖：${oldScore} → ${newScore}，下降幅度过大，已忽略写入`, '\n调用栈:', new Error().stack);
        }
    } catch (e) {
        shouldPersist = true;
    }
    
    const voteMsg = isCorrect
        ? `<span class="green">📊 你猜了${voteChoice}，正确！+${earnPoints}分！ 当前积分：${newScore}</span>`
        : `<span class="red">📊 你猜了${voteChoice}，错误！-1分！当前积分：${newScore}</span>`;
    return { earnPoints, newScore, voteMsg, isCorrect, shouldPersist };
}

// 通关奖励（圣火令/宝箱）
export function grantClearRewards(winner, currentStage) {
    if (winner !== '明教' || !currentStage) return;
    const rng = getBattleRng();
    const stage = currentStage;
    // 掉率收口：killRate 改引 CONFIG.TOKEN_DROP_RATES（与 core/212 局内击杀掉落同源单表）。
    //   值不变：1.5→7 递增、第7关 7%（10-02 定案口径），此前手写数组与 core/201 两张表各自修越界、方向相反
    const killRate = CONFIG.TOKEN_DROP_RATES[stage] / 100;
    const clearRate = stage === 5 ? killRate * 6 : killRate * 5;
    if (rng.next() < clearRate) {
        const currentToken = GlobalStore.get('holyToken') || 0;
        GlobalStore.set('holyToken', currentToken + 1);
        localStorage.setItem('ming_holy_token_5v5_test', String(currentToken + 1));
        renderVictoryLine(`<span class="gold">🔥 通关奖励：获得1枚圣火令！当前总数：${currentToken + 1}</span><br>`);
    }
    // 掉率单表（content/001 dropRates -> core/201 CONFIG）：旧版这里写死 1/100，
    //   商店页文案却写「第 1 关 3% → 第 7 关 9%、首通 +5%」，玩家期望与实际差一个数量级。
    //   首通加成需要「该关是否已通关过」的存档位：旧版全库没有这个实现（known-transfers 同条）。
    const CHEST_CLEARED_KEY = 'ming_cleared_stages_5v5_test';
    let clearedStages = [];
    try {
        const raw = localStorage.getItem(CHEST_CLEARED_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        clearedStages = Array.isArray(parsed) ? parsed : [];
    } catch (e) { clearedStages = []; }
    const isFirstClear = !clearedStages.includes(stage);
    if (isFirstClear) {
        // 先记账再掷骰：写盘失败最多少一次 +5%，不会每次都当首通白送
        try { localStorage.setItem(CHEST_CLEARED_KEY, JSON.stringify(clearedStages.concat([stage]))); } catch (e) {}
    }
    const chestBasePct = (Array.isArray(CONFIG.CHEST_CLEAR_RATES) ? (CONFIG.CHEST_CLEAR_RATES[stage] || 0) : 0);
    const chestPct = chestBasePct + (isFirstClear ? (CONFIG.CHEST_FIRST_CLEAR_BONUS || 0) : 0);
    const chestClearRate = chestPct / 100;
    if (rng.next() < chestClearRate) {
        let chests = parseInt(localStorage.getItem('ming_chest_count') || '0');
        chests++;
        localStorage.setItem('ming_chest_count', String(chests));
        GlobalStore.set('chestCount', chests);
        renderVictoryLine(`<span class="gold">🎁 通关宝箱：获得1个宝箱！当前总数：${chests}</span><br>`);
    }
}