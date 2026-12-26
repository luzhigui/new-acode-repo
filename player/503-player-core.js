// player/503-player-core.js — 战斗播放入口（单机/从机/回放）+ clock 桥接 + 收尾结算
// 预估字节数：约 31.1 KB（31797 字节）
import { setActed, setDeadFlag } from '../core/218-state-keys.js';
export const VER = 'player/503-player-core.js V7.0.14';

import { SeededRNG } from '../infra/102-core-utils.js';
import { recordXiaoZhaoPermanentBuff } from '../modules/329-buff-tools.js';
import { setBattleRng, setPresentationRng } from '../core/214-battle-shared.js';
import { CONFIG } from '../core/201-config-5v5.js';
import { createRoundStepper } from '../core/210-battle-round.js';
import { GlobalStore, getState, setState, getPlayerContext } from '../infra/104-global-store.js';
import { createStore, battleReducer } from '../modules/306-battle-store.js';
import { STORE_ACTION_TYPES, FLASH_TYPES, CAMP_TYPES, SKILL_CUE_KINDS } from '../infra/106-battle-enums.js';
import { AudioManager } from '../modules/304-audio-manager.js';   // 原走 window.AudioManager 全局（10-18 拆桥后不存在），typeof 守卫永远 false、BGM 音量恢复一直静默失效——V7.0.1 补 import 救活

import { autoScrollLog, updateRoundDisplay, renderSeparator, renderVictoryLine, setBtnDisabled, initRenderer, initLogScrollControls, showScoreFloat } from './510-renderer.js';
import { setGridStore } from '../render/403-grid-render.js';

import { setGridRenderCtx } from '../render/403-grid-render.js';
import { clock } from '../infra/103-clock.js';
import { getNoTableScale } from '../core/223-perf-params.js';
import { translateFactsToStageActions } from '../render/402-stage-actions.js';
import { buildBattleReportData, computeVoteResult, grantClearRewards } from './511-battle-report.js';
import { handleBuffSelection, handlePvpBuffSelection, handleEnemyAutoBuffSelection, handleFlyDirection, handleHanlisaAimWindow, handleZhangTargetPicker, handleYangxiaoTokenWindow } from './512-battle-flow.js';
import * as net from '../infra/109-net-pvp.js';
import { startBattleRecording, feedBattleStep, finishBattleRecording, recordVoiceLine } from './513-battle-export.js';
import { summarizeRoundStep, buildCareerRecord, appendCareerRecord } from '../modules/332-career-log.js';

import { readRound, setupDeathTimers, flushCorpseDue } from './506-player-step-sync.js';
import { playStepInterleaved } from './504-player-play-step.js';
import { preloadCoreVoices, setVoicePlayHook, voiceOnReplayStep, setVoiceReplayMode } from '../modules/362-voice-lines.js';
try { setVoicePlayHook(recordVoiceLine); } catch (e) {}
import { getStageHoldMs } from './505-player-stage-actions.js';

function getCtx() { return getPlayerContext(); }

// 引擎账 → 显示账（2026-11-27 老板拍板打通）：
//   引擎给队伍压的是 `队伍._activeBuffs`（效果用，如第6关圣火不熄的复活名额），
//   UI/徽章读的是 `activeBuffs`（显示用）；真游戏路径原先没有把两本账合并 →
//   引擎加的整局海克斯永远显示不出来。这里每步把引擎侧 permanent 条目并进显示列表。
//   规则：只并 permanent（普通海克斯仍由抽选/递减维护）、按 key+阵营去重、不写 remaining。
function mergeEnginePermanentBuffs(list, step) {
    const merged = Array.isArray(list) ? list.slice() : [];
    const sides = [[step && step.ally, CAMP_TYPES.ALLY], [step && step.enemy, CAMP_TYPES.ENEMY]];
    for (const [team, camp] of sides) {
        const teamBuffs = team && team._activeBuffs;
        if (!Array.isArray(teamBuffs)) continue;
        for (const b of teamBuffs) {
            if (!b || !b.permanent) continue;
            if (merged.some(x => x && x.permanent && x.key === b.key && (x.target || x.camp) === camp)) continue;
            // remaining 必须是数字（infra/112 isBuff 硬校验）；permanent 条目不会递减，给个有限值避免 JSON 序列化成 null
            merged.push({ ...b, target: camp, camp, remaining: CONFIG.MAX_ROUND || 35, permanent: true });
        }
    }
    return merged;
}

