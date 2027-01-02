// modules/350-single-buff-effects.js — 单体海克斯 buff 效果处理器（嗜血/热血/乘风/流星/惑心/青翼追魂/成昆召唤等），从 modules/331 拆出
// 预估字节数：约 27.2 KB（27210 字节）
// V1.1.5 | 2027-01-01 流星赶月溅射过滤本击进攻者，避免友军/自目标场景自伤
// V1.1.4 | 2027-01-01 第十六批：清掉无写入点的死旗 _sanDuHotBlood 读数，热血奋战只看 buff
// V1.1.3 | 2026-12-30 第十四批：小昭妹阵亡计数/热血计数/魔化谢逊禁休旗迁入 core/248 效果实例
// V1.1.2 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.1.1 | 2026-12-29 成昆反噬倒计时与快照读写改读写 xieXunBetray 效果实例
// V1.1.0 | 裸 log.push 改走 pushFact
import { isActed } from '../core/218-state-keys.js';
export const VER = 'modules/350-single-buff-effects.js V1.1.6';
// V1.1.6 | 2027-01-02 第十九批：溅射过滤改读 219 空中形态提供者，不再直读 _flyMode/_spiderFlying
import { hasHeroFlag } from '../core/202-unit.js';
import { subscribeSignal } from '../infra/101-event-bus.js';
import { isXiaoZhaoBrotherUnit, isHorseUnit } from '../core/232-unit-kind.js';

import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { eventBus, registerSettlementHook, EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { fmtNum, pushFact } from '../infra/102-core-utils.js';
import { SIGNAL_TYPES, FACT_TYPES, BUFF_TYPES, BUFF_SUBTYPES, ROLE_TYPES, CAMP_TYPES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { CONFIG, getSkillParams, requireBuffField } from '../core/201-config-5v5.js';
import { hasBuff, getUnitRow, getAdjacentPositions, isEffectivelyAlive, hasBrotherPermanent, isBrotherHerselfWithPermanent, resolveTargetRelation, isTeamHexExcluded } from '../core/203-battle-utils.js';
import { applyMindControl_Normal, applyMindControl_Sister } from './358-hex-effect-impls.js';
import { applyStatChange, query, getBattleRng, getStat, recordHpAudit, previewHeal, isSisterHexEnhanced, resolvePushOrStun } from '../core/214-battle-shared.js';
import { getEffectInstance, updateEffectInstance, removeEffectInstance, addEffectInstance } from '../core/248-effect-instances.js';
import { getAirborneState } from '../core/219-mechanic-registry.js';
const _isAirborneTarget = (u) => { const air = getAirborneState(u); return air.mode === 'butterfly' || air.mode === 'spider' || air.spiderFlying; };
// 热血奋战计数账本（原 state._hotBloodCount）
const _hotBloodOf = (u) => getEffectInstance(u, 'hotBloodCount') || { count: 0 };
const _setHotBloodCount = (u, count) => {
    if (getEffectInstance(u, 'hotBloodCount')) updateEffectInstance(u, 'hotBloodCount', { count });
    else addEffectInstance(u, 'hotBloodCount', { owner: u.name, label: '热血奋战计数', count, rounds: 0 });
};

const C = CONFIG;

// 嗜血狂刀：战士攻击吸血
export function submitBloodthirstDeclaration(data) {
    const { unit, target, allySide, enemySide, log } = data;
    const dmg = readAttackSettlement(data, '204 嗜血狂刀').dmg;
    if (!unit.alive) return;
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯（她有自己的背水掷骰吸血）
    const unitBuffs = allySide._activeBuffs || [];
    const hasSister = isSisterHexEnhanced(allySide);
    const isBrother = isXiaoZhaoBrotherUnit(unit);

    if (hasBuff(unitBuffs, BUFF_TYPES.BLOODTHIRST) && unit.role === ROLE_TYPES.WARRIOR && dmg > 0) {
        // 姊强化：吸血率翻倍（普通 80% → 强化 160%，读 content hexEnhance.bloodthirst.leechRatio）
        const enhanceBT = hasSister ? getSkillParams('小昭', 'hexEnhance').bloodthirst : null;
        const leechRatio = (enhanceBT && enhanceBT.leechRatio != null) ? enhanceBT.leechRatio : C.BUFFS.bloodthirst.leechRatio;
        // 声明量必须填原值：core/217 LEECH handler 落账时还会再走一次截脉/寒毒打折，
        //   这里若直接填 preview 值会被打两次折（50% 变 25%）；preview 只用于飘字/审计「实际落地值」
        const rawLeech = Math.floor(dmg * leechRatio);
        const leechVal = previewHeal(unit, rawLeech);
        const decl = { type: EFFECT_TYPES.LEECH, value: rawLeech, source: unit, factType: FACT_TYPES.BLOOD_THIRST_LEECH, factData: { unitName: unit.name, leechVal, isBrother, unitUid: unit.uid } };
        if (!data.declarations) data.declarations = [];
        if (leechVal > 0) {
            data.declarations.push(decl);
            // 审计账本：记进 unit._audit.hp，零游戏逻辑副作用
            recordHpAudit(unit, 'bloodthirstLeech', leechVal, '嗜血狂刀'); // 账本记实际落地值（与 factData.leechVal 同口径）
        }
        // 姊强化：移除必出双击逻辑，只保留数值翻倍（forceDoubleStrike 已从 002-hex-enhance.json 移除）
    } else if (hasBrotherPermanent(allySide, BUFF_TYPES.BLOODTHIRST) && unit.role === ROLE_TYPES.WARRIOR && dmg > 0) {
        // 同主分支：声明量填原值，preview 只用于飘字/审计
        const rawLeech = Math.floor(dmg * C.BUFFS.bloodthirst.leechRatio);
        const leechVal = previewHeal(unit, rawLeech);
        if (!data.declarations) data.declarations = [];
        if (leechVal > 0) {
            data.declarations.push({ type: EFFECT_TYPES.LEECH, value: rawLeech, source: unit, factType: FACT_TYPES.BLOOD_THIRST_LEECH, factData: { unitName: unit.name, leechVal, isBrother, unitUid: unit.uid } });
            // 审计账本（同分支 1）：记进 unit._audit.hp，零游戏逻辑副作用
            recordHpAudit(unit, 'bloodthirstLeech', leechVal, '嗜血狂刀'); // 账本记实际落地值（与 factData.leechVal 同口径）
        }
    }
}

export function registerBloodthirst(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.BLOODTHIRST,
        handler: (data) => { submitBloodthirstDeclaration(data); }
    });
}

