// render/428-attack-translator-impl.js — 攻击族 fact → stageAction 翻译器实现（从 render/416 拆出）
// 预估字节数：约 9.9 KB（10115 字节）
// V1.0.0 | 2026-12-25 从 render/416-actions-translate-attack.js 拆出 ATTACK_TRANSLATORS 与 makeAttackAction，416 只做聚合转口
// V1.1.0 | 2026-12-25 攻击组内 entries/标记特效翻译拆至 render/429-attack-entry-effects.js
export const VER = 'render/428-attack-translator-impl.js V1.1.0';
import { makeFXSnapshot } from '../infra/102-core-utils.js';
import { STAGE_ACTION_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { buildAttackEffects } from './429-attack-entry-effects.js';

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

    const { beforeEffects, afterTextEffects, hpPctEffects } = buildAttackEffects(data, { attacker, target, dead, index });

    return [...beforeEffects, baseAction, ...afterTextEffects, ...hpPctEffects];
}
