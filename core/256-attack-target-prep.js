// core/256-attack-target-prep.js — 攻击主流程阶段一：行动门禁、选敌/锁定/友军误攻、静默回血审计起点（从 core/209 拆出）
// 预估字节数：约 8.7 KB（8933 字节）
// V1.0.1 | 2026-12-28 离开选目标阶段时清掉非本次最终目标木桩的 _woodShareFor 残留（原先只在 buildAttackGroup 清，没打木桩时会留到下一击误报）
// V1.0.0 | 2026-12-25 从 core/209-battle-attack.js 拆出 prepareAttackTarget，以显式 env 入参返回共享状态引用
import { setActed } from './218-state-keys.js';
export const VER = 'core/256-attack-target-prep.js V1.0.1';

import { hasBuff, makeFXSnapshot, isBlocked, canBeTargeted, teamOf, enemyTeamOf, isEffectivelyAlive, getActionBlock, ACTION_GATE_CODES } from './203-battle-utils.js';
import { selectAttackTarget } from './211-battle-attack-steps.js';
import { flushBattleEvents } from '../infra/102-core-utils.js';
import { FACT_TYPES, BUFF_TYPES, UNIT_EVENT_TYPES, CAMP_TYPES, SIGNAL_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { tryAdvanceJavelin, pickFriendlyVictim } from './228-battle-attack-helpers.js';
import { getActionSkipHooks } from './208-registry-elite.js';

export function prepareAttackTarget(env) {
    const { unit, allySide, enemySide, log, A, B, state, lockedTargetUid, lockCtx } = env;
    let target, phantomFact;
    let healLogFrom = 0;
    let healEvtCursor = 0;
    const healTrace = new Map();
    const preFrameDead = new Set();
    // 行动门禁唯一入口 core/203 getActionBlock（phase='attack'）：
    //   已死/待死静默返回（extraRequests 可能带着本击刚被打死的 uid 进来，那种情况下出手会产出
    //   「0 血单位攻击、反击 0 伤害、被反击击杀」的假战报；死亡行已由 resolveDeaths 产出，不补 SKIP 行）；
    //   潜伏 / 受控 / 蛛飞各落对应 SKIP fact，并就地消费行动权。
    const gate = getActionBlock(unit, { phase: 'attack' });
    if (gate) {
        if (gate.code === ACTION_GATE_CODES.DEAD) {
            if (unit && unit.state) setActed(unit, true);
            return { done: true, result: false };
        }
        if (gate.code === ACTION_GATE_CODES.LURKING) {
            // 行动门禁跳过（如潜伏）：只播统一 SKIP 事实，角色成长/专属逻辑由 modules 侧钩子注册
            log.push({ factType: FACT_TYPES.STUN_SKIP, data: { unitName: unit.name, lurking: true, needsSeparator: true } });
            for (const fn of getActionSkipHooks(ACTION_GATE_CODES.LURKING)) {
                try { fn(unit, { log, state, gate }); } catch (e) { /* 机制异常不打断攻击流程 */ }
            }
            setActed(unit, true);
            return { done: true, result: false };
        }
        if (gate.code === ACTION_GATE_CODES.CONTROLLED) {
            log.push({ factType: FACT_TYPES.STUN_SKIP, data: { unitName: unit.name } });
            setActed(unit, true);
            return { done: true, result: false };
        }
        if (gate.code === ACTION_GATE_CODES.SPIDER_AIRBORNE) {
            log.push({ factType: FACT_TYPES.FLY_SKIP, data: { unitName: unit.name } });
            setActed(unit, true);
            return { done: true, result: false };
        }
    }
    // 魅惑一次性改目标：进入新一次攻击先清上次残留（本次攻击内由 BEFORE/AFTER_SELECT_TARGET 重新写）
    if (unit.state && unit.state._charmedBy) unit.state._charmedBy = null;

    // —— 静默回血审计起点 ——
    // 本帧起点血量快照（A/B 全阵）：组内 HP_CHANGE 事件按 uid 逐条比对，血涨了就是一笔静默回血。
    for (const u of [...(A || []), ...(B || [])]) {
        if (!u || u.uid == null) continue;
        healTrace.set(u.uid, { hp: u.hp, maxHp: u.maxHp });   // 2026-11-30 起带 maxHp：成长同步抬血不算静默治疗
        if (!u.alive) preFrameDead.add(u.uid);
    }
    healLogFrom = log.length;
    healEvtCursor = 0;
    // 混乱改目标（女装/幻影伪装/蝶舞迷心）会把这一击拐去打攻击方自己的队友：
    //   连击第二下也必须能锁定队友，不能因为队友不在敌方阵营就被当成「锁定目标已阵亡」白跳。
    //   lockCtx.friendlyFallback：'sameSide'＝继续打队友（女装不忍下手），
    //                              'enemy'＝模仿体没了、误导失效，回到正常选敌（幻影伪装/蝶舞迷心）
    const friendlyFallback = lockCtx ? lockCtx.friendlyFallback : null;
    if (lockedTargetUid) {
        // 补 pendingDeath：连锁带着已归零的 uid 进来时，不该再打
        // 锁定目标也必过 canBeTargeted：旧版只判 alive/_pendingDeath，小昭·妹飞天（_spiderFlying）、
        //   附身中（_flyMode/FSM）照样被锁定命中——血被 core/214 拦下不掉，战报却宣称「造成 17 伤害」。
        const pool = friendlyFallback ? [...enemySide, ...allySide] : enemySide;
        target = pool.find(u => u.uid === lockedTargetUid && canBeTargeted(u)) || null;
        phantomFact = null;
        if (!target && friendlyFallback === 'enemy') {
            // 被模仿/被迷心的那个人已经倒下 → 误导随之失效，第二下改打正常敌人
            const r = selectAttackTarget(unit, enemySide, allySide, log);
            target = r.target;
            phantomFact = r.phantomFact;
        }
        if (!target && friendlyFallback === 'sameSide') {
            // 女装「不忍下手」：原来那个队友打不了了，仍然从攻击方自己队伍里另挑一个
            target = pickFriendlyVictim(unit, allySide);
        }
        if (!target) {
            // 锁定目标已阵亡，跳过行动
            const emptyFact = {
                type: 'emptyTarget',
                attacker: { uid: unit.uid, name: unit.name, camp: unit.camp },
                reason: friendlyFallback === 'sameSide' ? '队友已无可替之人，这一击落空' : '锁定目标已阵亡，跳过行动',
                events: []
            };
            emptyFact.events = flushBattleEvents();
            log.push({ factType: FACT_TYPES.EMPTY_TARGET, data: emptyFact });
            setActed(unit, true);
            return { done: true, result: false };
        }
    } else if (friendlyFallback === 'sameSide') {
        // 连击第二下已无 uid 可锁（首击把队友打死了）：继续打队友，不转去攻击敌人
        target = pickFriendlyVictim(unit, allySide);
        phantomFact = null;
        if (!target) {
            const emptyFact = {
                type: 'emptyTarget',
                attacker: { uid: unit.uid, name: unit.name, camp: unit.camp },
                reason: '队友已无可替之人，这一击落空',
                events: []
            };
            emptyFact.events = flushBattleEvents();
            log.push({ factType: FACT_TYPES.EMPTY_TARGET, data: emptyFact });
            setActed(unit, true);
            return { done: true, result: false };
        }
    } else {
        let targetResult = selectAttackTarget(unit, enemySide, allySide, log);
        target = targetResult.target;
        phantomFact = targetResult.phantomFact;
    }

    if (!target && unit.role === ROLE_TYPES.JAVELIN && !lockedTargetUid) {
        // 标枪专属：射程覆盖不到时向前压一行。前压本身就是这一回合的行动 ——
        //   消耗行动力、本回合不再攻击（老板口径 2026-10-23：移动算一手，不能白嫖一次攻击）。
        //   前压失败（前排满/被免疫挡住）则落到下面 emptyFact 走「无可选目标」休息分支。
        if (tryAdvanceJavelin(unit, allySide, log)) {
            setActed(unit, true);
            return { done: true, result: false };
        }
    }
    if (!target) {
        const emptyFact = {
            type: 'emptyTarget',
            attacker: { uid: unit.uid, name: unit.name, camp: unit.camp },
            reason: '无可选目标，跳过行动',
            events: []
        };
        emptyFact.events = flushBattleEvents();
        log.push({ factType: FACT_TYPES.EMPTY_TARGET, data: emptyFact });
        setActed(unit, true);
        return { done: true, result: false };
    }
    // 只保留本次最终目标木桩的代受标记，清掉其他木桩残留（后续 buildAttackGroup 仍照常消费清理目标木桩标记）
    for (const arr of [allySide, enemySide]) {
        if (!Array.isArray(arr)) continue;
        for (const w of arr) {
            if (w && w !== target && w.state && w.state._woodShareFor) w.state._woodShareFor = null;
        }
    }
    return { done: false, target, phantomFact, healLogFrom, healEvtCursor, healTrace, preFrameDead };

}