// 热血奋战：攻击后回复已损失生命
export function submitHotBloodDeclaration(data) {
    const { unit, allySide, enemySide, log } = data;
    if (!unit.alive || unit.hp >= unit.maxHp) return;
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    const unitBuffs = allySide._activeBuffs || [];
    const hasSister = isSisterHexEnhanced(allySide);
    const isBrother = isXiaoZhaoBrotherUnit(unit);
    // 热血奋战仅在持有该 buff 或小昭·妹本人带永久热血时触发；
    //   永久版只给妹本人（12-06 收口曾误改成本队共享，队友攻击也回血，12-09 改回）；回合版仍是团队 buff，全队共享。
    // 2026-11-22 旧记录：三渡阵位 _sanDuHotBlood 旗无写入点（2027-01-01 核实）；第十六批退役，只认热血 buff
    const active = hasBuff(unitBuffs, BUFF_TYPES.HOT_BLOOD);
    const brotherActive = isBrotherHerselfWithPermanent(unit, BUFF_TYPES.HOT_BLOOD);
    if (!active && !brotherActive) return;
    const enhanceHB = hasSister ? query('xiaoHexEnhance', allySide, unitBuffs, BUFF_TYPES.HOT_BLOOD) : null;
    const leechPct = enhanceHB ? (enhanceHB.leechPct || C.BUFFS.hotBlood.leechRatio) : C.BUFFS.hotBlood.leechRatio;
    const hotBloodCount = (_hotBloodOf(unit).count || 0) + 1;
    _setHotBloodCount(unit, hotBloodCount);
    let isDouble = false;
    // 翻倍节奏统一走 critPattern（元素=周期内第几次翻倍，末位=周期长度）：
    //   姊强化读 002（[1,2,3]=全部翻倍），普通版读 001（[1,3]=每3次的第1、3次）；
    //   妹永久版本来就走普通版分支（无 enhanceHB），自动读普通节奏。
    //   两边都没配才回落固定间隔翻倍（HOT_BLOOD_CRIT_INTERVAL 旧口径）。
    const hbPattern = (enhanceHB && Array.isArray(enhanceHB.critPattern)) ? enhanceHB.critPattern
        : (Array.isArray(C.BUFFS.hotBlood.critPattern) ? C.BUFFS.hotBlood.critPattern : null);
    if (hbPattern && hbPattern.length) {
        const cycleLen = hbPattern[hbPattern.length - 1] || C.HOT_BLOOD_CRIT_INTERVAL;
        const pos = (hotBloodCount - 1) % cycleLen + 1;
        isDouble = hbPattern.includes(pos);
    } else {
        isDouble = hotBloodCount % C.HOT_BLOOD_CRIT_INTERVAL === 0;
    }
    const ratio = isDouble ? leechPct * 2 : leechPct;
    // 声明量填原值（core/217 HEAL handler 落账时再走一次截脉/寒毒打折，填 preview 会二次打折）；
    //   preview 只用于飘字/审计的实际落地值
    const rawLeech = Math.min(Math.floor((unit.maxHp - unit.hp) * ratio), unit.maxHp - unit.hp);
    const leech = previewHeal(unit, rawLeech);
    if (leech > 0) {
        if (!data.declarations) data.declarations = [];
        data.declarations.push({ type: EFFECT_TYPES.HEAL, value: rawLeech, source: unit, isDouble, factType: FACT_TYPES.HOT_BLOOD_HEAL, factData: { unitName: unit.name, leech, tag: isDouble ? '❤️‍🔥 热血奋战(翻倍)' : '❤️ 热血奋战', isBrother, unitUid: unit.uid } });
        // 审计账本：记进 unit._audit.hp，零游戏逻辑副作用
        recordHpAudit(unit, 'hotBloodHeal', leech, '热血奋战'); // 账本记实际落地值（与 factData.leech 同口径）
    }
}

