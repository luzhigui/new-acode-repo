import { isStateLinkAttack } from './218-state-keys.js';
// core/231-attack-damage.js — 攻击结算纯数值段（calcFinalDamage / resolveDodgeEffects），从 core/212 拆出
// 预估字节数：约 13.9 KB（14185 字节）
// V1.1.2 | 2027-01-01 P0 第四批：背水一战易伤改走 219 受伤倍率提供者，核心不点名 lastStand
// V1.1.1 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.1.0 | 2026-12-25 resolveDodgeEffects 的 WEI_HEAL 特判迁至 modules/321，经 core/208 通用闪避效果钩子注册；core 不再点名角色/专属结算
export const VER = 'core/231-attack-damage.js V1.1.2';

import { CONFIG, getSkillParams, getGameData, requireBuffField, getSisterHexEnhance } from './201-config-5v5.js';
import { baseHeroName } from './202-unit.js';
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
import { isControlled, isCCImmune, setStunnedFlag } from './218-state-keys.js';
import { resolveDamageSettlement } from './225-damage-settlement.js';
import { getDodgeEffectHandler } from './208-registry-elite.js';
import { getDamageTakenMultiplierProviders } from './219-mechanic-registry.js';

const C = CONFIG;

export function calcFinalDamage(unit, target, attackerBuffStats, defenderBuffStats, attackerTeam, defenderTeam, log) {
    const damageDeclarations = [];
    // BEFORE_DAMAGE_CALC 的 payload 键名保持 allySide/enemySide（向后兼容：全部监听方零改动），
    // 值改为本次语义的攻方队/守方队。
    const damageData = { unit, target, allySide: attackerTeam, enemySide: defenderTeam, log, declarations: damageDeclarations };
    eventBus.emit(SIGNAL_TYPES.BEFORE_DAMAGE_CALC, damageData);

    // 被动出手系数（core/209 额外攻击写入，-1=无）：反击/跟随那手按系数打折。
    //   记进 dmgMultiplierEntries：战报公式明细里能看到这一乘，日志不吹牛。
    const extraDmgRatio = unit.state._extraDmgRatio;

    // refs 直接构造，modifier 链就地读写；不再手动解构-装回
    const refs = {
        defBase: Math.floor(getStat(target, 'def')),
        defReduced: 0,
        ignoreDefRatio: 0,
        bonusDmgTotal: 0,
        dmgMultiplier: (extraDmgRatio != null && extraDmgRatio > 0) ? extraDmgRatio : 1,
        bonusDmgEntries: [],
        dmgMultiplierEntries: (extraDmgRatio != null && extraDmgRatio > 0) ? [{ label: '被动出手系数', value: extraDmgRatio }] : []
    };
    for (const decl of damageDeclarations) {
        const handler = getCalcModifier(decl.type);
        if (!handler) continue;
        const missing = validateCalcModifierFields(decl.type, decl);
        if (missing && missing.length > 0) {
            throw new Error(`[12battle-attack-steps] ${decl.type} 修饰器声明缺字段: ${missing.join(', ')}`);
        }
        handler({ decl, unit, target, refs });
    }
    // 解构用 let：defBase 下方还会按 ignoreDef 折一次，不能 const
    let { defBase, defReduced, ignoreDefRatio, bonusDmgTotal, dmgMultiplier, bonusDmgEntries, dmgMultiplierEntries } = refs;

    if (ignoreDefRatio > 0) {
        defBase = Math.floor(defBase * (1 - ignoreDefRatio));
    }

    let atkBase = Math.floor(getStat(unit, 'atk'));
    const rng = getBattleRng();
    let atkVar = rng.nextInt(1, C.ATK_VAR), defVar = rng.nextInt(1, C.DEF_VAR), hpBonus = rng.nextInt(C.HP_BONUS_MIN + 1, C.HP_BONUS_MAX);
    let atkAct = atkBase + atkVar, defAct = defBase + defVar;
    let hpBefore = target.hp;
    // hpBonus 当该次攻击的减伤，在 applyAttackResult 里从扣血中抵扣（不能「先回血再加」——满血时被 maxHp 夹掉＝白给）。
    //   按 dmg 计数的链路（吸血/反伤/破防/统计）不受影响。
    let waveTaunt = null, waveUnit = null;
    if (atkVar === C.ATK_VAR) { waveTaunt = getRandomTaunt(unit); waveUnit = unit; emitEvent(unit, UNIT_EVENT_TYPES.HP_CHANGE, { hp: unit.hp, maxHp: unit.maxHp, alive: unit.alive, atk: getStat(unit, 'atk'), def: getStat(unit, 'def'), critCount: unit.critCount }); }
    else if (defVar + hpBonus >= C.DEF_WAVE_THRESHOLD) {
        const defTaunts = getGameData().taunts.def;
        waveTaunt = defTaunts[rng.nextInt(0, defTaunts.length - 1)];
        waveUnit = target;
    }
    if (unit.nearTaunt && !unit.rangedForm && unit.nearAtkCount < 3) {
        let zt = getZhangNearTaunt(unit.nearAtkCount + 1);
        if (zt) { waveTaunt = zt; waveUnit = unit; }
    }
    let raw, rawFormula, hpRatio = 0;
    // formula 明细要用的值，提到外层供末尾构造 formula 使用（只存不改，不影响伤害结果）
    let displayDefForFormula = 0, kForFormula = 0, penPartForFormula = 0;
    let blockBase = atkAct;
    if (unit.role === ROLE_TYPES.DEFENDER) {
        let displayDef = Math.floor(getStat(unit, 'def'));
        let lv = getFangLevel(displayDef, unit.m), k = C.FANG_K[lv] !== undefined ? C.FANG_K[lv] : C.FANG_K[C.FANG_K.length - 1];
        let penPart = calcDamage(atkAct, defAct);
        hpRatio = unit.state._hpDmgRatio;
        raw = penPart + displayDef * k + unit.maxHp * hpRatio;
        blockBase = atkAct + displayDef * k + unit.maxHp * hpRatio;
        displayDefForFormula = displayDef;
        kForFormula = k;
        penPartForFormula = penPart;
    } else {
        raw = calcDamage(atkAct, defAct);
    }

    raw += bonusDmgTotal;
    raw *= dmgMultiplier;
    const blockValue = Math.floor((blockBase + bonusDmgTotal) * dmgMultiplier * 10) / 10;

    let dmg = Math.floor(raw * 10) / 10;
    let bonusEntries = [];
    // applyDamageModifiers 的形参语义是 (目标队, 攻击方队)——目标在防守方队，
    // 所以传 defenderTeam 作目标队、attackerTeam 作攻击方队。
    const modifierResult = query('damageModifiers', unit, target, dmg, defenderTeam, attackerTeam, log);
    if (!modifierResult) {
        throw new Error(`[12] damageModifiers 未注册：modules/302-elite-skills.js 未被加载（unit=${unit.name}）`);
    }
    // 减伤前伤害：乾坤护盾的「整段吸收」在 query 内完成（modules/302），吸收后 modifiedDmg=0，
    //   不能靠 dmg<=0 判断（攻击力为 0 的真命中也是 0），必须拿减前值对照 absorbed。
    const preModDmg = dmg;
    dmg = modifierResult.modifiedDmg;
    bonusEntries = modifierResult.entries || [];
    
    // 背水一战易伤：如果目标处于触发状态，伤害乘以系数。
    //   进 dmgMultiplierEntries，让计算行显示「×1.5 背水一战易伤 = N」——
    //   旧版只乘数值不写明细，战报里只看到计算 33、结果 48，差 15 对不上（老板 2026-11-11 指出）。
    for (const fn of getDamageTakenMultiplierProviders()) {
        let list = null;
        try { list = fn(target); } catch (e) { /* 机制侧异常不打断伤害计算 */ }
        for (const entry of (Array.isArray(list) ? list : (list ? [list] : []))) {
            if (entry && typeof entry.value === 'number' && entry.value > 1) {
                dmg = Math.floor(dmg * entry.value * 10) / 10;
                dmgMultiplierEntries.push({ label: entry.label || '易伤', value: entry.value });
            }
        }
    }

    // 伤害出口下限（老板定案 2026-11-08）：真打中（未被闪避/免疫/完全挡下）的最终伤害至少 1，
    //   负攻（众志补员吃防战 -8）也不再算出负伤害。被挡下/免疫的路径不进本函数，不会凭空给 1。
    // 例外：乾坤护盾整段吸收（absorbed ≥ 减后伤害）＝ 实际落地 0，此时保留下限 0，
    //   否则战报写「造成 1 点伤害」而血条不动，与上一行注释口径相反（体检 183 转绿的依据）。
    const qkFull = (bonusEntries || []).some((e) => {
        if (!e || !e.data) return false;
        if (typeof e.data.absorbed !== 'number' || typeof e.data.reducePct !== 'number') return false;
        const reduced = Math.round(preModDmg * (1 - e.data.reducePct));
        return reduced > 0 && e.data.absorbed >= reduced;
    });
    dmg = qkFull ? 0 : Math.max(1, dmg);

    // 计算明细（结构化，不是字符串）：渲染层照着排版，不再自己重算一遍。
    // 历史问题：render/401 为拼"计算：…"那行，又调了一次 calcDamage + 查了一次 FANG_K，
    // 而且用的是开局快照的 m/maxHp，引擎用的是实时值 —— 两边会对不上。
    const baseRaw = Math.round((raw - bonusDmgTotal) / dmgMultiplier * 100) / 100;
    const formula = unit.role === ROLE_TYPES.DEFENDER
        ? {
            kind: 'defender',
            terms: [
                { text: String(Math.round(penPartForFormula * 100) / 100), value: penPartForFormula },
                { text: `${displayDefForFormula}×${kForFormula}`, value: displayDefForFormula * kForFormula },
                { text: `${Math.floor(unit.maxHp)}×${hpRatio}`, value: unit.maxHp * hpRatio }
            ],
            baseRaw
        }
        : {
            kind: 'normal',
            terms: [
                { text: `${atkAct}×(${atkAct}/(${atkAct}+${defAct}))`, value: calcDamage(atkAct, defAct) }
            ],
            baseRaw
        };

    return { atkBase, defBase, atkAct, defAct, hpBonus, hpBefore, waveTaunt, waveUnit, raw, rawFormula: null, isCrit: atkVar === C.ATK_VAR, dmg, bonusEntries, defReduced, defReduction: null, bonusDmgTotal, bonusDmgEntries, dmgMultiplier, dmgMultiplierEntries, hpRatio: unit.role === ROLE_TYPES.DEFENDER ? hpRatio : 0, blockValue, pendingDefReduceFact: refs.pendingDefReduceFact || null, derivedEntries: damageData._derivedEntries || [], formula,
        // 伤害标签：类型固定 FORMULA；来源按“联动/被动出手 > 有技能加成 > 普攻”判
        damageType: DAMAGE_TYPES.FORMULA,
        damageSource: (unit.state && isStateLinkAttack(unit)) ? DAMAGE_SOURCES.PASSIVE
            : ((dmgMultiplier !== 1 || bonusDmgTotal > 0) ? DAMAGE_SOURCES.SKILL : DAMAGE_SOURCES.ATTACK) };
}

