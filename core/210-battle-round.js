// core/210-battle-round.js — 回合主循环（prepareRoundStart 八阶段 / 行动队列 / 收尾结算）
// 预估字节数：约 58 KB
// V6.5.2 | 2026-12-09 苦练成痴代价延后到额外行动真正执行时结算（第二击前才扣血播报）+ 额外行动代价信号 ON_EXTRA_ACTION
// V6.5.1 | 2026-12-09 额外行动：消耗配额时补一条播报（宋青书苦练成痴第二击可感知）
// V6.5.0 | 2026-12-06 每个 phase 收尾统一结算死亡：回合开始尾 / 状态迁移尾 / 附身相位 / PASS 分支尾
//   各补一次 resolveDeaths，使 applyStatChange 打到 0 只挂的 _pendingDeath 当步落地。
//   为什么必须每个 phase 收尾结算：resolveDeaths（core/213）是唯一死亡出口（killUnit + UNIT_DEATH），
//   不结算则该 phase 内扣血致死的单位会 alive 仍为 true、无死亡事实/特效，要拖到下个边界才爆，
//   死亡演出就与造成它的动作跨步（毒死/炎爆/魔化/同归于尽等非攻击来源尤其明显）。
// V6.4.2 | 2026-12-06 修「最后一人被毒死/炎爆打死仍进下一回合且弹选 Buff」：回合末收尾顺序改为
//   ROUND_SETTLED（毒发/炎爆）→ resolveDeaths（死亡落地）→ finalizeRoundEnd（判胜负），
//   根因是旧顺序里 ROUND_SETTLED 的 DOT 只挂 _pendingDeath、alive 仍为 true，而判胜负只看 alive。
// V6.4.1 | 2026-12-06 PASS 休息回血：智取副作用（抢血公告/受益回血）延后到 PASS 行之后，修「💡 智取 掉进上一家攻击组尾」
// V6.3.54 | 2026-11-30 护盾扣除顺序统一为 限时→临时→独立→永久；stat-guard 台账改模块级跨局
// V6.3.53 | 2026-11-29 删死代码 getNextAvailableUnit；属性写入守卫改顶层 _allowStatWrite（enumerable 修正）
// V6.3.52 | 2026-11-29 胜负判定收成唯一出口 judgeWinner（行为零变化）
// V6.3.50 | 2026-11-25 召唤事实显式带阵营，不再靠队内第一个活人猜
// V6.3.49 | 2026-11-21 补版本日志行（VER 常量已抬，漏写本行致 ver-drift 判领先）。
// V6.3.48 | 2026-11-20 巨马召唤 fact 带 horseName：强化巨马改名后日志能显示正确名字（属性一律不动）
// V6.3.42 | 2026-11-17 applyRoundStartSpawns 追加 spawnZhangRescueIfNeeded(A/B)：张无忌专属「快来护驾」
//   改走普通池后任何回合都可能选中，召唤必须由引擎回合开头做（UI 侧队伍数组是 filter 副本，push 无效）。
//   与时序要求一致：早于组件工厂循环，召出来的单位当回合就能被注册面挂上精英技能。
// V6.3.45 | 2026-11-19 | fact 出口收口（T-EP-1）：圣火令·救援/打击两条事实裸 log.push → pushFact
// V6.3.51 | 2026-11-29 限时护盾到期补日志：tickTimedShields 返回消散点数，回合清理推一条「🛡️ XX 的限时护盾到期」
// V6.5.3 | 2026-12-14 删机制级 camp 前置：prepareRoundSpawns 里 spawnCarryEagle / spawnZhangRescueIfNeeded
//   按 A=ALLY / B=ENEMY 显式传阵营（与众志补员 201/202、205/206 同口径），不再靠 spawnUnit 缺省猜。
// V6.5.4 | 2026-12-15 allySide/enemySide 定义处加注释钉死语义：行动类 = 行动方视角（出手者那队，
//   不是明教队），死亡类（209 resolveDeaths(A,B)）= 绝对 A/B；绝对阵营用 A/B 或按数组归属判断。
// V6.5.5 | 2026-12-15 同处注释补全两套语义的适用范围（行动类 vs 死亡类），避免只看一句「不是明教队」
//   的人误判死亡载荷。
export const VER = 'core/210-battle-round.js V6.5.5';   // V6.5.2 额外行动代价信号 ON_EXTRA_ACTION（苦练成痴扣血延后到第二击前）
// V6.3.52 | 2026-11-29 新增 judgeWinner(A,B,round,opts) 作为「团灭/不争/平局」唯一判定出口：
//   步末与 finalizeRoundEnd 各自只传自己的开关（checkNoContend / checkMaxRound），保证行为逐字不变。

import { CONFIG, getGameData } from './201-config-5v5-test.js';
import { resetStateFields } from './218-state-keys.js';
import { isMelee, isBlocked, hasBuff, getAuraBonuses, registerWarriorBreakDefense, registerRangedGrowth, registerFortifyShield, registerWarriorExecute, registerDoubleStrike } from './203-battle-utils.js';
import { computeBuffStats, logBuffSummary, applyHolyFlameBonus, applyFortifyBonus, applyCarryBonus, applySoulDrain, preparePermanentSoulDrain, spawnCarryEagle, applyLastStandBonus, applyUnityBonus, spawnUnityRecruits, spawnBrotherPermanentUnityRecruit, spawnZhangRescueIfNeeded, spawnXieXunBetrayIfNeeded, installBuffMechanics, onUnitDeathFlyerRegen, isTeamHexExcluded, setLastStandTeams, drainLastStandFacts, hasBrotherPermanent } from './204-buff-system.js';
import { applyMindControl_Normal, applyMindControl_Sister } from './215-buff-effects.js';
import { spawnHorse, destroyHorse } from './205-battle-horse.js';
import { Unit } from './202-unit.js';
import { clearEliteDodgeRules, getDodgeRules } from './221-registry-dodge.js';
import { clearTargetFilters } from './207-target-strategies.js';
import { installDeclaredSkills, installFromGameData } from './216-skill-mechanisms.js';
import { resolveRoundStatGrants } from './217-effect-handlers.js';
import { clearAllWatchers } from './220-unit-watch.js';

