import { getAllAbilityCards } from './247-ability-context.js';
// core/227-battle-round-prep.js — 回合前期子函数（阶段1~6：清理/召唤/安装/摄魂/团队加成），从 core/210 拆出
// 预估字节数：约 16.7 KB（17058 字节）
// V1.2.1 | 2026-12-29 圣火待复活判定改读 state._effects 中 holyFireLedger
// V1.2.0 | 2026-12-28 Q7：技能卡 roundComponents 改为工厂循环本地快照合并，不回写 208 共享 Map
export const VER = 'core/227-battle-round-prep.js V1.2.1';

import { getGameData } from './201-config-5v5.js';
import { resetStateFields } from './218-state-keys.js';
import { getAuraBonuses } from './203-battle-utils.js';
import { registerWarriorBreakDefense, registerRangedGrowth, registerFortifyShield, registerWarriorExecute, registerDoubleStrike } from './230-battle-role-hooks.js';
import { installBuffMechanics } from './204-buff-system.js';
import { getTeamRoundBuffAppliers, getRoundSpawnHooks, getRoundInstallHooks, getRoundPrepHooks, getTeamRoundPrepHooks, getTeamRoundUnitDebuffAppliers, getDoubleStrikePickers } from './219-mechanic-registry.js';
import { spawnHorse } from './205-battle-horse.js';
import { clearEliteDodgeRules } from './221-registry-dodge.js';
import { clearTargetFilters } from './207-target-strategies.js';
import { installDeclaredSkills, installFromGameData } from './216-skill-mechanisms.js';
import { resolveRoundStatGrants } from './217-effect-handlers.js';
import { clearAllWatchers } from './220-unit-watch.js';
import { getEliteFactories, getRoundComponentNames, getBuffRoundTransformers, getRoundHooks } from './208-registry-elite.js';
import { eventBus } from '../infra/101-event-bus.js';
import { beginAbilityRound, stageAbilityTriggersForRound, runAbilityCardInstalls } from './247-ability-context.js';
import { resetEffectMountRound, mountEffectInstancesForRound } from './248-effect-instances.js';
import { emitFullUnitState, emitHpChange, addMod, removeModsByTTL, refreshMaxHp, tickTimedShields } from './214-battle-shared.js';
import { FACT_TYPES, UNIT_EVENT_TYPES, CAMP_TYPES, SIGNAL_TYPES } from '../infra/106-battle-enums.js';
import { flushBattleEvents, setBattleState, pushFact } from '../infra/102-core-utils.js';
import { resolveDeaths } from './211-battle-attack-steps.js';

// 属性告警台账：模块级，跨回合、跨 clone 持久（挂 unit 上会被 clone 跳过，退化成每回合一次）
const _statGuardWarned = new Set();
export function resetStatGuardWarnings() { _statGuardWarned.clear(); }

// 圣火不熄与判负时序（方案 A·新语义）：阵亡当帧只记 state._holyFire='pending'，
//   真正复活落位要等「下一个行动步开头」的 BEFORE_STATE_TRANSITION（core/204 flushHolyFire）；
//   而团灭判定在当步末就执行 —— 最后一名单位阵亡时战斗当场结束，排队的复活永远等不到那一步。
//   新语义：有排队复活的单位视作「未死透」，不参与团灭判定，让流程走到复活落位再定胜负。
//   不会无限延长：落位失败（9 格全被活人占）时 reviveHolyFireUnit 首行已把标记改成 'used'。
export function isRevivePending(u) {
    return !!((u.state._effects || []).some(e => e && e.kind === 'holyFireLedger' && (e.teamMark === 'pending' || e.selfMark === 'pending')));
}
export function teamAliveOrPending(team) {
    return team.some(u => u.alive || isRevivePending(u));
}

// 战斗期属性写入守卫：直赋 unit.atk/def/maxHp 即告警（规则：必须走 addMod）
// 合法的内部直写点用 unit._allowStatWrite 临时放行；只告警、不阻断，同单位同属性一局只报一次。
export function guardStatWrite(unit) {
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
export function clearRoundEntries(A, B, state, ctx) {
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
            pushFact(ctx.log, FACT_TYPES.SKILL_ANNOUNCE, { unitName: u.name, unitUid: u.uid, camp: u.camp, skillName: '见死不救', note: `🛡️ ${u.name} 的限时护盾到期，剩余 ${Math.round(expiredShield)} 点消散`, line: true, floatText: '🛡️', floatUid: u.uid });
        }
    }

    setBattleState('currentBattleState', null);
    flushBattleEvents();

    pushFact(ctx.log, FACT_TYPES.ROUND_START, { round: ctx.round });
}