export function registerHotBlood(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.HOT_BLOOD,
        handler: (data) => { submitHotBloodDeclaration(data); }
    });
}

// 背水一战·姐姐强化专属吸血（15%）
export function submitLastStandLeechDeclaration(data) {
    const { unit } = data;
    const dmg = readAttackSettlement(data, '204 背水姐姐吸血').dmg;
    if (!unit || !unit.alive || !dmg || dmg <= 0) return;
    const ratio = (getEffectInstance(unit, 'lastStand') || {}).leechRatio;
    if (!ratio) return;

    const rawLeech = Math.floor(dmg * ratio);
    const leechVal = previewHeal(unit, rawLeech);
    if (leechVal > 0) {
        if (!data.declarations) data.declarations = [];
        data.declarations.push({
            type: EFFECT_TYPES.LEECH, value: rawLeech, source: unit,
            factType: FACT_TYPES.HEAL,
            factData: { unitName: unit.name, heal: leechVal, hpBefore: unit.hp, hpAfter: unit.hp + leechVal, unitUid: unit.uid, maxHp: unit.maxHp, stacks: 1, icon: '🩸', label: '背水一战吸血', mode: 'plusTrail', anchorVerb: '吸血' }
        });
        recordHpAudit(unit, 'lastStandLeech', leechVal, '背水一战吸血');
    }
}

export function registerLastStandLeech(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.LEECH,
        handler: (data) => { submitLastStandLeechDeclaration(data); }
    });
}

