// render/418-actions-translate-heal.js — fact → stageAction 翻译器·回血族（38 拆分）
import { STAGE_ACTION_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
export const VER = 'render/418-actions-translate-heal.js V1.0.1';

// 回血族翻译器表（键=factType）
export const HEAL_TRANSLATORS = {
    // 通用回血：任何走 FACT_TYPES.HEAL 的回血都从这里出动作 —— 新增回血无需再加条目
    [FACT_TYPES.HEAL]: (data, index) => makeHealAction(data, index),
    [FACT_TYPES.KUAI_LE_HEAL]: (data, index) => makeHealAction(data, index),
    [FACT_TYPES.WEI_LEECH]: (data, index) => makeHealAction(data, index),
    [FACT_TYPES.PHANTOM_DISGUISE_HEAL]: (data, index) => makeHealAction(data, index),
    [FACT_TYPES.CLAW_HEAL]: (data, index) => makeHealAction(data, index),
    // 生生不息：一个 fact 可能两口回血（自身 + 溢出接盘者），故单独翻译
    [FACT_TYPES.ENDLESS_BREATH]: (data, index) => translateEndlessBreath(data, index),
    [FACT_TYPES.HOT_BLOOD_HEAL]: (data, index) => makeHealAction(data, index),
    [FACT_TYPES.BLOOD_THIRST_LEECH]: (data, index) => makeHealAction(data, index),
    // 飞行再生飘字改走 afterText：锚点通道（飘字靠「锚文本与正文逐字匹配」触发）任何一环文案漂移
    //   或缓存旧模块就无声哑火；显式 afterText 不依赖文本匹配，本类故障从结构上消灭。
    [FACT_TYPES.FLYER_REGEN]: (data, index) => ({ ...makeHealAction(data, index), timing: 'afterText' }),
    // 圣火令·救援（2026-11-13）：与其它回血同构
    [FACT_TYPES.HEX_ACTIVE_HEAL]: (data, index) => makeHealAction(data, index)
};

// 通用回血动作（本族共用；攻击族 makeAttackAction 的组内 entries 回血也从这里取，故导出）
export function makeHealAction(data, index) {
    return {
        kind: STAGE_ACTION_TYPES.HEAL,
        actorUid: data.healUnitUid ?? data.unitUid ?? data.sourceUid ?? null,
        targetUid: data.healUnitUid ?? data.unitUid ?? data.sourceUid ?? null,
        amount: Math.round(data.heal ?? data.leechVal ?? data.leech ?? data.totalHeal ?? 0),
        anchorIndex: 0,
        factIndex: index,
        // 自带技能飘字（以武会友 🐉）：420 的 HEAL fx 据此改飘技能 logo，不飘回血数字
        ...(data.floatText ? { floatText: data.floatText } : {})
    };
}

// 张三丰·生生不息：自身与溢出接盘者各一条回血动作，timing 显式 afterText —— 弹幕跟在日志文字之后，
// 与 PASS 休息回血同款（不写 afterText 会被 HEAL 的 timing 函数当 anchor 处理）。
function translateEndlessBreath(data, index) {
    const actions = [];
    const selfHeal = Math.round(data.heal || 0);
    // 付费触发扣攻飘字（⚔-N，与八卦阵 BAGUA_ARRAY 的 atkDelta 飘字同款；fail fact cost 为空自动跳过）
    const cost = Math.round(data.cost || 0);
    if (cost > 0 && data.unitUid) {
        actions.push({ kind: STAGE_ACTION_TYPES.STAT_CHANGE, statKind: 'atk', targetUid: data.unitUid, gain: -cost, factIndex: index, timing: 'afterText' });
    }
    if (selfHeal > 0 && data.unitUid) {
        actions.push({
            kind: STAGE_ACTION_TYPES.HEAL,
            actorUid: data.unitUid, targetUid: data.unitUid, amount: selfHeal,
            hpAfter: typeof data.hpAfter === 'number' ? data.hpAfter : null,
            anchorIndex: 0, factIndex: index, timing: 'afterText'
        });
    }
    const overflowHeal = Math.round(data.overflowHealed || 0);
    if (overflowHeal > 0 && data.overflowToUid) {
        actions.push({
            kind: STAGE_ACTION_TYPES.HEAL,
            actorUid: data.overflowToUid, targetUid: data.overflowToUid, amount: overflowHeal,
            hpAfter: typeof data.overflowToHpAfter === 'number' ? data.overflowToHpAfter : null,
            anchorIndex: 0, factIndex: index, timing: 'afterText'
        });
    }
    // 攻防二选一的加成飘字（用户定调：该加攻加攻、该加防加防，随回血同时升）：
    //   atkGain→ATK_BUFF_FLOAT（橙⚔ 左上，原通道）、defGain→DEF_BUFF_FLOAT（钢蓝🛡 右上，新通道）。
    //   翻译器只派动作，emit 由 39 的 STAT_CHANGE 演出帧发——与回血弹幕同帧，不抢日志文字。
    const selfAtk = Math.round(data.atkGain || 0), selfDef = Math.round(data.defGain || 0);
    if (selfAtk > 0 && data.unitUid) {
        actions.push({ kind: STAGE_ACTION_TYPES.STAT_CHANGE, statKind: 'atk', targetUid: data.unitUid, gain: selfAtk, factIndex: index, timing: 'afterText' });
    }
    if (selfDef > 0 && data.unitUid) {
        actions.push({ kind: STAGE_ACTION_TYPES.STAT_CHANGE, statKind: 'def', targetUid: data.unitUid, gain: selfDef, factIndex: index, timing: 'afterText' });
    }
    const recvAtk = Math.round(data.overflowAtkGain || 0), recvDef = Math.round(data.overflowDefGain || 0);
    if (recvAtk > 0 && data.overflowToUid) {
        actions.push({ kind: STAGE_ACTION_TYPES.STAT_CHANGE, statKind: 'atk', targetUid: data.overflowToUid, gain: recvAtk, factIndex: index, timing: 'afterText' });
    }
    if (recvDef > 0 && data.overflowToUid) {
        actions.push({ kind: STAGE_ACTION_TYPES.STAT_CHANGE, statKind: 'def', targetUid: data.overflowToUid, gain: recvDef, factIndex: index, timing: 'afterText' });
    }
    return actions.length > 0 ? actions : null;
}
