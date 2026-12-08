// ui/719-button-state.js — 主界面按钮状态与 buff 槽刷新
// 整局项（permanent，如圣火不熄）挂阵营名下方徽章 #campBadgesAlly/Enemy。
//   底部 2 槽：轮换海克斯永远优先，永久海克斯只在「入场 3 回合展示窗口」内补空槽（槽满不挤轮换项）。
// 关卡共 8 关：GAMEOVER 主按钮判据 currentStage>=8（否则第 7 关结束就显示「重新开始」丢掉第 8 关）。
// V1.4.1 | 2026-12-08 单机 GAMEOVER 结束态允许按停记录 bug：暂停键可点，点停冻结时钟/动画并放行
//   「🐞 记录Bug」，再点恢复；联网 GAMEOVER 仍禁用（只冻本地画面会与对手 step 不同步）。
export const VER = 'ui/719-button-state.js V1.4.1';

import { CONFIG } from '../core/201-config-5v5-test.js';

import { getState, GlobalStore } from '../infra/104-global-store.js';
import { CAMP_TYPES } from '../infra/106-battle-enums.js';
import { buffsOfCamp } from '../modules/329-buff-tools.js';
import { updateSpeedButtons } from './718-speed-controls.js';

// buff 槽：联网从机显示自己（六大派）的海克斯，其余情况显示明教
// 注意第二参在 infra/54 的旧调用里传的是 selectedBuffIndex（恒为 -1），必须校验合法性再当 camp 用
// 整局项分流：permanent 走阵营侧徽章，底部 2 槽只留轮换项
const CAMP_BADGE_ID = { [CAMP_TYPES.ALLY]: 'campBadgesAlly', [CAMP_TYPES.ENEMY]: 'campBadgesEnemy' };

// buff 槽内的图标 + 短名映射（解决手机屏幕窄放不下的问题：简写 + 图标，保留“回”字）
const BUFF_DISPLAY = {
    bloodthirst: '🗡️吸血',
    hotBlood: '❤️热血',
    fortify: '🛡️严阵',
    cloudBody: '💨流云',
    windAssault: '🦅乘风',
    meteorShower: '☄️流星',
    carry: '👑carry',
    holyFlame: '🔥圣火',
    doubleStrike: '⚡连击',
    horseFormation: '🐴巨马',
    mindControl: '🌀惑心',
    soulDrain: '👻摄魂',
    holyFire: '🕯️圣火不熄',
    taijiUnity: '☯️归一',
    weiExclusive: '🦇蝠王',
    hlsPower1: '❄️寒离',
    zhangDestiny: '☀️由我',
    zhangRescue: '☀️护驾',
    zhangProdigy: '☀️奇才',
    lastStand: '🩸背水',
    unity: '🤝众志'
};
// 4 槽：明教 2 + 六大派 2，各自显示自己阵营的轮换 buff。永久 buff 仍走阵营徽章。
//   点槽弹窗（ui/722-buff-tooltip.js）读 DOM 上的 data-slot / data-camp 反查 buff，不需额外传参。
const SLOT_IDS = {
    [CAMP_TYPES.ALLY]: ['buffSlot0A', 'buffSlot1A'],
    [CAMP_TYPES.ENEMY]: ['buffSlot0E', 'buffSlot1E'],
};

// 第6关六大派自带的整局海克斯「圣火不熄」不再在 UI 侧按阵容名补：
//   2026-11-27 起 player/503 已把引擎账（队伍 _activeBuffs 的 permanent 条目）合并进显示账，
//   徽章与战报、联机同源。UI 只负责按 activeBuffs 画（单一数据源，不重复补）。

// 永久海克斯入场 3 回合展示窗口：只在获得后 3 回合内允许占用底部空槽
const PERMANENT_SLOT_WINDOW = 3;

// 当前战斗回合号：唯一账本 battleStore（player/508 每回合开始 dispatch SET_ROUND）；
//   非战斗态（战前选 buff / IDLE）返回 null，此时永久项照常展示但不开始计窗口。
function currentBattleRound() {
    const gs = getState.gs?.();
    if (gs !== 'RUNNING' && gs !== 'PAUSED') return null;
    const store = GlobalStore.get('battleStore');
    const r = store && typeof store.getState === 'function' ? store.getState().round : 0;
    return (typeof r === 'number' && r > 0) ? r : null;
}

