// fx/628-ult-cutin-canvas.js — 能量奥义 Canvas 叠加特效绘制 + 镜头震动变换（从 fx/626 按职责拆出）
// 预估字节数：约 19 KB
// V1.0.0 | 2027-01-01 T-UI-1：从 fx/626 拆出纯绘制函数与单帧调度；播放循环仍在 626
export const VER = 'fx/628-ult-cutin-canvas.js V1.0.0';
function _rgba(hex, a) {
    const h = String(hex || '#ffd76a').replace('#', '');
    const full = h.length === 3 ? h.split('').map(x => x + x).join('') : h;
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return `rgba(255,215,106,${a})`;
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);

function _drawSlash(ctx, W, H, f, vt, c2) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    const cx = W * 0.5, cy = H * 0.52;
    const visible = f.sweep * easeOut(clamp(p * 2.1));
    const fade = clamp(1 - (p - 0.58) / 0.42);
    const a0 = f.angle, a1 = a0 + visible, N = 42, outer = [], inner = [];
    for (let i = 0; i <= N; i++) {
        const u = i / N, a = a0 + (a1 - a0) * u;
        const taper = Math.sin(Math.PI * clamp((u - 0.03) / 0.94));
        const th = f.thick * Math.pow(Math.max(0, taper), 0.65);
        const rr = f.radius + Math.sin(u * Math.PI) * 12 * (f.dir || 1);
        outer.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
        inner.push([cx + Math.cos(a) * (rr - th), cy + Math.sin(a) * (rr - th)]);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade;
    const g = ctx.createLinearGradient(cx - f.radius, cy - f.radius, cx + f.radius, cy + f.radius);
    g.addColorStop(0, 'rgba(255,255,255,.98)');
    g.addColorStop(0.38, f.color || c2);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.shadowColor = f.color || c2;
    ctx.shadowBlur = 30;
    ctx.beginPath();
    outer.forEach((pt, i) => (i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
    for (let i = inner.length - 1; i >= 0; i--) ctx.lineTo(inner[i][0], inner[i][1]);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = fade * 0.9;
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.lineWidth = 1.6;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
        const u = i / N, a = a0 + (a1 - a0) * u;
        const rr = f.radius + Math.sin(u * Math.PI) * 12 * (f.dir || 1) - f.thick * 0.34 * Math.sin(Math.PI * clamp((u - 0.03) / 0.94));
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
}

function _drawRing(ctx, W, H, f, vt) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - p) * 0.85;
    ctx.strokeStyle = f.color || '#ffffff';
    ctx.lineWidth = lerp(11, 1.5, p);
    ctx.shadowColor = f.color || '#ffffff';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.5, f.maxR * easeOut(p), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
}

function _drawFlash(ctx, W, H, f, vt) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(${f.color || '255,255,255'},${(Math.sin(p * Math.PI) * (f.alpha || 0.5)).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
}

function _drawBeam(ctx, W, H, f, vt, c1) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    const a = Math.sin(Math.PI * clamp(p * 1.25)) * clamp(1 - p * 0.4);
    const x = W * f.x, w = f.width * (0.6 + 0.4 * easeOut(clamp(p * 3)));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a;
    const g = ctx.createLinearGradient(x - w * 2.2, 0, x + w * 2.2, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.35, f.color || c1);
    g.addColorStop(0.5, '#ffffff');
    g.addColorStop(0.65, f.color || c1);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.shadowColor = f.color || c1;
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.45, 0);
    ctx.lineTo(x + w * 0.45, 0);
    ctx.lineTo(x + w * 1.7, H * 0.68);
    ctx.lineTo(x - w * 1.7, H * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function _drawWeb(ctx, W, H, f, vt, c1, c2) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    const cx = W * 0.5, cy = H * 0.48;
    const grow = easeOut(clamp(p * 2.2));
    const alpha = clamp(1 - Math.pow(p, 2.4));
    const spokes = 14;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = c2;
    ctx.shadowColor = c1;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * Math.PI * 2 + 0.13;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * 900 * grow, cy + Math.sin(a) * 900 * grow);
    }
    ctx.stroke();
    ctx.strokeStyle = c1;
    for (let ring = 1; ring <= 7; ring++) {
        const rr = (ring / 7) * 640 * grow;
        ctx.beginPath();
        for (let i = 0; i <= spokes; i++) {
            const a = ((i % spokes) / spokes) * Math.PI * 2 + 0.13;
            const nextA = (((i + 1) % spokes) / spokes) * Math.PI * 2 + 0.13;
            const rNext = rr * (0.88 + 0.12 * Math.sin(i * 2.7 + ring));
            const x0 = cx + Math.cos(a) * rr, y0 = cy + Math.sin(a) * rr;
            const xm = cx + Math.cos((a + nextA) / 2) * rr * 0.86, ym = cy + Math.sin((a + nextA) / 2) * rr * 0.86;
            const x1 = cx + Math.cos(nextA) * rNext, y1 = cy + Math.sin(nextA) * rNext;
            if (i === 0) ctx.moveTo(x0, y0);
            ctx.quadraticCurveTo(xm, ym, x1, y1);
        }
        ctx.stroke();
    }
    ctx.restore();
}

