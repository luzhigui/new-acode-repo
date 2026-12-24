// ui/727-hanlisa-aim-geom.js — 寒离飒舞台通用工具与几何/拳头常量（从 ui/720 拆出，无 DOM 依赖）
// 预估字节数：约 5 KB
// V1.0.0 | 2026-12-24 新建：通用工具/凸包/拳头路径/TIER_F 迁出
export const VER = 'ui/727-hanlisa-aim-geom.js V1.0.0';

/* ================= 一、demo 通用工具（逐字照搬 131） ================= */
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const TAU = Math.PI * 2;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const hotTop = h => hex(255, 150 + 105 * h, 70 + 185 * h);
const hotMid = h => hex(255, 70 + 130 * h, 20);
const glowHex = h => hex(255, 90 + 120 * h, 30);
const F_DARK = '#601408', STK = '#2d0a02';

const FIST = "M -16.6,-4.5 Q -16.1,-5.7 -14.7,-6.8 Q -13.2,-8.0 -13.1,-11.8 Q -13.1,-15.6 -12.6,-16.4 Q -12.1,-17.2 -11.2,-17.6 Q -10.3,-18.1 -9.1,-18.0 Q -7.9,-17.9 -7.0,-17.2 Q -6.1,-16.5 -5.7,-16.5 Q -5.3,-16.5 -4.3,-17.1 Q -3.3,-17.8 -2.1,-17.8 Q -0.9,-17.8 0.6,-16.6 Q 2.0,-15.4 4.3,-15.4 Q 6.6,-15.4 7.3,-15.1 Q 8.1,-14.7 9.0,-13.6 Q 9.9,-12.6 11.2,-12.6 Q 12.4,-12.6 13.2,-12.2 Q 14.0,-11.9 15.1,-10.4 Q 16.2,-9.0 16.6,-6.7 Q 17.0,-4.3 16.9,-1.9 Q 16.9,0.4 16.5,2.5 Q 16.1,4.5 15.3,6.6 Q 14.5,8.7 13.3,10.6 Q 12.1,12.6 11.8,15.8 Q 11.4,18.9 10.9,19.4 Q 10.4,20.0 0.5,19.9 Q -9.5,19.7 -9.8,19.2 Q -10.0,18.7 -10.2,15.8 Q -10.4,12.8 -13.0,8.3 Q -15.6,3.9 -16.1,2.0 Q -16.7,0.2 -16.9,-1.5 Q -17.0,-3.2 -17.0,-3.3 Q -17.0,-3.4 -16.6,-4.5 Z";
const RIDGE = "M -11,-14.8 Q -8,-16.4 -5.8,-14.0 M -3.5,-15.2 Q 0,-16.0 3.6,-13.0 M 6.5,-12.6 Q 10,-12.0 13.5,-9.8";
const GROOVE = "M -5.7,-15.6 L -6,-11.5 M 7.3,-14.1 L 7.6,-10.3 M 11.5,-11.6 L 11.8,-8.5";
const THUMBCREASE = "M -13.1,-11.6 Q -14.6,-6 -14.8,-1.5";

function hull(pts) {
    if (pts.length < 3) return pts.slice();
    pts = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    lo.pop(); up.pop();
    return lo.concat(up);
}
function polyPath(pts) {
    if (!pts.length) return '';
    return 'M ' + pts.map(p => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' L ') + ' Z';
}
function scalePoly(pts, apex, s) {
    return pts.map(p => ({ x: apex.x + (p.x - apex.x) * s, y: apex.y + (p.y - apex.y) * s }));
}
const TIER_F = { direct: 1.0, eight: 1.0, colFront: 1.0, rowFront: 1.0, near: 0.85, colSecond: 0.85, far: 0.72, colRest: 0.72, rowBack: 0.72 };

export { clamp, lerp, easeOut, TAU, mulberry32, hex, hotTop, hotMid, glowHex, F_DARK, STK, FIST, RIDGE, GROOVE, THUMBCREASE, hull, polyPath, scalePoly, TIER_F };