import { getEliteFactories, getRoundComponentNames, getBuffRoundTransformers, getLinkPartnerPairs, getStateTransitionSpec, isHolyFlameEnhanced, getRoundHooks } from './208-registry-elite.js';
import { processUnitAttack } from './209-battle-attack.js';
import { eventBus, EXECUTION_LAYER as L, registerSettlementHook } from '../infra/101-event-bus.js';
import { finalizeDeaths, emitFullUnitState, emitEvent, applyStatChange, killUnit, setBattleRng, setPresentationRng, addMod, removeModsByTTL, getStat, refreshMaxHp, getBattleRng, query, stealHealByHook, tickTimedShields, isSisterHexEnhanced } from './214-battle-shared.js';
import { FACT_TYPES, BUFF_TYPES, UNIT_EVENT_TYPES, CAMP_TYPES, SIGNAL_TYPES, ROLE_TYPES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { flushBattleEvents, setBattleState, pushFact } from '../infra/102-core-utils.js';
import { SeededRNG } from '../infra/102-core-utils.js';
import { resolveDeaths } from './211-battle-attack-steps.js';

const C = CONFIG;

// 属性告警台账：模块级，跨回合、跨 clone 持久（挂 unit 上会被 clone 跳过，退化成每回合一次）
const _statGuardWarned = new Set();

// 圣火不熄与判负时序（方案 A·新语义）：阵亡当帧只记 state._holyFire='pending'，
//   真正复活落位要等「下一个行动步开头」的 BEFORE_STATE_TRANSITION（core/04 flushHolyFire）；
//   而团灭判定在当步末就执行 —— 最后一名单位阵亡时战斗当场结束，排队的复活永远等不到那一步。
//   新语义：有排队复活的单位视作「未死透」，不参与团灭判定，让流程走到复活落位再定胜负。
//   不会无限延长：落位失败（9 格全被活人占）时 reviveHolyFireUnit 首行已把标记改成 'used'。
function isRevivePending(u) {
    return !!(u.state && (u.state._holyFire === 'pending' || u.state._holyFireSelf === 'pending'));
}
function teamAliveOrPending(team) {
    return team.some(u => u.alive || isRevivePending(u));
}

// 战斗期属性写入守卫：直赋 unit.atk/def/maxHp 即告警（规则：必须走 addMod）
// 合法的内部直写点用 unit._allowStatWrite 临时放行；只告警、不阻断，同单位同属性一局只报一次。
function _guardStatWrite(unit) {
    if (!unit || unit._statGuardOn) return;
    unit._statGuardOn = true;
    for (const key of ['atk', 'def', 'maxHp']) {
        let _v = unit[key];
        Object.defineProperty(unit, key, {
            configurable: true,
            enumerable: true,   // 必须：clone()/toJSON() 走 Object.keys，漏了这条属性会整批丢失
            get() { return _v; },
            set(nv) {
                if (!unit._allowStatWrite) {
                    const warnKey = unit.uid + ':' + key;
                    if (!_statGuardWarned.has(warnKey)) {
                        _statGuardWarned.add(warnKey);
                        console.warn(`[stat-guard] 直接赋 ${unit.name}.${key} = ${nv}（应走 addMod）`, new Error().stack);
                    }
                }
                _v = nv;
            }
        });
    }
}

// ───────────────────────── prepareRoundStart 阶段子函数 ─────────────────────────

// 阶段1：切当回合 activeBuffs、清理上回合 round 词条（永久/附身保留）、清战场态、推 ROUND_START。
function clearRoundEntries(A, B, state, ctx) {
    A._activeBuffs = state.activeBuffs.filter(b => b.target === CAMP_TYPES.ALLY || !b.target);
    B._activeBuffs = state.activeBuffs.filter(b => b.target === CAMP_TYPES.ENEMY);

    // 词条化：回合开始时清理上回合的 round 词条（永久/附身词条保留）
    // 清理后必须 refreshMaxHp，否则上回合 carry 的 maxHp 加成会残留
    // 按 uid 去重：复活后单位可能同时出现在 A/B 两侧数组里，重复清理会让 ttl=round 的词条被
    //   叠加计入（removeModsByTTL 幂等，但 refreshMaxHp 会按重复条目重算面板）。
    // 不论生死都清：阵亡单位若被「圣火不熄」复活，上回合 round 词条会与新挂词条叠加。
    //   refreshMaxHp 对已阵亡单位首行直接 return，清尸体词条不会改面板。
    const cleanedUids = new Set();
    for (const u of [...A, ...B]) {
        if (!u || cleanedUids.has(u.uid)) continue;
        cleanedUids.add(u.uid);
        removeModsByTTL(u, 'round');
        refreshMaxHp(u, null, '回合清理');
        const expiredShield = tickTimedShields(u);   // 胡青牛·限时护盾：回合末递减，到期只清该笔剩余
        // 到期要给玩家一条明示，否则白条凭空消失像 bug（2026-11-29 老板点名）
        if (expiredShield > 0 && ctx && ctx.log) {
            ctx.log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: { unitName: u.name, unitUid: u.uid, camp: u.camp, skillName: '见死不救', note: `🛡️ ${u.name} 的限时护盾到期，剩余 ${Math.round(expiredShield)} 点消散`, line: true, floatText: '🛡️', floatUid: u.uid } });
        }
    }

    setBattleState('currentBattleState', null);
    flushBattleEvents();

    ctx.log.push({ factType: FACT_TYPES.ROUND_START, data: { round: ctx.round } });
}

// 阶段2：双方刷马 + 选双击单位。
function spawnHorsesAndPickDoubleStrike(A, B, state, ctx) {
    const teamHorseA = spawnHorse(A, ctx.log, B);
    if (teamHorseA) {
        ctx.log.push({ factType: FACT_TYPES.HORSE_SUMMON, data: { pos: teamHorseA.pos, horseUid: teamHorseA.uid, horseName: teamHorseA.name, horseTaunt: '嘶——！' } });
    }
    const teamHorseB = spawnHorse(B, ctx.log, A);
    if (teamHorseB) {
        ctx.log.push({ factType: FACT_TYPES.HORSE_SUMMON, data: { pos: teamHorseB.pos, horseUid: teamHorseB.uid, horseName: teamHorseB.name, horseTaunt: '嘶——！' } });
    }

    let unitUids = [];
    let enemyUids = [];
    if (hasBuff(A._activeBuffs, BUFF_TYPES.DOUBLE_STRIKE)) {
        // 妹背水后不吃团队海克斯：排除出候选池（她有自己的背水掷骰连击，避免双掷）
        let candidates = A.filter(u => u.alive && !u.isHorse && !isTeamHexExcluded(u));
        if (candidates.length > 0) {
            // 两次抽签（与原版一致，随机流不变）；第二签与被选中者同 uid 时不重抽（重抽会多消耗一次随机流），
            //   从第二签位起按候选顺序顺延取下一个不同 uid；全队只有同一 uid 时退化为单宣告。
            const i1 = ctx.rng.nextInt(0, candidates.length - 1);
            const i2 = ctx.rng.nextInt(0, candidates.length - 1);
            const first = candidates[i1];
            unitUids.push(first.uid);
            for (let k = 0; k < candidates.length; k++) {
                const cand = candidates[(i2 + k) % candidates.length];
                if (cand.uid !== first.uid) { unitUids.push(cand.uid); break; }
            }
        }
    }
    if (hasBuff(B._activeBuffs, BUFF_TYPES.DOUBLE_STRIKE)) {
        let candidates = B.filter(u => u.alive && !u.isHorse);
        if (candidates.length > 0) {
            // 两次抽签（与原版一致，随机流不变）；第二签与被选中者同 uid 时不重抽（重抽会多消耗一次随机流），
            //   从第二签位起按候选顺序顺延取下一个不同 uid；全队只有同一 uid 时退化为单宣告。
            const i1 = ctx.rng.nextInt(0, candidates.length - 1);
            const i2 = ctx.rng.nextInt(0, candidates.length - 1);
            const first = candidates[i1];
            enemyUids.push(first.uid);
            for (let k = 0; k < candidates.length; k++) {
                const cand = candidates[(i2 + k) % candidates.length];
                if (cand.uid !== first.uid) { enemyUids.push(cand.uid); break; }
            }
        }
    }

    setBattleState('currentBattleState', { ally: state.allAllies, enemy: state.enemy });

    ctx.log.filter(l => l.factType === 'horseSummon').forEach(hl => {
        const horse = A.find(u => u.uid === hl.data.horseUid);
        if (horse) {
            emitFullUnitState(horse, UNIT_EVENT_TYPES.UNIT_ADD);
        }
    });

    return { unitUids, enemyUids };
}

// 阶段3：圣火令 buff 变换器重算 → 召雄鹰 → 众志成城补员。
function prepareRoundSpawns(A, B, state, ctx) {
    // 圣火令增强迁 modules/27：回合开始 buff 变换器注册面，同位置同条件画 rng（序不变，基线二分保障）；
    //   无增强者在变换器内部走默认行列重画
    for (const [buffKey, transformBuff] of getBuffRoundTransformers()) {
        state.activeBuffs = state.activeBuffs.map(b => (b.key === buffKey ? transformBuff(b, ctx.rng, A, B) : b));
    }
    A._activeBuffs = state.activeBuffs.filter(b => b.target === CAMP_TYPES.ALLY || !b.target);
    B._activeBuffs = state.activeBuffs.filter(b => b.target === CAMP_TYPES.ENEMY);
    // 圣火令统一在下面的回合开始循环里施加，此处不再重复登记词条

    // carry 放开 5 号位门槛：5 号位无人则召唤雄鹰顶位（每队整局 1 只）。
    //   必须早于下方组件工厂循环 —— 雄鹰当回合就在 A/B 里，才能被注册面挂上技能。
    spawnCarryEagle(A, ctx.log, CAMP_TYPES.ALLY);
    spawnCarryEagle(B, ctx.log, CAMP_TYPES.ENEMY);

    // 众志成城（unity）改版：获得当回合把人数补满到 4（姐姐强化补满到 5）、此后每回合再补 1 个（M15/技能全开，
    //   持续由 content unity.duration:3 管，上限只剩 9 格站位），
    //   同样必须早于下方组件工厂循环——召唤出的精英当回合才能被注册面挂上技能。
    spawnUnityRecruits(A, ctx.log, CAMP_TYPES.ALLY);
    spawnUnityRecruits(B, ctx.log, CAMP_TYPES.ENEMY);
    // 妹永久众志：团队众志不在场时也在本阶段补召（与团队版同时机，早于工厂循环，
    //   召出来的单位当回合就能被注册面挂上精英技能；原挂在 ON_ROUND_START 会当回合白板）。
    spawnBrotherPermanentUnityRecruit(A, ctx.log, CAMP_TYPES.ALLY);
    spawnBrotherPermanentUnityRecruit(B, ctx.log, CAMP_TYPES.ENEMY);
    // 张无忌专属「快来护驾」（2026-11-17）：专属已改走普通池，任何回合都可能选中，
    //   故召唤必须由引擎在回合开头做——UI 侧队伍数组是 filter 副本，往那里 push 下一回合 clone 就丢。
    //   与上面三个召唤同时机（早于组件工厂循环），召出来的单位当回合就能挂上精英技能。
    //   幂等由 buff._rescueSpawned 保证，一局只召一次。
    spawnZhangRescueIfNeeded(A, ctx.log, CAMP_TYPES.ALLY);
    spawnZhangRescueIfNeeded(B, ctx.log, CAMP_TYPES.ENEMY);
    // 成昆专属「召唤谢逊」（2026-12-04）：同样早于组件工厂循环，召出来的谢逊当回合就能挂上精英组件/机制。
    spawnXieXunBetrayIfNeeded(A, ctx.log);
    spawnXieXunBetrayIfNeeded(B, ctx.log);
}