// 底部槽展示列表：轮换 buff 永远优先（永久项绝不挤掉它），剩余空槽按顺序补「窗口内」永久海克斯。
//   入场回合记在 buff._shownFromRound（首次渲染时写入；跨局回合号回退则重记）。
function slotDisplayBuffs(activeBuffs, camp, round) {
    const all = buffsOfCamp(activeBuffs, camp);
    const rotating = all.filter(b => !b.permanent);
    const permanents = [];
    for (const b of all) {
        if (!b.permanent) continue;
        if (round == null) { permanents.push(b); continue; }
        if (b._shownFromRound == null || b._shownFromRound > round) b._shownFromRound = round;
        if (round - b._shownFromRound < PERMANENT_SLOT_WINDOW) permanents.push(b);
    }
    return rotating.concat(permanents);
}

function updateBuffSlots(activeBuffs, camp) {
    // 整局徽章：两个阵营各挂自己那侧
    for (const c of [CAMP_TYPES.ALLY, CAMP_TYPES.ENEMY]) {
        const box = document.getElementById(CAMP_BADGE_ID[c]);
        if (!box) continue;
        box.innerHTML = buffsOfCamp(activeBuffs, c).filter(b => b.permanent).map(b => {
            const cfg = CONFIG.BUFFS?.[b.key];
            const icon = (cfg && cfg.icon) || b.icon || '🎴';
            // 补 data-camp 和 data-buffkey 供点击弹窗组件识别
            return `<span class="camp-badge${c === CAMP_TYPES.ENEMY ? ' enemy' : ''}" data-camp="${c}" data-buffkey="${b.key}" style="cursor:pointer;" title="${b.name}（整局，点击查看详情）">${icon}</span>`;
        }).join('');
    }
    // 4 槽：各阵营 2 个；轮换 buff 优先，空槽再补窗口内永久海克斯
    const round = currentBattleRound();
    for (const c of [CAMP_TYPES.ALLY, CAMP_TYPES.ENEMY]) {
        const list = slotDisplayBuffs(activeBuffs, c, round);
        const ids = SLOT_IDS[c];
        for (let i = 0; i < 2; i++) {
            const slot = document.getElementById(ids[i]);
            if (!slot) continue;
            if (i < list.length) {
                const buff = list[i];
                // 优先用短名映射表（带图标），找不到则回落完整名字
                const label = BUFF_DISPLAY[buff.key] || buff.name;
                // 永久项不递减，角标写「整局」；轮换项写剩余回合
                slot.textContent = buff.permanent ? `${label}/整局` : `${label}/${buff.remaining}回`;
                // 槽上直接标注 buff key：tooltip 以「是否在槽里」为准放行（永久项也能点）
                slot.dataset.buffkey = buff.key;
                slot.classList.remove('empty');
                slot.classList.add('glow');
            } else {
                // 空槽保留占位文字（原来单方只有 2 槽时用 buff1/buff2，现在明教/六大派各 2 槽）
                slot.textContent = c === CAMP_TYPES.ALLY ? `buff${i + 1}` : `敌buff${i + 1}`;
                delete slot.dataset.buffkey;
                slot.classList.add('empty');
                slot.classList.remove('glow');
            }
        }
    }
}

// 自动模式按钮同步
// btnAuto 文本/高亮必须实时反映真实 autoLevel。原实现只在玩家点菜单时更新文本，
// 外部(如体检)直接改 GlobalStore 的 autoLevel 时按钮会显示失真 → 属真 UI 缺陷，此处统一兜底。
const AUTO_LABELS = { manual: '手动', auto: '自动', 'full-auto': '全自动' };
function updateAutoModeButton() {
    const btn = document.getElementById('btnAuto');
    if (!btn) return;
    const lvl = getState.autoLevel?.() || 'auto';
    btn.textContent = AUTO_LABELS[lvl] || '自动';
    btn.classList.toggle('active', lvl !== 'manual');
}

// 联网身份：房主身份标记
// 房主 → 给"明 教"标签打 data-netrole="host"，CSS ::after 缀出".房"（放 DOM 文本里会被 65/64 重写冲掉）
// 从机视角翻转（guest-view）已挪进 render/32 的 renderGrid：必须与行序镜像同帧，否则上下与前后排会对不上
function updateNetIdentity() {
    const role = GlobalStore.get('netRole');
    const labelAlly = document.getElementById('labelAlly');
    if (labelAlly) {
        if (role === 'host') labelAlly.dataset.netrole = 'host';
        else delete labelAlly.dataset.netrole;
    }
}

