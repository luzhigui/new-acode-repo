// core/254-effect-round-handlers.js — 内置回合属性授予 Effect Handler 与 resolveRoundStatGrants（从 core/241 拆出）
// 预估字节数：约 3.4 KB（3448 字节）
// V1.0.0 | 2026-12-25 从 core/241-effect-handlers-impl.js 按效果族拆出

export const VER = 'core/254-effect-round-handlers.js V1.0.0';
import { eventBus, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { applyStatChange, refreshMaxHp, query, emitEvent, addMod, getStat, recordHpAudit, killUnit, stealHealByHook, absorbTimedShield, absorbDamageViaHooks, emitHpChange } from './214-battle-shared.js';
import { flushBattleEvents, fmtHp, pushFact } from '../infra/102-core-utils.js';
import { SIGNAL_TYPES, BUFF_TYPES, BUFF_SUBTYPES, UNIT_EVENT_TYPES, ROLE_TYPES, FACT_TYPES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { registerCalcModifier } from './222-registry-calc.js';
import { isImmuneTo } from './218-state-keys.js';
import { isEffectivelyAlive } from './203-battle-utils.js';
import { resolveHealSettlement, attachHealMods, writeHealFactData } from './226-heal-settlement.js';
import { registerEffectHandler, getEffectHandler } from './240-effect-registry.js';
import { applyAllDamageLeech } from './252-effect-heal-handlers.js';
registerEffectHandler(EFFECT_TYPES.ROUND_STAT_GRANT, (ctx) => {
    const executed = [];
    for (const decl of ctx.decls) {
        const targets = decl.targets || (decl.target ? [decl.target] : []);
        for (const t of targets) {
            if (!t.alive) continue;
            if (decl.field === 'maxHp') {
                addMod(t, 'maxHp', { source: decl.reason || '回合属性', value: decl.delta, ttl: 'permanent', group: 'roundStatGrant', op: 'add', kind: 'mechanic' });
                refreshMaxHp(t, decl.source || null, decl.reason || '回合属性');
            } else if (decl.field === 'atk') {
                addMod(t, 'atk', { source: decl.reason || '回合属性', value: decl.delta, ttl: 'permanent', group: 'roundStatGrant', op: 'add' , kind: 'mechanic' });
            } else if (decl.field === 'def') {
                addMod(t, 'def', { source: decl.reason || '回合属性', value: decl.delta, ttl: 'permanent', group: 'roundStatGrant', op: 'add' , kind: 'mechanic' });
            } else {
                // 免疫收口：免毒者不吃一切 DOT 扣血（DOT 穿盾规则不变，只是免毒直接跳过）
                if (decl.field === 'hp' && isImmuneTo(t, 'poison')) continue;
                applyStatChange(t, decl.field, decl.delta, decl.source || null, decl.reason || '回合属性', true, true, false, false, DAMAGE_TYPES.DOT);
                // A 型吸血：DOT 扣血后按上毒者结算（B 型不吸；申明方无 source 时跳过）
                if (decl.field === 'hp' && decl.delta < 0) applyAllDamageLeech(decl.source, t, -decl.delta, '持续伤害');
            }
        }
        executed.push(decl);
    }
    return { executed };
});

export function resolveRoundStatGrants(declarations) {
    if (!declarations || declarations.length === 0) return [];
    const decls = declarations.filter(d => d && d.type === EFFECT_TYPES.ROUND_STAT_GRANT);
    if (decls.length === 0) return [];
    const result = getEffectHandler(EFFECT_TYPES.ROUND_STAT_GRANT)({
        decls,
        unit: null,
        target: null,
        group: null,
        allySide: null,
        unitBuffs: null,
        log: null
    });
    return result ? result.executed : [];
}