// 阶段4：清裁判登记 → 注册本回合战斗机制 → 实例化回合组件 → 装声明技能/数据表。
function installRoundMechanics(A, B, state, ctx, ds) {
    eventBus.clearAll();
    // 每回合 A/B 都是新克隆，上一回合的裁判登记（闭包引用旧对象）作废，必须清空重登
    clearAllWatchers();

    const declaredSkills = [];

    clearEliteDodgeRules();
    // 选目标过滤器同上：挂在旧回合闭包上的 filter 本回合作废，必须清空后由模块在各自 register() 里重挂
    clearTargetFilters();
    // 模块级全局钩子（clearAll 会清掉顶层注册）：模块在 208 注册、这里每回合统一重挂
    for (const fn of getRoundHooks()) fn();

    registerWarriorBreakDefense(eventBus);
    registerRangedGrowth(eventBus);
    registerFortifyShield(eventBus);
    registerWarriorExecute(eventBus);
    installBuffMechanics(eventBus);
    // 背水一战实时触发需要「当前回合双方阵容」：A/B 每回合新克隆，每回合重挂一次
    setLastStandTeams(A, B);
    registerDoubleStrike(eventBus, ds.unitUids, A, A._activeBuffs);
    registerDoubleStrike(eventBus, ds.enemyUids, B, B._activeBuffs);
    // 飞行再生：每死一个非拒马角色，全场飞行立即回 baseRegen 生命（数值读 roles.飞行.baseRegen）
    // 不能闭包本函数 ctx.log——它在回合开始步 yield 后就被主循环换成新数组，此后 fact 全推进无人读的死数组
    //   （数值加血正常、日志/弹幕全无）。改用广播随包的 data.log（当步真 log）。
    eventBus.on(SIGNAL_TYPES.ON_UNIT_DEATH, 30, (data) => { onUnitDeathFlyerRegen(data, A, B, data.log); });

    // 元机制 / 技能机制先装（2026-12-13 阶段 B 修）：冷谦这类「监听全场发动」的机制由 installFromGameData 注册，
    //   原先排在组件工厂循环之后 —— 空见在自己的 register() 里就挂护罩并推 SKILL_ACTIVATED，
    //   那一刻冷谦的钩子还没注册，第 1 口的发动直接漏掉（实测 8 发 7 咬，差的正是安装期那一条）。
    //   先装机制、再装组件：监听全场者先就位，组件在自己 install 期产生的信号也能被接住。
    installFromGameData(eventBus, A, B, ctx.log, getGameData());

    // 工厂循环：回合组件标记在 modules 侧注册（core/08 注册面），引擎按「工厂名+camp」识别——
    //   每轮首个存活同名单位实例化一次、每个同名单位都 register，实例保留供主循环相位调度（不收 declarations）。
    const factories = getEliteFactories();
    const roundCompSpecs = getRoundComponentNames();
    const roundComps = [];
    const roundCompByName = new Map();
    const allUnits = [...A, ...B];
    // 每个单位注册独立组件实例并传第 5 参 self（register(eventBus,A,B,log,self)）：组件内部以此认「自己」
    //   （个体 hook 按 uid 守卫、全局 hook 仅首个实例挂）。同名共存 = 多实例各管各的，不降级白板。
    //   回合组件（小昭·姊/妹）保持单例调度、不传 self。
    for (const u of allUnits) {
        if (!u.alive) continue;
        const rcCamp = roundCompSpecs.get(u.name);
        if (rcCamp !== undefined && u.camp === rcCamp) {
            const Factory = factories.get(u.name);
            if (Factory) {
                let comp = roundCompByName.get(u.name);
                if (!comp) { comp = Factory(); roundCompByName.set(u.name, comp); roundComps.push(comp); }
                comp.register(eventBus, A, B, ctx.log);
            }
            continue;
        }
        const Factory = factories.get(u.name);
        if (Factory) {
            const comp = Factory();
            if (comp.declarations) declaredSkills.push(...comp.declarations);
            comp.register(eventBus, A, B, ctx.log, u);
        }
    }
    installDeclaredSkills(eventBus, A, B, ctx.log, declaredSkills);

    return { roundComps };
}

// 阶段5：搭档连线。
function linkPartners(A, B) {
    // 搭档连线：配对知识在英雄模块侧注册；仅扫敌方 B
    for (const [partnerA, partnerB] of getLinkPartnerPairs()) {
        const ua = B.find(u => u.name === partnerA && u.alive && !u.isUnityRecruit);
        const ub = B.find(u => u.name === partnerB && u.alive && !u.isUnityRecruit);
        if (ua && ub) { Object.assign(ua.state, { _linkedPartnerUid: ub.uid }); Object.assign(ub.state, { _linkedPartnerUid: ua.uid }); }
    }
}

// 阶段6：重置每单位状态字段 → 摄魂点名 → 发 ON_ROUND_START 结算属性授予。
function prepareSoulDrain(A, B, ctx) {
    // 回合收尾的毒伤/灼烧只标 _pendingDeath，没人行动就不会结算；先补一次死亡结算，
    //   否则圣火不熄等复活钩子在本回合 ON_ROUND_START 认不到死者（2026-12-01 老板报：张中回合末毒死不复活）
    resolveDeaths(A, B, ctx.log);
    A.forEach(u => { if (u.alive) resetStateFields(u.state); });
    B.forEach(u => { if (u.alive) resetStateFields(u.state); });

    // 妹永久摄魂「点名 2 回合」：先递减存量（挂标当回合算 1，共 2 回合），再各方向随机点名 1 名敌方
    A.forEach(u => { if (u.state._soulDrainRounds > 0) u.state._soulDrainRounds -= 1; });
    B.forEach(u => { if (u.state._soulDrainRounds > 0) u.state._soulDrainRounds -= 1; });
    preparePermanentSoulDrain(A, B, { rng: ctx.rng });
    preparePermanentSoulDrain(B, A, { rng: ctx.rng });

    const roundStatDeclarations = [];
    eventBus.emit(SIGNAL_TYPES.ON_ROUND_START, { A, B, log: ctx.log, declarations: roundStatDeclarations });
    resolveRoundStatGrants(roundStatDeclarations);
    // 回合开始的声明式掉血（蹦蹦寒毒 / 玄冥寒毒等）要当场结算死亡：否则 hp 归零仍 alive，
    //   整回合 0 血挂着、无死亡特效，要等本回合末尾才清（2026-12-02 老板报的「0血存在着」）。
    resolveDeaths(A, B, ctx.log);
}

// 阶段7：计算每单位本回合闪避率。
function computeDodgeChance(A, B) {
    const dodgeUnits = [...A, ...B];
    for (const u of dodgeUnits) {
        if (!u.alive) continue;
        const rates = [];
        const dodgeRules = getDodgeRules();
        for (const ruleFn of dodgeRules) {
            const r = ruleFn(u, null) || 0;
            if (r > 0) rates.push(r);
        }
        const allyTeam = u.camp === CAMP_TYPES.ALLY ? A : B;
        const activeBuffs = u.camp === CAMP_TYPES.ALLY ? A._activeBuffs : B._activeBuffs;
        const buffStats = computeBuffStats(u, activeBuffs, allyTeam);
        if (buffStats.dodgeBonus > 0) rates.push(buffStats.dodgeBonus);
        let product = 1;
        for (const r of rates) { product *= (1 - r); }
        u.state._dodgeChance = Math.round((1 - product) * 100);
    }
}

