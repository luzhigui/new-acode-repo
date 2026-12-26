// modules/323-elite-mingjiao-xiaozhao-brother.js — 明教精英「小昭·妹」：组件工厂 + 蛛变/蜘蛛卵全套 + 死亡计数自注册
// 预估字节数：约 28.8 KB（29502 字节）
import { setActed, isPendingDeath, setPendingDeath } from '../core/218-state-keys.js';
export const VER = 'modules/323-elite-mingjiao-xiaozhao-brother.js V1.3.5';
import { hasHeroFlag } from '../core/202-unit.js';
import { subscribeSignal } from '../infra/101-event-bus.js';
import { createUnitFsm } from '../core/202-unit.js';

import { registerEnergyUlt } from './373-energy-ult.js';
import { isXiaoZhaoBrotherUnit, isHorseUnit, isSummonUnit } from '../core/232-unit-kind.js';
import { CONFIG, getBrotherHexEnhance } from '../core/201-config-5v5.js';
import { hasBuff } from '../core/203-battle-utils.js';
import { spawnHorse } from '../core/205-battle-horse.js';
import { spawnOneUnityRecruit } from './353-team-hex-summons.js';
import { spiderTransform, spiderReturn } from '../modules/302-elite-skills.js';
import { emitEvent, applyStatChange, refreshMaxHp, getBattleRng, addMod, removeModsByGroup, getStat } from '../core/214-battle-shared.js';
import { eventBus, EXECUTION_LAYER as L, registerSettlementHook } from '../infra/101-event-bus.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { FACT_TYPES, BUFF_TYPES, UNIT_EVENT_TYPES, CAMP_TYPES, SIGNAL_TYPES, STATE_CHANGE_TYPES, STATE_TRANSITION_TYPES } from '../infra/106-battle-enums.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { pushSkillAnnounce, findAlive, requireSkillParams, emitHpChange } from './305-elite-helpers.js';
// 本体定位（只服务团队机制：蛛变/永久海克斯/死亡计数/惑心）：众志成城/永久众志补员会召出同名同旗的复制体
//   （spawnOneUnityRecruit 打 isUnityRecruit，spawnUnit 打 isSummon），排除它们，团队机制只算真本体。
//   飞天/结卵 V1.2.8 起不再走这里——register 里按 uid 给每个妹妹各建一套 FSM。
function findBrotherBody(A) {
    if (!A) return null;
    if (A._brotherBodyUid) {
        const cached = A.find(u => u && u.uid === A._brotherBodyUid && u.alive);
        if (cached) return cached;
    }
    const body = findAlive(A, u => !!hasHeroFlag(u, 'isXiaoZhaoBrother'), u => !u.isUnityRecruit && !isSummonUnit(u));
    if (body) A._brotherBodyUid = body.uid;
    return body;
}
const SPIDER_TIER_REASON = { '70': '血量即将低于70%', '40': '血量即将低于40%', 'death': '即将阵亡', hatch: '蜘蛛孵化' };
function decideSpiderTier(state, maxHp, hpBefore, hpAfter, fp) {
    if (!state._spiderTriggeredDeath && hpBefore > 0 && hpAfter <= 0) return 'death';
    if (!state._spiderTriggered40 && hpAfter <= maxHp * fp.hpThresholds[1]) return '40';
    if (!state._spiderTriggered70 && hpAfter <= maxHp * fp.hpThresholds[0]) return '70';
    return null;
}
function markSpiderTier(state, tier) {
    if (tier === '70') state._spiderTriggered70 = true;
    else if (tier === '40') state._spiderTriggered40 = true;
    else if (tier === 'death') state._spiderTriggeredDeath = true;
}
// 卵属性词条逆算：getStat = (base+addSum)×(1+mulSum)，令结果= targetVal 反推 add 词条值（孵化时按 group 整组移除恢复）
function eggModValue(unit, stat, targetVal) {
    const cur = getStat(unit, stat);
    let mulSum = 0;
    for (const m of (unit._mods && unit._mods[stat]) || []) if (m.op === 'mul') mulSum += m.value;
    return (targetVal - cur) / (1 + mulSum);
}

