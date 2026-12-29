// fx/626-ult-cutin.js — 能量奥义全屏切入动画（华丽面板「奥义·全屏动画」开关控制，默认打开）
// 预估字节数：约 15.7 KB（16048 字节）
// V1.0.0 | 2026-12-29 初版：奥义释放时全屏斜切光带 + 大字角色/招式名 + Canvas 金环/剑光/粒子，约 1.8s 自动收势；
//          快进/关闭开关/无 DOM 环境静默跳过，不改任何结算。
export const VER = 'fx/626-ult-cutin.js V1.0.0';

import { GlobalStore } from '../infra/104-global-store.js';
import { getPerfParam } from '../core/223-perf-params.js';

// 角色专属色：主色 c1 / 辅色 c2（括号里是名字匹配，不命中走默认金）
const ULT_THEMES = [
    { re: /张无忌/,             c1: '#ffd76a', c2: '#7dd3fc' },
    { re: /韦一笑/,             c1: '#c4b5fd', c2: '#67e8f9' },
    { re: /小昭[·\s]*姊|小昭姊/, c1: '#ffaad4', c2: '#a5f3fc' },
    { re: /小昭[·\s]*妹|小昭妹/, c1: '#fb7185', c2: '#c4b5fd' },
    { re: /谢逊|狮王/,          c1: '#ffd166', c2: '#ff8a00' },
    { re: /空智|空闻|少林/,     c1: '#ffe08a', c2: '#ffb347' },
];
const DEFAULT_THEME = { c1: '#ffd76a', c2: '#fff1a8' };

function pickTheme(name) {
    const n = String(name || '');
    return ULT_THEMES.find(t => t.re.test(n)) || DEFAULT_THEME;
}

