import { isStateLinkAttack } from './218-state-keys.js';
// core/213-battle-attack-edge.js — 攻击流程·边裁与纯工具（快照 / 闪避概率 / 免疫 / 后置效果 / 死亡结算）
// 预估字节数：约 9.4 KB（约 9450 字节）
// V1.1.1 | 2026-12-29 合并 V1.0.7 与 V1.1.0：两次快照都纳入 hp<=0 未挂待死单位，避免静默漏死亡事实
// V1.1.0 | 2026-12-29 方案A：resolveDeaths 开头取完 pending 快照后 drain 里补放的奥义可能又打出待死单位——
//   drain 后重收一次快照，一并结算，避免新死者被漏掉拖到下一步
// V1.0.7 | 2026-12-29 死亡结算统一收口：hp<=0 但未挂 _pendingDeath 的单位也纳入，避免 finalizeDeaths 静默杀漏 UNIT_DEATH
export const VER = 'core/213-battle-attack-edge.js V1.1.3';
// V1.1.3 | 2027-01-02 第十九批：快照 _flyMode/_spiderFlying 改读 219 空中形态提供者（快照键名保持不变）
// V1.1.2 | 2027-01-02 第十八批：快照 _butterflyHost 改读 219 附身宿主提供者
import { hasHeroFlag } from './202-unit.js';
import { isHorseUnit, isSummonUnit } from './232-unit-kind.js';

