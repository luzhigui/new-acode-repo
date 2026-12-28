// fx/601-effects.js — 一次性特效族（沙化消散/计数飘字/箭靶碎裂/定点气泡/画笔/爪痕/苦练/太极印）；从 fx/601 按职责拆出
// 预估字节数：约 18 KB（18000 字节）
export const VER = 'fx/601-effects.js V1.0.0';
import { CAMP_TYPES } from '../infra/106-battle-enums.js';
import { snapshotUnitCell, snapshotCellByPos } from './611-fx-ref-manager.js';
import { clock } from '../infra/103-clock.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { getPerfParam } from '../core/223-perf-params.js';
// 拒马沙化消散（用户定调：消散≠死亡，不走死亡画笔）：
//   拒马原地碎成一撮烟沙——底座沙圈淡出 + 顶上冒一缕上飘的沙雾粒子，纯 CSS 动画一次性元素。
export function showHorseDissolve(unit) {
    const rect = snapshotUnitCell(unit);
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const bed = document.createElement('div');
    bed.setAttribute('data-fx', 'temporary');
    bed.style.cssText = `
        position:fixed; left:${cx}px; top:${cy}px; width:${Math.max(rect.width * 0.7, 40)}px; height:12px;
        transform:translate(-50%,-50%);
        background:radial-gradient(ellipse at center, rgba(194,178,128,0.85) 0%, rgba(194,178,128,0) 70%);
        border-radius:50%; z-index:10001; pointer-events:none;
        animation:horseDissolveBed 1.2s ease-out forwards;`;
    document.body.appendChild(bed);
    for (let i = 0; i < 8; i++) {
        const p = document.createElement('div');
        p.setAttribute('data-fx', 'temporary');
        const dx = (Math.random() - 0.5) * rect.width * 0.8;
        const dur = 900 + Math.random() * 600;
        const size = 3 + Math.random() * 4;
        p.style.cssText = `
            position:fixed; left:${cx + (Math.random() - 0.5) * rect.width * 0.5}px; top:${cy + (Math.random() - 0.5) * rect.height * 0.4}px;
            width:${size}px; height:${size}px; border-radius:50%;
            background:rgba(194,178,128,0.9); z-index:10001; pointer-events:none;
            animation:horseDissolveDust ${dur}ms ease-out forwards;
            --dx:${dx}px;`;
        document.body.appendChild(p);
    }
    setTimeout(() => { bed.remove(); }, 1300);
    setTimeout(() => {
        document.querySelectorAll('[data-fx="temporary"]').forEach(el => {
            if (el.style.animation && el.style.animation.includes('horseDissolveDust')) el.remove();
        });
    }, 1700);
}
// 灭绝师太出手计数：头顶正中飘出大写数字（壹/貳/參 轮换），放大后上浮消散。
//   不走对象池——一次性元素用完即删，与 fx/613 的「吼」字同套路；快进判断由 emit 侧（fx/610）拦。
export function showMiejueCountFloat(unit, text, small) {
    const rect = snapshotUnitCell(unit);
    if (!rect || !text) return;
    const el = document.createElement('div');
    el.setAttribute('data-fx', 'temporary');
    el.textContent = text;
    const cx = rect.left + rect.width / 2;
    el.style.cssText = `
        position:fixed; left:${cx}px; top:${rect.top + 2}px;
        transform:translate(-50%,-50%) scale(0.6);
        font-family:"KaiTi","STKaiti","Songti SC",serif;
        font-size:${small ? 13 : 22}px; font-weight:900; color:#ffe89a;
        text-shadow:0 0 10px rgba(255,170,0,0.95), 0 0 22px rgba(200,0,0,0.6), 0 2px 3px rgba(0,0,0,0.85);
        z-index:10012; pointer-events:none; opacity:0; white-space:nowrap;
    `;
    document.body.appendChild(el);
    clock.animate(1000, (p) => {
        let op, sc, rise;
        if (p <= 0.18) { const t = p / 0.18; op = t; sc = 0.6 + 0.75 * t; rise = -6 * t; }
        else if (p <= 0.55) { const t = (p - 0.18) / 0.37; op = 1; sc = 1.35 - 0.1 * t; rise = -6 - 12 * t; }
        else { const t = (p - 0.55) / 0.45; op = 1 - t; sc = 1.25 + 0.25 * t; rise = -18 - 16 * t; }
        el.style.opacity = op.toFixed(2);
        el.style.transform = `translate(-50%, calc(-50% + ${rise.toFixed(1)}px)) scale(${sc.toFixed(2)})`;
    }).then(() => { if (el.parentNode) el.parentNode.removeChild(el); });
}

