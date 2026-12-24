// ui/728-hanlisa-aim-stage.js — 寒离飒「蓄意轰拳」舞台（makeStage：几何测量/蓄力/爆发/吸血帧，从 ui/720 拆出）
// 预估字节数：约 30 KB
// V1.0.0 | 2026-12-24 新建：舞台整块迁出，hitShapeOf 由调用方经 D 注入（避免循环 import）
export const VER = 'ui/728-hanlisa-aim-stage.js V1.0.0';

import { clamp, lerp, easeOut, TAU, mulberry32, hotTop, hotMid, glowHex, F_DARK, FIST, RIDGE, GROOVE, THUMBCREASE, hull, polyPath, scalePoly, TIER_F } from './727-hanlisa-aim-geom.js';

/* ================= 四、舞台（makeStage 'New','new' 逐字照搬，仅换 id 引用） ================= */
const CHARGE_MAX = 2000;   // 蓄满所需时长（1x）
const BURST_MS = 2400;     // 爆发段总长
const VAMP_MS = 800;       // 吸血尾巴

function makeStage(D) {
    const { bf, world, svg, eg, ag, vig, ENEMY, APP, hitShapeOf } = D;
    const cell = {};
    for (let p = 1; p <= 9; p++) {
        const e = eg.querySelector('[data-pos="' + p + '"]');
        const a = ag.querySelector('[data-pos="' + p + '"]');
        if (e) cell['e' + p] = e; if (a) cell['a' + p] = a;
    }
    const S = { geo: null, hits: [], coneCracks: [], debris: [], level: 0, aim: -Math.PI / 2 };
    const U = 'H';   // defs id 后缀（overlay 单实例）

    function ctr(el) {
        const r = el.getBoundingClientRect(), b = bf.getBoundingClientRect();
        return { x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2, w: r.width, h: r.height };
    }

    /* ---------- 几何测量 ---------- */
    function measure() {
        const ap = ctr(cell.a2);
        const cs = {};
        for (let p = 1; p <= 9; p++) {
            if (!cell['e' + p]) continue;
            cs['e' + p] = ctr(cell['e' + p]);
            cs['e' + p].pos = p;
            cs['e' + p].unit = !!ENEMY[p];
        }
        let R0 = 1;
        for (const k in cs) {
            const d = Math.hypot(cs[k].x - ap.x, cs[k].y - ap.y);
            if (d > R0) R0 = d;
        }
        const up = -Math.PI / 2;
        let fullHalf = 0.25;
        for (const k in cs) {
            const a = Math.atan2(cs[k].y - ap.y, cs[k].x - ap.x);
            let d = a - up; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
            fullHalf = Math.max(fullHalf, Math.abs(d));
        }
        const c7 = cs['e7'], c9 = cs['e9'];
        const uL = { x: c7.x - ap.x, y: c7.y - ap.y }, uR = { x: c9.x - ap.x, y: c9.y - ap.y };
        const dL = Math.hypot(uL.x, uL.y) || 1, dR = Math.hypot(uR.x, uR.y) || 1;
        uL.x /= dL; uL.y /= dL; uR.x /= dR; uR.y /= dR;
        let um = { x: uL.x + uR.x, y: uL.y + uR.y }; const dm = Math.hypot(um.x, um.y) || 1;
        um.x /= dm; um.y /= dm;
        let gL = 1e9, gR = -1e9, gT = 1e9;
        for (const k in cs) {
            gL = Math.min(gL, cs[k].x - cs[k].w / 2); gR = Math.max(gR, cs[k].x + cs[k].w / 2);
            gT = Math.min(gT, cs[k].y - cs[k].h / 2);
        }
        const farMid = { x: (gL + gR) / 2, y: gT };
        S.geo = {
            apex: ap, cells: cs, R0: R0, fullHalf: fullHalf, uL: uL, uR: uR, um: um,
            mid: { x: (c7.x + c9.x) / 2, y: (c7.y + c9.y) / 2 }, farMid: farMid,
            cracks: genRadialCracks(ap, R0, 20261017),
            streaks: genStreaks(R0, 777, fullHalf)
        };
    }

    function visR(aim, cellIndex) {
        const g = S.geo;
        const cs = shapeCellsAt(cellIndex === undefined ? (APP.aimCellIndex || 0) : cellIndex);
        if (cs.length) {
            let m = 0;
            for (const c of cs) {
                const p = (c.x - g.apex.x) * Math.cos(aim) + (c.y - g.apex.y) * Math.sin(aim);
                if (p > m) m = p;
            }
            return Math.max(70, m * 0.80 + 26);
        }
        const dx = g.farMid.x - g.apex.x, dy = g.farMid.y - g.apex.y;
        return Math.max(70, dx * Math.cos(aim) + dy * Math.sin(aim));
    }

    /* 蓄力期地面径向裂纹（稳定生成，不随帧抖动） */
    function genRadialCracks(apex, R0, seed) {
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
    function genStreaks(R0, seed, fullHalf) {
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
    function genConeCracks(apex, aim, ha, R0, seed) {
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
    function genDebris(apex, aim, ha, R0, seed) {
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

    /* ---------- 通用：清格 ---------- */
    function resetCells() {
        for (const k in cell) {
            const el = cell[k]; if (!el) continue;
            el.style.boxShadow = ''; el.style.backgroundColor = ''; el.style.transform = '';
            const cu = el.querySelector('.cu'); if (cu) cu.style.transform = '';
        }
    }

    /* 拳头图形（v25：FIST path + 火焰渐变 + halo + 描边 + 满蓄电弧） */
    function fistMarkup(x, y, ang, s, heat, alpha) {
        const deg = (ang + Math.PI / 2) * 180 / Math.PI;
        const u = U;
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
    function fistGhost(x, y, s, alpha) {
        const deg = (S.aim + Math.PI / 2) * 180 / Math.PI;
        return '<g transform="translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ') rotate(' + deg.toFixed(1) + ') scale(' + s.toFixed(3) + ')" opacity="' + alpha.toFixed(3) + '">' +
            '<path d="' + FIST + '" fill="rgba(255,170,90,0.55)" stroke="rgba(255,220,170,0.5)" stroke-width="1.6" style="filter: blur(2px);"/>' +
            '</g>';
    }

    /* ---------- 蓄力段（drawChargeNew 逐字照搬 131） ---------- */
    function drawChargeNew(el, level) {
        const g = S.geo, ap = g.apex, ax = ap.x, ay = ap.y;
        const ha = halfAng(level), aim = S.aim;
        let h = '';

        /* 预警范围 = 实际命中格的凸包（虚线橙边 + 极淡填充；形状唯一真源 = content 寒离飒.xuLi.hitShapes，经 hitShapeOf 读取，无本地副本） */
        const Rv = visR(aim);
        const tele = telegraphPoly(APP.aimCellIndex || 0, 5);
        h += '<defs><radialGradient id="aimG' + U + '" gradientUnits="userSpaceOnUse" cx="' + ax + '" cy="' + ay + '" r="' + Rv.toFixed(1) + '">' +
            '<stop offset="0%" stop-color="rgba(255,150,60,' + (0.04 + 0.12 * level).toFixed(3) + ')"/>' +
            '<stop offset="100%" stop-color="rgba(255,60,20,' + (0.02 + 0.10 * level).toFixed(3) + ')"/>' +
            '</radialGradient></defs>';
        h += '<path d="' + polyPath(tele) + '" fill="url(#aimG' + U + ')" stroke="rgba(255,120,50,' + (0.30 + 0.5 * level).toFixed(3) + ')" stroke-width="' + (1.2 + 1.6 * level).toFixed(2) + '" stroke-dasharray="8 6" stroke-dashoffset="' + (-el / 14).toFixed(1) + '" stroke-linejoin="round"/>';

        /* 蓄力环（套在拳头外围） */
        const rcx = ax + Math.cos(aim) * 13, rcy = ay + Math.sin(aim) * 13;
        const rr = 25 + 9 * level, C = TAU * rr;
        const rc = level < 0.5 ? 'rgba(255,206,110,' : (level < 0.85 ? 'rgba(255,140,50,' : 'rgba(255,70,30,');
        h += '<circle cx="' + rcx.toFixed(1) + '" cy="' + rcy.toFixed(1) + '" r="' + rr.toFixed(1) + '" fill="none" stroke="rgba(0,0,0,0.42)" stroke-width="5.5"/>';
        h += '<circle cx="' + rcx.toFixed(1) + '" cy="' + rcy.toFixed(1) + '" r="' + rr.toFixed(1) + '" fill="none" stroke="' + rc + (0.75 + 0.25 * level).toFixed(2) + ')" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="' + (C * level).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 ' + rcx.toFixed(1) + ' ' + rcy.toFixed(1) + ')"/>';
        for (let i = 0; i < 16; i++) {
            const a = -Math.PI / 2 + i / 16 * TAU, r1 = rr + 5, r2 = rr + (i % 4 === 0 ? 12 : 8);
            h += '<line x1="' + (rcx + Math.cos(a) * r1).toFixed(1) + '" y1="' + (rcy + Math.sin(a) * r1).toFixed(1) + '" x2="' + (rcx + Math.cos(a) * r2).toFixed(1) + '" y2="' + (rcy + Math.sin(a) * r2).toFixed(1) + '" stroke="rgba(60,30,12,0.45)" stroke-width="' + (i % 4 === 0 ? 1.8 : 1) + '"/>';
        }

        /* 地面径向裂纹预兆 */
        for (const cr of g.cracks) {
            const pts = cr.pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
            h += '<polyline points="' + pts + '" fill="none" stroke="rgba(255,' + Math.round(90 - 50 * level) + ',26,' + (0.10 + 0.55 * level).toFixed(3) + ')" stroke-width="' + cr.w.toFixed(2) + '" stroke-linecap="round"/>';
        }

        /* 能量旋涡：被吸进拳心（起点锚在瞄准方向上的目标区；螺旋采样多点画弧段） */
        for (const s of g.streaks) {
            const p = ((el + s.off) % s.dur) / s.dur;
            const p2 = Math.min(1, p + 0.15);
            const pts = [];
            for (let k = 0; k <= 5; k++) {
                const pk = p + (p2 - p) * (k / 5);
                const rk = lerp(s.r0, 9, pk * pk);
                const ak = aim + s.aOff + s.turns * TAU * pk;
                pts.push((ax + Math.cos(ak) * rk).toFixed(1) + ',' + (ay + Math.sin(ak) * rk).toFixed(1));
            }
            h += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="rgba(255,' + Math.round(105 + 125 * level) + ',' + Math.round(25 + 110 * level) + ',' + (0.92 * (1 - p * 0.35)).toFixed(3) + ')" stroke-width="' + (s.w * (1 - p * 0.3)).toFixed(2) + '" stroke-linecap="round"/>';
        }

        /* 拳（略微前移，别把施术者本人整个盖住） */
        const fs = 0.46 + 0.60 * level;
        const fx = ax + Math.cos(aim) * 13, fy = ay + Math.sin(aim) * 13;
        h += fistMarkup(fx, fy, aim, fs, level, 1);

        /* 瞄准线 + 准星（V3.4 老板口径「移到 2 号圆圈却在 5 号」：旧版按锥深放在形状最深处——
           demo 自由角度的遗产；游戏里瞄准=锁格，圆圈钉在锁定格中心。未瞄准=全屏兜底时不画（凸包已罩全场）） */
        const aimCell = (APP.aimCellIndex || 0) >= 1 ? g.cells['e' + APP.aimCellIndex] : null;
        if (aimCell) {
            h += '<line x1="' + (ax + Math.cos(aim) * 40).toFixed(1) + '" y1="' + (ay + Math.sin(aim) * 40).toFixed(1) + '" x2="' + aimCell.x.toFixed(1) + '" y2="' + aimCell.y.toFixed(1) + '" stroke="rgba(255,220,170,' + (0.16 + 0.32 * level).toFixed(3) + ')" stroke-width="1.2" stroke-dasharray="4 8"/>';
            const rr2 = Math.min(aimCell.w, aimCell.h) * (0.58 + 0.10 * level);
            h += '<circle cx="' + aimCell.x.toFixed(1) + '" cy="' + aimCell.y.toFixed(1) + '" r="' + rr2.toFixed(1) + '" fill="none" stroke="rgba(255,120,50,' + (0.55 + 0.45 * level).toFixed(3) + ')" stroke-width="' + (1.6 + 0.8 * level).toFixed(1) + '"/>';
            /* 四向刻度：准星感 */
            const t1 = rr2 * 0.62, t2 = rr2 * 1.24;
            [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(v => {
                h += '<line x1="' + (aimCell.x + v[0] * t1).toFixed(1) + '" y1="' + (aimCell.y + v[1] * t1).toFixed(1) + '" x2="' + (aimCell.x + v[0] * t2).toFixed(1) + '" y2="' + (aimCell.y + v[1] * t2).toFixed(1) + '" stroke="rgba(255,120,50,' + (0.55 + 0.45 * level).toFixed(3) + ')" stroke-width="1.4" stroke-linecap="round"/>';
            });
        }

        svg.innerHTML = h;
    }

    /* ---------- 爆发段（drawBurstNew 逐字；伤害数字已换真值） ---------- */
    function drawBurstNew(tb) {
        const g = S.geo, ap = g.apex, ax = ap.x, ay = ap.y, aim = S.aim;
        const ha0 = hitHalfAngle(APP.aimCellIndex || 0, aim);
        const level = S.level;
        let h = '';

        if (tb < 480) {
            const p = Math.min(1, tb / 210), e = easeOut(p);
            const dist = visR(aim) * 0.50 * e;
            const fs = (0.46 + 0.60 * level) * (1 + 0.80 * e);
            for (let i = 3; i >= 1; i--) {
                const d2 = dist - i * 18; if (d2 < -24) continue;
                h += fistGhost(ax + Math.cos(aim) * d2, ay + Math.sin(aim) * d2, fs * (1 - 0.10 * i), 0.20 - 0.05 * i);
            }
            const fade = tb < 300 ? 1 : Math.max(0, 1 - (tb - 300) / 160);
            h += fistMarkup(ax + Math.cos(aim) * dist, ay + Math.sin(aim) * dist, aim, fs, 1, fade);
        }

        const Rv = visR(aim);
        const teleFull = telegraphPoly(APP.aimCellIndex || 0, 5);
        if (tb > 240 && tb < 2200) {
            const op = clamp(1 - (tb - 240) / 1960, 0, 1) * 0.30;
            h += '<path d="' + polyPath(scalePoly(teleFull, ap, 0.97)) + '" fill="rgba(86,32,12,' + op.toFixed(3) + ')"/>';
        }

        if (tb < 1250) {
            const p = Math.min(1, Math.max(0, (tb - 70)) / 260);
            const e = easeOut(p);
            const sc = 0.22 + 0.86 * e;
            const poly = scalePoly(teleFull, ap, sc);
            const op = clamp(1 - tb / 1250, 0, 1);
            const reach = Rv * sc;
            h += '<defs><radialGradient id="scG' + U + '" gradientUnits="userSpaceOnUse" cx="' + ax + '" cy="' + ay + '" r="' + reach.toFixed(1) + '">' +
                '<stop offset="0%" stop-color="rgba(255,255,255,' + (0.95 * op).toFixed(3) + ')"/>' +
                '<stop offset="26%" stop-color="rgba(255,' + Math.round(200 + 45 * level) + ',90,' + (0.82 * op).toFixed(3) + ')"/>' +
                '<stop offset="68%" stop-color="rgba(255,130,35,' + (0.58 * op).toFixed(3) + ')"/>' +
                '<stop offset="100%" stop-color="rgba(255,80,10,0)"/>' +
                '</radialGradient></defs>';
            h += '<path d="' + polyPath(poly) + '" fill="url(#scG' + U + ')"/>';
            const arcT = clamp(1 - tb / 900, 0, 1);
            if (arcT > 0) {
                h += '<path d="' + polyPath(poly) + '" fill="none" stroke="rgba(255,255,255,' + (0.92 * arcT).toFixed(3) + ')" stroke-width="' + (2.5 + 3.2 * level).toFixed(1) + '" stroke-linejoin="round"/>';
            }
        }

        if (tb < 2000 && S.coneCracks.length) {
            const op = clamp(1 - (tb - 1300) / 700, 0, 1);
            for (const cr of S.coneCracks) {
                const pts = cr.pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
                h += '<polyline points="' + pts + '" fill="none" stroke="rgba(52,18,4,' + (0.5 * op).toFixed(3) + ')" stroke-width="' + (cr.w * 1.2).toFixed(2) + '" stroke-linecap="round" stroke-linejoin="round"/>';
                h += '<polyline points="' + pts + '" fill="none" stroke="rgba(255,196,120,' + (0.8 * op).toFixed(3) + ')" stroke-width="' + (cr.w * 0.35).toFixed(2) + '" stroke-linecap="round" stroke-linejoin="round"/>';
            }
        }

        if (tb < 1000) {
            for (const p of S.debris) {
                const lt = tb - p.dly; if (lt < 0 || lt > 900) continue;
                const t = lt / 1000, q = lt / 900;
                const x = p.x + p.vx * t;
                const y = p.y + p.vy * t + 0.5 * 900 * t * t;
                h += '<rect x="' + (x - 2.2).toFixed(1) + '" y="' + (y - 2.2).toFixed(1) + '" width="4.4" height="4.4" fill="' + p.c + '" opacity="' + (1 - q).toFixed(2) + '" transform="rotate(' + (p.rot + p.spin * t).toFixed(0) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')"/>';
            }
        }

        if (tb < 260) {
            const op = clamp(1 - tb / 260, 0, 1);
            for (let i = 0; i < 16; i++) {
                const a = aim + (i / 15 * 2 - 1) * ha0 * 1.05 + (i % 2 ? 0.025 : -0.025);
                const r1 = 18, r2 = 42 + (i % 5) * 26 + 70 * op;
                h += '<line x1="' + (ax + Math.cos(a) * r1).toFixed(1) + '" y1="' + (ay + Math.sin(a) * r1).toFixed(1) + '" x2="' + (ax + Math.cos(a) * r2).toFixed(1) + '" y2="' + (ay + Math.sin(a) * r2).toFixed(1) + '" stroke="rgba(255,255,255,' + (0.5 * op).toFixed(3) + ')" stroke-width="1.6" stroke-linecap="round"/>';
            }
        }

        if (tb > 130 && tb < 2000) {
            for (let i = 0; i < 18; i++) {
                const p = ((tb - 130) + i * 95) / 1870; if (p < 0 || p >= 1) continue;
                const a = aim + ((((i * 37) % 100) / 100) * 2 - 1) * ha0;
                const r = Rv * (0.22 + ((i * 53) % 100) / 100 * 0.72);
                const x = ax + Math.cos(a) * r + Math.sin(p * 7 + i) * 7;
                const y = ay + Math.sin(a) * r - p * 52;
                h += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (2.8 * (1 - p)).toFixed(2) + '" fill="rgba(255,' + Math.round(180 - 110 * p) + ',70,' + (0.8 * (1 - p)).toFixed(3) + ')"/>';
            }
        }

        if (tb < 1300) {
            const q = Math.min(1, tb / 1300);
            let op, sc, sk;
            if (q < 0.14) { const u = q / 0.14; op = u; sc = 0.5 + 0.8 * u; sk = -8 * u; }
            else if (q < 0.55) { const u = (q - 0.14) / 0.41; op = 1; sc = 1.3; sk = -8 - 4 * u; }
            else { const u = (q - 0.55) / 0.45; op = 1 - u * 0.95; sc = 1.3 - 0.12 * u; sk = -12; }
            const wx = ax + Math.cos(aim) * (Rv * 0.34), wy = ay + Math.sin(aim) * (Rv * 0.34) - 6;
            h += '<text x="0" y="0" text-anchor="middle" dominant-baseline="central" font-size="' + (32 + 14 * level).toFixed(0) + '" font-weight="900" fill="#fff6dd" stroke="#8f1c04" stroke-width="2.6" paint-order="stroke" style="opacity:' + op.toFixed(3) + '" transform="translate(' + wx.toFixed(1) + ',' + wy.toFixed(1) + ') rotate(' + sk.toFixed(1) + ') scale(' + sc.toFixed(3) + ')">轰</text>';
            h += '<text x="0" y="0" text-anchor="middle" dominant-baseline="central" font-size="' + (32 + 14 * level).toFixed(0) + '" font-weight="900" fill="none" stroke="rgba(255,140,40,' + (op * 0.5).toFixed(3) + ')" stroke-width="1.6" style="opacity:' + (op * 0.7).toFixed(3) + '" transform="translate(' + (wx + 4).toFixed(1) + ',' + (wy + 3).toFixed(1) + ') rotate(' + sk.toFixed(1) + ') scale(' + (sc * 1.08).toFixed(3) + ')">轰</text>';
        }

        /* 8) 伤害数字（真值：dmg 由 release() 按引擎公式算好挂进 S.hits） */
        for (const hit of S.hits) {
            const lt = tb - hit.dly; if (lt < 0) continue;
            const q = Math.min(1, lt / 900);
            const dy = -40 * easeOut(q);
            h += '<text x="' + hit.c.x.toFixed(1) + '" y="' + (hit.c.y + dy).toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="' + (14 + 5 * hit.f).toFixed(0) + '" font-weight="900" fill="' + (hit.f > 0.7 ? '#fff2cf' : '#ffcda0') + '" stroke="rgba(110,18,0,.92)" stroke-width="2.6" paint-order="stroke" style="opacity:' + (1 - q * q).toFixed(3) + '">' + hit.dmg + '</text>';
        }

        svg.innerHTML = h;
    }

    /* ---------- 格子级反馈（逐字） ---------- */
    function halfAng(level) { return lerp(0.40 * S.geo.fullHalf, S.geo.fullHalf, level); }

    // 形状全格（老板 2026-10-19 口径：预警范围按九位九形画全，不能因为格子里没人就不覆盖）
    function shapeCellsAt(cellIndex) {
        if (cellIndex === undefined || !S.geo) return [];
        const out = [];
        for (const pos of hitShapeOf(cellIndex)) {
            const c = S.geo.cells['e' + pos];
            if (c) out.push(c);
        }
        return out;
    }
    // 实际命中（伤害数字/击退只对有人的格；demo v26 的「预警==命中」旧口径在 V3.3 拆开）
    function hitCellsAt(cellIndex) {
        return shapeCellsAt(cellIndex).filter(c => c.unit);
    }
    function hitHalfAngle(cellIndex, aim) {
        const g = S.geo, cs = shapeCellsAt(cellIndex);
        if (!cs.length) return 0.30;
        let m = 0.10;
        for (const c of cs) {
            let d = Math.atan2(c.y - g.apex.y, c.x - g.apex.x) - aim;
            while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
            if (Math.abs(d) > m) m = Math.abs(d);
        }
        return m * 1.10;
    }
    function telegraphPoly(cellIndex, pad) {
        const g = S.geo, pts = [{ x: g.apex.x, y: g.apex.y }];
        for (const c of shapeCellsAt(cellIndex)) {
            const hw = c.w / 2 + pad, hh = c.h / 2 + pad;
            pts.push({ x: c.x - hw, y: c.y - hh }, { x: c.x + hw, y: c.y - hh }, { x: c.x + hw, y: c.y + hh }, { x: c.x - hw, y: c.y + hh });
        }
        return hull(pts);
    }

    function chargeCellFx(level) {
        const g = S.geo; if (!g) return;
        const cu = cell.a2.querySelector('.cu');
        if (cu) {
            const back = 7 * level;
            const jit = level >= 0.90 ? (Math.random() - 0.5) * 2.0 * ((level - 0.90) / 0.10) : 0;
            const ax2 = Math.cos(S.aim), ay2 = Math.sin(S.aim);
            cu.style.transform = 'translate(' + (-ax2 * back + jit).toFixed(2) + 'px,' + (-ay2 * back + jit * 0.5).toFixed(2) + 'px) scale(' + (1 - 0.05 * level).toFixed(3) + ')';
        }
        cell.a2.style.boxShadow = 'inset 0 0 ' + (10 + 18 * level).toFixed(0) + 'px ' + (2 + 5 * level).toFixed(0) + 'px rgba(255,' + Math.round(120 + 100 * level) + ',40,' + (0.25 + 0.5 * level).toFixed(3) + ')';
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 110);
        for (const c of shapeCellsAt(APP.aimCellIndex || 0)) {
            const el = cell['e' + c.pos]; if (!el) continue;
            el.style.boxShadow = 'inset 0 0 13px 2px rgba(255,70,30,' + (0.36 + 0.52 * level * (0.6 + 0.4 * pulse)).toFixed(3) + ')';
            el.style.backgroundColor = 'rgba(255,90,40,' + (0.05 + 0.15 * level).toFixed(3) + ')';
        }
    }

    function burstCellFx(tb) {
        for (const hit of S.hits) {
            const el = cell['e' + hit.pos]; if (!el) continue;
            const cu = el.querySelector('.cu');
            const lt = tb - hit.dly; if (lt < 0) continue;
            if (lt < 150) {
                el.style.boxShadow = 'inset 0 0 20px 7px rgba(255,255,255,' + (0.95 * (1 - lt / 150)).toFixed(3) + ')';
            } else if (lt < 560) {
                el.style.boxShadow = 'inset 0 0 13px 4px rgba(255,110,40,' + (0.72 * (1 - (lt - 150) / 410)).toFixed(3) + ')';
            }
            if (cu) {
                const kb = (10 + 34 * S.level) * hit.f;
                let back;
                if (lt < 190) back = kb * easeOut(lt / 190);
                else if (lt < 320) back = kb;
                else back = kb * (1 - Math.min(1, (lt - 320) / 440));
                const sh = lt < 620 ? (Math.random() - 0.5) * 2 * 5.0 * (1 - lt / 620) : 0;
                cu.style.transform = 'translate(' + (hit.ux * back + sh).toFixed(2) + 'px,' + (hit.uy * back + sh * 0.6).toFixed(2) + 'px) rotate(' + (hit.spin * back * 0.06).toFixed(2) + 'deg)';
            }
        }
    }

    function shake(ms, amp) {
        if (ms > 0) {
            const m = amp * (1 - ms / 520);
            bf.style.transform = 'translate(' + ((Math.random() - 0.5) * 2 * m).toFixed(2) + 'px,' + ((Math.random() - 0.5) * 2 * m).toFixed(2) + 'px)';
        } else bf.style.transform = '';
    }

    /* ---------- 阶段驱动（逐字，new 分支） ---------- */
    function frameCharge(el, level) {
        resetCells();
        drawChargeNew(el, level);
        chargeCellFx(level);
        world.style.filter = 'saturate(' + (1 - 0.5 * level).toFixed(3) + ') brightness(' + (1 - 0.12 * level).toFixed(3) + ')';
        vig.style.opacity = (0.25 + 0.6 * level).toFixed(3);
    }
    function frameBurst(tb) {
        resetCells();
        drawBurstNew(tb);
        burstCellFx(tb);
        world.style.filter = 'none';
        vig.style.opacity = Math.max(0, 0.85 - tb / 620).toFixed(3);
        shake(tb < 700 ? tb : 0, 5 + 11 * S.level);
    }
    function frameVamp(tb) {
        /* 吸血尾巴（demo 之外的游戏信息，轻量：施术者格绿光 + ❤+N 上浮） */
        resetCells();
        cell.a2.style.boxShadow = 'inset 0 0 16px 4px rgba(80,220,130,' + (0.55 * (1 - tb / VAMP_MS)).toFixed(3) + ')';
        const g = S.geo;
        const p = Math.min(1, tb / VAMP_MS);
        svg.innerHTML = '<text x="' + g.apex.x.toFixed(1) + '" y="' + (g.apex.y - 18 - 34 * easeOut(p)).toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="22" font-weight="900" fill="#9ff0b0" stroke="rgba(6,40,16,.92)" stroke-width="2.4" paint-order="stroke" style="opacity:' + (1 - p * p).toFixed(3) + '">🩸+' + S.vamp + '</text>';
    }
    function reset() {
        resetCells();
        svg.innerHTML = '';
        bf.style.transform = '';
        world.style.filter = 'none';
        vig.style.opacity = 0;
        S.hits = []; S.coneCracks = []; S.debris = [];
    }

    /* 释放（v29.1：0=全屏以敌阵有人格中心为基准；伤害真值按引擎公式） */
    function release(level, cellIndex, dmgInfo) {
        const g = S.geo; if (!g) return;
        cellIndex = cellIndex || 0;
        let aimCell = g.cells['e' + cellIndex];
        if (!aimCell) {
            let sx = 0, sy = 0, n = 0;
            for (let p = 1; p <= 9; p++) { const c = g.cells['e' + p]; if (c && c.unit) { sx += c.x; sy += c.y; n++; } }
            if (!n) return;
            aimCell = { x: sx / n, y: sy / n };
        }
        S.aim = Math.atan2(aimCell.y - g.apex.y, aimCell.x - g.apex.x);
        const hits = [];
        for (const c of hitCellsAt(cellIndex)) {
            if (!c.unit) continue;
            const vx = c.x - g.apex.x, vy = c.y - g.apex.y;
            const dist = Math.hypot(vx, vy) || 1;
            const info = (dmgInfo && dmgInfo[c.pos]) || { dmg: 0, tier: 'far' };
            hits.push({
                pos: c.pos, c: c, ux: vx / dist, uy: vy / dist,
                spin: (Math.random() * 2 - 1) * 30,
                f: TIER_F[info.tier] ?? 0.72,
                dmg: info.dmg,
                dly: dist * 0.10
            });
        }
        S.hits = hits;
        const ha = hitHalfAngle(cellIndex, S.aim);
        const reach = Math.max(80, visR(S.aim, cellIndex));
        S.coneCracks = genConeCracks(g.apex, S.aim, ha, reach, 4242);
        S.debris = genDebris(g.apex, S.aim, ha, reach, 9911);
    }

    return { S: S, measure: measure, frameCharge: frameCharge, frameBurst: frameBurst, frameVamp: frameVamp, reset: reset, release: release, bf: bf };
}

export { CHARGE_MAX, BURST_MS, VAMP_MS, makeStage };
