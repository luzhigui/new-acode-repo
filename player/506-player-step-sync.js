// player/506-player-step-sync.js — 引擎 step → battleStore 同步 + 阵亡摘格 timer + 回合号读写
// 预估字节数：约 11.4 KB（11445 字节）
import { isDeadFlag } from '../core/218-state-keys.js';
export const VER = 'player/506-player-step-sync.js V1.1.0';

import { STORE_ACTION_TYPES, FLASH_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { getView } from '../infra/110-view-sheet.js';
import { getPerfParam } from '../core/223-perf-params.js';

// 快照字段守卫（2026-12-16）：界面格子的数值只准读本步真值 frozenValues，
//   漏冻结某个字段 → 界面退回上一步快照 → 表现就是「显示慢一步」（护盾慢刷实测）。
//   以后新增任何界面数值，必须同步补进 core/210 makeStep 的 frozenValues，否则这里直接报错。
const FROZEN_DISPLAY_FIELDS = ['atk', 'def', 'maxHp', 'hp', 'shield', 'badge', 'energy'];
let _frozenGuardChecked = false;

// 把引擎活体单位转成 store 快照：所有引用字段都要断开，避免引擎下一步原地改脏画面。
//   frozenValues 缺失时仍兜底用 _mods（与旧版同口径）。
export function buildStoreUnit(u, fv) {
    const unit = { ...u };
    if (u.state) unit.state = { ...u.state };
    if (u._mods) unit._mods = { atk: [...u._mods.atk], def: [...u._mods.def], maxHp: [...u._mods.maxHp] };
    else unit._mods = { atk: [], def: [], maxHp: [] };
    if (u._audit) unit._audit = { hp: [...u._audit.hp] };
    if (fv) {
        unit._frozen = fv;
        if (!_frozenGuardChecked) {
            _frozenGuardChecked = true;
            const miss = FROZEN_DISPLAY_FIELDS.filter(k => fv[k] === undefined);
            if (miss.length) {
                console.error(`[快照守卫] frozenValues 缺界面字段: ${miss.join(',')} —— 请补进 core/210 makeStep，否则格子显示会慢一步`);
            }
        }
    }
    return unit;
}

function clearReviveMarks(c, u) {
    if (c._deathTimers && c._deathTimers[u.uid]) { clearTimeout(c._deathTimers[u.uid]); delete c._deathTimers[u.uid]; }
    if (c._removedUids) c._removedUids.delete(u.uid);
    if (getView(u.uid, '_flash') === FLASH_TYPES.DEAD) {
        c.store.dispatch({ type: STORE_ACTION_TYPES.CLEAR_UNIT_FLASH, uid: u.uid });
    }
}

// 步首复活补偿（2026-12-27 修剧透）：
//   旧实现只要「store 里找不到 uid」就当成复活并整步 sync，新召唤的雌鹰/幼狮/补员全被误判 →
//   两步召唤提前到步首，同一步的死者/血条/站位一起提前铺到画面。
//   现在只认「store 里原本是尸体，或已被清尸 timer 摘掉（在 _removedUids 里）」的单位，
//   且只替换/补回这一个单位，绝不再把整步终局灌进 store。
export function syncRevivedUnitsFromStep(c, step) {
    if (!c.store || !step) return 0;
    const frozen = step.frozenValues || {};
    const stepUnits = [...(step.ally || []), ...(step.enemy || [])];
    const storeUnits = c.store.getState().units || [];
    const byUid = new Map(storeUnits.map(u => [u.uid, u]));
    const nextUnits = storeUnits.slice();
    let revivedCount = 0;
    for (const su of stepUnits) {
        if (!su || su.alive !== true || (su.state && isDeadFlag(su))) continue;
        const st = byUid.get(su.uid);
        const wasCorpseRemoved = !st && !!(c._removedUids && c._removedUids.has(su.uid));
        const wasDeadInStore = !!(st && (st.alive === false || (st.state && isDeadFlag(st))));
        if (!wasDeadInStore && !wasCorpseRemoved) continue;   // 新召唤/全新单位不算复活，等召唤日志行再出现
        const idx = nextUnits.findIndex(u => u.uid === su.uid);
        const unit = buildStoreUnit(su, frozen[su.uid]);
        if (idx >= 0) nextUnits[idx] = unit;
        else nextUnits.push(unit);
        clearReviveMarks(c, su);
        revivedCount++;
    }
    if (revivedCount === 0) return 0;
    c.store.dispatch({ type: STORE_ACTION_TYPES.SET_UNITS, units: nextUnits });
    return revivedCount;
}

// 召唤按日志行落位（2026-12-27 修剧透）：
//   播到 SUMMON_UNIT / HORSE_SUMMON / XIAO_ZHAO_HORSE 这一行时才把对应单位加进 store；
//   同格旧尸体同时摘掉（灭绝死召周芷若），不再等步末统一 sync。
export function revealSummonedUnit(c, step, fact) {
    if (!c.store || !step || !fact || !fact.data) return false;
    const ft = fact.factType;
    if (ft !== FACT_TYPES.SUMMON_UNIT && ft !== FACT_TYPES.HORSE_SUMMON && ft !== FACT_TYPES.XIAO_ZHAO_HORSE) return false;
    const uid = (fact.data.summonUid != null) ? fact.data.summonUid : fact.data.horseUid;
    if (uid == null) return false;
    const storeUnits = c.store.getState().units || [];
    if (storeUnits.some(u => u.uid === uid)) return false;
    const su = [...(step.ally || []), ...(step.enemy || [])].find(u => u && u.uid === uid);
    if (!su) return false;
    const frozen = step.frozenValues || {};
    const fv = frozen[uid];
    const unit = buildStoreUnit(su, fv);
    // 极端情况：召唤物与宿主同一步又被后续效果打死，引擎终局是尸体；召唤行必须按「刚出场」显示，
    //   死亡留到接下来的 UNIT_DEATH 行再切，否则一刷出来就是尸体=提前剧透死亡。
    if (su.alive === false || (su.state && isDeadFlag(su))) {
        unit.alive = true;
        unit.state = { ...(unit.state || {}), _isDead: false, _pendingDeath: false };
        if (!(unit.hp > 0)) unit.hp = Math.max(1, unit.maxHp || 1);
        unit._frozen = fv ? { ...fv, hp: unit.hp } : unit._frozen;
    }
    c.store.dispatch({ type: STORE_ACTION_TYPES.ADD_UNIT, unit });
    // 同格尸体让位：render/403 同格优先渲尸体，不摘旧尸体会把刚落位的召唤物挡住。
    const pos = fact.data.pos != null ? fact.data.pos : su.pos;
    if (pos != null) {
        for (const old of c.store.getState().units) {
            if (!old || old.uid === uid || old.pos !== pos || old.camp !== su.camp) continue;
            if (!(old.alive === false || (old.state && isDeadFlag(old)))) continue;
            if (c._deathTimers && c._deathTimers[old.uid]) { clearTimeout(c._deathTimers[old.uid]); delete c._deathTimers[old.uid]; }
            if (c._corpseDue) c._corpseDue.delete(old.uid);
            if (c._removedUids) c._removedUids.add(old.uid);
            c.store.dispatch({ type: STORE_ACTION_TYPES.REMOVE_UNIT, uid: old.uid });
        }
    }
    return true;
}

export function syncStoreFromStep(c, step) {
    if (!c.store || !step) return;
    // 修「复活格子看不见」（圣火不熄实测）：阵亡清除的 timer/黑名单原本没有复活路径——
    //   timer 晚于复活触发 → 把活人从 store 摘掉（复活 3 秒后格子消失）；早于复活触发 → uid 滞留
    //   _removedUids，被下方 filter 永久拦掉（格子从头看不见）。引擎 step.ally/enemy 是生死权威源：
    //   报活（alive===true 且 !_isDead）即撤 pending timer + 出黑名单，格子归位。
    //   正常阵亡/DESTROY 单位引擎恒报 alive=false，不进本分支，尸体清除行为不变。
    for (const u of [...step.ally, ...step.enemy]) {
        if (u.alive === true && !(u.state && isDeadFlag(u))) {
            clearReviveMarks(c, u);
        }
    }
    // 状态源唯一：格子数据不再从 _mods 词条原料现算、也不再从日志 snap 单点捞（那是补丁），
    //   直接读引擎随 step 下发的 frozenValues——引擎每步为全部单位冻结一份真值（core/210 makeStep），
    //   所有下游读同一份，「谁现算谁对」的歧义消失。
    //   _mods 仍保留数组层深拷：step.ally/enemy 是引擎活体引用，避免引擎下一步 addMod 原地 push 污染
    //   已入 store 的快照（frozenValues 缺失时的 getStat 兜底数据源）。
    const frozen = step.frozenValues || {};
    const units = [...step.ally, ...step.enemy]
        .filter(u => !(c._removedUids && c._removedUids.has(u.uid)))
        .map(u => buildStoreUnit(u, frozen[u.uid]));
    c.store.dispatch({ type: STORE_ACTION_TYPES.SET_UNITS, units });
}

export function readRound(c) {
    // 状态三轨收敛：回合数唯一来源 battleStore；store 未就绪时回退 c.UI.round（开局前）
    if (c && c.store) {
        const r = c.store.getState().round;
        if (r) return r;
    }
    return (c && c.UI && c.UI.round) || 1;
}

export function setRound(c, round) {
    if (!c || !round) return;
    if (c.store) c.store.dispatch({ type: STORE_ACTION_TYPES.SET_ROUND, round });
}

export function setupDeathTimers(c) {
    c._deathTimers = {};
    c._corpseDue = new Set();
    c.store.subscribe((state) => {
        if (!c.UI) return;
        for (const su of state.units) {
            if ((su.state && isDeadFlag(su) || su.alive === false) && !c._deathTimers[su.uid]) {
                const uid = su.uid;
                c._deathTimers[uid] = setTimeout(() => {
                    delete c._deathTimers[uid];
                    // 重开/战后 store 已被 ui/715 清空：本 timer 属于上一局，直接放弃摘格
                    if (!c.store) return;
                    // 复活识别（与 syncStoreFromStep 出黑名单同源的双保险）：触发时 store 已报活 → 不摘格子
                    const cur = c.store.getState().units.find(u => u.uid === uid);
                    if (cur && cur.alive === true && !(cur.state && isDeadFlag(cur))) return;
                    // 计时起点修正（2026-11-20 老板报韦一笑尸体换位到一半变空格）：
                    //   corpseDelay 从「死亡瞬间」起算，但同一步后面还有 8 条事实+击退动画要播，
                    //   低倍速档（speed300→2100ms）走到换位时已到点清格。步内到点只登记，步末重新计满一整档。
                    if (c._stepPlaying) {
                        if (!c._corpseDue) c._corpseDue = new Set();
                        c._corpseDue.add(uid);
                        return;
                    }
                    if (c._removedUids) c._removedUids.add(uid);
                    c.store.dispatch({ type: STORE_ACTION_TYPES.REMOVE_UNIT, uid: uid });
                }, getPerfParam('corpseDelay', GlobalStore.get('speed') || 300) || 3000);
            }
        }
    });
}

// 步末重挂尸体计时：步内到点的尸体，从「本步播完」此刻起再保留完整一档 corpseDelay 才摘格
export function flushCorpseDue(c) {
    if (!c || !c._corpseDue || !c._corpseDue.size || !c.store) return;
    const due = [...c._corpseDue];
    c._corpseDue.clear();
    const delay = getPerfParam('corpseDelay', GlobalStore.get('speed') || 300) || 3000;
    for (const uid of due) {
        const cur = c.store.getState().units.find(u => u.uid === uid);
        if (cur && cur.alive === true && !(cur.state && isDeadFlag(cur))) continue;
        c._deathTimers[uid] = setTimeout(() => {
            delete c._deathTimers[uid];
            if (!c.store) return;
            const u2 = c.store.getState().units.find(u => u.uid === uid);
            if (u2 && u2.alive === true && !(u2.state && isDeadFlag(u2))) return;
            if (c._removedUids) c._removedUids.add(uid);
            c.store.dispatch({ type: STORE_ACTION_TYPES.REMOVE_UNIT, uid: uid });
        }, delay);
    }
}