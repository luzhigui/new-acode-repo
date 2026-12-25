// ui/721-perf-panel.js — 自定义档（8x）参数面板
// 预估字节数：约 16.9 KB（17348 字节）
// V3.5.0 | 2026-12-25 预览样式/引擎/18 项演示/副标题拆至 ui/731-perf-preview.js，本文件只留弹窗壳、刻度存储与参数面板 UI
export const VER = 'ui/721-perf-panel.js V3.5.0';

import { GlobalStore } from '../infra/104-global-store.js';
import { clock } from '../infra/103-clock.js';
import { getPerfParams, setPerfParams, resetPerfParams, getNoTableScale, setNoTableScale, resetNoTableScale, SPEED_TIER_LABELS } from '../core/223-perf-params.js';
import { PV, PV_MS, pvVal, pvSubtitle, pvClear, pvLater, injectPvStyle } from './731-perf-preview.js';

const TIER = '50';           // 自定义档 = 8x
const LS_KEY = 'ming_perf_custom_8x_v1';

// ── 弹窗外壳 ──
let _pvCloseTimer = 0;
function openPV(key) {
    if (!PV[key]) return;
    injectPvStyle();
    closePV();

    const v = pvVal(key);

    const ov = document.createElement('div');
    ov.className = 'pv-ov';
    ov.id = 'pvOverlay';
    ov.innerHTML =
        '<div class="pv-box">' +
        '<div class="pv-bhead"><div class="pv-bt"></div><div class="pv-bs"></div></div>' +
        '<div class="pv-stage" id="pvStage"></div>' +
        '<div class="pv-bfoot">点击任意处关闭</div>' +
        '</div>';
    // stopPropagation：预览遮罩在面板遮罩之上，不拦会冒泡到面板 →
    //   面板误判「点空白」把自己关掉，顺带解除 isPaused，游戏就跑起来了。
    ov.addEventListener('click', (e) => { e.stopPropagation(); closePV(); });
    document.body.appendChild(ov);

    const stage = ov.querySelector('#pvStage');
    // 先让 stage 可见，才能量出 clientWidth
    ov.classList.add('show');

    const unit = PV_MS.has(key) ? 'ms' : '';
    ov.querySelector('.pv-bt').innerHTML =
        (LABELS[key] || key) + ' <em>· ' + v + unit + '</em>';
    ov.querySelector('.pv-bs').textContent = pvSubtitle(key, v, stage);

    // 兜底：最长 12 秒强制关闭
    _pvCloseTimer = setTimeout(() => closePV(), 12000);

    pvLater(() => {
        try {
            PV[key](stage, v, () => closePV());
        } catch (e) {
            console.error('[perfPanel] 预览出错:', key, e);
            closePV();
        }
    }, 30);
}

function closePV() {
    if (_pvCloseTimer) { clearTimeout(_pvCloseTimer); _pvCloseTimer = 0; }
    pvClear();
    const ov = document.getElementById('pvOverlay');
    if (ov && ov.parentNode) ov.remove();
}

// 四档刻度：滑块停 0/1/2/3，分别取参数表这四列的出厂值。
//   label 拼上倍速名（读 SPEED_TIER_LABELS）：面板上显示「慢 · 0.5x / 正常 · 2x / 快 · 4x / 极快 · 8x」，
//   和主界面按钮文字对得上，不用再回头查参数表列名。
const STOPS = [
    { idx: 0, label: '慢 · ' + SPEED_TIER_LABELS['800'],   key: '800' },
    { idx: 1, label: '正常 · ' + SPEED_TIER_LABELS['300'], key: '300' },   // 正常 = 2x（用户日常档）
    { idx: 2, label: '快 · ' + SPEED_TIER_LABELS['150'],   key: '150' },
    { idx: 3, label: '极快 · ' + SPEED_TIER_LABELS['50'],  key: '50'  },
];

const LABELS = {
    charMs: '每字时长', lineGap: '普通行间隔', lineGapSys: '系统行停留', lineGapFx: '攻击效果行',
    floatLife: '飘字存活', bubbleLife: '气泡存活',
    moveDur: '位移总时长', moveStart: '位移起手',
    crashSpeed: '飞撞速度', arrowSpeed: '飞箭速度', meteorSpeed: '流星速度',
    clawSpeed: '白骨爪速度', clawStart: '白骨爪起手',
    closeHitDur: '贴身图标',
    dashDur: '冲刺演出', burstDur: '轰拳爆发', bulletDur: '子弹时间',
    countdownTick: '倒计时每跳', corpseDelay: '清尸延迟',
};

