// fx/625-dash-diag.js — 唐文亮冲刺演出诊断钩子（从 fx/616 拆出）
// 预估字节数：约 2.6 KB（2650 字节）
export const VER = 'fx/625-dash-diag.js V1.0.0';

import { clock } from '../infra/103-clock.js';
// ── 冲刺演出诊断钩子（2026-11-20 老板要求：卡住时自动反馈，不用手敲命令）──
//   演出每推进一步就记一笔；超过 8 秒没推进 → 自动把播放器状态写进 window.__DASH_DIAG__.stuck
//   并 console.warn。下次卡住只需截图/复制控制台那一条。
export function dashDiag(stage) {
    if (typeof window === 'undefined') return;
    const d = window.__DASH_DIAG__ || (window.__DASH_DIAG__ = { marks: [], stuck: null });
    d.active = true;
    d.lastAt = Date.now();
    d.lastStage = stage;
    d.marks.push({ stage, at: d.lastAt });
    if (d.marks.length > 60) d.marks.shift();
}
export function dashDiagDone() {
    if (typeof window !== 'undefined' && window.__DASH_DIAG__) window.__DASH_DIAG__.active = false;
}
let _dashWd = null;
export function ensureDashWatchdog() {
    if (_dashWd) return;
    _dashWd = setInterval(() => {
        const d = (typeof window !== 'undefined') ? window.__DASH_DIAG__ : null;
        if (!d || !d.active || d.stuck) return;
        const idle = Date.now() - (d.lastAt || 0);
        if (idle < 8000) return;
        const arrLen = (a) => (Array.isArray(a) ? a.length : -1);
        d.stuck = {
            stage: d.lastStage, idleMs: idle,
            paused: clock.paused, running: clock._running, fastForward: clock.fastForward,
            timescale: clock.timescale, now: clock.now, realNow: clock._realNow,
            tweens: arrLen(clock._tweens), realTweens: arrLen(clock._realTweens),
            waits: arrLen(clock._waits), realWaits: arrLen(clock._realWaits),
            at: new Date().toISOString()
        };
        console.warn('[dash] 冲刺演出停滞（>8s），诊断：window.__DASH_DIAG__', JSON.stringify(d.stuck));
    }, 3000);
}