// 结茧：毒/反伤致死不走 BEFORE_DAMAGE_APPLY、飞天接不住 → ON_BEFORE_DEATH 清 _pendingDeath
//   取消死亡，原地变 0 攻 / eggDef 防 / 妹妹最大生命 50% 血的卵（占格、不可行动、可被打碎=真死）。致死档在此落账。
function toSpiderEgg(u, outLog) {
    const fp = requireSkillParams('小昭', 'spiderFly');
    setPendingDeath(u, false);
    Object.assign(u.state, { _spiderEgg: true, _spiderEggRounds: 0, _spiderTriggeredDeath: true });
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
    emitHpChange(u);
    pushSkillAnnounce(outLog, u, '蜘蛛卵', `🥚 ${u.name} 原地结茧：0 攻 / ${fp.eggDef} 防 / ${fmtNum(eggMaxHpTarget)} 血（最大生命 50%），不可行动（打碎即死）`, { floatText: '🥚', floatUid: u.uid, eggAtkDelta, eggDefDelta });
}

// 孵化：卵挺过「本回合+下回合」两个回合末 → 保留 eggHatchHpRatio 血、攻防恢复死亡前、
//   三档全作废（再死=真死），直接飞天 → 落地蛛袭（spiderReturn 自带随机目标；_spiderEggHatch 跳过落地回血）
function hatchSpiderEgg(u, outLog) {
    const fp = requireSkillParams('小昭', 'spiderFly');
    Object.assign(u.state, {
        _spiderEgg: false, _spiderEggUsed: true, _spiderEggHatch: true, _spiderRemaining: 0,
        _spiderTriggered70: true, _spiderTriggered40: true, _spiderTriggeredDeath: true
    });
    removeModsByGroup(u, 'spiderEgg');
    refreshMaxHp(u, null, '蜘蛛孵化');
    const targetHp = Math.floor(u.maxHp * fp.eggHatchHpRatio);
    if (u.hp > targetHp) applyStatChange(u, 'hp', -(u.hp - targetHp), null, '蜘蛛孵化', false);
    emitHpChange(u);
    pushSkillAnnounce(outLog, u, '蜘蛛孵化', `🕷️ ${u.name} 破茧孵化：保留 ${Math.round(fp.eggHatchHpRatio * 100)}% 血、攻防恢复，直接飞天！`, { floatText: '🕷️', floatUid: u.uid });
    const fsm = u._fsm;
    if (fsm && fsm.is('normal')) {
        const flyData = { tier: 'hatch', reason: SPIDER_TIER_REASON.hatch, incomingDmg: 0, log: outLog };
        fsm.transition('flying', flyData);
        if (flyData._flyFactData) outLog.push({ factType: FACT_TYPES.SPIDER_FLY, data: flyData._flyFactData });
        if (fsm.is('flying')) fsm.transition('descending', { log: outLog });
        if (fsm.is('descending')) fsm.transition('normal');
    }
}

