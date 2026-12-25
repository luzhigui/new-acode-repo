// core/210-battle-round.js — 回合主循环（prepareRoundStart 六阶段 / 行动队列 / 收尾结算；前期子函数已迁 core/227）
// 预估字节数：约 33.7 KB（34496 字节）
// V6.9.2 | 2026-12-24 范遥潜伏跳过行动不切阵营（机会留给队友）、不消耗额外行动配额
// V6.9.3 | 2026-12-24 pendingAttach 改按蝴蝶职业判据，不再点名小昭身份
export const VER = 'core/210-battle-round.js V6.9.3';
import { isHorseUnit } from './232-unit-kind.js';
import { CONFIG } from './201-config-5v5-test.js';
import { isBlocked, resolveTargetRelation, isEffectivelyAlive, teamOf, enemyTeamOf, getActionBlock } from './203-battle-utils.js';
import { logBuffSummary } from './204-buff-system.js';
import { getRoundFactDrainHooks, getAfterPassActionHooks, getMeleeBlockExemptHooks, getPreActionWindowHooks, getPostActionWindowHooks } from './219-mechanic-registry.js';
import { destroyHorse } from './205-battle-horse.js';
import { getStateTransitionSpec } from './208-registry-elite.js';
import { processUnitAttack } from './209-battle-attack.js';
import { eventBus } from '../infra/101-event-bus.js';
import { finalizeDeaths, emitEvent, applyStatChange, killUnit, setBattleRng, setPresentationRng, getStat, stealHealByHook, getTimedShieldTotal } from './214-battle-shared.js';
import { FACT_TYPES, UNIT_EVENT_TYPES, CAMP_TYPES, SIGNAL_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { flushBattleEvents, pushFact } from '../infra/102-core-utils.js';
import { SeededRNG } from '../infra/102-core-utils.js';
import { resolveDeaths } from './211-battle-attack-steps.js';
import { consumeHexActions } from './224-hex-actions.js';
import { teamAliveOrPending, guardStatWrite, resetStatGuardWarnings, clearRoundEntries, spawnHorsesAndPickDoubleStrike, prepareRoundSpawns, installRoundMechanics, prepareSoulDrain, applyTeamRoundBuffs } from './227-battle-round-prep.js';
import { hasEffectInstance } from './248-effect-instances.js';



const C = CONFIG;

function prepareRoundStart(A, B, state, ctx) {
    clearRoundEntries(A, B, state, ctx);
    // 召唤物优先级：雄鹰(carry) > 众志成城补员 > 巨马(拒马)。必须保证雄鹰先占 5 号位，防被其他召唤物挤占。
    prepareRoundSpawns(A, B, state, ctx);
    const ds = spawnHorsesAndPickDoubleStrike(A, B, state, ctx);
    if (globalThis.__DBG_DOUBLE_STRIKE) console.log('[dbg] ds =', ds && ds.unitUids, ds && ds.enemyUids);
    const { roundComps } = installRoundMechanics(A, B, state, ctx, ds);
    prepareSoulDrain(A, B, ctx);

    A._butterflyTriggered = false;
    A._mindControlTriggered = false;
    // 摄魂逆风补偿用：本回合双方存活单位数快照（非马，与 L60/67 挑人、苦练「全队非马存活单位」同口径）
    const aliveCountA = A.filter(x => x.alive && !isHorseUnit(x)).length;
    const aliveCountB = B.filter(x => x.alive && !isHorseUnit(x)).length;

    const alive = { A: aliveCountA, B: aliveCountB };
    applyTeamRoundBuffs(A, B, state, ctx, alive, true);
    applyTeamRoundBuffs(B, A, state, ctx, alive, false);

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
    resetStatGuardWarnings();   // 跨局不串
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
        for (const fn of getRoundFactDrainHooks()) fn(logs);
        const frozenValues = {};
        for (const u of [...A, ...B]) {
            frozenValues[u.uid] = {
                atk: getStat(u, 'atk'),
                def: getStat(u, 'def'),
                maxHp: getStat(u, 'maxHp'),
                hp: u.hp,
                // 护盾三池合计（蓄力临时 + 九阳永久 + 胡青牛限时）：与攻防同源冻结，
                //   否则界面只能读上一步快照，表现为「刷盾慢一步」（寒离飒蓄力实测）
                shield: (u.state?._shield || 0) + (u.state?._permShield || 0) + getTimedShieldTotal(u),
                // 徽章/状态图标同源冻结（2026-12-16）：计数胶囊（3击/七伤/融会）与 🦠毒 / 🌿回春 / 👗女装
                //   同样每步可能变，不冻结就只读得到上一步快照，表现为「图标/胶囊晚一步」
                badge: {
                    attackCount: (u.state && u.state._attackCount) || 0,
                    qiShangCount: (u.state && u.state._qiShangCount) || 0,
                    nearAtk: u.nearAtkCount || 0,
                    duJiActive: !!(u.state && u.state._duJiPoison
                        && ((u.state._duJiPoison.defDown && u.state._duJiPoison.defDown.rounds > 0)
                            || (u.state._duJiPoison.atkDown && u.state._duJiPoison.atkDown.rounds > 0))),
                    hasHcStacks: !!(u.state && Array.isArray(u.state._hcStacks) && u.state._hcStacks.length > 0),
                    crossdress: hasEffectInstance(u, 'doubleFaceDisguise', { live: true })   // 2026-12-25：女装改读效果卡实例（core/248）
                }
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
    for (const u of [...A, ...B]) guardStatWrite(u);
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
        // 状态迁移通用分发：路由表在 modules/317 注册，deferred 的攒下回合、即时的当场执行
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
        const skippedSteps = [];

        for (const u of sortedByPos) {
            const fullAllySide = teamOf(u, A, B);
            const fullEnemySide = enemyTeamOf(u, A, B);
            // 连击/嗜血等「无视遮挡」判定走 219 注册面，本文件不点名具体海克斯
            const myHostUids = u.camp === CAMP_TYPES.ALLY ? doubleStrikeUnitUids : enemyDoubleStrikeUids;
            const isMeleeBlockExempt = getMeleeBlockExemptHooks().some(fn => fn(u, fullAllySide, { doubleStrikeUids: myHostUids }));
            // 带「癫」的角色无视遮挡，强行参战
            const isCrazyHost = !!(u.state && u.state._isCrazy);

            // 可行动判据唯一入口 core/203 getActionBlock：受控 / 零攻 / 生生不息 / 飞天附身 / 遮挡全在那一处判
            const block = getActionBlock(u, {
                phase: 'round',
                team: fullAllySide,
                meleeBlockExempt: isMeleeBlockExempt || isCrazyHost
            });
            if (block) { passUnits.push({ unit: u, reason: block.label }); continue; }
            const decl = { priority: 0, skip: false, pass: false, jumpConsume: false };
            // log 随载荷下发：先机插队公告由组件（modules/327）推 SKILL_ANNOUNCE，core 不认识杨逍
            // 候选独立日志桶：skip 的公告/PASS 独立成步，其余候选的日志仍并回主 log
            const selectLog = [];
            eventBus.emit(SIGNAL_TYPES.BEFORE_ACTION_SELECT, { unit: u, declaration: decl, allySide: fullAllySide, enemySide: fullEnemySide, log: selectLog });
            // 组件声明 skip = 本回合不行动：必须就地消费掉行动权，否则该单位一直 alive && !_acted，
            //   外层 while 永不退出（小昭·妹蜘蛛卵卡死即此因）。
            //   同时补一条与下方 passEntry 同结构的 PASS fact（回合末不变量要求行动权有账）。
            //   独立成步：播完立刻 syncStoreFromStep，蓄力刷盾/状态不必等下一家出手播完才上屏。
            if (decl.skip) {
                u.state._acted = true;
                selectLog.push({ factType: FACT_TYPES.PASS, data: { unit: { uid: u.uid, name: u.name, camp: u.camp, pos: u.pos, hp: u.hp }, reason: u.state._spiderEgg ? '蜘蛛卵结茧' : '组件声明skip', hpBefore: u.hp, hpAfter: u.hp, actualHeal: 0, events: [] } });
                skippedSteps.push(selectLog);
                continue;
            }
            if (selectLog.length) log.push(...selectLog);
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

    if (queue.length === 0) return { actingUnit: null, passEntry: null, skippedSteps, isPriorityAction: false, consumed: [] };
    const head = queue[0];
    if (head.isPass) return { actingUnit: null, passEntry: { unit: head.unit, reason: head.reason }, skippedSteps, isPriorityAction: false, consumed: [] };
    // 插队只改顺序、不消费任何人
    return { actingUnit: head.unit, passEntry: null, skippedSteps, isPriorityAction: head.priority > 0, consumed: [] };
    }

    let currentSide = state._firstSide || CAMP_TYPES.ENEMY;

    // 待死单位（hp 已归零、_pendingDeath=true，等 resolveDeaths 清）不算「还有未行动的人」：
    //   只判 alive 会让循环永远为真（这类单位 alive 仍是 true、_acted 也不会被置），
    //   而它们又选不出可行动目标 → 阵营来回切换、死循环或拖到回合上限。
    //   真正死亡由本轮末尾的 finalizeRoundEnd → resolveDeaths 统一落地。
    while (
        A.some(u => isEffectivelyAlive(u) && !u.state._acted) ||   // 已死/待死统一判据：core/203 isEffectivelyAlive
        B.some(u => isEffectivelyAlive(u) && !u.state._acted)
    ) {
        const currentTeam = currentSide === CAMP_TYPES.ALLY ? A : B;
        // 首个友方回合相位：回合组件实现 onFirstAllyTurn 钩子（组件自找目标触发附身），
        //   返回 true = 插播一段演出，主循环 yield 一步
        // 补：衍生技/召唤在中盘才拉出小昭·姊时，_butterflyTriggered 早已置位 → 她整场不附身。
        //   因此只要场上出现「从未附身过」的姊，就再给一次相位（组件内部仍按 fsm 状态去重）。
        const pendingAttach = A.some(u => u && u.alive && u.role === ROLE_TYPES.BUTTERFLY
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
        const candidates = currentTeam.filter(u => isEffectivelyAlive(u) && !u.state._acted).sort((a, b) => a.pos - b.pos);
        if (candidates.length === 0) {
            currentSide = currentSide === CAMP_TYPES.ALLY ? CAMP_TYPES.ENEMY : CAMP_TYPES.ALLY;
            continue;
        }
        const orderResult = resolveActionOrder(candidates, log);
        // 组件声明 skip 的独立步：先播完并 yield 一步，播放层本步收口即 syncStoreFromStep，
        //   蓄力刷盾等状态当场刷新，不再等下一家攻击步播完才补上（寒离飒「刷盾慢一步」）。
        if (orderResult.skippedSteps && orderResult.skippedSteps.length > 0) {
            for (const skipLog of orderResult.skippedSteps) {
                const skipEvents = flushBattleEvents();
                yield makeStep(skipLog, skipEvents);
            }
        }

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
            eventBus.emit(SIGNAL_TYPES.ON_UNIT_ACTED, { unit, A, B, allySide: currentTeam, enemySide: resolveTargetRelation(unit, A) === 'enemy' ? A : B, log });
            if (unit.state && unit.state._charmedBy) unit.state._charmedBy = null;   // 魅惑一次性改目标：本次行动结束即清

            // PASS 分支行动后钩子统一走 219 注册面（如张三丰 endlessBreath 触发惑心）
            for (const fn of getAfterPassActionHooks()) fn({ unit, currentTeam, A, B, log });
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
        if (unit.state && unit.state._charmedBy) unit.state._charmedBy = null;   // 魅惑一次性改目标：上次行动残留清零再选边
        const unitOnB = resolveTargetRelation(unit, A) === 'enemy';
        let allySide = unitOnB ? B : A;
        let enemySide = unitOnB ? A : B;

        unit.state._blocked = isBlocked(unit, allySide);
        unit.survivedRounds++;
        emitEvent(unit, UNIT_EVENT_TYPES.HP_CHANGE, { hp: unit.hp, maxHp: unit.maxHp, alive: unit.alive, atk: getStat(unit, 'atk'), def: getStat(unit, 'def'), survivedRounds: unit.survivedRounds });

        // 张无忌专属·我命由我（2026-11-13）：张无忌出手前 yield 一个选目标窗口。
        //   播放层（player/503）弹拖拽，把 _manualTargetUid 写进 step 单位（与 generator A/B 同引用），
        //   随后的 processUnitAttack → selectAttackTarget 优先读手动目标；出手后清理。
        //   headless（ui=false）不 yield；快进/全自动在播放层门控放行（512）。
        // 行动前交互窗口走 219 注册面（如张无忌手动选目标）
        if (ui) {
            for (const fn of getPreActionWindowHooks()) {
                const payload = fn(unit, allySide, enemySide, A, B, log);
                if (!payload) continue;
                const pickStep = makeStep([], []);
                Object.assign(pickStep, payload);
                yield pickStep;
            }
        }
        // 范遥·毁容潜伏：潜伏跳过不算一次出手，不能把本轮行动机会切给对面（应继续轮到己方队友）
        const lurkingSkip = !!(unit.state && unit.state._lurking);
        processUnitAttack(unit, allySide, enemySide, log, A, B, state, doubleStrikeUnitUids?.[0] ?? null);
        if (unit.state && unit.state._manualTargetUid) delete unit.state._manualTargetUid;
        resolveDeaths(A, B, log);
        // 行动完成广播（攻击成功/未命中/被闪避都算走完一次）；带 A/B 供武痴在本组末结算群体属性变化
        eventBus.emit(SIGNAL_TYPES.ON_UNIT_ACTED, { unit, A, B, allySide, enemySide, log });
        if (unit.state && unit.state._charmedBy) unit.state._charmedBy = null;   // 魅惑一次性改目标：本次行动结束即清

        // 行动后交互窗口走 219 注册面（如杨逍左使令牌）
        if (ui) {
            for (const fn of getPostActionWindowHooks()) {
                const w = fn(unit, allySide, enemySide, A, B, log);
                if (!w) continue;
                const tokenStep = makeStep([], []);
                Object.assign(tokenStep, w.stepPayload);
                yield tokenStep;
                w.after(unit, allySide, tokenStep);
            }
        }

        // 额外行动配额：本次行动消耗一次，恢复行动力（本轮不再行动，下轮同阵营再出手）
        if (!lurkingSkip && (unit.state._extraActions || 0) > 0) {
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

        if (!isPriorityAction && !lurkingSkip) {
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
    for (const fn of getRoundFactDrainHooks()) fn(log);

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
