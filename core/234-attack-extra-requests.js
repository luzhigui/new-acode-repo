import { setStateLinkAttack } from './260-state-accessors.js';
// core/234-attack-extra-requests.js — 额外攻击统一执行器与被动出手防连锁意图表，从 core/209 拆出
// 预估字节数：约 11.3 KB（11286 字节）
// V1.0.0 | 2026-12-24 从 core/209-battle-attack.js 拆出；执行回调由 209 注入，避免 core 循环依赖
// V1.0.1 | 2026-12-27 额外出手前清 _charmedBy 再算敌我（修复魅惑攻击后敌我阵营带反→第二击误打另一队友）；幻影/蛛舞模仿体已死则取消同一攻击者的后续出手
export const VER = 'core/234-attack-extra-requests.js V1.0.1';

import { isActed, setActed, isPendingDeath } from './218-state-keys.js';
import { isEffectivelyAlive, isBlocked, teamOf, enemyTeamOf } from './203-battle-utils.js';
import { isPhantomMimicHitGone } from './228-battle-attack-helpers.js';

// —— 额外攻击统一执行器 ——
// 三个信号口收来的 extraRequests 全走这一个函数：AFTER_MISS（打空/被闪避后的补刀）、
//   AFTER_DAMAGE_APPLIED（灭绝反击、母狮随动）、AFTER_ATTACK（双击、玄冥联动、跟随攻击）。
// 三个开关区分口径：doubleStrikeUnitUid（miss 口传外层双击 uid，补刀归并同一次双击）、
//   checkBlock（afterAttack 口的双击要判遮挡）、forceUnact（afterAttack 口请求者出手前先清行动权）。
// 新机制挂被动出手：监听上面三个信号，往 data.extraRequests push 一条
//   { unit, targetUid, reason, priority, actedMode, actedSnapshot }。
//   reason 进 LINK_REASONS 的（反击/随动/联动类）：执行期间自动置 _isLinkAttack——不吃行动权 + 不触发同类（防乒乓）；
//     想让额外出手也不占本回合行动权，配 actedMode:'restore' + actedSnapshot: isActed(unit)。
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
    energyUltVolley:    { label: '奥义·追击',   policy: '引擎防' },   // 远程通用奥义（modules/373）：随机再攻击一次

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

export function runExtraAttackRequests(requests, opts, executeAttack) {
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
        // 幻影伪装/蛛舞迷心误伤队友且模仿体已被本击打死/打飞（幻象破除、清醒）：
        //   同一攻击者由本次攻击派生的后续出手（概率连击/武学奇才/渡劫连击等）全部取消，
        //   既不换目标补刀另一个队友，也不转打敌人。
        if (group && req.unit && target && group.data && group.data.attacker
            && group.data.attacker.uid === req.unit.uid
            && isPhantomMimicHitGone(group, req.unit, target)) continue;
        if (checkBlock && req.reason === 'doubleStrike' && !req.ignoreBlock && isBlocked(req.unit, allySide)) continue;
        executedUids.add(req.unit.uid);
        if (forceUnact) setActed(req.unit, false);
        if (req.actedMode === 'allow') setActed(req.unit, false);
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
        if (isLinkReq) setStateLinkAttack(req.unit, true);
        // 被动出手原因透传（纯展示用，不参与引擎判定）：反击/跟随/随动/联动/追击等
        //   reason 记进 _linkReason，core/213 快照进 attack fact → render/407 战报行内徽章 + render/420 出手帧头顶飘字
        if (req.reason) req.unit.state._linkReason = req.reason;
        // 提示行延迟到真正出手这一刻才落组（req.infoText）：入队时还不知道他是否真能出手
        //   （殷天正的反击请求可能被本击连锁斩杀作废），提前落行会写出「已死之人反击」的假日志
        if (req.infoText && group && group.data && group.data.entries) group.data.entries.push({ type: 'info', text: req.infoText });
        // 回退判据带 _pendingDeath：原目标同击致死后 alive 仍是 true（死亡结算才清），
        //   只判 alive 会把"待死"的 uid 当活人锁过去，锁定路径用严判据找不到人 → 白跳一次。回退 null 走正常选目标。
        const extraTargetUid = req.targetUid || (target && target.alive && !isPendingDeath(target) ? target.uid : null);
        // 跨阵营额外攻击（如灭绝反击）：allySide/enemySide 是「原行动者视角」，反击者在对侧，
        //   必须按出手者阵营重算两侧，否则会从自己人里挑目标（同阵营出手者重算结果不变，天然兼容）。
        //   _charmedBy 是上一击选目标时留下的魅惑关系（prepareAttackTarget 入口也会清）；
        //   必须清掉再算，否则被魅惑者的敌我两侧会算反（明教被成昆迷惑 → reqEnemySide 变成明教），
        //   连接在目标消失后走正常重新选敌时会从队友里挑人（2026-12-27 范遥连击误打庄铮）。
        if (req.unit.state && req.unit.state._charmedBy) req.unit.state._charmedBy = null;
        const reqAllySide = teamOf(req.unit, A, B);
        const reqEnemySide = enemyTeamOf(req.unit, A, B);
        if (req.ignoreDodge) req.unit.state._ignoreDodge = true;
        // 被动出手伤害系数（反击×0.8/跟随×0.6）：进额外攻击前写 state，伤害计算统一乘，结束即清（-1=无）
        if (req.dmgRatio != null) req.unit.state._extraDmgRatio = req.dmgRatio;
        executeAttack(req.unit, reqAllySide, reqEnemySide, log, A, B, state, doubleStrikeUnitUid, extraTargetUid, req);
        if (req.dmgRatio != null) req.unit.state._extraDmgRatio = -1;
        if (req.ignoreDodge) req.unit.state._ignoreDodge = false;
        if (isLinkReq) setStateLinkAttack(req.unit, false);
        req.unit.state._linkReason = null;
        if (req.actedMode === 'restore') setActed(req.unit, req.actedSnapshot);
    }
}
