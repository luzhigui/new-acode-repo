import { isStateLinkAttack } from './260-state-accessors.js';
// core/259-attack-group.js — 攻击链步骤5：构建攻击事实组（从 core/212 拆出）
// 预估字节数：约 8.5 KB（8659 字节）
// V1.0.2 | 2026-12-28 木桩代受「挡在…身前」名单改为按木桩当前同列存活同队队友实时生成（保留 _woodShareFor 作为本次代受替换判据），杜绝陈旧标记跨敌我串名
// V1.0.1 | 2026-12-25 #428 编号重复收口：由 core/250-attack-group.js 重命名为 core/259-attack-group.js
// V1.0.0 | 2026-12-25 从 core/212-battle-attack-chain.js 拆出独立阶段模块，212 保留兼容转口

export const VER = 'core/259-attack-group.js V1.0.2';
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

const C = CONFIG;

// 步骤5：构建攻击事实
// ctx = { log, A, B, state, doubleStrikeUnitUid }
export function buildAttackGroup(unit, target, dmgCalc, dmgResult, attackerBuffStats, defenderBuffStats, allySide, enemySide, ctx, phantomFact) {
    let { atkBase, defBase, atkAct, defAct, hpBonus, hpBefore, waveTaunt, waveUnit, raw, rawFormula, defReduction, bonusDmgTotal, bonusDmgEntries, dmgMultiplier, dmgMultiplierEntries, hpRatio } = dmgCalc;
    let { dmg, dead, reboundEntry, bonusEntries } = dmgResult;

    let hpPctBefore = Math.floor((hpBefore / target.maxHp) * 100), hpPctAfter = Math.floor((target.hp / target.maxHp) * 100);

    const pendingEntries = [];
    if (dmgCalc.pendingDefReduceFact) {
        pendingEntries.push({ factType: FACT_TYPES.BREAK_DEF, data: dmgCalc.pendingDefReduceFact });
    }
    if (unit._executeLog) {
        unit._executeLog.forEach(e => pendingEntries.push(e));
        delete unit._executeLog;
    }
    // 修饰器 fact（乾坤等）必须进 entries 才能进 log→31 拿 stageAction。
    if (Array.isArray(bonusEntries) && bonusEntries.length > 0) {
        bonusEntries.forEach(e => pendingEntries.push(e));
    }

    // 木桩代受提示（modules/340 woodenDummyShare 过滤器写入 _woodShareFor）：
    //   本次目标正是木桩且带标记 → 组首补一行「挡在 X 身前」+ 木桩头顶飘 🪵（render/407 会把 SKILL_ANNOUNCE 提到攻击头行之前）；
    //   其余情况（目标不是木桩 / 标记为空）一律清掉残留标记，避免上一次选目标残留导致下次误报。木桩被直接选中时不提示。
    let woodShareEntry = null;
    for (const u of [...((ctx && ctx.A) || []), ...((ctx && ctx.B) || [])]) {
        if (!u || !u.state || !u.state._woodShareFor) continue;
        if (u === target) {
            // 名单按当前木桩同列存活同队队友实时取（_woodShareFor 只作「本击经代受替换」标记）：
            //   避免选目标阶段旧标记/跨敌我池名字残留，把非本列队友或敌方名字写进提示。
            const myTeam = teamOf(u, (ctx && ctx.A) || null, (ctx && ctx.B) || null) || [];
            const mates = myTeam.filter(c => c && c !== u && c.alive && c.pos != null && u.pos != null && (c.pos - 1) % 3 === (u.pos - 1) % 3);
            const forNames = mates.length ? mates.map(c => c.name).join('、') : u.state._woodShareFor;
            woodShareEntry = {
                factType: FACT_TYPES.SKILL_ANNOUNCE,
                data: {
                    unitName: u.name, unitUid: u.uid, camp: u.camp,
                    skillName: '木桩代受',
                    note: `🪵 ${u.name} 挡在 ${forNames} 身前，替他承受这一击`,
                    floatText: '🪵', floatUid: u.uid
                }
            };
        }
        u.state._woodShareFor = null;   // 消费 / 清理：只在带标记这一击提示一次
    }
    if (woodShareEntry) pendingEntries.unshift(woodShareEntry);

    // 伤害行右值取「本击扣血落定当刻」（hpAfterHit），同帧回血（背水抬上限等）由独立回血行承担，
    //   否则会出现「造成 27 伤害，53 → 56」自相矛盾。
    const targetHpAfterHit = dmgResult.hpAfterHit !== undefined ? dmgResult.hpAfterHit : target.hp;
    // 攻方血量取出手前快照：buildAttackGroup 在结算后调用，直接读 unit.hp 会带上乾坤反弹等反噬扣血。
    const attackerHpBefore = (ctx && ctx.attackerHpBefore !== undefined) ? ctx.attackerHpBefore : unit.hp;
    const snap = {
        attackerPos: unit.pos,
        targetPos: target.pos,
        attackerHp: fmtHp(attackerHpBefore),
        // 实数血量（引擎真值，未取整）：attackerHp / targetHpAfter 是显示口径（≥10 取整），
        //   体检无法对账 0.x 级扣血，故另带一份实数快照。
        attackerHpReal: attackerHpBefore,
        // 2026-12-23 修：抬头攻取算伤时的 atkBase，不读打完后现面板（打中自加攻会让抬头≠公式）
        attackerAtkDisplay: atkAct,   // 2026-12-23 修：取算伤时实际攻击值（atkBase+临时加成），与公式口径同源
        attackerAtk: Math.floor(getStat(unit, 'atk')),
        attackerDef: Math.floor(getStat(unit, 'def')),
        attackerMaxHp: Math.floor(unit.maxHp),
        attackerM: unit.m,
        attackerRole: unit.role,
        attackerIsZhangNear: !!(unit.nearTaunt && !unit.rangedForm),
        attackerNearAtkCount: unit.nearAtkCount,
        isKuLianAttack: !!(unit.state && unit.state._kuLianActive === true),
        isLinkAttack: !!isStateLinkAttack(unit),
        // 被动出手原因（纯展示）：反击/跟随/随动/联动/追击——render 层徽章与飘字的依据
        linkReason: unit.state?._linkReason || null,
        targetDefDisplay: Math.floor(getStat(target, 'def')),
        targetHpAfter: fmtHp(targetHpAfterHit),
        targetHpAfterReal: targetHpAfterHit,
        targetAlive: target.alive
    };

    // 关键：attacker 和 target 改为快照对象，不再引用活体 Unit
    // 冲刺拳头「跳过默认攻击动画」是一次性标记：建组时读到即清（不清会永久跳过唐文亮后续所有攻击动画）
    const dashStrikeFx = !!(unit.state && unit.state._isDashStrikeFx);
    if (dashStrikeFx) unit.state._isDashStrikeFx = false;
    const attackFact = {
        factType: FACT_TYPES.ATTACK,
        data: {
            attacker: snapshotUnitForFact(unit),
            target: snapshotUnitForFact(target),
            dmgCalc,
            dmgResult,
            damageType: dmgCalc.damageType,
            damageSource: dmgCalc.damageSource,
            attackerBuffStats,
            defenderBuffStats,
            hpPctBefore,
            hpPctAfter,
            phantomFact,
            entries: pendingEntries,
            snap,
            isDashStrikeFx: dashStrikeFx
        },
        _events: []
    };

    return attackFact;
}
