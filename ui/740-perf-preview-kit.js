// ui/740-perf-preview-kit.js — 性能预览独立时钟引擎与 .pv-* 小工具（从 ui/731 拆出）
// 预估字节数：约 3.1 KB（3222 字节）
// V1.0.0 | 2026-12-25 从 ui/731-perf-preview.js 拆出预览定时器/rAF/元素工厂
// V1.0.1 | 2026-12-25 补 export PV_MS（从 731 拆出时留在本文件但漏导出，731 转口取不到）
import { getPerfParams } from '../core/223-perf-params.js';
export const VER = 'ui/740-perf-preview-kit.js V1.0.1';

// ── 预览引擎（独立于游戏时钟）──
let _pvTimers = [];
let _pvRaf = 0;
export function pvClear() {
    _pvTimers.forEach(clearTimeout); _pvTimers = [];
    if (_pvRaf) { cancelAnimationFrame(_pvRaf); _pvRaf = 0; }
    const st = document.getElementById('pvStage');
    if (st) st.innerHTML = '';
}
export function pvLater(fn, ms) { _pvTimers.push(setTimeout(fn, ms)); }
export function pvRequestFrame(fn) { _pvRaf = requestAnimationFrame(fn); return _pvRaf; }

export function pvEl(host, cls, css, html) {
    const d = document.createElement('div');
    if (cls) d.className = cls;
    if (css) d.style.cssText = css;
    if (html != null) d.innerHTML = html;
    host.appendChild(d);
    return d;
}

// 取 8x 档当前实际值（预览与真值同源）
export function pvVal(k) { return (getPerfParams()[k] || {})['50'] || 0; }

/* 两格战场：左明教 / 右六大派 */
export function pvField(stage) {
    const w = stage.clientWidth || 330;
    const L = pvEl(stage, 'pv-unit', 'left:12px;top:58px', '明教');
    const R = pvEl(stage, 'pv-unit enemy', `left:${w - 12 - 66}px;top:58px`, '六大派');
    return {
        L, R, w,
        x0: 12 + 66,               // 左格右缘
        x1: w - 12 - 66 - 32,      // 右格左缘 - 飞行物宽
    };
}

export function pvLogbox(stage) { return pvEl(stage, 'pv-logbox'); }

/* 飘字：CSS 动画跑 life 毫秒，到时移除 */
export function pvFloat(stage, x, y, text, cls, life) {
    const d = pvEl(stage, 'pv-pop ' + cls,
        `left:${x}px;top:${y}px;animation-duration:${life}ms`, text);
    pvLater(() => { if (d.parentNode) d.remove(); }, life + 150);
    return d;
}

/* 横向飞行：kind = block / arrow / meteor / claw */
export function pvFly(stage, kind, x0, x1, y, dur, onEnd) {
    const cls = {
        block: 'pv-flyer block',
        arrow: 'pv-flyer arrow',
        meteor: 'pv-flyer arrow meteor',
        claw: 'pv-flyer claw'
    }[kind];
    const inner = (kind === 'arrow' || kind === 'meteor') ? '<i></i>' : '';
    const d = pvEl(stage, cls, `left:${x0}px;top:${y}px`, inner);
    const t0 = performance.now();
    const step = () => {
        const p = Math.min(1, (performance.now() - t0) / Math.max(30, dur));
        const e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        d.style.left = (x0 + (x1 - x0) * e) + 'px';
        if (p < 1) _pvRaf = requestAnimationFrame(step);
        else { d.style.opacity = '0'; d.style.transition = 'opacity .12s'; if (onEnd) onEnd(); }
    };
    _pvRaf = requestAnimationFrame(step);
    return d;
}

// 标题是否带 ms 后缀：四个 px/ms 速度项不带
export const PV_MS = new Set(['charMs', 'lineGap', 'lineGapSys', 'lineGapFx', 'floatLife', 'bubbleLife',
    'moveDur', 'moveStart', 'clawStart', 'closeHitDur', 'dashDur', 'burstDur',
    'bulletDur', 'countdownTick', 'corpseDelay']);