// 阶段8：对单队施加回合 per-unit 加成。
function applyTeamRoundBuffs(team, enemy, state, ctx, alive, isAlly) {
    const buffs = team._activeBuffs || [];
    const enemyBuffs = enemy._activeBuffs || [];
    const casterAlive = isAlly ? alive.B : alive.A;
    const targetAlive = isAlly ? alive.A : alive.B;
    
    // 摄魂：普通版上限 4 人（2026-11-10 拍板：敌方不足 4 人则全员生效；原"随机 N-1"废止）；姊强化版影响敌方所有人
    const hasTeamSoulDrain = hasBuff(enemyBuffs, BUFF_TYPES.SOUL_DRAIN);
    const hasSisterSoulDrain = hasTeamSoulDrain && isSisterHexEnhanced(enemy);
    let soulDrainTargets = null;
    if (hasTeamSoulDrain) {
        const aliveTeam = team.filter(u => u.alive && !u.isHorse);
        if (hasSisterSoulDrain) {
            // 姊强化：全体
            soulDrainTargets = new Set(aliveTeam.map(u => u.uid));
        } else {
            const count = Math.min(4, aliveTeam.length);   // 上限 4 人，不足 4 人全员生效
            const shuffled = [...aliveTeam];
            const rng = getBattleRng();
            for (let i = shuffled.length - 1; i > 0; i--) {
                const j = rng.nextInt(0, i);
                [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
            }
            soulDrainTargets = new Set(shuffled.slice(0, count).map(u => u.uid));
        }
    }

    // 流云身法：团队版每回合随机少一人享受加成；姊强化 noSkip 时全员都不跳过
    if (hasBuff(buffs, BUFF_TYPES.CLOUD_BODY)) {
        const cloudEnh = query('xiaoHexEnhance', team, buffs, BUFF_TYPES.CLOUD_BODY);
        const aliveCloudTeam = team.filter(u => u.alive);
        if (cloudEnh && cloudEnh.noSkip) {
            aliveCloudTeam.forEach(u => { u.state._cloudBodySkip = false; });
        } else if (aliveCloudTeam.length > 1) {
            const rng = getBattleRng();
            const skipIdx = rng.nextInt(0, aliveCloudTeam.length - 1);
            aliveCloudTeam.forEach((u, idx) => { u.state._cloudBodySkip = (idx === skipIdx); });
        } else if (aliveCloudTeam.length === 1) {
            aliveCloudTeam[0].state._cloudBodySkip = false;
        }
    } else {
        team.forEach(u => { u.state._cloudBodySkip = false; });
    }
    // 妹背水后不吃团队海克斯：云身跳过强制置真（姊强化 noSkip 也不豁免）
    team.forEach(u => { if (isTeamHexExcluded(u)) u.state._cloudBodySkip = true; });

    team.forEach(u => {
        if (!u.alive) return;
        emitEvent(u, UNIT_EVENT_TYPES.HP_CHANGE, { hp: u.hp, maxHp: u.maxHp, alive: u.alive, atk: getStat(u, 'atk'), def: getStat(u, 'def'), _stunned: false });

        // 妹背水后不吃团队海克斯：五 apply 跳过（204 内也有闸，双保险）；摄魂保留=敌方减益照挨
        if (!isTeamHexExcluded(u)) {
            applyHolyFlameBonus(u, buffs, { hasSister: isAlly ? isHolyFlameEnhanced(team) : false, log: ctx.log });
            applyFortifyBonus(u, buffs, team);
            applyCarryBonus(u, team, state, ctx.log);
            applyLastStandBonus(u, team, buffs, ctx.log);
            applyUnityBonus(u, team, buffs, ctx.log);
        }
        if (!hasTeamSoulDrain || soulDrainTargets.has(u.uid)) {
            applySoulDrain(u, enemyBuffs, { log: ctx.log, casterAlive, targetAlive, round: ctx.round, casterSide: enemy });
        }

        const auraBonuses = getAuraBonuses(u, team, enemy);
        // 数值声明 fact：每存活单位每回合 1 条（两值为 0 也发，供体检对照 aura group 续期）
        ctx.log.push({ factType: FACT_TYPES.AURA_APPLY, data: { unitName: u.name, unitUid: u.uid, camp: u.camp, emptyCol: auraBonuses.emptyCol, bloodAura: auraBonuses.bloodAura } });
        if (auraBonuses.emptyCol > 0) addMod(u, 'atk', { source: '空列光环', value: auraBonuses.emptyCol, ttl: 'round', group: 'aura', op: 'add' });
        if (auraBonuses.bloodAura > 0) addMod(u, 'atk', { source: '残血光环', value: auraBonuses.bloodAura, ttl: 'round', group: 'aura', op: 'add' });

        emitEvent(u, UNIT_EVENT_TYPES.HP_CHANGE, { hp: u.hp, maxHp: u.maxHp, alive: u.alive, atk: getStat(u, 'atk'), def: getStat(u, 'def') });

        u.state._xingFenExtraAttacking = false;
        Object.assign(u.state, { _doubleStriked: false });
    });
}

function prepareRoundStart(A, B, state, ctx) {
    clearRoundEntries(A, B, state, ctx);
    // 召唤物优先级：雄鹰(carry) > 众志成城补员 > 巨马(拒马)。必须保证雄鹰先占 5 号位，防被其他召唤物挤占。
    prepareRoundSpawns(A, B, state, ctx);
    const ds = spawnHorsesAndPickDoubleStrike(A, B, state, ctx);
    if (globalThis.__DBG_DOUBLE_STRIKE) console.log('[dbg] ds =', ds && ds.unitUids, ds && ds.enemyUids);
    const { roundComps } = installRoundMechanics(A, B, state, ctx, ds);
    linkPartners(A, B);
    prepareSoulDrain(A, B, ctx);

    A._butterflyTriggered = false;
    A._mindControlTriggered = false;
    // 摄魂逆风补偿用：本回合双方存活单位数快照（非马，与 L60/67 挑人、苦练「全队非马存活单位」同口径）
    const aliveCountA = A.filter(x => x.alive && !x.isHorse).length;
    const aliveCountB = B.filter(x => x.alive && !x.isHorse).length;

    const alive = { A: aliveCountA, B: aliveCountB };
    applyTeamRoundBuffs(A, B, state, ctx, alive, true);
    applyTeamRoundBuffs(B, A, state, ctx, alive, false);

    computeDodgeChance(A, B);

    logBuffSummary(A, { log: ctx.log, doubleStrikeUids: ds.unitUids || [] });
    logBuffSummary(B, { log: ctx.log, doubleStrikeUids: ds.enemyUids || [] });

    // 回合开始 phase 收尾结算死亡（V6.5.0）：applyTeamRoundBuffs / 摄魂 / 流云等在本阶段直接扣血，
    //   applyStatChange 打到 0 只挂 _pendingDeath。必须在 flushBattleEvents 之前落地，
    //   死亡事实与死亡事件才和「回合开始」同步，而不是拖到本回合第一次行动那一步。
    resolveDeaths(A, B, ctx.log);

    // 默认飞行方向由回合组件 register 设置（幂等）

    const roundStartEvents = flushBattleEvents();
    // enemyDoubleStrikeUids 一并传出：原先只传 ds.unitUids（明教），六大派连击者 uid 被丢弃，
    //   一路断到 render/403，六大派格子永不显示 ⚡。
    return { doubleStrikeUnitUids: ds.unitUids, enemyDoubleStrikeUids: ds.enemyUids, roundStartEvents, roundComps };
}

export function* createRoundStepper(state, { ui = true, translateFacts = null } = {}) {
    _statGuardWarned.clear();   // 跨局不串
    const rng = state._rng || new SeededRNG(Date.now());
    state._rng = rng;
    setBattleRng(rng);
    setPresentationRng(new SeededRNG(rng.getState()));
    if (!state.allAllies) {
        state.allAllies = state.ally.map(u => u.clone());
    } else {
        const allyById = new Map(state.ally.map(u => [u.uid, u]));
        state.allAllies.forEach(full => {
            const cur = allyById.get(full.uid);
            if (cur) {
                const _wasAllow4 = full._allowStatWrite;
                full._allowStatWrite = true;
                full.hp = cur.hp; full.maxHp = cur.maxHp; full.alive = cur.alive;
                full.atk = cur.atk; full.def = cur.def;
                full._allowStatWrite = _wasAllow4;
                if (cur.state._isDead !== undefined) full.state._isDead = cur.state._isDead;
            } else {
                full.alive = false; full.state._isDead = true;
            }
        });
    }
    let A = state.ally.map(u => u.clone());
    let B = state.enemy.map(u => u.clone());
    if (state.ally._flyDirection) A._flyDirection = state.ally._flyDirection;
    let log = [];
    let round = state.round;

    // 状态源唯一：本步为每个单位冻结一份真值，随 step 下发，下游只读它。
    const makeStep = (logs, evs, winner = null, done = false) => {
        // 圣火令主动：每步开头消费队列。
        consumeHexActions(A, B, logs);
        // 背水一战实时触发产生的 fact：本步收口（数值早已生效，这里只补战报）
        drainLastStandFacts(logs);
        const frozenValues = {};
        for (const u of [...A, ...B]) {
            frozenValues[u.uid] = {
                atk: getStat(u, 'atk'),
                def: getStat(u, 'def'),
                maxHp: getStat(u, 'maxHp'),
                hp: u.hp
            };
        }
        return {
            log: [...logs],
            events: evs,
            ally: A,
            enemy: B,
            winner,
            done,
            doubleStrikeUid: doubleStrikeUnitUids,
            enemyDoubleStrikeUid: enemyDoubleStrikeUids,
            frozenValues,
            stageActions: ui && translateFacts ? translateFacts(logs) : []
        };
    };

    // 战斗期属性写入守卫：A/B 全员包一层（只告警不阻断，白名单见 _guardStatWrite 注释）
    for (const u of [...A, ...B]) _guardStatWrite(u);
    const { doubleStrikeUnitUids, enemyDoubleStrikeUids, roundStartEvents, roundComps } = prepareRoundStart(A, B, state, { log, round, rng });

    yield makeStep(log, roundStartEvents);
    log = [];

    function resolveStateTransitions() {
        const stateTransitions = [];
        if (A._pendingStateTransitions) {
            stateTransitions.push(...A._pendingStateTransitions);
            A._pendingStateTransitions = [];
        }
        if (B._pendingStateTransitions) {
            stateTransitions.push(...B._pendingStateTransitions);
            B._pendingStateTransitions = [];
        }
        eventBus.emit(SIGNAL_TYPES.BEFORE_STATE_TRANSITION, { A, B, log, declarations: stateTransitions });
        // 状态迁移通用分发：路由表在 modules/27 注册，deferred 的攒下回合、即时的当场执行
        const delayedDecls = [];
        for (const decl of stateTransitions) {
            const spec = getStateTransitionSpec(decl.type);
            if (!spec) continue;
            if (spec.deferred) { delayedDecls.push(decl); continue; }
            spec.dispatch(roundComps, decl, A, B, log);
        }
        if (delayedDecls.length > 0) {
            if (!A._pendingStateTransitions) A._pendingStateTransitions = [];
            A._pendingStateTransitions.push(...delayedDecls);
        }
        // 状态迁移 phase 收尾结算死亡（V6.5.0）：魔化/同归于尽等迁移在 dispatch 里直接扣血，
        //   只挂 _pendingDeath。本阶段 dispatch 全部执行完后立即落地，避免死亡事实跨到下一次行动步。
        resolveDeaths(A, B, log);
    }

    function resolveActionOrder(candidates, log) {
        resolveStateTransitions();
        const sortedByPos = [...candidates].filter(u => u.alive && !u.state._isDead).sort((a, b) => a.pos - b.pos);
        const passUnits = [];
        const priorityDeclarations = [];

        for (const u of sortedByPos) {
            if (u.state._stunned) { passUnits.push({ unit: u, reason: '眩晕' }); continue; }
            // 攻=0 一律不发起攻击，走休息通道（含众志成城 0 攻补员）；被加攻词条抬到 >0 即恢复出战。
            //   文案保留身份：拒马「拒马休息」、幼狮「幼狮休息」，其余「无力攻击」。
            if (getStat(u, 'atk') <= 0) {
                passUnits.push({ unit: u, reason: u.isHorse ? '拒马休息' : (u.isLionCub ? '幼狮休息' : '无力攻击') });
                continue;
            }
            // 「不争」者不攻击：走"生生不息"休息通道；endlessBreath 由 content 技能声明驱动（applyHeroFlags 自动设）
            if (u.endlessBreath) { passUnits.push({ unit: u, reason: '生生不息' }); continue; }
            if (u.state._flyMode === 'butterfly' || u.state._flyMode === 'spider' || u.state._spiderFlying || (u._fsm && u._fsm.is('flying'))) { passUnits.push({ unit: u, reason: '飞天/附身' }); continue; }
            const fullAllySide = u.camp === CAMP_TYPES.ALLY ? A : B;
            const fullEnemySide = u.camp === CAMP_TYPES.ALLY ? B : A;
            // 连击宿主无视遮挡，强行参战。
            //   必须按单位阵营取对应数组——旧版只查 doubleStrikeUnitUids（明教的），
            //   六大派连击持有者（enemyDoubleStrikeUids）被遮挡时照样走 pass（周芷若实锤）。
            const myHostUids = u.camp === CAMP_TYPES.ALLY ? doubleStrikeUnitUids : enemyDoubleStrikeUids;
            const isDoubleStrikeHost = (Array.isArray(myHostUids) && myHostUids.includes(u.uid)) || (u.state && u.state._permanentBuffs && u.state._permanentBuffs.some(b => b.key === BUFF_TYPES.DOUBLE_STRIKE));
            
            // 嗜血狂刀宿主：只要有团队版，或者妹妹永久版，且自身是战士，同样无视遮挡
            const teamBuffs = fullAllySide._activeBuffs || [];
            const hasTeamBloodthirst = hasBuff(teamBuffs, BUFF_TYPES.BLOODTHIRST);
            const hasBrotherBloodthirst = hasBrotherPermanent(fullAllySide, BUFF_TYPES.BLOODTHIRST);
            const isBloodthirstHost = (hasTeamBloodthirst || hasBrotherBloodthirst) && u.role === ROLE_TYPES.WARRIOR;
            
            // 带「癫」的角色无视遮挡，强行参战
            const isCrazyHost = !!(u.state && u.state._isCrazy);

            if (isBlocked(u, fullAllySide) && isMelee(u.role) && !isDoubleStrikeHost && !isBloodthirstHost && !isCrazyHost) { passUnits.push({ unit: u, reason: '被遮挡' }); continue; }
            const decl = { priority: 0, skip: false, pass: false, jumpConsume: false };
            // log 随载荷下发：先机插队公告由组件（modules/27）推 SKILL_ANNOUNCE，core 不认识杨逍
            eventBus.emit(SIGNAL_TYPES.BEFORE_ACTION_SELECT, { unit: u, declaration: decl, allySide: fullAllySide, enemySide: fullEnemySide, log });
            // 组件声明 skip = 本回合不行动：必须就地消费掉行动权，否则该单位一直 alive && !_acted，
            //   外层 while 永不退出（小昭·妹蜘蛛卵卡死即此因）。
            //   同时补一条与下方 passEntry 同结构的 PASS fact（回合末不变量要求行动权有账）。
            if (decl.skip) {
                u.state._acted = true;
                log.push({ factType: FACT_TYPES.PASS, data: { unit: { uid: u.uid, name: u.name, camp: u.camp, pos: u.pos, hp: u.hp }, reason: u.state._spiderEgg ? '蜘蛛卵结茧' : '组件声明skip', hpBefore: u.hp, hpAfter: u.hp, actualHeal: 0, events: [] } });
                continue;
            }
            if (decl.pass) { passUnits.push({ unit: u, reason: '组件声明pass' }); continue; }
            priorityDeclarations.push({ unit: u, priority: decl.priority, jumpConsume: decl.jumpConsume });
        }

        const queue = [];
    for (const d of priorityDeclarations) queue.push({ unit: d.unit, isPass: false, priority: d.priority, jump: d.jumpConsume ? 1 : 0, reason: null });
    for (const p of passUnits) queue.push({ unit: p.unit, isPass: true, priority: 0, jump: 0, reason: p.reason });
    queue.sort((a, b) => {
        // 杨逍「先机」插队式抢先（纠口径：抢的是顺序不是行动权）：jump 者排最前，但 priority 仍 0 ⇒
        //   isPriorityAction=false，本步仍算本队这一步（出手后照常切换阵营）；本该先手的队友不消费行动权
        //   ——保持未出手状态，下轮本队再轮到时照常出手
        if (a.jump !== b.jump) return b.jump - a.jump;
        if (a.priority !== b.priority) return b.priority - a.priority;
        return a.unit.pos - b.unit.pos;
    });

    if (queue.length === 0) return { actingUnit: null, passEntry: null, isPriorityAction: false, consumed: [] };
    const head = queue[0];
    if (head.isPass) return { actingUnit: null, passEntry: { unit: head.unit, reason: head.reason }, isPriorityAction: false, consumed: [] };
    // 插队只改顺序、不消费任何人
    return { actingUnit: head.unit, passEntry: null, isPriorityAction: head.priority > 0, consumed: [] };
    }

    let currentSide = state._firstSide || CAMP_TYPES.ENEMY;

    // 待死单位（hp 已归零、_pendingDeath=true，等 resolveDeaths 清）不算「还有未行动的人」：
    //   只判 alive 会让循环永远为真（这类单位 alive 仍是 true、_acted 也不会被置），
    //   而它们又选不出可行动目标 → 阵营来回切换、死循环或拖到回合上限。
    //   真正死亡由本轮末尾的 finalizeRoundEnd → resolveDeaths 统一落地。
    while (
        A.some(u => u.alive && u.hp > 0 && !u.state._pendingDeath && !u.state._acted) ||
        B.some(u => u.alive && u.hp > 0 && !u.state._pendingDeath && !u.state._acted)
    ) {
        const currentTeam = currentSide === CAMP_TYPES.ALLY ? A : B;
        // 首个友方回合相位：回合组件实现 onFirstAllyTurn 钩子（组件自找目标触发附身），
        //   返回 true = 插播一段演出，主循环 yield 一步
        // 补：衍生技/召唤在中盘才拉出小昭·姊时，_butterflyTriggered 早已置位 → 她整场不附身。
        //   因此只要场上出现「从未附身过」的姊，就再给一次相位（组件内部仍按 fsm 状态去重）。
        const pendingAttach = A.some(u => u && u.alive && u.isXiaoZhaoSister
            && !u.state._butterflyHost && !u.state._butterflyEverAttached);
        if (currentSide === CAMP_TYPES.ALLY && (!A._butterflyTriggered || pendingAttach)) {
            A._butterflyTriggered = true;
            for (const comp of roundComps) {
                if (typeof comp.onFirstAllyTurn !== 'function') continue;
                if (comp.onFirstAllyTurn(A, B, log)) {
                    // 附身相位收尾结算死亡（V6.5.0）：组件在 onFirstAllyTurn 里可能直接扣血致死，
                    //   必须在本次 yield 前落地，死亡事实/事件才与本相位同一步（先结算再 flush）。
                    resolveDeaths(A, B, log);
                    const attachEvents = flushBattleEvents();
                    yield makeStep(log, attachEvents);
                    log = [];
                }
            }
        }
        // hp>0 且非待死才算候选：一击致死会先挂 _pendingDeath、死亡结算在更后面，
        //   中间若还把他当候选，就会出现「0 血单位出手、反击伤害 0」这类战报（实机已见）。
        const candidates = currentTeam.filter(u => u.alive && u.hp > 0 && !u.state._pendingDeath && !u.state._acted).sort((a, b) => a.pos - b.pos);
        if (candidates.length === 0) {
            currentSide = currentSide === CAMP_TYPES.ALLY ? CAMP_TYPES.ENEMY : CAMP_TYPES.ALLY;
            continue;
        }
        const orderResult = resolveActionOrder(candidates, log);

        if (orderResult.passEntry) {
            const { unit, reason } = orderResult.passEntry;
            unit.state._acted = true;
            unit.state._blocked = isBlocked(unit, currentTeam);
            // 引擎一律实数（显示取整只在 infra/102 的 fmtHpText/fmtNum 出口）：
            //   原 floor 会把残血 0.4 拍成 0、把「休息回复 15」记成整数差值，战报与真实血量对不上。
            const hpBefore = unit.hp;
            let hpAfter = hpBefore;
            let actualHeal = 0;
            let restWant = 0;
            let deferredHealFacts = null;
            if (unit.alive && (reason === '被遮挡' || reason === '拒马休息' || reason === '幼狮休息' || reason === '无力攻击')) {
                // 智取抢血（2026-11-19 老板拍板）：休息回血同属回血，敌方张松溪可抢三成×2。
                //   先按缺口夹取再过 341 前置钩子，钩子返回实落值。
                const want = Math.min(15, Math.max(0, unit.maxHp - unit.hp));
                const stealLogStart = log.length;
                const kept = stealHealByHook(unit, want, A, B, log);
                applyStatChange(unit, 'hp', kept, null, '休息回复');
                hpAfter = unit.hp;
                actualHeal = hpAfter - hpBefore;
                restWant = want;
                // 智取副作用（抢血公告/受益回血）先摘下，等 PASS 动作播报落地后再并回——
                //   否则 343 在抢血瞬间 push 的「💡 智取」会排在 PASS 行前面、掉进上一家攻击组尾。
                if (log.length > stealLogStart) deferredHealFacts = log.splice(stealLogStart);
            }
            const passFact = { unit: { uid: unit.uid, name: unit.name, camp: unit.camp, pos: unit.pos, hp: unit.hp }, reason, hpBefore, hpAfter, actualHeal, events: [] };
            if (unit.state && unit.state._zhiQuNote) {
                passFact.zhiQuNote = unit.state._zhiQuNote;
                passFact.healNominal = restWant;
                delete unit.state._zhiQuNote;
            }
            passFact.events = flushBattleEvents();
            log.push({ factType: FACT_TYPES.PASS, data: passFact });
            // 动作播报（PASS 行）已落地，再补智取副作用，保证「先动作、后被动结果」
            if (deferredHealFacts) log.push(...deferredHealFacts);
            // 行动完成广播（休息/遮挡/生生不息都算一次行动）；带 A/B 供武痴在本组末结算群体属性变化
            eventBus.emit(SIGNAL_TYPES.ON_UNIT_ACTED, { unit, A, B, allySide: currentTeam, enemySide: unit.camp === CAMP_TYPES.ALLY ? B : A, log });

            // 张三丰（endlessBreath 单位）行动后触发惑人心智（2026-11-14 老板拍板）：
            //   PASS 分支（不攻击）不广播 AFTER_ATTACK，原惑心挂 AFTER_ATTACK 不触发；
            //   单独调 applyMindControl_Normal/Sister 直接结算，不走 eventBus——
            //   否则 AFTER_ATTACK 上十余条监听（坚盾/双击/随动/联动）都会响应，超出「只触发惑心」的意图。
            //   队首判断保持原逻辑（applyMindControlCore 内部判 frontUnit.uid === unit.uid）：
            //   张三丰被击退到后排时他自己不触发，跟正常队首一致——惑心的语义是「前排出手扰乱」。
            if (unit.endlessBreath) {
                const ebEnemySide = unit.camp === CAMP_TYPES.ALLY ? B : A;
                const ebBuffs = currentTeam._activeBuffs || [];
                if (hasBuff(ebBuffs, BUFF_TYPES.MIND_CONTROL)) {
                    const hasSister = isSisterHexEnhanced(currentTeam);
                    if (hasSister) applyMindControl_Sister(unit, currentTeam, ebEnemySide, log);
                    else applyMindControl_Normal(unit, currentTeam, ebEnemySide, log);
                }
            }
            // PASS 分支收尾结算死亡（V6.5.0）：本分支不经过攻击后的 resolveDeaths，
            //   ON_UNIT_ACTED 监听（武痴/惑心等）在休息步里直接扣血致死会拖到下一次出手才爆；
            //   本阶段尾统一落地，死亡事实/特效与这次休息同步。
            resolveDeaths(A, B, log);
            continue;
        }

        if (!orderResult.actingUnit) {
            currentSide = currentSide === CAMP_TYPES.ALLY ? CAMP_TYPES.ENEMY : CAMP_TYPES.ALLY;
            continue;
        }

        let actingUnit = orderResult.actingUnit;
        let isPriorityAction = orderResult.isPriorityAction;
        let unit = actingUnit;
        // ⚠ allySide / enemySide 有两套语义，看信号来源，别混用：
        //   ① 行动类（攻击链 / 命中 / 行动完成 / 结算后效果）：**行动方视角**——allySide = 出手者自己那队，
        //      敌方出手时两侧会被对调，**不是**明教队；本处 set 的就是这种。
        //   ② 死亡类（ON_BEFORE_DEATH / ON_UNIT_DEATH）：**绝对 A/B**——209 用 `resolveDeaths(A, B, log)` 发，
        //      所以死亡载荷里 allySide 恒 = A（明教/ally），enemySide 恒 = B（六大派/enemy）。
        //   要绝对阵营：行动类用 A/B，或按数组归属 `(data.allySide||[]).includes(某单位)`；
        //      死亡类直接按 A/B 理解即可。禁止拿第三人 camp 去选边（2026-12-15 蹦蹦被生到对面队就是这么踩的）。
        let allySide = unit.camp === CAMP_TYPES.ALLY ? A : B;
        let enemySide = unit.camp === CAMP_TYPES.ALLY ? B : A;

        unit.state._blocked = isBlocked(unit, allySide);
        unit.survivedRounds++;
        emitEvent(unit, UNIT_EVENT_TYPES.HP_CHANGE, { hp: unit.hp, maxHp: unit.maxHp, alive: unit.alive, atk: getStat(unit, 'atk'), def: getStat(unit, 'def'), survivedRounds: unit.survivedRounds });

        // 张无忌专属·我命由我（2026-11-13）：张无忌出手前 yield 一个选目标窗口。
        //   播放层（player/503）弹拖拽，把 _manualTargetUid 写进 step 单位（与 generator A/B 同引用），
        //   随后的 processUnitAttack → selectAttackTarget 优先读手动目标；出手后清理。
        //   headless（ui=false）不 yield；快进/全自动在播放层门控放行（512）。
        // 身份定位：张无忌手动选目标窗口（交互身份）
        if (ui && unit.isZhang && unit.camp === CAMP_TYPES.ALLY
            && hasBuff(A._activeBuffs, BUFF_TYPES.ZHANG_DESTINY)) {
            const pickStep = makeStep([], []);
            pickStep.zhangTargetPickerWindow = { zhangUid: unit.uid };
            yield pickStep;
        }
        processUnitAttack(unit, allySide, enemySide, log, A, B, state, doubleStrikeUnitUids?.[0] ?? null);
        if (unit.state && unit.state._manualTargetUid) delete unit.state._manualTargetUid;
        resolveDeaths(A, B, log);
        // 行动完成广播（攻击成功/未命中/被闪避都算走完一次）；带 A/B 供武痴在本组末结算群体属性变化
        eventBus.emit(SIGNAL_TYPES.ON_UNIT_ACTED, { unit, A, B, allySide, enemySide, log });

        // 杨逍·左使令牌（2026-12-06）：出手后若身上有令牌且团队 buff 在场 → yield 拖拽窗口。
        //   窗口结果由播放层（player/512）写回 unit.state._tokenTargetUid，这里读出后立即消费。
        //   未行动队友 _extraActions+1（不动 _acted）；已行动队友只恢复 _acted，不叠配额。
        // 身份定位：左使令牌只有杨逍本人能发
        if (ui && unit.isYangXiao && (unit.state._tokenCount || 0) > 0
            && (allySide._activeBuffs || []).some(b => b && b.key === BUFF_TYPES.YANGXIAO_TOKEN)) {
            const tokenStep = makeStep([], []);
            tokenStep.yangxiaoTokenWindow = { yangxiaoUid: unit.uid };
            yield tokenStep;
            const tid = unit.state._tokenTargetUid;
            if (unit.state) delete unit.state._tokenTargetUid;
            const mate = tid ? allySide.find(u => u && u.uid === tid && u.alive) : null;
            if (mate) {
                unit.state._tokenCount = Math.max(0, (unit.state._tokenCount || 0) - 1);
                if (mate.state._acted) mate.state._acted = false;
                else mate.state._extraActions = (mate.state._extraActions || 0) + 1;
            }
        }

        // 额外行动配额：本次行动消耗一次，恢复行动力（本轮不再行动，下轮同阵营再出手）
        if ((unit.state._extraActions || 0) > 0) {
            unit.state._extraActions--;
            // 额外行动代价结算（2026-12-09 老板拍板）：先发信号让机制扣血/播报，再放开行动，
            //   这样「苦练成痴」的耗血提示落在第二击开始之前，而不是回合开始。
            eventBus.emit(SIGNAL_TYPES.ON_EXTRA_ACTION, { unit, log });
            unit.state._acted = false;
            // 额外行动提示（2026-12-09 老板）：额度消耗时补一条播报，避免第二击与普通攻击长得一样。
            //   覆盖宋青书苦练成痴、杨逍令牌等所有「额外行动」来源（纯提示，不改行动逻辑）。
            //   若上一步代价结算把人扣死（如苦练成痴），这一击不再发生，提示也不打。
            if (unit.hp > 0) {
                log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: {
                    unitName: unit.name, unitUid: unit.uid, camp: unit.camp,
                    skillName: '额外行动',
                    note: `⚡ 额外行动：${unit.name} 再行动一次`,
                    line: false, floatText: '⚡', floatUid: unit.uid
                } });
            }
        }

        if (!isPriorityAction) {
            currentSide = currentSide === CAMP_TYPES.ALLY ? CAMP_TYPES.ENEMY : CAMP_TYPES.ALLY;
        }

        finalizeDeaths(A);
        finalizeDeaths(B);
        const endStateTransitions = [];
        eventBus.emit(SIGNAL_TYPES.ON_ROUND_END, { A, B, log, forced: false, declarations: endStateTransitions });
        for (const decl of endStateTransitions) {
            if (!A._pendingStateTransitions) A._pendingStateTransitions = [];
            const dedupeKey = decl.type + ':' + (decl.unit?.uid || decl.sister?.uid || '');
            const exists = A._pendingStateTransitions.some(d => (d.type + ':' + (d.unit?.uid || d.sister?.uid || '')) === dedupeKey);
            if (!exists) A._pendingStateTransitions.push(decl);
        }
        resolveDeaths(A, B, log);
        const stepEvents = flushBattleEvents();
        // 胜负判定唯一出口（团灭 / 不争）；平局只在整回合走完后由 finalizeRoundEnd 判
        const verdict = judgeWinner(A, B, round, { checkNoContend: true, checkMaxRound: false });
        const winner = verdict.winner;
        const done = verdict.done;
        if (verdict.noContendNames) {
            pushFact(log, FACT_TYPES.NO_CONTEND, { unitName: verdict.noContendNames });
        }

        if (winner) {
            eventBus.emit(SIGNAL_TYPES.ON_ROUND_END, { A, B, log, forced: true });
            const winPendingDecls = [];
            if (A._pendingStateTransitions) { winPendingDecls.push(...A._pendingStateTransitions); A._pendingStateTransitions = []; }
            if (B._pendingStateTransitions) { winPendingDecls.push(...B._pendingStateTransitions); B._pendingStateTransitions = []; }
            const seenKeys = new Set();
            for (const decl of winPendingDecls) {
                const key = decl.type + ':' + (decl.unit?.uid || decl.sister?.uid || '');
                if (seenKeys.has(key)) continue;
                seenKeys.add(key);
                const wSpec = getStateTransitionSpec(decl.type);
                if (wSpec && wSpec.deferred) wSpec.dispatch(roundComps, decl, A, B, log);
            }
        }

        yield makeStep(log, stepEvents, winner, done);
        log = [];
        if (done) return;
    }

    // 蓄意轰拳瞄准窗口：行动循环结束后、收尾结算前，若寒离飒蓄力到期且 ui 模式，先 yield 一个空标记步。
    //   播放层此时弹瞄准黑幕，把 _hlsAim* 写进 step 单位（与本 generator 的 A/B 同引用），收尾结算即读到。
    //   ui:false（headless）不 yield，结算走随机前排兜底。
    if (ui && [...A, ...B].some(u => u && u.alive && u.state && (u.state._hlsCharging || 0) >= 2)) {
        const aimStep = makeStep([], []);
        aimStep.hanlisaAimWindow = true;
        yield aimStep;
    }

    const allPendingDecls = [];
    if (A._pendingStateTransitions) { allPendingDecls.push(...A._pendingStateTransitions); A._pendingStateTransitions = []; }
    if (B._pendingStateTransitions) { allPendingDecls.push(...B._pendingStateTransitions); B._pendingStateTransitions = []; }
    const seenKeys2 = new Set();
    for (const decl of allPendingDecls) {
        const key = decl.type + ':' + (decl.unit?.uid || decl.sister?.uid || '');
        if (seenKeys2.has(key)) continue;
        seenKeys2.add(key);
        const eSpec = getStateTransitionSpec(decl.type);
        if (eSpec && eSpec.deferred) eSpec.dispatch(roundComps, decl, A, B, log);
    }

    // 圣火令主动（2026-11-19 老板拍板）：暂停中提交的动作必须在「回合结束」之前结算。
    //   旧版只在 makeStep 开头消费，回合最后一手之后才提交的令会被塞进回合结束之后，看起来像「用了令反而先结束回合」。
    consumeHexActions(A, B, log);
    drainLastStandFacts(log);

    // 整回合收尾广播（每回合仅一次）：所有单位行动完、回合结束结算之前。
    //   「回合结束前」类机制（炎魔狮王·炎爆）挂这里；ON_ROUND_END 是每次出手后广播，不能用于每回合一次的效果。
    eventBus.emit(SIGNAL_TYPES.ROUND_SETTLED, { A, B, log });

    // 回合末伤害必须先落地再判胜负（V6.4.2，2026-12-06 报「毒死最后一人仍进下一回合并弹选 Buff」）：
    //   ROUND_SETTLED 里的毒发/炎爆打到 0 血时，applyStatChange 只挂 state._pendingDeath，alive 仍是 true；
    //   而判胜负（finalizeRoundEnd → judgeWinner → teamAliveOrPending）看的正是 alive。
    //   旧顺序 resolveDeaths 在 ROUND_SETTLED 之前 → 毒死的最后一人没被算死，判出「无人获胜」继续下一回合。
    //   因此统一为：ROUND_SETTLED → resolveDeaths → 判胜负 → finalizeRoundEnd。
    resolveDeaths(A, B, log);

    const { winner, done, endEvents } = finalizeRoundEnd(A, B, { log, round });
    yield makeStep(log, endEvents, winner, done);
}