// 阶段2：双方刷马 + 选双击单位。
export function spawnHorsesAndPickDoubleStrike(A, B, state, ctx) {
    const teamHorseA = spawnHorse(A, ctx.log, B);
    if (teamHorseA) {
        pushFact(ctx.log, FACT_TYPES.HORSE_SUMMON, { pos: teamHorseA.pos, horseUid: teamHorseA.uid, horseName: teamHorseA.name, horseTaunt: '嘶——！' });
    }
    const teamHorseB = spawnHorse(B, ctx.log, A);
    if (teamHorseB) {
        pushFact(ctx.log, FACT_TYPES.HORSE_SUMMON, { pos: teamHorseB.pos, horseUid: teamHorseB.uid, horseName: teamHorseB.name, horseTaunt: '嘶——！' });
    }

    let unitUids = [];
    let enemyUids = [];
    // 连击选人走 219 注册面（随机流顺序与旧逻辑逐行一致）
    for (const fn of getDoubleStrikePickers()) {
        const picked = fn({ A, B, ctx });
        if (picked && picked.unitUids) unitUids = picked.unitUids;
        if (picked && picked.enemyUids) enemyUids = picked.enemyUids;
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
export function prepareRoundSpawns(A, B, state, ctx) {
    // 圣火令增强迁 modules/317：回合开始 buff 变换器注册面，同位置同条件画 rng（序不变，基线二分保障）；
    //   无增强者在变换器内部走默认行列重画
    for (const [buffKey, transformBuff] of getBuffRoundTransformers()) {
        state.activeBuffs = state.activeBuffs.map(b => (b.key === buffKey ? transformBuff(b, ctx.rng, A, B) : b));
    }
    A._activeBuffs = state.activeBuffs.filter(b => b.target === CAMP_TYPES.ALLY || !b.target);
    B._activeBuffs = state.activeBuffs.filter(b => b.target === CAMP_TYPES.ENEMY);
    // 圣火令统一在下面的回合开始循环里施加，此处不再重复登记词条
    // 回合开头召唤（雄鹰 → 众志补员 → 妹永久补员 → 快来护驾 → 召唤谢逊）统一走 219 注册面，顺序=注册顺序；
    //   必须早于下方组件工厂循环，召出来的单位当回合才能挂上精英技能。
    for (const fn of getRoundSpawnHooks()) fn({ A, B, log: ctx.log, state, ctx });
}

// 阶段4：清裁判登记 → 注册本回合战斗机制 → 实例化回合组件 → 装声明技能/数据表。
export function installRoundMechanics(A, B, state, ctx, ds) {
    eventBus.clearAll();
    // 每回合 A/B 都是新克隆，上一回合的裁判登记（闭包引用旧对象）作废，必须清空重登
    clearAllWatchers();
    // 技能卡账本（core/247）/ 效果卡实例（core/248）：清上回合被授予的技能卡与挂载令牌，清空本回合卡实例清单
    beginAbilityRound(A, B);
    resetEffectMountRound();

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
    registerDoubleStrike(eventBus, ds.unitUids, A, A._activeBuffs);
    registerDoubleStrike(eventBus, ds.enemyUids, B, B._activeBuffs);
    // 回合安装钩子（背水队伍引用、飞行再生监听等）统一走 219 注册面
    for (const fn of getRoundInstallHooks()) fn({ eventBus, A, B, log: ctx.log });

    // 技能卡（core/247）分段安装：① 先挂原生卡触发器（冷谦这类监听出招账本者先就位）
    stageAbilityTriggersForRound(eventBus, A, B, ctx.log, { granted: false });
    // 上一回合留下的效果卡实例继续生效（女装倒数 / 断锤形态 / 范遥潜伏）
    mountEffectInstancesForRound(eventBus, A, B, ctx.log);

    // 元机制 / 技能机制先装（2026-12-13 阶段 B 修）：冷谦这类「监听全场发动」的机制由 installFromGameData 注册，
    //   原先排在组件工厂循环之后 —— 空见在自己的 register() 里就挂护罩并推 SKILL_ACTIVATED，
    //   那一刻冷谦的钩子还没注册，第 1 口的发动直接漏掉（实测 8 发 7 咬，差的正是安装期那一条）。
    //   先装机制、再装组件：监听全场者先就位，组件在自己 install 期产生的信号也能被接住。
    //   （2026-12-25：空智偷学在这里把敌方技能卡授予空智 → _grantedAbilities）
    installFromGameData(eventBus, A, B, ctx.log, getGameData());
    // ② 再挂本回合被授予的卡（空智偷来的卡）触发器，然后统一跑所有卡的 onInstall（空见护罩/杨逍选敌旗/范遥潜伏实例）
    stageAbilityTriggersForRound(eventBus, A, B, ctx.log, { granted: true });
    runAbilityCardInstalls();
    // ③ onInstall 里新挂出的效果卡实例（范遥潜伏等）立刻补挂
    mountEffectInstancesForRound(eventBus, A, B, ctx.log);

    // 工厂循环：回合组件标记在 modules 侧注册（core/208 注册面），引擎按「工厂名+camp」识别——
    //   每轮首个存活同名单位实例化一次、每个同名单位都 register，实例保留供主循环相位调度（不收 declarations）。
    // 线A-4：技能卡声明的回合相位组件（小昭·蝶蛛双形）与本回合显式注册表做本地快照合并，
    //   不回写 208 共享 Map（Q7：避免跨回合/跨局污染共享注册表）
    const factories = new Map(getEliteFactories());
    const roundCompSpecs = new Map(getRoundComponentNames());
    for (const card of getAllAbilityCards()) {
        for (const rc of (card.roundComponents || [])) {
            if (!rc || !rc.factoryName || typeof rc.factory !== 'function') continue;
            factories.set(rc.factoryName, rc.factory);
            roundCompSpecs.set(rc.factoryName, rc.camp);
        }
    }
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

// 阶段5：重置每单位状态字段 → 摄魂点名 → 发 ON_ROUND_START 结算属性授予。
export function prepareSoulDrain(A, B, ctx) {
    // 回合收尾的毒伤/灼烧只标 _pendingDeath，没人行动就不会结算；先补一次死亡结算，
    //   否则圣火不熄等复活钩子在本回合 ON_ROUND_START 认不到死者（2026-12-01 老板报：张中回合末毒死不复活）
    resolveDeaths(A, B, ctx.log);
    A.forEach(u => { if (u.alive) resetStateFields(u.state); });
    B.forEach(u => { if (u.alive) resetStateFields(u.state); });

    // 回合开始前重置钩子（妹永久摄魂点名等）走 219 注册面
    for (const fn of getRoundPrepHooks()) fn({ A, B, log: ctx.log, round: ctx.round, rng: ctx.rng });

    const roundStatDeclarations = [];
    eventBus.emit(SIGNAL_TYPES.ON_ROUND_START, { A, B, log: ctx.log, declarations: roundStatDeclarations });
    resolveRoundStatGrants(roundStatDeclarations);
    // 回合开始的声明式掉血（蹦蹦寒毒 / 玄冥寒毒等）要当场结算死亡：否则 hp 归零仍 alive，
    //   整回合 0 血挂着、无死亡特效，要等本回合末尾才清（2026-12-02 老板报的「0血存在着」）。
    resolveDeaths(A, B, ctx.log);
}

// 阶段6：对单队施加回合 per-unit 加成。
export function applyTeamRoundBuffs(team, enemy, state, ctx, alive, isAlly) {
    const buffs = team._activeBuffs || [];
    const enemyBuffs = enemy._activeBuffs || [];
    const casterAlive = isAlly ? alive.B : alive.A;
    const targetAlive = isAlly ? alive.A : alive.B;
    const teamEnv = { state, log: ctx.log, isAlly, round: ctx.round, casterAlive, targetAlive };

    // 团队回合准备（摄魂选目标、流云身法跳过等）统一走 219 注册面；内部 RNG 调用顺序与旧 210 逐行一致
    for (const fn of getTeamRoundPrepHooks()) fn(team, enemy, buffs, enemyBuffs, teamEnv);

    // 原则2 单一执行器：团队加成 applier 从 219 注册面取（顺序=注册顺序：圣火令→严阵以待→carry→背水→众志），
    //   本文件不再点名任何具体海克斯；新增团队加成在模块侧注册即可。
    const roundAppliers = getTeamRoundBuffAppliers();
    const debuffAppliers = getTeamRoundUnitDebuffAppliers();

    team.forEach(u => {
        if (!u.alive) return;
        emitHpChange(u, { _stunned: false });

        // 妹背水后不吃团队海克斯：由 331 各 applier 内部自己的闸负责；摄魂保留=敌方减益照挨
        for (const applyFn of roundAppliers) applyFn(u, team, buffs, teamEnv);
        for (const debuffFn of debuffAppliers) debuffFn(u, team, enemy, buffs, enemyBuffs, teamEnv);

        const auraBonuses = getAuraBonuses(u, team, enemy);
        // 数值声明 fact：每存活单位每回合 1 条（两值为 0 也发，供体检对照 aura group 续期）
        pushFact(ctx.log, FACT_TYPES.AURA_APPLY, { unitName: u.name, unitUid: u.uid, camp: u.camp, emptyCol: auraBonuses.emptyCol, bloodAura: auraBonuses.bloodAura });
        if (auraBonuses.emptyCol > 0) addMod(u, 'atk', { source: '空列光环', value: auraBonuses.emptyCol, ttl: 'round', group: 'aura', op: 'add', kind: 'passive' });
        if (auraBonuses.bloodAura > 0) addMod(u, 'atk', { source: '残血光环', value: auraBonuses.bloodAura, ttl: 'round', group: 'aura', op: 'add' , kind: 'passive' });

        emitHpChange(u);

        u.state._xingFenExtraAttacking = false;
    });
}