// 步间隔：含吸星 cue 的步多留表演时间（2026-11-19 老板报「吸星特效和攻击特效几乎重叠」）。
//   连线 1000ms + 飘字 1700ms（全部逻辑时间、受 clock 倍速缩放），常规 300ms 步间隔读不完，
//   下一步俞莲舟的攻击立刻盖上来。这里只加「本步之后」的等待，不改演出时长、不阻塞快进档。
function stepHoldMs(step) {
    const entries = Array.isArray(step && step.log) ? step.log : [];
    const hasAbsorbCue = entries.some(e =>
        e && e.factType === 'skillAnnounce' && e.data && e.data.cue && e.data.cue.type === SKILL_CUE_KINDS.ABSORB);
    // 智取 💡（2026-11-19）：灯泡是飘字动画，回合开始那步只有 300ms 会直接被切；同样放宽到 1200ms。
    const hasZhiQu = entries.some(e =>
        e && e.factType === 'skillAnnounce' && e.data && e.data.skillName === '智取');
    // 业火火浪（2026-12-02 老板）：火浪 0.7s + 收尾，播完再上下一组，避免「动画还在放，下一个人已经开打」
    // 动作自报 holdMs（render/420 STAGE_HOLD_MS）：不自己 await 的长动画，由本步等它播完
    const actions = Array.isArray(step && step.stageActions) ? step.stageActions : [];
    const actionHold = actions.reduce((m, a) => Math.max(m, getStageHoldMs(a && a.kind)), 0);
    const base = (hasAbsorbCue || hasZhiQu) ? 1200 : 300;
    return Math.max(base, actionHold);
}

export { clearAllEffects } from './510-renderer.js';
export { readRound } from './506-player-step-sync.js';

// clock 桥接：单机 / 从机 / 回放三条路的「倍速·暂停·快进」接线完全同构，统一收口在此。
function installClockBridge(c) {
    clock.reset();
    clock.start();
    clock.setTimescale(c.speed === 50 ? getNoTableScale() : 600 / (c.speed || 600));
    // 自定义档（speed=50）不按 600/50 算——那是 12 倍速，会把未进表的演出拉爆。
    //   改由「未进表倍率」决定，与进表参数互不干扰。
    GlobalStore.effect('speed', (v) => {
        if (v === 50) clock.setTimescale(getNoTableScale());
        else clock.setTimescale(600 / (v || 600));
    });
    GlobalStore.effect('isPaused', (v) => { if (v) clock.pause(); else clock.resume(); });
    // 守卫：值没变不折腾。finishBattle 收尾无条件 set(false)，没开过快进的局也会走还原分支，
    // 不守会把手动 8x/4x 打完后冲回默认 2x。clock.fastForward 初始即 false，守卫安全。
    GlobalStore.effect('fastForwardActive', (isActive) => {
        if (isActive === clock.fastForward) return;
        clock.setFastForward(isActive);
        if (isActive) {
            if (!c._originalSpeed) c._originalSpeed = c.speed;
            c.speed = 1;
        } else {
            const restored = c._originalSpeed || 600;
            c.speed = restored;
            GlobalStore.set('speed', restored);   // effect('speed') 已自动 setTimescale
            c._originalSpeed = null;              // 还原后清档，防跨局捕获旧速度
            const fn = GlobalStore.getUIHandler('updateSpeedButtons'); if (fn) fn();
        }
    });
}

