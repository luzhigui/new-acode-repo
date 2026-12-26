// ui/734-lineup-controls.js — 阵容管理/投票浮层/小昭切换/弟子面板/棋盘点击绑定（从 ui/709 拆出）
// 预估字节数：约 19.6 KB（20042 字节）
// V1.0.0 | 2026-12-25 从 ui/709-ui-controls.js 拆出阵容与棋子交互绑定，709 保留兼容转口

export const VER = 'ui/734-lineup-controls.js V1.0.0';
import { hasHeroFlag } from '../core/202-unit.js';
import { getState, setState, GlobalStore, getPlayerContext } from '../infra/104-global-store.js';
import { resetBattleTransientState, isDeadFlag } from '../core/218-state-keys.js';
import { updateUI, renderGrid, setRenderStore } from './703-ui-render-5v5-test.js';
import { clearAllEffects } from '../player/503-player-core.js';
import { resetBattleRuntime } from './715-reset-runtime.js';
import { CAMP_TYPES } from '../infra/106-battle-enums.js';
import { AudioManager } from '../modules/304-audio-manager.js';
import { onAnyButtonClick, restoreSpeedFromScroll } from './718-speed-controls.js';
import { saveAllyLineup, clearAllyLineup, listAllyLineups, useAllyLineup, deleteAllyLineup } from '../modules/354-ally-lineup-store.js';