// 步骤4：应用伤害结果
// ctx = { log, A, B, state, doubleStrikeUnitUid }

export function resolveDodgeEffects(declarations, unit, target, log) {
    // 返回 { stunned }：调用方据此决定战报写不写「被反击眩晕」
    //   （_ctrlImmune 单位实际没被控，原渲染器无条件写「本回合无法行动」= 战报说谎）
    const result = { stunned: false };
    if (!declarations || declarations.length === 0) return result;

    for (const decl of declarations) {
        if (decl.type === EFFECT_TYPES.REBOUND) {
            applyStatChange(unit, 'hp', -decl.value, target, '闪避反击');
        } else if (decl.type === EFFECT_TYPES.STUN) {
            // 控制位移免疫（寒离飒·开局常驻）：闪避反击的眩晕不生效，反弹伤害照掉
            if (isCCImmune(unit)) continue;
            setStunnedFlag(unit, true);
            result.stunned = true;
            emitEvent(unit, UNIT_EVENT_TYPES.HP_CHANGE, { hp: unit.hp, maxHp: unit.maxHp, alive: unit.alive, atk: getStat(unit, 'atk'), def: getStat(unit, 'def'), _stunned: true });
            emitStateChange(unit, STATE_CHANGE_TYPES.STUNNED, {}, log);
        } else {
            const handler = getDodgeEffectHandler(decl.type);
            if (handler) handler(decl, { unit, target, log, result });
        }
    }
    return result;
}


