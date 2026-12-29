// player/503-player-core.js — 战斗播放入口（单机/从机/回放）+ clock 桥接（收尾结算已外置 player/516）
// 预估字节数：约 14.6 KB（14949 字节）
// 线B收尾（2026-12-29）：状态直写改走 core/218 语义函数（setUntargetable/setStateOriginalPos/setStateBase*），行为零改
import { setActed, setDeadFlag, setStatePermanentBuffs } from '../core/218-state-keys.js';
export const VER = 'player/503-player-core.js V7.2.2';
import { hasHeroFlag } from '../core/202-unit.js';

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
import { finishBattle } from './516-battle-finish.js';
import { getCtx, mergeEnginePermanentBuffs, stepHoldMs, installClockBridge } from './515-player-runtime.js';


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
    const hasSisterAtStart = battleState.ally && battleState.ally.some(u => hasHeroFlag(u, 'isXiaoZhaoSister') && u.alive);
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
    // 2026-12-28：把开局站位/阵容一并交给战报录制，供复制结构化日志时输出「初始阵容」头
    const lineupSnapshot = [
        ...c.snapshot.ally.map(u => ({ uid: u.uid, name: u.name, role: u.role, pos: u.pos, camp: 'ally' })),
        ...c.snapshot.enemy.map(u => ({ uid: u.uid, name: u.name, role: u.role, pos: u.pos, camp: 'enemy' }))
    ];
    startBattleRecording({ stage: GlobalStore.get('currentStage'), mode: netLinked ? 'pvp-host' : 'single', seed: c.snapshot._rngSeed, lineup: lineupSnapshot });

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
            const engineXiaoZhao = lastStep.ally.find(u => hasHeroFlag(u, 'isXiaoZhaoBrother'));
            if (engineXiaoZhao) {
                const ledger = GlobalStore.get('xiaoZhaoPermanentBuffs') || [];
                const allyOnly = ledger.filter(b => b && (b.target === CAMP_TYPES.ALLY || !b.target));
                if (allyOnly.length > 0) {
                    setStatePermanentBuffs(engineXiaoZhao, allyOnly.map(b => ({ ...b })));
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
export { clearAllEffects } from './510-renderer.js';
export { readRound } from './506-player-step-sync.js';
export { playBattleGuest, playBattleReplay } from './517-nonhost-entries.js';