// 何太冲箭靶碎裂（消费 🎯 的命中帧）：🎯 急弹放大 → 崩裂消散，同时金色冲击环扩散、4 片碎光四散。
//   一次性元素（data-fx="temporary"），不走对象池；快进在调用方（fx/609 _triggerFX 入口）已拦。
export function showMarkBurst(unit) {
    const rect = snapshotUnitCell(unit);
    if (!rect) return;
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;

    // ① 金色冲击环
    const ring = document.createElement('div');
    ring.setAttribute('data-fx', 'temporary');
    ring.style.cssText = `position:fixed;left:${cx}px;top:${cy}px;width:8px;height:8px;border-radius:50%;
        border:2px solid rgba(255,205,85,0.95);box-shadow:0 0 14px rgba(255,120,40,0.9);
        transform:translate(-50%,-50%);z-index:10013;pointer-events:none;`;
    document.body.appendChild(ring);
    clock.animate(420, (p) => {
        ring.style.transform = `translate(-50%,-50%) scale(${(1 + 8 * (1 - Math.pow(1 - p, 2))).toFixed(2)})`;
        ring.style.opacity = (0.95 * (1 - p)).toFixed(2);
    }).then(() => { if (ring.parentNode) ring.parentNode.removeChild(ring); });

    // ② 靶心 🎯：急弹 → 崩裂放大消散
    const core = document.createElement('div');
    core.textContent = '🎯';
    core.setAttribute('data-fx', 'temporary');
    core.style.cssText = `position:fixed;left:${cx}px;top:${cy}px;font-size:26px;line-height:1;
        transform:translate(-50%,-50%) scale(0.5) rotate(-14deg);z-index:10014;pointer-events:none;opacity:0;
        filter:drop-shadow(0 0 10px rgba(255,150,40,0.95));`;
    document.body.appendChild(core);
    clock.animate(520, (p) => {
        let op, sc, rot;
        if (p <= 0.30) { const t = p / 0.30; op = t; sc = 0.5 + 1.0 * t; rot = -14 + 10 * t; }           // 弹出
        else { const t = (p - 0.30) / 0.70; op = 1 - t; sc = 1.5 + 0.9 * t; rot = -4 + 22 * t; }        // 崩裂放大消散
        core.style.opacity = op.toFixed(2);
        core.style.transform = `translate(-50%,-50%) scale(${sc.toFixed(2)}) rotate(${rot.toFixed(0)}deg)`;
    }).then(() => { if (core.parentNode) core.parentNode.removeChild(core); });

    // ③ 4 片碎光四散（上/右/下/左四向 + 固定抖动，不用随机数——表现层不占战斗 RNG）
    for (let i = 0; i < 4; i++) {
        const shard = document.createElement('div');
        shard.textContent = '✦';
        shard.setAttribute('data-fx', 'temporary');
        shard.style.cssText = `position:fixed;left:${cx}px;top:${cy}px;font-size:12px;
            transform:translate(-50%,-50%);z-index:10013;pointer-events:none;opacity:0;
            color:#ffd76a;text-shadow:0 0 8px rgba(255,120,40,0.9);`;
        document.body.appendChild(shard);
        const ang = (-70 + i * 75) * Math.PI / 180;
        const dist = 26 + (i % 2) * 8;
        clock.animate(560, (p) => {
            const d = dist * (1 - Math.pow(1 - p, 2));   // easeOut
            const op = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
            shard.style.left = (cx + Math.cos(ang) * d).toFixed(1) + 'px';
            shard.style.top = (cy + Math.sin(ang) * d).toFixed(1) + 'px';
            shard.style.opacity = Math.max(0, op).toFixed(2);
            shard.style.transform = `translate(-50%,-50%) rotate(${(p * 260).toFixed(0)}deg)`;
        }).then(() => { if (shard.parentNode) shard.parentNode.removeChild(shard); });
    }
}

