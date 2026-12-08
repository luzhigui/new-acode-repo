// ui/725-yangxiao-token-picker.js — 杨逍专属·左使令牌（拖拽给己方队友）
// 结构照抄 ui/724：模块加载即注册 UIHandler，player/512 handleYangxiaoTokenWindow 取用。
//   玩家按住杨逍格子拖到己方队友格子 → resolve(targetUid)；点空白/ESC/超时 → resolve(null)。
//   512 写 yangxiao.state._tokenTargetUid，core/210 消费后删除。
//   ghost 跟随 + 目标描边照抄 ui/723 圣火令手感；不碰 index.html CSS（运行时注入 style）。
// V1.1.0 | 2026-12-08 老板报手机拖拽整页滑动 + 没有箭头/命令牌：
//   ① 起点格 touch-action:none 改为每帧重刷——resetCell 每帧把内联 style 重置成 transition:none，
//     原来只设一次会被抹掉，手机上拖动被浏览器当滚动 → pointercancel → 窗口当场 resolve(null)。
//   ② 补 ui/724 同款金色 SVG 弧线 + 流动光点；跟手虚影改成「令」字令牌牌，手感对齐张无忌选目标窗。
export const VER = 'ui/725-yangxiao-token-picker.js V1.1.0';

import { GlobalStore } from '../infra/104-global-store.js';

const STYLE_ID = 'yx-token-picker-style';

function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = [
        '@keyframes yxTokenPulse{',
        '0%,100%{box-shadow:0 0 18px rgba(255,215,0,.8),0 0 6px rgba(255,215,0,.5) inset;}',
        '50%{box-shadow:0 0 42px rgba(255,215,0,1),0 0 20px rgba(255,215,0,.95) inset;}}',
        '.yx-token-legal{box-shadow:0 0 18px rgba(255,215,0,.9)!important;position:relative;z-index:10011;touch-action:none;}',
        '.yx-token-start{box-shadow:0 0 24px rgba(255,215,0,.95)!important;position:relative;z-index:10011;touch-action:none;',
        'animation:yxTokenPulse .9s ease-in-out infinite;}',
        '.yx-token-dim{filter:grayscale(.7) brightness(.75);}',
        '.yx-token-ghost{position:fixed;width:46px;height:58px;margin:-30px 0 0 -23px;border-radius:9px;',
        'background:linear-gradient(160deg,#ffe9a8,#e0b52a 60%,#a8791a);color:#3a2500;border:2px solid #ffd700;',
        'display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:22px;font-weight:bold;',
        'pointer-events:none;z-index:10050;box-shadow:0 0 22px rgba(255,215,0,.9);opacity:0;transition:opacity .1s;',
        'transform:rotate(-6deg);}',
        '.yx-token-ghost small{font-size:9px;letter-spacing:2px;opacity:.75;font-weight:normal;}',
        '.yx-token-tip{position:fixed;left:50%;bottom:14%;transform:translateX(-50%);',
        'background:rgba(20,10,0,.86);color:#ffe9a8;font-size:12px;padding:6px 12px;border-radius:14px;',
        'pointer-events:none;z-index:10050;white-space:nowrap;}'
    ].join('');
    document.head.appendChild(st);
}

