import { getStatePermShield, getStateShield, setStatePermShield, setStateShield } from './218-state-keys.js';
// core/249-attack-apply-result.js — 攻击链步骤3/4：伤害计算后的目标承伤、护盾、回血与结果落账（从 core/212 拆出）
// 预估字节数：约 14.2 KB（14507 字节）
// V1.0.4 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.0.4（本轮核心改动为架构迁移/拆分收口）
// V1.0.3 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V1.0.3，此前漏写日志行；本次仅补日志、逻辑零改）
// V1.0.0 | 2026-12-25 从 core/212-battle-attack-chain.js 拆出独立阶段模块，212 保留兼容转口
// V1.0.2 | 2026-12-25 承伤结果补 _shieldTotal（四池即时合计），供播放到伤害/护盾行时立刻刷格子护盾条
// V1.0.1 | 2026-12-25 #413：补登版本日志行（VER 已升，日志行漏写；逻辑零动）

export const VER = 'core/249-attack-apply-result.js V1.0.4';
import { isHorseUnit } from './232-unit-kind.js';
import { getVoiceCue } from './202-unit.js';
import { calcFinalDamage, resolveDodgeEffects } from './231-attack-damage.js';
import { CONFIG, getGameData, requireBuffField, getSisterHexEnhance } from './201-config-5v5.js';
import { eventBus, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { calcDamage, getFangLevel, isMelee, getRandomTaunt, getZhangNearTaunt, makeFXSnapshot, hasBuff, getMissBreakdown, canBeTargeted, getMeleeLegalTargetSet, isMeleeLegalTarget, getFrontsPure, isBrotherHerselfWithPermanent, resolveTargetRelation, teamOf, enemyTeamOf } from './203-battle-utils.js';
import { emitEvent, applyStatChange, refreshMaxHp, query, getBattleRng, recordCombatStat, getStat, addMod, recordHpAudit, absorbTimedShield, absorbDamageViaHooks, emitHpChange, isSisterHexEnhanced, getUnitShieldTotal } from './214-battle-shared.js';
import { flushBattleEvents, pushBattleEvent, getBattleState, setBattleState, persistValue, loadPersistedValue, fmtHp } from '../infra/102-core-utils.js';
import { getDodgeRules } from './221-registry-dodge.js';
import { validateCalcModifierFields } from './217-effect-handlers.js';
import { getCalcModifier } from './222-registry-calc.js';
import { runTargetStrategies, runTargetFilters } from './207-target-strategies.js';
import { FACT_TYPES, BUFF_TYPES, UNIT_EVENT_TYPES, DROP_TYPES, CAMP_TYPES, ROLE_TYPES, SIGNAL_TYPES, STATE_CHANGE_TYPES, DAMAGE_TYPES, DAMAGE_SOURCES } from '../infra/106-battle-enums.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { snapshotUnitForFact } from './213-battle-attack-edge.js';
import { hasBrotherPermanent } from './203-battle-utils.js';
import { isControlled, isCCImmune, isDeadFlag, setPendingDeath } from './218-state-keys.js';
import { resolveDamageSettlement } from './225-damage-settlement.js';
import { getTokenDropModifiers } from './208-registry-elite.js';
import { getExtraShieldPool, setExtraShieldPool } from './229-battle-shield-ops.js';

const C = CONFIG;

// 步骤3：伤害计算
// 形参语义（2026-11-01 修正）：attackerTeam = 攻击方所在队，defenderTeam = 防守方所在队。
// 原形参名为 allySide/enemySide（按明教视角命名），但所有调用方传的是「攻方队 / 守方队」，
// 且函数内部还要再互换一次传给 applyDamageModifiers（那边的 allySide 语义是目标队）——
// 两层反语义靠互换抵消，极易改错。现统一：本函数用 attackerTeam/defenderTeam。
export function applyAttackResult(unit, target, dmgCalc, attackerBuffStats, defenderBuffStats, allySide, enemySide, ctx) {
    const rng = getBattleRng();
    let { atkBase, defBase, atkAct, defAct, hpBonus, hpBefore, waveTaunt, waveUnit, raw, rawFormula, dmg, bonusEntries, defReduction } = dmgCalc;

    // 波动减伤：hpBonus 从本次扣血里抵扣（dmg 本身不动，吸血/反伤/破防仍按 dmg 算），下限 0 不倒吸血
    let hpLoss = Math.max(0, dmg - hpBonus);
    // 护盾：扣血前先吸收，吸收量写 state 供组件出战报行；只吃本体伤害，不影响 dmg 本身（吸血/破防/反伤仍按 dmg 计）。
    //   两种护盾分家：先吃临时（蓄力，爆发结算会清零），吃完再吃永久（九阳满血溢出，整场累积）。
    let shieldAbsorbed = 0;
    target.state._shieldAbsorbed = 0;
    // 限时护盾（胡青牛）：统一顺序第一位——限时 → 临时 → 独立 → 永久（与 217 CLAW_CHAIN 同序）
    if (hpLoss > 0) {
        const t = absorbTimedShield(target, hpLoss);
        shieldAbsorbed += t;
        hpLoss -= t;
    }
    const tempLeft = getStateShield(target) || 0;
    if (tempLeft > 0 && hpLoss > 0) {
        const a = Math.min(tempLeft, hpLoss);
        setStateShield(target, tempLeft - a);
        shieldAbsorbed += a;
        hpLoss -= a;
    }
    // 独立护盾池（寒离飒强化 20%，2026-11-18 老板拍板）：先扣普通蓄力盾，吃完才轮到本池，再轮永久池
    const extraLeft = getExtraShieldPool(target);
    if (extraLeft > 0 && hpLoss > 0) {
        const a = Math.min(extraLeft, hpLoss);
        setExtraShieldPool(target, extraLeft - a);
        shieldAbsorbed += a;
        hpLoss -= a;
    }
    // 限时段统一上移到临时盾之前（顺序：限时 → 临时 → 独立 → 永久）
    const permLeft = getStatePermShield(target) || 0;
    if (permLeft > 0 && hpLoss > 0) {
        const a = Math.min(permLeft, hpLoss);
        setStatePermShield(target, permLeft - a);
        shieldAbsorbed += a;
        hpLoss -= a;
    }
    // 九阳援护（张无忌，2026-12-02 老板）：2/4/6/8 号位队友自己的盾扣完后，剩余伤害由张无忌的九阳护盾代挡
    if (hpLoss > 0) {
        const jy = absorbDamageViaHooks(target, hpLoss, allySide, enemySide, ctx && ctx.log);
        shieldAbsorbed += jy;
        hpLoss -= jy;
    }
    target.state._shieldAbsorbed = shieldAbsorbed;
    // shieldAbsorbed 同时随 applyAttackResult 返回（→ fact.data.dmgResult）：render/407 在伤害行动态补
    //   「护盾抵挡 N 点」。此前只落 target.state，战报只显示掉血、看不到护盾吃掉了多少（老板实锤）。
    // 结算结果唯一真源：上限截断、实扣、扣血后血量和展示伤害由 core/225 纯函数统一计算。
    //   上限必须截在 dead 判定之前；hpAfterHit 取 applyStatChange 之前的本击落血当刻，
    //   背水等同帧受击回血由后续独立事实承担，不回写污染本次伤害结果。
    const { cappedLoss, hpLossApplied, hpAfterHit: hpAfter, dead, displayDamage } = resolveDamageSettlement({
        dmg,
        hpBonus,
        hpLossAfterShield: hpLoss,
        shieldAbsorbed,
        dmgCap: target.state._dmgCap,
        hpBefore: target.hp
    });
    applyStatChange(target, 'hp', -hpLossApplied, unit, '攻击伤害');
    if (dmgCalc.blockValue > dmg) {
        recordCombatStat(unit, target, 'damage', {
            rawAmount: dmgCalc.blockValue - dmg,
            actualAmount: 0
        });
    }
    if (dead) {
        // 不直接设 alive=false，留给 resolveDeaths 统一处理：否则 (_pendingDeath && alive) 过滤为空
        //   → DEATH 信号不发 → watchUnit 收不到重判 → 张无忌不变身。
        setPendingDeath(target, true);
        if (!target.state._deathTime) target.state._deathTime = Date.now();
    }

    if (dead && target.camp === CAMP_TYPES.ENEMY && unit.camp === CAMP_TYPES.ALLY && !target.state._tokenDropped) {
        const stage = getBattleState('currentStage') || 1;
        const baseRate = (C.TOKEN_DROP_RATES[stage] || 0) / 100;
        let dropRate = Math.min(1, baseRate);
        let guaranteedToken = false;
        let firstKillKey = null;
        // 圣火令掉率修饰由 modules 注册（core/208）：角色专属气运/必掉判定不再写死在 core
        for (const fn of getTokenDropModifiers()) {
            const mod = fn({ unit, target, stage, baseRate, A: ctx.A, B: ctx.B });
            if (!mod) continue;
            if (typeof mod.multiplier === 'number') dropRate = Math.min(1, dropRate * mod.multiplier);
            if (mod.guaranteed) guaranteedToken = true;
            if (mod.firstKillKey && !unit.state[mod.firstKillKey]) firstKillKey = mod.firstKillKey;
        }
        const firstKillToken = !!firstKillKey;
        // rng.next() 无条件消耗一次（保证同种子 RNG 序与旧版一致），判定是「必掉 OR 随机率」。
        const roll = rng.next();
        if (guaranteedToken || firstKillToken || roll < dropRate) {
            if (firstKillToken) unit.state[firstKillKey] = true;
            target.state._tokenDropped = true;
            const currentToken = getBattleState('holyToken') || 0;
            setBattleState('holyToken', currentToken + 1);
            persistValue('ming_holy_token_5v5_test', currentToken + 1);
            pushBattleEvent({ unitUid: unit.uid, eventType: 'info', payload: { text: `🔥 圣火令掉落！${unit.name} 击杀 ${target.name}，获得1枚圣火令！当前总数：${currentToken + 1}`, fastEntry: true } });
            ctx.log.push({ factType: FACT_TYPES.DROP, data: { kind: DROP_TYPES.TOKEN, killerName: unit.name, victimName: target.name, total: currentToken + 1, unitUid: unit.uid } });
        }
    }
    if (dead && target.camp === CAMP_TYPES.ENEMY && unit.camp === CAMP_TYPES.ALLY && !target.state._chestDropped) {
        const chestKillRate = C.CHEST_DROP_RATE / 100;
        if (rng.next() < chestKillRate) {
            target.state._chestDropped = true;
            let chests = loadPersistedValue('ming_chest_count', 0);
            chests++;
            persistValue('ming_chest_count', chests);
            setBattleState('chestCount', chests);
            ctx.log.push({ factType: FACT_TYPES.DROP, data: { kind: DROP_TYPES.CHEST, killerName: unit.name, victimName: target.name, total: chests, unitUid: unit.uid } });
        }
    }

    let horseReboundDeclarations = [];
    // 马阵反弹按「马所属阵营」取，不是恒取明教侧。
    //   马是 target，马阵 buff 挂在召唤它的那一队。
    const horseTeam = teamOf(target, ctx.A, ctx.B);
    const horseBuffs = (horseTeam && horseTeam._activeBuffs) || [];
    const xiaoHEnhance = query('xiaoHexEnhance', horseTeam, horseBuffs, BUFF_TYPES.HORSE_FORMATION);
    if (isHorseUnit(target) && dmg > 0 && xiaoHEnhance && hasBuff(horseBuffs, BUFF_TYPES.HORSE_FORMATION)) {
        const rebound = xiaoHEnhance.reboundDmg;
        horseReboundDeclarations.push({
            type: EFFECT_TYPES.REBOUND,
            value: rebound,
            source: target,
            target: unit,
            factType: FACT_TYPES.HORSE_REBOUND,
            factData: { unitName: unit.name, rebound, attackerUid: unit.uid, unitUid: target.uid }
        });
    }

    emitEvent(target, UNIT_EVENT_TYPES.HP_CHANGE, { hp: target.hp, maxHp: target.maxHp, alive: target.alive, atk: getStat(target, 'atk'), def: getStat(target, 'def'), _isDead: isDeadFlag(target) || false });

    let reboundEntry = null;
    let fortifyDeclarations = null;
    let allyBuffs_fortify = (teamOf(target, ctx.A, ctx.B)._activeBuffs) || [];
    // 妹永久补 fortify 反弹：团队严阵以待过期后，队里任一防战被击都反弹（不只妹自己）。
    //   原判据 query('xiaoPermanentActive', target, ...) 要求 target 自己是妹，与 applyFortifyBonus 的
    //   hasBrotherPermanent(team, ...) 不一致——「全队加防、只有妹反弹」。现统一用 hasBrotherPermanent。
    const targetTeamForFortify = teamOf(target, ctx.A, ctx.B);
    const fortifyActive = hasBuff(allyBuffs_fortify, BUFF_TYPES.FORTIFY) || hasBrotherPermanent(targetTeamForFortify, BUFF_TYPES.FORTIFY);
    if (fortifyActive && target.role === ROLE_TYPES.DEFENDER && dmg > 0) {
        // 反弹比例走配置（BUFFS.fortify.reboundRatio，现值 0.4），不再写死一半
        const fortifyRatio = requireBuffField('fortify', 'reboundRatio');
        const reboundDmg = Math.floor((atkAct - Math.floor(atkAct * (atkAct / (atkAct + defAct)))) * fortifyRatio);
        if (reboundDmg > 0) {
            // 姊判定按「防御者阵营」取，与上面 allyBuffs_fortify / 下面 hasBrotherPermanent 同口径。
            const hasSister = !!targetTeamForFortify && isSisterHexEnhanced(targetTeamForFortify);
            // 姊强化回血开关读 002 sister.fortify.healOnRebound（此前写死「有姊就回血」，配置成为死数据）
            const fortifySisterCfg = hasSister ? getSisterHexEnhance('fortify') : null;
            if (hasSister && !fortifySisterCfg) throw new Error('002-hex-enhance.json 缺 sister.fortify');
            fortifyDeclarations = [{
                type: EFFECT_TYPES.REBOUND,
                value: reboundDmg,
                source: target,
                target: unit,
                hasSister,
                factType: FACT_TYPES.FORTIFY_REBOUND,
                factData: { reboundDmg, unitName: unit.name, hasSister, attackerUid: unit.uid, unitUid: target.uid, voiceCue: getVoiceCue(target, 'rebound') }
            }];
            // 姊强化：严阵反弹时防战回复反弹伤害的 1/3（开关 = sister.fortify.healOnRebound）
            if (fortifySisterCfg && fortifySisterCfg.healOnRebound) {
                const healVal = Math.floor(reboundDmg / 3);
                if (healVal > 0) {
                    fortifyDeclarations.push({
                        type: EFFECT_TYPES.HEAL,
                        value: healVal,
                        source: target,
                        factType: FACT_TYPES.HEAL,
                        factData: { unitName: target.name, heal: healVal, hpBefore: fmtHp(target.hp), hpAfter: fmtHp(target.hp + healVal), unitUid: target.uid, maxHp: target.maxHp, stacks: 1, icon: '🛡️', label: '严阵以待回复', mode: 'plusTrail', anchorVerb: '回复' }
                    });
                }
            }
        }
    }

    return { dmg, dead, cappedLoss, hpLossApplied, shieldAbsorbed, displayDamage, hpAfterHit: hpAfter, horseReboundDeclarations, reboundEntry, bonusEntries, hpBefore, defReduction, waveTaunt, waveUnit, rawFormula, atkAct, defAct, hpBonus, fortifyDeclarations, _shield: getStateShield(target) || 0, _shieldExtra: getExtraShieldPool(target), _permShield: getStatePermShield(target) || 0, _shieldTotal: getUnitShieldTotal(target) };
}