export async function playBattle() {
    const c = getCtx();
    if (!c || !c.snapshot || !c.snapshot.ally || !c.snapshot.ally.length) return;

    c._removedUids = new Set();

    // 统一时间源：clock 驱动全部 wait/animate；倍速/暂停/快进收口 installClockBridge
    installClockBridge(c);

    let abortSig = c.abortController ? c.abortController.signal : null;
    c._battleEnded = false;
    // 核心高频角色 + 本局出场阵容语音开局预热，减少首次触发懒加载等待
    const lineupNames = [...(c.snapshot.ally || []), ...(c.snapshot.enemy || [])].map(u => u && u.name).filter(Boolean);
    try { preloadCoreVoices(lineupNames); } catch (e) {}

    const preferredVolume = parseFloat(localStorage.getItem('ming_bgm_volume') || '0.5');
    if (typeof AudioManager !== 'undefined' && AudioManager.setVolume) AudioManager.fadeTo(preferredVolume, 1500);

    const initialUnits = [
        ...c.snapshot.ally.map(u => { let u2 = u.clone(); u2.hp = u2.maxHp; u2.alive = true; setDeadFlag(u2, false); setActed(u2, false); u2.state._resting = false; u2.state._blocked = false; u2.camp = CAMP_TYPES.ALLY; return u2; }),
        ...c.snapshot.enemy.map(u => { let u2 = u.clone(); u2.hp = u2.maxHp; u2.alive = true; setDeadFlag(u2, false); setActed(u2, false); u2.state._resting = false; u2.state._blocked = false; u2.camp = CAMP_TYPES.ENEMY; return u2; })
    ];
    c.store = createStore({ units: initialUnits, round: 1 }, battleReducer);
    GlobalStore.set('battleStore', c.store);
    const setRenderStoreFn = GlobalStore.getUIHandler('setRenderStore');
    if (setRenderStoreFn) setRenderStoreFn(c.store);
    setGridStore(c.store);
    setGridRenderCtx(c);
    c.updateUI();

    // 联网对战阶段2：房主通知从机进入战斗（未联网时零副作用）
    // 捎带当前关卡号：房主选关时虽已发过 lineup，但 start 是「必定到达」的那条消息，
    // 从机据此补正关卡与左侧标签，避免 lineup 丢包后从机一直停在第 1 关
    const netLinked = net.isNetHost() && net.isConnected();
    if (netLinked) net.sendStart(GlobalStore.get('currentStage'));

    setupDeathTimers(c);

    initRenderer(c);
    updateRoundDisplay('📜 日志（第1回合）');
    initLogScrollControls(c);

    c._originalSnapshot = { ally: c.snapshot.ally.map(u => u.clone()), enemy: c.snapshot.enemy.map(u => u.clone()) };
    let battleState = {
        ally: c.snapshot.ally.map(u => u.clone()),
        enemy: c.snapshot.enemy.map(u => u.clone()),
        round: 1,
        activeBuffs: c.activeBuffs ? c.activeBuffs.map(b => ({...b})) : [],
        allAllies: c.snapshot.ally.map(u => u.clone())
    };
    if (c.snapshot._rngSeed !== undefined) battleState._rng = new SeededRNG(c.snapshot._rngSeed);
    const hasSisterAtStart = battleState.ally && battleState.ally.some(u => u.isXiaoZhaoSister && u.alive);
    if (hasSisterAtStart) {
        // 去反向依赖：player 层不 import ui 层，弹窗经 UIHandler 通道取（注册方见 ui/706 顶层）
        //   与回合结束路径（player/512 handleFlyDirection）同一条通道，两条路径行为一致
        const showFlyDirectionPopup = GlobalStore.getUIHandler('showFlyDirectionPopup');
        const direction = (typeof showFlyDirectionPopup === 'function')
            ? await new Promise(resolve => { showFlyDirectionPopup(resolve); })
            : 'left';
        battleState.ally._flyDirection = direction || 'left';
    }
    let isBattleOver = false; let finalWinner = null; let finalStep = null;

    // 回合历史快照：每回合末存一份定稿（含 buff），供回放/存档/教学读取
    // schema 约定：单位为 clone() 快照（state 字段走 core/218 V2 schema）；快照结构体带 version 便于未来演进
    const SNAPSHOT_VERSION = 1;
    const roundHistory = [];
    // 生涯记录：只累计每回合伤害/击杀摘要，不存快照（localStorage 容量有限）
    const careerRounds = [];

    // 战报导出：开一条录制（单机/房主同路；从机在 playBattleGuest 单独喂）
    startBattleRecording({ stage: GlobalStore.get('currentStage'), mode: netLinked ? 'pvp-host' : 'single', seed: c.snapshot._rngSeed });

    while (!isBattleOver) {
        if (abortSig && abortSig.aborted) return;
        const isFirstAttackRef = { value: true };
        const stepper = createRoundStepper(battleState, { ui: true, translateFacts: translateFactsToStageActions });
        let lastStep = null;
        const roundLog = [];   // 生涯记录·走势：整回合 fact 累积（lastStep.log 只是最后一步，走势会全 0）

        for (const step of stepper) {
            if (abortSig && abortSig.aborted) return;
            lastStep = step;
            // 蓄意轰拳瞄准窗口：core/210 回合收尾前 yield 的空标记步——不播不录不发从机，
            //   在此弹黑幕收瞄准（写进 step 的单位，与引擎 generator 的 A/B 同引用），随后收尾结算即读到
            if (step.hanlisaAimWindow) { await handleHanlisaAimWindow(c, step); continue; }
            // 张无忌专属·我命由我（2026-11-13）：出手前拖拽选目标窗口——不播不录不发从机，收完 continue
            if (step.zhangTargetPickerWindow) { await handleZhangTargetPicker(c, step); continue; }
            // 杨逍专属·左使令牌（2026-12-06）：出手后拖拽给队友——不播不录不发从机，收完 continue
            if (step.yangxiaoTokenWindow) { await handleYangxiaoTokenWindow(c, step); continue; }
            if (Array.isArray(step.log)) roundLog.push(...step.log);
            if (battleState.activeBuffs) {
                // 引擎账 → 显示账：本步引擎可能刚给队伍挂上整局海克斯（342 圣火不熄等），先并入再回写 UI
                const _beforeCount = battleState.activeBuffs.length;
                battleState.activeBuffs = mergeEnginePermanentBuffs(battleState.activeBuffs, step);
                c.activeBuffs = battleState.activeBuffs.map(b => ({ ...b }));
                if (battleState.activeBuffs.length !== _beforeCount && c.updateBuffSlots) c.updateBuffSlots();
            }
            // 联网对战阶段2：房主跑完一步就发给从机（从机只播，不跑引擎）；阶段3 捎带 activeBuffs；快进状态一起捎带
            if (netLinked) net.sendStep(step, c.activeBuffs, getState.speed(), GlobalStore.get('fastForwardActive'));
            feedBattleStep(step, c.activeBuffs);   // 战报导出：与联机同源同净化
            c._stepPlaying = true;
            await playStepInterleaved(c, step, isFirstAttackRef);
            await clock.wait(stepHoldMs(step));
            c._stepPlaying = false;
            flushCorpseDue(c);          // 步末重挂尸体计时：本步播完后尸体再保留完整一档才摘格
            if (step.winner) { finalWinner = step.winner; isBattleOver = true; break; }
        }

        if (isBattleOver) { finalStep = lastStep; break; }

        // permanent（整局海克斯，引擎侧注入）不参与回合递减，原样保留
        let nextActiveBuffs = c.activeBuffs
            ? c.activeBuffs
                .map(b => (b && b.permanent) ? { ...b } : { ...b, remaining: (b.remaining || 0) - 1 })
                .filter(b => b && (b.permanent || b.remaining > 0))
            : [];
        c.activeBuffs = nextActiveBuffs;
        if (c.updateBuffSlots) c.updateBuffSlots();
        if (battleState.round % 3 === 0 && battleState.round > 0) {
            // 联网 PVP 阶段3：双方各选各的（房主统一发选项，从机回传后合并）
            nextActiveBuffs = netLinked
                ? await handlePvpBuffSelection(c, nextActiveBuffs)
                : await handleBuffSelection(c, nextActiveBuffs);
            // 「六大派海克斯」单机模式：明教手选完，六大派再自动选一个。
            //   联网不走（对手自己手选）；明教选完再选六大派，顺序固定，RNG 流可复现。
            if (!netLinked && GlobalStore.get('enemyAutoHex')) {
                nextActiveBuffs = await handleEnemyAutoBuffSelection(c, nextActiveBuffs);
            }
        }

        await handleFlyDirection(c, lastStep, battleState.round);

        // 妹永久 buff 写入引擎：只读 GlobalStore 账本（702 开局选 buff / 512 每 3 回合选 buff 时写入），
        //   不读 store（会被 syncStoreFromStep 整份覆盖）、不读 activeBuffs（remaining 归零即删，
        //   且双海克斯模式下会混进六大派 buff——之前 carry/cloudBody(target=enemy) 出现在妹账本里就是这个原因）。
        //   recordXiaoZhaoPermanentBuff 写入时强制 target=ALLY，读口再滤一次双保险。
        if (lastStep && lastStep.ally) {
            const engineXiaoZhao = lastStep.ally.find(u => u.isXiaoZhaoBrother);
            if (engineXiaoZhao) {
                const ledger = GlobalStore.get('xiaoZhaoPermanentBuffs') || [];
                const allyOnly = ledger.filter(b => b && (b.target === CAMP_TYPES.ALLY || !b.target));
                if (allyOnly.length > 0) {
                    engineXiaoZhao.state._permanentBuffs = allyOnly.map(b => ({ ...b }));
                }
            }
        }
        // 回合定稿：此刻 lastStep 是整回合的最终态，nextActiveBuffs 是下回合将要生效的 buff
        roundHistory.push({
            version: SNAPSHOT_VERSION,
            round: battleState.round,
            ally: lastStep.ally.map(u => u.clone()),
            enemy: lastStep.enemy.map(u => u.clone()),
            activeBuffs: nextActiveBuffs.map(b => ({
                ...b,
                ...(b.cols ? { cols: [...b.cols] } : {}),
                ...(b.rows ? { rows: [...b.rows] } : {})
            }))
        });
        // 生涯记录：本回合伤害/击杀摘要（纯读 step.log）
        careerRounds.push(summarizeRoundStep({ log: roundLog }, battleState.round));

        // 跨回合必须带上同一颗 _rng：漏带会让 11 兜底用 Date.now() 重新播种，
        // 从第 2 回合起同种子不可复现（与 06 批量路径「同一 rng 同序列」口径对齐）
        battleState = { ally: lastStep.ally, enemy: lastStep.enemy, round: battleState.round + 1, activeBuffs: nextActiveBuffs, allAllies: battleState.allAllies, _rng: battleState._rng };

        if (c.autoMode || GlobalStore.get('fastForwardActive')) {
            await clock.wait(300);
        } else {
            setBtnDisabled('btnNext', false);
            c.waitingForNextRound = true;
            await new Promise((resolve) => {
                let check = setInterval(() => { if (!c.waitingForNextRound || (abortSig && abortSig.aborted)) { clearInterval(check); resolve(); } }, 200);
            });
            if (abortSig && abortSig.aborted) return;
            c.waitingForNextRound = false;
            setBtnDisabled('btnNext', true);
        }
    }

    c._careerRounds = careerRounds;
    await finishBattle(c, finalStep, finalWinner, roundHistory);
}