// 小昭·妹
export function createXiaoZhaoBrotherComponent() {
    return {
        name: '小昭·妹',
        _buildFsm(brother, A, B, log) {
            const comp = this;
            const states = {
                normal: {
                    onEnter() {},
                    onExit() {}
                },
                transforming: {
                    onEnter() {
                        spiderTransform(brother, log);
                    },
                    onExit() {}
                },
                flying: {
                    onEnter(data) {
                        const currentLog = (data && data.log) ? data.log : log;
                        const incomingDmg = data ? data.incomingDmg : 0;
                        // 飞天次数上限唯一来源：内容表 小昭.spiderFly.params（core/218 state 默认值只是镜像）
                        const flyParams = requireSkillParams('小昭', 'spiderFly');
                        // 档位消费：档位由 decideSpiderTier 在触发点算好随 data.tier 带入，这里只落账；
                        //   hatch（蜘蛛孵化）不占档——孵化时三档已全作废
                        const tier = (data && data.tier) || 'death';
                        const reason = (data && data.reason) || SPIDER_TIER_REASON[tier];
                        markSpiderTier(brother.state, tier);
                        // 落地回血档位：记下本次飞天档，spiderReturn 依此选 landHealRatio / landHealRatioDeath
                        brother.state._spiderLandTier = tier;
                        const esRemaining = brother.state._spiderRemaining;
                        Object.assign(brother.state, { _spiderRemaining: Math.max(0, (esRemaining ?? flyParams.maxTriggers) - 1) });
                        Object.assign(brother.state, { _spiderFlying: true, _flyMode: 'spider' });
                        setActed(brother, true);
                        emitEvent(brother, UNIT_EVENT_TYPES.HP_CHANGE, { hp:brother.hp, maxHp:brother.maxHp, alive:brother.alive, atk:brother.atk, def:brother.def, _flyMode:'spider', _spiderFlying:true });
                        emitStateChange(brother, STATE_CHANGE_TYPES.FLYING, { reason, incomingDmg }, currentLog);
                        // 飞天事实随 transition data 携带（不落 unit），由免疫声明/log 消费
                        data._flyFactData = { unitName: brother.name, spiderUid: brother.uid, reason, incomingDmg, remaining: brother.state._spiderRemaining };
                    },
                    onExit() {
                        Object.assign(brother.state, { _spiderFlying: false, _flyMode: null });
                        setActed(brother, false);
                    }
                },
                descending: {
                    onEnter(data) {
                        spiderReturn(brother, A, B, (data && data.log) ? data.log : log);
                    },
                    onExit() {}
                }
            };
            // V1.3.1：删掉不可达的 dead 相位（转移表无任何边指向它、全仓也无 transition('dead') ⇒
            //   fsm.is('dead') 恒 false 是静默死分支；死亡剔除走 !u.alive 判定）。相位表见 elite-fsm-template-guard。
            const fsm = createUnitFsm(brother, states, 'normal', {
                normal: ['flying', 'transforming'],
                transforming: ['normal'],
                flying: ['descending'],
                descending: ['normal']
            });
            return fsm;
        },
        register(eventBus, A, B, log) {
            // 每回合只认首次注册；首次注册时把本回合所有妹妹（本体+召唤体）的 FSM 一次建齐，
            //   之后工厂循环对同名复制体的重复 register 直接跳过，不会互相覆盖 _fsm。
            if (this._registered) return;
            this._registered = true;
            const brother = findBrotherBody(A);
            for (const u of A) {
                if (u && u.alive && isXiaoZhaoBrotherUnit(u)) u._fsm = this._buildFsm(u, A, B, log);
            }
            // 蛛化飞天免疫：落点判据三档（顺延见 decideSpiderTier 注释），免疫本次伤害
            function submitSpiderFlyDeclaration(data) {
                const u = data.target;
                if (!u || !isXiaoZhaoBrotherUnit(u) || !data.A) return;
                // 妹永久背水触发后本局永久禁飞天（modules/324 置 _noFlyNoEgg）
                if (u.state._noFlyNoEgg) return;
                const ufsm = u._fsm;
                if (!ufsm || ufsm.is('flying')) return;
                if (u.state._spiderEgg) return;
                const fp = requireSkillParams('小昭', 'spiderFly');
                const hpAfter = Math.max(0, u.hp - (data.dmg || 0));
                const tier = decideSpiderTier(u.state, u.maxHp, u.hp, hpAfter, fp);
                if (tier) {
                    if (!data.declarations) data.declarations = [];
                    const flyData = { tier, reason: SPIDER_TIER_REASON[tier], incomingDmg: data.dmg, log: data.log || log };
                    ufsm.transition('flying', flyData);
                    data.declarations.push({ immune: true, absorb: 'immune', flyData: flyData._flyFactData || null, reason: flyData._flyFactData ? null : '🕷️ 飞天：免疫本次伤害' });
                }
            }
            subscribeSignal(eventBus, SIGNAL_TYPES.BEFORE_DAMAGE_APPLY, L.BEFORE_DAMAGE_APPLY.SPIDER_IMMUNE, (data) => {
                submitSpiderFlyDeclaration(data);
            });
            // 飞天/蜘蛛卵状态跳过行动（卵不可行动，老板定稿）：按单位各自的 FSM 判，各跳各的
            function submitSpiderSkipDeclaration(data) {
                const u = data.unit;
                if (!u || !isXiaoZhaoBrotherUnit(u) || !u.alive) return;
                const ufsm = u._fsm;
                if ((ufsm && ufsm.is('flying')) || u.state._spiderEgg) {
                    data.declaration.skip = true;
                }
            }
            // 永久惑心：小昭·妹在场时敌方攻击 15% 概率误伤
            function submitSpiderMindControlDeclaration(data) {
                if (data.unit.camp !== CAMP_TYPES.ENEMY) return;
                if (!brother || !brother.alive || !brother.state._permanentBuffs || !brother.state._permanentBuffs.some(b => b.key === BUFF_TYPES.MIND_CONTROL)) return;
                if (hasBuff(data.enemySide._activeBuffs, BUFF_TYPES.MIND_CONTROL)) return;
                // 妹永久惑心误伤概率：读 201 brother.mindControl.hitChance，缺则回落 CONFIG
                const mcEnh = getBrotherHexEnhance('mindControl');
                if (!mcEnh || mcEnh.hitChance == null) throw new Error('002-hex-enhance.json 缺 brother.mindControl.hitChance');
                if (getBattleRng().next() < mcEnh.hitChance) {
                    const fakeTarget = data.allySide.find(u => u.alive && !isHorseUnit(u) && u.uid !== data.unit.uid);
                    if (fakeTarget) {
                        data.declaration.targetResult = fakeTarget;
                        if (data.unit.state) data.unit.state._charmedBy = brother.uid;   // 魅惑施加者：蛛舞迷心，关系按施加者算
                        // deceiver 用本人名；sourceSkill 是渲染/归因的来源词（蛛舞迷心），
                        //   deceiverIsSpider 保留给旧消费方（tests/phantom-confuse-brother-case 按它分分支）。
                        data.declaration.phantomFact = { factType: FACT_TYPES.PHANTOM_CONFUSE, data: { unitName: data.unit.name, deceiver: brother.name, deceiverIsSpider: true, targetName: fakeTarget.name, sourceSkill: '蛛舞迷心' } };
                    }
                }
            }
            // 蛛落：回合结束从天而降并攻击（每个在飞的妹妹各落各的，召唤体同样参与）
            function submitSpiderDescendDeclaration(data) {
                for (const u of A) {
                    if (!u || !u.alive || !isXiaoZhaoBrotherUnit(u) || !u.state._spiderFlying) continue;
                    if (!u._fsm || !u._fsm.is('flying')) continue;
                    if (!data.declarations) data.declarations = [];
                    data.declarations.push({ type: STATE_TRANSITION_TYPES.SPIDER_DESCEND, unit: u, A, B, log: data.log });
                }
            }
            // 蛛变：每回合随机变职业并结算永久海克斯（蜘蛛卵期间冻结：不蛛变不召唤）
            function submitSpiderTransformDeclaration(data) {
                const { A, B, log } = data;
                const bro = findBrotherBody(A);
                if (!bro) return;
                // 结茧冻结也要滚动/掷骰（回合对齐不断档）：死亡桶 r2←r1←cur←0；
                //   妹永久圣火令按全局同口径掷 atkCols 列 + defRows 行（modules/358 _Brother 读此命中判）
                const dd = bro.state._xiaoCarryDeaths || { cur: 0, r1: 0, r2: 0 };
                Object.assign(bro.state, { _xiaoCarryDeaths: { cur: 0, r1: dd.cur, r2: dd.r1 } });
                if (bro.state._permanentBuffs?.some(b => b.key === BUFF_TYPES.HOLY_FLAME)) {
                    const hf = CONFIG.BUFFS.holyFlame;
                    const rng = getBattleRng();
                    const cols = [];
                    while (cols.length < hf.atkCols) { const c = rng.nextInt(1, 3); if (!cols.includes(c)) cols.push(c); }
                    const rows = [];
                    while (rows.length < hf.defRows) { const r = rng.nextInt(1, 3); if (!rows.includes(r)) rows.push(r); }
                    Object.assign(bro.state, { _xiaoHolyFlame: { cols: cols.sort((x, y) => x - y), rows: rows.sort((x, y) => x - y) } });
                }
                if (bro.state._spiderEgg) return;
                // 妹永久众志的召唤已挪到 core/204 的 spawnBrotherPermanentUnityRecruit（prepareRoundSpawns 阶段），
                //   早于工厂循环，召出来的单位当回合就能挂上精英技能（原在此处 ON_ROUND_START 会当回合白板）。
                if (bro._fsm && bro._fsm.is('normal')) bro._fsm.transition('transforming');
                if (bro._fsm && bro._fsm.is('transforming')) bro._fsm.transition('normal');
                if (bro.state._spiderTriggeredHit === undefined) Object.assign(bro.state, { _spiderTriggeredHit: false });
                if (bro.state._spiderTriggered70 === undefined) Object.assign(bro.state, { _spiderTriggered70: false });
                if (bro.state._spiderTriggered40 === undefined) Object.assign(bro.state, { _spiderTriggered40: false });
                const teamHasHorse = hasBuff(A._activeBuffs, BUFF_TYPES.HORSE_FORMATION);
                const hasPermanent = bro.state._permanentBuffs?.some(b => b.key === BUFF_TYPES.HORSE_FORMATION);
                if (!teamHasHorse && hasPermanent) {
                    // 妹永久巨马阵概率：读 content/002-hex-enhance.json brother.horseFormation.spawnChance
                    const hmEnh = getBrotherHexEnhance('horseFormation');
                    if (!hmEnh || hmEnh.spawnChance == null) throw new Error('002-hex-enhance.json 缺 brother.horseFormation.spawnChance');
                    if (getBattleRng().next() < hmEnh.spawnChance) {
                        const xzHorse = spawnHorse(A, log, B, true);
                        if (xzHorse) {
                            log.push({ factType: FACT_TYPES.XIAO_ZHAO_HORSE, data: { pos: xzHorse.pos, horseUid: xzHorse.uid } });
                        }
                    }
                }
                const hasTeamCarry = hasBuff(A._activeBuffs, BUFF_TYPES.CARRY);
                // 永久 carry 改「每回合刷新一轮」（老板拍板）：不再一次性常驻 +3/+4/+20——
                //   层数 = 1 + 1×(上回合己方阵亡数) + 0.5×(上上回合阵亡数)（系数以 002-hex-enhance.json 为准，
                //   layersBase=1 / layersPerR1=1 / layersPerR2=0.5），每层调用精通参数
                //   （小昭.mastery 的 atkPer/defPer/hpPer，不写死）。ttl:'round' 由回合开始清理、此处重挂
                //   （清理先于蛛变声明，无空窗）。原 V7.0.3 carryApplied 去重门控作废——无限叠加是
                //   permanent 挂法特有问题，round 挂法天然消除。
                if (!hasTeamCarry && bro.state._permanentBuffs?.some(b => b.key === BUFF_TYPES.CARRY)) {
                    const d = bro.state._xiaoCarryDeaths;
                    const carryEnh = getBrotherHexEnhance('carry');
                    if (!carryEnh || carryEnh.layersBase == null || carryEnh.layersPerR1 == null || carryEnh.layersPerR2 == null) {
                        throw new Error('002-hex-enhance.json 缺 brother.carry.layersBase/layersPerR1/layersPerR2');
                    }
                    const layers = carryEnh.layersBase
                        + carryEnh.layersPerR1 * d.r1
                        + carryEnh.layersPerR2 * d.r2;
                    const per = requireSkillParams('小昭', 'mastery');
                    addMod(bro, 'atk', { source: '小昭·妹永久carry', value: per.atkPer * layers, ttl: 'round', group: 'xiaoZhaoCarry', op: 'add' , kind: 'buff' });
                    addMod(bro, 'def', { source: '小昭·妹永久carry', value: per.defPer * layers, ttl: 'round', group: 'xiaoZhaoCarry', op: 'add' , kind: 'buff' });
                    addMod(bro, 'maxHp', { source: '小昭·妹永久carry', value: per.hpPer * layers, ttl: 'round', group: 'xiaoZhaoCarry', op: 'add' , kind: 'buff' });
                    refreshMaxHp(bro, null, '小昭·妹永久carry');
                    log.push({ factType: FACT_TYPES.XIAO_ZHAO_CARRY_APPLY, data: { unitName: bro.name, unitUid: bro.uid, camp: bro.camp, layers, atk: per.atkPer * layers, def: per.defPer * layers, maxHp: per.hpPer * layers } });
                }
            }
            // 永久双击：小昭·妹 永远获得 80% 概率额外攻击一次（不限每回合次数；连击追加的那一手不递归）
            function submitXiaoZhaoDoubleStrikeDeclaration(data) {
                const { unit, target, log } = data;
                if (!isXiaoZhaoBrotherUnit(unit) || !unit.alive) return;
                if (unit.state._linkReason === 'xiaoZhaoDoubleMiss' || unit.state._linkReason === 'doubleStrike') return;
                // 团队版概率连击在场时由 core/203 registerDoubleStrike 统一处理，
                //   永久版不另掷（否则团队版掷失败后永久版还会再掷 = 妹有两次机会）
                if (hasBuff(A._activeBuffs, BUFF_TYPES.DOUBLE_STRIKE)) return;
                // 永久双击必须真拥有该海克斯：本局没选过 = 没有这个永久能力。
                //   原版漏了这条，妹无条件 80% 双击（纯增益，拉高明教胜率）
                const owned = Array.isArray(unit.state._permanentBuffs)
                    && unit.state._permanentBuffs.some(b => b.key === BUFF_TYPES.DOUBLE_STRIKE);
                if (!owned) return;
                const dsEnh = getBrotherHexEnhance('doubleStrike');
                if (!dsEnh || dsEnh.chance == null) throw new Error('002-hex-enhance.json 缺 brother.doubleStrike.chance');
                if (getBattleRng().nextInt(1, 100) <= Math.round(dsEnh.chance * 100)) {
                    // AFTER_MISS 期间走 deferredFacts 暂存：AFTER_MISS 在 MISS fact 入 log 之前广播，
                    //   直接 log.push 会让「连蛛」声明排到未命中之前（顺序错）。core/209 收到后紧跟 MISS 落账。
                    //   AFTER_ATTACK 期间没有该字段，直接进 log（原行为）
                    const sink = Array.isArray(data.deferredFacts) ? data.deferredFacts : log;
                    sink.push({ factType: FACT_TYPES.SPIDER_DOUBLE_STRIKE, data: {} });
                    if (!data.extraRequests) data.extraRequests = [];
                    data.extraRequests.push({
                        unit,
                        // 同 doubleStrike：原目标同击致死后 alive 仍 true，须连 _pendingDeath 一起判，
                        //   否则把待死 uid 锁给第二次攻击 → 白跳；
                        //   另加 camp 检查：目标若是队友（惑心误伤等）不锁，走正常选敌
                        targetUid: (target && target.alive && !isPendingDeath(target) && target.camp !== unit.camp) ? target.uid : null,
                        reason: 'xiaoZhaoDoubleMiss',
                        actedMode: 'allow',
                        priority: 30
                    });
                }
            }
            subscribeSignal(eventBus, SIGNAL_TYPES.BEFORE_ACTION_SELECT, L.BEFORE_ACTION.SPIDER_SKIP, (data) => {
                submitSpiderSkipDeclaration(data);
            });
            subscribeSignal(eventBus, SIGNAL_TYPES.BEFORE_SELECT_TARGET, L.BEFORE_SELECT_TARGET.PERMANENT_MIND_CONTROL, (data) => {
                submitSpiderMindControlDeclaration(data);
            });
            subscribeSignal(eventBus, SIGNAL_TYPES.ON_ROUND_END, L.ROUND_END.SPIDER_RETURN, (data) => {
                submitSpiderDescendDeclaration(data);
            });
            // 蜘蛛卵：毒/反伤致死 → 结茧续命。正常攻击致死走致死档飞天、到不了这里；
            //   打碎的卵（_spiderEgg）/ 本局结过茧（_spiderEggUsed）/ 致死档已花（_spiderTriggeredDeath）= 真死
            subscribeSignal(eventBus, SIGNAL_TYPES.ON_BEFORE_DEATH, L.ON_BEFORE_DEATH.SPIDER_EGG, (data) => {
                for (const u of data.units) {
                    if (!isXiaoZhaoBrotherUnit(u) || !u.alive) continue;
                    // 召唤体与本体同权：各自结各自的卵（V1.2.8 起不再跳过 isUnityRecruit/isSummon）
                    // 妹永久背水触发后本局永久禁变卵（modules/324 置 _noFlyNoEgg）
                    if (u.state._noFlyNoEgg) continue;
                    if (u.state._spiderEgg || u.state._spiderEggUsed || u.state._spiderTriggeredDeath) continue;
                    toSpiderEgg(u, data.log);
                }
            });
            // 卵计时：ON_ROUND_END 在 core/210 L459 是「每个单位行动完就发一次」（forced:false），
            //   原先照收会同一回合内凑满 2 → 当回合孵化；改为只认真回合末（forced:true = core/210 L536 finalizeRoundEnd，
            //   每回合恰一次）——结茧当回合末 +1、下一回合末 +2 → 先于蛛落（SPIDER_RETURN:10）孵化
            subscribeSignal(eventBus, SIGNAL_TYPES.ON_ROUND_END, L.ROUND_END.SPIDER_EGG, (data) => {
                if (!data.forced) return;
                // 每个卵各计时各孵化（召唤体的卵同样算，V1.2.8 起）
                for (const u of A) {
                    if (!u || !isXiaoZhaoBrotherUnit(u) || !u.state._spiderEgg) continue;
                    u.state._spiderEggRounds = (u.state._spiderEggRounds || 0) + 1;
                    if (u.state._spiderEggRounds >= 2) hatchSpiderEgg(u, data.log || log);
                }
            });
            subscribeSignal(eventBus, SIGNAL_TYPES.ON_ROUND_START, L.ROUND_START.SPIDER_TRANSFORM, (data) => {
                submitSpiderTransformDeclaration(data);
            });
            subscribeSignal(eventBus, SIGNAL_TYPES.AFTER_MISS, L.AFTER_MISS.PERMANENT_DOUBLE_RETRY, (data) => {
                submitXiaoZhaoDoubleStrikeDeclaration(data);
            });
            // 永久 carry 死亡计数：ON_UNIT_DEATH 累加本回合己方阵亡数（蛛变声明处滚动 cur→r1→r2）。
            //   必须挂在 register() 内：core/210 installRoundMechanics 每回合先 eventBus.clearAll()，
            //   顶层注册只在模块首次 import 时挂一次、第一回合就被清掉，计数恒 0（层数公式 r1/r2 永远为 0）。
            //   挂这里与其它钩子同一时机、同一签名（registerSettlementHook 内部即 eventBus.on），
            //   register() 每回合唯一一次，不累积监听。
            registerSettlementHook({ when: SIGNAL_TYPES.ON_UNIT_DEATH, priority: L.ON_UNIT_DEATH.XIAO_CARRY_COUNT, handler: (data) => {
                const bro = findBrotherBody(data.allySide || []);
                if (!bro) return;
                const deaths = (data.deadUnits || []).filter(u => u.camp === CAMP_TYPES.ALLY).length;
                if (deaths <= 0) return;
                const d = bro.state._xiaoCarryDeaths || { cur: 0, r1: 0, r2: 0 };
                Object.assign(bro.state, { _xiaoCarryDeaths: { cur: d.cur + deaths, r1: d.r1, r2: d.r2 } });
            }});
        },
        executeFly(unit, incomingDmg, A, log) {
            if (!isXiaoZhaoBrotherUnit(unit) || !unit.alive || unit.state._spiderEgg) return false;
            const fsm = unit._fsm;
            if (!fsm || !fsm.is('normal')) return false;
            const fp = requireSkillParams('小昭', 'spiderFly');
            // 与 submitSpiderFlyDeclaration 共用落点判据（顺延语义一致）
            const hpAfter = Math.max(0, unit.hp - (incomingDmg || 0));
            const tier = decideSpiderTier(unit.state, unit.maxHp, unit.hp, hpAfter, fp);
            if (!tier) return false;
            const flyData = { tier, reason: SPIDER_TIER_REASON[tier], incomingDmg, log };
            fsm.transition('flying', flyData);
            if (flyData._flyFactData && log) {
                log.push({ factType: FACT_TYPES.SPIDER_FLY, data: flyData._flyFactData });
            }
            return true;
        },
        executeDescend(unit, A, B, log) {
            const fsm = unit._fsm;
            if (fsm && fsm.is('flying')) {
                fsm.transition('descending', { log });
                if (fsm.is('descending')) fsm.transition('normal');
            }
        },
        onAfterApplyDamage(unit) {
            if (!isXiaoZhaoBrotherUnit(unit) || !unit.alive) return;
        }
    };
}

