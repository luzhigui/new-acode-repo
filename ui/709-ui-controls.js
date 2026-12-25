// ui/709-ui-controls.js — 按钮事件绑定层（倍速在 77、按钮状态/buff 槽在 78、日志工具在 64）
// 预估字节数：约 37.2 KB（38132 字节）
// `export {...} from` 只转出、不产生本模块局部绑定：本文件要用的符号必须显式 import（否则 ReferenceError）。
// V7.12.3 | 2026-12-23 补版本日志行（VER 早已抬到 7.12.3，日志只到 7.12.0，ver-drift 断言②判 VER 领先）。本轮不改逻辑，具体改动以抬升时的提交为准。
export const VER = 'ui/709-ui-controls.js V7.12.3';

// 打断 63↔68 循环依赖：getState/setState 直接取自 infra/104（63 只做转发）
import { getState, setState, GlobalStore, getPlayerContext } from '../infra/104-global-store.js';
import { resetBattleTransientState } from '../core/218-state-keys.js';
import { updateUI, renderGrid, setRenderStore } from './703-ui-render-5v5-test.js';
import { clearAllEffects } from '../player/503-player-core.js';
import { resetBattleRuntime } from './715-reset-runtime.js';
import { CAMP_TYPES } from '../infra/106-battle-enums.js';
import { AudioManager } from '../modules/304-audio-manager.js';
import { onAnyButtonClick, restoreSpeedFromScroll } from './718-speed-controls.js';
import { saveAllyLineup, clearAllyLineup, listAllyLineups, useAllyLineup, deleteAllyLineup } from '../modules/354-ally-lineup-store.js';

// 77/78 拆出后的 re-export：61/63/75/76 的 import 点全部保持不变
export { updateSpeedButtons, setSpeed, activateScrollSlowdown, restoreSpeedFromScroll, initSpeedButtons } from './718-speed-controls.js';
export { updateButtons, updateAutoModeButton, enableAllButtons, updateDebugUI, updateBuffSlots } from './719-button-state.js';

// 按钮事件绑定

// buttonId 可选：默认 coverStartBtn；传别的按钮 ID 即可复用同一套启动逻辑（如六大派海克斯模式）
export function bindCoverStart(gameStarted, updateSpeedButtons, onStart, buttonId = 'coverStartBtn') {
    const btn = document.getElementById(buttonId);
    if (!btn) return;
    btn.addEventListener('click', function () {
        document.getElementById('coverOverlay').style.display = 'none';
        gameStarted.val = true;
        if (typeof AudioManager.init === 'function') AudioManager.init();
        if (typeof AudioManager.resumeAudioContext === 'function') AudioManager.resumeAudioContext();
        if (typeof AudioManager.play === 'function') AudioManager.play();
        // 音量不再硬写 0.5：AudioManager 起播时自己读 localStorage['ming_bgm_volume']，
        //   否则每次开局都把用户调好的音量打回 50%
        updateSpeedButtons();
        if (typeof onStart === 'function') onStart();
    });
}

