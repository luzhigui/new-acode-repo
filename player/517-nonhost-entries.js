// player/517-nonhost-entries.js — 联网从机入口 + 战报回放入口，与 player/503 共享 player/515 运行时
// 预估字节数：约 9.6 KB（9860 字节）
// V1.0.1 | 2026-12-28 从机战报录制补开局阵容快照（复制日志头部「初始阵容」用）
export const VER = 'player/517-nonhost-entries.js V1.0.1';

import { SeededRNG } from '../infra/102-core-utils.js';
import { setBattleRng, setPresentationRng } from '../core/214-battle-shared.js';
import { GlobalStore, getState, setState } from '../infra/104-global-store.js';
import { createStore, battleReducer } from '../modules/306-battle-store.js';
import { initRenderer, updateRoundDisplay, initLogScrollControls } from './510-renderer.js';
import { setGridStore, setGridRenderCtx } from '../render/403-grid-render.js';
import { clock } from '../infra/103-clock.js';
import * as net from '../infra/109-net-pvp.js';
import { startBattleRecording, feedBattleStep } from './513-battle-export.js';
import { setupDeathTimers, flushCorpseDue } from './506-player-step-sync.js';
import { playStepInterleaved } from './504-player-play-step.js';
import { preloadCoreVoices, voiceOnReplayStep, setVoiceReplayMode } from '../modules/362-voice-lines.js';
import { finishBattle } from './516-battle-finish.js';
import { getCtx, stepHoldMs, installClockBridge } from './515-player-runtime.js';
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
    const guestLineup = [
        ...((c.UI && c.UI.allyTeam) || []).map(u => ({ uid: u.uid, name: u.name, role: u.role, pos: u.pos, camp: 'ally' })),
        ...((c.UI && c.UI.enemyTeam) || []).map(u => ({ uid: u.uid, name: u.name, role: u.role, pos: u.pos, camp: 'enemy' }))
    ];
    startBattleRecording({ stage: null, mode: 'pvp-guest', seed: null, lineup: guestLineup });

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