// 更新按钮状态
export function syncPauseState() {
    const gs = GlobalStore.get('gs');
    const btnPaused = (gs === 'PAUSED');
    const panelPaused = GlobalStore.get('panelPaused') || false;
    // GAMEOVER 也允许「按停」：此时 gs 不再变化，暂停态只能由 isPaused 自身承接，
    //   否则每次重算都会被 btnPaused/panelPaused 冲成 false，「🐞 记录Bug」一闪就没。
    const gameOverPaused = (gs === 'GAMEOVER') && !!GlobalStore.get('isPaused');
    const shouldPause = btnPaused || panelPaused || gameOverPaused;

    GlobalStore.set('isPaused', shouldPause);
    // bulletTimeActive 只表达「战斗演出中禁用按钮」，GAMEOVER 不参与（避免误伤 fx/720 的按钮禁用链）
    GlobalStore.set('bulletTimeActive', shouldPause && gs !== 'GAMEOVER');
    updateButtons();
}

// isPaused 是暂停唯一真值：连带冻结/解冻 CSS 动画。挂 effect 而不是只在 syncPauseState 里做——
//   GAMEOVER 按停后的「下一关 / 原班再战 / 随机重开」直接 setState.isPaused(false)，不经过本函数，
//   旧写法会漏删 body.paused-animations，把下一局动画冻住。
try { GlobalStore.effect('isPaused', (v) => { document.body.classList.toggle('paused-animations', !!v); }); } catch (e) { /* 旧 store 无 effect 时忽略 */ }

