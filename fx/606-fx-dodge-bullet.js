//   按 bulletTotal 等比缩放（含撤退三段/返场/飞走/末段等待），屏息凝视单独保底 2000ms
// V6.5.0 | 2027-01-02 三句漫画台词加配音（开打开打/一个能打的都没有/我一定会回来的），走角色语音通道，演出结束即停
export const VER = 'fx/606-fx-dodge-bullet.js V6.5.0';

import { showComicBubble } from './601-fx-common-5v5-test.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { STORE_ACTION_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { snapshotUnitCellRobust, getUnitCell } from './611-fx-ref-manager.js';
import { clock } from '../infra/103-clock.js';
import { getPerfParam } from '../core/223-perf-params.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { stageBox, createZigzagLightning, createFlameBehind, createWindSplit, createBgParticles, createCounterStorm, triggerShake, buildClone } from './620-dodge-bullet-art.js';
import { preloadDodgeVoices, playDodgeVoice, stopDodgeVoice } from './627-dodge-voice.js';

// 子弹时间特效
export async function showDodgeBulletTime(attacker, defender, reboundDmg) {
    const TIMEOUT_MS = 18000;
    // 2026-10-25 整段时长读参数表（bulletDur），按当前 speed 档位；取不到回落 5000。
    //   各段原始时长总和 15470ms，按 bulletTotal 等比缩放；「屏息凝视」单独保底 2000ms。
    const bulletTotal = getPerfParam('bulletDur', GlobalStore.get('speed') || 300) || 5000;
    const BASE_TOTAL = 15470;
    const scale = bulletTotal / BASE_TOTAL;
    const T = (v) => Math.max(60, Math.round(v * scale));
    const breathDur = Math.max(2000, Math.round(3000 * scale));
    let isSkipped = false;
    let cleanupElements = [];
    const ctx = GlobalStore.get('playerContext');
    let resolved = false;

    // 真实时间兜底：防止任何原因导致 clock 不推进时永久卡住
    const timeoutId = setTimeout(() => {
        if (!resolved) { console.warn('[子弹时间] 超时，强制结束'); isSkipped = true; cleanup(); resolved = true; }
    }, TIMEOUT_MS);

    let cloneA = null;
    let cloneD = null;

    function cleanup() {
        // 只有跳过/超时中止才掐掉配音；正常演完让最后一句自然说完（否则「我一定会回来的」会被拦腰切断）
        if (isSkipped) stopDodgeVoice();
        cleanupElements.forEach(el => { if (el && el.parentNode) el.remove(); });
        clearTimeout(timeoutId);
        if (cloneA) { cloneA.remove(); cloneA = null; }
        if (cloneD) { cloneD.remove(); cloneD = null; }
        if (ctx && ctx.store) {
            if (attacker) {
                ctx.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: attacker.uid, _renderFlyMode: null, _renderActed: null });
                ctx.store.dispatch({ type: STORE_ACTION_TYPES.CLEAR_UNIT_FLASH, uid: attacker.uid });
            }
            if (defender) {
                ctx.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: defender.uid, _renderFlyMode: null, _renderActed: null });
                ctx.store.dispatch({ type: STORE_ACTION_TYPES.CLEAR_UNIT_FLASH, uid: defender.uid });
            }
            ctx.updateUI();
        }
    }

    try {
        preloadDodgeVoices();
        const cellA = getUnitCell(attacker);
        const cellD = getUnitCell(defender);
        if (!cellA || !cellD) { cleanup(); return; }

        // 必须在任何 await 之前读取 rect 和 innerHTML，同时 clone
        const rectA = snapshotUnitCellRobust(attacker);
        const rectD = snapshotUnitCellRobust(defender);
        if (!rectA || !rectD) { cleanup(); return; }
        const htmlA = cellA.innerHTML;
        const htmlD = cellD.innerHTML;

        // 设置 _renderFlyMode，让 renderGrid 重建时隐藏原格（fly 模式透明，ghost 模式虚影）
        const flyMode = GlobalStore.get('crashMode') || 'ghost';
        if (ctx && ctx.store) {
            ctx.store.dispatch({ type: STORE_ACTION_TYPES.CLEAR_UNIT_FLASH, uid: attacker.uid });
            ctx.store.dispatch({ type: STORE_ACTION_TYPES.CLEAR_UNIT_FLASH, uid: defender.uid });
            ctx.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: attacker.uid, _renderActed: true, _renderFlyMode: flyMode });
            ctx.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: defender.uid, _renderActed: true, _renderFlyMode: flyMode });
            ctx.updateUI();
        }

        const st = stageBox();
        // 回归稳定基准：用视口高度算，保证不管日志多长，它的相对位置都是固定的
        const pos = { ax: st.left + st.width * 0.09, ay: innerHeight * 0.16, dx: st.left + st.width * 0.64, dy: innerHeight * 0.68 };

        // 跳过按钮
        const skipBtn = document.createElement('div');
        skipBtn.className = 'skip-btn';
        skipBtn.textContent = '跳过';
        // 跳过按钮：right 按舞台算（屏幕右缘到柱子右缘的距离 + 柱宽的 8%），宽屏上不飘进黑边，手机上与原 8% 等价
        const skipRight = (window.innerWidth - st.right + st.width * 0.08) + 'px';
        skipBtn.style.cssText = 'position:fixed;bottom:12%;right:' + skipRight + ';z-index:99999;'
            + 'color:rgba(255,255,255,0.7);font-size:18px;font-weight:bold;'
            + 'cursor:pointer;pointer-events:auto;transform:rotate(-30deg);'
            + 'text-align:center;line-height:1;letter-spacing:2px;';
        skipBtn.addEventListener('click', () => {
            isSkipped = true;
            cleanup();
            resolved = true;
            GlobalStore.set('bulletTimeActive', false);
        });
        document.body.appendChild(skipBtn);
        cleanupElements.push(skipBtn);

        // 阶段1：闪电劈开画面，进入子弹时间
        const lightning = createZigzagLightning();
        cleanupElements.push(lightning);
        await clock.waitReal(T(400));
        if (isSkipped) { cleanup(); return; }

        // 黑幕
        const mask = document.createElement('div');
        mask.className = 'bullet-mask';
        mask.setAttribute('data-fx', 'temporary');
        mask.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;'
            + 'background:rgba(0,0,0,0.92);z-index:9999;pointer-events:none;';
        document.body.appendChild(mask);
        cleanupElements.push(mask);
        await clock.waitReal(T(200));
        if (isSkipped) { cleanup(); return; }

        // 反击者克隆体（从右侧飞入）
        cloneD = buildClone(htmlD, rectD, `
            left: ${st.right}px;
            top: ${pos.dy - rectD.height/2}px;
            width: ${rectD.width}px;
            height: ${rectD.height}px;
            transform: scale(0.8);
            filter: drop-shadow(0 0 8px #00bcd4) drop-shadow(0 0 20px rgba(0,188,212,0.5));
            background: #ffd700;
            border: 3px solid #b8860b;
        `);
        cloneD.querySelectorAll('*').forEach(el => { el.style.color = '#1a1a1a'; });
        cleanupElements.push(cloneD);

        const defCenterX = pos.dx + rectD.width/2;
        const defCenterY = pos.dy + rectD.height/2;
        const defInitialLeft = pos.dx;
        const defInitialTop = pos.dy - rectD.height/2;

        // 攻击者克隆体
        cloneA = buildClone(htmlA, rectA, `
            left: ${pos.ax - st.width*0.06}px;
            top: ${pos.ay - innerHeight*0.06}px;
            width: ${rectA.width}px;
            height: ${rectA.height}px;
            transform: scale(0.6);
            background: #1e6bb8;
            border: 3px solid #0d47a1;
        `);
        cloneA.querySelectorAll('*').forEach(el => { el.style.color = '#ffffff'; });
        cleanupElements.push(cloneA);

        const startAX = pos.ax - st.width*0.06;
        const startAY = pos.ay - innerHeight*0.06;

        const kanzhao = showComicBubble('看招！', startAX + 40, startAY + 10, '');
        if (kanzhao) kanzhao.setAttribute('data-fx', 'temporary');
        cleanupElements.push(kanzhao);

        // 攻击者进场
        await clock.animateReal(T(500), (t) => {
            if (isSkipped) return;
            cloneA.style.left = (startAX + (pos.ax - startAX) * t) + 'px';
            cloneA.style.top = (startAY + (pos.ay - startAY) * t) + 'px';
            cloneA.style.transform = `scale(${0.6 + 0.5 * t})`;
        });
        if (isSkipped) { cleanup(); return; }

        await clock.waitReal(T(100));
        if (isSkipped) { cleanup(); return; }

        const bubbleY = defCenterY - rectD.height/2 - 100;
        const openBubble = showComicBubble('开打开打！', defCenterX, bubbleY, 'bubble-arrow-up');
        if (openBubble) openBubble.setAttribute('data-fx', 'temporary');
        cleanupElements.push(openBubble);
        playDodgeVoice('open', () => !isSkipped && !resolved);

        // 防御者进场
        await clock.animateReal(T(500), (t) => {
            if (isSkipped) return;
            cloneD.style.left = (st.right + (pos.dx - st.right) * t) + 'px';
            cloneD.style.transform = `scale(${0.8 + 0.4 * t})`;
        });
        if (isSkipped) { cleanup(); return; }

        await clock.waitReal(T(600));
        if (isSkipped) { cleanup(); return; }

        // 屏息凝视
        const glow = document.createElement('div');
        glow.className = 'breath-glow';
        cloneA.appendChild(glow);
        // 彻底抛弃 getBoundingClientRect（因为它会把动画缩放算进去导致偏移）
        // 风暴的 Y 坐标：落点中心 pos.dy，减去原始高度的一半（即格子顶边），再往上抬 15px 留出呼吸感
        const stormCX = pos.dx + rectD.width / 2;
        const stormCY = pos.dy - rectD.height / 2 - 15;
        const storm = createCounterStorm(stormCX, stormCY);
        storm.setAttribute('data-fx', 'temporary');
        cleanupElements.push(storm);
        document.body.appendChild(storm);
        await clock.waitReal(breathDur);
        if (isSkipped) { cleanup(); return; }

        glow.remove();
        lightning.remove();
        storm.remove();

        // 阶段2：攻击者带着火焰和风压高速冲刺接近
        const attackAngle = Math.atan2(pos.dy - pos.ay, pos.dx - pos.ax);
        // 火焰和风刃直接挂载到 cloneA 内部，利用 CSS 嵌套坐标系，绝对不会脱节
        const flame = createFlameBehind(attackAngle);
        flame.style.left = '30%'; // 对齐克隆体中心偏左
        if (flame) flame.setAttribute('data-fx', 'temporary');
        cleanupElements.push(flame);
        cloneA.appendChild(flame);

        const windLines = createWindSplit();
        windLines.forEach(l => {
            l.setAttribute('data-fx', 'temporary');
            cloneA.appendChild(l);
        });

        const particles = createBgParticles(pos.ax, pos.ay);
        particles.forEach(p => cleanupElements.push(p));
        const shield = document.createElement('div');
        shield.className = 'wind-shield';
        cloneA.appendChild(shield);
        cleanupElements.push(shield);

        // 抖动：900ms 内 scale 0.9→1.2 + 随机位移；冲刺开始时置 shakeStopped 停用
        let shakeStopped = false;
        clock.animateReal(T(900), (p) => {
            if (shakeStopped || isSkipped) return;
            const offX = (Math.random()-0.5)*4;
            const offY = (Math.random()-0.5)*4;
            cloneA.style.transform = `scale(${0.9 + p * 0.3}) translate(${offX}px, ${offY}px)`;
        });

        // 快速冲刺
        const startX = parseFloat(cloneA.style.left);
        const startY = parseFloat(cloneA.style.top);
        // 目标点 = 防御者中心点 - 攻击者半宽半高（绝对相撞）
        const targetX = pos.dx + (rectD.width - rectA.width) / 2;
        const targetY = pos.dy + (rectD.height - rectA.height) / 2;
        
        const dx = targetX - startX;
        const dy = targetY - startY;
        const midX = startX + dx * 0.75;
        const midY = startY + dy * 0.75;
        
        await clock.animateReal(T(1500), (t) => {
            if (isSkipped) return;
            const cx = startX + (midX - startX) * t;
            const cy = startY + (midY - startY) * t;
            cloneA.style.left = cx+'px';
            cloneA.style.top = cy+'px';
        });
        if (isSkipped) { cleanup(); return; }

        // 慢速接近
        const slowX = targetX;
        const slowY = targetY;
        shakeStopped = true;
        cloneA.style.transform = 'scale(1.1)';
        await clock.animateReal(T(600), (t) => {
            if (isSkipped) return;
            const cx = midX + (slowX - midX) * t;
            const cy = midY + (slowY - midY) * t;
            cloneA.style.left = cx+'px';
            cloneA.style.top = cy+'px';
        });
        if (isSkipped) { cleanup(); return; }

        flame.remove();
        windLines.forEach(l=>l.remove());
        particles.forEach(p=>p.remove());
        shield.remove();

        // 防御者前顶
        cloneD.style.transition = `transform ${T(150)}ms ease-out`;
        cloneD.style.transform = 'scale(1.15) translate(10px, 10px)';
        await clock.waitReal(T(150));
        if (isSkipped) { cleanup(); return; }
        cloneD.style.transition = `transform ${T(220)}ms ease-in`;
        cloneD.style.transform = 'scale(1.25) translate(-40px, -40px)';
        await clock.waitReal(T(220));
        if (isSkipped) { cleanup(); return; }

        // 阶段3：双方碰撞
        const colX = (parseFloat(cloneA.style.left) + parseFloat(cloneD.style.left)) / 2;
        const colY = (parseFloat(cloneA.style.top) + parseFloat(cloneD.style.top)) / 2;
        const shockwave = document.createElement('div');
        shockwave.className = 'shockwave';
        shockwave.setAttribute('data-fx', 'temporary');
        shockwave.style.left = (colX - 40)+'px';
        shockwave.style.top = (colY - 40)+'px';
        shockwave.style.zIndex = '10040';
        document.body.appendChild(shockwave);
        cleanupElements.push(shockwave);
        const dmg = document.createElement('div');
        dmg.textContent = '反击! ' + fmtNum(reboundDmg);
        dmg.style.position = 'fixed';
        dmg.style.left = colX + 'px';
        dmg.style.top = colY + 'px';
        dmg.style.fontSize = '28px';
        dmg.style.fontWeight = 'bold';
        dmg.style.color = '#2ecc71';
        dmg.style.zIndex = '10025';
        dmg.style.animation = `dmgBounce ${T(800)}ms ease-out forwards`;
        document.body.appendChild(dmg);
        cleanupElements.push(dmg);
        clock.waitReal(T(800)).then(() => dmg.remove());
        triggerShake();

        // 阶段4：攻击者被反震击飞
        const retX = parseFloat(cloneA.style.left);
        const retY = parseFloat(cloneA.style.top);
        // 三段内部按同一 scale 缩，总时长 = 三段之和（三段的 elapsed 分界必须用缩后的值）
        const retreatSlow = T(300), retreatAccel = T(800), retreatFast = T(800);
        const retreatTotal = retreatSlow + retreatAccel + retreatFast;
        const retreatSlowRatio = 0.06;
        const retreatAccelRatio = 0.2;

        await clock.animateReal(retreatTotal, (p) => {
            if (isSkipped) return;
            if (p >= 1) {
                cloneA.style.left = (pos.ax + 30) + 'px';
                cloneA.style.top = (pos.ay + 20) + 'px';
                cloneA.style.transform = 'scale(0.5) rotate(180deg)';
                return;
            }
            const elapsed = p * retreatTotal;
            let curX, curY, curTrans;
            if (elapsed < retreatSlow) {
                const t = elapsed / retreatSlow;
                curX = retX - dx * retreatSlowRatio * t;
                curY = retY - dy * retreatSlowRatio * t;
                curTrans = 'scale(1.0) rotate(-2deg)';
            } else if (elapsed < retreatSlow + retreatAccel) {
                const t = (elapsed - retreatSlow) / retreatAccel;
                const e = 1 - Math.pow(1 - t, 2);
                curX = retX - dx * (retreatSlowRatio + retreatAccelRatio * e);
                curY = retY - dy * (retreatSlowRatio + retreatAccelRatio * e);
                curTrans = `scale(${1.0 - t*0.3}) rotate(${-2 - t*8}deg)`;
            } else {
                const t = (elapsed - retreatSlow - retreatAccel) / retreatFast;
                const baseX = retX - dx * (retreatSlowRatio + retreatAccelRatio);
                const baseY = retY - dy * (retreatSlowRatio + retreatAccelRatio);
                curX = baseX + (pos.ax + 30 - baseX) * t;
                curY = baseY + (pos.ay + 20 - baseY) * t;
                curTrans = `scale(${0.7 - t*0.2}) rotate(${t*180}deg)`;
            }
            cloneA.style.left = curX + 'px';
            cloneA.style.top = curY + 'px';
            cloneA.style.transform = curTrans;
        });
        if (isSkipped) { cleanup(); return; }

        cloneA.style.animation = 'remnantRotate 1.5s linear infinite';

        // 防御者返回动画
        const returnDuration = T(600);
        const currentDLeft = parseFloat(cloneD.style.left);
        const currentDTop = parseFloat(cloneD.style.top);
        await clock.animateReal(returnDuration, (t) => {
            if (isSkipped) return;
            const curLeft = currentDLeft + (defInitialLeft - currentDLeft) * t;
            const curTop = currentDTop + (defInitialTop - currentDTop) * t;
            cloneD.style.left = curLeft + 'px';
            cloneD.style.top = curTop + 'px';
            cloneD.style.transform = `scale(${0.9 + 0.1 * t})`;
        });
        if (isSkipped) { cleanup(); return; }

        const defBubbleY = defInitialTop + rectD.height + 20;
        const grinBubble = showComicBubble('哼，一个能打的都没有', defCenterX, defBubbleY, 'bubble-arrow-up');
        cleanupElements.push(grinBubble);
        playDodgeVoice('grin', () => !isSkipped && !resolved);

        // 攻击者飞走
        const flyAwayStartX = parseFloat(cloneA.style.left);
        const flyAwayStartY = parseFloat(cloneA.style.top);
        const maxDistX = st.width * 0.10;
        const maxDistY = innerHeight * 0.10;
        await clock.animateReal(T(2000), (t) => {
            if (isSkipped) return;
            const ease = t * t;
            cloneA.style.left = (flyAwayStartX - maxDistX * ease) + 'px';
            cloneA.style.top = (flyAwayStartY - maxDistY * ease) + 'px';
            const scale = Math.max(0.12, 0.5 * (1 - t * 0.76));
            cloneA.style.transform = `scale(${scale}) rotate(${t * 17 * 360}deg)`;
            cloneA.style.opacity = 1 - t * (1 - 0.4);
        });
        if (isSkipped) { cleanup(); return; }

        const attBubbleX = pos.ax + 60;
        const attBubbleY = pos.ay + 40;
        const returnBubble = showComicBubble('啊，我一定会回来的！', attBubbleX, attBubbleY, 'bubble-arrow-down');
        cleanupElements.push(returnBubble);
        playDodgeVoice('back', () => !isSkipped && !resolved);

        await clock.waitReal(T(3000));
        if (isSkipped) { cleanup(); return; }

        mask.classList.remove('active-full');
        cloneA.style.opacity = '0';
        cloneD.style.opacity = '0';
        shockwave.style.opacity = '0';
        await clock.waitReal(T(200));

        cleanup();
    } catch (e) {
        isSkipped = true;
        cleanup();
    } finally {
        GlobalStore.set('bulletTimeActive', false);
        clearTimeout(timeoutId);
        resolved = true;
    }
}