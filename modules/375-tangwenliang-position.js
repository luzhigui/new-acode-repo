// modules/375-tangwenliang-position.js — 唐文亮冲刺落位/推挤纯计算（从 modules/315 拆出）：
//   PUSH_PATH、forceInsert、forceInsertAnyColumn、findAllyDashLanding。不改任何 pos，只返回 moved 方案。
// 预估字节数：约 10.9 KB（11180 字节）
export const VER = 'modules/375-tangwenliang-position.js V1.0.0';
import { getBattleRng } from '../core/214-battle-shared.js';
import { isAirborne, isInBag } from '../core/203-battle-utils.js';
import { isCCImmune } from '../core/218-state-keys.js';

// 列路径（key=列 0/1/2）：在引擎绝对坐标系中，无论明教还是六大派，
//   1/2/3 都是前排，7/8/9 都是大后方。推挤永远是从 1 往 7 推。
export const PUSH_PATH = {
    0: [1, 4, 7, 2, 5, 8, 3, 6, 9],
    1: [2, 5, 8, 1, 4, 7, 3, 6, 9],
    2: [3, 6, 9, 2, 5, 8, 1, 4, 7]
};

// 只读扫描：算「unit 落到 targetPos」的推挤路径，不改任何 pos——
//   落地必须走 applyMoves→moveUnitPosition（免疫守卫/POS_CHANGE 事件/战报行全在接口里，不许绕过 core/214）。
//   落点被免疫/飞天占 → 失败（外层换列）；路径中间遇免疫/飞天 → 也失败（外层换列）。
export function forceInsert(team, unit, targetPos) {
    if (unit.pos === targetPos) return { ok: true, moved: [] };

    // 落点检查：被免疫/飞天占 → 直接失败（外层换列）
    const occAtTarget = team.find(u => u !== unit && u.pos === targetPos && u.alive);
    if (occAtTarget) {
        if (isCCImmune(occAtTarget)) {
            return { ok: false, reason: 'blocked-target-immune', blocked: occAtTarget, moved: [] };
        }
        if (isAirborne(occAtTarget)) {
            return { ok: false, reason: 'blocked-target-airborne', blocked: occAtTarget, moved: [] };
        }
        // 布袋格当墙：袋中人不在场，不能被推挤挪格
        if (isInBag(team, occAtTarget)) {
            return { ok: false, reason: 'blocked-target-bag', blocked: occAtTarget, moved: [] };
        }
    }
    // 落点本身空着 → 不推任何人，直接落
    if (!occAtTarget) return { ok: true, moved: [{ unit, from: unit.pos, to: targetPos, isDash: true }] };

    const col = (targetPos - 1) % 3;
    const path = PUSH_PATH[col];
    const startIdx = path.indexOf(targetPos);
    if (startIdx === -1) return { ok: false, reason: 'bad-pos', moved: [] };

    let emptyIdx = -1, blocked = null, blockedReason = '';
    for (let i = startIdx + 1; i < path.length; i++) {
        const p = path[i];
        const occ = team.find(u => u !== unit && u.pos === p && u.alive);
        if (occ) {
            if (isCCImmune(occ)) { blocked = occ; blockedReason = 'blocked-path-immune'; break; }  // 路径中间免疫 → 换列
            if (isAirborne(occ)) { blocked = occ; blockedReason = 'blocked-path-airborne'; break; }  // 飞天/附身格 → 当墙
            if (isInBag(team, occ)) { blocked = occ; blockedReason = 'blocked-path-bag'; break; }      // 布袋格 → 同样当墙
            continue;                        // 活人 → 继续往后
        }
        emptyIdx = i; break;
    }

    if (blocked) return { ok: false, reason: blockedReason, blocked, moved: [] };
    if (emptyIdx === -1) return { ok: false, reason: 'full', moved: [] };

    const moved = [];
    for (let i = emptyIdx; i > startIdx; i--) {
        const curr = path[i], prev = path[i - 1];
        const mover = team.find(u => u !== unit && u.pos === prev && u.alive);
        if (mover && !isAirborne(mover) && !isInBag(team, mover)) moved.push({ unit: mover, from: prev, to: curr });
    }
    moved.push({ unit, from: unit.pos, to: targetPos, isDash: true });
    return { ok: true, moved };
}

