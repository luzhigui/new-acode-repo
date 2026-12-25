// fx/621-dash-art.js — 唐文亮冲刺演出 DOM/克隆/血条/金线/冲击环等视觉构件（从 fx/616 拆出）
// 预估字节数：约 14.2 KB（14550 字节）
export const VER = 'fx/621-dash-art.js V1.0.0';
import { clock } from '../infra/103-clock.js';
import { getCellByPos } from './611-fx-ref-manager.js';
import { GlobalStore, getBattleUnits, getBattleStore } from '../infra/104-global-store.js';
import { getPerfParam } from '../core/223-perf-params.js';
import { getRoleIcon, getNameColorTier } from '../render/414-role-cards.js';
import { isNamedCharacter, hasSkills } from '../core/201-config-5v5-test.js';
import { baseHeroName } from '../core/202-unit.js';
import { STORE_ACTION_TYPES } from '../infra/106-battle-enums.js';
import { isFxSkipped } from '../infra/111-fx-gate.js';
import { fmtHpText, fmtAtk } from '../infra/102-core-utils.js';



// 真实时间等待：clock.wait 会被倍速压缩，子弹时间档不能用它——
//   用一个空 animate + minRealMs 同值，保证真实时钟走满 ms 才 resolve（暂停时同样冻结）。
export function realWait(ms) {
    return clock.animate(ms, () => {}, { minRealMs: ms });
}

export function rectOf(camp, pos) {
    if (camp == null || pos == null) return null;
    const el = getCellByPos(camp, pos);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
}

// 元素 → 同结构 rect（真格锚点用；克隆体与真格共用同一套字段）
export function rectOfEl(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
}

// ============================== 血条防剧透 ==============================
// 引擎 modules/315 doDash 在 dash.hits 里给出真值：hpBefore（冲刺前）/ hpAfter（applyStatChange 扣完后的实际值）。
//   克隆体开场用 hpBefore（不剧透），碰撞帧 revealGhostHp 切到 hpAfter。
//   不能从 store 反推：主动冲刺时 store 还没落账（是扣血前）、被动冲刺时 store 已是扣血后，
//   同一个「反推公式」在两种触发时机必错一种。
const _hpSnapshot = new Map();   // uid -> hpBefore（演出前血量）
const _hpAfter = new Map();      // uid -> hpAfter（碰撞帧才揭晓的扣血后血量）
const _hpRevealed = new Set();   // 已解密 uid（碰撞帧后可以显示扣血后）
const _hpShown = new Map();      // uid -> 当前克隆体显示的血量

export function snapshotHpBefore(dash) {
    _hpSnapshot.clear();
    _hpAfter.clear();
    _hpRevealed.clear();
    _hpShown.clear();
    // 只搬运引擎给的真值，不再从 store 反推（那会把同一刀扣两次，见上）。
    for (const h of ((dash && dash.hits) || [])) {
        if (!h || h.uid == null || !(h.dmg > 0)) continue;
        if (h.hpBefore == null || h.hpAfter == null) continue;
        _hpSnapshot.set(h.uid, h.hpBefore);
        _hpShown.set(h.uid, h.hpBefore);
        _hpAfter.set(h.uid, h.hpAfter);
    }
}

export function revealGhostHp(uids) {
    for (const uid of (uids || [])) {
        if (!_hpSnapshot.has(uid)) continue;
        _hpRevealed.add(uid);
        _hpShown.delete(uid);
    }
    // 碰撞帧直接重绘成 payload 的 hpAfter：两种触发时机 store 的值不一样（主动=扣血前 / 被动=扣血后），
    //   只有引擎真值可靠，所以这里不读 store 的血量。
    const units = getBattleUnits();   // 2026-12-25 收口
    for (const gh of activeGhosts) {
        if (!gh.g || !gh.g.el) continue;
        if (!_hpRevealed.has(gh.uid)) continue;
        const after = _hpAfter.get(gh.uid);
        const u = units.find(x => x.uid === gh.uid);
        if (!u || after == null) continue;
        _hpShown.set(gh.uid, after);
        gh.g.el.innerHTML = cardHtmlFromUnit(u, after);
    }
}