// 胜负判定唯一出口：团灭 / 不争 / 平局。
// 两个开关是为了让两个调用点的行为逐字不变（不是兜底，是两处语义本来就不同）：
//   checkNoContend：步末 true（不争 = 明教胜）；回合末 false（不争只在步末判，回合末不重复判）
//   checkMaxRound ：步末 false（平局只在整回合走完后判）；回合末 true
function judgeWinner(A, B, round, { checkNoContend = true, checkMaxRound = false } = {}) {
    const aAlive = teamAliveOrPending(A);
    const bAlive = teamAliveOrPending(B);
    if (!aAlive) return { winner: '六大派', done: true, noContendNames: null };
    if (!bAlive) return { winner: '明教', done: true, noContendNames: null };
    if (checkNoContend) {
        const bAliveUnits = B.filter(u => u.alive);
        if (bAliveUnits.length > 0 && bAliveUnits.every(u => u.noContend)) {
            // 名字去重，防止日志里出现「张三丰、张三丰」的滑稽画面
            const names = [...new Set(bAliveUnits.map(u => u.name))].join('、');
            return { winner: '明教', done: true, noContendNames: names };
        }
    }
    if (checkMaxRound && round >= C.MAX_ROUND) return { winner: '平局', done: true, noContendNames: null };
    return { winner: null, done: false, noContendNames: null };
}