// 联网对战：封面三个控件（创建房间 / 输入房间号 / 加入）+ 状态行
// 联网对战入口（阶段3：阵容/站位/海克斯双向）
// onNetMsg(msg)：除 step 外的全部网络消息交给调用方处理（lineup / buffAsk / start）
// onConnected(meta)：连接成功回调（房主据此下发阵容，双方据此进摆位态）
export function bindNetPvp(net, onNetMsg, onConnected) {
    const createBtn = document.getElementById('netCreateBtn');
    const joinBtn = document.getElementById('netJoinBtn');
    const input = document.getElementById('netRoomInput');
    const line = document.getElementById('netStatusLine');
    if (!createBtn || !joinBtn || !line) return;

    const say = (txt, color) => { line.textContent = txt; line.style.color = color || 'var(--c-tan)'; };
    const badge = document.getElementById('netRoomBadge');
    // 标题栏房间号角标：对局中封面是盖住的，房间号只能靠这里报给对手 / 掉线后照着重连
    // 联网对局时角标顶掉最左的「光明顶对战 5v5」标题（.header.net-mode），房间号就是左上角唯一标识
    const setBadge = (rid, warn) => {
        const header = document.querySelector('.header');
        if (header) header.classList.toggle('net-mode', !!rid);
        if (!badge) return;
        badge.textContent = rid ? (warn ? '⚠️ 掉线 ' : '🚪 ') + rid : '';
        badge.style.display = rid ? 'inline-block' : 'none';
        badge.classList.toggle('warn', !!warn);
    };
    // 连接状态一变，主按钮的含义就变了（等对手/开战/返回封面），必须跟着刷新
    const refresh = () => { const fn = GlobalStore.getUIHandler('updateButtons'); if (fn) fn(); };
    const onState = (status, meta) => {
        if (status === 'creating') say('正在建房…');
        else if (status === 'waiting') { say('房间已建好，把房间号发给对手：' + meta.roomId, 'var(--c-gold-bright)'); if (input) input.value = meta.roomId; setBadge(meta.roomId); }
        else if (status === 'joining') say('正在连接房主…');
        else if (status === 'connected') {
            // netRole 是全局对局身份：网格可点权限、buff 槽阵营都读它
            GlobalStore.set('netRole', meta && meta.isHost ? 'host' : 'guest');
            say('✅ 已连接对手' + (meta && meta.isHost ? '（你是房主）' : '（你是加入方）'), '#4ade80');
            setBadge(meta && meta.roomId);
            if (typeof onConnected === 'function') onConnected(meta || {});
        }
        else if (status === 'error') say('❌ ' + ((meta && meta.msg) || '连接失败'), '#ff6b6b');
        else {
            // 掉线（onPeerLost）：房间号必须留着——从机就是靠它回封面重新「加入」重连。
            // 先取房间号再回封面，因为 goBackToCover 会 closeNetPvp 把房间号清掉。
            const rid = net.currentRoomId() || (input ? input.value.trim() : '');
            const wasGuest = GlobalStore.get('netRole') === 'guest';
            GlobalStore.set('netRole', null);
            GlobalStore.set('netPeerReady', false);
            GlobalStore.set('netGuestDone', false);
            setBadge(rid, true);
            if (wasGuest) {
                // 从机：回封面并把房间号预填好，点一下「加入」就能重连。
                // 房主那边房间还挂着（MQTT 客户端没断），收到 join 会重新下发阵容，从机照旧进摆位态。
                if (input && rid) input.value = rid;
                const fnBack = GlobalStore.getUIHandler('goBackToCover');
                if (typeof fnBack === 'function') fnBack();
                say('⚠️ 与房主断开，房间号已填好，点「加入」重连', '#ff6b6b');
            } else {
                // 房主：同样回封面收口（否则 netRole 已清空，按钮会按"从机"分支走：
                // GAMEOVER 主按钮变「返回封面」、摆位态主按钮变「▶ 开战」还能一个人开打）。
                // 但连接要留着——房间没散，对手重新「加入」时 onGuestJoin 会把房主拉回摆位态
                const fnHost = GlobalStore.getUIHandler('hostWaitReconnect');
                if (typeof fnHost === 'function') fnHost();
                say(rid ? '⚠️ 与对手断开，房间号 ' + rid + ' 保留着，等对手重新加入' : '⚠️ 与对手断开', '#ff6b6b');
            }
        }
        refresh();
    };
    const onData = (msg) => {
        if (msg && msg.t === 'start') say('房主已开战，正在同步画面…', '#4ade80');
        if (typeof onNetMsg === 'function') onNetMsg(msg);
    };
    net.initNetPvp(onState, onData);

    createBtn.addEventListener('click', () => {
        // 输入框留空 → 自动生成房间号；填了 → 用作自定义房间号
        net.createRoom(null, null, input ? input.value : '');
    });
    joinBtn.addEventListener('click', () => {
        const rid = input ? input.value.trim() : '';
        if (!rid) { say('请先填房间号', '#ff6b6b'); return; }
        net.joinRoom(rid, null, null);
    });
}