// ============================== 卡片 / 克隆体 ==============================
// 名字色档：唯一判据在 render/414 的 getNameColorTier（本函数只是把单位对象适配成它的入参）。
//   以前这里手抄一份判据、注释写「与 render/403 同一套」，靠人手同步；
//   现在统一从真源取，加新色档只改一处，格子和克隆体自动跟上。
export function nameTierOf(u) {
    const displayName = (u.state && u.state._displayName) || u.name || '';
    const m = u.m || 0;
    return getNameColorTier(displayName, m);
}

// 单位数据 → 格子卡片 HTML（与 render/403-grid-render 同款结构与色档）
//   hpOverride：演出前血量；缺省用 store 当前值
export function cardHtmlFromUnit(u, hpOverride) {
    const hp = (hpOverride != null) ? hpOverride : u.hp;
    const pct = Math.max(0, Math.floor((hp / u.maxHp) * 100));
    const hpCls = pct > 70 ? 'hp-text-green' : (pct > 40 ? 'hp-text-orange' : 'hp-text-red');
    const bar = pct > 70 ? '#4caf50' : (pct > 40 ? '#ff9800' : '#f44336');
    const icon = getRoleIcon(u, { isStunned: false, isDead: false, pangTaunting: false });
    const nameTier = nameTierOf(u);
    return `<span class="cell-icon">${icon}</span>` +
        `<div class="cell-info"><span class="cell-name ${nameTier}">${u.name}</span>` +
        `<span class="cell-stats">攻${fmtAtk(Math.round(u.atk))} 防${Math.round(u.def)} <span class="${hpCls}">血${fmtHpText(hp)}</span></span></div>` +
        `<div class="hp-bar-wrap"><div class="hp-bar-inner" style="height:${pct}%;background:${bar};"></div></div>`;
}

// 克隆体：一律从 store 自绘（不再 clone 终点格 DOM）。
//   内容取 fromPos 格的 rect 起跑、单位数据从 store 按 uid 现取。
export function makeGhost(camp, fromPos, toPos, z, uid) {
    const r = rectOf(camp, fromPos);
    if (!r) return null;
    const units = getBattleUnits();   // 2026-12-25 收口
    const u = units.find(x => x.uid === uid) || null;
    if (!u) return null;
    // 开场血量只认引擎扣血前的真值 hpBefore（不再掺 store 当前值：主动=扣前 / 被动=扣后，
    //   掺进来必然有一边错，min 兜底碰到 0/脏值就把血条打成空）
    const hpBeforeSnap = _hpSnapshot.has(uid) ? _hpSnapshot.get(uid) : null;
    const hpOverride = hpBeforeSnap;
    const g = document.createElement('div');
    g.className = 'cell';
    g.innerHTML = cardHtmlFromUnit(u, hpOverride);
    g.setAttribute('data-fx', 'temporary');
    g.style.cssText += `;position:fixed;left:${r.left}px;top:${r.top}px;width:${r.w}px;height:${r.h}px;
        margin:0;z-index:${z};pointer-events:none;box-sizing:border-box;opacity:1;visibility:visible;transition:none;`;
    document.body.appendChild(g);
    return { el: g, from: r };
}

// 落定：把 left/top 固化到终点（后续标枪/收势不再动位置，不会弹回起点）
//   transform 保持创建时的 scale（不写死，避免抹掉队友的 0.82）
export function freezeGhosts(ghosts) {
    for (const gh of (ghosts || [])) {
        if (!gh || !gh.toRect || !gh.g) continue;
        gh.g.el.style.left = gh.toRect.left + 'px';
        gh.g.el.style.top = gh.toRect.top + 'px';
    }
}

