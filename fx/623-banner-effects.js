//   光明顶 5v5 · 横幅 / 气泡 / 爱心特效（从 fx/601 拆出）
// 预估字节数：约 6.4 KB（6400 字节）
export const VER = 'fx/623-banner-effects.js V1.0.0';

import { clock } from '../infra/103-clock.js';
import { initPool, acquireFromPool, setPoolFallback } from './622-pool.js';

function createBuffBannerEl() { let d = document.createElement('div'); d.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:10030;pointer-events:none;white-space:nowrap;'; return d; }
setPoolFallback('buffBanner', createBuffBannerEl);
initPool('buffBanner', createBuffBannerEl);

// 战报条（众志成城九人满员专用）：暗底金边横贯屏宽 + 主标题 + 数值副标题，横向展开入场
//   2026-11-20 手机适配：只缩字号、绝不换行——主标题一行、副标题一行（老板：换行丑）。
const WAR_BANNER_MAIN_CSS = 'font-size:clamp(1.05rem,4.4vw,3rem);font-weight:bold;color:#ffd700;letter-spacing:1px;white-space:nowrap;text-align:center;text-shadow:0 0 22px rgba(255,215,0,.9),0 2px 0 #6b4a00;';
const WAR_BANNER_SUB_CSS = 'font-size:clamp(0.68rem,2.6vw,1rem);color:#ffe9a8;letter-spacing:1px;white-space:nowrap;text-align:center;text-shadow:0 1px 2px #000;';

export async function showBuffBanner(text, opts) {
    const war = !!(opts && opts.warReport);
    const dur = (opts && opts.duration) || (war ? 2400 : 1500);
    return new Promise(resolve => {
        try {
            acquireFromPool('buffBanner', (banner) => {
                if (!banner) return;
                if (war) {
                    // 池元素会被普通横幅复用，样式与子节点每次全量重建，防旧样式残留
                    banner.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:10030;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px clamp(8px,3vw,72px);max-width:96vw;box-sizing:border-box;white-space:nowrap;text-align:center;background:linear-gradient(90deg,transparent,rgba(10,8,2,.82) 18%,rgba(10,8,2,.82) 82%,transparent);border-top:1px solid rgba(255,215,0,.75);border-bottom:1px solid rgba(255,215,0,.75);box-shadow:0 0 32px rgba(255,215,0,.18);';
                    banner.textContent = '';
                    const main = document.createElement('div');
                    main.textContent = text;
                    main.style.cssText = WAR_BANNER_MAIN_CSS;
                    banner.appendChild(main);
                    if (opts.subtitle) {
                        const sub = document.createElement('div');
                        sub.textContent = opts.subtitle;
                        sub.style.cssText = WAR_BANNER_SUB_CSS;
                        banner.appendChild(sub);
                    }
                    banner.style.animation = 'none';
                    banner.offsetHeight;
                    banner.style.animation = `warBannerPop ${dur}ms ease-out forwards`;
                } else {
                    // 普通横幅恢复原尺寸（2026-11-20 老板：只让九人战报条变小，热血奋战等别动）
                    banner.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);font-size:2.5rem;font-weight:bold;color:#ffd700;z-index:10030;pointer-events:none;text-shadow:0 0 20px rgba(255,215,0,0.8);white-space:nowrap;';
                    banner.textContent = text;
                    banner.style.animation = 'none';
                    banner.offsetHeight;
                    banner.style.animation = `bannerPop ${dur}ms ease-out forwards`;
                }
            }, dur);
        } catch (e) {
            console.error('showBuffBanner 对象池异常:', e);
        }
        // 阻塞横幅：clock.wait 在暂停时挂起、快进时立即完成，不会死锁
        clock.wait(dur).then(resolve);
    });
}

