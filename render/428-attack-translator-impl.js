// render/428-attack-translator-impl.js — 攻击族 fact → stageAction 翻译器实现（从 render/416 拆出）
// 预估字节数：约 27.6 KB（28286 字节）
// V1.0.0 | 2026-12-25 从 render/416-actions-translate-attack.js 拆出 ATTACK_TRANSLATORS 与 makeAttackAction，416 只做聚合转口
export const VER = 'render/428-attack-translator-impl.js V1.0.0';
import { makeFXSnapshot } from '../infra/102-core-utils.js';
import { STAGE_ACTION_TYPES, FACT_TYPES, CAMP_TYPES, BUFF_EFFECT_TYPES, SKILL_CUE_KINDS } from '../infra/106-battle-enums.js';
import { makeHealAction } from './418-actions-translate-heal.js';
// 攻击组内回血名单改从契约层引（原先硬编码在本文件 L205，新增回血忘加 = 攻击组内飘字静默漏掉）
import { ATTACK_GROUP_HEAL_FACTS } from '../infra/107-fact-contract.js';

// 攻击族翻译器表（键=factType）
export const ATTACK_TRANSLATORS = {
    [FACT_TYPES.ATTACK]: (data, index) => makeAttackAction(data, index),
    [FACT_TYPES.MISS]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.MISS,
        actorUid: data.attacker?.uid ?? null,
        targetUid: data.target?.uid ?? null,
        // 苦练蓄力：打空同样算宋青书本回合出手，💪 不被命中判定吞掉（快照 state 块带 _kuLianActive）
        isKuLianAttack: data.attacker?.state?._kuLianActive === true,
        // 被动出手原因：反击/跟随打空也能认出来（attacker 快照 state 块携带）
        linkReason: data.attacker?.state?._linkReason ?? null,
        fx: data.fxSnapshot || null,
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.DODGE]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.DODGE,
        actorUid: data.attacker?.uid ?? null,
        targetUid: data.dodger?.uid ?? null,
        // 苦练蓄力：被闪避（含闪避反击）同样算宋青书本回合出手，💪 照播
        isKuLianAttack: data.attacker?.state?._kuLianActive === true,
        reboundDmg: data.reboundDmg,
        dead: data.attackerHpAfter <= 0,
        // 是否真被眩晕（_ctrlImmune 单位 false）：render/420 据此决定是否置灰
        stunned: data.stunned !== false,
        linkReason: data.attacker?.state?._linkReason ?? null,
        // 韦一笑闪避反击吸血带给演出层，用于补吸血飘字
        weiHeal: data.weiHeal || null,
        fx: data.fxSnapshot || null,
        factIndex: index,
        timing: 'beforeText'
    }),
    [FACT_TYPES.EMPTY_TARGET]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.EMPTY_TARGET,
        actorUid: data.attacker?.uid ?? null,
        reason: data.reason,
        factIndex: index,
        timing: 'beforeText'
    }),
    [FACT_TYPES.WARRIOR_EXECUTE]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.EXECUTE,
        actorUid: data.unitUid ?? data.unit?.uid ?? null,
        targetUid: data.targetUid ?? data.uidD ?? data.target?.uid ?? null,
        dmg: data.dmg ?? null,
        dead: data.isDead ?? true,
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.CLAW_EXECUTE]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.EXECUTE,
        actorUid: data.unitUid ?? data.unit?.uid ?? null,
        targetUid: data.targetUid ?? data.uidD ?? data.target?.uid ?? null,
        dmg: data.dmg ?? null,
        dead: data.isDead ?? true,
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.XIN_HUN_DEATH]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.DEATH,
        actorUid: data.uidD ?? null,
        targetUid: data.uidD ?? null,
        dead: true,
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.SPIDER_STRIKE]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.SPIDER_STRIKE,
        actorUid: data.unitUid ?? null,
        targetUid: data.targetUid ?? null,
        dmg: data.totalDmg,
        dead: data.isDead,
        factIndex: index,
        timing: 'beforeText'
    }),
    [FACT_TYPES.HORSE_REBOUND]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.REBOUND,
        actorUid: data.attackerUid ?? null,
        // 2026-11-04 修飘字落点：反弹伤害打在攻击者身上，须飘在攻击者（data.attackerUid）头顶；
        //   原写 data.unitUid（巨马自己）——巨马没掉血却冒数字、攻击者掉血没字
        targetUid: data.attackerUid ?? null,
        dmg: Math.round(data.rebound ?? 0),
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.DISCIPLE_REBOUND]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.REBOUND,
        actorUid: data.unitUid ?? null,
        targetUid: data.unitUid ?? null,     // 飘字落攻击者（unitUid=挨反弹者），sourceName 仅进日志
        dmg: Math.round(data.rebound ?? 0),
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.FORTIFY_REBOUND]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.REBOUND,
        actorUid: data.attackerUid ?? null,
        // 2026-11-04 修落点（与巨马同病）：反弹伤害扣在攻击者身上，须飘攻击者（attackerUid）头顶；
        //   原写 data.unitUid（防战自己）——防战没掉血却冒数字、攻击者掉血没字
        targetUid: data.attackerUid ?? null,
        dmg: Math.round(data.reboundDmg ?? 0),
        bannerText: '🛡️ 严阵以待！',
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.DODGE_REBOUND]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.REBOUND,
        actorUid: data.attackerUid ?? null,
        targetUid: data.attackerUid ?? null,   // 反弹扣攻击者血，飘攻击者头顶（与严阵同构）
        dmg: Math.round(data.reboundDmg ?? 0),
        bannerText: '🌀 闪避反击！',
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.XUAN_MING_DOT]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.DOT,
        targetUid: data.uidD ?? null,
        dmg: data.dot,
        dead: data.isDead,
        factIndex: index,
        timing: 'beforeText'
    }),
    [FACT_TYPES.WIND_ASSAULT_SPLASH]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.SPLASH,
        actorUid: data.attackerUid ?? data.unitUid ?? null,
        targetUid: data.primaryUid ?? null,
        splashUids: data.splashUids ?? data.targets?.map(t => t.uid) ?? [],
        splashDmg: data.splashDmg ?? null,
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.METEOR_SHOWER_SPLASH]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.SPLASH,
        actorUid: data.attackerUid ?? data.unitUid ?? null,
        targetUid: data.primaryUid ?? null,
        splashUids: data.splashUids ?? data.targets?.map(t => t.uid) ?? [],
        splashDmg: data.splashDmg ?? null,
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.DOUBLE_STRIKE]: (data, index) => data.success
        ? { kind: STAGE_ACTION_TYPES.BANNER, text: '⚡ 概率连击！', factIndex: index, timing: 'beforeText', nonBlocking: true }
        : null,
    [FACT_TYPES.SPIDER_DOUBLE_STRIKE]: (data, index) => ({ kind: STAGE_ACTION_TYPES.BANNER, text: '⚡ 概率连击！', factIndex: index, timing: 'beforeText' }),
    [FACT_TYPES.XING_FEN_GRANT]: () => null,
    // 圣火令·打击（2026-11-13）：单目标真伤，走 DOT 舞台（afterText 播伤害飘字）
    [FACT_TYPES.HEX_ACTIVE_DMG]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.DOT,
        targetUid: data.unitUid ?? null,
        dmg: data.dmg,
        dead: data.isExecute && data.hpAfter <= 0,
        factIndex: index,
        timing: 'afterText'
    })
};

