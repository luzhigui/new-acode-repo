// core/258-attack-hit.js — 攻击链步骤2：未命中与闪避判定（从 core/212 拆出）
// 预估字节数：约 10.3 KB（约 10500 字节）
// V1.0.7 | 2027-01-01 P0 第三批：飞行·凌空等被攻击扣层改走 219 攻击入口钩子，核心不点名具体效果实例
// V1.0.8 | 2027-01-01 看板 #523：未命中 fact 补 linkReason（与 attack fact 同口径），体检 9027 才能区分
//   「普攻/联动/反击未命中（可触发连击）」与「连击追加那一手未命中（不再递归触发）」
// V1.0.6 | 2026-12-30 第十三批：角色私旗/关系账本迁入 core/248 效果实例
// V1.0.5 | 2026-12-29 飞行·凌空：先按当前层数算未命中，判定后再扣层（修第3层被提前扣成0失效）
// V1.0.4 | 2026-12-28 飞行·凌空：攻击入口扣目标 1 层，未命中计算传 target（core/246 读层数 +30%）
// V1.0.2 | 2026-12-25 #428 编号重复收口：由 core/248-attack-hit.js 重命名为 core/258-attack-hit.js
// V1.0.1 | 2026-12-25 #413：补登版本日志行（VER 已升，日志行漏写；逻辑零动）
// V1.0.0 | 2026-12-25 从 core/212-battle-attack-chain.js 拆出独立阶段模块，212 保留兼容转口

export const VER = 'core/258-attack-hit.js V1.0.9';
// V1.0.9 | 2027-01-02 第十九批：行动后仍可闪避改走 219 提供者，core 不再点名 alwaysDodge
import { isHorseUnit } from './232-unit-kind.js';
import { getAttackAttemptHooks, hasAlwaysDodgeProvider } from './219-mechanic-registry.js';
import { getVoiceCue } from './202-unit.js';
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
import { isControlled, isCCImmune, isActed, setActed } from './218-state-keys.js';
import { resolveDamageSettlement } from './225-damage-settlement.js';
import { getTokenDropModifiers } from './208-registry-elite.js';

const C = CONFIG;

