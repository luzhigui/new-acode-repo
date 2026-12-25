// core/251-effect-calc-modifiers.js — 内置计算修饰器注册（破防/无视防/增伤/倍率/减伤）（从 core/241 拆出）
// 预估字节数：约 3.1 KB（3192 字节）
// V1.0.0 | 2026-12-25 从 core/241-effect-handlers-impl.js 按效果族拆出

export const VER = 'core/251-effect-calc-modifiers.js V1.0.0';
import { eventBus, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { applyStatChange, refreshMaxHp, query, emitEvent, addMod, getStat, recordHpAudit, killUnit, stealHealByHook, absorbTimedShield, absorbDamageViaHooks, emitHpChange } from './214-battle-shared.js';
import { flushBattleEvents, fmtHp, pushFact } from '../infra/102-core-utils.js';
import { SIGNAL_TYPES, BUFF_TYPES, BUFF_SUBTYPES, UNIT_EVENT_TYPES, ROLE_TYPES, FACT_TYPES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { registerCalcModifier } from './222-registry-calc.js';
import { isImmuneTo } from './218-state-keys.js';
import { isEffectivelyAlive } from './203-battle-utils.js';
import { resolveHealSettlement, attachHealMods, writeHealFactData } from './226-heal-settlement.js';
import { registerEffectHandler, getEffectHandler } from './240-effect-registry.js';

// 破防：永久负词条，不再直改 _baseDef
registerCalcModifier(EFFECT_TYPES.BREAK_DEF, (ctx) => {
    const { decl, unit, target, refs } = ctx;
    const reduce = Math.min(decl.value || 0, refs.defBase);
    refs.defBase -= reduce;
    addMod(target, 'def', { source: '破防', value: -reduce, ttl: 'permanent', group: 'breakDef', op: 'add', kind: 'mechanic' });
    refs.defReduced = reduce;
    if (reduce > 0) {
        refs.pendingDefReduceFact = { type: FACT_TYPES.BREAK_DEF, attackerName: unit.name, targetName: target.name, reduce };
    } else {
        // 实落减防为 0（refs.defBase 是 floor 后的防御，声明量 0.8 落在 0 之下）：不产 BREAK_DEF 条目。
        //   原实现照抄 decl.factData 会写「减防 0.8」而实际一点没减（体检声明-实际对照转交）；
        //   写 reduce:0 又会渲染出「-0」，故直接不产条目。
        refs.pendingDefReduceFact = null;
    }
});

registerCalcModifier(EFFECT_TYPES.IGNORE_DEF, (ctx) => {
    ctx.refs.ignoreDefRatio = Math.max(ctx.refs.ignoreDefRatio, ctx.decl.value || 0);
});

registerCalcModifier(EFFECT_TYPES.BONUS_DMG, (ctx) => {
    const val = ctx.decl.value || 0;
    ctx.refs.bonusDmgTotal += val;
    ctx.refs.bonusDmgEntries.push({ label: ctx.decl.label || '额外伤害', value: val });
});

registerCalcModifier(EFFECT_TYPES.DMG_MULTIPLIER, (ctx) => {
    const val = ctx.decl.value || 1;
    ctx.refs.dmgMultiplier *= val;
    ctx.refs.dmgMultiplierEntries.push({ label: ctx.decl.label || '额外加成', value: val });
});

registerCalcModifier(EFFECT_TYPES.DMG_REDUCTION, (ctx) => {
    const val = ctx.decl.value || 0;
    ctx.refs.bonusDmgTotal -= val;
    // 明细与总量同源：此前只扣总量不写明细，render/407 的「计算」行看不到这笔减伤，与最终伤害对不上
    //   （体检 181 转绿的依据）。负值由渲染层排版成「- 减伤N」。
    if (val > 0) ctx.refs.bonusDmgEntries.push({ label: ctx.decl.label || '减伤', value: -val });
});