// 阵容管理弹窗（2026-11-20）：一个「📋 阵容」按钮管全部——保存多套、看列表、设为下局、删除。
//   存档只锁「谁上场、站几号位」，属性与海克斯照常随机；选定后下一局建队生效。
const _escText = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function showLineupModal() {
    const old = document.getElementById('lineupModalOverlay');
    if (old) old.remove();
    const overlay = document.createElement('div');
    overlay.id = 'lineupModalOverlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:9999;';
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
    const card = document.createElement('div');
    card.style.cssText = 'width:min(560px,92vw);max-height:80vh;overflow:auto;background:#1e2229;color:#e8e8e8;border:1px solid #3a4150;border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.6;';
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    const btnCss = 'background:#2b3240;color:#e8e8e8;border:1px solid #3a4150;border-radius:6px;padding:4px 10px;cursor:pointer;font-size:12px;';

    const render = () => {
        const d = listAllyLineups();
        const rows = d.items.length ? d.items.map(it => {
            const fmtSide = (list) => (list || []).map(u => `${u.name}${u.pos ? `(${u.pos})` : ''}`).join('、');
            const when = new Date(it.at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
            const active = it.id === d.activeId;
            const enemyLine = Array.isArray(it.enemyUnits) && it.enemyUnits.length
                ? `<div style="color:#b7bdc9;font-size:12px;margin:2px 0 6px;">敌方：${_escText(fmtSide(it.enemyUnits))}</div>`
                : '';
            return `<div style="border:1px solid ${active ? '#4f8cff' : '#333a46'};border-radius:8px;padding:8px 10px;margin:8px 0;background:${active ? 'rgba(79,140,255,.12)' : 'transparent'};">
                <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
                    <b>${active ? '✅ ' : ''}${_escText(it.name)}</b>
                    <span style="color:#8b93a3;font-size:12px;">${it.units.length}+${(it.enemyUnits || []).length} 人 · ${when}</span>
                </div>
                <div style="color:#b7bdc9;font-size:12px;margin:4px 0 2px;">明教：${_escText(fmtSide(it.units))}</div>
                ${enemyLine}
                <div style="display:flex;gap:6px;">
                    <button data-use="${it.id}" style="${btnCss}" ${active ? 'disabled' : ''}>${active ? '下一局使用中' : '设为下局'}</button>
                    <button data-del="${it.id}" style="${btnCss}color:#ff7b7b;">删除</button>
                </div>
            </div>`;
        }).join('') : '<div style="color:#8b93a3;padding:10px 0;">还没有存档，先在下面保存当前阵容。</div>';

        card.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;">
                <b style="font-size:15px;">📋 阵容管理</b>
                <button data-close="1" style="${btnCss}">✕</button>
            </div>
            <div style="color:#8b93a3;font-size:12px;margin:6px 0 10px;">存双方名单与站位（明教+六大派）；属性、海克斯仍随机。选定后下一局开局生效。</div>
            <div style="display:flex;gap:6px;margin-bottom:6px;">
                <input id="lineupNameInput" placeholder="给这套阵容起个名（可不填）" style="flex:1;background:#151920;color:#e8e8e8;border:1px solid #3a4150;border-radius:6px;padding:6px 8px;">
                <button data-save="1" style="${btnCss}">💾 保存双方阵容</button>
            </div>
            <div style="border-top:1px solid #2c323d;margin:10px 0;"></div>
            ${rows}
            <div style="margin-top:10px;text-align:right;"><button data-clear="1" style="${btnCss}color:#ffb86b;">清除启用（下局随机）</button></div>
        `;

        card.querySelector('[data-close]').onclick = close;
        card.querySelector('[data-save]').onclick = () => {
            const input = card.querySelector('#lineupNameInput');
            const ui = getState.UI();
            const n = saveAllyLineup(ui.allyTeam, input ? input.value : '', ui.enemyTeam, GlobalStore.get('currentStage'));
            if (!n) alert('当前没有可保存的阵容');
            render();
        };
        card.querySelectorAll('[data-use]').forEach(b => { b.onclick = () => { useAllyLineup(b.dataset.use); render(); }; });
        card.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => { deleteAllyLineup(b.dataset.del); render(); }; });
        card.querySelector('[data-clear]').onclick = () => { clearAllyLineup(); render(); };
    };
    render();
}

// 阵容按钮（2026-11-20 合并）：点一下开弹窗，保存/选用/删除都在里面
export function bindLineupButtons() {
    const btn = document.getElementById('btnSaveLineup');
    if (!btn) return;
    btn.addEventListener('click', () => {
        onAnyButtonClick();
        showLineupModal();
    });
}

export function bindVoteFloat() {
    document.getElementById('voteFloat').addEventListener('click', function () {
        const overlay = document.getElementById('voteModalOverlay');
        if (overlay) { overlay.style.display = 'flex'; this.style.display = 'none'; }
    });
}

// 小昭姊/妹摆位切换按钮：贴着小昭格子右上角外侧（2026-11-06 二改）。
//   原先固定在右侧中部，会飘在格子区与日志区之间、偶尔压到相邻格；
//   改成动态定位到小昭格子的右上角外侧，无论她在几号位、无论从机视角行序镜像，都贴着她。
//   显示/隐藏与位置更新都由 ui/706 的 syncXiaoZhaoSwitchBtn 统一处理（updateButtons 末尾调它），
//   本函数只负责「建 DOM + 绑点击 + 绑窗口尺寸变化重算位置」。
// 按钮 DOM 缓存：按钮只建一次，ui/706 的 syncXiaoZhaoSwitchBtn 每轮 updateButtons 都要用它，
//   走缓存就不必每次 getElementById；缓存为空（还没 bind）时才回查 DOM。
let _xzSwitchBtn = null;
export function getXiaoZhaoSwitchBtn() {
    if (!_xzSwitchBtn) _xzSwitchBtn = document.getElementById('xiaoZhaoSwitchBtn');
    return _xzSwitchBtn;
}

export function bindXiaoZhaoSwitchButton() {
    if (document.getElementById('xiaoZhaoSwitchBtn')) return;   // 幂等
    const btn = document.createElement('button');
    btn.id = 'xiaoZhaoSwitchBtn';
    _xzSwitchBtn = btn;
    // position:fixed + JS 设 left/top；初始 left/top 写 0，syncXiaoZhaoSwitchBtn 会立刻覆盖
    btn.style.cssText = 'position:fixed;left:0;top:0;width:32px;height:32px;border-radius:50%;'
        + 'background:rgba(30,30,30,0.88);border:2px solid #ffd700;font-size:16px;line-height:1;'
        + 'display:none;align-items:center;justify-content:center;z-index:9999;cursor:pointer;'
        + 'box-shadow:0 2px 10px rgba(0,0,0,0.45);color:#fff;padding:0;'
        + 'touch-action:manipulation;';
    btn.addEventListener('click', (e) => {
        e.stopPropagation();   // 防冒泡到格子 click（虽然按钮不在格子里，保险）
        const fn = GlobalStore.getUIHandler('switchXiaoZhaoForm');
        if (typeof fn === 'function') fn();
    });
    document.body.appendChild(btn);
    // 窗口尺寸变（移动端地址栏收起/横竖屏切换）→ 格子 rect 变，按钮要跟着重新对齐
    if (!window.__xzSwitchBtnResizeBound) {
        window.__xzSwitchBtnResizeBound = true;
        window.addEventListener('resize', () => {
            const fn = GlobalStore.getUIHandler('syncXiaoZhaoSwitchBtn');
            if (typeof fn === 'function') fn();
        });
    }
}

// ========== 机制弟子四选一切换按钮（2026-11-24） ==========
// 每局固定只出 1 个机制弟子；摆位阶段点弟子格子右上角的 🎭，弹四宫格，一次点击直达目标。
// 自 V7.11.1 | 2026-11-24 老板口径：改成和小昭一样贴着弟子格子右上角外侧；选完自动收起面板，
//   再点按钮 / 点空白处也能收起（原版固定钉右下角且打开后只能再点按钮关）。
// 自 V7.12.0 | 2026-11-27 老板口径：按钮改成**按弟子动态生成 N 个**——测试局塞几个弟子就几个按钮，
//   点谁换谁（原来单例只认第一个弟子，其余换不了）。
export const DISCIPLE_NAMES = ['反伤弟子', '木桩弟子', '拼命弟子', '防化弟子'];
const DISCIPLE_ICONS = { 反伤弟子: '🪞', 木桩弟子: '🪵', 拼命弟子: '🩸', 防化弟子: '🧪' };
const _discipleBtns = new Map();   // uid -> 按钮
let _disciplePanel = null;
let _discipleTargetUid = null;     // 当前四宫格要替换的弟子 uid

function ensureDiscipleBtn(uid) {
    let btn = _discipleBtns.get(uid);
    if (btn) return btn;
    btn = document.createElement('button');
    btn.className = 'discipleSwitchBtn';
    btn.style.cssText = 'position:fixed;left:0;top:0;width:32px;height:32px;border-radius:50%;'
        + 'background:rgba(30,30,30,0.88);border:2px solid #ffd700;font-size:16px;line-height:1;'
        + 'display:none;align-items:center;justify-content:center;z-index:9999;cursor:pointer;'
        + 'box-shadow:0 2px 10px rgba(0,0,0,0.45);color:#fff;padding:0;touch-action:manipulation;';
    btn.addEventListener('click', (e) => { e.stopPropagation(); toggleDisciplePanel(uid); });
    document.body.appendChild(btn);
    _discipleBtns.set(uid, btn);
    return btn;
}

function ensureDisciplePanel() {
    if (_disciplePanel) return _disciplePanel;
    const panel = document.createElement('div');
    panel.id = 'discipleSwitchPanel';
    panel.style.cssText = 'position:fixed;left:0;top:0;display:none;grid-template-columns:repeat(2,68px);'
        + 'gap:6px;padding:8px;background:rgba(20,20,20,0.94);border:1px solid #7ad;border-radius:10px;z-index:10000;';
    document.body.appendChild(panel);
    _disciplePanel = panel;
    return panel;
}

function hideDisciplePanel() {
    if (_disciplePanel) _disciplePanel.style.display = 'none';
}

// 面板贴着按钮下方展开；按钮在屏幕下半部时翻到上方，避免出屏
function positionDisciplePanel() {
    const btn = _discipleBtns.get(_discipleTargetUid);
    const panel = ensureDisciplePanel();
    if (!btn) return;
    const b = btn.getBoundingClientRect();
    const pw = 152, ph = 132;
    let left = b.left - pw + b.width;
    let top = b.bottom + 6;
    if (left < 4) left = 4;
    if (left + pw > window.innerWidth - 4) left = window.innerWidth - pw - 4;
    if (top + ph > window.innerHeight - 4) top = Math.max(4, b.top - ph - 6);
    panel.style.left = Math.round(left) + 'px';
    panel.style.top = Math.round(top) + 'px';
}

function renderDisciplePanel() {
    const panel = ensureDisciplePanel();
    const UI = GlobalStore.get('UI');
    const cur = ((UI && UI.allyTeam) || []).find(u => u && u.uid === _discipleTargetUid);
    panel.innerHTML = '';
    DISCIPLE_NAMES.forEach(n => {
        const on = !!(cur && cur.name === n);
        const cell = document.createElement('button');
        cell.textContent = (DISCIPLE_ICONS[n] || '·') + '\n' + n.replace('弟子', '');
        cell.style.cssText = 'width:68px;height:54px;border-radius:8px;cursor:pointer;font-size:11px;color:#fff;'
            + 'white-space:pre-line;line-height:1.35;padding:0;'
            + 'background:' + (on ? 'rgba(255,215,0,0.22)' : 'rgba(60,60,60,0.9)') + ';'
            + 'border:1px solid ' + (on ? '#ffd700' : '#555') + ';';
        cell.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const fn = GlobalStore.getUIHandler('switchDisciple');
            if (typeof fn === 'function') fn(n, _discipleTargetUid);
            hideDisciplePanel();   // 选完即收
        });
        panel.appendChild(cell);
    });
}

export function toggleDisciplePanel(uid) {
    if (!GlobalStore.get('adjustMode')) return;   // 只在摆位阶段可用
    const panel = ensureDisciplePanel();
    if (panel.style.display === 'grid' && _discipleTargetUid === uid) { hideDisciplePanel(); return; }
    _discipleTargetUid = uid;
    renderDisciplePanel();
    panel.style.display = 'grid';
    positionDisciplePanel();
}

export function syncDiscipleSwitchBtn() {
    const isAdjust = !!GlobalStore.get('adjustMode');
    const UI = GlobalStore.get('UI');
    const team = (UI && Array.isArray(UI.allyTeam)) ? UI.allyTeam : [];
    // 摆位阶段：每个机制弟子各一个按钮；不在摆位 / 没弟子 → 全部收起
    const disciples = isAdjust ? team.filter(u => u && DISCIPLE_NAMES.includes(u.name)) : [];
    const aliveUids = new Set(disciples.map(u => u.uid));
    for (const [uid, btn] of [..._discipleBtns]) {
        if (aliveUids.has(uid)) continue;
        btn.remove();
        _discipleBtns.delete(uid);
    }
    if (!disciples.length) {
        hideDisciplePanel();
        _discipleTargetUid = null;
        return;
    }
    disciples.forEach((cur) => {
        const btn = ensureDiscipleBtn(cur.uid);
        const cell = document.querySelector(`#allyGrid [data-uid="${cur.uid}"]`);
        if (!cell) { btn.style.display = 'none'; return; }
        const r = cell.getBoundingClientRect();
        btn.style.left = Math.round(r.right - 38) + 'px';
        btn.style.top = Math.round(r.top - 6) + 'px';
        btn.style.display = 'flex';
        btn.textContent = DISCIPLE_ICONS[cur.name] || '🎭';
        btn.title = `切换机制弟子（当前 ${cur.name}）`;
    });
    if (_disciplePanel && _disciplePanel.style.display === 'grid') {
        if (_discipleTargetUid && aliveUids.has(_discipleTargetUid)) positionDisciplePanel();
        else hideDisciplePanel();
    }
}

