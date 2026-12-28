// ui/702-main-5v5-test.js — 主入口总装配（开场流程 / 战斗启动 / 关卡推进 / 返回封面）
// 预估字节数：约 11.7 KB（12000 字节）
// V6.17.0 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V6.17.0，此前漏写日志行；本次仅补日志、逻辑零改）
// V6.16.0 | 2026-12-25 开始战斗启动流程拆至 ui/747-main-start-battle.js
// V6.15.0 | 2026-12-25 全局动作（任意按钮点击/日志自动滚动/阵容换位）拆至 ui/746-main-global-actions.js
// V6.14.13 | 2026-12-25 Bug 现场切片逻辑拆至 ui/737-bug-context.js
export const VER = 'ui/702-main-5v5-test.js V6.17.0';

import '../infra/104-global-store.js';
import { GlobalStore } from '../infra/104-global-store.js';
import './730-error-capture.js';
import '../modules/301-reg-mechanics.js';   // 机制装配统一入口（25/26/27/30 顶层副作用注册）
import { CONFIG, STATE, loadGameData, loadHexEnhanceData, VER as CFG_VER } from '../core/201-config-5v5.js';
import { Unit, VER as VER_UNIT } from '../core/202-unit.js';
import { VER as VER_UTILS } from '../core/203-battle-utils.js';
import { stripTags, renderGrid, updateUI, setRenderStore, spawnVictoryEffects, clearLogExceptFirst, isUnitBenefitedByBuff, VER as UI_VER } from './703-ui-render-5v5-test.js';
import { VER as VER_RENDER } from '../render/403-grid-render.js';
// 注：原先三条 fx import（showDanmaku / showDamageFloat / showDodgeBubble / showHealFloat / FX_VER，
//     showRangedArrow / FA_VER，showMeleeCrash / showMeleeDodge / showMeleeMiss / FC_VER）已整体删除——
//     R1 分层收口：ui 不再 import fx 层的功能函数。
//     · showDanmaku：改成 showCountdown 内部发信号（组 4b），本文件不再直接持有该函数。
//     · 其余 8 个（showDamageFloat / showDodgeBubble / showHealFloat / showRangedArrow /
//       showMeleeCrash / showMeleeDodge / showMeleeMiss / FA_VER / FC_VER）：本来就是死 import，
//       本文件零调用点，一并删。
//     · FX_VER：ALL_VERS.fx_common 随之删除（见下方 ALL_VERS 段）。
import { eventBus } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { playBattle, playLineText, clearAllEffects, VER as BP_VER } from '../player/507-battle-player-5v5-test.js';   // 清死import：handleBuff 两名在本文函数体零使用（真身在 41，42 内部调用）
import { showModal, showAlert, updateCoverVersion, copyLogToClipboard, initDevFlags } from './701-main-utils.js';
import { BUFF_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import './724-zhang-target-picker.js';
import './725-yangxiao-token-picker.js';
import { createMainGlobalActions } from './746-main-global-actions.js';
import { createStartBattle } from './747-main-start-battle.js';
import { installMainDomInit } from './748-main-dom-init.js';

// 拆分模块
import { getPlayerContext, getState, setState } from '../ui/704-main-state.js';
import { resetBattleRuntime } from './715-reset-runtime.js';
import { showMusicPanel, showVoteDialog, showCountdown } from './705-main-dialogs.js';
import {
    doInitBattle, generateBuffChoices, createBuffObject, showBuffSelection,
    tickBuffDurations, getActiveBuffList,
    logTeamInfo, abortAll
} from './706-main-battle.js';
import { setBGMVolume, fadeBGMTo, lowerBGM } from './707-audio-control.js';
import { toggleFxPanel, syncFxButton } from './708-fx-trigger.js';
import { updateSpeedButtons, activateScrollSlowdown, restoreSpeedFromScroll, updateButtons, updateAutoModeButton, enableAllButtons, updateDebugUI, updateBuffSlots, bindCoverStart, bindNetPvp, bindPauseButton, bindNextButton, bindDebugButton, bindBGButton, bindDodgeButton, bindSettleButton, bindStageSelectButton, bindVoteFloat, bindXiaoZhaoSwitchButton, bindDiscipleSwitchButton, bindGridClick, bindLineupButtons, initSpeedButtons } from './709-ui-controls.js';
import { bindCopyLogButton } from './705-main-dialogs.js';
import { createBugContext } from './737-bug-context.js';
import * as net from '../infra/109-net-pvp.js';
// 2026-11-10 下线存档：新手引导（原 ui/712-tutorial.js）与开场 CG（原 ui/713-opening-cg.js）已搬 archive/。
//   这里改为就地空实现，**调用点一行都不用改**（stepBuff 等被 5 处调用，逐个删比改 import 风险大）。
//   恢复方式见 archive/README.md「二」，那里列了全部 6 处 import + 这篇的改法。
const stepAdjustStart = () => {};
const stepAdjustMove = () => {};
const stepVoteOpen = () => {};
const stepCountdown = () => {};
const stepBuff = () => {};
const stepBattleStart = () => {};
// 注：原 initTutorial / resetTutorialDone 两个导出已无调用点（「❓」按钮连同绑定一起下线），故不再保留空实现。
const isOpeningCgDone = () => true;      // 恒真 = 永远当作「CG 已看过」，启动流程直接进下一步
const showOpeningCg = (onDone) => { if (typeof onDone === 'function') onDone(); };

import { VER as VER_BUFF } from '../core/204-buff-system.js';
import { VER as VER_HORSE } from '../core/205-battle-horse.js';
import { VER as VER_CORE } from '../core/210-battle-round.js';
import { SeededRNG } from '../infra/102-core-utils.js';
import { setBattleRng, getBattleRng } from '../core/214-battle-shared.js';
import { VER as VER_PLAYER_CORE } from '../player/503-player-core.js';
import { installNetSession, sendNetLineup, clearNetBadge } from './716-net-session.js';
import { installReplayEntry } from './717-replay-entry.js';
import './723-hex-active.js';   // 圣火令主动（2026-11-13）：顶层副作用注册 UIHandler
import { handlePvpBuffSelection, handleEnemyAutoBuffSelection } from '../player/512-battle-flow.js';
import { VER as VER_TEXT } from '../player/501-player-text.js';
import { VER as VER_BUFF_UI } from '../player/502-player-buff-ui.js';
import { addPermanentBuff, VER as VER_ELITE } from '../modules/302-elite-skills.js';
// 妹永久账本写入：开局选 buff 在这里，每 3 回合选 buff 在 player/512，两条路径共用同一函数
import { recordXiaoZhaoPermanentBuff } from '../modules/329-buff-tools.js';
// 精英组件注册已并入 ../modules/301-reg-mechanics.js（registerElite 副作用统一装配）
import { VER as VER_MAIN_UTILS } from './701-main-utils.js';
// 去 window 桥：直接 import，不再经 window.AudioManager
import { AudioManager } from '../modules/304-audio-manager.js';

const _randLocal = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const C = CONFIG, S = STATE;

const LOG_LINE1 = '⚔️ 光明顶5v5对决 · 九宫格混战模式 ⚔️';

// 精英图鉴选人弹层（2026-11-10 下线存档）
//   老板：图鉴现在不怎么用了 → 连同它在 展示与CG/ 里那个 524 KB 的嵌页一起下线。
//   原实现是弹一个指向 './展示与CG/精英展示-04-圣火单卡旋转-GLM5.3.html' 的 iframe，
//   选完把 ming_elite_pick_5v5 写进 localStorage、供 modules/330 建队时加权。
//   现在直接放行（不弹、不写），启动流程照常往后走；想恢复就把 archive/702-showEliteGallery.snippet.js
//   里的原实现贴回来（那个文件里连 524 KB 嵌页的路径都留着）。
//   ⚠️ 已知副作用（下线前就存在，非本次引入）：330 的 rate 加权只对「张无忌」一个键生效，
//      选韦一笑/小昭写了也不读。图鉴下线后这条失效路径自然不再被触发，不必单独修。
function showEliteGallery(onDone) {
    if (typeof onDone === 'function') onDone();
    return;
}

// UI 局部状态（不含 activeBuffs）
let speed = 500, userScrolled = false;
let abortController = null;
let battleResultForInfo = null;
let gameStarted = false;
let hasLoggedTeam = false;
let isBattleStarting = false;
// 封面开关引用：bindCoverStart 要读它，hostEnterAdjust / start 分支要写它。
// 原先声明在 DOMContentLoaded 闭包里，而 hostEnterAdjust 在模块作用域 → 从机重连时抛 ReferenceError: coverRef is not defined
const coverRef = { val: gameStarted };
// 关卡号唯一源 = GlobalStore.currentStage（68 的选关弹窗直接写它）。
// 这里原来还有个模块局部变量，68 选关后局部不更新 → 房主下发给从机的还是旧关卡号
function setStage(v) { setState.currentStage(v); }
GlobalStore.set('crashMode', 'fly');

let currentDoubleStrikeUid = null;

// 拆分批：联网会话/回放入口搬去 75/76，闭包标志位在这里注入（搬家零行为漂移）
const netSession = installNetSession({
    resetBattleFlags: () => { currentDoubleStrikeUid = null; isBattleStarting = false; hasLoggedTeam = false; },
    markGameStarted: () => { gameStarted = true; coverRef.val = true; }
});
installReplayEntry({
    resetBattleFlags: () => { isBattleStarting = false; hasLoggedTeam = false; },
    markGameStarted: () => { gameStarted = true; coverRef.val = true; }
});

const savedScore = localStorage.getItem('ming_vote_score_5v5_test');
if (savedScore !== null) {
    GlobalStore.set('voteScore', parseInt(savedScore, 10));
}
const savedToken = localStorage.getItem('ming_holy_token_5v5_test');
if (savedToken !== null) {
    GlobalStore.set('holyToken', parseInt(savedToken, 10));
}
GlobalStore.set('voteChoice', null); GlobalStore.set('battleHasZhang', false); GlobalStore.set('debugMode', false);

const TRASH_TALK_ALLY = ['明教必胜！六大派受死！','光明顶，我守定了！','六大派也不过如此！','来战！明教弟子，何惧！','今日便让尔等见识魔教之威！'];
const TRASH_TALK_ENEMY = ['魔教余孽，今日必灭！','少林武当，放马过来！','邪魔歪道，不足为惧！','今日便要踏平光明顶！'];

// 去重：实现唯一留在 infra/104，此处直接用 playerContext 版本，不再维护第二份
const updateScoreBadge = () => { const ctx = getPlayerContext(); if (ctx && ctx.updateScoreBadge) ctx.updateScoreBadge(); };
const { onAnyButtonClick, autoScrollLog } = createMainGlobalActions({ getState, updateUI, eventBus, FX_SIGNALS, GlobalStore, AudioManager, lowerBGM, getGameStarted: () => gameStarted });
export { onAnyButtonClick };

window.ALL_VERS = {
    config: CFG_VER,
    unit: VER_UNIT,
    utils: VER_UTILS,
    buff: VER_BUFF,
    horse: VER_HORSE,
    core: VER_CORE,
    player_core: VER_PLAYER_CORE,
    ui: UI_VER,
    render: VER_RENDER
    // fx_common 已随 R1 分层收口删除：ui 层不再 import fx 层的 FX_VER。
};

async function startApp() { updateCoverVersion(); }
startApp();

// DOM 初始化

// 模块脚本（deferred）求值时 readyState 必为 complete/interactive，直接初始化；
//   原 else 分支引用的旧名 initBugAndXiaoZhaoModes 已在 60main-utils→701 改名时漏改，且该分支不可达，删除。
initDevFlags();

installMainDomInit({
    setStage, onAnyButtonClick, autoScrollLog, showEliteGallery, stepAdjustStart, stepAdjustMove, stepVoteOpen, stepCountdown, stepBuff, stepBattleStart, isOpeningCgDone, showOpeningCg, _randLocal, LOG_LINE1, TRASH_TALK_ALLY, TRASH_TALK_ENEMY, netSession, updateScoreBadge,
    getState, setState, GlobalStore, net, coverRef,
    getGameStarted: () => gameStarted,
    setGameStarted: (v) => { gameStarted = v; },
    getHasLoggedTeam: () => hasLoggedTeam,
    setHasLoggedTeam: (v) => { hasLoggedTeam = v; },
    getIsBattleStarting: () => isBattleStarting,
    setIsBattleStarting: (v) => { isBattleStarting = v; },
    getCurrentDoubleStrikeUid: () => currentDoubleStrikeUid,
    setCurrentDoubleStrikeUid: (v) => { currentDoubleStrikeUid = v; },
    getAbortController: () => abortController,
    setAbortController: (v) => { abortController = v; },
    getBattleResultForInfo: () => battleResultForInfo,
    S, CAMP_TYPES, VER, CFG_VER
});
