// core/209-battle-attack.js — 攻击主流程（选敌 → 命中/闪避 → 伤害 → 裁定 → 额外攻击/连锁 → 死亡结算）
// 预估字节数：约 66 KB
// V6.6.0 | 2026-12-24 processUnitAttack 拆为 4 个内部阶段函数（出手检查与选敌/命中伤害与免疫/落组广播/死亡收尾），导出与调用顺序不变
export const VER = 'core/209-battle-attack.js V6.6.0';

import { CONFIG, getSkillParams } from './201-config-5v5-test.js';
import { hasBuff, makeFXSnapshot, isBlocked, canBeTargeted, teamOf, enemyTeamOf, isEffectivelyAlive, getActionBlock, ACTION_GATE_CODES } from './203-battle-utils.js';

import { computeBuffStats } from './204-buff-system.js';
import {
    selectAttackTarget,
    resolveAttackHit,
    calcFinalDamage,
    applyAttackResult,
    buildAttackGroup,
    resolveDamageImmune,
    resolveAfterDamageEffects,
    resolveDeaths
} from './211-battle-attack-steps.js';
import { eventBus, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { flushBattleEvents, fmtHp, fmtNum, fmtHpText, pushFact } from '../infra/102-core-utils.js';
import { resolveRoundStatGrants } from './217-effect-handlers.js';

import { emitEvent, applyStatChange, recordCombatStat, moveUnitPosition, getStat, getBattleRng, addMod, emitHpChange } from './214-battle-shared.js';
import { FACT_TYPES, BUFF_TYPES, UNIT_EVENT_TYPES, CAMP_TYPES, SIGNAL_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';

const C = CONFIG;

// —— 额外攻击统一执行器 ——
// 三个信号口收来的 extraRequests 全走这一个函数：AFTER_MISS（打空/被闪避后的补刀）、
//   AFTER_DAMAGE_APPLIED（灭绝反击、母狮随动）、AFTER_ATTACK（双击、玄冥联动、跟随攻击）。
// 三个开关区分口径：doubleStrikeUnitUid（miss 口传外层双击 uid，补刀归并同一次双击）、
//   checkBlock（afterAttack 口的双击要判遮挡）、forceUnact（afterAttack 口请求者出手前先清行动权）。
// 新机制挂被动出手：监听上面三个信号，往 data.extraRequests push 一条
//   { unit, targetUid, reason, priority, actedMode, actedSnapshot }。
//   reason 进 LINK_REASONS 的（反击/随动/联动类）：执行期间自动置 _isLinkAttack——不吃行动权 + 不触发同类（防乒乓）；
//     想让额外出手也不占本回合行动权，配 actedMode:'restore' + actedSnapshot: unit.state._acted。
//   跨阵营反击自动按出手者阵营换边选目标；一次性不可闪避带 ignoreDodge: true（本次出手内生效，结束即清）。
// 被动出手「防连锁意图表」：每一种由机制触发出来的出手，都必须在这里登记一行，写明要不要防无限循环。
//   引擎防   = 引擎自动打「我是被动」标记，这一手不会再触发同类（防 A 反 B、B 反 A 死循环）
//   允许链式 = 不打标记，靠概率自己收敛（如灭绝追击：10% 概率，连出多次概率极低）
//   自己防   = 不打标记，但机制自带「本回合已触发」标记，一回合最多一次
// 加新的被动出手机制必须在这里加一行，否则运行期第一次遇到时会在控制台报错——不许悄悄漏过。
const PASSIVE_ATTACK_POLICY = {
    // ── 引擎防：被打/队友出手后触发，必须防双方互反、循环触发 ──
    counterAttack:      { label: '反击',         policy: '引擎防' },   // 殷天正鹰爪、灭绝反击、韦一笑青翼追魂
    followAttack:       { label: '跟随',         policy: '引擎防' },   // 灭绝跟随
    lionFollow:         { label: '母狮随动',     policy: '引擎防' },   // 谢逊母狮
    xuanmingLink:       { label: '玄冥联动',     policy: '引擎防' },   // 鹿杖客↔鹤笔翁
    brotherLastStrike:  { label: '妹背水连击',   policy: '引擎防' },   // 小昭·妹背水掷骰连击刀
    zhangProdigyStrike: { label: '武学奇才连击', policy: '引擎防' },   // 张无忌武学奇才随机连击（靠 _isLinkAttack 防循环触发）
    miejueGuardCounter: { label: '峨眉守望反击', policy: '引擎防' },   // 队友被打触发的灭绝反击（专属海克斯，防连锁）
    liangYiLink:        { label: '两仪联动',     policy: '引擎防' },   // 何太冲↔两仪搭档（专属海克斯，防互反）
    lickerCounter:      { label: '舔狗护主',     policy: '引擎防' },   // 宋青书护周芷若（专属海克斯，不限每回合次数）

    // ── 允许链式：概率触发，靠概率收敛，设计上允许自己触发自己 ──
    chaseAttack:        { label: '灭绝追击',     policy: '允许链式' }, // 10% 概率，链式概率指数衰减
    dashStrike:         { label: '唐文亮反手一拳', policy: '允许链式' }, // 满 7 触发一次，机制本身不会再自我触发

    // ── 自己防：机制自带防连锁判据（不限每回合次数）──
    doubleStrike:       { label: '概率连击',     policy: '自己防' },   // 靠 _linkReason 防递归
    xingFenRetry:       { label: '性奋重试',     policy: '自己防' },   // 靠 _xingFenActive 消费
    xiaoZhaoDoubleMiss: { label: '妹双击补刀',   policy: '自己防' },   // 靠 _linkReason 防递归
    hanlisaDouble:      { label: '寒离飒低血双拳', policy: '自己防' }  // 靠 _linkReason 防递归
};

// 需要引擎打「被动出手」标记的那一批（= 上面 policy 为「引擎防」的）：
//   执行期被打上 _isLinkAttack 后，这一手不会再触发同类，也不吃行动权。
// 内容与原 LINK_REASONS 完全一致，行为零变化。
const ENGINE_GUARD_REASONS = new Set(
    Object.entries(PASSIVE_ATTACK_POLICY)
        .filter(([, v]) => v.policy === '引擎防')
        .map(([k]) => k)
);

// 未登记告警去重：同一个 reason 只报一次，不刷屏。
const _warnedUnknownReasons = new Set();

// —— 静默回血补账 ——
// 机制直接 applyStatChange/refreshMaxHp 抬血时，只发 _events(HP_CHANGE)、不落任何日志行：
//   同一次攻击组里血涨了、组内却没有一条回血行 → 体检判「两击之间凭空回血」。
// 按组内 HP_CHANGE 事件序列还原每次抬血，补一条带账字段的日志行。只补日志、不改血量。
const HEAL_DETECT_FACT_TYPES = new Set([
    FACT_TYPES.HEAL,
    FACT_TYPES.KUAI_LE_HEAL,
    FACT_TYPES.WEI_LEECH,
    FACT_TYPES.WEI_DODGE_LEECH,
    FACT_TYPES.FLYER_REGEN,
    FACT_TYPES.BLOOD_THIRST_LEECH,
    FACT_TYPES.HOT_BLOOD_HEAL,
    FACT_TYPES.PHANTOM_DISGUISE_HEAL,
    FACT_TYPES.CLAW_HEAL,
    FACT_TYPES.ENDLESS_BREATH,
    FACT_TYPES.QIAN_KUN_DERIVED,
    FACT_TYPES.SKILL_ANNOUNCE
]);

function findUnitByUid(A, B, uid) {
    for (const team of [A, B]) {
        if (!team) continue;
        for (const u of team) if (u && u.uid === uid) return u;
    }
    return null;
}

// 该条目是否已经代表「uid 的回血」：raw fact（未渲染）/ 已渲染行都认。
function entryHealsUid(e, uid) {
    if (!e || typeof e !== 'object') return false;
    if (e.isHealEntry && e.healUnitUid === uid) return true;
    if (e.factType && HEAL_DETECT_FACT_TYPES.has(e.factType)) {
        const d = e.data || {};
        if (e.factType === FACT_TYPES.SKILL_ANNOUNCE) {
            return d.unitUid === uid && /复活|回复|圣火/.test(String(d.note || '') + String(d.skillName || ''));
        }
        const owner = d.unitUid ?? d.healUnitUid ?? d.healTargetUid ?? d.targetUid ?? d.uid;
        return owner === uid;
    }
    return false;
}

function hasLoggedHealForUid(group, log, from, uid) {
    const entries = (group && group.data && group.data.entries) || [];
    for (const e of entries) if (entryHealsUid(e, uid)) return true;
    if (Array.isArray(log)) {
        for (let i = from; i < log.length; i++) {
            const it = log[i];
            if (!it || typeof it !== 'object') continue;
            if (Array.isArray(it)) {
                for (const sub of it) if (entryHealsUid(sub, uid)) return true;
            } else if (entryHealsUid(it, uid)) return true;
        }
    }
    return false;
}

// 按时间顺序插入回血行：如果这笔回血打在「目标这次掉血之前」（回血后血量 >= 本组伤害的扣血前血量），
//   就插到组条目最前面（渲染时伤害行由 renderAttackFact 自己先生成），否则追加到末尾。
//   否则血量链仍会断在「上一组 → 本组第一击」之间。
function insertSilentHealEntry(group, entry, heal) {
    const entries = (group && group.data && group.data.entries) || [];
    const dr = group && group.data && group.data.dmgResult;
    const tgt = group && group.data && group.data.target;
    if (dr && tgt && tgt.uid === heal.uid && typeof dr.hpBefore === 'number' && dr.hpBefore >= heal.hpAfter - 1e-9) {
        entries.unshift(entry);
    } else {
        entries.push(entry);
    }
}

// 标枪打不到人 → 往前压一行（789→456，456→123），压完由调用方重选目标。
//   core 只认 ROLE_TYPES.JAVELIN，不认识具体英雄。落位优先同列，其次该行任意空位。
function tryAdvanceJavelin(unit, allySide, log) {
    if (!unit || !unit.alive) return false;
    const col = (unit.pos - 1) % 3;
    let order;
    if (unit.pos >= 7) order = [4 + col, 5, 6, 4];
    else if (unit.pos >= 4) order = [1 + col, 2, 3, 1];
    else return false;                       // 已在 123：射程已覆盖全场，不再前进
    const occupied = new Set(allySide.filter(u => u.alive && u.uid !== unit.uid).map(u => u.pos));
    const landPos = order.find(p => p >= 1 && p <= 9 && !occupied.has(p));
    if (landPos == null) return false;       // 前排满员：原地不动，走原来的「无可选目标」
    const fromPos = unit.pos;                // 演出用：给 render 层「从哪格滑到哪格」
    if (moveUnitPosition(unit, landPos, log) === false) return false;   // 被控制免疫等挡住
    log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: {
        unitName: unit.name, unitUid: unit.uid, camp: unit.camp,
        skillName: '突进', note: `🥢 ${unit.name} 射程不及，向前压至 ${landPos} 号位`,
        // 前压是独立动作（本回合唯一一手），必须画分隔线自成一段 ——
        //   否则播放时 info 行无 needsSeparator，会紧贴上一单位攻击组末尾，读起来像那组的一部分。
        needsSeparator: true,
        highlight: true, // 标记需要给该单位格套框高亮
        advanceFrom: fromPos, advanceTo: landPos   // 单格滑行演出载荷（render/419 → JAVELIN_MOVE）
    } });
    return true;
}