// 定点气泡：钉在指定阵营某个格子正上方，不飘、不位移——原地淡入 → 停留 → 淡出。
//   与 showDanmaku 的区别：那个绑单位、带 danmakuPop 飘动，位置取决于单位当前所在格；
//   本函数只吃 (camp, pos)，拿固定格子的 rect 算位置，位置在任何视角下都一致（按 dataset.pos 找格，不背顺序表）。
//   时长走参数表 bubbleLife（与弹幕同口径），字号可传 opts.fontSize。
export function showPinnedBubble(camp, pos, text, opts) {
    let rect = snapshotCellByPos(camp, pos);
    // 兜底（2026-12-09 老板报「六大派选海克斯提示没了」）：
    //   开局选卡时格子可能还没渲染完 / 宽高为 0，原实现直接 return 静默吞掉。
    //   改为退到阵营标签上方，再不行退屏幕中上部，保证提示一定看得见。
    if (!rect || rect.width <= 0 || rect.height <= 0) {
        rect = null;
        const label = document.getElementById(camp === CAMP_TYPES.ALLY ? 'labelAlly' : 'labelEnemy');
        if (label) {
            const lr = label.getBoundingClientRect();
            if (lr.width > 0 && lr.height > 0) rect = { x: lr.left + lr.width / 2, top: lr.top };
        }
        if (!rect) rect = { x: window.innerWidth / 2, top: window.innerHeight * 0.3 };
    }
    const speedKey = GlobalStore.get('speed') || 300;
    const life = getPerfParam('bubbleLife', speedKey) || 3500;
    const fontSize = (opts && opts.fontSize) ? String(opts.fontSize) : '15px';

    const el = document.createElement('div');
    el.setAttribute('data-fx', 'temporary');
    el.textContent = text;
    el.style.cssText = `
        position:fixed;
        left:${rect.x}px;
        top:${rect.top - 10}px;
        transform:translate(-50%, -100%) scale(0.86);
        font-size:${fontSize};
        font-weight:bold;
        font-family:inherit;
        color:#fff;
        background:linear-gradient(180deg, rgba(210,105,30,0.96), rgba(170,72,16,0.96));
        border:1.5px solid rgba(255,185,90,0.9);
        border-radius:8px;
        padding:5px 12px;
        white-space:nowrap;
        z-index:10030;
        pointer-events:none;
        opacity:0;
        box-shadow:0 3px 12px rgba(0,0,0,0.42), 0 0 14px rgba(255,160,60,0.5);
        transition:opacity .2s ease, transform .2s ease;
    `;
    document.body.appendChild(el);
    requestAnimationFrame(() => {
        el.style.opacity = '1';
        el.style.transform = 'translate(-50%, -100%) scale(1)';
    });
    // 用 setTimeout 而不是 clock.waitReal：
    //   clock 在「暂停 / 每场战斗开始 reset() / 战斗结束 stop()」这三种情况下都不推进真实时间轴，
    //   挂起的 waitReal 永远不 resolve——临时 DOM 元素就永久挂屏上（六大派选海克斯气泡实测「一直不消失」）。
    //   纯表现层一次性元素不需要跟游戏时间轴同步，用墙钟计时，1~3 秒必消；
    //   暂停时气泡照常走完消失也更合理（不会越堆越多）。
    //   holdMs 夹在 800~3000ms：bubbleLife 2x 档 1400ms → 扣掉淡出 200ms = 1200ms，正好在区间内。
    const holdMs = Math.max(800, Math.min(3000, life - 200));
    setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translate(-50%, -100%) scale(0.9)';
        setTimeout(() => { if (el.parentNode) el.remove(); }, 220);
    }, holdMs);
}

