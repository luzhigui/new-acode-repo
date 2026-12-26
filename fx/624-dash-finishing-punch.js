// fx/624-dash-finishing-punch.js — 唐文亮冲刺收尾标枪演出（从 fx/616 拆出）
// 预估字节数：约 5.2 KB（5300 字节）
export const VER = 'fx/624-dash-finishing-punch.js V1.0.0';

import { clock } from '../infra/103-clock.js';
import { sparkBurstAt, impactRing, screenShake } from './621-dash-art.js';
// ============================== 标枪收尾（原 finishing punch 替身） ==============================
// 从唐文亮位置向目标飞一根 CSS 标枪（shaft 64×8 + head 22px 三角），
//   飞 400ms、扎中停留 200ms；随后白光+火花+冲击环+屏震；最后唐文亮回到原位。
// 位置只动 left/top（transform 只放枪身旋转），不碰唐文亮克隆体的 transform（保留 baseScale）。
export async function performFinishingPunch(twEl, targetEl, T = (v) => v) {
    const twR = twEl.getBoundingClientRect();
    const tgR = targetEl.getBoundingClientRect();
    const dx = (tgR.left + tgR.width / 2) - (twR.left + twR.width / 2);
    const dy = (tgR.top + tgR.height / 2) - (twR.top + twR.height / 2);
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist, ny = dy / dist;
    const baseLeft = parseFloat(twEl.style.left) || twR.left;
    const baseTop = parseFloat(twEl.style.top) || twR.top;
    // 克隆体是 position:fixed（left/top = 视口坐标）；真格 .cell 是 position:relative
    //   （left/top = 相对偏移，基线必须从 0 起，否则把整格顶到 left=视口x 的位置回不来）
    const isRel = getComputedStyle(twEl).position !== 'fixed';
    const baseL = isRel ? (parseFloat(twEl.style.left) || 0) : baseLeft;
    const baseT = isRel ? (parseFloat(twEl.style.top) || 0) : baseTop;

    // 1. 蓄力后缩（120ms）
    await clock.animateReal(T(120), (p) => {
        const e = 1 - Math.pow(1 - p, 3);
        twEl.style.left = (baseL - nx * 8 * e).toFixed(1) + 'px';
        twEl.style.top = (baseT - ny * 8 * e).toFixed(1) + 'px';
    });

    // 2. 标枪飞行（400ms）
    const jv = document.createElement('div');
    jv.setAttribute('data-fx', 'temporary');
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    jv.style.cssText = `position:fixed;z-index:10080;pointer-events:none;transform:translate(-100%, -50%) rotate(${angle}deg);transform-origin: 100% 50%;display:flex;align-items:center;filter:drop-shadow(0 4px 6px rgba(0,0,0,0.5));`;
    const shaft = document.createElement('div');
    shaft.style.cssText = 'width:64px;height:8px;background:linear-gradient(180deg, #8b6f4b, #5c4033);border-radius:4px 0 0 4px;box-shadow:inset 0 2px 2px rgba(255,255,255,0.2);';
    const head = document.createElement('div');
    head.style.cssText = 'width:0;height:0;border-left:22px solid #e0e0e0;border-top:8px solid transparent;border-bottom:8px solid transparent;filter:drop-shadow(0 0 6px rgba(255,255,255,0.9));';
    jv.appendChild(shaft);
    jv.appendChild(head);
    document.body.appendChild(jv);

    const startX = baseLeft + twR.width / 2;
    const startY = baseTop + twR.height / 2;
    const endX = tgR.left + tgR.width / 2;
    const endY = tgR.top + tgR.height / 2;

    await clock.animateReal(T(400), (p) => {
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        jv.style.left = (startX + (endX - startX) * e).toFixed(1) + 'px';
        jv.style.top = (startY + (endY - startY) * e).toFixed(1) + 'px';
    });
    // 扎中后停留 200ms
    await clock.waitReal(T(200));
    jv.remove();

    // 3. 命中爆发（白光 + 火花 + 冲击环 + 屏震）
    const flash = document.createElement('div');
    flash.setAttribute('data-fx', 'temporary');
    flash.style.cssText = `position:fixed;left:${tgR.left}px;top:${tgR.top}px;width:${tgR.width}px;height:${tgR.height}px;border-radius:6px;background:radial-gradient(circle,#fff 0%,rgba(255,240,180,0.4) 60%,rgba(255,255,255,0) 100%);pointer-events:none;z-index:10080;`;
    document.body.appendChild(flash);
    clock.animateReal(T(230), (p) => {
        flash.style.opacity = (1 - p).toFixed(3);
        flash.style.transform = `scale(${(1 + p * 0.18).toFixed(2)})`;
    }).then(() => flash.remove());
    targetEl.classList.add('shake');
    setTimeout(() => targetEl.classList.remove('shake'), 420);
    const cx = tgR.left + tgR.width / 2, cy = tgR.top + tgR.height / 2;
    sparkBurstAt(cx, cy, '#fff2b0', 16);
    sparkBurstAt(cx, cy, '#ff9f43', 10);
    impactRing({ left: tgR.left, top: tgR.top, w: tgR.width, h: tgR.height, cx, cy }, 'rgba(255,255,255,0.95)');
    screenShake();

    // 4. 回到原位（left/top 回 base）
    await clock.animateReal(T(200), (p) => {
        const e = 1 - Math.pow(1 - p, 3);
        twEl.style.left = (baseL - nx * 8 * (1 - e)).toFixed(1) + 'px';
        twEl.style.top = (baseT - ny * 8 * (1 - e)).toFixed(1) + 'px';
    });
    twEl.style.left = baseL + 'px';
    twEl.style.top = baseT + 'px';
}