function updateButtons() {
    updateNetIdentity();
    const gs = getState.gs();
    const S = { IDLE: 'IDLE', RUNNING: 'RUNNING', PAUSED: 'PAUSED', GAMEOVER: 'GAMEOVER' };
    const currentStage = getState.currentStage();
    updateAutoModeButton();
    let mainBtn=document.getElementById('btnMain'),nextBtn=document.getElementById('btnNext'),settleBtn=document.getElementById('btnSettle'),pauseBtn=document.getElementById('btnPause'),randomBtn=document.getElementById('btnRandom'),stageBtn=document.getElementById('btnStageSelect'),infoBtn=document.getElementById('btnInfo'),copyBtn=document.getElementById('copyLog');
    if(gs===S.IDLE){
        const netRole = GlobalStore.get('netRole');
        if(getState.adjustMode()){
            if(netRole==='guest'){
                // 从机：只摆六大派，摆完点「准备」回传站位
                const ready = GlobalStore.get('netGuestReady');
                mainBtn.innerHTML = ready ? '⏳ 等待<br>房主' : '✅ 准备';
                mainBtn.disabled = !!ready;
            }else if(netRole==='host'){
                // 房主：等从机回传站位后才能开战
                const peerReady = GlobalStore.get('netPeerReady');
                mainBtn.innerHTML = peerReady ? '▶ 开战' : '⏳ 等待<br>对手';
                mainBtn.disabled = !peerReady;
            }else{
                mainBtn.innerHTML = '▶ 开始<br><span style="font-size:8px;">(投票)</span>';
                mainBtn.disabled = false;
            }
        }else{
            mainBtn.innerHTML='🔄 调整<br>站位';mainBtn.disabled=false;
        }
        nextBtn.disabled=true;settleBtn.disabled=true;settleBtn.textContent='⏭ 快进到底';
        // 摆位态也允许选关（单机/房主自己决定打哪关）；从机不能选——关卡权威在房主
        if(getState.adjustMode()){if(netRole==='guest'&&stageBtn)stageBtn.disabled=true;if(randomBtn)randomBtn.disabled=true;if(infoBtn)infoBtn.disabled=true;if(copyBtn)copyBtn.disabled=true;}else{if(stageBtn)stageBtn.disabled=false;if(randomBtn)randomBtn.disabled=false;if(infoBtn)infoBtn.disabled=false;if(copyBtn)copyBtn.disabled=false;}
    }else if(gs===S.GAMEOVER){
        if(GlobalStore.get('pvpMode')){
            // 联网：房主可连续打下一关（阵容由房主重发，从机跟着回摆位态）；返回封面挂到 btnNext
            if(GlobalStore.get('netRole')==='host'){
                // 必须等从机把本局演出播完（guestDone）才能换关：抢跑会把从机画面中途切走
                const guestDone = GlobalStore.get('netGuestDone');
                mainBtn.innerHTML = guestDone ? '▶ 下一关' : '⏳ 等<br>对手';
                mainBtn.disabled = !guestDone;
                nextBtn.innerHTML='🏠 返回<br>封面';nextBtn.disabled=false;
            }else{
                mainBtn.innerHTML='🏠 返回<br>封面';mainBtn.disabled=false;
                nextBtn.disabled=true;
            }
            settleBtn.disabled=true;
            if(stageBtn)stageBtn.disabled=true;
            pauseBtn.disabled=true;pauseBtn.classList.remove('active');
            return;
        }
        // 关卡上限修正：共 7 关（ui/61 的关卡推进与循环判据均为 curStage>=7 → 回第 1 关），
        //   原先写 >=6 导致第 6 关打完主按钮就变「重新开始」，丢掉了第 7 关。改 >=7 后：
        //   第 1~6 关结束显示「▶ 下一关」，第 7 关结束才显示「🔄 重新开始」。
        mainBtn.innerHTML=currentStage>=8?'🔄 重新<br>开始':'▶ 下一关';mainBtn.disabled=false;
        nextBtn.innerHTML='🔄 原班再战';nextBtn.disabled=false;
        settleBtn.textContent='🎲 随机重开';settleBtn.disabled=false;
        if(stageBtn)stageBtn.disabled=false;
        // 结束态保留暂停键：点停后可记录 bug（isPaused 由 709 的点击直接切换，这里只按它画）
        const goPaused = !!GlobalStore.get('isPaused');
        pauseBtn.disabled=false;
        pauseBtn.textContent=goPaused?'▶ 继续':'⏸️ 暂停';
        pauseBtn.classList.toggle('active', goPaused);
        return;
    }else{
        mainBtn.disabled=true;
        // 从机不能自己快进：节奏权威在房主，本地抢跑只会让两端越差越远（快进状态由房主的 step 捎带下来）
        if(gs===S.RUNNING||gs===S.PAUSED){settleBtn.textContent='⏭ 快进到底';settleBtn.disabled=GlobalStore.get('netRole')==='guest';}else{settleBtn.disabled=true;}
    }
    if(GlobalStore.get('bulletTimeActive') && gs !== S.GAMEOVER && gs !== S.PAUSED){pauseBtn.textContent='⏸️ 暂停';pauseBtn.disabled=true;pauseBtn.classList.remove('active');nextBtn.disabled=true;if(stageBtn)stageBtn.disabled=true;if(randomBtn)randomBtn.disabled=true;}else if(gs===S.RUNNING){pauseBtn.textContent='⏸️ 暂停';pauseBtn.disabled=false;pauseBtn.classList.remove('active');}else if(gs===S.PAUSED){pauseBtn.textContent='▶ 继续';pauseBtn.disabled=false;pauseBtn.classList.add('active');}else{pauseBtn.disabled=true;pauseBtn.classList.remove('active');}
    // 小昭姊/妹切换按钮：显示状态跟着 adjustMode + 队里有无小昭走（实现与 DOM 在 ui/706 / ui/709）
    const fnXz = GlobalStore.getUIHandler('syncXiaoZhaoSwitchBtn');
    if (typeof fnXz === 'function') fnXz();
    // 机制弟子切换按钮：贴弟子格子定位，摆位/换位/换人后都要重新对齐（ui/709）
    const fnDs = GlobalStore.getUIHandler('syncDiscipleSwitchBtn');
    if (typeof fnDs === 'function') fnDs();
}

function enableAllButtons() { document.querySelectorAll('.controls button').forEach(b => b.disabled = false); updateButtons(); updateSpeedButtons(); }
function updateDebugUI() { let panel=document.getElementById('debugPanel'); const debugMode = getState.debugMode(); if(debugMode){if(panel)panel.style.display='flex';}else{if(panel)panel.style.display='none';} }

export { updateBuffSlots, updateAutoModeButton, updateButtons, enableAllButtons, updateDebugUI };