function _drawButterfly(ctx, x, y, size, rot, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.ellipse(-size * 0.48, -size * 0.25, size * 0.5, size * 0.32, -0.5, 0, Math.PI * 2);
    ctx.ellipse(size * 0.48, -size * 0.25, size * 0.5, size * 0.32, 0.5, 0, Math.PI * 2);
    ctx.ellipse(-size * 0.32, size * 0.28, size * 0.3, size * 0.22, 0.5, 0, Math.PI * 2);
    ctx.ellipse(size * 0.32, size * 0.28, size * 0.3, size * 0.22, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function _drawButterflies(ctx, W, H, f, vt, c1, c2) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const count = f.count || 22;
    for (let i = 0; i < count; i++) {
        const ph = (p * 1.15 + (i * 0.137) % 1) % 1;
        const life = Math.sin(ph * Math.PI);
        const a = i * 2.399 + ph * 2.6;
        const rad = 50 + ph * (260 + (i % 5) * 45);
        const x = W * 0.5 + Math.cos(a) * rad;
        const y = H * 0.52 + Math.sin(a) * rad * 0.72 - ph * 160;
        const flap = 0.55 + 0.45 * Math.abs(Math.sin(vt * 14 + i));
        _drawButterfly(ctx, x, y, (12 + (i % 4) * 5) * flap, Math.sin(a) * 0.5, i % 2 ? c1 : c2, life * 0.9);
    }
    ctx.restore();
}

function _drawRoar(ctx, W, H, f, vt, c1, c2) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    const cx = W * 0.5, cy = H * 0.5;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4; k++) {
        const q = (p + k * 0.22) % 1;
        const r = f.maxR * easeOut(q) * 0.85 + 20;
        ctx.globalAlpha = (1 - q) * (1 - p) * 0.85;
        ctx.strokeStyle = k % 2 ? c2 : c1;
        ctx.lineWidth = lerp(16, 3, q);
        ctx.shadowColor = c1;
        ctx.shadowBlur = 24;
        ctx.beginPath();
        for (let i = 0; i <= 64; i++) {
            const a = (i / 64) * Math.PI * 2;
            const jag = 1 + 0.035 * Math.sin(a * 9 + k * 3);
            const x = cx + Math.cos(a) * r * jag, y = cy + Math.sin(a) * r * jag * 0.92;
            i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
    }
    ctx.restore();
}

function _drawFlames(ctx, W, H, f, vt, c1, c2) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    const count = f.count || 9;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < count; i++) {
        const delay = (i % 3) * 0.12;
        const q = seg(p, delay, Math.min(1, delay + 0.62));
        if (q <= 0 || q >= 1) continue;
        const x = ((i + 0.5) / count) * W + Math.sin(i * 7) * 16;
        const h = (H * 0.55 + (i % 4) * 60) * Math.sin(q * Math.PI);
        const w = 28 + (i % 3) * 14;
        const g = ctx.createLinearGradient(0, H, 0, H - h);
        g.addColorStop(0, c1);
        g.addColorStop(0.55, c2);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = 0.78 * (1 - q);
        ctx.fillStyle = g;
        ctx.shadowColor = c1;
        ctx.shadowBlur = 28;
        ctx.beginPath();
        ctx.moveTo(x - w, H);
        ctx.quadraticCurveTo(x - w * 1.2, H - h * 0.55, x + Math.sin(vt * 20 + i) * 14, H - h);
        ctx.quadraticCurveTo(x + w * 1.2, H - h * 0.55, x + w, H);
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();
}

