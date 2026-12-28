// fx/616-tangwenliang-dash.js — 唐文亮「冲刺·七伤齐发」多人推挤演出
// 预估字节数：约 47.0 KB（48040 字节）
export const VER = 'fx/616-tangwenliang-dash.js V4.0.0';
import { dashDiag, dashDiagDone, ensureDashWatchdog } from './625-dash-diag.js';
import { performFinishingPunch } from './624-dash-finishing-punch.js';

// 强推挤压版：单目标双克隆 → moves 多人克隆 + 金线对拉 + 冲击环/火花/屏震。
//   纯装饰：位置由引擎 doDash 经 moveUnitPosition 落定（POS_CHANGE/STATE_CHANGE 事件走 core/214 既有链）。
//   交接顺序（别搞反，否则旧格闪回一帧）：克隆体落定 → storeAfter 清 fly 显真格 → 克隆体才淡出。
//   快进：入口直接 return。
import { clock } from '../infra/103-clock.js';
import { getCellByPos } from './611-fx-ref-manager.js';
import { GlobalStore, getBattleUnits, getBattleStore } from '../infra/104-global-store.js';
import { getPerfParam } from '../core/223-perf-params.js';
import { getRoleIcon, getNameColorTier } from '../render/414-role-cards.js';
import { isNamedCharacter, hasSkills } from '../core/201-config-5v5.js';
import { baseHeroName } from '../core/202-unit.js';
import { STORE_ACTION_TYPES } from '../infra/106-battle-enums.js';
import { isFxSkipped } from '../infra/111-fx-gate.js';
import { fmtHpText, fmtAtk } from '../infra/102-core-utils.js';
import { setSlowState, getSlowState, setActiveGhosts, getActiveGhosts, realWait, rectOf, rectOfEl, snapshotHpBefore, revealGhostHp, nameTierOf, cardHtmlFromUnit, makeGhost, freezeGhosts, guardTick, createBeam, setBeam, removeBeam, impactRing, sparkBurstAt, screenShake, injectSlowStyle, edgeOf } from './621-dash-art.js';

import { showTangWenLiangDashSlow } from './616-dash-slow.js';