export function bindDiscipleSwitchButton() {
    if (window.__discipleSwitchBound) return;   // 幂等
    window.__discipleSwitchBound = true;
    GlobalStore.setUIHandler('syncDiscipleSwitchBtn', syncDiscipleSwitchBtn);
    // 点面板/任意弟子按钮以外的空白处收起面板
    document.addEventListener('click', (e) => {
        if (!_disciplePanel || _disciplePanel.style.display !== 'grid') return;
        if (e.target.closest && (e.target.closest('#discipleSwitchPanel') || e.target.closest('.discipleSwitchBtn'))) return;
        hideDisciplePanel();
    }, true);
    // 窗口尺寸变（移动端地址栏收起/横竖屏）→ 重新贴格子
    if (!window.__discipleSwitchBtnResizeBound) {
        window.__discipleSwitchBtnResizeBound = true;
        window.addEventListener('resize', () => syncDiscipleSwitchBtn());
    }
}

// 站位交换权限：
//   单机           → 只有明教网格可调
//   本地双人 PVP   → 两队都可调（同屏排兵）
//   联网 PVP       → 各管一队：房主只明教、从机只六大派
export function bindGridClick(getState, setState, updateUI) {
    bindGrid(getState, setState, updateUI, 'allyGrid', CAMP_TYPES.ALLY);
    bindGrid(getState, setState, updateUI, 'enemyGrid', CAMP_TYPES.ENEMY);
}

