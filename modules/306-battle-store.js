// modules/306-battle-store.js — 战斗 Store（reducer + 单位事件应用）
// 预估字节数：约 7.1 KB（7300 字节）
// V6.2.0 | 2026-12-25 HP_CHANGE 支持 _frozen 即时补丁（atk/def/maxHp/hp/shield）：战报逐行快照可当帧刷新护盾条与攻防，不被本步起始 _frozen 旧值盖住
export const VER = 'modules/306-battle-store.js V6.2.0';
import { isHorseUnit } from '../core/232-unit-kind.js';

import { STORE_ACTION_TYPES, UNIT_EVENT_TYPES } from '../infra/106-battle-enums.js';
import { ROUND_STATE_KEYS, BATTLE_STATE_KEYS, createInitialState } from '../core/218-state-keys.js';
import { applyActionToView, clearAllView } from '../infra/110-view-sheet.js';

const ALL_STATE_KEYS = [...ROUND_STATE_KEYS, ...BATTLE_STATE_KEYS];

// 顶层字段清单：加新顶层字段只补这里
const UNIT_TOP_FIELDS = [
    'hp', 'maxHp', 'alive', 'atk', 'def', 'role',
    'dmgDealt', 'dmgTaken', 'healDone', 'reboundDone', 'leechDone',
    'dodgeCount', 'critCount', 'survivedRounds',
    'rangedForm'
];

// Store 工厂
export function createStore(initialState, reducer) {
    let state = initialState;
    const listeners = [];
    clearAllView();
    return {
        getState: () => state,
        dispatch: (action) => {
            const next = reducer(state, action);
            if (next === state) return;
            state = next;
            applyActionToView(action, state.units);
            listeners.forEach(fn => { try { fn(state, action); } catch(e) { console.error('Store subscriber error:', e); } });
        },
        subscribe: (fn) => { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; }
    };
}

// 战斗 Reducer

// UI 格子显示通过 dispatch → reducer → store 订阅 → renderGrid 完成
export function battleReducer(state, action) {
    if (!Object.values(STORE_ACTION_TYPES).includes(action.type)) {
        console.error(`[battleReducer] 未知 action type: ${action.type}`);
        return state;
    }
    switch (action.type) {
        case STORE_ACTION_TYPES.INIT: return state;
        case STORE_ACTION_TYPES.SET_UNITS: {
            if (!Array.isArray(action.units)) return state;
            return { ...state, units: action.units.map(u => ({ ...u, state: { ...u.state } })) };
        }
        case STORE_ACTION_TYPES.SET_ROUND: {
            // 状态三轨收敛：回合数唯一存于 store（readRound 现取）
            if (action.round === undefined || action.round === state.round) return state;
            return { ...state, round: action.round };
        }
        case STORE_ACTION_TYPES.SET_FLASH: {
            // 妆造字段走视图表（dispatch hook 里 applyActionToView 写入），此处只换 units 引用触发订阅者重绘
            return { ...state, units: [...state.units] };
        }
        case STORE_ACTION_TYPES.SET_VISUAL: {
            let next = state.units.map(u => {
                if (u.uid !== action.uid) return u;
                const newState = { ...(u.state || {}) };
                for (const key of ALL_STATE_KEYS) {
                    if (action[key] !== undefined) newState[key] = action[key];
                }
                return { ...u, state: newState };
            });
            return { ...state, units: next };
        }
        case STORE_ACTION_TYPES.CLEAR_ALL_FLASH: {
            return { ...state, units: [...state.units] };
        }
        case STORE_ACTION_TYPES.CLEAR_UNIT_FLASH: {
            return { ...state, units: [...state.units] };
        }
        case STORE_ACTION_TYPES.APPLY_EVENTS: {
            const events = action.events;
            if (!events || events.length === 0) return state;
            let next = state.units.map(u => ({ ...u }));
            for (const ev of events) {
                if (ev.eventType === UNIT_EVENT_TYPES.HP_CHANGE || ev.eventType === UNIT_EVENT_TYPES.ZHANG_SWITCH) {
                    const idx = next.findIndex(u => u.uid === ev.unitUid);
                    if (idx >= 0) {
                        const p = ev.payload;
                        for (const key of UNIT_TOP_FIELDS) {
                            if (p[key] !== undefined) next[idx][key] = p[key];
                        }
                        if (!next[idx].state) next[idx].state = {};
                        for (const key of ALL_STATE_KEYS) {
                            if (p[key] !== undefined) next[idx].state[key] = p[key];
                        }
                    }
                // 新增单位（拒马）：state 用 schema 初始态，payload 里带的字段覆盖上去
                } else if (ev.eventType === UNIT_EVENT_TYPES.UNIT_ADD) {
                    const p = ev.payload;
                    if (!next.find(u => u.uid === p.uid)) {
                        const state = createInitialState();
                        for (const key of ALL_STATE_KEYS) {
                            if (p[key] !== undefined) state[key] = p[key];
                        }
                        next.push({
                            uid: p.uid, name: p.name, role: p.role, camp: p.camp, pos: p.pos,
                            hp: p.hp, maxHp: p.maxHp, atk: p.atk, def: p.def, alive: p.alive,
                            isHorse: isHorseUnit(p) || false,
                            dmgDealt: 0, dmgTaken: 0, healDone: 0, reboundDone: 0, leechDone: 0,
                            dodgeCount: 0, critCount: 0, survivedRounds: 0,
                            state
                        });
                    }
                } else if (ev.eventType === UNIT_EVENT_TYPES.UNIT_REMOVE) {
                    next = next.filter(u => u.uid !== ev.payload.uid);
                } else if (ev.eventType === UNIT_EVENT_TYPES.POS_CHANGE) {
                    const uid = ev.uid || ev.unitUid;
                    const pos = ev.pos !== undefined ? ev.pos : (ev.payload && ev.payload.pos);
                    const idx = next.findIndex(u => u.uid === uid);
                    if (idx >= 0 && pos !== undefined) {
                        next[idx].pos = pos;
                    }
                }
            }
            return { ...state, units: next };
        }
        case STORE_ACTION_TYPES.ADD_UNIT: {
            if (state.units.find(u => u.uid === action.unit.uid)) return state;
            return { ...state, units: [...state.units, action.unit] };
        }
        case STORE_ACTION_TYPES.REMOVE_UNIT: {
            return { ...state, units: state.units.filter(u => u.uid !== action.uid) };
        }
        case STORE_ACTION_TYPES.HP_CHANGE: {
            const idx = state.units.findIndex(u => u.uid === action.unitUid);
            if (idx < 0) return state;
            let next = state.units.map(u => ({ ...u }));
            const p = action.payload;
            for (const key of UNIT_TOP_FIELDS) {
                if (p[key] !== undefined) next[idx][key] = p[key];
            }
            if (!next[idx].state) next[idx].state = {};
            for (const key of ALL_STATE_KEYS) {
                if (p[key] !== undefined) next[idx].state[key] = p[key];
            }
            // 战报逐行快照即时落显示真值：render/403 等显示层优先读 _frozen.*，
            //   只改顶层 hp/atk 不够（护盾条就是因此要等下一步 syncStoreFromStep 才刷新）。
            const frozenPatch = {};
            for (const key of ['atk', 'def', 'maxHp', 'hp', 'shield']) {
                if (p[key] !== undefined) frozenPatch[key] = p[key];
            }
            if (Object.keys(frozenPatch).length > 0) {
                next[idx] = { ...next[idx], _frozen: { ...(next[idx]._frozen || {}), ...frozenPatch } };
            }
            return { ...state, units: next };
        }
        default: return state;
    }
}