// ============================== 血条单一时间线 ==============================
// 每帧对比「克隆体当前显示血量」与 store 当前血量，不同才重绘。
//   未解密的 uid 跳过（克隆体保持演出前的 hpBefore，不跟随 store，防剧透）。
let maskEl = null;
let chainEl = null;
let chainHead = null;
let activeGhosts = [];
// 慢速档异常清理用：记录本轮造出的临时 DOM / 克隆体，抛错时统一摘掉，避免黑幕残留
let _slowCreated = [];
let _slowGhosts = [];
export function setSlowState(created, ghosts) { _slowCreated = created; _slowGhosts = ghosts; }
export function getSlowState() { return { created: _slowCreated, ghosts: _slowGhosts }; }
export function setActiveGhosts(v) { activeGhosts = v; }
export function getActiveGhosts() { return activeGhosts; }

export function guardTick() {
    const units = getBattleUnits();   // 2026-12-25 收口
    for (const gh of activeGhosts) {
        if (!gh.g || !gh.g.el) continue;
        if (!_hpRevealed.has(gh.uid)) continue;
        const u = units.find(x => x.uid === gh.uid);
        if (!u) continue;
        const shown = _hpShown.get(gh.uid);
        if (shown === u.hp) continue;
        _hpShown.set(gh.uid, u.hp);
        gh.g.el.innerHTML = cardHtmlFromUnit(u, null);
    }
}

// ============================== 金线（快版用） ==============================
export function createBeam(container) {
    const glow = document.createElement('div');
    glow.setAttribute('data-fx', 'temporary');
    glow.style.cssText = 'position:fixed;height:9px;border-radius:6px;pointer-events:none;opacity:0;z-index:10;background:linear-gradient(90deg,rgba(255,214,96,.15),rgba(255,150,60,.62));filter:blur(3px);transform-origin:0 50%;';
    const core = document.createElement('div');
    core.setAttribute('data-fx', 'temporary');
    core.style.cssText = 'position:fixed;height:3px;border-radius:2px;pointer-events:none;opacity:0;z-index:11;background:linear-gradient(90deg,#fff3c4,#ffd166 42%,#ff9f43);box-shadow:0 0 10px rgba(255,200,90,.95);transform-origin:0 50%;';
    const head = document.createElement('div');
    head.setAttribute('data-fx', 'temporary');
    head.style.cssText = 'position:fixed;width:11px;height:11px;border-radius:50%;pointer-events:none;opacity:0;z-index:12;background:radial-gradient(circle,#fff 0%,#ffe9a8 35%,rgba(255,170,60,0) 72%);';
    container.append(glow, core, head);
    return { glow, core, head };
}

export function setBeam(b, x1, y1, x2, y2, p) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 0.001;
    const ang = Math.atan2(dy, dx) * 180 / Math.PI;
    [[b.glow, 9], [b.core, 3]].forEach(([el, h]) => {
        el.style.left = x1 + 'px';
        el.style.top = (y1 - h / 2) + 'px';
        el.style.width = len + 'px';
        el.style.transform = `rotate(${ang}deg) scaleX(${Math.max(0.0001, p)})`;
    });
    const hx = x1 + Math.cos(Math.atan2(dy, dx)) * len * p;
    const hy = y1 + Math.sin(Math.atan2(dy, dx)) * len * p;
    b.head.style.left = (hx - 5.5) + 'px';
    b.head.style.top = (hy - 5.5) + 'px';
}

export async function removeBeam(b) {
    if (!b) return;
    await clock.animate(180, (p) => {
        b.glow.style.opacity = String(0.85 * (1 - p));
        b.core.style.opacity = String(1 - p);
        b.head.style.opacity = String(1 - p);
    });
    b.glow.remove(); b.core.remove(); b.head.remove();
}

