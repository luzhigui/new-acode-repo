// ui/731-perf-preview.js — 性能面板参数预览：样式注入、独立预览引擎、18 项演示剧本与副标题（从 ui/721 拆出）
// 预估字节数：约 1.8 KB（1835 字节）
// V1.0.0 | 2026-12-25 从 ui/721-perf-panel.js 拆出预览相关代码（721 只留弹窗壳/刻度存储/面板 UI）
// V1.1.0 | 2026-12-25 预览样式文本拆至 ui/738-perf-preview-style.js
// V1.2.0 | 2026-12-25 预览引擎/演示剧本拆至 ui/740 与 ui/741，731 保留样式注入与兼容转口
// V1.2.1 | 2026-12-25 PV_MS 改从真正声明处 ui/740 转口（原误从 741 转口导致模块加载 SyntaxError）
export const VER = 'ui/731-perf-preview.js V1.2.1';
import { PV_PREVIEW_CSS } from './738-perf-preview-style.js';

// ══════════════════════════════════════════════════════════════
// 参数预览（点标签弹出演示）—— 样式与剧本照抄网页端 demo
//   面板打开时游戏时钟冻结（isPaused），故全部走独立的 setTimeout / rAF，不用 clock。
//   demo 是独立页面，类名极其通用（.ov/.box/.unit/.bar…），直接注入游戏 head 会全局污染，
//   这里一律加 pv- 前缀；样式数值、动画曲线、关键帧节奏均与 demo 一致。
// ══════════════════════════════════════════════════════════════
let _pvStyleInjected = false;
export function injectPvStyle() {
    if (_pvStyleInjected) return;
    _pvStyleInjected = true;
    const st = document.createElement('style');
    st.id = 'pvStyle';
    st.textContent = PV_PREVIEW_CSS;
    document.head.appendChild(st);
}

export { pvClear, pvLater, pvVal, PV_MS } from './740-perf-preview-kit.js';
export { PV, pvSubtitle } from './741-perf-preview-demos.js';