function makeAttackAction(data, index) {
    const attacker = data.attacker;
    const target = data.target;
    const dmgResult = data.dmgResult;
    // 与伤害行/血条同源：hpBonus 在 core/212 已从扣血里抵掉，演出数字与血条预演不得再按原 dmg（否则飘字 18、血条掉 13）；
    // 单次受伤上限（cappedLoss）同理必须扣掉，否则演出层拿到截断前的大数字（庄铮断锤：实掉 1、这里 26）。
    const dmg = Math.round(Math.max(0, (dmgResult?.dmg ?? 0) - (data.dmgCalc?.hpBonus ?? 0) - (dmgResult?.cappedLoss ?? 0)));
    const dead = !!(dmgResult?.dead || dmgResult?.executeKill);
    const hpAfter = data.snap?.targetHpAfter !== undefined
        ? data.snap.targetHpAfter
        : Math.floor(target?.hp ?? 0);
    const hpBefore = dmgResult?.hpBefore ?? Math.floor(target?.hp ?? 0);

    const baseAction = {
        kind: STAGE_ACTION_TYPES.ATTACK,
        actorUid: attacker?.uid ?? null,
        targetUid: target?.uid ?? null,
        dmg,
        hpBefore,
        hpAfter,
        dead,
        fx: makeFXSnapshot(attacker, target),
        factIndex: index,
        timing: 'beforeText',
        // 演出字段（从 fact 携带到 stageAction，供 applyStageActionToFX 消费）
        attackerRole: data.snap?.attackerRole ?? attacker?.role ?? null,
        waveTaunt: data.dmgCalc?.waveTaunt ?? null,
        waveUnitUid: data.dmgCalc?.waveUnit?.uid ?? null,
        waveUnit: data.dmgCalc?.waveUnit ?? null,
        isKuLianAttack: data.snap?.isKuLianAttack ?? false,
        isLinkAttack: data.snap?.isLinkAttack ?? false,
        // 被动出手原因：render/420 出手帧据此发头顶飘字徽章
        linkReason: data.snap?.linkReason ?? null,
        isDashStrikeFx: data.isDashStrikeFx ?? false,
        // 灭绝师太：出手计数文本（壹/貳/參）与三击吸血量，由 render/420 在她出手演出帧消费
        miejueCountText: data.miejueCountText ?? null,
        miejueLeech: data.miejueLeech ?? 0,
        // 胖远桥：两技能演出标记（由 modules/312 写进本击 fact），render/420 出手帧据此发信号
        pangTaunt: data.pangTaunt ?? false,
        pangClumsy: data.pangClumsy ?? false,
        // 箭靶标记碎裂：本击消费了 🎯 时由 modules/312 写进本击 fact → 命中帧（伤害弹幕之前）播碎裂
        markBurst: data.markBurst ?? false
    };

    // 从 attack fact 的 entries 提取 afterText 特效，靠 e.type/e.factType 区分：溅射 / 白骨爪 / 乾坤飘字 / 死亡画笔
    const afterTextEffects = [];
    const beforeEffects = [];   // 破防等「攻击前」效果：引擎序在伤害计算前，飘字赶在箭矢/💥 之前
    const entries = data.entries || [];
    for (const e of entries) {
        if (!e) continue;
        if (e.type === 'buff-splash' || (e.factType && [FACT_TYPES.METEOR_SHOWER_SPLASH, FACT_TYPES.WIND_ASSAULT_SPLASH].includes(e.factType))) {
            afterTextEffects.push({
                kind: STAGE_ACTION_TYPES.BUFF_EFFECT,
                effectType: BUFF_EFFECT_TYPES.SPLASH,
                attackerUid: e.attackerUid ?? attacker?.uid ?? null,
                primaryUid: e.primaryUid ?? target?.uid ?? null,
                splashUids: e.splashUids ?? (e.data?.targets?.map(t => t.uid) ?? []),
                splashDmg: e.splashDmg ?? null,
                // 溅射减防（流星 splashDefReduce，core/204 对每个溅射目标 STAT_CHANGE 已实改）；
                //   buff-splash/乘风等无此字段为 null，render/420 有值才飘「🛡-N」
                splashDefReduce: e.data?.defReduce ?? null,
                buffType: e.buffType ?? null,
                factIndex: index,
                timing: 'afterText'
            });
        } else if (e.buffType === 'qiankun_atk' && e.atkTargetUid && e.atkGain) {
            afterTextEffects.push({
                kind: STAGE_ACTION_TYPES.BUFF_EFFECT,
                effectType: BUFF_EFFECT_TYPES.ATK_BUFF,
                targetUid: e.atkTargetUid,
                gain: e.atkGain,
                factIndex: index,
                timing: 'afterText'
            });
        } else if (e.factType === FACT_TYPES.FORTIFY_SHIELD) {
            // 坚盾/攻盾飘字（老板 demo 定稿）：与 💥 同拍（本行 afterText，箭矢落点后紧跟）。
            //   fact 走组内 entries（tryFortify 优先推 group），此前白名单没它 → 只有日志行没有 🛡️ 飘字。
            afterTextEffects.push({
                kind: STAGE_ACTION_TYPES.STAT_CHANGE,
                statKind: 'def',
                targetUid: e.data?.unitUid ?? null,
                gain: e.data?.increment ?? 0,
                factIndex: index,
                timing: 'afterText'
            });
        } else if (e.factType && ATTACK_GROUP_HEAL_FACTS.includes(e.factType)) {
            const healAction = makeHealAction(e.data || {}, index);
            if (healAction && healAction.amount) {
                healAction.timing = 'afterText';
                afterTextEffects.push(healAction);
            }
            // 热血奋战：附一条 nonBlocking 横幅，翻倍时文案不同
            // 修「翻倍横幅不提示」：原先读 e.data.isDouble，但 isDouble 并不在声明携带的 factData 里——
            //   core/204 把它挂在**声明顶层**，由 core/209 L314 落到 entry 顶层（entry.isDouble），
            //   故 e.data.isDouble 恒为 undefined，横幅永远只出「❤️ 热血奋战」。改读 entry 顶层字段。
            if (e.factType === FACT_TYPES.HOT_BLOOD_HEAL) {
                afterTextEffects.push({
                    kind: STAGE_ACTION_TYPES.BANNER,
                    text: e.isDouble ? '❤️‍🔥 热血奋战（翻倍）' : '❤️ 热血奋战',
                    factIndex: index,
                    timing: 'afterText',
                    nonBlocking: true
                });
            }
        } else if (e.factType === FACT_TYPES.QIAN_KUN_DERIVED) {
            const derivedData = e.data || {};
            if (derivedData.healTargetUid && derivedData.heal) {
                afterTextEffects.push({
                    kind: STAGE_ACTION_TYPES.HEAL,
                    actorUid: derivedData.healTargetUid,
                    targetUid: derivedData.healTargetUid,
                    amount: Math.round(derivedData.heal),
                    factIndex: index,
                    timing: 'afterText'
                });
            }
            if (derivedData.atkTargetUid && derivedData.atkGain) {
                afterTextEffects.push({
                    kind: STAGE_ACTION_TYPES.BUFF_EFFECT,
                    effectType: BUFF_EFFECT_TYPES.ATK_BUFF,
                    targetUid: derivedData.atkTargetUid,
                    gain: derivedData.atkGain,
                    factIndex: index,
                    timing: 'afterText'
                });
            }
        } else if (e.factType === FACT_TYPES.FORTIFY_REBOUND) {
            // 严阵以待反伤：飘在攻击者（受伤者）头上；横幅 nonBlocking，不阻塞主流程
            afterTextEffects.push({
                kind: STAGE_ACTION_TYPES.REBOUND,
                actorUid: e.data?.unitUid ?? null,
                targetUid: e.data?.attackerUid ?? null,
                dmg: Math.round(e.data?.reboundDmg ?? 0),
                factIndex: index,
                timing: 'afterText'
            });
            afterTextEffects.push({
                kind: STAGE_ACTION_TYPES.BANNER,
                text: '🛡️ 严阵以待！',
                factIndex: index,
                timing: 'afterText',
                nonBlocking: true
            });
        } else if (e.factType === FACT_TYPES.QIAN_KUN_UPGRADED || e.factType === FACT_TYPES.QIAN_KUN_BASIC) {
            // 乾坤大挪移：翻译器永远不会被调用（fact 藏在 attack.data.entries 里，不在 log 顶层），
            // 飘字只能在这里扫 entries 产出。自伤与反弹各一条。
            const kd = e.data || {};
            if (kd.zhangUid && kd.selfDmg > 0) {
                afterTextEffects.push({
                    kind: STAGE_ACTION_TYPES.REBOUND,
                    actorUid: kd.zhangUid,
                    targetUid: kd.zhangUid,
                    dmg: Math.round(kd.selfDmg),
                    factIndex: index,
                    timing: 'afterText'
                });
            }
            if (kd.attackerUid && kd.rebound > 0) {
                afterTextEffects.push({
                    kind: STAGE_ACTION_TYPES.REBOUND,
                    actorUid: kd.attackerUid,
                    targetUid: kd.attackerUid,
                    dmg: Math.round(kd.rebound),
                    factIndex: index,
                    timing: 'afterText'
                });
            }
        } else if (e.factType === FACT_TYPES.HORSE_REBOUND) {
            // 拒马反伤：同上，飘在攻击者头上
            afterTextEffects.push({
                kind: STAGE_ACTION_TYPES.REBOUND,
                actorUid: e.data?.unitUid ?? null,
                targetUid: e.data?.attackerUid ?? null,
                dmg: Math.round(e.data?.rebound ?? 0),
                factIndex: index,
                timing: 'afterText'
            });
        } else if (e.factType === FACT_TYPES.BREAK_DEF) {
            // 破防改攻击前飘（老板拍板正序：🛡-2 先 → 箭矢+💥 → 坚盾🛡+1）：
            //   引擎里破防在伤害计算**之前**（伤害公式用减过的防），飘字跟随引擎序才不怪；
            //   此前挂 afterText = 破防跑到伤害后面，与坚盾挤同拍。fact 无 uid 但作用对象恒为本击目标，
            //   借 target.uid；本击打死目标不飘（别在尸体格子上跳数字，与 RONG_HUI_BONUS 同口径）。
            const bd = e.data || {};
            if (target?.uid && bd.reduce > 0 && !dead) {
                beforeEffects.push({
                    kind: STAGE_ACTION_TYPES.STAT_CHANGE,
                    statKind: 'def',
                    targetUid: target.uid,
                    gain: -Math.round(bd.reduce),
                    factIndex: index,
                    timing: 'beforeText'
                });
            }
        } else if (e.factType === FACT_TYPES.METEOR_SHOWER_MAIN) {
            // 流星赶月 40% 加深：BONUS_DMG 在主伤害之后由 core/217 裁定器单独实扣（不在主攻击 dmg 里），
            //   此前只有金色战报行、头顶零飘字。目标恒为本击主目标；本击打死目标时裁定器对死目标不扣血（同 RONG_HUI 口径），故 !dead 才飘。
            const mm = e.data || {};
            const mmUid = mm.targetUid ?? target?.uid ?? null;
            if (mmUid && mm.bonusDmg > 0 && !dead) {
                afterTextEffects.push({
                    kind: STAGE_ACTION_TYPES.DAMAGE_FLOAT,
                    targetUid: mmUid,
                    dmg: Math.round(mm.bonusDmg),
                    factIndex: index,
                    timing: 'afterText'
                });
            }
            // 主目标减防（mainDefReduce，core/204 STAT_CHANGE 已实改）：走 STAT_CHANGE(def) 飘「🛡-N」，
            //   与加深同组 afterText；目标已死则减防无意义不飘。减防飘字在头顶镜像位，与掉血数字不重叠。
            if (mmUid && mm.defReduce > 0 && !dead) {
                afterTextEffects.push({
                    kind: STAGE_ACTION_TYPES.STAT_CHANGE,
                    statKind: 'def',
                    targetUid: mmUid,
                    gain: -Math.round(mm.defReduce),
                    factIndex: index,
                    timing: 'afterText'
                });
            }
        } else if (e.factType === FACT_TYPES.WIND_ASSAULT_SPLASH || e.factType === FACT_TYPES.METEOR_SHOWER_SPLASH) {
            // 胖远桥·莽撞的溅射分支：他被流星/乘风溅射到时同样 +攻（modules/312 在 SPLASH_DAMAGED 把
            //   加攻量与本人 uid 写进本溅射 fact 的 data），与主路径同口径飘「⚔+N」——加攻对象是胖远桥本人（被溅射者）。
            const sp = e.data || {};
            if (sp.pangAtkUid && sp.pangAtkGain > 0) {
                afterTextEffects.push({
                    kind: STAGE_ACTION_TYPES.STAT_CHANGE,
                    statKind: 'atk',
                    targetUid: sp.pangAtkUid,
                    gain: Math.round(sp.pangAtkGain),
                    factIndex: index,
                    timing: 'afterText'
                });
            }
        } else if (e.factType === FACT_TYPES.SKILL_ANNOUNCE) {
            // 组内报幕（周颠·癫的出手开场白）：fact 藏在 attack.data.entries 里、不在 log 顶层，
            //   STAT 翻译器扫不到它 —— 🤪 头顶飘字只能在这里补，否则迁进组内后只剩战报行。
            const sa = e.data || {};
            if (sa.floatText && sa.floatUid != null) {
                afterTextEffects.push({
                    kind: STAGE_ACTION_TYPES.SKILL_FLOAT,
                    targetUid: sa.floatUid,
                    text: sa.floatText,
                    factIndex: index,
                    timing: 'afterText'
                });
            }
        } else if (e.factType === FACT_TYPES.RONG_HUI_BONUS) {
            // 张无忌融会贯通：这笔额外伤害由 BONUS_DMG 声明在主攻击结算之后单独扣血，
            // 不在主攻击的 dmg 里（主弹幕只有主伤害），此前只有一行文字、一点飘字都没有。
            // targetAlive=false（已被主攻击打死，裁定器不会再扣这笔）时不飘，免得在尸体格子上跳数字。
            const rh = e.data || {};
            if (rh.targetUid && rh.extra > 0 && rh.targetAlive !== false) {
                afterTextEffects.push({
                    kind: STAGE_ACTION_TYPES.REBOUND,
                    actorUid: attacker?.uid ?? null,
                    targetUid: rh.targetUid,
                    dmg: Math.round(rh.extra),
                    factIndex: index,
                    timing: 'afterText'
                });
            }
        }
    }

    // 胖远桥·正义国字脸：嘲讽那一下就永久加防（modules/312 在 AFTER_ATTACK 把加防量写进本击 fact），
    //   此前只有一行日志文字、无飘字。加防对象是胖远桥自己（= 本击攻击者），走 STAT_CHANGE(def) 通道。
    if (data.pangDefGain > 0 && attacker?.uid) {
        afterTextEffects.push({
            kind: STAGE_ACTION_TYPES.STAT_CHANGE,
            statKind: 'def',
            targetUid: attacker.uid,
            gain: Math.round(data.pangDefGain),
            factIndex: index,
            timing: 'afterText'
        });
    }

    // 胖远桥·莽撞（被动：被攻击后攻击永久+N）：modules/312 在 AFTER_DAMAGE_APPLIED 把加攻量写进本击 fact，
    //   此前只有金色战报行、头顶零飘字。加攻对象是胖远桥自己（= 本击**目标**，他被打了才涨攻），走 STAT_CHANGE(atk) → fx/601 飘「⚔+N」。
    if (data.pangAtkGain > 0 && target?.uid && !dead) {
        afterTextEffects.push({
            kind: STAGE_ACTION_TYPES.STAT_CHANGE,
            statKind: 'atk',
            targetUid: target.uid,
            gain: Math.round(data.pangAtkGain),
            factIndex: index,
            timing: 'afterText'
        });
    }

    // 唐文亮·七伤拳自损掉血弹幕：自损量由 modules/315 写进本击攻击组 data（同 pangTaunt/pangClumsy
    //   的组标记口径）。自损恒不致死（引擎侧留 1 血），锚在出手者自己头顶飘 💥-N——此前只有战报行
    if (data.qiShangSelfDmg > 0 && attacker?.uid) {
        afterTextEffects.push({
            kind: STAGE_ACTION_TYPES.DAMAGE_FLOAT,
            targetUid: attacker.uid,
            dmg: Math.round(data.qiShangSelfDmg),
            factIndex: index,
            timing: 'afterText'
        });
    }

    // 灭绝师太三击吸血：回血飘字改走 HEAL 动作（timing:afterText），与其他角色（九阳/热血/韦一笑/
    //   乾坤）完全同一条已验证通道。此前在 render/420 ATTACK.fx 出手帧同步补发 HEAL_FLOAT，紧贴飞撞/闪光
    //   之后，1.2s 的池化小字（z-index 10003）全程被攻击动画与闪光盖住 → 实机看不到 ❤+N。
    if (data.miejueLeech > 0 && attacker?.uid) {
        afterTextEffects.push({
            kind: STAGE_ACTION_TYPES.HEAL,
            targetUid: attacker.uid,
            amount: data.miejueLeech,
            factIndex: index,
            timing: 'afterText'
        });
    }

    // 唐文亮·七伤齐发（满 7 档）组内横幅：满 7 的横幅文案由 modules/315 写进本击攻击组 data
    //   （qiShangBanner），这里翻成 BANNER 演出、锚本组 factIndex → 与七伤拳那个攻击块同组播放
    if (data.qiShangBanner) {
        afterTextEffects.push({
            kind: STAGE_ACTION_TYPES.BANNER,
            text: data.qiShangBanner,
            factIndex: index,
            timing: 'afterText'
        });
    }

    // 彭莹玉·双面观音：女装把敌方唯一目标拐去误攻队友那一下——
    //   ① 彭莹玉格上揭面具（MASK_PEEL cue，原逻辑）
    //   ② 被魅惑者头顶飘「🌸 不忍下手」
    //      不用爱心：💗 已被宋青书/周芷若「新婚/性奋」占用，会混淆。
    //      花瓣语义 = 被迷住身不由己，不是真心相爱。
    //   时机钉死在攻击文本之前：先揭面具、先飘「不忍下手」，再出这一击的攻击行，
    //   否则观感变成"打完队友才解释为什么"。
    const phantomData = data.phantomFact && data.phantomFact.data;
    if (phantomData && phantomData.sourceSkill === '双面观音' && phantomData.deceiverUid != null) {
        beforeEffects.push({
            kind: STAGE_ACTION_TYPES.SKILL_CUE,
            cue: {
                kind: SKILL_CUE_KINDS.MASK_PEEL,
                unit: { uid: phantomData.deceiverUid, camp: phantomData.deceiverCamp, pos: phantomData.deceiverPos }
            },
            factIndex: index,
            timing: 'beforeText'
        });
        // 被魅惑者头顶飘字：落点是本击攻击者（被魅惑的那个），不是彭莹玉。
        //   注意用 attacker（本函数作用域内的变量），data.unit 在 makeAttackAction 里不存在。
        if (attacker && attacker.uid != null) {
            beforeEffects.push({
                kind: STAGE_ACTION_TYPES.SKILL_FLOAT,
                targetUid: attacker.uid,
                text: '🌸 不忍下手',
                factIndex: index,
                timing: 'beforeText'
            });
        }
    }

    // 血量线弹幕（文本后）
    const hpPctEffects = [];
    if (data.hpPctBefore !== undefined && data.hpPctAfter !== undefined) {
        if (data.hpPctBefore > 40 && data.hpPctAfter <= 40 && data.hpPctAfter > 20) {
            hpPctEffects.push({
                kind: STAGE_ACTION_TYPES.HP_PCT_DANMAKU,
                targetUid: target?.uid ?? null,
                text: target?.camp === CAMP_TYPES.ALLY ? '不好，必须反击了！' : '小儿安敢伤我！',
                factIndex: index,
                timing: 'afterText'
            });
        } else if (data.hpPctBefore > 20 && data.hpPctAfter <= 20) {
            hpPctEffects.push({
                kind: STAGE_ACTION_TYPES.HP_PCT_DANMAKU,
                targetUid: target?.uid ?? null,
                text: target?.camp === CAMP_TYPES.ALLY ? '撑住！' : '已是强弩之末！',
                factIndex: index,
                timing: 'afterText'
            });
        }
    }

    return [...beforeEffects, baseAction, ...afterTextEffects, ...hpPctEffects];
}
