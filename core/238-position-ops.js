// core/238-position-ops.js — 单位换位/位移/击退眩晕统一判定，从 core/214 拆出
// 预估字节数：约 5.6 KB（5713 字节）
// V1.0.0 | 2026-12-24 从 core/214-battle-shared.js 拆出；控制位移免疫与战报口径不变
export const VER = 'core/238-position-ops.js V1.0.1';
// V1.0.1 | 2027-01-02 第十八批：附身占位判断改读 219 附身宿主提供者

import { FACT_TYPES, UNIT_EVENT_TYPES, STATE_CHANGE_TYPES } from '../infra/106-battle-enums.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { isAirborne } from './203-battle-utils.js';
import { isCCImmune, setStunnedFlag } from './218-state-keys.js';
import { getAttachmentHostUid } from './219-mechanic-registry.js';
import { emitCoreEvent } from './235-combat-stats.js';
import { getStat } from './236-stat-mods.js';

export function swapUnitPositions(unitA, unitB, log, opts = {}) {
    if (!unitA || !unitB) return false;
    // 控制位移免疫（寒离飒·开局常驻）：惑心换位等一切换位对免疫者不生效——只掉血不动窝。
    //   例外（2026-11-15 老板拍板）：友方拉（何太冲两仪互换，同侧换位）放行——免疫挡的是
    //   敌方冲刺拉到位移，自家队友的拉走不在其列。opts.friendlyPull=true 时不吃免疫。
    // 返回布尔：原静默 return 让调用方在换位失败时照发"换位成功"战报（体检 114 家族案）。
    if (!opts.friendlyPull && (isCCImmune(unitA) || isCCImmune(unitB))) return false;
    const posA = unitA.pos;
    const posB = unitB.pos;
    unitA.pos = posB;
    unitB.pos = posA;
    // emitEvent 只是导出别名，模块内部必须用真实函数名 emitCoreEvent
    emitCoreEvent(unitA, UNIT_EVENT_TYPES.POS_CHANGE, { pos: posB });
    emitCoreEvent(unitB, UNIT_EVENT_TYPES.POS_CHANGE, { pos: posA });
    emitStateChange(unitA, STATE_CHANGE_TYPES.POSITION, { fromPos: posA, toPos: posB }, log);
    emitStateChange(unitB, STATE_CHANGE_TYPES.POSITION, { fromPos: posB, toPos: posA }, log);
    return true;
}

export function moveUnitPosition(unit, newPos, log) {
    if (!unit || newPos == null) return false;
    // 免疫也挡"移动"分支：原只挡 swap，唐文亮拽免疫者且前排空着时走 move 分支 → 硬拽走、免疫破功
    //   （体检 114 家族案的反向洞）。返回布尔供调用方照实报幕。
    if (isCCImmune(unit)) return false;
    const oldPos = unit.pos;
    unit.pos = newPos;
    // 同上：模块内部用 emitCoreEvent，不用导出别名 emitEvent
    emitCoreEvent(unit, UNIT_EVENT_TYPES.POS_CHANGE, { pos: newPos });
    emitStateChange(unit, STATE_CHANGE_TYPES.POSITION, { fromPos: oldPos, toPos: newPos }, log);
    return true;
}

// 击退 / 眩晕统一判定（乘风突袭、胖远桥·年轻气盛共用）：
//   目标后方一格（pos+3）可用 → 击退：有人则换位、无人则移动；
//   越界（7/8/9 号位往后推）→ 退无可退，改为眩晕一回合（_stunned 回合级，回合开始自动清）。
//   V7.5.15 身后格被「天上/附身单位」占着 → 同样退无可退 → 眩晕（老板定调：飞天/附身
//   期间原格保留、不被换位——旧版 find 只查 pos+alive，会把天上的蝶蛛拽去换位。判据与核心循环
//   getFronts / 惑心换位同口径：_spiderFlying / _flyMode 蝶蛛 / _butterflyHost / FSM attached·flying）。
// team 必须是目标自己那一队（换位/落点判断都在本队内找）。
export function resolvePushOrStun(target, team, log, label) {
    if (!target || !target.alive) return;
    // 控制位移免疫（寒离飒·开局常驻）：击退/撞晕都不吃（乘风突袭、胖远桥、拒马蛛同走此门）
    if (isCCImmune(target)) return;
    const behindPos = target.pos + 3;
    const behindUnit = behindPos <= 9 ? team.find(u => u.pos === behindPos && u.alive) : null;
    // 附身占位可被挤开（老板 2026-11 定调）：蝶形态（_flyMode='butterfly' / _butterflyHost 有值）
    //   虽算 isAirborne，但她那一格是「附身占位」不是实心人墙 → 走换位，占位被挤到目标原格，
    //   附身结束飞回正好落在被挤到的位置。其余飞天态（蛛飞 / FSM flying）仍视为实心、不给换位。
    const behindIsAttachPlaceholder = !!(behindUnit && behindUnit.state
        && (getAttachmentHostUid(behindUnit) || behindUnit.state._fsmPhase === 'attached'));
    const behindBlockedByAir = behindPos <= 9 && !!behindUnit && isAirborne(behindUnit) && !behindIsAttachPlaceholder;
    if (behindPos <= 9 && !behindBlockedByAir) {
        const oldPos = target.pos;
        if (behindUnit) {
            const behindOldPos = behindUnit.pos;
            // 身后格站着免疫者 = 推不动 → 与"退无可退"同语义，落到下面眩晕分支，不写假 PUSH 战报
            if (swapUnitPositions(target, behindUnit, log)) {
                log.push({ factType: FACT_TYPES.WIND_ASSAULT_PUSH, data: { label, target: { uid: target.uid, name: target.name }, behindUnit: { uid: behindUnit.uid, name: behindUnit.name }, oldPos, behindPos, behindOldPos } });
                return;
            }
        } else if (moveUnitPosition(target, behindPos, log)) {
            log.push({ factType: FACT_TYPES.WIND_ASSAULT_PUSH, data: { label, target: { uid: target.uid, name: target.name }, behindUnit: null, oldPos, behindPos } });
            return;
        }
    }
    setStunnedFlag(target, true);
    emitCoreEvent(target, UNIT_EVENT_TYPES.HP_CHANGE, { hp: target.hp, maxHp: target.maxHp, alive: target.alive, atk: getStat(target, 'atk'), def: getStat(target, 'def'), _stunned: true });
    emitStateChange(target, STATE_CHANGE_TYPES.STUNNED, {}, log);
    log.push({ factType: FACT_TYPES.PUSH_STUN, data: { label, target: { uid: target.uid, name: target.name }, pos: target.pos } });
}
