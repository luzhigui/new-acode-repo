// ui/725-yangxiao-token-picker.js — 杨逍专属·左使令牌（拖拽给己方队友）
// 结构照抄 ui/724：模块加载即注册 UIHandler，player/512 handleYangxiaoTokenWindow 取用。
//   玩家按住杨逍格子拖到己方队友格子 → resolve(targetUid)；点空白/ESC/超时 → resolve(null)。
//   512 写 yangxiao.state._tokenTargetUid，core/210 消费后删除。
//   ghost 跟随 + 目标描边照抄 ui/723 圣火令手感；不碰 index.html CSS（运行时注入 style）。
export const VER = 'ui/725-yangxiao-token-picker.js V1.0.0';

import { GlobalStore } from '../infra/104-global-store.js';

const STYLE_ID = 'yx-token-picker-style';

function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = [
        '.yx-token-legal{box-shadow:0 0 18px rgba(255,215,0,.9)!important;position:relative;z-index:10011;touch-action:none;}',
        '.yx-token-dim{filter:grayscale(.7) brightness(.75);}',
        '.yx-token-ghost{position:fixed;left:0;top:0;width:44px;height:44px;border-radius:50%;',
        'background:radial-gradient(circle at 35% 30%,#ffe9a8,#d4a017 70%);color:#3a2500;',
        'display:flex;align-items:center;justify-content:center;font-size:22px;pointer-events:none;',
        'z-index:10050;transform:translate(-50%,-50%);box-shadow:0 0 18px rgba(255,215,0,.9);}',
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

    const tagged = new Set();
    const markLegal = () => {
        const cells = document.querySelectorAll('#allyGrid .cell[data-uid]');
        for (const cell of cells) {
            if (allyUids.has(cell.dataset.uid)) {
                if (!cell.classList.contains('yx-token-legal')) { cell.classList.add('yx-token-legal'); tagged.add(cell); }
            } else if (cell.dataset.uid !== yxUid && !cell.classList.contains('yx-token-dim')) {
                cell.classList.add('yx-token-dim'); tagged.add(cell);
            }
        }
    };
    markLegal();
    // 网格每帧可能被 resetCell 重绘清样式，rAF 持续重刷（照 ui/724 的教训）
    let rafId = requestAnimationFrame(function loop() { markLegal(); rafId = requestAnimationFrame(loop); });

    const ghost = document.createElement('div');
    ghost.className = 'yx-token-ghost';
    ghost.textContent = '👟';
    ghost.style.display = 'none';
    document.body.appendChild(ghost);

    const tip = document.createElement('div');
    tip.className = 'yx-token-tip';
    tip.textContent = '按住杨逍格子，拖到一名队友身上';
    document.body.appendChild(tip);

    let done = false;
    let dragging = false;
    let timer = 0;

    const cleanup = () => {
        cancelAnimationFrame(rafId);
        clearTimeout(timer);
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('pointerdown', onBlank, true);
        yxCell.removeEventListener('pointerdown', onStart);
        for (const el of tagged) el.classList.remove('yx-token-legal', 'yx-token-dim');
        ghost.remove();
        tip.remove();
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
        ghost.style.display = 'flex';
        ghost.style.left = e.clientX + 'px';
        ghost.style.top = e.clientY + 'px';
        e.preventDefault();
    }
    function onMove(e) {
        if (!dragging || done) return;
        ghost.style.left = e.clientX + 'px';
        ghost.style.top = e.clientY + 'px';
        ghost.style.opacity = isTarget(cellAt(e.clientX, e.clientY)) ? '1' : '0.55';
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