function runExtraAttackRequests(requests, opts) {
    if (!requests || requests.length === 0) return;
    const { log, A, B, state, allySide, enemySide, target, group = null, doubleStrikeUnitUid = null, checkBlock = false, forceUnact = false } = opts;
    requests.sort((a, b) => (a.priority || 0) - (b.priority || 0));
    const executedUids = new Set();
    for (const req of requests) {
        if (executedUids.has(req.unit.uid)) continue;
        // 「待死」= 本击已把他打到 0 血、死亡结算在更后面（resolveDeaths）——此时不得再出手。
        //   殷天正的反击请求在 AFTER_DAMAGE_APPLIED 入队，若同一击的白骨爪连锁（AFTER_ATTACK 之后才落地）
        //   把他斩了，只判 alive 仍会放行 →「已经死了还能反击」。这里与锁定目标判据同口径补严判据。
        //   hp<=0 与 processUnitAttack 入口同口径：alive 尚未置 false 但血已归零的窗口也拦掉
        //   （唐文亮冲刺的赠送攻击就是在这个窗口里被执行成「死了还冲刺」）。
        // 已死/待死统一判据：core/203 isEffectivelyAlive（alive && hp>0 && !_pendingDeath）
        if (!isEffectivelyAlive(req.unit)) continue;
        if (checkBlock && req.reason === 'doubleStrike' && !req.ignoreBlock && isBlocked(req.unit, allySide)) continue;
        executedUids.add(req.unit.uid);
        if (forceUnact) req.unit.state._acted = false;
        if (req.actedMode === 'allow') req.unit.state._acted = false;
        // A2 护栏：被动出手意图查表。
        //   登记过的按登记执行（引擎防 → 打标记；允许链式/自己防 → 不打标记）；
        //   没登记的新机制，第一次出现就报错，提示去 PASSIVE_ATTACK_POLICY 补一行——
        //   否则无法判断它会不会「反击触发反击」无限循环。
        const policyEntry = PASSIVE_ATTACK_POLICY[req.reason];
        if (!policyEntry && req.reason && !_warnedUnknownReasons.has(req.reason)) {
            _warnedUnknownReasons.add(req.reason);
            console.error(
                `[core/209] 被动出手没登记意图：'${req.reason}'。` +
                `这是「被打 / 队友出手后触发打一下」这类被动出手。` +
                `请到 core/209 的 PASSIVE_ATTACK_POLICY 里加一行，写明它是「引擎防 / 允许链式 / 自己防」——` +
                `不写明的话，无法判断它会不会「反击触发反击」无限循环。`
            );
        }
        const isLinkReq = ENGINE_GUARD_REASONS.has(req.reason);
        if (isLinkReq) req.unit.state._isLinkAttack = true;
        // 被动出手原因透传（纯展示用，不参与引擎判定）：反击/跟随/随动/联动/追击等
        //   reason 记进 _linkReason，core/213 快照进 attack fact → render/407 战报行内徽章 + render/420 出手帧头顶飘字
        if (req.reason) req.unit.state._linkReason = req.reason;
        // 提示行延迟到真正出手这一刻才落组（req.infoText）：入队时还不知道他是否真能出手
        //   （殷天正的反击请求可能被本击连锁斩杀作废），提前落行会写出「已死之人反击」的假日志
        if (req.infoText && group && group.data && group.data.entries) group.data.entries.push({ type: 'info', text: req.infoText });
        // 回退判据带 _pendingDeath：原目标同击致死后 alive 仍是 true（死亡结算才清），
        //   只判 alive 会把"待死"的 uid 当活人锁过去，锁定路径用严判据找不到人 → 白跳一次。回退 null 走正常选目标。
        const extraTargetUid = req.targetUid || (target && target.alive && !target.state._pendingDeath ? target.uid : null);
        // 跨阵营额外攻击（如灭绝反击）：allySide/enemySide 是「原行动者视角」，反击者在对侧，
        //   必须按出手者阵营重算两侧，否则会从自己人里挑目标（同阵营出手者重算结果不变，天然兼容）。
        const reqAllySide = teamOf(req.unit, A, B);
        const reqEnemySide = enemyTeamOf(req.unit, A, B);
        if (req.ignoreDodge) req.unit.state._ignoreDodge = true;
        // 被动出手伤害系数（反击×0.8/跟随×0.6）：进额外攻击前写 state，伤害计算统一乘，结束即清（-1=无）
        if (req.dmgRatio != null) req.unit.state._extraDmgRatio = req.dmgRatio;
        processUnitAttack(req.unit, reqAllySide, reqEnemySide, log, A, B, state, doubleStrikeUnitUid, extraTargetUid, req);
        if (req.dmgRatio != null) req.unit.state._extraDmgRatio = -1;
        if (req.ignoreDodge) req.unit.state._ignoreDodge = false;
        if (isLinkReq) req.unit.state._isLinkAttack = false;
        req.unit.state._linkReason = null;
        if (req.actedMode === 'restore') req.unit.state._acted = req.actedSnapshot;
    }
}

