// modules/380-xiaozhao-brother-helpers.js — 小昭·妹 结茧/孵化/档位判定辅助（从 modules/323 拆出）
// 预估字节数：约 8.0 KB（8200 字节）
export const VER = 'modules/380-xiaozhao-brother-helpers.js V1.0.4';
// V1.0.4 | 2027-01-01 第十六批：小昭妹蛛变职业账本/飞天剩余次数迁入 core/248 效果实例（xiaoSpiderLedger / spiderRemaining），提供读写助手
// V1.0.3 | 2026-12-30 第十五批：测试锁角色旗/账本迁入 core/248 效果实例并同步测试读数
// V1.0.2 | 2026-12-29 修 setSpiderEggState 局部更新覆盖已有字段隐患（已有实例只合并 patch，不再回填默认值）
// V1.0.1 | 2026-12-29 蛛卵生命周期四字段（_spiderEgg/_spiderEggRounds/_spiderEggUsed/_spiderEggHatch）迁入效果实例 spiderEggState 并导出读写助手

import { setPendingDeath } from '../core/218-state-keys.js';
import { hasHeroFlag } from '../core/202-unit.js';
import { isSummonUnit } from '../core/232-unit-kind.js';
import { applyStatChange, refreshMaxHp, addMod, removeModsByGroup, getStat } from '../core/214-battle-shared.js';
import { FACT_TYPES } from '../infra/106-battle-enums.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { pushSkillAnnounce, findAlive, requireSkillParams, emitHpChange } from './305-elite-helpers.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance } from '../core/248-effect-instances.js';
// 本体定位（只服务团队机制：蛛变/永久海克斯/死亡计数/惑心）：众志成城/永久众志补员会召出同名同旗的复制体
//   （spawnOneUnityRecruit 打 isUnityRecruit，spawnUnit 打 isSummon），排除它们，团队机制只算真本体。
//   飞天/结卵 V1.2.8 起不再走这里——register 里按 uid 给每个妹妹各建一套 FSM。
export function findBrotherBody(A) {
    if (!A) return null;
    if (A._brotherBodyUid) {
        const cached = A.find(u => u && u.uid === A._brotherBodyUid && u.alive);
        if (cached) return cached;
    }
    const body = findAlive(A, u => !!hasHeroFlag(u, 'isXiaoZhaoBrother'), u => !u.isUnityRecruit && !isSummonUnit(u));
    if (body) A._brotherBodyUid = body.uid;
    return body;
}
export function getSpiderEggState(u) { return getEffectInstance(u, 'spiderEggState') || {}; }
export function isInSpiderEgg(u) { return !!getSpiderEggState(u).inEgg; }
export function setSpiderEggState(u, patch) {
    const cur = getEffectInstance(u, 'spiderEggState');
    if (cur) addEffectInstance(u, 'spiderEggState', patch);
    else addEffectInstance(u, 'spiderEggState', Object.assign({ owner: u.name, label: '蜘蛛卵生命周期', rounds: 0, inEgg: false, used: false, hatch: false }, patch));
}
export const SPIDER_TIER_REASON = { '70': '血量即将低于70%', '40': '血量即将低于40%', 'death': '即将阵亡', hatch: '蜘蛛孵化' };
export function decideSpiderTier(unit, maxHp, hpBefore, hpAfter, fp) {
    const f = getEffectInstance(unit, 'spiderTierFlags') || {};
    if (!f.triggeredDeath && hpBefore > 0 && hpAfter <= 0) return 'death';
    if (!f.triggered40 && hpAfter <= maxHp * fp.hpThresholds[1]) return '40';
    if (!f.triggered70 && hpAfter <= maxHp * fp.hpThresholds[0]) return '70';
    return null;
}
export function markSpiderTier(unit, tier) {
    const key = tier === '70' ? 'triggered70' : tier === '40' ? 'triggered40' : tier === 'death' ? 'triggeredDeath' : null;
    if (!key) return;
    if (getEffectInstance(unit, 'spiderTierFlags')) updateEffectInstance(unit, 'spiderTierFlags', { [key]: true });
    else addEffectInstance(unit, 'spiderTierFlags', { owner: unit.name, label: '飞天档位已触发', triggered70: false, triggered40: false, triggeredDeath: false, rounds: 0, [key]: true });
}
// 卵属性词条逆算：getStat = (base+addSum)×(1+mulSum)，令结果= targetVal 反推 add 词条值（孵化时按 group 整组移除恢复）
// 小昭·妹蛛变职业账本 / 飞天剩余次数读写助手（第十六批迁入 core/248 效果实例）
export function getXiaoSpiderLedger(u) {
    const inst = getEffectInstance(u, 'xiaoSpiderLedger');
    const masteredRoles = (inst && Array.isArray(inst.masteredRoles)) ? inst.masteredRoles : [];
    const roleCounts = (inst && inst.roleCounts && typeof inst.roleCounts === 'object') ? inst.roleCounts : {};
    return { masteredRoles, roleCounts };
}
export function setXiaoSpiderLedger(u, patch) {
    if (!u || !patch) return;
    const inst = getEffectInstance(u, 'xiaoSpiderLedger');
    if (inst) updateEffectInstance(u, 'xiaoSpiderLedger', patch);
    else addEffectInstance(u, 'xiaoSpiderLedger', Object.assign({ owner: u.name, label: '蛛变职业账本', masteredRoles: [], roleCounts: {}, rounds: 0 }, patch));
}
export function getSpiderRemaining(u, fallback) {
    const inst = getEffectInstance(u, 'spiderRemaining');
    return (inst && typeof inst.count === 'number') ? inst.count : (fallback == null ? 0 : fallback);
}
export function setSpiderRemaining(u, count) {
    const n = Math.max(0, Number(count) || 0);
    const inst = getEffectInstance(u, 'spiderRemaining');
    if (inst) updateEffectInstance(u, 'spiderRemaining', { count: n });
    else addEffectInstance(u, 'spiderRemaining', { owner: u.name, label: '飞天剩余次数', count: n, rounds: 0 });
}
export function eggModValue(unit, stat, targetVal) {
    const cur = getStat(unit, stat);
    let mulSum = 0;
    for (const m of (unit._mods && unit._mods[stat]) || []) if (m.op === 'mul') mulSum += m.value;
    return (targetVal - cur) / (1 + mulSum);
}