// 收尾（房主/从机共用）：胜负结算 → 胜利特效 → 战报 → 投票积分 → 历史落库
async function finishBattle(c, finalStep, finalWinner, roundHistory) {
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
    if (winner === '明教' || winner === '六大派') {
        renderSeparator();
        c.battleResultForInfo = buildBattleReportData(finalStep, c.snapshot, winner);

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
    } else {
        renderSeparator();
        renderVictoryLine('<span class="gray">🤝 平局！积分不变</span><br>');
        autoScrollLog();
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
export async function playBattleGuest() {
    const c = getCtx();
    if (!c) return;

    c._removedUids = new Set();

    // 时间层与房主一致：从机本地控制演出节奏，不影响房主（快进跟随由 installClockBridge 注册）
    installClockBridge(c);

    // 从机主循环的刹车：房主重发 lineup（换关/开下一局）时由 ui/702 调 abort()，
    // 否则旧循环会继续播上一局的残留 step，最后还会把 gs 打回 GAMEOVER
    c.abortController = new AbortController();
    const abortSig = c.abortController.signal;
    c._battleEnded = false;

    // 从机 store 用摆位阵容垫底：空数组 + c.updateUI() 会先渲染出一片空格子，
    // 要等房主跑完海克斯、发出第一条 step 才恢复（「开战瞬间画面突然消失一下」）。
    // 第一条 step 一到仍会被 syncStoreFromStep 整套覆盖。
    const seedUnits = [...((c.UI && c.UI.allyTeam) || []), ...((c.UI && c.UI.enemyTeam) || [])];
    try { preloadCoreVoices(seedUnits.map(u => u && u.name)); } catch (e) {}
    c.store = createStore({ units: seedUnits, round: 1 }, battleReducer);
    GlobalStore.set('battleStore', c.store);
    const setRenderStoreFn = GlobalStore.getUIHandler('setRenderStore');
    if (setRenderStoreFn) setRenderStoreFn(c.store);
    setGridStore(c.store);
    setGridRenderCtx(c);
    c.updateUI();

    // 阵亡清除（与房主共用）：从机没有这段，格子上尸体会永远赖着
    setupDeathTimers(c);

    // 从机不跑引擎，但演出层（getAttackTaunt / getKillTaunt 选台词等）仍会取表现 RNG，
    // 不注入就会 null.nextInt 崩。本地 RNG 仅供演出文案，不影响战斗结果（结果全部来自房主的 step）
    setBattleRng(new SeededRNG(Date.now() % 1000000));
    setPresentationRng(new SeededRNG(Date.now() % 1000000 + 1));

    initRenderer(c);
    updateRoundDisplay('📜 日志（第1回合）');
    initLogScrollControls(c);

    const isFirstAttackRef = { value: true };
    let isBattleOver = false, finalWinner = null, finalStep = null, firstStep = true;

    // 战报导出：从机也录一份（step 是房主发来的净化数据，喂回去即可）
    startBattleRecording({ stage: null, mode: 'pvp-guest', seed: null });

    while (!isBattleOver) {
        if (abortSig.aborted) return;
        const step = await net.recvStep();
        // 房主换关/开下一局时会 abort + 清队列，recvStep 立刻返回 null——那是「本局作废」，必须直接退出，
        // 不能再往下走 finishBattle 结算（会把 61 刚设好的 IDLE 又打回 GAMEOVER，下一局开局就乱）
        if (!step) { if (abortSig.aborted) return; break; }   // 断线：recvStep 返回 null，避免主循环挂死
        if (firstStep) {
            // 房主没单独传 snapshot，战报要用，就从首步（回合开始态）取一份
            firstStep = false;
            c.snapshot = { ally: step.ally, enemy: step.enemy };
        }
        finalStep = step;
        // 阶段3：房主捎带 activeBuffs → 从机 buff 槽显示六大派自己的海克斯
        if (step.activeBuffs) {
            c.activeBuffs = step.activeBuffs;
            if (c.updateBuffSlots) c.updateBuffSlots();
        }
        // 方案A：跟随房主倍速。setState.speed 会经 GlobalStore.effect('speed') 自动改 clock.timescale，
        // 两端节奏一致后 step 不会积压，从机也就不会跑到房主前面
        if (step.speed && step.speed !== getState.speed()) setState.speed(step.speed);
        // 跟随房主快进：两端都 12x，房主冲到底时从机不会还在慢慢播
        if (!!step.ff !== !!GlobalStore.get('fastForwardActive')) GlobalStore.set('fastForwardActive', !!step.ff);
        // 与房主一致：每回合重置「是否本回合首次攻击」
        if ((step.log || []).some(e => e && e.factType === 'roundStart')) isFirstAttackRef.value = true;
        feedBattleStep(step, step.activeBuffs || c.activeBuffs);   // 战报导出：从机喂房主发来的 step
        c._stepPlaying = true;
        await playStepInterleaved(c, step, isFirstAttackRef);
        await clock.wait(stepHoldMs(step));
        c._stepPlaying = false;
        flushCorpseDue(c);
        if (step.winner) { finalWinner = step.winner; isBattleOver = true; }
    }

    await finishBattle(c, finalStep, finalWinner, []);

    // 播完回执：房主的「▶ 下一关」要等这个才解锁，否则会在从机还在演出时把画面切走
    // 断线时 publish 返回 false，无副作用
    net.sendGuestDone();
}

/**
 * 回放入口：从战报文件播放整场。
 * 与 playBattleGuest 同构——不跑引擎，数据源从「网络 step」换成「文件 steps」。
 * 调用方（ui/702 startReplayFromFile）负责：abort 旧循环、UI 队伍/store 重建、关封面、gs=RUNNING。
 */
export async function playBattleReplay(report) {
    const c = getCtx();
    if (!c) return;
    if (!report || !Array.isArray(report.steps) || report.steps.length === 0) {
        console.error('[playBattleReplay] 战报文件无效（无 steps）');
        return;
    }

    // 战报带 voiceLines 时：静默实时语音触发，按步重放录制台词（字幕+语音不重复）；
    // 老战报没有 voiceLines 则保持原样走实时触发，避免整场无声
    const hasRecordedVoice = report.steps.some(s => s && Array.isArray(s.voiceLines) && s.voiceLines.length > 0);
    if (hasRecordedVoice) setVoiceReplayMode(true);
    try {
        c._removedUids = new Set();

        // 时间层与从机一致：本地控制演出节奏（installClockBridge 收口，靠 effect 已自动执行）
        installClockBridge(c);

        // 演出 RNG：与从机同款，只管台词等表现层不崩
        setBattleRng(new SeededRNG(Date.now() % 1000000));
        setPresentationRng(new SeededRNG(Date.now() % 1000000 + 1));

        // 阵亡清除：没有这段，格子上尸体会永远赖着（与从机同款）
        setupDeathTimers(c);

        initRenderer(c);
        updateRoundDisplay('📜 日志（第1回合·回放）');
        initLogScrollControls(c);

        const isFirstAttackRef = { value: true };
        let finalWinner = null, finalStep = null, firstStep = true;

        for (const step of report.steps) {
            const abortSig = c.abortController ? c.abortController.signal : null;
            if (abortSig && abortSig.aborted) return;
            if (firstStep) {
                // 与从机同款：战报要用的开局快照从首步取（回合开始态）
                firstStep = false;
                c.snapshot = { ally: step.ally, enemy: step.enemy };
            }
            finalStep = step;
            if (step.activeBuffs) {
                c.activeBuffs = step.activeBuffs;
                if (c.updateBuffSlots) c.updateBuffSlots();
            }
            if (step.speed && step.speed !== getState.speed()) setState.speed(step.speed);
            if (!!step.ff !== !!GlobalStore.get('fastForwardActive')) GlobalStore.set('fastForwardActive', !!step.ff);
            if ((step.log || []).some(e => e && e.factType === 'roundStart')) isFirstAttackRef.value = true;
            // 回放消费本步录制的 voiceLines：在画面开演前弹字幕/起播语音，与实时触发互斥
            if (hasRecordedVoice && Array.isArray(step.voiceLines) && step.voiceLines.length > 0) {
                try { voiceOnReplayStep(step.voiceLines); } catch (e) {}
            }
            c._stepPlaying = true;
            await playStepInterleaved(c, step, isFirstAttackRef);
            await clock.wait(stepHoldMs(step));
            c._stepPlaying = false;
            flushCorpseDue(c);
            if (step.winner) { finalWinner = step.winner; break; }
        }

        await finishBattle(c, finalStep, finalWinner, []);
    } finally {
        if (hasRecordedVoice) setVoiceReplayMode(false);
    }
}