// 死亡画笔：600ms 展开覆盖层，clock 驱动
function _executeBrush(div) {
    if (!div) return;
    let oldOverlay = div.querySelector('.brush-overlay');
    if (oldOverlay) oldOverlay.remove();
    div.style.width = 'auto';
    div.offsetHeight;
    div.style.width = '100%';
    div.style.minWidth = '100%';
    let logEl = document.getElementById('log'), paddingLeft = 6;
    if (logEl) { let cs = getComputedStyle(logEl), pl = parseFloat(cs.paddingLeft); if (!isNaN(pl) && pl > 0) paddingLeft = pl; }
    let overlay = document.createElement('div');
    overlay.className = 'brush-overlay';
    overlay.style.position = 'absolute';
    overlay.style.left = (-paddingLeft) + 'px';
    overlay.style.top = '0';
    overlay.style.width = '0';
    overlay.style.height = '100%';
    overlay.style.pointerEvents = 'none';
    div.style.position = 'relative';
    div.appendChild(overlay);
    clock.animate(600, (p) => {
        if (p >= 1) {
            overlay.style.width = 'calc(100% + ' + (paddingLeft*2) + 'px)';
            overlay.style.opacity = '0.6';
        } else {
            overlay.style.width = (p * 100) + '%';
        }
    });
}
export function applyBrushEffect(div) { _executeBrush(div); }

// 乘风突袭波及爪痕特效（视觉由 CSS 动画承担，clock 只负责移除时机）
//   2026-11-20 老板：原来是「毛笔在格子上挥两下」，改成快准狠的爪子挥击——三道平行斜爪、两头尖、0.28s 一闪而过。
export function showWindClaw(unit) {
    let grid = document.querySelector(`[data-uid="${unit.uid}"]`);
    if (!grid) return;

    const rect = grid.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    // 三道固定平行爪痕（不再随机角度，避免看起来像乱刷），整体从右上划到左下
    const CLAW_ANGLES = [-52, -47, -57];
    const CLAW_OFFSETS = [-8, 0, 8];

    for (let i = 0; i < 3; i++) {
        const claw = document.createElement('div');
        claw.setAttribute('data-fx', 'temporary');
        // 2026-11-23 老板：爪子太大，收到格子宽度的 0.72（原 1.05 会盖住整格）
        const len = rect.width * 0.72;
        claw.style.cssText = `
            position:fixed; left:${cx - len / 2 + CLAW_OFFSETS[i] * 0.6}px; top:${cy - 2 + CLAW_OFFSETS[i]}px;
            width:${len}px; height:3px;
            background: linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.95) 12%, rgba(30,30,38,0.95) 38%, rgba(10,10,14,0.9) 85%, rgba(255,255,255,0) 100%);
            --ang:${CLAW_ANGLES[i]}deg;
            transform: rotate(${CLAW_ANGLES[i]}deg);
            clip-path: polygon(0% 50%, 10% 0%, 90% 0%, 100% 50%, 90% 100%, 10% 100%);
            transform-origin: 50% 50%;
            z-index:10010; pointer-events:none;
            filter: drop-shadow(0 0 4px rgba(255,255,255,0.85)) drop-shadow(0 0 2px rgba(0,0,0,0.8));
            animation: clawSlash 0.28s cubic-bezier(.18,.9,.1,1) forwards;
            animation-delay: ${i * 0.045}s;
        `;
        document.body.appendChild(claw);
        clock.wait(450).then(() => { if (claw.parentNode) claw.remove(); });
    }
}