function _drawSpeedLines(ctx, W, H, t, dur, c1, c2) {
    const u = t / dur;
    const a = Math.max(seg(u, 0, 0.08) * (1 - seg(u, 0.16, 0.28)), 0.7 * seg(u, 0.64, 0.7) * (1 - seg(u, 0.76, 0.88)));
    if (a <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 30; i++) {
        const ang = (i / 30) * Math.PI * 2 + Math.sin(i * 3.7) * 0.14;
        const r0 = 175 + ((i * 47) % 110), len = (110 + ((i * 31) % 160)) * (0.6 + a * 0.6);
        const x0 = W * 0.5 + Math.cos(ang) * r0, y0 = H * 0.49 + Math.sin(ang) * r0 * 0.85;
        const x1 = W * 0.5 + Math.cos(ang) * (r0 + len), y1 = H * 0.49 + Math.sin(ang) * (r0 + len) * 0.85;
        ctx.strokeStyle = i % 3 === 0 ? _rgba(c1, a * 0.45) : _rgba(c2, a * 0.35);
        ctx.lineWidth = i % 4 === 0 ? 2.2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
    }
    ctx.restore();
}

function _drawMotes(ctx, W, H, u, dur, c1, c2) {
    const a = seg(u, 0.02, 0.15) * (1 - seg(u, 0.88, 1));
    if (a <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 54; i++) {
        const m1 = ((i * 73) % 97) / 97, m2 = ((i * 41) % 89) / 89;
        const ph = ((m1 + u * (0.5 + m2)) % 1);
        const rad = (60 + m2 * 260) * (0.45 + ph * 0.6);
        const ang = m1 * Math.PI * 2 + ph * 1.5;
        const x = W * 0.5 + Math.cos(ang) * rad;
        const y = H * 0.52 + Math.sin(ang) * rad * 0.7 - ph * 200;
        const life = Math.sin(ph * Math.PI);
        ctx.fillStyle = _rgba(i % 2 ? c1 : c2, a * 0.8 * life);
        ctx.shadowColor = c1;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(x, y, (0.9 + m1 * 2) * (0.5 + life * 0.7), 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

function _drawTitle(ctx, W, H, u, titleAtU, spec, text) {
    if (u < titleAtU) return;
    const p = seg(u, titleAtU, titleAtU + 0.1);
    const out = 1 - seg(u, 0.94, 1.0);
    const alpha = easeOut(p) * out;
    if (alpha <= 0.01) return;

    const cy = H * 0.84;
    const grad = ctx.createLinearGradient(0, cy - 150, 0, H);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.35, 'rgba(2,4,10,.58)');
    grad.addColorStop(1, 'rgba(0,0,0,.88)');
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = grad;
    ctx.fillRect(0, cy - 150, W, 170);

    ctx.translate(W * 0.5, cy);
    const sc = lerp(1.7, 1, easeOut(p));
    ctx.scale(sc, sc);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const bw = 420 * easeOut(p);
    const lg = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0)');
    lg.addColorStop(0.2, _rgba(spec.palette.c1, 0.85));
    lg.addColorStop(0.5, 'rgba(255,248,225,.95)');
    lg.addColorStop(0.8, _rgba(spec.palette.c1, 0.85));
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(-bw / 2, -58, bw, 1.5);
    ctx.fillRect(-bw / 2, 50, bw, 1.2);

    const label = spec.titleMode === 'skill' ? spec.label : '奥 义';
    ctx.font = '600 19px "STKaiti","KaiTi","Songti SC",serif';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(2,8,20,.9)';
    ctx.lineWidth = 5;
    ctx.strokeText(label, 0, -80);
    ctx.fillStyle = 'rgba(240,246,255,.98)';
    ctx.fillText(label, 0, -80);

    const chars = [...text];
    const fs = chars.length <= 4 ? 82 : (chars.length === 5 ? 70 : 60);
    const gap = 4;
    const total = chars.length * fs + (chars.length - 1) * gap;
    let x = -total / 2 + fs / 2;
    for (const ch of chars) {
        ctx.save();
        ctx.translate(x, 0);
        ctx.font = `900 ${fs}px "STKaiti","KaiTi","Songti SC","Noto Serif SC",serif`;
        ctx.strokeStyle = 'rgba(4,10,22,.95)';
        ctx.lineWidth = 11;
        ctx.strokeText(ch, 0, 4);
        ctx.strokeStyle = _rgba(spec.palette.c2, 0.9);
        ctx.lineWidth = 2.8;
        ctx.strokeText(ch, 0, 2);
        const tg = ctx.createLinearGradient(0, -fs * 0.55, 0, fs * 0.55);
        tg.addColorStop(0, '#fffdf0');
        tg.addColorStop(0.38, '#ffe68f');
        tg.addColorStop(0.7, '#ffb630');
        tg.addColorStop(1, '#f26b0c');
        ctx.fillStyle = tg;
        ctx.shadowColor = _rgba(spec.palette.c1, 0.9);
        ctx.shadowBlur = 22;
        ctx.fillText(ch, 0, 0);
        ctx.restore();
        x += fs + gap;
    }
    ctx.restore();
}

function titleAtU(spec, dur, startT) {
    const at = typeof spec.titleAt === 'number' ? spec.titleAt : (startT + dur * 0.7);
    return clamp((at - startT) / dur, 0.05, 0.85);
}

// 镜头推近 + 震动（只算 DOM wrap 的 transform 字符串，不改绘制状态）
export function computeUltCutinCameraTransform(spec, vt, u, baseRate) {
    const zoom = 1.03 + 0.025 * Math.sin(seg(u, 0.05, 0.45) * Math.PI);
    let shx = 0, shy = 0;
    for (const [st, amp] of (spec.shake || [])) {
        const q = seg(vt, st, st + 0.42);
        if (q > 0 && q < 1) {
            const a = amp * (1 - q) / baseRate;
            shx += Math.sin(vt * 85) * a;
            shy += Math.cos(vt * 71) * a * 0.8;
        }
    }
    return `translate(${shx.toFixed(1)}px,${shy.toFixed(1)}px) scale(${zoom.toFixed(4)})`;
}

// 单帧绘制：暗角 + 速度线 + 光点 + 招式叠加特效 + 大字标题（顺序与旧 626 renderLoop 完全一致）
export function drawUltCutinFrame(ctx, W, H, spec, vt, t, dur, u, title, dpr) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 暗角压边，让叠加特效与角色都更突出
    const vg = ctx.createRadialGradient(W * 0.5, H * 0.47, W * 0.38, W * 0.5, H * 0.5, H * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.72, 'rgba(0,0,0,.20)');
    vg.addColorStop(1, 'rgba(0,0,0,.66)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    _drawSpeedLines(ctx, W, H, t, dur, spec.palette.c1, spec.palette.c2);
    _drawMotes(ctx, W, H, u, dur, spec.palette.c1, spec.palette.c2);

    for (const f of spec.fx) {
        if (f.kind === 'slash') _drawSlash(ctx, W, H, f, vt, spec.palette.c2);
        else if (f.kind === 'ring') _drawRing(ctx, W, H, f, vt);
        else if (f.kind === 'flash') _drawFlash(ctx, W, H, f, vt);
        else if (f.kind === 'beam') _drawBeam(ctx, W, H, f, vt, spec.palette.c1);
        else if (f.kind === 'web') _drawWeb(ctx, W, H, f, vt, spec.palette.c1, spec.palette.c2);
        else if (f.kind === 'butterfly') _drawButterflies(ctx, W, H, f, vt, spec.palette.c1, spec.palette.c2);
        else if (f.kind === 'roar') _drawRoar(ctx, W, H, f, vt, spec.palette.c1, spec.palette.c2);
        else if (f.kind === 'flame') _drawFlames(ctx, W, H, f, vt, spec.palette.c1, spec.palette.c2);
    }

    _drawTitle(ctx, W, H, u, titleAtU(spec, dur, spec.win[0]), spec, title);
}