// 乘风突袭：飞行单位攻击时波及同行 + 概率击退
export function submitWindAssaultDeclaration(data) {
    const { unit, target, allySide, enemySide, log } = data;
    const dmg = readAttackSettlement(data, '204 乘风突袭').dmg;
    const rng = getBattleRng();
    if (!unit.alive || !target || !target.alive) return;
    if (target.camp === unit.camp) return;
    const unitBuffs = allySide._activeBuffs || [];
    const active = hasBuff(unitBuffs, BUFF_TYPES.WIND_ASSAULT) && unit.role === ROLE_TYPES.FLYER;
    const brotherActive = unit.role === ROLE_TYPES.FLYER && hasBrotherPermanent(allySide, BUFF_TYPES.WIND_ASSAULT);
    if (!active && !brotherActive) return;
    const enhance = query('xiaoHexEnhance', allySide, unitBuffs, BUFF_TYPES.WIND_ASSAULT);
    const hitProb = enhance ? Math.floor(enhance.hitProb * 100) : Math.floor(C.BUFFS.windAssault.hitProb * 100);
    const pushProb = enhance ? Math.floor(enhance.pushProb * 100) : Math.floor(C.BUFFS.windAssault.pushProb * 100);
    const label = brotherActive ? '🕷️ 蛛风' : '🦅 乘风突袭';
    if (rng.nextInt(1, 100) <= hitProb) {
        // 姊强化不再额外加伤（改为持续 +1 回合，见 modules/329 createBuffObject）
        const row = getUnitRow(target.pos);
        const rowTargets = enemySide.filter(u => isEffectivelyAlive(u) && getUnitRow(u.pos) === row && u.uid !== target.uid && !_isAirborneTarget(u));
        if (rowTargets.length > 0) {
            const splashDmg = Math.floor(dmg);
            // 主伤被护罩全吸收时 dmg=0：0 伤害的溅射仍会触发挨打增益/流星成长等副作用，直接不声明
            if (splashDmg > 0) {
                if (!data.declarations) data.declarations = [];
                data.declarations.push({ type: EFFECT_TYPES.SPLASH, value: splashDmg, targets: rowTargets, buffType: BUFF_SUBTYPES.WIND_ASSAULT, attackerUid: unit.uid, primaryUid: target.uid, splashUids: rowTargets.map(t => t.uid), splashDmg, factType: FACT_TYPES.WIND_ASSAULT_SPLASH, factData: { label, targets: rowTargets.map(t => ({ uid: t.uid, name: t.name })), splashDmg } });
            } else if (log) {
                pushFact(log, FACT_TYPES.WIND_ASSAULT_FAIL, { label, reason: '主伤为 0，不产生溅射' });
            }
        } else {
            pushFact(log, FACT_TYPES.WIND_ASSAULT_FAIL, { label, reason: '波及无同行目标' });
        }
    } else {
        pushFact(log, FACT_TYPES.WIND_ASSAULT_FAIL, { label, reason: '波及触发失败' });
    }
    if (rng.nextInt(1, 100) <= pushProb) {
        // 击退/眩晕统一判定：7-9 号位退无可退改为眩晕（与胖远桥·年轻气盛共用 core/214）
        // 取队口径：allySide/enemySide 是「攻击方视角」的别名（allySide=攻击方自己那队），而 target.camp 是全局阵营
        //   ——必须拿 unit.camp 作参照，不能拿 CAMP_TYPES.ALLY。原写法 `target.camp === CAMP_TYPES.ALLY ? allySide : enemySide`
        //   在敌方飞行单位触发时会取到攻击方自己那队，把敌方单位换进我方格（跨阵营换位、同阵营双人同格）。
        //   同文件 submitMeteorShowerDeclaration 用的就是 `target.camp === unit.camp` 的正确写法。
        const targetTeam = resolveTargetRelation(target, allySide) === 'enemy' ? enemySide : allySide;
        resolvePushOrStun(target, targetTeam, log, label);
    } else {
        pushFact(log, FACT_TYPES.WIND_ASSAULT_FAIL, { label, reason: '击退触发失败' });
    }
    eventBus.emit(SIGNAL_TYPES.ON_POSITION_SWAP, { allySide, enemySide, log });
}

export function registerWindAssault(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.WIND_ASSAULT,
        handler: (data) => { submitWindAssaultDeclaration(data); }
    });
}

