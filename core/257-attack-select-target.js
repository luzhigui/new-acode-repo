// core/257-attack-select-target.js — 攻击链步骤1：选择攻击目标（从 core/212 拆出）
// 预估字节数：约 6.1 KB（6285 字节）
// V1.0.2 | 2026-12-29 手动目标选择改读 manualTarget.targetUid
// V1.0.1 | 2026-12-25 #428 编号重复收口：由 core/247-attack-select-target.js 重命名为 core/257-attack-select-target.js
// V1.0.0 | 2026-12-25 从 core/212-battle-attack-chain.js 拆出独立阶段模块，212 保留兼容转口

export const VER = 'core/257-attack-select-target.js V1.0.2';
import { isHorseUnit } from './232-unit-kind.js';
import { calcFinalDamage, resolveDodgeEffects } from './231-attack-damage.js';
import { CONFIG, getGameData, requireBuffField, getSisterHexEnhance } from './201-config-5v5.js';
import { eventBus, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { calcDamage, getFangLevel, isMelee, getRandomTaunt, getZhangNearTaunt, makeFXSnapshot, hasBuff, getMissBreakdown, canBeTargeted, getMeleeLegalTargetSet, isMeleeLegalTarget, getFrontsPure, isBrotherHerselfWithPermanent, resolveTargetRelation, teamOf, enemyTeamOf } from './203-battle-utils.js';
import { emitEvent, applyStatChange, refreshMaxHp, query, getBattleRng, recordCombatStat, getStat, addMod, recordHpAudit, absorbTimedShield, absorbDamageViaHooks, emitHpChange, isSisterHexEnhanced } from './214-battle-shared.js';
import { flushBattleEvents, pushBattleEvent, getBattleState, setBattleState, persistValue, loadPersistedValue, fmtHp } from '../infra/102-core-utils.js';
import { getDodgeRules } from './221-registry-dodge.js';
import { validateCalcModifierFields } from './217-effect-handlers.js';
import { getCalcModifier } from './222-registry-calc.js';
import { runTargetStrategies, runTargetFilters } from './207-target-strategies.js';
import { FACT_TYPES, BUFF_TYPES, UNIT_EVENT_TYPES, DROP_TYPES, CAMP_TYPES, ROLE_TYPES, SIGNAL_TYPES, STATE_CHANGE_TYPES, DAMAGE_TYPES, DAMAGE_SOURCES } from '../infra/106-battle-enums.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { snapshotUnitForFact } from './213-battle-attack-edge.js';
import { hasBrotherPermanent } from './203-battle-utils.js';
import { isControlled, isCCImmune } from './218-state-keys.js';
import { resolveDamageSettlement } from './225-damage-settlement.js';
import { getTokenDropModifiers } from './208-registry-elite.js';
import { getEffectInstance } from './248-effect-instances.js';

const C = CONFIG;

// 步骤1：选择攻击目标
export function selectAttackTarget(unit, enemySide, allySide, log = null) {
    // 近战打前排 = 硬规则（FIX-2026-1117-11）：合法目标集合单一真源在 core/203 getFronts。
    //   手动 / 候选池 / 声明三路共用同一套判据，杜绝「手动能打后排、自动不能」的双标。
    const meleeLegal = getMeleeLegalTargetSet(unit, enemySide);
    // 张无忌专属·我命由我（2026-11-13）：手动拖拽目标优先——命中即用，跳过裁判与随机选目标。
    //   手动目标已不可选（死亡/飞天/附身）**或近战够不着（后排）** → 落回正常选目标链路。
    const mtUid = unit ? (getEffectInstance(unit, 'manualTarget') || {}).targetUid : null;
    if (mtUid) {
        const manual = enemySide.find(u => u.uid === mtUid && canBeTargeted(u));
        // 判定集为空（算不出任何地面前排）时，手动目标直接放行：UI 在同样条件下全亮，两边口径一致，
        //   杜绝「场上有人、UI 全灰、拖上去被判非法 → 落回随机」。
        if (manual && (isMeleeLegalTarget(unit, manual, enemySide)
            || getFrontsPure(enemySide).length === 0)) return { target: manual, phantomFact: null };
    }
    const rng = getBattleRng();
    // 统一走 canBeTargeted：含 pendingDeath / flyMode / 附身 / FSM 飞行
    let validTargets = enemySide.filter(c => canBeTargeted(c));
    if (meleeLegal) {
        // 硬规则落地：近战候选池只留前排（getFronts 同源，含「无地面前排时 RNG 兜底一个」的既有口径）。
        //   池被裁空 ⇒ 本次无目标，直接返回，不进声明 / 策略 / 兜底。
        validTargets = validTargets.filter(c => meleeLegal.has(c.uid));
    }
    if (validTargets.length === 0) return { target: null, phantomFact: null };

    // 选目标前过滤（core/207 注册面）：必须在 BEFORE_SELECT_TARGET 广播【之前】收窄候选池——
    //   否则 targetRule 声明钩子（宋青书 highestHpPct 等）会在广播期写死 targetResult，
    //   走声明层直接采纳，下方的 runTargetFilters 被跳过 ⇒ 寒离飒强化嘲讽对自带选敌规则的单位
    //   永远失效（2026-12-30 老板报：嘲讽开着宋青书仍打周颠）。先收池再声明 = 过滤器压制声明钩子。
    //   结果原地写回同一 validTargets 引用（emit payload 与策略看到的是同一份）。
    //   全被排除＝本次无目标，直接返回、不进声明 / 策略 / 兜底。
    const chainCtx = { rng, isMelee: isMelee(unit.role) || isHorseUnit(unit) };
    runTargetFilters(unit, validTargets, chainCtx);
    if (validTargets.length === 0) return { target: null, phantomFact: null };

    const declaration = { targetResult: null };
    eventBus.emit(SIGNAL_TYPES.BEFORE_SELECT_TARGET, { unit, enemySide, allySide, validTargets, declaration, log });

    let target = null;
    let phantomFact = null;

    if (declaration.targetResult) {
        const declared = declaration.targetResult;
        // 近战硬规则只闸「手动 + 自动候选池」两路（用户点名范围）。声明层是技能/机制指定目标
        //   （挑衅/幻影/锁定），在 emit 后重算 getFronts 会破坏同种子复现性，另走 core/209 旁路治理。
        if (declared && canBeTargeted(declared)) {
            target = declared;
            phantomFact = declaration.phantomFact || null;
        }
    }

    if (!target) {
        // 过滤器已在广播前收池（本函数开头）；此处只跑策略层（职业默认链/鹰眼四层等）。
        // abort 表示规则主动放弃本次选敌（近战无前排），不走兜底。
        const result = runTargetStrategies(unit, validTargets, chainCtx);
        if (result && result.abort) return { target: null, phantomFact: null };
        target = result ? result.target : null;
    }

    if (!target || !canBeTargeted(target)) {
        const fallback = validTargets.filter(c => canBeTargeted(c));
        if (fallback.length === 0) return { target: null, phantomFact: null };
        target = fallback[rng.nextInt(0, fallback.length - 1)];
    }

    return { target, phantomFact };
}
