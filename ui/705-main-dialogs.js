// ui/705-main-dialogs.js — 主界面弹窗（战报 / 音乐 / 投票 / 倒计时 / 日志工具）
// 预估字节数：约 17.6 KB（18031 字节）
// V6.7.1 | 2026-12-28 日志工具补「最近一回合」「关键事件」两个复制档
// V6.7.0 | 2026-12-25 战报弹窗拆至 ui/736-battle-report.js，705 保留同名转口
export const VER = 'ui/705-main-dialogs.js V6.7.1';
export { showBattleReport } from './736-battle-report.js';

import { showModal, showAlert, copyLogToClipboard } from './701-main-utils.js';
import { AudioManager } from '../modules/304-audio-manager.js';
import { GlobalStore, getPlayerContext } from '../infra/104-global-store.js';
import { getPerfParam } from '../core/223-perf-params.js';
import { CAMP_TYPES } from '../infra/106-battle-enums.js';
import { CONFIG } from '../core/201-config-5v5.js';
// 倒计时垃圾话弹幕：走信号通道，ui 层不 import fx 层功能函数
//   （原来靠调用方传 showDanmakuFn 进来，即 ui→fx 反向依赖）。
import { eventBus } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
// 2026-11-10 下线存档：新手引导已搬 archive/712-tutorial.js（恢复见 archive/README.md）；空实现保调用点不动
const stepVoteOpen = () => {};
const stepCountdown = () => {};
import { getBattleRecording, attachSaveBattleReportButton } from '../player/513-battle-export.js';
// 音乐设置弹窗
// 弹窗-音乐：BGM/音效音量+音源选择
export function showMusicPanel() {
    const existing = document.getElementById('musicPanelOverlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'musicPanelOverlay';
    overlay.className = 'modal-overlay';
    overlay.style.background = 'rgba(0,0,0,0.7)';

    const box = document.createElement('div');
    box.className = 'modal-box';
    box.style.cssText = 'max-width:380px;background:#1a1a2e;color:#eee;padding:20px;position:relative;';
    // 手机竖屏溢出修复：塞入解说区后面板超一屏，底部按钮被浏览器地址栏挡住——限高+内部滚动
    box.style.maxHeight = '82vh';
    box.style.overflowY = 'auto';
    box.style.webkitOverflowScrolling = 'touch';

    const title = document.createElement('div');
    title.textContent = '🎵 音乐设置';
    title.style.cssText = 'color:#ffd700;font-size:16px;font-weight:bold;margin-bottom:16px;cursor:pointer;user-select:none;';
    box.appendChild(title);

    // BGM 曲目选择（默认仅展示前两首；标题连点 5 次解锁隐藏曲目）
    let trackRow = document.createElement('div');
    trackRow.style.marginBottom = '12px';
    let hiddenUnlocked = false;
    let titleClicks = 0;

    function renderTracks() {
        const tracks = CONFIG.BGM_TRACKS || [];
        const shown = hiddenUnlocked ? tracks : tracks.slice(0, 2);
        trackRow.innerHTML = '<span style="display:block;margin-bottom:6px;">🎶 背景音乐曲目</span>';
        shown.forEach(t => {
            const label = document.createElement('label');
            label.style.display = 'block';
            label.style.margin = '4px 0';
            label.style.cursor = 'pointer';
            const radio = document.createElement('input');
            radio.type = 'radio'; radio.name = 'musicTrack'; radio.value = t.id;
            radio.checked = (AudioManager.currentBgmId === t.id);
            radio.onchange = () => {
                if (radio.checked) AudioManager.switchBgm(t.id);
            };
            label.appendChild(radio);
            label.appendChild(document.createTextNode(' ' + t.name));
            trackRow.appendChild(label);
        });
    }
    title.addEventListener('click', () => {
        titleClicks++;
        if (titleClicks >= 5 && !hiddenUnlocked) {
            hiddenUnlocked = true;
            renderTracks();
        }
    });
    renderTracks();
    box.appendChild(trackRow);

    const muteRow = document.createElement('div');
    muteRow.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;';
    muteRow.innerHTML = '<span>🔇 全局静音</span>';
    const muteCheck = document.createElement('input');
    muteCheck.type = 'checkbox';
    muteCheck.checked = false;
    muteCheck.style.width = '20px'; muteCheck.style.height = '20px';
    muteCheck.onchange = () => {
        if (muteCheck.checked) {
            AudioManager.pause();
            AudioManager.enabled = false;
        } else {
            AudioManager.enabled = true;
            AudioManager.play();
        }
    };
    muteRow.appendChild(muteCheck);
    box.appendChild(muteRow);

    const bgmRow = document.createElement('div');
    bgmRow.style.marginBottom = '12px';
    const savedVolText = Math.round(parseFloat(localStorage.getItem('ming_bgm_volume') || '0.5') * 100) + '%';
    bgmRow.innerHTML = '<span>🎼 背景音乐：<span id="musicBgmLabel">' + savedVolText + '</span></span>';
    const bgmSlider = document.createElement('input');
    bgmSlider.id = 'musicBgmSlider';
    bgmSlider.type = 'range'; bgmSlider.min = '0'; bgmSlider.max = '100';
    const savedVol = parseFloat(localStorage.getItem('ming_bgm_volume') || '0.5');
    bgmSlider.value = Math.round(savedVol * 100);
    bgmSlider.style.width = '100%';
    bgmSlider.oninput = () => {
        const vol = parseInt(bgmSlider.value) / 100;
        // BGM 已改 <audio>，只有 AudioManager.setVolume 一条路径（旧的 bgmGainNode/window 兜底已不存在）
        if (AudioManager && AudioManager.setVolume) AudioManager.setVolume(vol);
        try { localStorage.setItem('ming_bgm_volume', String(vol)); } catch (e) {}
        const label = document.getElementById('musicBgmLabel');
        if (label) label.textContent = Math.round(vol * 100) + '%';
    };
    bgmRow.appendChild(bgmSlider);
    box.appendChild(bgmRow);

    const sfxRow = document.createElement('div');
    sfxRow.style.marginBottom = '12px';
    sfxRow.innerHTML = '<span>💥 音效：<span id="musicSfxLabel">30%</span></span>';
    const sfxSlider = document.createElement('input');
    sfxSlider.type = 'range'; sfxSlider.min = '0'; sfxSlider.max = '100';
    sfxSlider.value = 30;
    sfxSlider.style.width = '100%';
    sfxSlider.oninput = () => {
        AudioManager.sfxVolume = parseInt(sfxSlider.value) / 100;
        document.getElementById('musicSfxLabel').textContent = Math.round(AudioManager.sfxVolume * 100) + '%';
    };
    sfxRow.appendChild(sfxSlider);
    box.appendChild(sfxRow);

    // 角色语音开关 + 独立音量（localStorage 持久化；关掉立即停播当前语音）
    const voiceToggleRow = document.createElement('div');
    voiceToggleRow.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;';
    voiceToggleRow.innerHTML = '<span>🎙️ 角色语音</span>';
    const voiceCheck = document.createElement('input');
    voiceCheck.type = 'checkbox';
    voiceCheck.checked = AudioManager.voiceEnabled !== false;
    voiceCheck.style.width = '20px'; voiceCheck.style.height = '20px';
    voiceCheck.onchange = () => {
        AudioManager.setVoiceEnabled(voiceCheck.checked);
    };
    voiceToggleRow.appendChild(voiceCheck);
    box.appendChild(voiceToggleRow);

    const voiceRow = document.createElement('div');
    voiceRow.style.marginBottom = '12px';
    const savedVoiceVol = (typeof AudioManager.voiceVolume === 'number' && isFinite(AudioManager.voiceVolume)) ? AudioManager.voiceVolume : 0.85;
    voiceRow.innerHTML = '<span>🔊 语音音量：<span id="musicVoiceLabel">' + Math.round(savedVoiceVol * 100) + '%</span></span>';
    const voiceSlider = document.createElement('input');
    voiceSlider.type = 'range'; voiceSlider.min = '0'; voiceSlider.max = '100';
    voiceSlider.value = Math.round(savedVoiceVol * 100);
    voiceSlider.style.width = '100%';
    voiceSlider.oninput = () => {
        const vol = parseInt(voiceSlider.value) / 100;
        AudioManager.setVoiceVolume(vol);
        const label = document.getElementById('musicVoiceLabel');
        if (label) label.textContent = Math.round(vol * 100) + '%';
    };
    voiceRow.appendChild(voiceSlider);
    box.appendChild(voiceRow);

    const sourceRow = document.createElement('div');
    sourceRow.style.marginBottom = '12px';
    sourceRow.innerHTML = '<span style="display:block;margin-bottom:6px;">📻 音源选择</span>';
    const sources = ['local', 'mute'];
    const labels = ['本地', '静音'];
    sources.forEach((src, idx) => {
        const label = document.createElement('label');
        label.style.marginRight = '12px';
        const radio = document.createElement('input');
        radio.type = 'radio'; radio.name = 'musicSource'; radio.value = src;
        radio.checked = (AudioManager.currentSource === src);
        radio.onchange = () => {
            if (radio.checked) {
                AudioManager.switchSource(src);
                if (src === 'mute') {
                    muteCheck.checked = true;
                    AudioManager.enabled = false;
                } else {
                    muteCheck.checked = false;
                    AudioManager.enabled = true;
                }
            }
        };
        label.appendChild(radio);
        label.appendChild(document.createTextNode(' ' + labels[idx]));
        sourceRow.appendChild(label);
    });
    box.appendChild(sourceRow);

    const bottomClose = document.createElement('button');
    bottomClose.textContent = '关闭';
    bottomClose.style.cssText = 'display:block;width:100%;margin-top:12px;padding:10px;background:#444;color:#fff;border:none;border-radius:6px;font-size:14px;cursor:pointer;';
    bottomClose.onclick = () => overlay.remove();
    box.appendChild(bottomClose);

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.remove();
    });
}

