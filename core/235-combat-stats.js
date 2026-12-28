import { getStateBaseAtk, getStateBaseDef, getStateBaseMaxHp, getStateOriginalPos } from './260-state-accessors.js';
// core/235-combat-stats.js — 战斗统计记账与单位数值广播，从 core/214 拆出
// 预估字节数：约 4.7 KB（4854 字节）
// V1.0.0 | 2026-12-24 从 core/214-battle-shared.js 拆出（recordCombatStat/emitFullUnitState/emitCoreEvent/emitHpChange）
import { isDeadFlag } from './218-state-keys.js';
export const VER = 'core/235-combat-stats.js V1.0.0';

import { pushBattleEvent } from '../infra/102-core-utils.js';
import { UNIT_EVENT_TYPES } from '../infra/106-battle-enums.js';
import { isHorseUnit } from './232-unit-kind.js';
import { getStat } from './236-stat-mods.js';

export function recordCombatStat(source, target, type, opts = {}) {
    if (!target || !target.alive) return;
    const rawAmount = opts.rawAmount ?? opts.actualAmount ?? 0;
    const actualAmount = opts.actualAmount ?? 0;

    switch (type) {
        case 'damage':
            // 承伤 = 来袭全额（防御减免前总量）；输出 = 实际损血量（clamp 后）
            target.dmgTaken += Math.abs(rawAmount);
            if (actualAmount > 0 && source) {
                source.dmgDealt = (source.dmgDealt || 0) + actualAmount;
            }
            break;

        case 'heal':
            // 治疗记产出者（source 优先，无 source 记自己），溢出治疗不记
            if (actualAmount > 0) {
                (source || target).healDone += actualAmount;
            }
            break;

        case 'rebound':
            // 反弹：source 记 reboundDone，target 记承伤
            if (source) {
                source.reboundDone = (source.reboundDone || 0) + Math.abs(rawAmount);
            }
            target.dmgTaken += Math.abs(rawAmount);
            break;

        case 'leech':
            // 吸血：治疗记 source，leechDone 也记 source
            if (source) {
                source.healDone += actualAmount;
                source.leechDone = (source.leechDone || 0) + actualAmount;
            }
            break;

        case 'dodge':
            // 闪避：承伤 = 来袭攻击力（rawAmount），无实际输出
            target.dmgTaken += Math.abs(rawAmount);
            break;

        case 'immuneRollback':
            // 免疫回退：承伤已记，只退输出
            if (source && actualAmount > 0) {
                source.dmgDealt = Math.max(0, (source.dmgDealt || 0) - actualAmount);
            }
            break;

        default:
            break;
    }
    if (source && source.uid !== target.uid && (type === 'damage' || type === 'heal' || type === 'rebound' || type === 'leech')) {
        emitCoreEvent(source, UNIT_EVENT_TYPES.HP_CHANGE, {
            hp: source.hp, maxHp: source.maxHp, alive: source.alive,
            atk: source.atk, def: source.def, _isDead: isDeadFlag(source) || false,
            dmgDealt: source.dmgDealt, healDone: source.healDone,
            reboundDone: source.reboundDone, leechDone: source.leechDone
        });
    }
}

export function emitFullUnitState(unit, eventType) {
    emitCoreEvent(unit, eventType, {
        uid: unit.uid,
        name: unit.name,
        role: unit.role,
        camp: unit.camp,
        pos: unit.pos,
        hp: unit.hp,
        maxHp: unit.maxHp,
        atk: unit.atk,
        def: unit.def,
        alive: unit.alive,
        isHorse: isHorseUnit(unit) || false,
        _isDead: isDeadFlag(unit) || false,
        _baseAtk: getStateBaseAtk(unit),
        _baseDef: getStateBaseDef(unit),
        _baseMaxHp: getStateBaseMaxHp(unit),
        _initAtk: unit.state._initAtk,
        _initDef: unit.state._initDef,
        _initMaxHp: unit.state._initMaxHp,
        _hpDmgRatio: unit.state._hpDmgRatio,
        _originalPos: getStateOriginalPos(unit)
    });
}

export function emitCoreEvent(unit, eventType, payload) {
    pushBattleEvent({ unitUid: unit.uid, eventType, payload });
}

// 自 V6.4.8 | 2026-11-08 新增 emitHpChange —— 血量/攻防广播唯一出口，从 modules/305 下移而来：原实作
//          置于 modules 层，core 自身那 22 处永远够不到入口（core→modules 属反向依赖），规则形同虚设。
//          305 改为转口，对外签名与 payload 逐字节不变。守卫见 tests/entry-path-guard.mjs。
// 广播单位数值变化（UI 重画攻防血）：固定 5 字段，extra 追加或覆盖。
//   ★ 单一入口：裸写 emitEvent(unit, UNIT_EVENT_TYPES.HP_CHANGE, {...}) 一律应改调本函数。
//   ★ 为何在 core/214 而非 modules/305：core 是业务最低层，modules 以上都能 import；
//     入口若放 modules，core 自己够不到（反向依赖），规则会留 22 处活口。
export function emitHpChange(unit, extra) {
    emitCoreEvent(unit, UNIT_EVENT_TYPES.HP_CHANGE, {
        hp: unit.hp, maxHp: unit.maxHp, alive: unit.alive,
        atk: getStat(unit, 'atk'), def: getStat(unit, 'def'),
        ...(extra || {})
    });
}