// 第 B 类清单（未进表、跟随倍速的演出）。由扫描结果填入，供「ⓘ」按钮展示。
//   列在这里只是给人看，不参与计算——速度由「未进表倍率」统一控制。
const NO_TABLE_LIST = [
    '蝶变飞出 / 飞回（fx/607）', '蛛变升天 / 降落（fx/607）',
    '蛛袭扑击（fx/607）', '惑心换位（fx/604）',
    '击退 / 推挤（fx/605）', '狮吼冲击波（fx/613）',
    '胖远桥金锥 / 打歪（fx/614）', '护罩碎裂（fx/617）',
    '死亡画笔 / 各类横幅气泡（fx/609 · fx/601）',
    '寒离飒蓄力起手（fx/612）', '动作层连击 / 起跳收尾（render/420）',
    'Buff 面板提示 / 事件提示（player/502 · player/508）',
];

// 速度类参数（px/ms，越大越快）。其余参数都是时间类（ms，越大越慢）。
// 不再维护写死的数值表：直接以 core/223 的 '300' 列（即外部 2x 档）为基准动态计算。
// 时间类：慢 ×2 / 正常 ×1 / 快 ×0.6 / 极快 ×0.4
// 速度类：慢 ×0.5 / 正常 ×1 / 快 ×1.6 / 极快 ×2.4
const SPEED_KEYS = new Set(['crashSpeed', 'arrowSpeed', 'meteorSpeed', 'clawSpeed']);

// 出厂默认刻度（用户实机调定）：0=慢 1=正常 2=快 3=极快
//   与 core/223 的 '50' 列无关——面板加载时 applyAllStops() 会按这张表把 '50' 列写成对应档位的值。
const DEFAULT_STOPS = Object.freeze({
    charMs: 1,
    lineGap: 1,
    lineGapSys: 1,
    lineGapFx: 1,
    floatLife: 1,
    bubbleLife: 1,
    moveDur: 1,
    moveStart: 1,
    crashSpeed: 1,
    arrowSpeed: 1,
    meteorSpeed: 1,
    clawSpeed: 1,
    clawStart: 1,
    closeHitDur: 1,
    dashDur: 1,
    burstDur: 1,
    bulletDur: 1,
    countdownTick: 1,
    corpseDelay: 1,
});

// 当前每项的刻度索引（0~3）；无存档 / 恢复默认时取 DEFAULT_STOPS
let _stops = Object.assign({}, DEFAULT_STOPS);

function loadFromStorage() {
    try {
        const raw = localStorage.getItem(LS_KEY);
        if (!raw) return;
        const data = JSON.parse(raw);
        if (!data || typeof data !== 'object') return;
        // 旧版存档存的是原始数值（毫秒 / px per ms），不是 0~3 刻度 —— 整份作废，按出厂默认刻度走
        let valid = true;
        for (const k of Object.keys(data)) {
            if (k === '_noTableScale') continue;
            if (!LABELS[k] || typeof data[k] !== 'number') continue;
            const n = data[k];
            if (!(n >= 0 && n <= 3) || n !== Math.floor(n)) { valid = false; break; }
        }
        if (!valid) return;
        if (typeof data._noTableScale === 'number') setNoTableScale(data._noTableScale);
        for (const k of Object.keys(data)) {
            if (k === '_noTableScale') continue;
            if (LABELS[k] && typeof data[k] === 'number') _stops[k] = data[k];
        }
    } catch (e) { /* 坏档忽略 */ }
}

function saveToStorage() {
    try {
        const out = { _noTableScale: getNoTableScale() };
        for (const k of Object.keys(LABELS)) out[k] = _stops[k] ?? DEFAULT_STOPS[k] ?? 1;
        localStorage.setItem(LS_KEY, JSON.stringify(out));
        return true;
    } catch (e) { return false; }
}

// 把某一项的刻度索引换算成参数表对应列的值，写进 '50' 列。
// 基准值取自 getPerfParams()[key]['300']，确保无论何时，「正常」档都跟外部 2x 完全一致。
function applyStop(key, idx) {
    const baseVal = getPerfParams()[key]?.['300'];
    if (typeof baseVal !== 'number') return;

    const isSpeed = SPEED_KEYS.has(key);
    let v = baseVal;

    if (isSpeed) {
        if (idx === 0) v = baseVal * 0.5;       // 慢
        else if (idx === 2) v = baseVal * 1.6;  // 快
        else if (idx === 3) v = baseVal * 2.4;  // 极快
    } else {
        if (idx === 0) v = baseVal * 2.0;       // 慢（时间变长）
        else if (idx === 2) v = baseVal * 0.6;  // 快（时间变短）
        else if (idx === 3) v = baseVal * 0.4;  // 极快
    }

    // 取整：速度类保留两位小数，时间类取整数
    v = isSpeed ? Math.round(v * 100) / 100 : Math.round(v);

    const patch = {};
    patch[key] = {};
    patch[key][TIER] = v;
    setPerfParams(patch);
}