function finalizeRoundEnd(A, B, ctx) {
    [A, B].forEach(team => {
        for (let i = team.length - 1; i >= 0; i--) {
            const u = team[i];
            u.state._resting = false;
        }
    });

    destroyHorse(A, ctx.log); destroyHorse(B, ctx.log);

    // 胜负判定唯一出口（团灭 / 平局）；不争只在步末判，回合末不重复判
    // 回合最后一手阵亡时 pending 复活者不算团灭，让流程进入下一回合由 flushHolyFireRoundStart 兜底复活后再定胜负
    const verdict = judgeWinner(A, B, ctx.round, { checkNoContend: false, checkMaxRound: true });
    const winner = verdict.winner;
    const done = verdict.done;

    eventBus.emit(SIGNAL_TYPES.ON_ROUND_END, { A, B, log: ctx.log, forced: true });

    if (winner) {
        // 平局不清场：原写法 `winner === '明教' ? B : A` 把「平局」归进了 else 分支，
        //   平局时整队明教被 killUnit 标死 → 格子上挂出一片死亡特效（老板 2026-11-23 报）。
        //   平局双方都没输，谁都不该演死亡。
        const losers = winner === '明教' ? B : (winner === '六大派' ? A : []);
        losers.forEach(u => {
            // 终局清场也要留死亡事实（字段与 resolveDeaths 完全一致：uid/name/camp/reason/hpBefore/hpAfter）。
            //   只对清场时仍活着的单位记账：已阵亡者早在 resolveDeaths 落过 UNIT_DEATH，重复记会多出死亡。
            const wasAlive = u.alive;
            const hpBefore = u.hp;
            // 死亡收口统一走 killUnit（内部 ignoreCap=true：这是状态收口而非受伤，不能被 _dmgCap 截断，否则死者 hp>0）
            killUnit(u, null, '战斗结束');
            u.alive = false;
            u.state._isDead = true;
            emitEvent(u, UNIT_EVENT_TYPES.HP_CHANGE, { hp: 0, maxHp: u.maxHp, alive: false, atk: getStat(u, 'atk'), def: getStat(u, 'def'), _isDead: true });
            if (wasAlive) {
                pushFact(ctx.log, FACT_TYPES.UNIT_DEATH, {
                    uid: u.uid, name: u.name, camp: u.camp,
                    reason: '终局清场', hpBefore, hpAfter: u.hp
                });
            }
        });
    }

    pushFact(ctx.log, FACT_TYPES.ROUND_END, { round: ctx.round });

    const endEvents = flushBattleEvents();

    finalizeDeaths(A);
    finalizeDeaths(B);
    return { winner, done, endEvents };
}