export function bindPauseButton(getState, setState, updateButtons) {
    document.getElementById('btnPause').addEventListener('click', function () {
        onAnyButtonClick();
        const wasPaused = getState.gs() === 'PAUSED';
        if (getState.gs() === 'RUNNING') {
            setState.gs('PAUSED');
        } else if (getState.gs() === 'PAUSED') {
            setState.gs('RUNNING');
        } else if (getState.gs() === 'GAMEOVER' && !GlobalStore.get('pvpMode')) {
            // 结束态按停：只切 isPaused，不回 PAUSED（否则主按钮会被 PAUSED 分支判成战斗中禁用，
            //   「下一关/重新开始」跟着变灰）。点停后 🐞 记录Bug 显形，再点恢复。
            setState.isPaused(!getState.isPaused());
        }
        // 圣火令主动（2026-11-17 老板拍板）：进入暂停（RUNNING→PAUSED）→ 让圣火令飞入中央（旧版在恢复时飞，反了）
        if (!wasPaused && getState.gs() === 'PAUSED') {
            const fnHex = GlobalStore.getUIHandler('onContinueForHex');
            if (typeof fnHex === 'function') fnHex();
        }
        // 走统一的裁判逻辑
        const fnSync = GlobalStore.getUIHandler('syncPauseState');
        if (typeof fnSync === 'function') fnSync();
        else updateButtons();
    });
}

export function bindNextButton(setState, updateButtons, enableAllButtons, updateSpeedButtons) {
    document.getElementById('btnNext').addEventListener('click', function () {
        onAnyButtonClick();
        if (getState.gs() === 'GAMEOVER') {
            // 联网 GAMEOVER 下 btnNext 被复用为「返回封面」（原班再战只对单机有意义）
            if (GlobalStore.get('pvpMode')) {
                const fnBack = GlobalStore.getUIHandler('goBackToCover');
                if (typeof fnBack === 'function') fnBack();
                return;
            }
            resetBattleRuntime();
            // 原班再战：阵容和站位直接继承上一局，进入可调整状态（主按钮直接显示「开始」）
            setState.adjustMode(true);
            setState.selectedAdjustPos(null);
            const snap = getState.snapshot();
            const ctx = getPlayerContext();
            // 原班再战：恢复初始阵容（含全部单位、满血、初始属性），拒马不包含在内
            if (ctx && ctx._originalSnapshot) {
                // 跨局状态清洗（根因修复）：_originalSnapshot 克隆自「选完海克斯后的开战快照」
                //   （ui/702 L320 把 UI 队写进快照是当局合法路径），妹的 _permanentBuffs 等整场字段会被一并存档；
                //   不洗的话上局的巨马阵带进新局 → 第1回合蛛变就召拒马（老板 10-21 实锤）。恢复后统一
                //   resetBattleTransientState：保留基础数值/落位锚，局内累计（永久海克斯/回春层/精通/计数）全归零
                snap.ally = ctx._originalSnapshot.ally.map(u => resetBattleTransientState(u.clone()));
                snap.enemy = ctx._originalSnapshot.enemy.map(u => resetBattleTransientState(u.clone()));
                const currentUI = getState.UI();
                currentUI.allyTeam = snap.ally.map(u => u.clone());
                currentUI.enemyTeam = snap.enemy.map(u => u.clone());
                setState.UI(currentUI);
            }
            // 原班的只是阵容，战斗随机序列必须全新：snap 复用上局对象、带着旧 _rngSeed，
            //   不换的话 player/503 开战按旧种子重建 RNG，配合跨回合保 _rng 会从头到尾重演上一局。
            snap._rngSeed = Date.now();
            setState.snapshot(snap);
            setState.gs('IDLE');
            updateButtons();
            if (typeof enableAllButtons === 'function') enableAllButtons();
            if (typeof updateSpeedButtons === 'function') updateSpeedButtons();
            updateUI();
            renderGrid('allyGrid', CAMP_TYPES.ALLY);
            renderGrid('enemyGrid', CAMP_TYPES.ENEMY);
            return;
        }
        setState.waitingForNextRound(false);
        setState.gs('RUNNING');
        updateButtons();
    });
}