// ============================== 冲击环 / 火花 / 屏震 ==============================
export function impactRing(rect, color) {
    const d = document.createElement('div');
    d.setAttribute('data-fx', 'temporary');
    d.style.cssText = `position:fixed;left:${rect.cx}px;top:${rect.cy}px;width:${rect.w}px;height:${rect.h}px;border:2px solid ${color};border-radius:9px;pointer-events:none;z-index:20;box-shadow:0 0 16px ${color};`;
    document.body.appendChild(d);
    clock.animate(430, (p) => {
        const e = 1 - Math.pow(1 - p, 2);
        d.style.transform = `translate(-50%,-50%) scale(${0.55 + e * 0.95})`;
        d.style.opacity = String(1 - p);
    }).then(() => d.remove());
}

export function sparkBurstAt(cx, cy, color, n) {
    for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n + Math.random() * 0.6;
        const sp = 20 + Math.random() * 32;
        const sz = 2 + Math.random() * 3;
        const d = document.createElement('div');
        d.setAttribute('data-fx', 'temporary');
        d.style.cssText = `position:fixed;left:${cx}px;top:${cy}px;width:${sz}px;height:${sz}px;margin:${-sz / 2}px 0 0 ${-sz / 2}px;border-radius:50%;background:${color};box-shadow:0 0 7px ${color};pointer-events:none;z-index:35;`;
        document.body.appendChild(d);
        const dur = 280 + Math.random() * 200;
        clock.animate(dur, (p) => {
            const e = 1 - Math.pow(1 - p, 2.4);
            d.style.transform = `translate(${Math.cos(a) * sp * e}px,${Math.sin(a) * sp * e + 26 * p * p}px) scale(${1 - p * 0.7})`;
            d.style.opacity = String(1 - p * p);
        }).then(() => d.remove());
    }
}

export function screenShake() {
    const bf = document.getElementById('battlefield');
    if (!bf) return;
    clock.animate(220, (p) => {
        const s = 2 * (1 - p);
        bf.style.transform = `translate(${(Math.random() - 0.5) * 2 * s}px,${(Math.random() - 0.5) * 2 * s}px)`;
    }).then(() => { bf.style.transform = ''; });
}

// ============================== 慢速档专用样式 ==============================
export function injectSlowStyle() {
    if (document.getElementById('fx94-slow-style')) return;
    const st = document.createElement('style');
    st.id = 'fx94-slow-style';
    st.textContent = [
        '@keyframes fx94Lock{0%,100%{box-shadow:0 0 0 2px rgba(255,90,40,.95),0 0 14px rgba(255,90,40,.55)}',
        '50%{box-shadow:0 0 0 3px rgba(255,140,70,1),0 0 30px rgba(255,90,40,.95)}}',
        '@keyframes fx94Tw{0%,100%{box-shadow:0 0 0 2px rgba(255,209,102,.95),0 0 22px rgba(255,209,102,.8)}',
        '50%{box-shadow:0 0 0 3px rgba(255,255,255,1),0 0 34px rgba(255,215,0,1)}}',
        '.fx94-lock{animation:fx94Lock .8s ease-in-out infinite !important;}',
        '.fx94-tw{animation:fx94Tw .5s ease-in-out infinite !important;}'
    ].join('');
    document.head.appendChild(st);
}

// 卡边取点：把「卡中心 → 对方中心」的射线裁到本卡边框上
export function edgeOf(r, tx, ty) {
    const cx = r.left + r.w / 2, cy = r.top + r.h / 2;
    const dx = tx - cx, dy = ty - cy;
    if (!dx && !dy) return { x: cx, y: cy };
    const kx = dx ? (r.w / 2) / Math.abs(dx) : Infinity;
    const ky = dy ? (r.h / 2) / Math.abs(dy) : Infinity;
    const k = Math.min(kx, ky);
    return { x: cx + dx * k, y: cy + dy * k };
}

