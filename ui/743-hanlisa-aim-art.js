// ui/743-hanlisa-aim-art.js — 寒离飒蓄意轰拳舞台的纯程序化图形生成（裂纹/能量条/碎石/拳头 SVG；从 ui/728 拆出）
// 预估字节数：约 8.9 KB（9100 字节）
// V1.0.0 | 2026-12-25 结构优化十九：从 ui/728-hanlisa-aim-stage.js 拆出无 DOM 依赖的生成函数
export const VER = 'ui/743-hanlisa-aim-art.js V1.0.0';

import { TAU, mulberry32, hotTop, hotMid, glowHex, F_DARK, FIST, RIDGE, GROOVE, THUMBCREASE } from './727-hanlisa-aim-geom.js';

/* 蓄力期地面径向裂纹（稳定生成，不随帧抖动） */
export function genRadialCracks(apex, R0, seed) {
    const rnd = mulberry32(seed), out = [];
    for (let i = 0; i < 12; i++) {
        let ang = (i / 12) * TAU + rnd() * 0.25;
        let r = 8 + rnd() * 14;
        const pts = [];
        for (let s = 0; s < 5; s++) {
            pts.push([apex.x + Math.cos(ang) * r, apex.y + Math.sin(ang) * r]);
            ang += (rnd() * 2 - 1) * 0.26;
            r += R0 * 0.12 * (0.5 + rnd() * 0.75);
        }
        out.push({ pts: pts, w: 0.7 + rnd() * 1.5 });
    }
    return out;
}

/* 能量旋涡条 */
export function genStreaks(R0, seed, fullHalf) {
    const rnd = mulberry32(seed), out = [];
    for (let i = 0; i < 18; i++) {
        out.push({
            aOff: (rnd() * 2 - 1) * fullHalf * 0.92,
            r0: 30 + rnd() * R0 * 0.55,
            dur: 620 + rnd() * 520,
            off: rnd() * 1000,
            turns: 1.0 + rnd() * 1.4,
            w: 1.1 + rnd() * 2.1
        });
    }
    return out;
}

/* 释放瞬间沿锥碎地裂纹 */
export function genConeCracks(apex, aim, ha, R0, seed) {
    const rnd = mulberry32(seed), out = [];
    const n = 6;
    for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0.5 : i / (n - 1);
        const baseAng = aim - ha * 0.72 + 2 * ha * 0.72 * t;
        let ang = baseAng + (rnd() * 2 - 1) * ha * 0.08;
        let r = R0 * (0.16 + rnd() * 0.34);
        const pts = [];
        for (let s = 0; s < 4; s++) {
            pts.push([apex.x + Math.cos(ang) * r, apex.y + Math.sin(ang) * r]);
            ang += (rnd() * 2 - 1) * 0.52;
            r += R0 * 0.055 * (0.4 + rnd() * 0.9);
        }
        out.push({ pts: pts, w: 0.6 + rnd() * 0.9 });
    }
    return out;
}

/* 碎石 */
export function genDebris(apex, aim, ha, R0, seed) {
    const rnd = mulberry32(seed), out = [];
    for (let i = 0; i < 36; i++) {
        const a = aim + (rnd() * 2 - 1) * ha;
        const r = 16 + rnd() * R0 * 0.55;
        const sp = 110 + rnd() * 330;
        out.push({
            x: apex.x + Math.cos(a) * r, y: apex.y + Math.sin(a) * r,
            vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 70,
            rot: rnd() * 360, spin: (rnd() * 2 - 1) * 760,
            c: rnd() < 0.55 ? '#8a5a2b' : '#dcc79c',
            dly: rnd() * 190
        });
    }
    return out;
}

/* 拳头图形（v25：FIST path + 火焰渐变 + halo + 描边 + 满蓄电弧） */
export function fistMarkup(x, y, ang, s, heat, alpha) {
    const deg = (ang + Math.PI / 2) * 180 / Math.PI;
    const u = 'H';   // defs id 后缀（overlay 单实例）
    const top = hotTop(heat);
    const mid = hotMid(heat);
    const gh = glowHex(heat);
    const stroke = heat < 0.5
        ? 'rgba(45,10,2,' + (0.85 * alpha).toFixed(3) + ')'
        : 'rgba(255,210,170,' + (0.85 * alpha).toFixed(3) + ')';
    const ridgeOp = (0.25 + 0.55 * heat).toFixed(2);
    const crack = heat > 0.30
        ? '<path d="M -8 -16 L -7 -10 L -5 -15 M 1 -17 L 2 -11 L 4 -16 M 9 -13 L 10 -8 L 11 -13" stroke="rgba(255,233,176,' + (0.35 + 0.4 * (heat - 0.30) / 0.70).toFixed(2) + ')" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
        : '';
    return '<g transform="translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ') rotate(' + deg.toFixed(1) + ') scale(' + s.toFixed(3) + ')" opacity="' + alpha.toFixed(3) + '">' +
        '<defs>' +
        '<linearGradient id="fG' + u + '" gradientUnits="userSpaceOnUse" x1="0" y1="-18" x2="0" y2="20">' +
        '<stop offset="0%" stop-color="' + top + '"/>' +
        '<stop offset="55%" stop-color="' + mid + '" stop-opacity="0.96"/>' +
        '<stop offset="100%" stop-color="' + F_DARK + '" stop-opacity="0.95"/>' +
        '</linearGradient>' +
        '<filter id="fB' + u + '" x="-60%" y="-60%" width="220%" height="220%">' +
        '<feGaussianBlur stdDeviation="' + (2 + 9 * heat).toFixed(1) + '"/>' +
        '</filter>' +
        '</defs>' +
        '<path d="' + FIST + '" fill="' + gh + '" fill-opacity="0.55" filter="url(#fB' + u + ')" transform="scale(1.12) translate(0,1)"/>' +
        '<path d="' + FIST + '" fill="url(#fG' + u + ')" stroke="' + stroke + '" stroke-width="1.8"/>' +
        '<path d="' + RIDGE + '" stroke="rgba(255,255,235,' + ridgeOp + ')" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
        '<path d="' + GROOVE + '" stroke="rgba(35,8,2,0.55)" stroke-width="1.2" fill="none" stroke-linecap="round"/>' +
        '<path d="' + THUMBCREASE + '" stroke="rgba(35,8,2,0.4)" stroke-width="1.2" fill="none" stroke-linecap="round"/>' +
        crack +
        '</g>';
}

export function fistGhost(x, y, s, alpha, aim) {
    const deg = (aim + Math.PI / 2) * 180 / Math.PI;
    return '<g transform="translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ') rotate(' + deg.toFixed(1) + ') scale(' + s.toFixed(3) + ')" opacity="' + alpha.toFixed(3) + '">' +
        '<path d="' + FIST + '" fill="rgba(255,170,90,0.55)" stroke="rgba(255,220,170,0.5)" stroke-width="1.6" style="filter: blur(2px);"/>' +
        '</g>';
}