function bindGrid(getState, setState, updateUI, gridId, camp) {
    const grid = document.getElementById(gridId);
    if (!grid) return;
    grid.addEventListener('click', function (e) {
        if (!getState.adjustMode()) return;
        const netRole = GlobalStore.get('netRole');
        if (netRole === 'host' && camp === CAMP_TYPES.ENEMY) return;
        if (netRole === 'guest' && camp === CAMP_TYPES.ALLY) return;
        if (!netRole && camp === CAMP_TYPES.ENEMY) return;
        const cell = e.target.closest('.cell');
        if (!cell) return;
        const pos = parseInt(cell.dataset.pos);
        if (isNaN(pos)) return;
        const currentUI = getState.UI();
        const team = camp === CAMP_TYPES.ENEMY ? currentUI.enemyTeam : currentUI.allyTeam;
        const unit = team.find(u => u.pos === pos);
        if (unit?.fixed) { cell.classList.add('cell-blocked'); setTimeout(() => cell.classList.remove('cell-blocked'), 500); return; }
        if (getState.selectedAdjustPos() === null) {
            setState.selectedAdjustPos(pos);
        } else {
            const targetUnit = team.find(u => u.pos === pos);
            if (targetUnit?.fixed) { cell.classList.add('cell-blocked'); setTimeout(() => cell.classList.remove('cell-blocked'), 500); setState.selectedAdjustPos(null); updateUI(); return; }
            const posA = getState.selectedAdjustPos();
            const posB = pos;
            const unitA = team.find(u => u.pos === posA);
            const unitB = team.find(u => u.pos === posB);
            if (unitA?.fixed || unitB?.fixed) return;
            // 张无忌 5 号位保护仅明教适用
            if (camp === CAMP_TYPES.ALLY) {
                const zhang = team.find(u => hasHeroFlag(u, 'isZhang'));
                if (zhang?.pos === 5) {
                    const tempMap = {};
                    team.forEach(u => { if (u.alive || isDeadFlag(u)) tempMap[u.pos] = u; });
                    if (unitA) tempMap[posB] = unitA;
                    if (unitB) tempMap[posA] = unitB;
                    if (!unitB) delete tempMap[posA];
                    if (!unitA) delete tempMap[posB];
                    if (!tempMap[2]?.alive) {
                        const zhangCell = document.querySelector('#allyGrid .cell[data-pos="5"]');
                        if (zhangCell) { zhangCell.classList.add('cell-protected'); setTimeout(() => zhangCell.classList.remove('cell-protected'), 600); }
                        return;
                    }
                }
            }
            if (unitA) unitA.pos = posB;
            if (unitB) unitB.pos = posA;
            setState.selectedAdjustPos(null);
            // 联网摆位实时同步：交换成功就把本阵营站位发给对面。
            // 不发的话房主挪明教从机看不到（要等开战第一条 step 才跳正），从机「准备」后再挪人房主手里还是旧站位
            const fnSync = GlobalStore.getUIHandler('syncNetPositions');
            if (typeof fnSync === 'function') fnSync(camp);
        }
        updateUI();
        // 摆位换位后必须再对齐「机制弟子四选一」浮钮（它按弟子格子右上角定位，只认 updateButtons 的重定位）
        //   原来只 updateUI()，按钮钉在换位前的坐标上（老板 2026-11-27 报「换位后那个圆 logo 停在原格子」）
        const fnBtnAfterSwap = GlobalStore.getUIHandler('updateButtons');
        if (typeof fnBtnAfterSwap === 'function') fnBtnAfterSwap();
    });
}

// 导出：bind* 全部为 export（顶部直接导出）；77/78 的符号经顶部 re-export 转出