export function bindDebugButton(setState, updateSpeedButtons, updateDebugUI, updateUI) {
    document.getElementById('debugToggle').addEventListener('click', function () {
        onAnyButtonClick();
        setState.debugMode(!getState.debugMode());
        const dm = getState.debugMode();
        this.classList.toggle('active', dm);
        this.textContent = 'V6.0';
        GlobalStore.set('debugMode', dm);
        updateSpeedButtons();
        updateDebugUI();
        updateUI();
    });
}

export function bindBGButton(showMusicPanel) {
    document.getElementById('btnBGM').addEventListener('click', () => { showMusicPanel(); });
}

export function bindDodgeButton(toggleDodgeEffect) {
    document.getElementById('btnDodgeToggle').addEventListener('click', () => { toggleDodgeEffect(); });
}

export function bindSettleButton(currentStageGetter, isBattleStarting, getState, setState, updateBuffSlots, updateUI, updateButtons, enableAllButtons, updateSpeedButtons, updateScoreBadge, doInitBattle, abortAll, clearAllEffects, clearLogExceptFirst, setRenderStore, renderGrid) {
    document.getElementById('btnSettle').addEventListener('click', async function () {
        onAnyButtonClick();
        const gs = getState.gs();
        const S = { IDLE: 'IDLE', RUNNING: 'RUNNING', PAUSED: 'PAUSED', GAMEOVER: 'GAMEOVER' };
        if (gs === S.GAMEOVER) {
            resetBattleRuntime();
            let currentUI = { allyTeam: [], enemyTeam: [], currentResult: null, round: 0 };
            let snap = { ally: [], enemy: [] };
            const stage = typeof currentStageGetter === 'function' ? currentStageGetter() : currentStageGetter;
            // 随机重开=全新一局：freshSeed 丢弃上局种子走时间随机；新空 snap 本就无种子，传参仅为表意一致
            doInitBattle(stage, currentUI, snap, [], -1, null, true);
            setState.UI(currentUI);
            setState.snapshot(snap);
            // 状态复位：回到准备阶段（不直接进摆位态，让玩家先看阵容，点主按钮再调整）
            setState.adjustMode(false);
            setState.selectedAdjustPos(null);
            setState.isPaused(false);
            setState.gs('IDLE');
            // 体检 T-MAIN-1124 #5：playerContext 自带一份 gs 副本（player/503 finishBattle 里与 GlobalStore 同时写 GAMEOVER）。
            //   随机重开只复位 GlobalStore 时，副本仍是 GAMEOVER ⇒ 体检读 ctx.gs 判「重开后未复位/主按钮跳关」。
            const pctx = getPlayerContext();
            if (pctx) { pctx.gs = 'IDLE'; pctx.isPaused = false; pctx.waitingForNextRound = false; pctx.isBattleStarting = false; }
            updateUI();
            renderGrid('allyGrid', CAMP_TYPES.ALLY);
            renderGrid('enemyGrid', CAMP_TYPES.ENEMY);
            updateButtons();
            enableAllButtons();
            updateSpeedButtons();
            updateScoreBadge();
            return;
        }
        GlobalStore.set('fastForwardActive', true);
        setState.waitingForNextRound(false);
        let ffCtx = getPlayerContext();
        if (ffCtx) {
            if (!ffCtx._originalSpeed) ffCtx._originalSpeed = ffCtx.speed;
            ffCtx.speed = 1;
        }
        if (gs === S.PAUSED) {
            setState.gs(S.RUNNING);
            setState.isPaused(false);
            document.body.classList.remove('paused-animations');
        }
        if (GlobalStore.get('bulletTimeActive')) GlobalStore.set('bulletTimeActive', false);
        setState.waitingForNextRound(false);
        restoreSpeedFromScroll();
        updateButtons();
    });
}