// ============================== 快版（主路径） ==============================
export async function showTangWenLiangDash(dash, opts) {
    // 「唐文亮·冲刺子弹时间」（fxDashSlow）开着走慢速档；关掉 / 快进走原快版
    if (opts && opts.slowMotion) return showTangWenLiangDashSlow(dash);
    if (!dash || isFxSkipped()) return [];
    let fxFinished = false;   // 本段演出是否已收尾（rAF 延迟隐藏真格的安全判据）

    // moves 载荷（新）优先；旧档无 moves 按旧双单位字段拼两条（兼容老战报回放）
    let moves = Array.isArray(dash.moves) ? dash.moves.filter(m => m && m.uid != null) : [];
    if (moves.length === 0 && dash.fromUid != null && dash.fromPos != null && dash.toPos != null) {
        moves = [{ uid: dash.fromUid, camp: dash.fromCamp, from: dash.fromPos, to: dash.toPos, isDash: true }];
        if (dash.targetUid != null && dash.targetFromPos != null && dash.targetToPos != null && dash.targetFromPos !== dash.targetToPos) {
            moves.push({ uid: dash.targetUid, camp: dash.targetCamp, from: dash.targetFromPos, to: dash.targetToPos, isDash: false });
        }
    }
    moves = moves.filter(m => m.from !== m.to && m.to != null);   // 原地未动（被挡侧 from=to）不克隆
    // 无人位移也照常演：克隆体为空时下面全部回落到真格锚点（旧版这里直接 return，冲刺整段消失）
    if (moves.length === 0 && dash.fromCamp == null) { dashDiagDone(); return []; }

    // 血条快照：入口记 hpBefore，克隆体用它初始化（落定帧 reveal 后切到 store 当前值）
    snapshotHpBefore(dash);

    // ① 克隆体（内容一律从 store 自绘、起点 rect 起跑；dash 本体 z=70，其余 50）
    const ghosts = [];
    for (const m of moves) {
        const g = makeGhost(m.camp, m.from, m.to, m.isDash ? 70 : 50, m.uid);
        if (g) ghosts.push({ ...m, g, toRect: rectOf(m.camp, m.to) });
    }
    // 没有克隆体（双方原地未动）不放弃：后面全部回落到真格锚点
    setActiveGhosts(ghosts);

    // 克隆体已画上 DOM，下一帧再隐藏真格（先让浏览器把克隆体画出来，杜绝原格空壳闪现）
    //   保护判据：rAF 回来时若 ①本段已收尾（fxFinished）或 ②activeGhosts 已被别的轮次/淡出接管，就跳过——
    //   否则 storeAfter 清完 fly 后这里再设一次，真格会永久隐身。
    {
        const _hasUnits = getBattleUnits().length > 0;   // 2026-12-25 收口
        const ghostUids = new Set(ghosts.map(gh => gh.uid));
        if (_hasUnits && ghostUids.size > 0) {
            requestAnimationFrame(() => {
                if (fxFinished || getActiveGhosts() !== ghosts) return;
                const store = getBattleStore();
                if (!store) return;
                for (const m of moves) {
                    if (!ghostUids.has(m.uid)) continue;
                    store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: m.uid, _renderFlyMode: 'fly' });
                }
            });
        }
    }

    // ② 金线锁定：锚点按 uid 取克隆体，取不到（原地未动）就用真格。
    //   旧写法 ghosts.find(x => !x.isDash) 会把「被挤队友」当成目标——目标本来就在前排时没有克隆体，
    //   金线/冲击环/标枪全部打在队友身上，目标一次都没被演出（「只显示一部分」的断点就在这一行）。
    const twG = (dash.fromUid != null ? ghosts.find(x => x.uid === dash.fromUid) : ghosts.find(x => x.isDash)) || null;
    const tgG = dash.targetUid != null ? (ghosts.find(x => x.uid === dash.targetUid) || null) : (ghosts.find(x => !x.isDash) || null);
    const twAnchorEl = twG ? twG.g.el : (dash.fromCamp != null && dash.toPos != null ? getCellByPos(dash.fromCamp, dash.toPos) : null);
    const tgAnchorEl = tgG ? tgG.g.el : (dash.targetCamp != null && dash.targetToPos != null ? getCellByPos(dash.targetCamp, dash.targetToPos) : null);
    const beam = (twAnchorEl && tgAnchorEl) ? createBeam(document.body) : null;
    if (beam) {
        const a0 = twAnchorEl.getBoundingClientRect();
        const b0 = tgAnchorEl.getBoundingClientRect();
        await clock.animate(240, (p) => {
            setBeam(beam, a0.left + a0.width / 2, a0.top + a0.height / 2, b0.left + b0.width / 2, b0.top + b0.height / 2, p);
            beam.glow.style.opacity = String(0.85 * p);
            beam.core.style.opacity = String(p);
            beam.head.style.opacity = String(p);
        });
    }

    // ③ 位移动画 560ms easeOutCubic（left/top 写位置）；dash 本体直线 + 轻微超冲回弹（0.68 处最远、末端收回）
    await clock.animate(560, (p) => {
        const e = 1 - Math.pow(1 - p, 3);
        for (const gh of ghosts) {
            const t = gh.toRect; if (!t) continue;
            const f = gh.g.from;
            const dx = t.left - f.left, dy = t.top - f.top;
            let x = f.left + dx * e, y = f.top + dy * e;
            if (gh.isDash && (dx || dy)) {
                const d = Math.hypot(dx, dy) || 1;
                const ov = Math.min(14, d * 0.2);
                const off = p < 0.68 ? ov * (1 - Math.pow(1 - p / 0.68, 3)) : ov * (1 - (1 - Math.pow(1 - (p - 0.68) / 0.32, 3)));
                x += (dx / d) * off; y += (dy / d) * off;
            }
            gh.g.el.style.left = x.toFixed(1) + 'px';
            gh.g.el.style.top = y.toFixed(1) + 'px';
        }
        if (beam && twAnchorEl && tgAnchorEl) {
            const a1 = twAnchorEl.getBoundingClientRect();
            const b1 = tgAnchorEl.getBoundingClientRect();
            setBeam(beam, a1.left + a1.width / 2, a1.top + a1.height / 2, b1.left + b1.width / 2, b1.top + b1.height / 2, 1);
        }
    });

    // 走位落定：left/top 固化到终点（后续标枪/收势不再动位置，不会弹回起点）
    freezeGhosts(ghosts);
    // 解密命中目标血条：落定帧切到 store 当前值（之前一直显示 hpBefore，防剧透）
    revealGhostHp((dash.hits || []).map(h => h && h.uid).filter(uid => uid != null));

    // ④ 落定：冲击环 + 火花 + 屏震（dash 本体最隆重；目标落点次之）
    //   注意：不 store.dispatch(HP_CHANGE) —— 引擎 doDash 已扣过血，这里只飘数字。
    const land = twG ? twG.toRect : (twAnchorEl ? rectOfEl(twAnchorEl) : null);
    if (land) {
        impactRing(land, '#ffd166');
        sparkBurstAt(land.cx, land.cy, '#ffd166', 12);
        sparkBurstAt(land.cx, land.cy, '#ff9f43', 6);
        screenShake();
    }
    const tgtLand = tgG ? tgG.toRect : (tgAnchorEl ? rectOfEl(tgAnchorEl) : null);
    if (tgtLand) impactRing(tgtLand, '#ff6b6b');
    if (beam) removeBeam(beam);   // 不 await，光束淡出与落定特效并行

    // ⑤ 标枪收尾（快慢版统一视觉）：两个锚点（克隆体或真格）齐了必播，
    //   旧写法要求「唐文亮和目标都有克隆体」，目标原地不动时整段收尾直接没了
    if (twAnchorEl && tgAnchorEl) {
        await performFinishingPunch(twAnchorEl, tgAnchorEl);
    }

    fxFinished = true;
    return ghosts;
}

// 交棒淡出：由 39 的 storeAfter 在「清 fly 显真格之后」调用——顺序反了会旧格闪回一帧
export function fadeOutDashGhosts(ghosts) {
    if (!Array.isArray(ghosts) || ghosts.length === 0) return;
    clock.animate(160, (p) => {
        for (const gh of ghosts) if (gh && gh.g && gh.g.el) gh.g.el.style.opacity = String(1 - p);
    }).then(() => {
        for (const gh of ghosts) if (gh && gh.g && gh.g.el && gh.g.el.parentNode) gh.g.el.remove();
        setActiveGhosts([]);
    });
}