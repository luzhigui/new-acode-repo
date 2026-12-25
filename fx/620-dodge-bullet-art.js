// fx/620-dodge-bullet-art.js — 闪避子弹时间视效 DOM 构件/道具（从 fx/606 拆出）
// 预估字节数：约 5.8 KB（5950 字节）
export const VER = 'fx/620-dodge-bullet-art.js V1.0.0';
import { clock } from '../infra/103-clock.js';

// 宽屏留黑适配：舞台=body 那根居中限宽 520px 的"手机柱"。
// 本文件原先全按 innerWidth（整块屏幕）算分镜位置——宽屏电脑上闪电/克隆体/分镜框会飞进两侧黑边。
// 统一改按舞台矩形换算；手机上舞台=全屏（left=0, width=innerWidth），行为一个像素不变。
export function stageBox() {
    const r = document.body.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
}

export function createZigzagLightning() {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "lightning-split");
    svg.setAttribute('data-fx', 'temporary');
    const st = stageBox();
    svg.style.position = 'fixed'; svg.style.left = st.left + 'px'; svg.style.top = st.top + 'px';
    svg.style.width = st.width + 'px'; svg.style.height = st.height + 'px'; svg.style.pointerEvents = 'none';
    svg.style.zIndex = '9995';
    const w = st.width, h = st.height;
    const d = `M${w*0.95},${h*0.15} L${w*0.65},${h*0.25} L${w*0.8},${h*0.35} L${w*0.5},${h*0.45} L${w*0.65},${h*0.55} L${w*0.25},${h*0.65} L${w*0.05},${h*0.95}`;
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", d);
    path.setAttribute("stroke", "#FFD700");
    path.setAttribute("stroke-width", "4");
    path.setAttribute("fill", "none");
    svg.appendChild(path);
    document.body.appendChild(svg);
    return svg;
}

export function createFlameBehind(angle) {
    const container = document.createElement('div');
    container.className = 'flame-trail';
    container.style.position = 'absolute'; 
    container.style.zIndex = '-1'; // 放到克隆体背后
    container.style.pointerEvents = 'none';
    container.style.transform = `rotate(${angle}rad)`;
    container.style.left = '50%'; 
    container.style.top = '50%';
    container.style.transformOrigin = '0 0';
    const colors = ['#ff4500','#ff6600','#ff8800','#ffaa00','#ffcc00','#ffff00'];
    for (let i = 0; i < 10; i++) {
        const f = document.createElement('div');
        f.className = 'flame-layer';
        f.style.position = 'absolute'; f.style.borderRadius = '50% 0 0 50%'; f.style.opacity = '0.8';
        f.style.width = (90 - i * 6) + 'px'; f.style.height = (18 - i * 1) + 'px';
        f.style.left = (-180 + i * 10) + 'px'; f.style.top = (-18 + i * 1) + 'px';
        f.style.background = colors[i % 6];
        f.style.animation = 'flameFlicker 0.2s infinite alternate';
        container.appendChild(f);
    }
    return container;
}

export function createWindSplit() {
    const lines = [];
    for (let i = 0; i < 12; i++) {
        const line = document.createElement('div');
        line.className = 'wind-split';
        const offY = (i < 6) ? (-30 - i*5) : (10 + (i-6)*5);
        line.style.left = '-60px'; line.style.top = (offY) + 'px';
        line.style.position = 'absolute'; line.style.zIndex = '-1'; line.style.pointerEvents = 'none';
        line.style.width = '80px'; line.style.height = '2px';
        line.style.background = 'linear-gradient(to right, white, transparent)';
        line.style.opacity = '0.6';
        line.style.animation = 'windMove 0.6s linear infinite';
        lines.push(line);
    }
    return lines;
}

export function createBgParticles(x, y) {
    const particles = [];
    for (let i = 0; i < 30; i++) {
        const p = document.createElement('div');
        p.className = 'bg-particle';
        p.style.position = 'fixed'; p.style.width = '3px'; p.style.height = '3px';
        p.style.background = 'white'; p.style.borderRadius = '50%';
        p.style.opacity = '0.5'; p.style.zIndex = '9996'; p.style.pointerEvents = 'none';
        p.style.left = (x + (Math.random()-0.5)*200) + 'px';
        p.style.top = (y + (Math.random()-0.5)*100) + 'px';
        p.style.animation = 'particleMove 1s linear infinite';
        document.body.appendChild(p);
        particles.push(p);
    }
    return particles;
}

export function createCounterStorm(x, y) {
    const container = document.createElement('div');
    container.className = 'counter-storm';
    container.style.position = 'fixed'; container.style.zIndex = '10060'; container.style.pointerEvents = 'none';
    container.style.left = (x - 45) + 'px'; container.style.top = (y - 20) + 'px';
    container.style.width = '90px'; container.style.height = '40px';
    container.style.transformStyle = 'preserve-3d';
    container.style.transform = 'rotateX(75deg)';
    for (let i = 0; i < 4; i++) {
        const ring = document.createElement('div');
        ring.className = 'storm-ring';
        ring.style.position = 'absolute'; ring.style.left = '0px'; ring.style.top = (i * 12) + 'px';
        ring.style.width = '90px'; ring.style.height = '10px';
        ring.style.setProperty('border', '3px solid #ffffff', 'important');
        ring.style.setProperty('border-radius', '50%', 'important');
        ring.style.setProperty('box-shadow', '0 0 8px #ffffff, 0 0 20px rgba(255,255,255,0.5)', 'important');
        if (i > 0) ring.style.animationDelay = `-${i * 0.15}s`;
        container.appendChild(ring);
    }
    const hammerLeft = document.createElement('div');
    hammerLeft.style.cssText = 'position:absolute;left:0px;top:5px;width:8px;height:8px;background:white;border-radius:50%;box-shadow:0 0 8px white;';
    container.appendChild(hammerLeft);
    const hammerRight = document.createElement('div');
    hammerRight.style.cssText = 'position:absolute;right:0px;top:5px;width:8px;height:8px;background:white;border-radius:50%;box-shadow:0 0 8px white;';
    container.appendChild(hammerRight);
    document.body.appendChild(container);
    return container;
}

export function triggerShake() {
    document.body.classList.add('shake-screen');
    clock.wait(200).then(() => document.body.classList.remove('shake-screen'));
}

// 构建克隆体：基于 innerHTML 与固定样式，不继承原格任何状态
export function buildClone(innerHTML, rect, extraCSS) {
    const clone = document.createElement('div');
    clone.setAttribute('data-fx', 'temporary');
    // 补 cell 类：只用 innerHTML 会丢外层布局（align-items/gap/padding 全无），
    //   图标被 stretch 拉到整格高度 → 贴左上角。加回 cell 后与 82 的 cloneNode 行为一致
    clone.classList.add('bullet-clone', 'cell');
    clone.innerHTML = innerHTML;
    clone.style.cssText = `
        position: fixed;
        left: ${rect.left}px;
        top: ${rect.top}px;
        width: ${rect.width}px;
        height: ${rect.height}px;
        z-index: 10050;
        margin: 0;
        transform: none;
        pointer-events: none;
        display: flex;
        border: 2px solid #bbb;
        border-radius: 5px;
        box-sizing: border-box;
        ${extraCSS || ''}
    `;
    document.body.appendChild(clone);
    return clone;
}