import { eventBus, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { getDodgeRules } from './221-registry-dodge.js';
import { getEffectHandler, hasEffectHandler, validateDeclarationFields } from './217-effect-handlers.js';
import { emitEvent, killUnit, getStat } from './214-battle-shared.js';
import { fmtHp, pushFact } from '../infra/102-core-utils.js';
import { FACT_TYPES, UNIT_EVENT_TYPES, SIGNAL_TYPES, STATE_CHANGE_TYPES } from '../infra/106-battle-enums.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { isControlled, isActed, isDeadFlag, setDeadFlag, isStunnedFlag, isPendingDeath, setPendingDeath } from './218-state-keys.js';
import { getRoundFactDrainHooks, getAttachmentHostUid, getAirborneState } from './219-mechanic-registry.js';

// 综合闪避率（0~1）：规则表各源 + buff 闪避，独立相乘后取补——resolveAttackHit 内部与
//   外部「概率直读」消费者（唐文亮·同归于尽反噬，绕开「行动过不能闪避」前置时）共用此单点公式。
//   attacker 参数供规则表按攻击者特判（现有规则不区分，签名与 resolveAttackHit 内调用对齐）
export function computeDodgeChance(target, attacker, defenderBuffStats) {
    const rates = [];
    for (const ruleFn of getDodgeRules()) {
        const r = ruleFn(target, attacker) || 0;
        if (r > 0) rates.push(r);
    }
    if ((defenderBuffStats && defenderBuffStats.dodgeBonus || 0) > 0) rates.push(defenderBuffStats.dodgeBonus);
    let product = 1;
    for (const r of rates) { product *= (1 - r); }
    return 1 - product;
}

// export snapshotUnitForFact：唐文亮·同归于尽反噬的 MISS/DODGE fact 构造需要同款快照
export function snapshotUnitForFact(unit) {
    if (!unit) return null;
    const air = getAirborneState(unit);
    return {
        uid: unit.uid,
        name: unit.name,
        camp: unit.camp,
        pos: unit.pos,
        role: unit.role,
        atk: getStat(unit, 'atk'),
        def: getStat(unit, 'def'),
        hp: fmtHp(unit.hp),
        maxHp: fmtHp(unit.maxHp),
        alive: unit.alive,
        // 表现层身份标记，引擎不消费
        isZhang: hasHeroFlag(unit, 'isZhang') || false,
        isWei: hasHeroFlag(unit, 'isWei') || false,
        isHorse: isHorseUnit(unit) || false,
        rangedForm: unit.rangedForm !== false,
        nearAtkCount: unit.nearAtkCount || 0,
        state: {
            _isDead: isDeadFlag(unit) || false,
            _stunned: isStunnedFlag(unit) || false,
            _acted: isActed(unit) || false,
            _resting: unit.state?._resting || false,
            _blocked: unit.state?._blocked || false,
            _kuLianActive: unit.state?._kuLianActive || false,
            _isLinkAttack: isStateLinkAttack(unit) || false,
            _linkReason: unit.state?._linkReason || null,
            _flyMode: air.mode || null,
            _spiderFlying: air.spiderFlying,
            _butterflyHost: getAttachmentHostUid(unit) || null
        }
    };
}

// 伤害免疫边裁
export function resolveDamageImmune(declarations) {
    if (!declarations || declarations.length === 0) return null;
    const immuneDecls = declarations.filter(d => d.immune);
    if (immuneDecls.length === 0) return null;
    return immuneDecls[0];
}

// 攻击后效果结算（enemySide 2026-11-19 补传：HEAL 结算里智取抢血需全集定位张松溪与队友）
export function resolveAfterDamageEffects(declarations, unit, target, group, allySide, unitBuffs, log, enemySide = null) {
    if (!declarations || declarations.length === 0) return [];

    const executed = [];
    const typeOrder = [
        EFFECT_TYPES.BONUS_DMG,
        EFFECT_TYPES.LEECH,
        EFFECT_TYPES.HEAL,
        EFFECT_TYPES.SPLASH,
        EFFECT_TYPES.REBOUND,
        EFFECT_TYPES.STAT_CHANGE,
        EFFECT_TYPES.EXECUTE,
        EFFECT_TYPES.CLAW_CHAIN
    ];

    for (const type of typeOrder) {
        if (!hasEffectHandler(type)) continue;
        const decls = declarations.filter(d => d.type === type);
        if (decls.length === 0) continue;
        for (const decl of decls) {
            const missing = validateDeclarationFields(type, decl);
            if (missing && missing.length > 0) {
                throw new Error(`[12battle-attack-steps] ${type} 声明缺字段: ${missing.join(', ')}`);
            }
        }
        const result = getEffectHandler(type)({
            decls,
            unit,
            target,
            group,
            allySide,
            unitBuffs,
            log,
            enemySide
        });
        if (result && result.executed) executed.push(...result.executed);
    }

    const knownTypes = new Set(typeOrder);
    for (const decl of declarations) {
        if (!decl || !decl.type || !knownTypes.has(decl.type)) {
            executed.push(decl);
        }
    }

    return executed;
}

// 死亡结算边裁
export function resolveDeaths(allySide, enemySide, log) {
    const allUnits = [...allySide, ...enemySide];
let pending = allUnits.filter(u => u && u.alive && (isPendingDeath(u) || u.hp <= 0));
    if (pending.length === 0) return;
    // 2026-12-23 修：死亡行落账前先倒出实时触发类延迟 fact（背水一战等），
    //   否则同一步连击打死人时，背水提示会排在阵亡行后面（读起来像死人触发）
    if (log) for (const fn of getRoundFactDrainHooks()) fn(log);
    // 2026-12-29 方案A：drain 里补放的奥义可能又打出新的待死单位——重收一次快照一并结算
    pending = allUnits.filter(u => u && u.alive && (isPendingDeath(u) || u.hp <= 0));

    eventBus.emit(SIGNAL_TYPES.ON_BEFORE_DEATH, { units: pending, allySide, enemySide, log });

    // 支持「替死」：ON_BEFORE_DEATH 监听器可以清掉自己的 _pendingDeath 来取消本次死亡
    //   （谢逊消耗狮子替死）。pending 是发射前的快照，只清标记是取消不掉循环的，必须逐条复查。
    const died = [];
    for (const u of pending) {
        if (!isPendingDeath(u) && !(u.alive && u.hp <= 0)) continue;
        // 死亡收口统一走 killUnit（内部 ignoreCap=true：归零血不是一次受伤，不许被 _dmgCap 截在 0 以上，
        //   否则 alive=false 却 hp>0）
        // hpBefore 取 killUnit 之前的值（攻击/DOT 已把血打到 0），hpAfter 取结算后的实数
        const hpBefore = u.hp;
        killUnit(u, null, '死亡结算');
        u.alive = false;
        setDeadFlag(u, true);
        // 修字段 bug：标记时写的是 state._pendingDeath，清理时写成了顶层
        setPendingDeath(u, false);
        emitEvent(u, UNIT_EVENT_TYPES.HP_CHANGE, { hp: u.hp, maxHp: u.maxHp, alive: false, atk: getStat(u, 'atk'), def: getStat(u, 'def'), _isDead: true });
        // 死亡不再发 UNIT_REMOVE：伤口一结算就把格子从 store 摘掉，会出现「格子先空、死亡特效后到」。
        //   改为只保留 _isDead 状态 → 格子当帧就上死亡态（红底 ✕），尸体交给 player/506 的 3 秒清尸计时统一移除。
        emitStateChange(u, STATE_CHANGE_TYPES.DEATH, {}, log);
        // 死亡登记 fact（体检 231/184 归账）：resolveDeaths 是唯一真实死亡出口，此前只发信号、零日志。
        //   只加事实、不改判死/结算逻辑；render/411 注册隐藏渲染器，战报不会多出重复死亡行。
        if (Array.isArray(log)) {
            log.push({ factType: FACT_TYPES.UNIT_DEATH, data: {
                uid: u.uid, name: u.name, camp: u.camp,
                reason: '死亡结算', hpBefore, hpAfter: u.hp
            } });
            // 召唤物阵亡显式事实：此前只能从 ATTACK 的 dmgResult.dead 反推，被 DOT / 替死 / 非攻击来源打到归零时看不见
            if (isSummonUnit(u)) {
                pushFact(log, FACT_TYPES.SUMMON_DEAD, {
                    summonUid: u.uid, summonName: u.name, camp: u.camp, pos: u.pos,
                    cause: '死亡结算', hpBefore, hpAfter: u.hp
                });
            }
        }
        died.push(u);
    }

    if (died.length > 0) {
        eventBus.emit(SIGNAL_TYPES.ON_UNIT_DEATH, { deadUnits: died, allySide, enemySide, log });
    }
}

/** 是否受控（眩晕及未来任何打 cc 标签的控制状态）。转口 core/218 isControlled，保留旧名兼容。 */
export function isUnitStunned(unit) {
    return isControlled(unit);
}