// 流星赶月：远程攻击加深 + 溅射 + 降防
export function submitMeteorShowerDeclaration(data) {
    const { unit, target, allySide, enemySide, log } = data;
    const dmg = readAttackSettlement(data, '204 流星赶月').dmg;
    if (!unit.alive || !target || !target.alive) return;
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    const unitBuffs = allySide._activeBuffs || [];
    const isBrother = isXiaoZhaoBrotherUnit(unit);
    const active = hasBuff(unitBuffs, BUFF_TYPES.METEOR_SHOWER) && unit.role === ROLE_TYPES.RANGED;
    const brotherActive = unit.role === ROLE_TYPES.RANGED && hasBrotherPermanent(allySide, BUFF_TYPES.METEOR_SHOWER);
    if (!active && !brotherActive) return;
    // 姊强化·飞箭雨：全屏真伤，与下方「主目标加伤 + 溅射 + 降防」叠加（V6.8.2 删 return：
    //   原实现直接 return 跳过整套结算，姐姐版实际只剩真伤）
    const meteorEnh = query('xiaoHexEnhance', allySide, unitBuffs, BUFF_TYPES.METEOR_SHOWER);
    if (active && meteorEnh && meteorEnh.trueDmgPct > 0) {
        const foes = (enemySide || []).filter(u => isEffectivelyAlive(u) && !isHorseUnit(u));
        if (!data.declarations) data.declarations = [];
        const rows = [];
        for (const u of foes) {
            const dmg = Math.floor(getStat(u, 'maxHp') * meteorEnh.trueDmgPct);
            if (dmg <= 0) continue;
            data.declarations.push({ type: EFFECT_TYPES.BONUS_DMG, value: dmg, target: u, label: '☄️ 飞箭雨' });
            rows.push(`${u.name} 受 ${dmg} 真伤`);
        }
        if (log) {
            eventBus.emit(FX_SIGNALS.METEOR_RAIN, { enemySide });
            pushFact(log, FACT_TYPES.SKILL_ANNOUNCE, {
                unitName: unit.name, unitUid: unit.uid, camp: unit.camp, skillName: '流星赶月·飞箭雨',
                note: `☄️ 飞箭雨！${rows.join('、')}`,
                floatText: '☄️', floatUid: unit.uid
            });
        }
    }
    const label = brotherActive ? '🦋 蝶星' : '☄️ 流星赶月';
    const bonusDmg = Math.floor(dmg * C.BUFFS.meteorShower.bonusRatio);
    const mainDefReduce = requireBuffField('meteorShower', 'mainDefReduce');
    const splashDefReduce = requireBuffField('meteorShower', 'splashDefReduce');
    if (!data.declarations) data.declarations = [];
    data.declarations.push({ type: EFFECT_TYPES.STAT_CHANGE, field: 'def', delta: -mainDefReduce, target, reason: '流星赶月', logText: null });
    data.declarations.push({ type: EFFECT_TYPES.BONUS_DMG, value: bonusDmg, target, buffType: BUFF_SUBTYPES.METEOR_BONUS, factType: FACT_TYPES.METEOR_SHOWER_MAIN, factData: { label, targetName: target.name, targetUid: target.uid, bonusDmg, defReduce: mainDefReduce } });
    const splashDmg = Math.floor(dmg * C.BUFFS.meteorShower.splashRatio);
    const adjPositions = getAdjacentPositions(target.pos);
    const splashSide = resolveTargetRelation(target, allySide) === 'enemy' ? enemySide : allySide;
    const splashTargets = splashSide.filter(u => isEffectivelyAlive(u) && adjPositions.includes(u.pos) && u.uid !== unit.uid && !_isAirborneTarget(u));
    // 0 伤害溅射不声明：主伤被护罩全吸收时 dmg=0，声明出去会白触发挨打增益/流星成长（体检 2/156 场）
    if (splashTargets.length > 0 && splashDmg > 0) {
        data.declarations.push({ type: EFFECT_TYPES.SPLASH, value: splashDmg, targets: splashTargets, buffType: BUFF_SUBTYPES.METEOR_SPLASH, attackerUid: unit.uid, primaryUid: target.uid, splashUids: splashTargets.map(st => st.uid), splashDmg, factType: FACT_TYPES.METEOR_SHOWER_SPLASH, factData: { label, targets: splashTargets.map(st => ({ uid: st.uid, name: st.name })), splashDmg, defReduce: splashDefReduce } });
        for (const st of splashTargets) {
            data.declarations.push({ type: EFFECT_TYPES.STAT_CHANGE, field: 'def', delta: -splashDefReduce, target: st, reason: '流星溅射', logText: null });
        }
    }
}