export function bindStageSelectButton(currentStageGetter, getState, setState, updateBuffSlots, updateUI, updateButtons, enableAllButtons, updateScoreBadge, abortAll, clearLogExceptFirst, clearAllEffects, doInitBattle, showModal) {
    document.getElementById('btnStageSelect').addEventListener('click', () => {
        if (getState.gs() !== 'IDLE') return;
        const currentStage = typeof currentStageGetter === 'function' ? currentStageGetter() : currentStageGetter;
        const buttons = [];
        // 扩到 7：第七关是灭绝师太关；2026-10-02 循环已全量放出第1-7关
        for (let i = 1; i <= 8; i++) { buttons.push({ text: i === currentStage ? `第${i}关 ◀` : `第${i}关`, value: i, cls: 'buff' }); }
        // 虚影/飞走并入选关弹窗（原头部按钮撤掉，低频功能收进角落）：值固定 crash-mode，选中即切换并关弹窗
        const crashMode = GlobalStore.get('crashMode') === 'fly' ? 'fly' : 'ghost';
        buttons.push({ text: crashMode === 'fly' ? '🕊️ 飞走模式 ✓' : '👻 虚影模式', value: 'crash-mode', cls: 'buff' });
        showModal('选择关卡', buttons, (choice) => {
            if (choice === 'crash-mode') {
                // 只切模式不换关：切完就地再开一次弹窗，省得用户重按
                const newMode = crashMode === 'fly' ? 'ghost' : 'fly';
                GlobalStore.set('crashMode', newMode);
                document.getElementById('btnStageSelect').click();
                return;
            }
            const stage = choice;
            if (stage === currentStage) return;
            onAnyButtonClick();
            const result = abortAll(null, getState.UI(), getState.waitingForNextRound(), false, getState.adjustMode(), getState.selectedAdjustPos(), getState.activeBuffs(), -1, null, () => updateBuffSlots(getState.activeBuffs()));
            setState.waitingForNextRound(result.waitingForNextRound);
            setState.adjustMode(result.adjustMode);
            setState.selectedAdjustPos(result.selectedAdjustPos);
            setState.activeBuffs(result.activeBuffs);
            clearLogExceptFirst();
            clearAllEffects();
            setState.currentStage(stage);
            doInitBattle(stage, getState.UI(), getState.snapshot(), getState.activeBuffs(), -1, null, true);
            setState.UI(getState.UI());
            setState.snapshot(getState.snapshot());
            updateUI();
            renderGrid('allyGrid', CAMP_TYPES.ALLY);
            renderGrid('enemyGrid', CAMP_TYPES.ENEMY);
            setState.gs('IDLE');
            updateButtons();
            enableAllButtons();
            updateScoreBadge();
            // 联网房主换关 → 重发阵容，从机跟着换关摆位
            const fnLineup = GlobalStore.getUIHandler('sendNetLineup');
            if (typeof fnLineup === 'function') fnLineup();
        }, false, false);
    });
}

// 2026-12-25 结构优化十：阵容/交互绑定拆至 ui/734，709 保留同名导出
export { bindLineupButtons, bindVoteFloat, getXiaoZhaoSwitchBtn, bindXiaoZhaoSwitchButton, DISCIPLE_NAMES, toggleDisciplePanel, syncDiscipleSwitchBtn, bindDiscipleSwitchButton, bindGridClick } from './734-lineup-controls.js';