// 投票弹窗
// 弹窗-投票：战斗前预测胜负（张无忌双倍）
export function showVoteDialog(callback, battleHasZhang) {
    let hasZhang = battleHasZhang || false;
    let text = '你看好哪边？' + (hasZhang ? ' (张无忌在场，猜对双倍积分!)' : '');
    let mainBtn = document.getElementById('btnMain');
    if (mainBtn) mainBtn.disabled = true;
    showModal(text, [
        {text:'六大派', value:'六大派', cls:'enemy'},
        {text:'明教', value:'明教', cls:'ming'},
        {text:'放弃', value:'skip', cls:'skip'}
    ], (choice) => {
        GlobalStore.set('voteChoice', choice);
        if (choice === '明教') document.getElementById('labelAlly').textContent = '🚩明 教';
        else if (choice === '六大派') document.getElementById('labelEnemy').textContent = '🚩六大派';
        document.getElementById('voteModalOverlay')?.remove();
        if (callback) callback(choice);
    }, true, false);
    stepVoteOpen();
}

// 倒计时
// 弹窗-倒计时：3-2-1动画+垃圾话弹幕
//   弹幕走信号通道（FX_SIGNALS.DANMAKU），ui 层不再接 fx 层的 showDanmaku 函数当参数。
export async function showCountdown(trashTalkAlly, trashTalkEnemy, randFn, autoScrollLogFn) {
    stepCountdown();
    let nums = ['3', '2', '1'];
    let mainBtn = document.getElementById('btnMain');
    mainBtn.disabled = true;
    // 每跳时长读参数表（countdownTick），按当前 speed 档位；取不到回落 700
    const tick = getPerfParam('countdownTick', GlobalStore.get('speed') || 300) || 700;
    for (let i = 0; i < nums.length; i++) {
        let div = document.createElement('div');
        div.className = 'countdown-num';
        div.textContent = nums[i];
        document.body.appendChild(div);
        await new Promise(r => setTimeout(r, tick));
        if (div.parentNode) div.parentNode.removeChild(div);
        if (i === 0) {
            let t = trashTalkAlly[randFn(0, trashTalkAlly.length - 1)];
            eventBus.emit(FX_SIGNALS.DANMAKU, { unit: {camp:CAMP_TYPES.ALLY, pos:5}, text: t });
            let l = document.getElementById('log');
            let d = document.createElement('div');
            d.innerHTML = `<span class="blue">🗯️ 明教：${t}</span><br>`;
            l.appendChild(d);
            autoScrollLogFn();
        }
        if (i === 1) {
            let t = trashTalkEnemy[randFn(0, trashTalkEnemy.length - 1)];
            eventBus.emit(FX_SIGNALS.DANMAKU, { unit: {camp:CAMP_TYPES.ENEMY, pos:5}, text: t });
            let l = document.getElementById('log');
            let d = document.createElement('div');
            d.innerHTML = `<span class="orange">🗯️ 六大派：${t}</span><br>`;
            l.appendChild(d);
            autoScrollLogFn();
        }
        await new Promise(r => setTimeout(r, Math.round(tick * 0.7)));
    }
}