export function registerMeteorShower(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.METEOR_SHOWER,
        handler: (data) => { submitMeteorShowerDeclaration(data); }
    });
}

// 惑人心智：最前排攻击后扰乱双方换位
export function registerMindControl(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_ATTACK,
        priority: L.AFTER_ATTACK.MIND_CONTROL,
        handler: (data) => {
            const { unit, allySide, enemySide, log } = data;
            if (!unit.alive) return;
            const buffs = allySide._activeBuffs || [];
            const hasSister = isSisterHexEnhanced(allySide);
            if (hasBuff(buffs, BUFF_TYPES.MIND_CONTROL)) {
                if (hasSister) applyMindControl_Sister(unit, allySide, enemySide, log);
                else applyMindControl_Normal(unit, allySide, enemySide, log);
            }
        }
    });
}

// ═══════════════════════════════════════════════════════════════
// 以下为 2026-12-23 从 core/204-buff-system.js 迁出的声明化 buff 效果处理器（原 204 只留通用流程）。
// ═══════════════════════════════════════════════════════════════
export function registerWeiExclusive(eventBus) {
    // 效果1：命中追加已损失生命 10% 真伤
    //   优先级 LEECH + 4（44）：空档，排在斩断（WARRIOR_EXECUTE 45）之前，
    //   追加伤害落地后目标血量更低，斩杀判定更容易进阈值
    subscribeSignal(eventBus, SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, L.AFTER_DAMAGE_APPLIED.LEECH + 4, (data) => {
        const { unit, target } = data;
        const dmg = readAttackSettlement(data, '204 青翼追魂').dmg;
        // 身份定位：韦一笑专属 buff 注册
        if (!unit || !hasHeroFlag(unit, 'isWei') || !unit.alive) return;
        if (!target || !target.alive) return;
        if (!dmg || dmg <= 0) return;
        const allySide = resolveTargetRelation(unit, data.A) === 'enemy' ? data.B : data.A;
        if (!allySide || !hasBuff(allySide._activeBuffs, BUFF_TYPES.WEI_EXCLUSIVE)) return;
        const lostHp = Math.max(0, target.maxHp - target.hp);
        if (lostHp <= 0) return;
        const bonusDmg = Math.floor(lostHp * 0.15);
        if (bonusDmg <= 0) return;
        if (!data.declarations) data.declarations = [];
        data.declarations.push({
            type: EFFECT_TYPES.BONUS_DMG,
            value: bonusDmg,
            target,
            source: unit,
            label: '青翼追魂',
            // 结果类播报：必须留在攻击组尾部（render/407 默认把 SKILL_ANNOUNCE 当报幕提到组首）
            tailEntry: true,
            // 走 SKILL_ANNOUNCE 事实：战报行 + 头顶飘字同源（旧版只有 logText，没有飘字，2026-12-03 老板报）
            factType: FACT_TYPES.SKILL_ANNOUNCE,
            factData: {
                unitName: unit.name, unitUid: unit.uid, camp: unit.camp,
                skillName: '青翼追魂',
                note: `🦇 青翼追魂：${unit.name} 对 ${target.name} 追加 ${fmtNum(bonusDmg)} 点真实伤害`,
                line: true,
                floatText: `🦇-${fmtNum(bonusDmg)}`,
                floatUid: target.uid
            }
        });
    });

    // 效果2：每次闪避后追击（不限次数、不消耗行动力）
    //   counterAttack 进 LINK_REASONS → 执行期 _isLinkAttack = true，追击自身不会再触发追击
    subscribeSignal(eventBus, SIGNAL_TYPES.ON_DODGE, 50, (data) => {
        const { unit, target } = data;
        if (!target || !hasHeroFlag(target, 'isWei') || !target.alive) return;
        if (!unit || !unit.alive) return;
        const allySide = resolveTargetRelation(target, data.A) === 'enemy' ? data.B : data.A;
        if (!allySide || !hasBuff(allySide._activeBuffs, BUFF_TYPES.WEI_EXCLUSIVE)) return;
        if (!data.extraRequests) return;   // 引擎未提供通道（旧版本兼容，防御性 return）
        data.extraRequests.push({
            unit: target,
            targetUid: unit.uid,
            reason: 'counterAttack',
            actedMode: 'restore',
            actedSnapshot: isActed(target),
            priority: 13,
            infoText: `<span class="gold">🦇 青翼追魂：${target.name} 闪避后追击 ${unit.name}</span>`
        });
    });
}

