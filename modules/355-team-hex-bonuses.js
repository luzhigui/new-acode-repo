// modules/355-team-hex-bonuses.js — 团队海克斯增益实现（圣火令/严阵以待/摄魂/carry 加成/背水回合判定/众志成城），从 modules/351 拆出
// 预估字节数：约 19.0 KB（19456 字节）
// V1.0.2 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.0.1 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.0.1（本轮核心改动为架构迁移/拆分收口）
// V1.0.0 | 2026-12-23 从 modules/351-team-hex-effects.js 拆出团队增益函数
export const VER = 'modules/355-team-hex-bonuses.js V1.0.3';
// V1.0.3 | 2027-01-01 P0 第四批：背水一战易伤由本模块经 219 受伤倍率提供者提供给 core/231，core 不点名 lastStand
import { hasHeroFlag } from '../core/202-unit.js';
import { isXiaoZhaoBrotherUnit, isHorseUnit, isSummonUnit } from '../core/232-unit-kind.js';

import { eventBus, registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { fmtNum, pushFact } from '../infra/102-core-utils.js';
import { SIGNAL_TYPES, FACT_TYPES, BUFF_TYPES, ROLE_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { CONFIG, getGameData, getSkillParams, getBrotherHexEnhance, requireBuffField } from '../core/201-config-5v5.js';
import { getRoleBonus } from '../core/202-unit.js';
import { hasBuff, isEffectivelyAlive, hasBrotherPermanent, isBrotherHerselfWithPermanent, teamOf, isTeamHexExcluded } from '../core/203-battle-utils.js';
import { applyFortifyDef, applyHolyFlame_Normal, applyHolyFlame_Sister, applyHolyFlame_Brother, calcCarryBonus_Normal, calcCarryBonus_Sister } from './358-hex-effect-impls.js';
import { emitHpChange, applyStatChange, refreshMaxHp, query, addMod, removeModsByGroup, recordHpAudit, stealHealByHook, setHpLossHook, isSisterHexEnhanced } from '../core/214-battle-shared.js';
import { findFreePos } from '../core/205-battle-horse.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance } from '../core/248-effect-instances.js';
import { registerDamageTakenMultiplierProvider } from '../core/219-mechanic-registry.js';
// 背水一战账本（原 state._lastStandTriggered / _lastStandTakenMul / _lastStandLeechRatio）
const _lastStandOf = (u) => getEffectInstance(u, 'lastStand') || {};
const _setLastStand = (u, patch) => {
    if (getEffectInstance(u, 'lastStand')) updateEffectInstance(u, 'lastStand', patch);
    else addEffectInstance(u, 'lastStand', Object.assign({ owner: u.name, label: '背水一战', triggered: false, takenMul: 1, leechRatio: 0, rounds: 0 }, patch));
};

const C = CONFIG;

// ═══════════════════════════════════════════════════════════════
// 以下自 core/204 全量迁出的海克斯机制实现
// ═══════════════════════════════════════════════════════════════
export function applyHolyFlameBonus(unit, activeBuffs, ctx) {
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    const holyFlameBuff = activeBuffs.find(b => b.key === BUFF_TYPES.HOLY_FLAME);
    if (!holyFlameBuff) {
        // 团队圣火令过期后，小昭·妹自己续上（永久海克斯）。别删此分支：
        //   ⚠ 此处是妹妹「独享」圣火令，故意不走 hasBrotherPermanent(team, ...)；
        //   改成全队共享会让所有队友都永久续圣火令。后续别顺手收口。
        //   applyHolyFlame_Brother 曾导出后全仓零调用，导致「妹妹永久继承」只记账不生效。
        if (isXiaoZhaoBrotherUnit(unit) && query('xiaoPermanentActive', unit, activeBuffs, BUFF_TYPES.HOLY_FLAME)) {
            applyHolyFlame_Brother(unit, null, activeBuffs, ctx.log);
        }
        return;
    }
    if (ctx.hasSister && !globalThis.MING_ABLATION?.noSisterHex) applyHolyFlame_Sister(unit, null, activeBuffs, ctx.log);
    else applyHolyFlame_Normal(unit, null, activeBuffs, ctx.log);
}



export function applyFortifyBonus(unit, activeBuffs, team) {
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    // 支持分阵营：六大派持有严阵以待时同样生效
    if (unit.role !== ROLE_TYPES.DEFENDER) return;
    if (activeBuffs.some(b => b.key === BUFF_TYPES.FORTIFY)) {
        applyFortifyDef(unit);
    } else if (hasBrotherPermanent(team, BUFF_TYPES.FORTIFY)) {
        // 妹永久补 fortify：团队严阵以待过期后，防战队友共享
        applyFortifyDef(unit);
    }
}

// 摄魂：对阵方使我方每存活单位攻击力 ×(1+ratio)。
//   与严阵以待同款「每回合重挂」口径——ttl:'round' 由回合开始统一清理，故整局持续、不做回合计数器。
//   逆风补偿：被削方每比施法方多 1 个存活单位（非马），减攻比例再 -perUnitBonus；被削方人数 ≤ 施法方时保底 atkBonus。
export function applySoulDrain(unit, casterActiveBuffs, ctx) {
    const hasTeam = hasBuff(casterActiveBuffs, BUFF_TYPES.SOUL_DRAIN);
    // 妹永久摄魂：团队摄魂过期后由 preparePermanentSoulDrain 每回合随机点名
    //   1 名敌方（写 _soulDrainRounds=2），此处只认 rounds>0 才削（基础值、不吃姊增强），稳态约 2 人同时在削。
    const sdInst = getEffectInstance(unit, 'soulDrain');
    const permanentHit = !hasTeam && !!(sdInst && sdInst.rounds > 0);
    if (!hasTeam && !permanentHit) return;
    const cfg = CONFIG.BUFFS.soulDrain;
    // 姊增强接线：仅团队版生效（施法方小昭·姊存活在场 → 减攻 -30%→-45%、逆风每多 1 人 -5%→-10%，hexEnhance.soulDrain）
    const enhance = (hasTeam && ctx?.casterSide && isSisterHexEnhanced(ctx.casterSide)) ? (getSkillParams('小昭', 'hexEnhance').soulDrain || null) : null;
    const atkBase = enhance ? enhance.atkBonus : cfg.atkBonus;
    const perUnit = enhance ? enhance.perUnitBonus : cfg.perUnitBonus;
    const extra = ctx ? Math.max(0, ctx.targetAlive - ctx.casterAlive) : 0;
    const ratio = atkBase - perUnit * extra;
    addMod(unit, 'atk', { source: '摄魂', value: ratio, ttl: 'round', op: 'mul', group: 'soulDrain', kind: 'buff' });
    // 数值声明 fact（体检对照 soulDrain group，不进画面）：ratio 与 addMod 同值（随人数下探为负，契约 allowNeg 放行）
    if (ctx?.log) pushFact(ctx.log, FACT_TYPES.SOUL_DRAIN_APPLY, { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'atk', op: 'mul', ratio });
    // 降防走乘法：defRatio = (1+defBonus)×(1+perRoundBonus)^(N-1) - 1，渐近封顶（线性版会在第 19 回合归零）。
    //   词条 mul 是多条求和，故先把累计乘率算好挂单条；ttl:'round' 每回合重挂，恒 1 条不残留。
    const round = ctx?.round || 1;
    const defRatio = (1 + requireBuffField('soulDrain', 'defBonus')) * Math.pow(1 + requireBuffField('soulDrain', 'perRoundBonus'), round - 1) - 1;
    addMod(unit, 'def', { source: '摄魂', value: defRatio, ttl: 'round', op: 'mul', group: 'soulDrain' , kind: 'buff' });
    if (ctx?.log) pushFact(ctx.log, FACT_TYPES.SOUL_DRAIN_APPLY, { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'def', op: 'mul', ratio: defRatio });
}

// 妹永久摄魂：团队版在场时不启用（团队版全体削）；妹持永久摄魂时每回合按 pointChance 概率随机点名 1 名敌方
//   （非巨马、非召唤物），写 _soulDrainRounds=pointRounds。core/210 先对存量 -1 再点名，稳态约 2 人同削。
export function preparePermanentSoulDrain(casterSide, targetSide, ctx) {
    if (!casterSide || !targetSide) return;
    if (hasBuff(casterSide._activeBuffs || [], BUFF_TYPES.SOUL_DRAIN)) return;
    const hasBrother = hasBrotherPermanent(casterSide, BUFF_TYPES.SOUL_DRAIN);
    if (!hasBrother) return;
    // 妹永久摄魂点名概率 / 持续回合：唯一真源 201 brother.soulDrain（缺则炸）
    const enh = getBrotherHexEnhance('soulDrain');
    if (!enh || enh.pointChance == null || enh.pointRounds == null) {
        throw new Error('002-hex-enhance.json 缺 brother.soulDrain.pointChance/pointRounds');
    }
    if (ctx.rng.next() >= enh.pointChance) return;
    const pool = targetSide.filter(u => isEffectivelyAlive(u) && !isHorseUnit(u) && !isSummonUnit(u));
    if (!pool.length) return;
    const pick = pool[ctx.rng.nextInt(0, pool.length - 1)];
    addEffectInstance(pick, 'soulDrain', { owner: '摄魂', label: '摄魂削攻', rounds: enh.pointRounds });
}

// 受益面含拒马与狮子。副作用：拒马吃到攻加成后 atk>0，不再走「拒马休息」。
export function applyCarryBonus(unit, A, state, log) {
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    const activeBuffs = A._activeBuffs || [];
    const hasCarryActive = hasBuff(activeBuffs, BUFF_TYPES.CARRY);
    const sister = isSisterHexEnhanced(A);
    // 姊版多目标位读 002 sister.carry.targetPositions（此前硬编码 [4,5,6]，改配置不生效）
    let carryPositions = [5];
    if (sister) {
        const carryCfg = getSkillParams('小昭', 'hexEnhance').carry;
        if (!carryCfg || !Array.isArray(carryCfg.targetPositions)) {
            throw new Error('002-hex-enhance.json 缺 sister.carry.targetPositions');
        }
        carryPositions = carryCfg.targetPositions;
    }
    if (hasCarryActive && carryPositions.includes(unit.pos) && !hasHeroFlag(unit, 'isXiaoZhaoSister') && !isXiaoZhaoBrotherUnit(unit)) {
        const bonus = sister ? calcCarryBonus_Sister(unit, A) : calcCarryBonus_Normal(unit, A);
        if (bonus.atkAbs) addMod(unit, 'atk', { source: 'carry', value: bonus.atkAbs, ttl: 'round', op: 'add', group: 'carry' , kind: 'buff' });
        if (bonus.defAbs) addMod(unit, 'def', { source: 'carry', value: bonus.defAbs, ttl: 'round', op: 'add', group: 'carry' , kind: 'buff' });
        if (bonus.hpAbs) { addMod(unit, 'maxHp', { source: 'carry', value: bonus.hpAbs, ttl: 'round', op: 'add', group: 'carry' , kind: 'buff' }); refreshMaxHp(unit, null, 'carry'); }
        // unitUid：单靠显示名无法区分同名单位（如两侧各 1 只「雄鹰」）。
        pushFact(log, FACT_TYPES.CARRY_APPLY, { unitName: unit.name, unitUid: unit.uid, atk: bonus.atkAbs, def: bonus.defAbs, hp: bonus.hpAbs });
    }
}

// 背水一战（lastStand）：己方单位当前血量低于 maxHp × hpThreshold 时，攻击力 ×(1+atkBonus)。
//   与摄魂/严阵以待同款「每回合重挂」口径——ttl:'round' 每回合统一清理后再判一次，血回上去即自然失效。
//   buff 整局持有（content permanent:true → player/512 给 remaining=Infinity）。
//   姊强化接线：小昭·姊在场且有团队背水 → 阈值 50%（002 hpThreshold）+吸血 20%（leechRatio）；加攻不写=回落团队 0.1（2026-11-11 老板拍板）。
//   妹永久接线：团队背水不在场时，只要**任一队友**血量低于阈值，妹（isXiaoZhaoBrother）也吃背水加成。
//   数值声明 fact（LAST_STAND_APPLY）：op:mul 乘法词条共享乘区、无独立增量，发乘率 ratio 供体检核对。
export function applyLastStandBonus(unit, team, activeBuffs, log, opts = {}) {
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    const cfg = C.BUFFS.lastStand;
    if (!cfg || unit.maxHp <= 0) return;

    // 已经触发过，首次挂载的永久词条不会被清理，直接返回，严禁每回合重复 addMod 叠加
    if (_lastStandOf(unit).triggered) {
        return;
    }

    const teamHas = hasBuff(activeBuffs, BUFF_TYPES.LAST_STAND);
    const permOwned = isBrotherHerselfWithPermanent(unit, BUFF_TYPES.LAST_STAND);
    if (!teamHas && !permOwned) return;
    
    const enh = (teamHas && Array.isArray(team) && isSisterHexEnhanced(team))
        ? (getSkillParams('小昭', 'hexEnhance').lastStand || null) : null;
    const teamThreshold = (enh && enh.hpThreshold != null) ? enh.hpThreshold : requireBuffField('lastStand', 'hpThreshold');
    // 妹永久背水触发阈值：只在 permOwned 为真时才读 201——
    //   团队版场景（teamHas=true, permOwned=false）的普通单位不碰 201，避免 worker 无 201 环境误炸
    // b7a9784e 有意废弃 brother.lastStand.hpThreshold（002 改为空对象保留键存在）；
    //   缺键即「无独立阈值」：permLow 恒 false，纯妹永久场景由 modules/324 专属组件处理，不得抛错阻断整局。
    let permThreshold = null;
    if (permOwned) {
        const brotherLsEnh = getBrotherHexEnhance('lastStand');
        if (brotherLsEnh && brotherLsEnh.hpThreshold != null) {
            permThreshold = brotherLsEnh.hpThreshold;
        }
    }
    const teamLow = teamHas && unit.hp < unit.maxHp * teamThreshold;
    const permLow = permThreshold != null && permOwned && Array.isArray(team) && team.some(u => u.alive && u.hp < u.maxHp * permThreshold);
    
    // opts.force：断锤三式同刀代触发（2026-12-02 老板拍板「同时触发」口径）——不死触发瞬间血已被
    //   抬到锁值 36/36，过不了下面的阈值门，由 modules/337 强制代触发；数值与自然触发完全同源，
    //   _lastStandTriggered 照常落标记，后续钩子不会再发=战士加成全 battle 只吃一笔。
    if (!teamLow && !permLow && !opts.force) return;

    // 团队版不在场（纯妹永久场景）交给 modules/324 专属组件处理，避免双触发。
    //   团队版在场时走本函数老逻辑（团队版覆盖所有人，含妹）。
    if (!teamHas && permOwned) return;
    
    // 首次触发！
    const lastStandTakenMul = requireBuffField('lastStand', 'takenDmgMul');
    // 挂上易伤标记：承受伤害系数以 content 为准（原默认 1.2 已与 content 1.5 漂移，改为必填 throw）
    _setLastStand(unit, { triggered: true, takenMul: lastStandTakenMul });
    
    // 判定最终攻击加成（姐姐强化版若给定了专属数值则用姐姐的，否则走基础配置）
    const finalAtkBonus = (teamLow && enh && enh.atkBonus != null) ? enh.atkBonus : cfg.atkBonus;
    addMod(unit, 'atk', { source: '背水一战', value: finalAtkBonus, ttl: 'permanent', op: 'mul', group: 'lastStand' , kind: 'buff' });
    
    // 背水一战：防御力永久降低（用 mul 负词条，吃基础防御乘区）
    const finalDefPenalty = requireBuffField('lastStand', 'defPenalty');
    if (finalDefPenalty > 0) {
        addMod(unit, 'def', { source: '背水一战', value: -finalDefPenalty, ttl: 'permanent', op: 'mul', group: 'lastStand' , kind: 'buff' });
    }
    
    // 触发者获得一次战士加成
    const warriorBonus = getRoleBonus(ROLE_TYPES.WARRIOR);
    addMod(unit, 'atk', { source: '背水一战·战士', value: warriorBonus.atk, ttl: 'permanent', group: 'lastStandWarrior', op: 'add' , kind: 'buff' });
    addMod(unit, 'def', { source: '背水一战·战士', value: warriorBonus.def, ttl: 'permanent', group: 'lastStandWarrior', op: 'add' , kind: 'buff' });
    addMod(unit, 'maxHp', { source: '背水一战·战士', value: warriorBonus.maxHp, ttl: 'permanent', group: 'lastStandWarrior', op: 'add' , kind: 'buff' });
    refreshMaxHp(unit, null, '背水一战·战士');

    if (teamLow && enh && enh.leechRatio) {
        _setLastStand(unit, { leechRatio: enh.leechRatio });
    } else {
        _setLastStand(unit, { leechRatio: 0 });
    }

    if (log) {
        pushFact(log, FACT_TYPES.LAST_STAND_APPLY, { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'atk', op: 'mul', ratio: finalAtkBonus });
        // 载荷补齐（体检总框架 D1/D4）：def 乘率与战士三条 add 词条此前只有 addMod、无声明 fact，
        //   账本侧看不到「声明」只能看落地值。def 用 LAST_STAND_APPLY（负乘率，契约侧只认正值则自动跳过），
        //   战士三条用通用 STAT_CHANGE_APPLY（field/delta 与 addMod 入参同值）。
        if (finalDefPenalty > 0) {
            pushFact(log, FACT_TYPES.LAST_STAND_APPLY, { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'def', op: 'mul', ratio: -finalDefPenalty, group: 'lastStand' });
        }
        pushFact(log, FACT_TYPES.STAT_CHANGE_APPLY, { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'atk', delta: warriorBonus.atk, group: 'lastStandWarrior' });
        pushFact(log, FACT_TYPES.STAT_CHANGE_APPLY, { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'def', delta: warriorBonus.def, group: 'lastStandWarrior' });
        pushFact(log, FACT_TYPES.STAT_CHANGE_APPLY, { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'maxHp', delta: warriorBonus.maxHp, group: 'lastStandWarrior' });
        pushFact(log, FACT_TYPES.SKILL_ANNOUNCE, { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, skillName: '背水一战', note: `🩸 背水一战：${unit.name} 永久获得攻击+${Math.round(finalAtkBonus * 100)}%，并获得一次战士加成；自身受到伤害增加${Math.round((lastStandTakenMul - 1) * 100)}%`, line: false, floatText: '🩸背水一战！', floatUid: unit.uid });
    }
}

// 众志成城（unity）加成：按本阵营存活人数（拒马/幼狮/雄鹰/召唤物都算人）取最高达标档，攻防同乘。
//   与摄魂同款：ttl:'round' 每回合清理重挂，故整局持续、不做回合计数器；人数每回合现算。
//   数值声明 fact（UNITY_APPLY）：op:mul 乘法词条，攻/防各发一条乘率 ratio 供体检按乘率口径核对。
export function applyUnityBonus(unit, team, activeBuffs, log) {
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    if (!hasBuff(activeBuffs, BUFF_TYPES.UNITY)) return;
    const cfg = C.BUFFS.unity;
    if (!cfg || !Array.isArray(cfg.tiers)) return;
    const aliveN = team.filter(u => u.alive).length;
    let tier = null;
    for (const t of cfg.tiers) { if (aliveN >= t.count) tier = t; }
    if (!tier) return;
    addMod(unit, 'atk', { source: '众志成城', value: tier.atkBonus, ttl: 'round', op: 'mul', group: 'unity' , kind: 'buff' });
    addMod(unit, 'def', { source: '众志成城', value: tier.defBonus, ttl: 'round', op: 'mul', group: 'unity' , kind: 'buff' });
    if (log) {
        pushFact(log, FACT_TYPES.UNITY_APPLY, { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'atk', op: 'mul', ratio: tier.atkBonus });
        pushFact(log, FACT_TYPES.UNITY_APPLY, { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'def', op: 'mul', ratio: tier.defBonus });
        // announce 载荷（体检总框架 D1/D4）：与 lastStand/twDash 同口径，一半数值走 grants，
        //   规则侧不必再从两条 *_APPLY 里拼「本次众志成城到底加了多少」。
        pushFact(log, FACT_TYPES.SKILL_ANNOUNCE, {
            unitName: unit.name, unitUid: unit.uid, camp: unit.camp, skillName: '众志成城', label: 'unity',
            note: `🤝 众志成城：${unit.name} 攻 +${Math.round(tier.atkBonus * 100)}%、防 +${Math.round(tier.defBonus * 100)}%（${aliveN} 人）`,
            line: false, grants: [{ uid: unit.uid, mulAtk: tier.atkBonus, mulDef: tier.defBonus }]
        });
    }

    // 9人满员彩蛋：整局只弹一次。
    //   旧版 hasBanner 查的是 l.data.text，fact 结构里是 data.note（恒 false）；
    //   且 log 只是「当步」的 log，不是全局 → 9 人持续多回合会每回合弹一次。
    //   改全局标记，ui/715 resetBattleRuntime 每局清。不再依赖 unit.pos === 5
    //   （5 号位被击退腾空时条件不成立，会整局不触发）。
    if (aliveN >= 9 && unit.camp === CAMP_TYPES.ALLY && log) {
        if (!globalThis.__unityFullBannerShown) {
            globalThis.__unityFullBannerShown = true;
            pushFact(log, FACT_TYPES.SKILL_ANNOUNCE, {
                unitName: unit.name, unitUid: unit.uid, camp: unit.camp, skillName: '众志成城',
                note: `🤝 众志成城 · 九人满员！全队攻防达到巅峰！`,
                line: true, bannerText: '🤝 众志成城 · 九人满员！',
                // 战报条（2026-11-19 老板拍板）：主标题下加数值副标题，一眼看出满员加了多少；
                //   数值取自同一 tier（9 人档），前端不写死。bannerWar 让渲染层出战报条样式
                bannerSubtitle: `全队 攻 +${Math.round(tier.atkBonus * 100)}% · 防 +${Math.round(tier.defBonus * 100)}%（${aliveN} 人满员）`,
                bannerWar: true
            });
        }
    }
}

// P0 第四批：背水一战易伤由本模块经 219 提供给 core/231，core 不点名 lastStand
registerDamageTakenMultiplierProvider('lastStandTakenMul', (target) => {
    const ls = getEffectInstance(target, 'lastStand');
    if (ls && ls.takenMul > 1) return { label: '背水一战易伤', value: ls.takenMul };
    return null;
});