// 苦练：全队 💪 上浮 + 金圈闪烁
export function showKuLianEffect(unit, team) {
    team.forEach(member => {
        if (!member.alive || member.isHorse) return;
        let grid = document.querySelector(`[data-uid="${member.uid}"]`);
        if (!grid) return;

        let muscle = document.createElement('div');
        muscle.setAttribute('data-fx', 'temporary');
        muscle.innerHTML = '💪';
        muscle.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:20px;z-index:10005;pointer-events:none;opacity:0;';
        grid.style.position = 'relative';
        grid.appendChild(muscle);

        // clock 驱动的上浮：0→0.3 淡入上升到 -120%，0.3→0.8 缓升，0.8→1 淡出
        clock.animate(1500, (p) => {
            let op, ty;
            if (p <= 0.3) { const t = p / 0.3; op = t; ty = -50 - 70 * t; }
            else if (p <= 0.8) { const t = (p - 0.3) / 0.5; op = 1; ty = -120 - 10 * t; }
            else { const t = (p - 0.8) / 0.2; op = 1 - t; ty = -130 - 30 * t; }
            muscle.style.opacity = op;
            muscle.style.transform = `translate(-50%, ${ty}%)`;
        });

        // 金圈闪烁：blinks*2 次相位切换，clock 驱动
        const totalBlinks = (member.uid === unit.uid ? 3 : 2) * 2;
        let lastPhase = -1;
        clock.animate(totalBlinks * 400, (p) => {
            const phase = Math.min(totalBlinks - 1, Math.floor(p * totalBlinks));
            if (phase !== lastPhase) {
                lastPhase = phase;
                grid.style.boxShadow = (phase % 2 === 0) ? '0 0 12px rgba(255,215,0,0.7)' : '';
            }
            if (p >= 1) grid.style.boxShadow = '';
        });

        clock.wait(2000).then(() => { if (muscle.parentNode) muscle.remove(); });
    });
}

// 生生不息：太极印从格子上浮 + 柔和金晕，格子本体不动。
// 不用 cell-cheer：那是胜利特效的跳动，语义是庆祝；疗愈该"扩散"不该"蹦"。
// 同单位 1.2s 内只播一次：回合开始与「轮到自己」可能紧邻（1 号位），
// 三处触发共用同一份续航，视觉合并成一次，避免连出两个太极印。
const _meditateAt = new Map();
const MEDITATE_DEBOUNCE_MS = 1200;

export function showMeditateEffect(unit) {
    const now = Date.now();
    if (now - (_meditateAt.get(unit.uid) || 0) < MEDITATE_DEBOUNCE_MS) return;
    _meditateAt.set(unit.uid, now);
    const grid = document.querySelector(`[data-uid="${unit.uid}"]`);
    if (!grid) return;
    grid.style.position = 'relative';

    // ☯ 用字体原色（黑底白鱼），不染不发光——之前染成暗金 + 金晕，看起来发黄发绿
    const sigil = document.createElement('div');
    sigil.setAttribute('data-fx', 'temporary');
    sigil.textContent = '☯';
    sigil.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:22px;color:#111;z-index:10005;pointer-events:none;opacity:0;';
    grid.appendChild(sigil);

    // 上升 + 放大 + 自转一整圈（转起来才像"阵在运转"）
    clock.animate(1400, (p) => {
        let op, ty, sc;
        if (p <= 0.25) { const t = p / 0.25; op = t; ty = -50 - 20 * t; sc = 0.6 + 0.5 * t; }
        else if (p <= 0.7) { const t = (p - 0.25) / 0.45; op = 1; ty = -70 - 30 * t; sc = 1.1; }
        else { const t = (p - 0.7) / 0.3; op = 1 - t; ty = -100 - 20 * t; sc = 1.1 - 0.2 * t; }
        sigil.style.opacity = op;
        sigil.style.transform = `translate(-50%, ${ty}%) scale(${sc}) rotate(${p * 360}deg)`;
    });

    // 白光呼吸两下就散：只动 box-shadow，不改 border、不位移
    clock.animate(1200, (p) => {
        const g = Math.sin(p * Math.PI * 2) * (1 - p);
        grid.style.boxShadow = g > 0.05 ? `0 0 14px rgba(255,255,255,${(0.75 * g).toFixed(2)})` : '';
        if (p >= 1) grid.style.boxShadow = '';
    });

    clock.wait(1500).then(() => { if (sigil.parentNode) sigil.remove(); });
}