function rgba(hex, a) {
    const h = String(hex || '#ffd76a').replace('#', '');
    const full = h.length === 3 ? h.split('').map(x => x + x).join('') : h;
    const n = parseInt(full, 16) || 0xffd76a;
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

let _activeCleanup = null;

// 全屏奥义切入动画。unitName=单位名，skillName=技能名（可带「奥义·」前缀）。
// 返回 true 表示本次已播放；开关关闭 / 无 DOM 时返回 false。
export function showUltCutin(unitName, skillName) {
    if (typeof document === 'undefined' || !document.body) return false;
    if (!GlobalStore.get('fxUltAnim')) return false;

    // 同一时刻只留一层：新奥义直接把旧层收掉，避免叠影
    if (typeof _activeCleanup === 'function') {
        try { _activeCleanup(); } catch (e) {}
    }

    const name = String(unitName || '侠客').trim() || '侠客';
    const rawSkill = String(skillName || '奥义').trim();
    const shortSkill = rawSkill.replace(/^奥义\s*[·:：\-—]?\s*/, '') || '奥义';
    const theme = pickTheme(name);
    const speedKey = GlobalStore.get('speed') || 300;
    const dur = Math.max(450, getPerfParam('ultCutinDur', speedKey) || 1800);

    const layer = document.createElement('div');
    layer.id = 'ultCutinLayer';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.cssText = [
        'position:fixed', 'left:50%', 'top:0', 'transform:translateX(-50%)',
        'width:min(100vw,520px)', 'height:100vh', 'height:100dvh',
        'z-index:100060', 'pointer-events:none', 'overflow:hidden',
        'opacity:0', `animation:ultCutinRootFade ${dur}ms linear forwards`,
        'font-family:"STKaiti","KaiTi","Songti SC","SimSun",serif'
    ].join(';');

    const style = document.createElement('style');
    style.textContent = `
@keyframes ultCutinRootFade { 0%{opacity:0} 7%{opacity:1} 80%{opacity:1} 100%{opacity:0} }
@keyframes ultCutinBandSweep {
  0%{transform:rotate(-7deg) translateX(118%);opacity:0}
  16%{transform:rotate(-7deg) translateX(0);opacity:1}
  76%{transform:rotate(-7deg) translateX(-3%);opacity:1}
  100%{transform:rotate(-7deg) translateX(-118%);opacity:0}
}
@keyframes ultCutinRaysSpin { 0%{transform:translate(-50%,-50%) rotate(0deg) scale(.85);opacity:0} 12%{opacity:.9} 78%{opacity:.7} 100%{transform:translate(-50%,-50%) rotate(70deg) scale(1.08);opacity:0} }
@keyframes ultCutinTitleIn {
  0%{opacity:0;transform:scale(1.3) rotate(-5deg);filter:blur(7px)}
  16%{opacity:1;transform:scale(1) rotate(-5deg);filter:blur(0)}
  76%{opacity:1;transform:scale(1.025) rotate(-5deg)}
  100%{opacity:0;transform:scale(1.07) rotate(-5deg) translateX(-4%)}
}
@keyframes ultCutinStreak {
  0%{transform:rotate(-7deg) translateX(-130%) scaleX(.3);opacity:0}
  25%{opacity:1}
  62%{transform:rotate(-7deg) translateX(12%) scaleX(1);opacity:1}
  100%{transform:rotate(-7deg) translateX(140%) scaleX(.5);opacity:0}
}`;
    layer.appendChild(style);

    // 暗幕 + 旋转放射光
    const backdrop = document.createElement('div');
    backdrop.style.cssText = `position:absolute;inset:0;background:radial-gradient(circle at 50% 43%, ${rgba(theme.c1, .23)} 0%, rgba(26,17,5,.82) 30%, rgba(5,4,12,.94) 68%, rgba(0,0,0,.98) 100%);`;
    layer.appendChild(backdrop);

    const rays = document.createElement('div');
    rays.style.cssText = [
        'position:absolute', 'left:50%', 'top:43%', 'width:150vmax', 'height:150vmax',
        `background:repeating-conic-gradient(from 0deg, ${rgba(theme.c1, .20)} 0deg 2.5deg, transparent 2.5deg 13deg)`,
        'mask-image:radial-gradient(circle, transparent 0%, #000 28%, rgba(0,0,0,.82) 52%, transparent 72%)',
        '-webkit-mask-image:radial-gradient(circle, transparent 0%, #000 28%, rgba(0,0,0,.82) 52%, transparent 72%)',
        `animation:ultCutinRaysSpin ${dur}ms linear forwards`, 'opacity:0'
    ].join(';');
    layer.appendChild(rays);

    // 斜切黑金横幅
    const band = document.createElement('div');
    band.style.cssText = [
        'position:absolute', 'left:-18%', 'top:30%', 'width:136%', 'height:38vh', 'height:38dvh',
        'background:linear-gradient(90deg, rgba(0,0,0,0), rgba(10,7,11,.85) 15%, rgba(28,19,5,.95) 50%, rgba(10,7,11,.85) 85%, rgba(0,0,0,0))',
        `border-top:2px solid ${rgba(theme.c1, .88)}`, `border-bottom:1px solid ${rgba(theme.c2, .58)}`,
        `box-shadow:0 0 34px ${rgba(theme.c1, .34)}, inset 0 0 44px rgba(0,0,0,.65)`,
        'transform:rotate(-7deg) translateX(118%)',
        `animation:ultCutinBandSweep ${dur}ms cubic-bezier(.16,.84,.24,1) forwards`
    ].join(';');
    layer.appendChild(band);

    // 细亮光刃（从左扫到右）
    const streak = document.createElement('div');
    streak.style.cssText = [
        'position:absolute', 'left:-30%', 'top:49%', 'width:160%', 'height:3px',
        `background:linear-gradient(90deg, transparent, ${rgba(theme.c2, .95)} 32%, #fff 50%, ${rgba(theme.c1, .95)} 68%, transparent)`,
        `box-shadow:0 0 18px ${rgba(theme.c1, .9)}, 0 0 46px ${rgba(theme.c1, .55)}`,
        `animation:ultCutinStreak ${dur}ms cubic-bezier(.22,.7,.25,1) forwards`, 'opacity:0'
    ].join(';');
    layer.appendChild(streak);

    // Canvas 特效层
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:2;';
    layer.appendChild(canvas);

    // 文字区
    const content = document.createElement('div');
    content.style.cssText = [
        'position:absolute', 'left:0', 'right:0', 'top:50%', 'z-index:4',
        'display:flex', 'flex-direction:column', 'align-items:center', 'justify-content:center',
        'padding:0 5%', 'text-align:center', 'opacity:0',
        `animation:ultCutinTitleIn ${dur}ms cubic-bezier(.2,.86,.25,1) forwards`,
        'will-change:transform,opacity'
    ].join(';');

    const kicker = document.createElement('div');
    kicker.textContent = '奥 义';
    kicker.style.cssText = [
        'font-family:"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif',
        'font-size:clamp(12px,3.6vw,16px)', 'font-weight:800', 'letter-spacing:.5em', 'padding:5px 18px 5px 23px',
        'color:#fff8d8', `border:1px solid ${rgba(theme.c1, .85)}`, 'border-radius:99px',
        `background:rgba(18,11,2,.66)`, `box-shadow:0 0 16px ${rgba(theme.c1, .45)}, inset 0 0 10px ${rgba(theme.c1, .18)}`,
        `text-shadow:0 0 10px ${rgba(theme.c1, .9)}`
    ].join(';');

    const nameEl = document.createElement('div');
    nameEl.textContent = name;
    const nameLen = Array.from(name).length;
    const nameSize = nameLen <= 3 ? 'clamp(46px,15.5vw,86px)' : (nameLen <= 5 ? 'clamp(34px,11.5vw,64px)' : 'clamp(27px,8.6vw,50px)');
    nameEl.style.cssText = [
        'margin-top:12px', 'font-weight:900', 'line-height:1.04', 'letter-spacing:.06em', `font-size:${nameSize}`,
        `color:${theme.c1}`,
        `background:linear-gradient(180deg,#fffdf0 4%, ${theme.c1} 48%, #ad7410 100%)`,
        '-webkit-background-clip:text', 'background-clip:text', '-webkit-text-fill-color:transparent',
        `filter:drop-shadow(0 3px 0 rgba(28,14,0,.95)) drop-shadow(0 0 20px ${rgba(theme.c1, .75)})`
    ].join(';');

    const skillRow = document.createElement('div');
    skillRow.style.cssText = [
        'margin-top:13px', 'display:flex', 'align-items:center', 'justify-content:center',
        'gap:clamp(8px,2.4vw,14px)', 'max-width:100%'
    ].join(';');
    const mkLine = (flip) => {
        const line = document.createElement('i');
        line.style.cssText = `display:block;width:clamp(24px,9vw,56px);height:2px;border-radius:2px;background:linear-gradient(${flip ? '270deg' : '90deg'}, transparent, ${theme.c1});box-shadow:0 0 8px ${rgba(theme.c1, .7)};`;
        return line;
    };
    const skillEl = document.createElement('div');
    skillEl.textContent = shortSkill;
    skillEl.style.cssText = [
        'font-family:"STKaiti","KaiTi","SimSun",serif', 'font-weight:900', 'letter-spacing:.16em',
        'font-size:clamp(18px,5.2vw,29px)', 'color:#fffaf0', 'white-space:nowrap',
        `text-shadow:0 2px 0 #3b2400, 0 0 16px ${rgba(theme.c2, .9)}`
    ].join(';');
    skillRow.append(mkLine(false), skillEl, mkLine(true));
    content.append(kicker, nameEl, skillRow);
    layer.appendChild(content);

    document.body.appendChild(layer);

    // ── Canvas 粒子/法阵/剑光 ──
    const W = Math.max(1, layer.clientWidth || window.innerWidth || 360);
    const H = Math.max(1, layer.clientHeight || window.innerHeight || 640);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = W / 2, cy = H * 0.45;
    const maxR = Math.max(W, H) * 0.72;
    const TAU = Math.PI * 2;
    const particles = [];
    for (let i = 0; i < 64; i++) {
        particles.push({
            ang: Math.random() * TAU,
            spd: 0.22 + Math.random() * 0.82,
            size: 1 + Math.random() * 3.2,
            delay: Math.random() * 0.28,
            warm: Math.random() > 0.35
        });
    }
    const raysSeed = [];
    for (let i = 0; i < 24; i++) {
        raysSeed.push({ ang: (i / 24) * TAU + Math.random() * 0.18, len: 0.45 + Math.random() * 0.5, w: 1 + Math.random() * 2.2 });
    }

    const startAt = performance.now();
    let rafId = 0;
    let timerId = 0;
    let cleaned = false;

    const easeOut = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
    const clamp01 = (x) => Math.max(0, Math.min(1, x));

    function drawFrame(now) {
        if (cleaned) return;
        const t = clamp01((now - startAt) / dur);
        if (ctx) {
            ctx.clearRect(0, 0, W, H);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';

            // 1) 中央法阵环 + 扩散冲击环
            const pRing = clamp01((t - 0.03) / 0.55);
            if (pRing > 0 && pRing < 1) {
                const r = (0.08 + easeOut(pRing) * 0.62) * maxR;
                const alpha = Math.pow(1 - pRing, 1.35);
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(-0.35 + t * 1.6);
                ctx.strokeStyle = rgba(theme.c1, 0.78 * alpha);
                ctx.lineWidth = 2 + (1 - pRing) * 5;
                ctx.shadowColor = theme.c1;
                ctx.shadowBlur = 18;
                ctx.setLineDash([16, 10, 5, 10]);
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, TAU);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.strokeStyle = rgba(theme.c2, 0.55 * alpha);
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.arc(0, 0, r * 0.72, 0, TAU);
                ctx.stroke();
                ctx.restore();
            }

            // 2) 大剑光：两道斜向光束
            const pSlash = clamp01((t - 0.04) / 0.34);
            if (pSlash > 0 && pSlash < 1) {
                const alpha = Math.sin(Math.PI * pSlash);
                const shift = (0.5 - pSlash) * W * 0.32;
                for (let k = 0; k < 2; k++) {
                    const off = k === 0 ? 0 : 26;
                    ctx.beginPath();
                    ctx.moveTo(-W * 0.12 + shift, H * 0.73 + off);
                    ctx.quadraticCurveTo(W * 0.44 + shift, H * 0.49 + off, W * 1.12 + shift, H * 0.22 + off);
                    ctx.strokeStyle = rgba(k === 0 ? theme.c1 : theme.c2, 0.34 * alpha);
                    ctx.lineWidth = k === 0 ? 26 : 10;
                    ctx.lineCap = 'round';
                    ctx.shadowColor = theme.c1;
                    ctx.shadowBlur = 28;
                    ctx.stroke();
                    ctx.strokeStyle = `rgba(255,255,255,${0.62 * alpha})`;
                    ctx.lineWidth = k === 0 ? 3 : 1.5;
                    ctx.shadowBlur = 10;
                    ctx.stroke();
                }
            }

            // 3) 放射速度线
            const pRay = clamp01((t - 0.02) / 0.5);
            if (pRay > 0 && pRay < 1) {
                const alpha = Math.sin(Math.PI * pRay) * 0.55;
                for (const r of raysSeed) {
                    const flick = 0.55 + 0.45 * Math.sin(now * 0.02 + r.ang * 7);
                    const r0 = maxR * 0.26;
                    const r1 = maxR * (0.62 + r.len * 0.45) * easeOut(pRay);
                    ctx.beginPath();
                    ctx.moveTo(cx + Math.cos(r.ang) * r0, cy + Math.sin(r.ang) * r0);
                    ctx.lineTo(cx + Math.cos(r.ang) * r1, cy + Math.sin(r.ang) * r1);
                    ctx.strokeStyle = rgba(r.w > 2.2 ? theme.c2 : theme.c1, alpha * flick * 0.55);
                    ctx.lineWidth = r.w;
                    ctx.stroke();
                }
            }

            // 4) 飞散金粒
            const pPart = clamp01(t / 0.85);
            if (pPart > 0 && pPart < 1) {
                for (const p of particles) {
                    const local = clamp01((pPart - p.delay) / (1 - p.delay));
                    if (local <= 0 || local >= 1) continue;
                    const r = (0.05 + easeOut(local) * p.spd * 0.92) * maxR;
                    const x = cx + Math.cos(p.ang) * r;
                    const y = cy + Math.sin(p.ang) * r * 0.92;
                    const a = Math.sin(Math.PI * local) * 0.9;
                    const color = p.warm ? theme.c1 : theme.c2;
                    ctx.fillStyle = rgba(color, a);
                    ctx.shadowColor = color;
                    ctx.shadowBlur = 10;
                    ctx.beginPath();
                    ctx.arc(x, y, p.size * (0.45 + (1 - local) * 0.8), 0, TAU);
                    ctx.fill();
                }
            }

            // 5) 白闪（开头一拍）
            if (t < 0.17) {
                const fa = Math.pow(1 - t / 0.17, 2) * 0.52;
                ctx.globalCompositeOperation = 'source-over';
                ctx.shadowBlur = 0;
                ctx.fillStyle = `rgba(255,251,232,${fa})`;
                ctx.fillRect(0, 0, W, H);
            }
            ctx.restore();
        }
        if (t < 1) rafId = requestAnimationFrame(drawFrame);
    }
    rafId = requestAnimationFrame(drawFrame);

    function cleanup() {
        if (cleaned) return;
        cleaned = true;
        if (rafId) { try { cancelAnimationFrame(rafId); } catch (e) {} }
        if (timerId) { try { clearTimeout(timerId); } catch (e) {} }
        if (layer.parentNode) layer.remove();
        if (_activeCleanup === cleanup) _activeCleanup = null;
    }
    _activeCleanup = cleanup;
    timerId = setTimeout(cleanup, dur + 70);
    return true;
}