// 结茧：毒/反伤致死不走 BEFORE_DAMAGE_APPLY、飞天接不住 → ON_BEFORE_DEATH 清 _pendingDeath
//   取消死亡，原地变 0 攻 / eggDef 防 / 妹妹最大生命 50% 血的卵（占格、不可行动、可被打碎=真死）。致死档在此落账。
export function toSpiderEgg(u, outLog) {
    const fp = requireSkillParams('小昭', 'spiderFly');
    setPendingDeath(u, false);
    markSpiderTier(u, 'death');
    setSpiderEggState(u, { inEgg: true, rounds: 0 });
    // 结茧属性增量先算局部（体检第 88 轮转交：写进 announce fact 供数值对照器 SPIDER_EGG 契约做声明侧）
    const eggAtkDelta = eggModValue(u, 'atk', 0);
    const eggDefDelta = eggModValue(u, 'def', fp.eggDef);
    // 老板拍板：卵血 = 妹妹结茧时最大生命值的 50%（原为满血；孵化时随 group 整组移除恢复）
    const eggMaxHpTarget = Math.floor(getStat(u, 'maxHp') * 0.5);
    const eggMaxHpDelta = eggModValue(u, 'maxHp', eggMaxHpTarget);
    addMod(u, 'atk', { source: '蜘蛛卵', value: eggAtkDelta, ttl: 'permanent', group: 'spiderEgg', op: 'add', kind: 'mechanic' });
    addMod(u, 'def', { source: '蜘蛛卵', value: eggDefDelta, ttl: 'permanent', group: 'spiderEgg', op: 'add' , kind: 'mechanic' });
    if (u.hp < u.maxHp) applyStatChange(u, 'hp', u.maxHp - u.hp, null, '蜘蛛结茧', false, false);
    addMod(u, 'maxHp', { source: '蜘蛛卵', value: eggMaxHpDelta, ttl: 'permanent', group: 'spiderEgg', op: 'add' , kind: 'mechanic' });
    refreshMaxHp(u, null, '蜘蛛结茧');
    emitHpChange(u, { _effects: u.state._effects });
    pushSkillAnnounce(outLog, u, '蜘蛛卵', `🥚 ${u.name} 原地结茧：0 攻 / ${fp.eggDef} 防 / ${fmtNum(eggMaxHpTarget)} 血（最大生命 50%），不可行动（打碎即死）`, { floatText: '🥚', floatUid: u.uid, eggAtkDelta, eggDefDelta });
}

// 孵化：卵挺过「本回合+下回合」两个回合末 → 保留 eggHatchHpRatio 血、攻防恢复死亡前、
//   三档全作废（再死=真死），直接飞天 → 落地蛛袭（spiderReturn 自带随机目标；_spiderEggHatch 跳过落地回血）
export function hatchSpiderEgg(u, outLog, fsm) {
    const fp = requireSkillParams('小昭', 'spiderFly');
    setSpiderRemaining(u, 0);
    if (getEffectInstance(u, 'spiderTierFlags')) updateEffectInstance(u, 'spiderTierFlags', { triggered70: true, triggered40: true, triggeredDeath: true });
    else addEffectInstance(u, 'spiderTierFlags', { owner: u.name, label: '飞天档位已触发', triggered70: true, triggered40: true, triggeredDeath: true, rounds: 0 });
    setSpiderEggState(u, { inEgg: false, used: true, hatch: true });
    removeModsByGroup(u, 'spiderEgg');
    refreshMaxHp(u, null, '蜘蛛孵化');
    const targetHp = Math.floor(u.maxHp * fp.eggHatchHpRatio);
    if (u.hp > targetHp) applyStatChange(u, 'hp', -(u.hp - targetHp), null, '蜘蛛孵化', false);
    emitHpChange(u, { _effects: u.state._effects });
    pushSkillAnnounce(outLog, u, '蜘蛛孵化', `🕷️ ${u.name} 破茧孵化：保留 ${Math.round(fp.eggHatchHpRatio * 100)}% 血、攻防恢复，直接飞天！`, { floatText: '🕷️', floatUid: u.uid });
    if (fsm && fsm.is('normal')) {
        const flyData = { tier: 'hatch', reason: SPIDER_TIER_REASON.hatch, incomingDmg: 0, log: outLog };
        fsm.transition('flying', flyData);
        if (flyData._flyFactData) outLog.push({ factType: FACT_TYPES.SPIDER_FLY, data: flyData._flyFactData });
        if (fsm.is('flying')) fsm.transition('descending', { log: outLog });
        if (fsm.is('descending')) fsm.transition('normal');
    }
}