// ═══════════════════════════════════════════════════════════════
// 圣火令主动使用（2026-11-13 · 一局一次）
//   玩家拖圣火令落到红血单位 → ui/723 调 submitHexAction 入队
//   → 下一次 makeStep 时 consumeHexActions 消费 → 本步 log 末尾追加 fact
//   为什么是队列：UI 层只有 UI 镜像、拿不到引擎活体单位，
//   必须等 generator 的 A/B 拿得到时再结算。
// ═══════════════════════════════════════════════════════════════
let _pendingHexActions = [];

export function submitHexAction(uid, mode) {
    if (!uid || (mode !== 'heal' && mode !== 'dmg')) return false;
    _pendingHexActions.push({ uid, mode });
    return true;
}

export function clearPendingHexActions() {
    _pendingHexActions = [];
}

function consumeHexActions(A, B, log) {
    if (_pendingHexActions.length === 0) return;
    const batch = _pendingHexActions;
    _pendingHexActions = [];
    for (const { uid, mode } of batch) {
        const target = [...A, ...B].find(u => u.uid === uid && u.alive);
        if (!target) continue;
        applyHexActive(A, B, target, mode, log);
    }
}

// 直接结算（供消费队列或未来直接调用；本函数不做次数校验，由 UI 层保证一局一次）
export function applyHexActive(A, B, target, mode, log) {
    if (!target || !target.alive) return false;
    const maxHp = getStat(target, 'maxHp');
    if (maxHp <= 0) return false;
    const hpBefore = target.hp;
    if (mode === 'heal') {
        const heal = Math.floor(maxHp * 0.30);
        applyStatChange(target, 'hp', heal, null, '圣火令·救援');
        pushFact(log, FACT_TYPES.HEX_ACTIVE_HEAL, {
            unitUid: target.uid, unitName: target.name, camp: target.camp,
            heal, hpBefore, hpAfter: target.hp, maxHp
        });
        return true;
    }
    if (mode === 'dmg') {
        const dmg = Math.floor(maxHp * 0.15);
        const isExecute = (hpBefore / maxHp) < 0.10;
        applyStatChange(target, 'hp', -dmg, null, '圣火令·打击');
        if (isExecute && target.hp > 0) {
            target._lastDamageType = DAMAGE_TYPES.EXECUTE;
            killUnit(target, null, '圣火令斩杀');
        }
        pushFact(log, FACT_TYPES.HEX_ACTIVE_DMG, {
            unitUid: target.uid, unitName: target.name, camp: target.camp,
            dmg, hpBefore, hpAfter: target.hp, maxHp, isExecute
        });
        return true;
    }
    return false;
}