function applyAllStops() {
    for (const k of Object.keys(LABELS)) {
        if (_stops[k] == null) _stops[k] = DEFAULT_STOPS[k] ?? 1;
        applyStop(k, _stops[k]);
    }
}

function makeBtn(text, bg, onClick) {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = `flex:1;padding:9px 2px;border:none;border-radius:6px;font-size:12px;cursor:pointer;font-weight:bold;background:${bg};color:#fff;`;
    b.onclick = onClick;
    return b;
}

function openPanel() {
    const old = document.getElementById('perfPanelOverlay');
    if (old) old.remove();

    // 启用面板专属暂停源。
    //   原先写裸变量 syncPauseState：本文件从未 import 它，typeof 对未声明变量静默返回 'undefined'，
    //   等于永远不调，panelPaused 设了但 isPaused 没设、clock 不暂停。改走 UIHandler 通道
    //   （702 顶层已注册 'syncPauseState' → 719 的 syncPauseState），与 722-buff-tooltip 同款写法。
    GlobalStore.set('panelPaused', true);
    const fnPause = GlobalStore.getUIHandler('syncPauseState');
    if (typeof fnPause === 'function') fnPause();

    const overlay = document.createElement('div');
    overlay.id = 'perfPanelOverlay';
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '100040';

    const box = document.createElement('div');
    box.className = 'modal-box';
    // 三段布局：flex 竖排，中间区 flex:1 + overflow
    box.style.cssText = 'max-width:420px;width:94vw;height:72vh;padding:0;text-align:left;display:flex;flex-direction:column;overflow:hidden;';

    // ── 头（固定） ──
    const head = document.createElement('div');
    head.style.cssText = 'flex-shrink:0;padding:14px 14px 10px;border-bottom:2px solid #e8d5b0;';
    const title = document.createElement('div');
    title.textContent = '⚙ 自定义档（8x） v3.3.0';
    title.style.cssText = 'font-size:15px;font-weight:bold;color:#5c4033;text-align:center;margin-bottom:10px;';
    head.appendChild(title);

    // 第一行：未进表倍率
    const nr = document.createElement('div');
    nr.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 0;';
    const nrLabel = document.createElement('span');
    nrLabel.textContent = '未进表倍率';
    nrLabel.style.cssText = 'font-size:11px;color:#5c4033;width:86px;flex-shrink:0;';
    const nrSel = document.createElement('select');
    nrSel.style.cssText = 'flex:1;padding:5px;border:1px solid #ccc;border-radius:5px;font-size:12px;background:#fff;';
    [[0.5,'0.5 慢'],[1,'1 原速'],[2,'2 快'],[4,'4 极快']].forEach(([v, t]) => {
        const o = document.createElement('option');
        o.value = String(v); o.textContent = t;
        if (Math.abs(getNoTableScale() - v) < 0.001) o.selected = true;
        nrSel.appendChild(o);
    });
    nrSel.onchange = () => {
        const v = parseFloat(nrSel.value);
        setNoTableScale(v);
        // 立即生效：当前就在自定义档，直接改时钟倍率，不必重开面板/重切档位
        if (GlobalStore.get('speed') === 50) clock.setTimescale(getNoTableScale());
    };
    nr.appendChild(nrLabel); nr.appendChild(nrSel);
    head.appendChild(nr);

    const info = document.createElement('div');
    info.style.cssText = 'display:flex;align-items:center;gap:6px;padding:2px 0 0;';
    const infoBtn = makeBtn('ⓘ 哪些不进表', '#8b7355', () => {
        alert('以下演出不进参数表，速度由上面的「未进表倍率」统一控制：\n\n' + NO_TABLE_LIST.map(s => '· ' + s).join('\n'));
    });
    infoBtn.style.cssText += 'font-size:10px;padding:5px 2px;';
    info.appendChild(infoBtn);
    head.appendChild(info);
    box.appendChild(head);

    // ── 中（滚动） ──
    const mid = document.createElement('div');
    mid.style.cssText = 'flex:1;overflow-y:auto;padding:4px 14px;';

    for (const key of Object.keys(LABELS)) {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:9px 2px;min-height:44px;border-bottom:1px solid #eee;';

        const label = document.createElement('span');
        label.textContent = LABELS[key];
        // 可点：弹出该项的演示（值取当前 8x 档实际生效值）
        label.className = 'pv-lbl';
        label.style.cssText = 'font-size:11px;color:#5c4033;width:78px;flex-shrink:0;';
        label.addEventListener('click', (ev) => {
            ev.stopPropagation();
            openPV(key);
        });

        const slider = document.createElement('input');
        slider.type = 'range';
        slider.min = '0'; slider.max = '3'; slider.step = '1';
        slider.value = String(_stops[key] ?? DEFAULT_STOPS[key] ?? 1);
        slider.style.cssText = 'flex:1;accent-color:#b8860b;min-width:0;height:26px;';

        const val = document.createElement('span');
        val.style.cssText = 'font-size:11px;color:#8b7355;width:34px;text-align:right;flex-shrink:0;';
        val.textContent = STOPS[_stops[key] ?? DEFAULT_STOPS[key] ?? 1].label;

        slider.oninput = () => {
            const idx = Math.max(0, Math.min(3, parseInt(slider.value, 10) || 0));
            _stops[key] = idx;
            val.textContent = STOPS[idx].label;
            applyStop(key, idx);
        };

        row.append(label, slider, val);
        mid.appendChild(row);
    }
    box.appendChild(mid);

    // ── 底（固定） ──
    const foot = document.createElement('div');
    foot.style.cssText = 'flex-shrink:0;padding:10px 14px 14px;border-top:2px solid #e8d5b0;background:var(--c-panel,#fdf5e6);';

    const row1 = document.createElement('div');
    row1.style.cssText = 'display:flex;gap:6px;';
    row1.appendChild(makeBtn('💾 保存', '#4caf50', () => {
        alert(saveToStorage() ? '✅ 已保存' : '保存失败');
    }));
    row1.appendChild(makeBtn('📤 导出', '#1e6bb8', exportJson));
    row1.appendChild(makeBtn('📥 导入', '#8e44ad', importJson));
    foot.appendChild(row1);

    const row2 = document.createElement('div');
    row2.style.cssText = 'display:flex;gap:6px;margin-top:6px;';
    row2.appendChild(makeBtn('↺ 恢复默认', '#95a5a6', () => {
        if (!confirm('恢复所有项为出厂默认并清掉本地存档？')) return;
        try { localStorage.removeItem(LS_KEY); } catch (e) {}
        _stops = Object.assign({}, DEFAULT_STOPS);
        resetNoTableScale();
        resetPerfParams();
        applyAllStops();            // 必须：resetPerfParams 把 '50' 列还原成 core 出厂值，
                                    //   不跑这一步，面板显示的刻度与实际生效值会脱节
        clock.setTimescale(getNoTableScale());
        overlay.remove();
        openPanel();
    }));
    row2.appendChild(makeBtn('关闭', '#666', closePanel));
    foot.appendChild(row2);

    box.appendChild(foot);

    overlay.appendChild(box);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closePanel(); });
    document.body.appendChild(overlay);
}