// ═══════════════════════════════════════════════════════════════
// 成昆专属 · 召唤谢逊 · 反噬倒计时（2026-12-04）
//   ① ON_UNIT_ACTED：成昆每次走完一次行动（攻击/休息/被遮挡）后，记下当下生命值作为
//      「出手那一刻当前生命值」快照（_xieXunBetrayHpSnapshot）。
//   ② ROUND_SETTLED：每回合收尾递减 _xieXunBetrayRounds；归零 = 第 5 回合结束 →
//      谢逊识破成昆是坏人，直扣快照 50% 真伤。直扣走 applyStatChange，不进 processUnitAttack /
//      攻击链，故不会被护盾、乾坤大挪移、严阵反弹、幻影伪装改写。
// ═══════════════════════════════════════════════════════════════
export function registerChengKunSummon(eventBus) {
    // 成昆出手那一刻的生命快照
    subscribeSignal(eventBus, SIGNAL_TYPES.ON_UNIT_ACTED, 6, (data) => {
        const unit = data && data.unit;
        // 身份定位：成昆专属反噬分支
        if (!unit || !hasHeroFlag(unit, 'isChengKun')) return;
        const btInst = getEffectInstance(unit, 'xieXunBetray');
        if (!btInst || (btInst.rounds || 0) <= 0) return;
        updateEffectInstance(unit, 'xieXunBetray', { hpSnapshot: unit.hp });
    });

    // 5 回合倒计时 + 第 5 回合结束反噬
    subscribeSignal(eventBus, SIGNAL_TYPES.ROUND_SETTLED, 6, (data) => {
        const { A, B, log } = data || {};
        for (const team of [A, B]) {
            for (const u of (team || [])) {
                if (!u || !hasHeroFlag(u, 'isChengKun')) continue;
                const btTick = getEffectInstance(u, 'xieXunBetray');
                const rounds = (btTick && btTick.rounds) || 0;
                if (rounds <= 0) continue;
                const next = rounds - 1;
                updateEffectInstance(u, 'xieXunBetray', { rounds: next });
                if (next > 0) continue;
                const summon = (team || []).find(x => x && x.uid === btTick.summonUid) || null;
                const snapshot = btTick.hpSnapshot || u.hp;
                removeEffectInstance(u, 'xieXunBetray');
                // 谢逊已阵亡 → 没人识破，反噬不发生（2026-12-04 老板拍板；字段照清，避免残留）
                if (!summon || !summon.alive) continue;
                const dmg = Math.floor(snapshot * 0.5);
                if (!u.alive || dmg <= 0) continue;
                applyStatChange(u, 'hp', -dmg, summon, '谢逊识破', true, false, false, false, DAMAGE_TYPES.TRUE);
                if (log) pushFact(log, FACT_TYPES.SKILL_ANNOUNCE, {
                    unitName: summon ? summon.name : '谢逊',
                    unitUid: summon ? summon.uid : null,
                    camp: u.camp,
                    skillName: '谢逊识破',
                    note: `🦁 谢逊识破成昆真面目，对其造成 ${fmtNum(dmg)} 点真实伤害！`,
                    line: true,
                    floatText: `💥-${fmtNum(dmg)}`,
                    floatUid: u.uid,
                    // 谢逊反噬演出载荷（只给演出用，不改伤害）：fromUid=谢逊（狮影起点）→ toUid=成昆（命中落点）
                    xieBetrayFx: { fromUid: summon.uid, toUid: u.uid, dmg }
                });
            }
        }
    });
}