export function showYangxiaoTokenPicker(c, step, resolve) {
    const yxUid = step && step.yangxiaoTokenWindow && step.yangxiaoTokenWindow.yangxiaoUid;
    const allySide = (step && step.ally) || [];
    const yx = allySide.find(u => u && u.uid === yxUid);
    const yxCell = yxUid ? document.querySelector(`[data-uid="${yxUid}"]`) : null;
    if (!yx || !yxCell) { resolve(null); return; }

    ensureStyle();

    // 可拖目标 = 己方存活单位，排除杨逍自己
    const allyUids = new Set(allySide.filter(u => u && u.alive && u.uid !== yxUid).map(u => u.uid));
    const isTarget = (cell) => !!(cell && cell.dataset && allyUids.has(cell.dataset.uid));
    const nameOf = (uid) => {
        const u = allySide.find(x => x && x.uid === uid);
        return u ? u.name : '队友';
    };

    let done = false;
    let dragging = false;
    let timer = 0;
    let start = { x: 0, y: 0 };

    const tagged = new Set();
    const markLegal = () => {
        // 起点格：resetCell 每帧把内联 style 重置，touch-action:none 必须每帧补回来（手机拖拽否则被当滚动）
        if (yxCell.isConnected) {
            yxCell.style.touchAction = 'none';
            if (dragging) yxCell.classList.add('yx-token-start');
        }
        const cells = document.querySelectorAll('#allyGrid .cell[data-uid]');
        for (const cell of cells) {
            if (cell.dataset.uid === yxUid) continue;
            if (allyUids.has(cell.dataset.uid)) {
                if (!cell.classList.contains('yx-token-legal')) { cell.classList.add('yx-token-legal'); tagged.add(cell); }
            } else if (!cell.classList.contains('yx-token-dim')) {
                cell.classList.add('yx-token-dim'); tagged.add(cell);
            }
        }
    };
    markLegal();
    // 网格每帧可能被 resetCell 重绘清样式，rAF 持续重刷
    let rafId = requestAnimationFrame(function loop() { markLegal(); rafId = requestAnimationFrame(loop); });

    // ── SVG 连线（起点=杨逍格中心，终点=指针）：照 ui/724 的金色弧线 ──
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:10049;opacity:0;transition:opacity .12s;';
    const mkPath = (stroke, width, opacity) => {
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('fill', 'none');
        p.setAttribute('stroke', stroke);
        p.setAttribute('stroke-width', String(width));
        p.setAttribute('stroke-linecap', 'round');
        p.setAttribute('opacity', String(opacity));
        svg.appendChild(p);
        return p;
    };
    const linkGlow = mkPath('#ffd700', 10, 0.35);
    const linkCore = mkPath('#fff3b0', 2.5, 0.95);
    const flowGroup = document.createElementNS(NS, 'g');
    svg.appendChild(flowGroup);

    // ── 跟手虚影：令牌牌 ──
    const ghost = document.createElement('div');
    ghost.className = 'yx-token-ghost';
    ghost.innerHTML = '令<small>左使</small>';
    document.body.appendChild(ghost);

    const tip = document.createElement('div');
    tip.className = 'yx-token-tip';
    tip.textContent = '按住杨逍格子，拖到一名队友身上';
    document.body.appendChild(tip);
    document.body.appendChild(svg);

    const refreshStart = () => {
        const r = yxCell.getBoundingClientRect();
        start = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const updateLink = (px, py, legal) => {
        const mx = (start.x + px) / 2;
        const my = (start.y + py) / 2 - 46;
        const d = `M ${start.x} ${start.y} Q ${mx} ${my} ${px} ${py}`;
        linkGlow.setAttribute('d', d);
        linkCore.setAttribute('d', d);
        linkGlow.setAttribute('stroke', legal ? '#ffd700' : '#8a8a8a');
        linkCore.setAttribute('stroke', legal ? '#fff3b0' : '#c4c4c4');
    };

    // 流动光点（同 ui/724）
    let flowRaf = 0, flowT0 = 0;
    const DOT_COUNT = 4;
    const startFlowDots = () => {
        flowGroup.innerHTML = '';
        const dots = [];
        for (let i = 0; i < DOT_COUNT; i++) {
            const c = document.createElementNS(NS, 'circle');
            c.setAttribute('r', '3.5');
            c.setAttribute('fill', '#fff7c2');
            flowGroup.appendChild(c);
            dots.push(c);
        }
        flowT0 = performance.now();
        const tick = (now) => {
            if (!dragging) return;
            const len = linkCore.getTotalLength ? linkCore.getTotalLength() : 0;
            if (len > 1) {
                const off = ((now - flowT0) / 900) % 1;
                dots.forEach((c, i) => {
                    const t = (off + i / DOT_COUNT) % 1;
                    const pt = linkCore.getPointAtLength(t * len);
                    c.setAttribute('cx', pt.x);
                    c.setAttribute('cy', pt.y);
                    c.setAttribute('opacity', String(0.35 + 0.65 * Math.sin(t * Math.PI)));
                });
            }
            flowRaf = requestAnimationFrame(tick);
        };
        flowRaf = requestAnimationFrame(tick);
    };
    const stopFlowDots = () => {
        if (flowRaf) cancelAnimationFrame(flowRaf);
        flowRaf = 0;
        flowGroup.innerHTML = '';
    };

    const cleanup = () => {
        cancelAnimationFrame(rafId);
        stopFlowDots();
        clearTimeout(timer);
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('pointerdown', onBlank, true);
        yxCell.removeEventListener('pointerdown', onStart);
        for (const el of tagged) el.classList.remove('yx-token-legal', 'yx-token-dim');
        yxCell.classList.remove('yx-token-start');
        ghost.remove();
        tip.remove();
        svg.remove();
        yxCell.style.touchAction = '';
    };

    const finish = (uid) => {
        if (done) return;
        done = true;
        cleanup();
        resolve(uid || null);
    };

    const cellAt = (x, y) => {
        const el = document.elementFromPoint(x, y);
        return el && el.closest ? el.closest('.cell') : null;
    };

    function onStart(e) {
        if (done || dragging) return;
        dragging = true;
        refreshStart();
        yxCell.classList.add('yx-token-start');
        ghost.style.left = e.clientX + 'px';
        ghost.style.top = e.clientY + 'px';
        ghost.style.opacity = '1';
        svg.style.opacity = '1';
        updateLink(e.clientX, e.clientY, false);
        startFlowDots();
        e.preventDefault();
    }
    function onMove(e) {
        if (!dragging || done) return;
        ghost.style.left = e.clientX + 'px';
        ghost.style.top = e.clientY + 'px';
        const cell = cellAt(e.clientX, e.clientY);
        const legal = isTarget(cell);
        ghost.style.opacity = legal ? '1' : '0.55';
        tip.textContent = legal ? `👟 松手把令牌交给 ${nameOf(cell.dataset.uid)}` : '按住杨逍格子，拖到一名队友身上';
        updateLink(e.clientX, e.clientY, legal);
    }
    function onUp(e) {
        if (!dragging || done) return;
        const cell = cellAt(e.clientX, e.clientY);
        finish(isTarget(cell) ? cell.dataset.uid : null);
    }
    function onKey(e) { if (e.key === 'Escape') finish(null); }
    function onBlank(e) {
        if (done || dragging) return;
        if (e.target !== yxCell && !(e.target.closest && e.target.closest('.cell[data-uid]'))) finish(null);
    }

    yxCell.style.touchAction = 'none';
    yxCell.addEventListener('pointerdown', onStart);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onBlank, true);
    timer = setTimeout(() => finish(null), 15000);
}

GlobalStore.setUIHandler('showYangxiaoTokenPicker', showYangxiaoTokenPicker);