function closePanel() {
    const overlay = document.getElementById('perfPanelOverlay');
    if (overlay) overlay.remove();

    // 撤销面板专属暂停源（主按钮的暂停状态不受任何影响）。同上：改走 UIHandler 通道。
    GlobalStore.set('panelPaused', false);
    const fnResume = GlobalStore.getUIHandler('syncPauseState');
    if (typeof fnResume === 'function') fnResume();
}

function exportJson() {
    const out = { _noTableScale: getNoTableScale() };
    for (const k of Object.keys(LABELS)) out[k] = _stops[k] ?? 1;
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'custom-8x-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function importJson() {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = async () => {
        const f = inp.files && inp.files[0];
        if (!f) return;
        try {
            const data = JSON.parse(await f.text());
            if (typeof data._noTableScale === 'number') setNoTableScale(data._noTableScale);
            // 先复位到出厂默认，再用文件里有的项覆盖（缺项 → 新默认，不再落到「正常」）
            _stops = Object.assign({}, DEFAULT_STOPS);
            for (const k of Object.keys(data)) {
                if (k === '_noTableScale') continue;
                if (LABELS[k] && typeof data[k] === 'number') _stops[k] = Math.max(0, Math.min(3, data[k] | 0));
            }
            applyAllStops();
            if (GlobalStore.get('speed') === 50) clock.setTimescale(getNoTableScale());
            const overlay = document.getElementById('perfPanelOverlay');
            if (overlay) overlay.remove();
            openPanel();
            alert('✅ 已导入');
        } catch (e) { alert('导入失败: ' + e.message); }
    };
    inp.click();
}

GlobalStore.setUIHandler('openPerfPanel', openPanel);

loadFromStorage();
applyAllStops();   // 把刻度落地成 '50' 列的实际值（无存档 = DEFAULT_STOPS）