// 混乱打队友时挑下一个受害者（女装「不忍下手」：原队友打不了了，继续挑队友）
function pickFriendlyVictim(unit, allySide) {
    const mates = (allySide || []).filter(u => u && u.alive && u.uid !== unit.uid && canBeTargeted(u));
    if (mates.length === 0) return null;
    return mates[getBattleRng().nextInt(0, mates.length - 1)];
}

// 同步流程：UI 层异步包装保持逐步渲染，这里纯同步
export function processUnitAttack(unit, allySide, enemySide, log, A, B, state, doubleStrikeUnitUid, lockedTargetUid, lockCtx) {
    // 阶段编排：出手检查与选敌 → 命中/伤害/免疫 → 落组与广播 → 死亡结算与收尾。
    // 各阶段共享的结算状态集中在此，具体实现拆到下方 4 个内部函数，保持原调用顺序与导出不变。
    let target, phantomFact;
    let unitActiveBuffs, unitAllyTeam, attackerBuffStats, targetActiveBuffs, targetAllyTeam, defenderBuffStats;
    let dmgCalc, dmgResult, group, hitHpLossApplied, attackerHpBefore;
    let deferredCounterRequests = [];
    let extraRequests = [];
    let healLogFrom = 0;
    let healEvtCursor = 0;
    let auditSilentHeals = null;
    const healTrace = new Map();
    const preFrameDead = new Set();

    function prepareAttackTarget() {
    // 行动门禁唯一入口 core/203 getActionBlock（phase='attack'）：
    //   已死/待死静默返回（extraRequests 可能带着本击刚被打死的 uid 进来，那种情况下出手会产出
    //   「0 血单位攻击、反击 0 伤害、被反击击杀」的假战报；死亡行已由 resolveDeaths 产出，不补 SKIP 行）；
    //   潜伏 / 受控 / 蛛飞各落对应 SKIP fact，并就地消费行动权。
    const gate = getActionBlock(unit, { phase: 'attack' });
    if (gate) {
        if (gate.code === ACTION_GATE_CODES.DEAD) {
            if (unit && unit.state) unit.state._acted = true;
            return { done: true, result: false };
        }
        if (gate.code === ACTION_GATE_CODES.LURKING) {
            // 范遥·毁容潜伏：潜伏期不出手，播「潜伏中」而非「被眩晕」
            log.push({ factType: FACT_TYPES.STUN_SKIP, data: { unitName: unit.name, lurking: true, needsSeparator: true } });
            // 每因潜伏跳过一次行动，永久攻击 +lurkAtkPerSkip（2026-12-24）。
            // 只认行动权尚未消费的正常轮转，避免额外出手被潜伏门禁挡下时重复加攻。
            const lurkGain = (getSkillParams('范遥', 'huiRongQianFu') || {}).lurkAtkPerSkip || 0;
            if (lurkGain > 0 && !unit.state._acted) {
                addMod(unit, 'atk', { source: '毁容潜伏', value: lurkGain, ttl: 'permanent', op: 'add', group: 'fanYaoLurkGrow', kind: 'growth' });
                emitHpChange(unit);
            }
            unit.state._acted = true;
            return { done: true, result: false };
        }
        if (gate.code === ACTION_GATE_CODES.CONTROLLED) {
            log.push({ factType: FACT_TYPES.STUN_SKIP, data: { unitName: unit.name } });
            unit.state._acted = true;
            return { done: true, result: false };
        }
        if (gate.code === ACTION_GATE_CODES.SPIDER_AIRBORNE) {
            log.push({ factType: FACT_TYPES.FLY_SKIP, data: { unitName: unit.name } });
            unit.state._acted = true;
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
            unit.state._acted = true;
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
            unit.state._acted = true;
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
            unit.state._acted = true;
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
        unit.state._acted = true;
        return { done: true, result: false };
    }
    return { done: false };
    }

    function resolveAttackStrikeAndDamage() {
    unitActiveBuffs = teamOf(unit, A, B)._activeBuffs;
    unitAllyTeam = teamOf(unit, A, B);
    if (hasBuff(unitActiveBuffs, BUFF_TYPES.CARRY) && unit.camp === CAMP_TYPES.ALLY) {
        unitAllyTeam = unitAllyTeam.concat(((state && (state.allAllies || state.ally)) || []).filter(c => !c.alive));   // 2026-11-29: state 缺省时(范遥现身连打等被动出手)安全降级,不再炸 CARRY 路径
        unitAllyTeam = unitAllyTeam.filter((u, i, arr) => arr.findIndex(v => v.uid === u.uid) === i);
    }
    attackerBuffStats = computeBuffStats(unit, unitActiveBuffs, unitAllyTeam);
    targetActiveBuffs = teamOf(target, A, B)._activeBuffs;
    targetAllyTeam = teamOf(target, A, B);
    defenderBuffStats = computeBuffStats(target, targetActiveBuffs, targetAllyTeam);

    // 选敌完成·出手前带 log 广播：给「出手声明」类机制一个早于命中/闪避判定的日志通道
    //   （胖远桥掷骰声明若挂 AFTER_ATTACK / AFTER_DAMAGE_APPLIED，被闪避时两条都不发、声明被吞）。
    // V6.4.15：payload 改为「可写容器」——机制可在此换目标（女装＝不忍下手、改打攻击方自己的队友），
    //   也可把目标置空（攻击方已无队友可替）。换人后必须重算目标侧三本账，
    //   否则会端着旧目标（如彭莹玉）的护罩/减伤账去打新目标。
    const sel = { unit, target, log, allySide, enemySide, A, B, state, phantomFact, skipReason: null };
    eventBus.emit(SIGNAL_TYPES.AFTER_SELECT_TARGET, sel);
    if (sel.target !== target) {
        target = sel.target;
        if (target) {
            targetActiveBuffs = teamOf(target, A, B)._activeBuffs;
            targetAllyTeam = teamOf(target, A, B);
            defenderBuffStats = computeBuffStats(target, targetActiveBuffs, targetAllyTeam);
        } else {
            targetActiveBuffs = null;
            targetAllyTeam = null;
            defenderBuffStats = null;
        }
    }
    if (sel.phantomFact) phantomFact = sel.phantomFact;
    if (!target) {
        // 机制把目标置空（如女装「不忍下手」而攻击方身边已无队友）：这一击跳过、她不挨打。
        //   标枪仍保留既有「无目标前压一行」语义，与上面同一段逻辑同构，不吃掉位移；
        //   其余单位落一条看得懂的空击说明（skipReason 由机制写，缺失回落到通用文案）。
        if (unit.role === ROLE_TYPES.JAVELIN && !lockedTargetUid && tryAdvanceJavelin(unit, allySide, log)) {
            unit.state._acted = true;
            return false;
        }
        const skipFact = {
            type: 'emptyTarget',
            attacker: { uid: unit.uid, name: unit.name, camp: unit.camp },
            reason: sel.skipReason || '无可选目标，跳过行动',
            events: []
        };
        skipFact.events = flushBattleEvents();
        log.push({ factType: FACT_TYPES.EMPTY_TARGET, data: skipFact });
        unit.state._acted = true;
        return false;
    }

    let hitResult = resolveAttackHit(unit, target, attackerBuffStats, defenderBuffStats, eventBus, { log, A, B, doubleStrikeUnitUid, state });
    if (hitResult.skipped) {
        if (hitResult.missFact) {
            // 幻影/迷心改目标的那一击被闪避/打空时，命中组不存在，phantomFact 只能挂在 MISS 上；
            //   否则流水里只剩「未命中」，查不到这次改的是幻影目标（体检「声明 vs 实际」丢一条）。
            if (phantomFact) hitResult.missFact.phantomFact = phantomFact;
            pushFact(log, FACT_TYPES.MISS, hitResult.missFact);
            // 未命中声明类 fact（连击 / 连蛛 / 性奋重试）紧跟 MISS 之后落账：
            //   它们在 AFTER_MISS 期间先暂存进 deferredFacts，避免排到 MISS 之前
            if (Array.isArray(hitResult.pendingMissFacts)) {
                for (const f of hitResult.pendingMissFacts) log.push(f);
            }
        }
        if (hitResult.dodgeFact) {
            const dodgeFact = hitResult.dodgeFact;
            if (phantomFact) dodgeFact.phantomFact = phantomFact;
            // 只挂 _pendingDeath，交由 resolveDeaths 统一结算（与 core/212 主伤害路径同口径）：
            //   直接 alive=false 会绕过结算——hp 不清零出「带血尸体」，且 ON_BEFORE_DEATH/ON_UNIT_DEATH 不发，
            //   watchUnit 判不到死亡、谢逊替死失效。
            if (unit.hp <= 0) {
                unit.state._pendingDeath = true;
                if (!unit.state._deathTime) unit.state._deathTime = Date.now();
                emitEvent(unit, UNIT_EVENT_TYPES.HP_CHANGE, { hp: unit.hp, maxHp: unit.maxHp, alive: unit.alive, atk: unit.atk, def: unit.def, _isDead: false });
            }
            pushFact(log, FACT_TYPES.DODGE, dodgeFact);
        }
        // 打空/被闪避后的补刀请求：双击 uid 传下去归并同一次双击；补刀不判遮挡（旧账）
        runExtraAttackRequests(hitResult.extraRequests, { log, A, B, state, allySide, enemySide, target, doubleStrikeUnitUid });
        return { done: true, result: true };
    }

    // 命中/闪避判定后、结算伤害前复判（潜伏 / 受控）：与入口同一判据 core/203 getActionBlock
    if (getActionBlock(unit, { phase: 'postHit' })) {
        unit.state._acted = true;
        return { done: true, result: true };
    }

    eventBus.emit(SIGNAL_TYPES.BEFORE_ATTACK, { unit, allySide, enemySide, log });
    // 出手前血量快照：calcFinalDamage 内的乾坤反弹等反噬会先扣攻击者血，
    //   攻击组抬头必须显示出手当刻血量，不能读结算后的 unit.hp。
    attackerHpBefore = unit.hp;
    dmgCalc = calcFinalDamage(unit, target, attackerBuffStats, defenderBuffStats, allySide, enemySide, log);

    const immuneDeclarations = [];
    eventBus.emit(SIGNAL_TYPES.BEFORE_DAMAGE_APPLY, { target, dmg: dmgCalc.dmg, hpBefore: target.hp, A, log, declarations: immuneDeclarations });

    // 引擎保底：空见死后其组件不再注册，但队友身上的护罩必须仍能消费，防 UI 残留。
    //   reason 必须与 modules/316 正式消费分支同款（含「金刚不坏」四个字）：
    //   render/420 的 IMMUNE fx 按 reason.indexOf('金刚不坏') 分流播不播飞撞/飞箭。
    //   旧 reason 是 `🛡️ ${sourceName}：护罩挡下这一击`（含空见名、不含「金刚不坏」），
    //   空见活着时走 316 正常，死后走本保底 → fx 分支整段跳过 → 偶发「打着打着没有飞撞飞箭」。
    if (target.state && target.state._immuneShield && !immuneDeclarations.some(d => d.immune)) {
        immuneDeclarations.push({ immune: true, absorb: 'shield', reason: '🛡️ 金刚不坏：护罩挡下这一击' });
        target.state._immuneShield = null;
    }

    // 免疫回退只退「本次实际扣掉的血」（hpBeforeApply − 现血），不按 dmgCalc.dmg 全额补回：
    //   小昭·妹飞天时 core/214「天上无敌」已把这一击的 hp 扣减整段挡掉，全额补回会凭空加血顶满 maxHp。
    //   实际扣多少退多少：被挡掉时退 0，真正的免疫回退场景退真实损失。
    const hpBeforeApply = target.hp;
    dmgResult = applyAttackResult(unit, target, dmgCalc, attackerBuffStats, defenderBuffStats, allySide, enemySide, { log, A, B, state, doubleStrikeUnitUid });
    // 打中确认的实扣量：必须在 applyAttackResult 之后立刻取（后续回血/回退会改 target.hp）
    hitHpLossApplied = Math.max(0, hpBeforeApply - target.hp);
    const immuneResult = resolveDamageImmune(immuneDeclarations);
    // 暴击计数移到免疫判定之后：暴击掷骰发生在 calcFinalDamage（RNG 序不能挪），但被护罩/无敌挡下的一击
    //   不该记暴击——否则战报零暴击、面板 +1（体检实测 33/156 场）。
    if (!immuneResult && dmgCalc.isCrit) {
        unit.critCount++;
        emitEvent(unit, UNIT_EVENT_TYPES.HP_CHANGE, { hp: unit.hp, maxHp: unit.maxHp, alive: unit.alive, atk: getStat(unit, 'atk'), def: getStat(unit, 'def'), critCount: unit.critCount });
    }
    if (immuneResult) {
        const hpLossApplied = Math.max(0, hpBeforeApply - target.hp);
        if (hpLossApplied > 0) applyStatChange(target, 'hp', hpLossApplied, null, '免疫回退', false, false);
        // 免疫必须连"致死标记"一起回退：applyAttackResult 在血≤0 时已设 _pendingDeath，
        //   只退 hp 不退标记 → 下一次 resolveDeaths 仍按"待死"判死（飞天保命的"即将阵亡"分支即此）。
        target.state._pendingDeath = false;
        // 免疫回退：只退实扣（hpLossApplied）——承伤/输出都按同一口径记账，
        //   被天上无敌挡掉时实扣为 0，本行即空转，不改任何统计
        recordCombatStat(unit, target, 'immuneRollback', {
            rawAmount: 0,
            actualAmount: hpLossApplied
        });
        // 护罩已在本击 BEFORE_DAMAGE_APPLY 消费（modules/316 置 null），但 HP_CHANGE payload 原先
        // 只带血量字段，store 里 _immuneShield 还挂着旧对象，render/403 会一直渲 🔔 到步末
        // syncStoreFromStep 整份覆盖才掉。这里把当前值一并带上（此时为 null），护罩当帧消失。
        emitEvent(target, UNIT_EVENT_TYPES.HP_CHANGE, { hp: target.hp, maxHp: target.maxHp, alive: target.alive, atk: target.atk, def: target.def, _immuneShield: target.state._immuneShield || null });

        const immuneHpPctBefore = Math.floor((Math.min(hpBeforeApply, target.maxHp) / target.maxHp) * 100);
        const immuneHpPctAfter = Math.floor((target.hp / target.maxHp) * 100);
        const immuneFact = {
            type: 'immune',
            attacker: { uid: unit.uid, name: unit.name, camp: unit.camp },
            target: { uid: target.uid, name: target.name, camp: target.camp },
            reason: immuneResult.reason || null,
            flyData: immuneResult.flyData || null,
            attackerAtk: Math.floor(unit.atk),
            attackerHp: unit.hp,          // 实数（取整只留给显示层 fmtHpText）
            targetDef: Math.floor(target.def),
            targetHp: target.hp,          // 实数
            hpPctBefore: immuneHpPctBefore,
            hpPctAfter: immuneHpPctAfter,
            dmgCalc: dmgCalc, // 透传伤害计算结果，供前端渲染波动与原始伤害行
            events: []
        };
        // 改目标类事实在免疫分支也要带：本击虽被挡下，但目标确实被改过（女装「不忍下手」等），
        //   不补则战报里查不到「这一击原本打谁」，体检的声明/实际对照会时有时无。
        if (phantomFact) immuneFact.phantomFact = phantomFact;
        immuneFact.events = flushBattleEvents();
        pushFact(log, FACT_TYPES.IMMUNE, immuneFact);

        if (!unit.state._isLinkAttack) unit.state._acted = true;
        // 免疫专属广播：本击被免疫时上面 AFTER_ATTACK 分支提前 return 不广播，挂在那里的机制
        //   （宋青书性奋额外攻击）会被整段吞掉。补一条只服务「本击虽未落地、但仍算一次出手」的信号。
        eventBus.emit(SIGNAL_TYPES.AFTER_ATTACK_IMMUNE, { unit, target, allySide, enemySide, log, A, B, state });
        // 第 1 步（2026-12-13 老板拍板）：护罩挡数字、不挡"这一击发生过"——
        //   absorb==='shield' 的声明（金刚不坏）补发常规路径的 AFTER_ATTACK，让白骨爪/攻盾/追命
        //   这类"后置连击 + 回合授予"照常落地，_acted=true 与信号链不再自相矛盾。
        //   飞天（323）/ 断锤（337）声明的是 absorb==='immune'，语义是"没打中/不该算受伤"，
        //   继续断链——补发会被它们自己的 onHurt 当成真受伤。
        //   本步不补 AFTER_DAMAGE_APPLIED（on-hit 类放开清单待第 2 步拍板），
        //   故 extraRequests 只入不跑：不新增任何额外攻击，先保证零刷屏。
        if ((immuneResult.absorb || '') === 'shield') {
            const shieldEntries = [];
            const shieldGroup = {
                type: 'attack-group',
                uidA: unit.uid,
                uidD: target.uid,
                attacker: { uid: unit.uid, name: unit.name, camp: unit.camp, pos: unit.pos, atk: Math.floor(unit.atk), hp: fmtHp(unit.hp) },
                target: { uid: target.uid, name: target.name, camp: target.camp, pos: target.pos, def: Math.floor(target.def), hp: fmtHp(target.hp) },
                // data.entries 是 AFTER_ATTACK 监听器的落行口（305 pushGroupTailAnnounce / 313 / 333 都读它），
                //   顶层 entries 是日志渲染口（与 immuneBreakGroup 同形）。同一数组两处引用，渲染只走其中一处。
                data: { entries: shieldEntries, immune: true, absorb: 'shield' },
                entries: shieldEntries,
                immuneShield: true,
                events: [],
                _events: []
            };
            const shieldAfterAttack = {
                unit, target, dmg: 0, group: shieldGroup, allySide, enemySide, log, A, B, state,
                declarations: [], extraRequests: [],
                immune: true, absorb: 'shield'
            };
            // 结构前置（2026-12-15 信号即语义）：数组必须在 HIT_CONFIRMED 之前创建，
            //   HIT_CONFIRMED 与 AFTER_DAMAGE_APPLIED 共用同一对数组——挂在 HIT_CONFIRMED 的 on-hit 效果
            //   （core/216 installOnHitEffects）push 进去的声明由下方 resolveAfterDamageEffects 统一消费。
            const shieldAfterDamageDeclarations = [];
            const shieldAfterDamageExtraRequests = [];
            // 阶段三（2026-12-21）：统一攻击结算事实（护罩挡下分支）——同一对象挂进 HIT_CONFIRMED /
            //   AFTER_DAMAGE_APPLIED 的 payload.settlement；hpLossApplied/shieldAbsorbed 等旧字段保留并由 settlement 派生。
            // 阶段四（2026-12-21）：顶层旧字段 dmg 退场（消费口全切 settlement.dmg；缺字段经 core/225 readAttackSettlement 抛错）。
            const shieldSettlement = Object.freeze({
                dmg: 0,
                hpLossApplied: 0,
                shieldAbsorbed: dmgCalc.dmg,
                cappedLoss: 0,
                hpBefore: hpBeforeApply,
                hpAfterHit: target.hp,
                dead: false,
                displayDamage: 0,
                atkAct: dmgResult.atkAct,
                defAct: dmgResult.defAct,
                shielded: true,
                immune: true
            });
            // 阶段 A：护罩挡下也算「打中」——HIT_CONFIRMED 发、AFTER_DAMAGE_APPLIED 仍不发（第 2 步再放开）
            eventBus.emit(SIGNAL_TYPES.HIT_CONFIRMED, {
                unit, target, hpLossApplied: shieldSettlement.hpLossApplied, shieldAbsorbed: shieldSettlement.shieldAbsorbed,
                group: shieldGroup, allySide, enemySide, log, A, B, state,
                declarations: shieldAfterDamageDeclarations, extraRequests: shieldAfterDamageExtraRequests,
                immune: true, absorb: 'shield', settlement: shieldSettlement
            });
            // 护罩挡下仍算打中，放开 on-hit 机制，见 19 号文档 §4.2
            //   常规路径的 AFTER_DAMAGE_APPLIED 在 HIT_CONFIRMED 之后、AFTER_ATTACK 之前发，顺序对齐；
            //   dmg 恒 0（护罩全吸收）、shielded=true 供各模块放宽「dmg<=0 即没打中」的早退。
            //   extraRequests 只给空数组、不执行：护罩击不新增任何额外攻击（防刷屏）。
            //   declarations 必须是具名数组：监听器（反伤弟子/妙手回春等）往这里 push，
            //   旧版传字面量 [] 传完就丢，写进去的声明没有消费方。
            eventBus.emit(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, {
                unit, target, hpLossApplied: shieldSettlement.hpLossApplied, group: shieldGroup, allySide, enemySide, log, A, B, state,
                shielded: true, shieldAbsorbed: shieldSettlement.shieldAbsorbed,
                declarations: shieldAfterDamageDeclarations, extraRequests: shieldAfterDamageExtraRequests,
                settlement: shieldSettlement
            });
            // 反伤是「被打了」的回应，不是掉血映射：护罩把数字挡成 0，「这一下落到我身上」仍然成立，
            //   所以反伤照旧结算，金额取被挡前的原始伤害 dmgCalc.dmg（不是 0）。
            //   两串声明由 core/212 applyAttackResult 就近算好（同一口径：严阵以待/马阵破裂），
            //   此处只把它们推回同一数组消费，不在本文件另抄一份构造逻辑。
            if (Array.isArray(dmgResult.fortifyDeclarations)) shieldAfterDamageDeclarations.push(...dmgResult.fortifyDeclarations);
            if (Array.isArray(dmgResult.horseReboundDeclarations)) shieldAfterDamageDeclarations.push(...dmgResult.horseReboundDeclarations);
            if (shieldAfterDamageDeclarations.length > 0) {
                // 与常规路径同位置同顺序：紧随 AFTER_DAMAGE_APPLIED，早于 AFTER_ATTACK
                const shieldDamageExecuted = resolveAfterDamageEffects(shieldAfterDamageDeclarations, unit, target, shieldGroup, allySide, unitActiveBuffs, log, enemySide);
                for (const decl of shieldDamageExecuted) {
                    if (decl._events && decl._events.length > 0) {
                        if (!shieldGroup._events) shieldGroup._events = [];
                        shieldGroup._events.push(...decl._events);
                    }
                    if (decl.logText || decl.factType) {
                        const entry = decl.factType
                            ? { factType: decl.factType, data: decl.factData, ...(decl.tailEntry ? { tailEntry: true } : {}) }
                            : { type: decl.type === EFFECT_TYPES.SPLASH ? 'buff-splash' : 'info', text: decl.logText };
                        if (decl.type === EFFECT_TYPES.LEECH || decl.type === EFFECT_TYPES.HEAL) {
                            entry.isHealEntry = true;
                            entry.healAmount = decl.value || 0;
                            entry.healUnitUid = decl.source ? decl.source.uid : null;
                        }
                        shieldEntries.push(entry);
                    }
                }
            }
            eventBus.emit(SIGNAL_TYPES.AFTER_ATTACK, shieldAfterAttack);
            if (shieldAfterAttack.declarations.length > 0) {
                // 与常规 AFTER_ATTACK 段同口径：先回合级授予，再走八类结算
                resolveRoundStatGrants(shieldAfterAttack.declarations);
                const shieldExecuted = resolveAfterDamageEffects(shieldAfterAttack.declarations, unit, target, shieldGroup, allySide, unitActiveBuffs, log, enemySide);
                for (const decl of shieldExecuted) {
                    if (decl._events && decl._events.length > 0) {
                        if (!shieldGroup._events) shieldGroup._events = [];
                        shieldGroup._events.push(...decl._events);
                    }
                    if (decl.logText || decl.factType) {
                        shieldEntries.push(decl.factType
                            ? { factType: decl.factType, data: decl.factData, ...(decl.tailEntry ? { tailEntry: true } : {}) }
                            : { type: decl.type === EFFECT_TYPES.SPLASH ? 'buff-splash' : 'info', text: decl.logText });
                    }
                }
            }
            if (shieldGroup._events.length > 0) shieldGroup._events = shieldGroup._events.concat(flushBattleEvents());
            // 空组不入日志：没任何落地内容时补一个空攻击组只会在战报里多一条空行
            if (shieldEntries.length > 0 || shieldGroup._events.length > 0) log.push(shieldGroup);
        }
        // 免疫分支账实一致：破防 modifier 已在 BEFORE_DAMAGE_CALC 执行（账本有词条），但本分支不走 buildAttackGroup，
        //   破防 fact 不落 →「账上扣了、战报没显示」。补一个最小 attack-group 只装破防条目
        //   （规则 135 要求破防行必须在攻击组内；直接建成带 text 的日志条目，避免裸 fact 流入 player/509 崩）。
        if (dmgCalc.pendingDefReduceFact) {
            const immuneBreakGroup = {
                type: 'attack-group',
                uidA: unit.uid,
                uidD: target.uid,
                attacker: { uid: unit.uid, name: unit.name, camp: unit.camp, pos: unit.pos, atk: Math.floor(unit.atk), hp: fmtHp(unit.hp) },
                target: { uid: target.uid, name: target.name, camp: target.camp, pos: target.pos, def: Math.floor(target.def), hp: fmtHp(target.hp) },
                // 破防行必须在攻击组内（规则 135），但本 group 自身不带 factType、不经 renderAttackFact，
                // 故在此直接建成带 text 的日志条目（与 render/407 renderBreakDefFact 同格式），
                // 避免裸 fact 条目流入 player/509 在 playLogLine(entry2.text) 处崩（playLineText:26 text.includes）。
                entries: [{ type: 'detail', text: `<span class="purple small">🗡️ ${dmgCalc.pendingDefReduceFact.attackerName} 破防：${dmgCalc.pendingDefReduceFact.targetName} 防御 -${fmtNum(dmgCalc.pendingDefReduceFact.reduce)}</span>` }],
                immuneBreak: true,
                events: []
            };
            log.push(immuneBreakGroup);
        }
        // 乾坤衍生声明兜底（HEALTH_BOARD #155 / 规则239「账本多1条」）：本分支在 buildAttackGroup 之前 return，
        //   dmgCalc.derivedEntries（modules/322 在 BEFORE_DAMAGE_CALC 写入）无人消费 —— 加攻/治疗账本有、
        //   声明侧少一条。常规路径已由下方 derivedEntries → group.data.entries 收口，本块只在免疫分支执行，不重复。
        //   顶层裸 fact 经 504 prepareLogEntry → renderLog 渲染成带 text 的 info 行（renderQianKunDerivedFact），
        //   不经 509 handleAttackGroup 的 entry.entries，不会在 playLogLine(entry2.text) 处崩。
        //   刻意不按 uid 去重：去重键会跨上一次攻击误命中「同 uid + 同 atkGain + 同 targetName」的新条目，
        //   反而把本条要补的声明吞掉（转交块的 already Set 即此病）。
        if (dmgCalc && Array.isArray(dmgCalc.derivedEntries)) {
            for (const entry of dmgCalc.derivedEntries) {
                if (entry && entry.factType === FACT_TYPES.QIAN_KUN_DERIVED && entry.data) {
                    log.push(entry);
                }
            }
        }
        return { done: true, result: true };
    }
    return { done: false };
    }

    function applyHitAndBroadcast() {
    group = buildAttackGroup(unit, target, dmgCalc, dmgResult, attackerBuffStats, defenderBuffStats, allySide, enemySide, { log, A, B, state, doubleStrikeUnitUid, attackerHpBefore }, phantomFact);

    // 组内报幕（模块 BEFORE_ACTION_SELECT / ON_UNIT_ACTED 暂存到 unit.state._pendingAnnounce）：
    //   unshift 到本击攻击组开头，跟本击一起播放，不再游离在「上一击尾巴」与「本击分隔符」之间。
    //   典型症状：杨逍「先机」公告读起来像上一击触发的。render/407 的 leadEntries 同款 unshift 逻辑，
    //   这里是第一道，让 fact 序跟日志视觉序对齐。
    if (unit.state && unit.state._pendingAnnounce) {
        const pa = unit.state._pendingAnnounce;
        unit.state._pendingAnnounce = null;
        const extra = pa.extra ? { ...pa.extra } : null;
        const voiceCue = extra && extra.voiceCue;
        if (extra) delete extra.voiceCue;
        const entry = { factType: FACT_TYPES.SKILL_ANNOUNCE, data: {
            unitName: unit.name, unitUid: unit.uid, camp: unit.camp,
            skillName: pa.skillName, note: pa.note,
            ...(extra || {})
        } };
        if (voiceCue) {
            try { Object.defineProperty(entry, 'voiceCue', { value: voiceCue, enumerable: false }); } catch (e) {}
        }
        group.data.entries.unshift(entry);
    }

    log.push(group);

    // 静默回血基线对齐伤害行右值：本击扣血落定当刻（hpAfterHit，背水等同帧抬上限/回血之前）。
    //   不预置的话，受击钩子抬上来的血会被算成「从扣血前涨了」，回血行与本行伤害的数字打架。
    //   致死一击不预置（hpAfterHit ≤ 0），避免 clamp 到 0 的 HP_CHANGE 被误判成一次回血。
    if (dmgResult.hpAfterHit !== undefined && dmgResult.hpAfterHit > 0 && !dmgResult.dead && target && target.uid != null) {
        healTrace.set(target.uid, dmgResult.hpAfterHit);
    }

    // 方案 A 配套（2026-12-14）：按「落地血量 hpAfter」认领账本里一条未被认领的回血账。
    //   只认正向账（真回血），扣血/归零/换底账不参与；一笔账只被认领一次，避免同一笔回血被两组重复兜底。
    const claimHealAudit = (unit, hpAfter) => {
        const list = unit && unit._audit && Array.isArray(unit._audit.hp) ? unit._audit.hp : null;
        if (!list || hpAfter == null) return false;
        for (let i = list.length - 1; i >= 0; i--) {
            const r = list[i];
            if (!r || r._healClaimed) continue;
            if (!(Number(r.value) > 0)) continue;
            if (r.hpAfter == null) continue;
            if (Math.abs(r.hpAfter - hpAfter) <= 0.51) { r._healClaimed = true; return true; }
        }
        return false;
    };

    // 组内静默回血补账：扫本轮新增的 HP_CHANGE 事件，血涨且组内没有该 uid 的回血行 → 补一条带账字段的日志行。
    //   hpBefore 取该 uid 上一事件（没有就取本帧起点快照），healAmount 取实际血量差，不做二次取整。
    auditSilentHeals = () => {
        const evs = group._events || [];
        const gained = [];
        for (let i = healEvtCursor; i < evs.length; i++) {
            const ev = evs[i];
            if (!ev || ev.eventType !== UNIT_EVENT_TYPES.HP_CHANGE) continue;
            const uid = ev.unitUid;
            const hp = ev.payload && ev.payload.hp;
            if (uid == null || typeof hp !== 'number' || !isFinite(hp)) continue;
            const prev = healTrace.has(uid) ? healTrace.get(uid) : { hp, maxHp: ev.payload && ev.payload.maxHp };
            // maxHp 同帧抬升 = 成长类血上限同步（以武会友等），连带回的血不是治疗，静默审计不追
            if (prev.maxHp != null && ev.payload && ev.payload.maxHp != null && ev.payload.maxHp > prev.maxHp + 1e-9) {
                healTrace.set(uid, { hp: ev.payload.hp, maxHp: ev.payload.maxHp });
                continue;
            }
            if (hp > prev.hp + 1e-9 && hp > 0) gained.push({ uid, hpBefore: prev.hp, hpAfter: hp, amount: hp - prev.hp });
            healTrace.set(uid, { hp: ev.payload && ev.payload.hp, maxHp: ev.payload && ev.payload.maxHp });
        }
        healEvtCursor = evs.length;
        if (gained.length === 0 || !group.data || !group.data.entries) return;
        // 同一 uid 一段内多次抬血合并成一条，避免连续事件刷屏
        const merged = new Map();
        for (const h of gained) {
            const m = merged.get(h.uid);
            if (m) { m.hpAfter = h.hpAfter; m.amount += h.amount; } else merged.set(h.uid, { ...h });
        }
        for (const h of merged.values()) {
            if (hasLoggedHealForUid(group, log, healLogFrom, h.uid)) continue;
            const healed = findUnitByUid(A, B, h.uid);
            // 方案 A（2026-12-14）：回血事件可能比回血行晚一组才落进 group._events（flushBattleEvents 按下一次 flush 归组）。
            //   账本里每笔真实回血记了落地后的血量 hpAfter：本组上涨的组末血量若能认领一条未认领的账，
            //   说明这笔回血已在上一组的战报行里播过，不再重复补「🩹 静默回复」。
            if (healed && claimHealAudit(healed, h.hpAfter)) continue;
            const name = (healed && healed.name) || '单位';
            insertSilentHealEntry(group, {
                type: 'info',
                text: `<span class="green">🩹 ${name} 静默回复+${fmtNum(h.amount)}（${fmtHpText(h.hpBefore)} → ${fmtHpText(h.hpAfter)}）</span>`,
                isHealEntry: true,
                healUnitUid: h.uid,
                healAmount: h.amount,
                hpBefore: h.hpBefore,
                hpAfter: h.hpAfter,
                isSilentHeal: true
            }, h);
        }
    };

    const postReboundEntry = dmgResult.reboundEntry;
    if (postReboundEntry) { log.push(postReboundEntry); }

    if (dmgCalc.derivedEntries && dmgCalc.derivedEntries.length > 0) {
        for (const entry of dmgCalc.derivedEntries) {
            group.data.entries.push(entry);
        }
    }

    // 结构前置（2026-12-15 信号即语义）：declarations/extraRequests 数组必须在 HIT_CONFIRMED 之前创建，
    //   并由 HIT_CONFIRMED 与 AFTER_DAMAGE_APPLIED 共用同一对数组——
    //   挂在 HIT_CONFIRMED 的 on-hit 效果（core/216 installOnHitEffects）push 进去的声明，
    //   由 AFTER_DAMAGE_APPLIED 之后的 resolveAfterDamageEffects 统一消费，不会丢。
    const afterDamageExtraRequests = [];
    const afterDamageDeclarations = [];
    // 阶段 A：打中确认。常规路径下「打中」必然成立（能走到这里 = 没被闪避/遮挡/免疫拦下），
    //   与「掉了多少血」解耦：shieldAbsorbed 恒 0（本路径不经过护罩），实扣取 applyAttackResult 后的差值。
    // 阶段三（2026-12-21）：统一攻击结算事实（正常命中分支）——数值全部取自 core/225/212 的 dmgResult，
    //   同一对象挂进 HIT_CONFIRMED / AFTER_DAMAGE_APPLIED 的 payload.settlement；hpLossApplied/atkAct 等旧字段保留并由 settlement 派生。
    // 阶段四（2026-12-21）：顶层旧字段 dmg 退场（消费口全切 settlement.dmg；缺字段经 core/225 readAttackSettlement 抛错）。
    const attackSettlement = Object.freeze({
        dmg: dmgCalc.dmg,
        hpLossApplied: hitHpLossApplied,
        shieldAbsorbed: 0,
        cappedLoss: dmgResult.cappedLoss,
        hpBefore: dmgResult.hpBefore,
        hpAfterHit: dmgResult.hpAfterHit,
        dead: dmgResult.dead,
        displayDamage: dmgResult.displayDamage,
        atkAct: dmgResult.atkAct,
        defAct: dmgResult.defAct,
        shielded: false,
        immune: false
    });
    eventBus.emit(SIGNAL_TYPES.HIT_CONFIRMED, {
        unit, target, hpLossApplied: attackSettlement.hpLossApplied, shieldAbsorbed: attackSettlement.shieldAbsorbed,
        group, allySide, enemySide, log, A, B, state,
        declarations: afterDamageDeclarations, extraRequests: afterDamageExtraRequests,
        immune: false, absorb: null, settlement: attackSettlement
    });

    // 同步 eventBus.emit，所有监听器同步执行，无需 await
    // payload 补 atkAct/defAct：张三丰严阵以待反弹(26 组件)需与通用防战 core/212 同口径，按"被防御抵消部分"计算
    eventBus.emit(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, { unit, target, hpLossApplied: attackSettlement.hpLossApplied, atkAct: attackSettlement.atkAct, defAct: attackSettlement.defAct, group, allySide, enemySide, log, A, B, declarations: afterDamageDeclarations, extraRequests: afterDamageExtraRequests, settlement: attackSettlement });

    if (dmgResult.fortifyDeclarations && dmgResult.fortifyDeclarations.length > 0) {
        afterDamageDeclarations.push(...dmgResult.fortifyDeclarations);
    }
    if (dmgResult.horseReboundDeclarations && dmgResult.horseReboundDeclarations.length > 0) {
        afterDamageDeclarations.push(...dmgResult.horseReboundDeclarations);
    }
    const executedDecls = resolveAfterDamageEffects(afterDamageDeclarations, unit, target, group, allySide, unitActiveBuffs, log, enemySide);
    for (const decl of executedDecls) {
        if (decl._events && decl._events.length > 0) {
            if (!group._events) group._events = [];
            group._events.push(...decl._events);
        }
        if (group && group.data.entries && (decl.logText || decl.factType)) {
            const entry = decl.factType
                ? { factType: decl.factType, data: decl.factData, ...(decl.tailEntry ? { tailEntry: true } : {}) }
                : { type: decl.type === EFFECT_TYPES.SPLASH ? 'buff-splash' : 'info', text: decl.logText };
            if (decl.type === EFFECT_TYPES.LEECH || decl.type === EFFECT_TYPES.HEAL) {
                entry.isHealEntry = true;
                entry.healAmount = decl.value || 0;
                entry.healUnitUid = decl.source ? decl.source.uid : null;
            }
            if (decl.buffType) entry.buffType = decl.buffType;
            if (decl.isDouble) entry.isDouble = decl.isDouble;
            if (decl.attackerUid) entry.attackerUid = decl.attackerUid;
            if (decl.primaryUid) entry.primaryUid = decl.primaryUid;
            if (decl.splashUids) entry.splashUids = decl.splashUids;
            if (decl.splashDmg !== undefined) entry.splashDmg = decl.splashDmg;
            group.data.entries.push(entry);
        }
    }
    if ((target.state._pendingDeath || target.hp <= 0) && !dmgResult.dead) {
        const hasExecute = executedDecls.some(d => d.type === EFFECT_TYPES.EXECUTE && d.target === target);
        if (hasExecute) {
            dmgResult.executeKill = true;
        }
    }

    // 打中后触发的被动出手（灭绝反击、母狮随动）：reason 表自动置 _isLinkAttack（不吃行动权+防乒乓），
    //   灭绝跨阵营反击自动换边；被动出手照样计入她的「每第三次攻击」次数（modules/313 只认本信号）。
    // 反击延后（2026-12-06 方案A）：counterAttack 不在本击伤害后立即出，先只跑非反击的额外攻击；
    //   反击等 AFTER_ATTACK 的白骨爪等后置连击全部落地后再执行，死了就不再反击。
    deferredCounterRequests = afterDamageExtraRequests.filter(r => r.reason === 'counterAttack');
    const immediateExtraRequests = afterDamageExtraRequests.filter(r => r.reason !== 'counterAttack');
    runExtraAttackRequests(immediateExtraRequests, { log, A, B, state, allySide, enemySide, target, group });

    if (!unit.state._isLinkAttack) unit.state._acted = true;

    group._events = (group._events || []).concat(flushBattleEvents());
    // ① 伤害/防御/随动段结束后先补一次：这段里机制直接抬血（无 fact）也能立刻落行，排在组内伤害行之后。
    auditSilentHeals();

    extraRequests = [];
    const afterAttackData = { unit, target, dmg: dmgCalc.dmg, group, allySide, enemySide, log, A, B, state, declarations: [], extraRequests };
    eventBus.emit(SIGNAL_TYPES.AFTER_ATTACK, afterAttackData);
    if (afterAttackData.declarations.length > 0) {
        // 先处理攻盾等回合级状态授予（不参与八类结算）
        resolveRoundStatGrants(afterAttackData.declarations);
        // 再处理既有八类结算
        const clawExecuted = resolveAfterDamageEffects(afterAttackData.declarations, unit, target, group, allySide, unitActiveBuffs, log, enemySide);
        // 先处理爪击链日志，确保宋青书回血日志最后出现
        for (const decl of clawExecuted) {
            if (decl._events && decl._events.length > 0) {
                if (!group._events) group._events = [];
                group._events.push(...decl._events);
            }
            if (decl.type !== EFFECT_TYPES.CLAW_CHAIN) continue;
            if (decl.hits) {
                for (const hit of decl.hits) {
                    if ((hit.logText || hit.factType) && group && group.data.entries) {
                        const e = hit.factType
                            ? { factType: hit.factType, data: hit.data }
                            : { type: 'info', text: hit.logText };
                        if (hit.isClawHit) { e.isClawHit = true; e.clawAttackerUid = hit.clawAttackerUid; e.clawTargetUid = hit.clawTargetUid; e.isExecute = hit.isExecute; }
                        group.data.entries.push(e);
                    }
                    // 本爪触发的小昭·姊乾坤衍生条目：紧跟该爪条目落组（core/217 逐爪广播回填；减伤已由 core/217 落地到爪伤）。
                    //   clawFast 标记经 projectFactEntry 透传进播放 entry：player/509 按随爪快节奏播（350ms+60ms），不再拖整场节奏
                    if (hit._derivedEntries && hit._derivedEntries.length > 0 && group && group.data.entries) {
                        for (const de of hit._derivedEntries) group.data.entries.push({ ...de, clawFast: true });
                    }
                }
            }
            if (decl.execute && (decl.execute.logText || decl.execute.factType) && group && group.data.entries) {
                const e = decl.execute.factType
                    ? { factType: decl.execute.factType, data: decl.execute.data }
                    : { type: 'info', text: decl.execute.logText };
                if (decl.execute.isClawHit) { e.isClawHit = true; e.clawAttackerUid = decl.execute.clawAttackerUid; e.clawTargetUid = decl.execute.clawTargetUid; e.isExecute = true; }
                group.data.entries.push(e);
                // 斩杀那一刀照杀不减，但仍触发乾坤衍生（治疗+加攻）：条目紧跟斩杀行落组（同 clawFast 快节奏）
                if (decl.execute._derivedEntries && decl.execute._derivedEntries.length > 0) {
                    for (const de of decl.execute._derivedEntries) group.data.entries.push({ ...de, clawFast: true });
                }
            }
        }
        // 再处理其他声明（HEAL 回血日志放最后）
        for (const decl of clawExecuted) {
            if (decl.type === EFFECT_TYPES.CLAW_CHAIN) continue;
            if ((decl.logText || decl.factType) && group && group.data.entries) {
                group.data.entries.push(decl.factType
                    ? { factType: decl.factType, data: decl.factData }
                    : { type: 'info', text: decl.logText });
            }
        }
    }
    }

    function settleAndRecord() {
    // 打完后的连锁（双击、玄冥联动、跟随攻击）：双击判遮挡；forceUnact 保留旧账——请求者出手前先清行动权
    runExtraAttackRequests(extraRequests, { log, A, B, state, allySide, enemySide, target, group, checkBlock: true, forceUnact: true });
    // 反击最后执行（2026-12-06 方案A）：主攻击 + 白骨爪连击 + AFTER_ATTACK 额外攻击全部落地之后才轮到反击。
    //   执行器开头照旧用 _pendingDeath/hp<=0 守卫——被连击打死的人不会再有反击组、也不会有反击提示行。
    if (deferredCounterRequests.length > 0) {
        runExtraAttackRequests(deferredCounterRequests, { log, A, B, state, allySide, enemySide, target, group });
    }

    // 死亡登记：毒/反伤/自伤/斩杀致死时，死亡发生在「补刀/自伤/反伤」之后而非这一刀命中时，
    //   只靠 dmgResult.dead 会漏账。结算前把「本帧是否已经归零/待死」记进 attack fact，供死亡登记通道统一认领；
    //   只加审计字段，不动 alive 渲染口径。
    const attackerDeadAtSettle = !isEffectivelyAlive(unit);
    const targetDeadAtSettle = !isEffectivelyAlive(target);
    // 本帧所有「结算前已归零/待死」的 uid（含毒 DOT、反伤、自伤、斩杀打死的非本组对手）：
    //   统一死亡通道按 uid 认领，体检 184 不再只看这一刀打死的目标。
    const deadBeforeSettle = [];
    for (const u of [...(A || []), ...(B || [])]) {
        if (!u || u.uid == null || preFrameDead.has(u.uid)) continue;
        if (!isEffectivelyAlive(u)) deadBeforeSettle.push({ uid: u.uid, name: u.name, camp: u.camp });
    }

    // 死亡结算恒传固定阵营 A/B：allySide/enemySide 是「出手者视角」，敌方出手时两侧被对调，
    //   ON_UNIT_DEATH 的 data.allySide 会变成敌方队伍（圣火记账等钩子按阵营认领会取错人）。
    resolveDeaths(A, B, log);
    // 本帧死亡结算后立刻把事件缓冲收进本组（谁打死的，死亡事件跟谁走）：
    //   留在全局缓冲会被上层攻击帧的 flush 捞走，播放层逐组 APPLY_EVENTS 就会演成死→活→死三段剧透。
    group._events = (group._events || []).concat(flushBattleEvents());
    // ② 死亡/复活段后再补一次：复活抬血、结算前后被动回血都归到本组。
    auditSilentHeals();

    if (group.data) {
        if (group.data.snap) {
            group.data.snap.attackerDeadAtSettle = attackerDeadAtSettle;
            group.data.snap.targetDeadAtSettle = targetDeadAtSettle;
        }
        const dr = group.data.dmgResult || dmgResult;
        if (dr) dr.attackerDead = attackerDeadAtSettle;
        group.data.deaths = deadBeforeSettle;
    }

    return true;
    }

    const prepared = prepareAttackTarget();
    if (prepared.done) return prepared.result;
    const strike = resolveAttackStrikeAndDamage();
    if (strike.done) return strike.result;
    applyHitAndBroadcast();
    return settleAndRecord();
}
