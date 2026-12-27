// player/516-battle-finish.js — 战斗收尾结算（从 player/503 拆出）
// 预估字节数：约 5.8 KB（5835 字节）
// V1.0.1 | 2026-12-27 平局也生成并弹出战报（此前平局分支直接跳过 buildBattleReportData / showBattleReport）
export const VER = 'player/516-battle-finish.js V1.0.1';

import { GlobalStore, getPlayerContext } from '../infra/104-global-store.js';
import { STORE_ACTION_TYPES, FLASH_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { clock } from '../infra/103-clock.js';
import { autoScrollLog, renderSeparator, renderVictoryLine, showScoreFloat } from './510-renderer.js';
import { buildBattleReportData, computeVoteResult, grantClearRewards } from './511-battle-report.js';
import { finishBattleRecording } from './513-battle-export.js';
import { buildCareerRecord, appendCareerRecord } from '../modules/332-career-log.js';
export async function finishBattle(c, finalStep, finalWinner, roundHistory) {
    if (!finalWinner) finalWinner = '平局';
    // 战报导出：收尾定稿（写死胜负/回合数），战报弹窗的「保存战报」从这里取
    finishBattleRecording(finalWinner);
    c.gs = 'GAMEOVER'; c.isPaused = false; c.waitingForNextRound = false; c.isBattleStarting = false;
    GlobalStore.set('fastForwardActive', false);
    GlobalStore.set('gs', 'GAMEOVER');
    GlobalStore.set('restoreSpeed', true);
    c.enableAllButtons();

    let winner = finalWinner;
    grantClearRewards(winner, c.currentStage);
    c.battleResultForInfo = buildBattleReportData(finalStep, c.snapshot, winner);
    if (winner === '明教' || winner === '六大派') {
        renderSeparator();

        const winState = finalStep ? (winner === '明教' ? finalStep.ally : finalStep.enemy) : null;
        let aliveUnits = winState ? winState.filter(u => u.alive) : [];
        if (aliveUnits.length > 0) {
            aliveUnits.forEach(u => { c.store.dispatch({ type: STORE_ACTION_TYPES.SET_FLASH, uid: u.uid, flash: FLASH_TYPES.CHEER }); });
            await clock.wait(800);
            if (c.spawnVictoryEffects) c.spawnVictoryEffects(winner, aliveUnits);
        }
        let winColor = winner === '明教' ? 'blue' : 'orange';
        // 胜利横幅去重：有存活单位时 ui/703 spawnVictoryEffects 已在台词后输出横幅，此处不再重复；
        //   仅当无存活单位（spawnVictoryEffects 未被调用）时兜底输出一行。
        if (c.gs === 'GAMEOVER' && aliveUnits.length === 0) renderVictoryLine(`<span class="gold">🎉🏆 <span class="${winColor}">${winner}</span>获得最终胜利！ 🏆🎉</span><br>`);
        autoScrollLog();
        await clock.wait(6000);
    } else {
        renderSeparator();
        renderVictoryLine('<span class="gray">🤝 平局！积分不变</span><br>');
        autoScrollLog();
        await clock.wait(1200);
    }
    const showBattleReportFn = GlobalStore.getUIHandler('showBattleReport');
    if (showBattleReportFn && c.battleResultForInfo) {
        showBattleReportFn(c.battleResultForInfo);
        if (GlobalStore.get('autoLevel') === 'full-auto') {
            setTimeout(() => {
                const overlay = document.getElementById('battleReportOverlay');
                if (overlay) overlay.remove();
                const float = document.getElementById('battleReportFloat');
                if (float) float.remove();
            }, 3000);
        }
    }

    // 生涯记录：只对单机/房主（有 _careerRounds）写一条摘要；回放/从机跳过
    try {
        if (c._careerRounds && c._careerRounds.length > 0) {
            const rec = buildCareerRecord({
                stage: GlobalStore.get('currentStage'),
                mode: GlobalStore.get('pvpMode') ? 'pvp' : 'single',
                seed: c.snapshot ? c.snapshot._rngSeed : null,
                winner: finalWinner,
                rounds: roundHistory.length,
                hexKeys: (c.activeBuffs || []).filter(b => b && (!b.target || b.target === CAMP_TYPES.ALLY)).map(b => b.key),
                report: c.battleResultForInfo || (finalStep ? { ally: finalStep.ally, enemy: finalStep.enemy } : null),
                roundSummary: c._careerRounds
            });
            appendCareerRecord(rec);
        }
    } catch (e) { /* 生涯记录失败不影响结算 */ }
    c._careerRounds = null;

    let mainCtx = getPlayerContext();
    if (mainCtx && mainCtx.activeBuffs) mainCtx.activeBuffs = [];
    if (mainCtx && mainCtx.updateBuffSlots) mainCtx.updateBuffSlots();
    GlobalStore.set('glowColors', -1);

    const voteChoice = GlobalStore.get('voteChoice');
    const result = computeVoteResult(winner, voteChoice, GlobalStore.get('battleHasZhang'), GlobalStore.get('voteScore'));
    if (result.voteMsg) {
        if (c.gs === 'GAMEOVER') renderVictoryLine(result.voteMsg + '<br>');
    }
    GlobalStore.set('voteScore', result.newScore);
    if (result.earnPoints !== 0) showScoreFloat(result.earnPoints);
    if (result.shouldPersist) {
        localStorage.setItem('ming_vote_score_5v5_test', String(result.newScore));
    }
    GlobalStore.set('voteChoice', null);
    // 历史落库：唯一入口，resetBattleRuntime 清场时一并清掉
    GlobalStore.set('battleHistory', roundHistory);
    c._battleEnded = true;
    c.abortController = null;
    clock.stop();
}

/**
 * 联网对战·从机入口。
 * 从机不跑引擎，只把房主发来的 step 播出来——数据源从「本地 stepper」换成「网络 step」，
 * 播放链路（playStepInterleaved）与收尾（finishBattle）与房主完全共用。
 * 房主侧的回合间操作（选 Buff、小昭飞向）都由房主定，从机只管等下一条 step。
 */