// 大型横幅，用于闪避反击等重要事件，不走对象池，独立创建
export function showCriticalBanner(text) {
    return new Promise(resolve => {
        const banner = document.createElement('div');
        banner.textContent = text;
        // 闪避反击等大横幅：字号随屏宽缩放，最长不超 94vw（原 3.5rem 在手机上超出屏幕）
        // V6.3.22：下界 1.6rem → 2.4rem（2026-11-20 两次「手机适配」把下界压到 1.6rem，窄屏 25px 比原 56px 小一半，
        //   老板连报两次）。9vw 保证手机约 35px、由下界托到 38px，桌面仍封顶 3.5rem。
        banner.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);font-size:clamp(2.4rem,9vw,3.5rem);font-weight:bold;color:#FFD700;z-index:10050;pointer-events:none;text-shadow:0 0 30px rgba(255,215,0,0.9), 0 0 10px black;white-space:nowrap;max-width:94vw;animation:bannerPop 2.5s ease-out forwards;';
        document.body.appendChild(banner);
        clock.wait(2500).then(() => {
            if (banner.parentNode) banner.remove();
            resolve();
        });
    });
}

// 通用气泡
export function showComicBubble(text, x, y, className) {
    const bubble = document.createElement('div');
    bubble.className = `comic-bubble ${className}`; bubble.textContent = text;
    bubble.style.left = x + 'px'; bubble.style.top = y + 'px';
    bubble.style.transform = 'translate(-50%, -50%)';
    bubble.style.position = 'fixed'; bubble.style.zIndex = '10030';
    bubble.style.background = 'white'; bubble.style.border = '2px solid #FFD700';
    bubble.style.borderRadius = '20px'; bubble.style.padding = '10px 20px';
    bubble.style.fontWeight = 'bold'; bubble.style.fontSize = '16px';
    bubble.style.boxShadow = '0 4px 15px rgba(0,0,0,0.3)';
    bubble.style.pointerEvents = 'none'; bubble.style.whiteSpace = 'nowrap';
    bubble.style.animation = 'bubbleIn 0.3s ease-out';
    bubble.setAttribute('data-fx', 'temporary');
    document.body.appendChild(bubble);
    clock.wait(4000).then(() => {
        bubble.style.transition = 'opacity 0.3s'; bubble.style.opacity = '0';
        clock.wait(300).then(() => bubble.remove());
    });
    return bubble;
}

// 新婚爱心特效（在格子中间显示淡粉红爱心）
export function showHeartEffect(unit) {
    let grid = document.querySelector(`[data-uid="${unit.uid}"]`);
    if (!grid) return;

    let heart = document.createElement('div');
    heart.setAttribute('data-fx', 'temporary');
    heart.innerHTML = '💖';
    grid.style.position = 'relative';
    heart.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:24px;color:#FFB6C1;text-shadow:0 0 8px #FFB6C1;z-index:9999;opacity:0;transition:opacity 0.3s, transform 0.3s;pointer-events:none;';
    grid.appendChild(heart);

    requestAnimationFrame(() => {
        heart.style.opacity = '1';
        heart.style.transform = 'translate(-50%, -120%)';
    });

    clock.wait(1500).then(() => { heart.style.opacity = '0'; });
    clock.wait(2000).then(() => { if (heart.parentNode) heart.parentNode.removeChild(heart); });
}

// 快乐掉血闪动特效（淡红色闪动）
export function showPinkFlash(unit) {
    let grid = document.querySelector(`[data-uid="${unit.uid}"]`);
    if (!grid) return;
    let flash = document.createElement('div');
    flash.className = 'pink-flash';
    flash.setAttribute('data-fx', 'temporary');
    flash.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;background:rgba(255, 105, 180, 0.4);z-index:9;pointer-events:none;opacity:0;';
    grid.appendChild(flash);
    let lastPhase = -1;
    clock.animate(600, (p) => {
        const phase = Math.min(3, Math.floor(p * 4));
        if (phase !== lastPhase) {
            lastPhase = phase;
            flash.style.opacity = (phase % 2 === 0) ? '1' : '0';
        }
        if (p >= 1) {
            flash.style.opacity = '0';
            clock.wait(300).then(() => { if (flash.parentNode) flash.parentNode.removeChild(flash); });
        }
    });
}
