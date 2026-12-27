// ui/736-battle-report.js — 战报弹窗（战斗统计展示+导出，从 ui/705 拆出）
// 预估字节数：约 12.3 KB（12636 字节）
// V1.0.1 | 2026-12-27 标题/复制文案兼容平局（不再显示「平局获胜」）
// V1.0.0 | 2026-12-25 从 ui/705-main-dialogs.js 拆出 showBattleReport，705 保留兼容转口

export const VER = 'ui/736-battle-report.js V1.0.1';
import { hasHeroFlag } from '../core/202-unit.js';
import { showModal, showAlert, copyLogToClipboard } from './701-main-utils.js';
import { AudioManager } from '../modules/304-audio-manager.js';
import { GlobalStore, getPlayerContext } from '../infra/104-global-store.js';
import { getPerfParam } from '../core/223-perf-params.js';
import { CAMP_TYPES } from '../infra/106-battle-enums.js';
import { CONFIG } from '../core/201-config-5v5.js';
import { eventBus } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { getBattleRecording, attachSaveBattleReportButton } from '../player/513-battle-export.js';

// 弹窗-战报：战斗结束统计数据展示+导出
export function showBattleReport(battleResultForInfo) {
    // 不在 GAMEOVER 状态不弹窗
    if (getPlayerContext().gs !== 'GAMEOVER') return;
    // 清理旧战报残留，避免旧 overlay 拦截
    const oldOverlay = document.getElementById('battleReportOverlay');
    if (oldOverlay) oldOverlay.remove();
    const oldFloat = document.getElementById('battleReportFloat');
    if (oldFloat) oldFloat.remove();
    // 去 window 桥：直接走 playerContext
    const _pc = getPlayerContext();
    if (_pc && _pc.updateScoreBadge) _pc.updateScoreBadge();

    // 数据源统一走 battleResultForInfo（含已被 3 秒清理机制移除的死单位快照）
    // c.UI 是开局前快照，GAMEOVER 时已过时，不再作为 fallback
    if (!battleResultForInfo || !battleResultForInfo.ally || !battleResultForInfo.enemy) {
        console.error('[showBattleReport] battleResultForInfo 缺失，无法生成战报');
        return;
    }
    let ally = battleResultForInfo.ally;
    let enemy = battleResultForInfo.enemy;
    let allUnits = [...ally, ...enemy];
    let winner = battleResultForInfo.winner;

    let overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.style.background = 'rgba(0,0,0,0.85)';
    overlay.id = 'battleReportOverlay';

    let box = document.createElement('div');
    box.className = 'modal-box';
    box.style.cssText = 'background:#1a1a2e;border:2px solid #ffd700;border-radius:12px;padding:20px;max-width:min(580px,94vw);max-height:90vh;box-sizing:border-box;color:#eee;position:relative;display:flex;flex-direction:column;overflow:hidden;';

    // 最小化按钮挂在 box 内右上角（而非 overlay 上），避免出现在屏幕右上角
    let minimizeBtn = document.createElement('span');
    minimizeBtn.innerHTML = '∧';
    minimizeBtn.style.cssText = 'position:absolute;top:6px;right:10px;cursor:pointer;font-size:18px;color:#ffd700;z-index:10;font-weight:bold;';
    minimizeBtn.onclick = () => {
        overlay.style.display = 'none';
        let floatBtn = document.createElement('div');
        floatBtn.id = 'battleReportFloat';
        floatBtn.className = 'vote-float';
        floatBtn.style.display = 'flex';
        floatBtn.style.right = '20px';
        floatBtn.style.bottom = '60px';
        floatBtn.title = '恢复战报';
        floatBtn.innerHTML = '📊';
        floatBtn.addEventListener('click', () => {
            overlay.style.display = 'flex';
            floatBtn.remove();
        });
        document.body.appendChild(floatBtn);
    };
    box.appendChild(minimizeBtn);
    
    let title = document.createElement('div');
    title.style.cssText = 'color:#ffd700;font-size:18px;font-weight:bold;text-align:center;margin-bottom:12px;flex-shrink:0;';
    title.textContent = '战斗结束 · ' + (winner === '平局' ? '平局' : winner + '获胜');
    box.appendChild(title);
    
    // 排序按钮横排三枚：输出 / 承伤 / 治疗，点击即按该列排序
    let sortBy = 'dmgDealt';
    const sortBtns = {};
    const sortBtnDiv = document.createElement('div');
    sortBtnDiv.style.cssText = 'display:flex;gap:8px;margin-bottom:8px;flex-shrink:0;';
    [['dmgDealt', '按输出排序'], ['dmgTaken', '按承伤排序'], ['healDone', '按治疗排序']].forEach(([key, label]) => {
        const btn = document.createElement('button');
        btn.textContent = label;
        btn.style.cssText = 'background:#3a3a6e;color:#eee;border:1px solid #555;padding:6px 14px;border-radius:4px;cursor:pointer;';
        btn.onclick = () => { sortBy = key; renderTable(); };
        sortBtns[key] = btn;
        sortBtnDiv.appendChild(btn);
    });
    box.appendChild(sortBtnDiv);
    
    let tableDiv = document.createElement('div');
    tableDiv.style.cssText = 'flex:1 1 auto;min-height:0;min-width:0;overflow:auto;';
    box.appendChild(tableDiv);

    function renderTable() {
        tableDiv.innerHTML = '';
        let sorted = [...allUnits].sort((a,b) => (b[sortBy]||0) - (a[sortBy]||0));
        // 当前排序按钮高亮，其余恢复默认色
        Object.entries(sortBtns).forEach(([key, btn]) => {
            btn.style.background = key === sortBy ? '#6a5acd' : '#3a3a6e';
        });
        let table = document.createElement('table');
        table.style.cssText = 'width:100%;font-size:12px;color:#ddd;border-collapse:collapse;';
        table.innerHTML = `
            <tr style="background:#2a2a4e;color:#ffd700;">
                <th style="min-width:120px;padding:3px 10px;">名称（阵营·职业）</th><th style="padding:3px 10px;">输出</th><th style="padding:3px 10px;">承伤</th><th style="padding:3px 10px;">治疗</th><th style="padding:3px 10px;">闪避</th><th style="padding:3px 10px;">暴击</th><th style="padding:3px 10px;">存活回合</th><th style="padding:3px 10px;">状态</th>
            </tr>`;
        sorted.forEach(u => {
            let row = document.createElement('tr');
            row.style.borderBottom = '1px solid #333';
            row.innerHTML = `
                <td style="font-size:11px;padding:3px 10px;">${u.camp===CAMP_TYPES.ALLY?'🔵':''}${u.name}${hasHeroFlag(u, 'isZhang')?'·无忌':''}${hasHeroFlag(u, 'isWei')?'·蝠王':''} <span style="color:#888;">${u.role}</span></td>
                <td style="padding:3px 10px;white-space:nowrap;">${Math.round(u.dmgDealt||0)}</td>
                <td style="padding:3px 10px;white-space:nowrap;">${Math.round(u.dmgTaken||0)}</td>
                <td style="padding:3px 10px;white-space:nowrap;">${Math.round(u.healDone||0)}</td>
                <td style="padding:3px 10px;white-space:nowrap;">${Math.round(u.dodgeCount||0)}</td>
                <td style="padding:3px 10px;white-space:nowrap;">${Math.round(u.critCount||0)}</td>
                <td style="padding:3px 10px;white-space:nowrap;">${Math.round(u.survivedRounds||0)}</td>
                <td style="padding:3px 10px;white-space:nowrap;">${u.alive?'✅存活':'💀阵亡'}</td>`;
            table.appendChild(row);
        });
        tableDiv.appendChild(table);
    }
    renderTable();

    // 本局实际起播台词记录（player/513 写入各 step.voiceLines）
    const recForVoices = getBattleRecording();
    const voiceLines = [];
    if (recForVoices && Array.isArray(recForVoices.steps)) {
        recForVoices.steps.forEach((s, idx) => {
            (s && Array.isArray(s.voiceLines) ? s.voiceLines : []).forEach(v => {
                if (v && v.text) voiceLines.push({ step: idx + 1, name: v.name || '', text: v.text });
            });
        });
    }
    const voiceBox = document.createElement('details');
    voiceBox.style.cssText = 'margin-top:8px;flex-shrink:0;font-size:12px;color:#cfcfe8;';
    const voiceSummary = document.createElement('summary');
    voiceSummary.style.cssText = 'cursor:pointer;color:#bb9cff;font-weight:bold;';
    voiceSummary.textContent = `🔊 本局台词记录（${voiceLines.length}）`;
    voiceBox.appendChild(voiceSummary);
    const voiceListDiv = document.createElement('div');
    voiceListDiv.style.cssText = 'max-height:140px;overflow:auto;margin-top:6px;padding:6px 8px;background:#14142a;border:1px solid #333;border-radius:4px;line-height:1.6;';
    if (voiceLines.length) {
        voiceListDiv.innerHTML = voiceLines.map(v =>
            `<div><span style="color:#888;">第${v.step}步</span> ${v.name ? `<span style="color:#ffd700;">${v.name}</span>：` : ''}${v.text}</div>`
        ).join('');
    } else {
        voiceListDiv.textContent = '本局未记录到实际起播台词';
        voiceListDiv.style.color = '#888';
    }
    voiceBox.appendChild(voiceListDiv);
    box.appendChild(voiceBox);
    
    let btnDiv = document.createElement('div');
    btnDiv.style.cssText = 'display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;flex-shrink:0;';

    // 整场回放文件：取本局录制（GAMEOVER 时 finishBattleRecording 已定稿）
    attachSaveBattleReportButton(btnDiv, () => getBattleRecording());

    let copyBtn = document.createElement('button');
    copyBtn.textContent = '📋 复制战报';
    copyBtn.style.cssText = 'background:#4caf50;color:#fff;border:none;padding:8px 16px;border-radius:4px;cursor:pointer;font-weight:bold;';
    copyBtn.onclick = () => {
        let text = '战斗结果：' + (winner === '平局' ? '平局' : winner + '获胜') + '\n\n';
        text += '--- 明教 ---\n';
        ally.forEach(u => {
            text += `${u.name}(${u.role}) 输出${Math.round(u.dmgDealt||0)} 承伤${Math.round(u.dmgTaken||0)} 治疗${Math.round(u.healDone||0)} 闪避${Math.round(u.dodgeCount||0)} 暴击${Math.round(u.critCount||0)} ${u.alive?'存活':'阵亡'}\n`;
        });
        text += '\n--- 六大派 ---\n';
        enemy.forEach(u => {
            text += `${u.name}(${u.role}) 输出${Math.round(u.dmgDealt||0)} 承伤${Math.round(u.dmgTaken||0)} 治疗${Math.round(u.healDone||0)} 闪避${Math.round(u.dodgeCount||0)} 暴击${Math.round(u.critCount||0)} ${u.alive?'存活':'阵亡'}\n`;
        });
        // 终极兼容方案：Clipboard API 失败则降级为 execCommand
        const fallbackCopy = (txt) => {
            const ta = document.createElement('textarea');
            ta.value = txt;
            ta.style.cssText = 'position:fixed;left:0;top:0;opacity:0;';
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            try {
                const ok = document.execCommand('copy');
                if (ok) showAlert('战报已复制');
                else showAlert('复制失败，请长按文本手动复制');
            } catch (e) {
                showAlert('复制失败，请长按文本手动复制');
            }
            document.body.removeChild(ta);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => showAlert('战报已复制')).catch(() => fallbackCopy(text));
        } else {
            fallbackCopy(text);
        }
    };
    btnDiv.appendChild(copyBtn);
    
    let closeBtn = document.createElement('button');
    closeBtn.textContent = '关闭';
    closeBtn.style.cssText = 'background:#666;color:#fff;border:none;padding:8px 16px;border-radius:4px;cursor:pointer;font-weight:bold;';
    closeBtn.onclick = () => {
        overlay.style.display = 'none';
        // 已有浮动按钮则复用
        let floatBtn = document.getElementById('battleReportFloat');
        if (!floatBtn) {
            floatBtn = document.createElement('div');
            floatBtn.id = 'battleReportFloat';
            floatBtn.className = 'vote-float';
            floatBtn.style.display = 'flex';
            floatBtn.style.right = '20px';
            floatBtn.style.bottom = '100px';
            floatBtn.title = '恢复战报';
            floatBtn.innerHTML = '📊';
            floatBtn.addEventListener('click', () => {
                overlay.style.display = 'flex';
                floatBtn.remove();
            });
            // 游戏重置时自动销毁
            const unsubscribe = GlobalStore.on('gs', (newGs) => {
                if (newGs === 'IDLE') {
                    if (floatBtn.parentNode) floatBtn.remove();
                    unsubscribe();
                }
            });
            document.body.appendChild(floatBtn);
        }
    };
    btnDiv.appendChild(closeBtn);
    
    box.appendChild(btnDiv);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
}