// 日志工具弹窗（从 ui/709 迁入，2026-10-14）：68↔76 的循环引用就断在这里——
//   68 不再 import 76（本函数搬走后 68 里没人用 startReplayFromFile），
//   本文件也不 import 76（回放入口经 UIHandler 通道取，见下方 onclick），
//   61 的 bindCopyLogButton 改从本文件引（见 61 的 import 改动）。
export function bindCopyLogButton(showModal, copyLogToClipboard) {
    document.getElementById('copyLog').addEventListener('click', () => {
        // 移除已有弹窗
        const existing = document.getElementById('logPanelOverlay');
        if (existing) existing.remove();

        const overlay = document.createElement('div');
        overlay.id = 'logPanelOverlay';
        overlay.className = 'modal-overlay';
        overlay.style.background = 'rgba(0,0,0,0.7)';

        const box = document.createElement('div');
        box.className = 'modal-box';
        box.style.cssText = 'max-width:340px;background:var(--c-dark);color:#eee;padding:20px;position:relative;border:2px solid var(--c-gold-bright);border-radius:12px;';

        // 标题
        const title = document.createElement('div');
        title.textContent = '📋 日志工具';
        title.style.cssText = 'color:var(--c-gold-bright);font-size:16px;font-weight:bold;margin-bottom:16px;text-align:center;';
        box.appendChild(title);

        // ── 日志复制区 ──
        const copySection = document.createElement('div');
        copySection.style.cssText = 'margin-bottom:12px;';
        copySection.innerHTML = '<div style="color:#aaa;font-size:11px;margin-bottom:6px;">📝 日志复制</div>';

        const copyBtns = [
            { text: '📋 普通日志', value: 'normal', desc: '不含详细计算行，含阵容与统计' },
            { text: '📋 全部日志', value: 'all', desc: '包含详细计算行' },
            { text: '📋 最新15行', value: 'recent15', desc: '最近15条记录' },
            { text: '📋 最近一回合', value: 'lastRound', desc: '只复制最后一回合' },
            { text: '🔥 关键事件', value: 'key', desc: '阵亡/控制/闪避/上限变化等关键行' }
        ];
        copyBtns.forEach(b => {
            const btn = document.createElement('button');
            btn.textContent = b.text;
            btn.title = b.desc;
            btn.style.cssText = 'display:block;width:100%;margin-bottom:4px;padding:8px;background:#2a2a4e;color:#eee;border:1px solid #555;border-radius:6px;font-size:12px;cursor:pointer;text-align:left;';
            btn.onclick = () => {
                overlay.remove();
                copyLogToClipboard(b.value);
            };
            copySection.appendChild(btn);
        });
        box.appendChild(copySection);

        // ── 战报区 ──
        const replaySection = document.createElement('div');
        replaySection.style.cssText = 'margin-bottom:12px;';
        replaySection.innerHTML = '<div style="color:#aaa;font-size:11px;margin-bottom:6px;">🎬 战报回放</div>';

        const replayBtnRow = document.createElement('div');
        replayBtnRow.style.cssText = 'display:flex;gap:4px;align-items:stretch;';
        attachSaveBattleReportButton(replayBtnRow, () => getBattleRecording());
        // attach 出来的按钮自带大按钮样式，压成面板小号
        const saveBtn = replayBtnRow.querySelector('button');
        if (saveBtn) saveBtn.style.cssText = 'flex:1;padding:8px;background:#6a1b9a;color:#fff;border:none;border-radius:6px;font-size:12px;cursor:pointer;font-weight:bold;';

        const playFileBtn = document.createElement('button');
        playFileBtn.textContent = '📂 播放战报文件';
        playFileBtn.style.cssText = 'flex:1;padding:8px;background:#2a2a4e;color:#eee;border:1px solid #6a1b9a;border-radius:6px;font-size:12px;cursor:pointer;';
        playFileBtn.onclick = () => {
            overlay.remove();
            // 回放入口走 UIHandler 通道（76 顶层注册）：本文件不 import 76，避免 63→64→76→63 成环
            const fn = GlobalStore.getUIHandler('startReplayFromFile');
            if (typeof fn === 'function') fn();
        };
        replayBtnRow.appendChild(playFileBtn);
        replaySection.appendChild(replayBtnRow);
        box.appendChild(replaySection);

        // ── 分隔线 ──
        const divider = document.createElement('div');
        divider.style.cssText = 'border-top:1px solid #444;margin:12px 0;';
        box.appendChild(divider);

        // ── 关闭按钮 ──
        const closeBtn = document.createElement('button');
        closeBtn.textContent = '关闭';
        closeBtn.style.cssText = 'display:block;width:100%;padding:8px;background:#444;color:#fff;border:none;border-radius:6px;font-size:12px;cursor:pointer;';
        closeBtn.onclick = () => overlay.remove();
        box.appendChild(closeBtn);

        overlay.appendChild(box);
        document.body.appendChild(overlay);

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) overlay.remove();
        });
    });
}