// 多列尝试：先落 preferredPos；失败则随机试另两列（老板口径：「1 或 3 随机」）。
export function forceInsertAnyColumn(team, unit, preferredPos) {
    const r0 = forceInsert(team, unit, preferredPos);
    if (r0.ok) return r0;
    const prefCol = (preferredPos - 1) % 3;
    // 另两列（col 0/1/2 映射到 pos 1/2/3）
    const altCols = prefCol === 1 ? [0, 2] : (prefCol === 0 ? [1, 2] : [0, 1]);
    const altPos = altCols.map(c => c + 1);
    // 随机顺序（老板口径「1 或 3 随机」）
    if (getBattleRng().nextInt(0, 1) === 0) altPos.reverse();
    for (const pos of altPos) {
        const r = forceInsert(team, unit, pos);
        if (r.ok) return r;
    }
    return { ok: false, reason: 'all-blocked', moved: [] };
}

// 癫冲队友的就位判定：返回 { mateTo, twTo }——队友最终位 + 唐文亮最终位（保证两人不重叠）。
//   按队友所在排分三条规则（老板 2026-11-12 拍板）：
//     ① 队友在 456 中排 → 挤压：沿 tw→target 方向继续推队友，目标格空则队友推过去、唐落队友原位；
//        撞墙/被占则队友不动、唐落离 tw 最近的相邻空格（视觉「挤在墙上」）
//     ② 队友在 123 前排 → 队友不动、唐落同列身后（中排优先、后排兜底）
//     ③ 队友在 789 后排 → 队友推到同列前排（再中排兜底）、唐落队友原位
export function findAllyDashLanding(team, target, self, excludeUid) {
    const occ = (pos) => team.some(u => u.alive && u.pos === pos && u.uid !== excludeUid);
    const col = (target.pos - 1) % 3;
    const row = Math.floor((target.pos - 1) / 3);   // 0=前排 1=中排 2=后排

    // 相邻格兜底：队友不动，唐落离 target 最近的空位（同列优先→同排→斜对角）
    function adjacentFallback(why) {
        const cands = [
            target.pos + 3, target.pos - 3,
            col > 0 ? target.pos - 1 : null,
            col < 2 ? target.pos + 1 : null,
            target.pos + 4, target.pos - 4, target.pos + 2, target.pos - 2,
        ].filter(p => p != null && p >= 1 && p <= 9 && p !== target.pos);
        for (const p of cands) {
            // 斜对角校验：pos±4/pos±2 必须真斜对角（不能绕列）
            const d = p - target.pos;
            if (d === 4 || d === -4 || d === 2 || d === -2) {
                const dc = Math.abs(((p - 1) % 3) - col);
                const dr = Math.abs(Math.floor((p - 1) / 3) - row);
                if (dc > 1 || dr > 1) continue;
            }
            if (!occ(p)) return { mateTo: target.pos, twTo: p, mode: why };
        }
        return null;
    }

    // 规则 ②：队友在 123 前排 → 队友不动，唐落同列身后
    if (row === 0) {
        for (const p of [target.pos + 3, target.pos + 6]) {
            if (p <= 9 && !occ(p)) return { mateTo: target.pos, twTo: p, mode: 'behind' };
        }
        return adjacentFallback('adjacent');
    }

    // 规则 ③：队友在 789 后排 → 队友推到同列前排，唐落队友原位
    if (row === 2) {
        for (const p of [target.pos - 6, target.pos - 3]) {
            if (p >= 1 && !occ(p)) return { mateTo: p, twTo: target.pos, mode: 'pushFront' };
        }
        return adjacentFallback('adjacent');
    }

    // 规则 ①：队友在 456 中排 → 挤压（方向 = 从 tw→target 继续）
    const twCol = (self.pos - 1) % 3;
    const twRow = Math.floor((self.pos - 1) / 3);
    const pushes = [];
    if (twCol !== col) {
        // 水平方向优先：tw 在左 → 队友往右推；tw 在右 → 队友往左推
        const p = target.pos + (col > twCol ? 1 : -1);
        if (p >= 1 && p <= 9 && Math.floor((p - 1) / 3) === row) pushes.push(p);
    }
    if (twRow !== row) {
        // 纵向方向：tw 在前 → 队友往后推；tw 在后 → 队友往前推
        const p = target.pos + (row > twRow ? 3 : -3);
        if (p >= 1 && p <= 9) pushes.push(p);
    }
    for (const p of pushes) {
        if (!occ(p)) return { mateTo: p, twTo: target.pos, mode: 'squeeze' };
    }

    // 推不动 → 队友不动，唐落相邻格
    return adjacentFallback('squeezeBlocked');
}