import { getStatePermanentBuffs } from '../core/218-state-keys.js';
// modules/323-elite-mingjiao-xiaozhao-brother.js — 明教精英「小昭·妹」：组件工厂 + 蛛变/蜘蛛卵全套 + 死亡计数自注册
// 预估字节数：约 28.4 KB（约 29000 字节）
import { setActed, isPendingDeath, setPendingDeath } from '../core/218-state-keys.js';
export const VER = 'modules/323-elite-mingjiao-xiaozhao-brother.js V1.5.0';
// V1.5.0 | 2027-01-02 第十九批：_spiderFlying/_flyMode 迁入 flightState 效果实例，HP_CHANGE 改广播 _effects
// V1.4.9 | 2027-01-02 Bug：奥义·天罗地网逐目标补 SPIDER_STRIKE fact，复用背水一战蛛袭舞台动画与掉血飘字
// V1.4.8 | 2027-01-01 看板 #523：SPIDER_DOUBLE_STRIKE fact 补 unitName/unitUid（渲染横幅透传 doubleStrikeName，体检不再靠后文猜触发者）
// V1.4.7 | 2027-01-01 第十六批：飞天剩余次数/精通列表（原 _spiderRemaining/_masteredRoles）迁入效果实例 spiderRemaining/xiaoSpiderLedger；清掉死旗 _spiderTriggeredHit
// V1.4.6 | 2026-12-30 第十五批：测试锁角色旗/账本迁入 core/248 效果实例并同步测试读数
// V1.4.5 | 2026-12-30 第十四批：小昭妹阵亡计数/热血计数/魔化谢逊禁休旗迁入 core/248 效果实例
// V1.4.4 | 2026-12-30 第十三批：角色私旗/关系账本迁入 core/248 效果实例
// V1.4.3 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.4.2 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V1.4.1 | 2026-12-29 蛛卵生命周期判定改读/写 spiderEggState 效果实例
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
import { pushSkillAnnounce, findAlive, requireSkillParams, emitHpChange, setFlightState, getFlightState } from './305-elite-helpers.js';
import { SPIDER_TIER_REASON, findBrotherBody, decideSpiderTier, markSpiderTier, toSpiderEgg, hatchSpiderEgg, getSpiderEggState, isInSpiderEgg, setSpiderEggState, getSpiderRemaining, setSpiderRemaining, getXiaoSpiderLedger } from './380-xiaozhao-brother-helpers.js';
import { addEffectInstance, hasEffectInstance, getEffectInstance, updateEffectInstance } from '../core/248-effect-instances.js';
// 小昭·妹 carry 阵亡计数账本（原 state._xiaoCarryDeaths）
const _xiaoCarryDeathsOf = (u) => getEffectInstance(u, 'xiaoCarryDeaths') || { cur: 0, r1: 0, r2: 0 };
const _setXiaoCarryDeaths = (u, d) => {
    if (getEffectInstance(u, 'xiaoCarryDeaths')) updateEffectInstance(u, 'xiaoCarryDeaths', d);
    else addEffectInstance(u, 'xiaoCarryDeaths', Object.assign({ owner: u.name, label: '小昭·妹阵亡计数', cur: 0, r1: 0, r2: 0, rounds: 0 }, d));
};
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
                        markSpiderTier(brother, tier);
                        // 落地回血档位：记下本次飞天档，spiderReturn 依此选 landHealRatio / landHealRatioDeath
                        if (getEffectInstance(brother, 'spiderLand')) updateEffectInstance(brother, 'spiderLand', { tier });
                        else addEffectInstance(brother, 'spiderLand', { owner: brother.name, label: '飞天落地档位', tier, rounds: 0 });
                        const remaining = Math.max(0, getSpiderRemaining(brother, flyParams.maxTriggers) - 1);
                        setSpiderRemaining(brother, remaining);
                        setFlightState(brother, { mode: 'spider', spiderFlying: true });
                        setActed(brother, true);
                        emitEvent(brother, UNIT_EVENT_TYPES.HP_CHANGE, { hp:brother.hp, maxHp:brother.maxHp, alive:brother.alive, atk:brother.atk, def:brother.def, _effects: brother.state._effects });
                        emitStateChange(brother, STATE_CHANGE_TYPES.FLYING, { reason, incomingDmg }, currentLog);
                        // 飞天事实随 transition data 携带（不落 unit），由免疫声明/log 消费
                        data._flyFactData = { unitName: brother.name, spiderUid: brother.uid, reason, incomingDmg, remaining };
                    },
                    onExit() {
                        setFlightState(brother, { mode: null, spiderFlying: false });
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
                if (hasEffectInstance(u, 'noFlyNoEgg')) return;
                const ufsm = u._fsm;
                if (!ufsm || ufsm.is('flying')) return;
                if (isInSpiderEgg(u)) return;
                const fp = requireSkillParams('小昭', 'spiderFly');
                const hpAfter = Math.max(0, u.hp - (data.dmg || 0));
                const tier = decideSpiderTier(u, u.maxHp, u.hp, hpAfter, fp);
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
                if ((ufsm && ufsm.is('flying')) || isInSpiderEgg(u)) {
                    data.declaration.skip = true;
                }
            }
            // 永久惑心：小昭·妹在场时敌方攻击 15% 概率误伤
            function submitSpiderMindControlDeclaration(data) {
                if (data.unit.camp !== CAMP_TYPES.ENEMY) return;
                if (!brother || !brother.alive || !getStatePermanentBuffs(brother) || !getStatePermanentBuffs(brother).some(b => b.key === BUFF_TYPES.MIND_CONTROL)) return;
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
                    if (!u || !u.alive || !isXiaoZhaoBrotherUnit(u) || !getFlightState(u).spiderFlying) continue;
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
                const dd = _xiaoCarryDeathsOf(bro);
                _setXiaoCarryDeaths(bro, { cur: 0, r1: dd.cur, r2: dd.r1 });
                if (getStatePermanentBuffs(bro)?.some(b => b.key === BUFF_TYPES.HOLY_FLAME)) {
                    const hf = CONFIG.BUFFS.holyFlame;
                    const rng = getBattleRng();
                    const cols = [];
                    while (cols.length < hf.atkCols) { const c = rng.nextInt(1, 3); if (!cols.includes(c)) cols.push(c); }
                    const rows = [];
                    while (rows.length < hf.defRows) { const r = rng.nextInt(1, 3); if (!rows.includes(r)) rows.push(r); }
                    addEffectInstance(bro, 'xiaoHolyFlame', { owner: bro.name, label: '妹·圣火令命中', cols: cols.sort((x, y) => x - y), rows: rows.sort((x, y) => x - y), rounds: 0 });
                }
                if (isInSpiderEgg(bro)) return;
                // 妹永久众志的召唤已挪到 core/204 的 spawnBrotherPermanentUnityRecruit（prepareRoundSpawns 阶段），
                //   早于工厂循环，召出来的单位当回合就能挂上精英技能（原在此处 ON_ROUND_START 会当回合白板）。
                if (bro._fsm && bro._fsm.is('normal')) bro._fsm.transition('transforming');
                if (bro._fsm && bro._fsm.is('transforming')) bro._fsm.transition('normal');
                const teamHasHorse = hasBuff(A._activeBuffs, BUFF_TYPES.HORSE_FORMATION);
                const hasPermanent = getStatePermanentBuffs(bro)?.some(b => b.key === BUFF_TYPES.HORSE_FORMATION);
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
                if (!hasTeamCarry && getStatePermanentBuffs(bro)?.some(b => b.key === BUFF_TYPES.CARRY)) {
                    const d = _xiaoCarryDeathsOf(bro);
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
                const owned = Array.isArray(getStatePermanentBuffs(unit))
                    && getStatePermanentBuffs(unit).some(b => b.key === BUFF_TYPES.DOUBLE_STRIKE);
                if (!owned) return;
                const dsEnh = getBrotherHexEnhance('doubleStrike');
                if (!dsEnh || dsEnh.chance == null) throw new Error('002-hex-enhance.json 缺 brother.doubleStrike.chance');
                if (getBattleRng().nextInt(1, 100) <= Math.round(dsEnh.chance * 100)) {
                    // AFTER_MISS 期间走 deferredFacts 暂存：AFTER_MISS 在 MISS fact 入 log 之前广播，
                    //   直接 log.push 会让「连蛛」声明排到未命中之前（顺序错）。core/209 收到后紧跟 MISS 落账。
                    //   AFTER_ATTACK 期间没有该字段，直接进 log（原行为）
                    const sink = Array.isArray(data.deferredFacts) ? data.deferredFacts : log;
                    sink.push({ factType: FACT_TYPES.SPIDER_DOUBLE_STRIKE, data: { unitName: unit.name, unitUid: unit.uid } });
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
                    if (hasEffectInstance(u, 'noFlyNoEgg')) continue;
                    const eggCk = getSpiderEggState(u);
        if (eggCk.inEgg || eggCk.used || (getEffectInstance(u, 'spiderTierFlags') || {}).triggeredDeath) continue;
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
                    if (!u || !isXiaoZhaoBrotherUnit(u) || !isInSpiderEgg(u)) continue;
                    const eggRounds = (getSpiderEggState(u).rounds || 0) + 1;
                    setSpiderEggState(u, { rounds: eggRounds });
                    emitHpChange(u, { _effects: u.state._effects });
                    if (eggRounds >= 2) hatchSpiderEgg(u, data.log || log, u._fsm);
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
                const d = _xiaoCarryDeathsOf(bro);
                _setXiaoCarryDeaths(bro, { cur: d.cur + deaths, r1: d.r1, r2: d.r2 });
            }});
        },
        executeFly(unit, incomingDmg, A, log) {
            if (!isXiaoZhaoBrotherUnit(unit) || !unit.alive || isInSpiderEgg(unit)) return false;
            const fsm = unit._fsm;
            if (!fsm || !fsm.is('normal')) return false;
            const fp = requireSkillParams('小昭', 'spiderFly');
            // 与 submitSpiderFlyDeclaration 共用落点判据（顺延语义一致）
            const hpAfter = Math.max(0, unit.hp - (incomingDmg || 0));
            const tier = decideSpiderTier(unit, unit.maxHp, unit.hp, hpAfter, fp);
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
        const masteryCount = getXiaoSpiderLedger(unit).masteredRoles.length;
        const extraDmgMap = p.extraDmgMap || [0];
        const extra = extraDmgMap[Math.min(masteryCount, extraDmgMap.length - 1)] || 0;
        const log = ctx && ctx.log;
        let totalSum = 0;
        for (const t of enemies) {
            const def = api.getStat(t, 'def');
            const penetrationDmg = Math.floor(atk * (atk / (atk + def)) * p.penetrationRatio);
            const totalDmg = penetrationDmg + extra;
            totalSum += totalDmg;
            api.applyStatChange(t, 'hp', -totalDmg, unit, '奥义·天罗地网');
            api.emitHpChange(t);
            if (log) {
                log.push({
                    factType: FACT_TYPES.SPIDER_STRIKE,
                    data: {
                        unitName: unit.name,
                        targetName: t.name,
                        penetrationDmg,
                        extraDmg: extra,
                        totalDmg,
                        isDead: t.hp <= 0,
                        unitUid: unit.uid,
                        targetUid: t.uid
                    }
                });
            }
        }
        api.emitHpChange(unit);
        api.announce(`🕸️ 对敌方全体 ${enemies.length} 人各一发蛛袭（穿透 + 精通额外 +${extra}，合计 ${totalSum} 伤害）`);
        return true;
    }
});