// player/505-player-stage-actions.js — fact 渲染 + stageAction 三阶段执行（store/fx/storeAfter）
// 预估字节数：约 3.5 KB（3548 字节）
export const VER = 'player/505-player-stage-actions.js V1.0.2';

import { renderLog } from '../render/401-fact-renderer.js';
import { STAGE_ACTION_DEFS } from '../render/402-stage-actions.js';

export function prepareLogEntry(entry) {
    if (!entry) return entry;
    // 攻击组（无 factType 直接进日志的那种）：把组内裸 fact 子条投影成带 text 的渲染条目。
    //   常规攻击组走 render/407 已投影过，子条没有 factType，本段自然空转，不会二次处理。
    if (entry.type === 'attack-group' && Array.isArray(entry.entries)) {
        const projected = [];
        for (const child of entry.entries) {
            if (child && child.factType) {
                const r = prepareLogEntry(child);
                if (!r) continue;                 // 渲染为 null（显式无渲染）→ 与 407 同口径丢弃
                if (Array.isArray(r)) projected.push(...r);
                else projected.push(r);
            } else {
                projected.push(child);
            }
        }
        entry.entries = projected;
        if (entry.data && Array.isArray(entry.data.entries)) entry.data.entries = projected;
        return entry;
    }
    if (!entry.factType) return entry;
    const rendered = renderLog(entry.factType, entry.data);
    if (Array.isArray(rendered)) return rendered;
    if (rendered && typeof rendered === 'object') {
        const extra = {};
        for (const k in entry) { if (k !== 'factType' && k !== 'data') extra[k] = entry[k]; }
        return Object.assign({}, rendered, extra);
    }
    return rendered;
}

export function getActionTiming(action) {
    const def = STAGE_ACTION_DEFS[action && action.kind];
    if (!def) return 'beforeText';
    return typeof def.timing === 'function' ? def.timing(action) : (def.timing || 'beforeText');
}

export function getActionFx(action) {
    const def = STAGE_ACTION_DEFS[action && action.kind];
    return def && def.fx ? 'has' : 'none';
}

// 动作自报的步末等待时长（0 = 不等，交给 300ms 默认步间隔）
export function getStageHoldMs(kind) {
    const def = STAGE_ACTION_DEFS[kind];
    return (def && def.holdMs) || 0;
}

// 执行门槛修正：此前过滤器只认「有 fx 的 action」，无 fx 但有 store 回调的 action（全表唯一=ROUND_START 回合清场）
//   被整体跳过 → 回合开始「账本随回合归零」从未执行。门槛改为「fx / store / storeAfter 任一有活」；
//   fx 执行处本就各自判空（L156/L222 与 applyStageActionToFX 内），无 fx 的 action 不会误调 fx。
export function hasStageWork(action) {
    const def = STAGE_ACTION_DEFS[action && action.kind];
    return !!(def && (def.fx || def.store || def.storeAfter));
}

export function applyStageActionToStore(c, action, pendingDeaths) {
    if (!c.store || !action) return;
    const def = STAGE_ACTION_DEFS[action.kind];
    if (def && def.store) def.store(c, action, pendingDeaths);
}

export async function applyStageActionToFX(c, action) {
    if (!action) return;
    const def = STAGE_ACTION_DEFS[action.kind];
    if (def && def.fx) await def.fx(c, action);
}

export function applyStageActionToStoreAfter(c, action, pendingDeaths) {
    if (!c.store || !action) return;
    const def = STAGE_ACTION_DEFS[action.kind];
    if (def && def.storeAfter) def.storeAfter(c, action, pendingDeaths);
}