// 金毛狮王谢逊（明教 · 站 7 号位）：召唤幼狮 / 幼狮成长 / 雄狮振奋 / 母狮随动
// 新增；改版：删「替死 / 集火 / 狮吼」，狮子改为一条成长链——
//   召唤幼狮 → ON_ROUND_START 每回合 prob 概率随机空位 1 只（攻=0 故打不出伤害，轮到它走休息通道回血；
//               被振奋抬到攻>0 后会正常出手，职业是防战 → core/212 走防战公式）
//   幼狮成长 → ON_ROUND_START 上一回合留下的幼狮按所在位置成形（1-6 雄狮 / 7-9 母狮）
//   雄狮振奋 → AFTER_DAMAGE_APPLIED：雄狮命中后，己方全体存活角色永久 +atkPerHit 攻
//   母狮随动 → AFTER_DAMAGE_APPLIED：母狮命中后，其他雄狮/母狮与谢逊各随动攻击一次（目标同母狮）

// 能量奥义·天罗地网（2026-12-25 V2.0.0 自 modules/373 迁回本模块，经 registerEnergyUlt 自注册）
//   对敌方全体各打一发蛛袭（穿透公式 + 精通额外伤害）；会打死人 → needsCtx，只在正常攻击时机释放
registerEnergyUlt({
    key: 'mei', name: '奥义·天罗地网', priority: 10, needsCtx: true,
    match: (u) => !!(u && hasHeroFlag(u, 'isXiaoZhaoBrother')),
    cast: (unit, ctx, api) => {
        const p = api.EU().mei;
        const enemies = api.enemies();
        if (enemies.length === 0) return false;
        const atk = api.getStat(unit, 'atk');
        const masteryCount = (unit.state._masteredRoles && unit.state._masteredRoles.length) || 0;
        const extraDmgMap = p.extraDmgMap || [0];
        const extra = extraDmgMap[Math.min(masteryCount, extraDmgMap.length - 1)] || 0;
        let totalSum = 0;
        for (const t of enemies) {
            const def = api.getStat(t, 'def');
            const penetrationDmg = Math.floor(atk * (atk / (atk + def)) * p.penetrationRatio);
            const totalDmg = penetrationDmg + extra;
            totalSum += totalDmg;
            api.applyStatChange(t, 'hp', -totalDmg, unit, '奥义·天罗地网');
            api.emitHpChange(t);
        }
        api.emitHpChange(unit);
        api.announce(`🕸️ 对敌方全体 ${enemies.length} 人各一发蛛袭（穿透 + 精通额外 +${extra}，合计 ${totalSum} 伤害）`);
        return true;
    }
});