// 步骤2：未命中+闪避判定
// ctx = { log, A, B, doubleStrikeUnitUid, state }
export function resolveAttackHit(unit, target, attackerBuffStats, defenderBuffStats, eventBus, ctx) {
    // 被攻击扣层（飞行·凌空等）：每次敌方发起攻击（命中/闪避/未命中/必中都算）消耗 1 层；
    //   本次未命中判定必须先读到当前层数，判定后再扣层（否则第 3 层会被提前扣成 0 白丢）
    const attemptHooks = (target && target.alive) ? getAttackAttemptHooks() : [];
    const consumeAttemptCharges = () => {
        for (const h of attemptHooks) {
            try { if (h.peek(target) > 0) h.consume(target); } catch (e) { /* 机制侧异常不打断攻击 */ }
        }
    };
    if (unit.state._neverMiss) {
        consumeAttemptCharges();
        return { skipped: false };
    }
    const rng = getBattleRng();
    // 未命中率算法下沉 03.getMissBreakdown（与详情弹窗同源，避免两处漂移）
    const missAllySide = (teamOf(unit, ctx.A, ctx.B) || []);
    const missEnemySide = (enemyTeamOf(unit, ctx.A, ctx.B) || []);
    const missChance = getMissBreakdown(unit, missAllySide, missEnemySide, target).total;
    consumeAttemptCharges();

    if (missChance > 0 && rng.nextInt(1,100) <= missChance) {
        const missData = {
            skipped: true,
            missFact: {
                type: 'miss',
                attacker: snapshotUnitForFact(unit),
                target: snapshotUnitForFact(target),
                linkReason: unit.state ? (unit.state._linkReason || null) : null,
                fxSnapshot: makeFXSnapshot(unit, target)
            }
        };
        setActed(unit, true);
        missData.missFact.events = flushBattleEvents();

        if (eventBus) {
            let afterMissExtraRequests = [];
            // 未命中期间的声明类 fact（连击 / 连蛛 / 性奋重试）走这里暂存：
            //   AFTER_MISS 在 MISS fact 入 log 之前广播，监听器直接 log.push 会让声明行排到「未命中！」之前。
            //   core/209 收到 pendingMissFacts 后紧跟在 MISS fact 之后落账，顺序才对。
            const pendingMissFacts = [];
            const unitOnB = resolveTargetRelation(unit, ctx.A) === 'enemy';
            const allySide = unitOnB ? ctx.B : ctx.A;
            const enemySide = unitOnB ? ctx.A : ctx.B;
            let afterMissData = { unit, target, log: ctx.log, extraRequests: afterMissExtraRequests, deferredFacts: pendingMissFacts, allySide, enemySide, A: ctx.A, B: ctx.B, state: ctx.state };
            eventBus.emit(SIGNAL_TYPES.AFTER_MISS, afterMissData);
            if (afterMissExtraRequests.length > 0) {
                missData.extraRequests = afterMissExtraRequests;
            }
            if (pendingMissFacts.length > 0) {
                missData.pendingMissFacts = pendingMissFacts;
            }
        }

        return missData;
    }

    const allyBuffs = (teamOf(target, ctx.A, ctx.B) || {})._activeBuffs || [];
    if (isControlled(target)) return { skipped: false };
    const hasCloudBody = hasBuff(allyBuffs, BUFF_TYPES.CLOUD_BODY) || isBrotherHerselfWithPermanent(target, BUFF_TYPES.CLOUD_BODY);
    // 不可闪避：攻击方带 _ignoreDodge 时整体跳过闪避判定（灭绝师太反击用，见 core/209 额外攻击循环）
    // _canAlwaysDodge 替代 isWei 硬编码：行动过仍可闪避由组件声明
    if (!unit.state._ignoreDodge && target.alive && (hasAlwaysDodgeProvider(target) || hasCloudBody || !isActed(target))) {
        let dodgeTriggered = false;
        for (const ruleFn of getDodgeRules()) {
            const rate = ruleFn(target, unit) || 0;
            if (rate > 0 && rng.nextInt(1, 100) <= rate * 100) {
                dodgeTriggered = true;
                break;
            }
        }
        if (!dodgeTriggered) {
            let buffDodge = defenderBuffStats.dodgeBonus || 0;
            if (buffDodge > 0 && rng.nextInt(1, 100) <= buffDodge * 100) {
                dodgeTriggered = true;
            }
        }
        if (dodgeTriggered) {
            target.dodgeCount++;
            emitEvent(target, UNIT_EVENT_TYPES.HP_CHANGE, { hp: target.hp, maxHp: target.maxHp, alive: target.alive, atk: getStat(target, 'atk'), def: getStat(target, 'def'), dodgeCount: target.dodgeCount });
            recordCombatStat(unit, target, 'dodge', {
                rawAmount: Math.floor(getStat(unit, 'atk')),
                actualAmount: 0
            });
            // 闪避反伤倍率：姊流云身法可覆盖（reboundRatio = 50%），否则走 CONFIG 默认
            const dodgeTeam = teamOf(target, ctx.A, ctx.B);
            const xzCloud = dodgeTeam ? query('xiaoHexEnhance', dodgeTeam, dodgeTeam._activeBuffs || [], BUFF_TYPES.CLOUD_BODY) : null;
            const rebRatio = (xzCloud && xzCloud.reboundRatio) ? xzCloud.reboundRatio : C.DODGE_REBOUND_RATIO;
            let reboundDmg = Math.floor((getStat(target, 'atk') + getStat(target, 'def')) * rebRatio);
            let unitHpBeforeRebound = unit.hp;

            const dodgeDeclarations = [];
            dodgeDeclarations.push({ type: EFFECT_TYPES.REBOUND, value: reboundDmg, factType: FACT_TYPES.DODGE_REBOUND, factData: { reboundDmg: reboundDmg, unitName: unit.name, attackerUid: unit.uid, unitUid: target.uid } });   // 2026-12-23 补 fact：不再凭空掉血
            dodgeDeclarations.push({ type: EFFECT_TYPES.STUN });

            // 闪避后追击（2026-11-13 · 青翼追魂等机制）：额外攻击请求通道，与 AFTER_MISS 的 extraRequests 同款
            const dodgeExtraRequests = [];

            // log 随载荷下发：唐文亮「冲刺后必叠回春」挂在 ON_DODGE 上（闪避分支不发 AFTER_ATTACK/AFTER_MISS），
            //   而回春叠层 + 回血必须往当步 log 里推 fact（战报行 + 飘字锚点），无 log 会静默丢公告。
            // A/B 一并传：韦一笑专属海克斯查 activeBuffs 需要阵营数组。
            eventBus.emit(SIGNAL_TYPES.ON_DODGE, {
                unit, target, reboundDmg,
                declarations: dodgeDeclarations,
                log: ctx.log,
                A: ctx.A,
                B: ctx.B,
                extraRequests: dodgeExtraRequests
            });

            const dodgeEffectResult = resolveDodgeEffects(dodgeDeclarations, unit, target, ctx.log);

            setActed(unit, true);
            emitEvent(unit, UNIT_EVENT_TYPES.HP_CHANGE, { hp: unit.hp, maxHp: unit.maxHp, alive: unit.alive, atk: getStat(unit, 'atk'), def: getStat(unit, 'def'), _stunned: dodgeEffectResult.stunned });

            const dodgeData = {
                skipped: true,
                extraRequests: dodgeExtraRequests,
                dodgeFact: {
                    type: 'dodge',
                    attacker: snapshotUnitForFact(unit),
                    dodger: snapshotUnitForFact(target),
                    reboundDmg,
                    attackerHpBefore: unitHpBeforeRebound,
                    attackerHpAfter: unit.hp,
                    attackerAlive: unit.alive,
                    attackerAtk: Math.floor(getStat(unit, 'atk')),
                    dodgerDef: Math.floor(getStat(target, 'def')),
                    dodgerHp: target.hp,
                    voiceCue: getVoiceCue(target, 'dodge'),
                    // 是否真被眩晕（_ctrlImmune 单位会是 false），渲染层据此写文案
                    stunned: dodgeEffectResult.stunned,
                    weiHeal: dodgeDeclarations.find(d => d.type === EFFECT_TYPES.WEI_HEAL)?.data || null,
                    fxSnapshot: makeFXSnapshot(target, unit)
                }
            };
            dodgeData.dodgeFact.events = flushBattleEvents();
            return dodgeData;
        }
    }
    return { skipped: false };
}
