// render/419-actions-translate-stat.js — fact → stageAction 翻译器·属性召唤族（38 拆分）
// 预估字节数：约 16.4 KB（16764 字节）
// V1.1.8 | 2026-12-26 能量奥义 SKILL_ANNOUNCE 透传 energyUlt / skillName 给 SKILL_FLOAT 演出（加强版格子金光+金环+顶部横幅）
import { STAGE_ACTION_TYPES, FACT_TYPES, BUFF_EFFECT_TYPES } from '../infra/106-battle-enums.js';
export const VER = 'render/419-actions-translate-stat.js V1.1.8';

// 属性召唤族翻译器表（键=factType）
export const STAT_TRANSLATORS = {
    [FACT_TYPES.SKILL_ANNOUNCE]: (data, index) => translateSkillAnnounce(data, index),
    [FACT_TYPES.KU_LIAN]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.STAT_CHANGE,
        actorUid: data.unitUid ?? data.unit?.uid ?? null,
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.RANGED_GROWTH]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.STAT_CHANGE,
        actorUid: data.unitUid ?? data.unit?.uid ?? null,
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.FORTIFY_SHIELD]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.STAT_CHANGE,
        statKind: 'def',
        targetUid: data.unitUid ?? data.unit?.uid ?? null,
        gain: data.increment ?? 0,
        actorUid: data.unitUid ?? data.unit?.uid ?? null,
        factIndex: index,
        timing: 'afterText'
    }),
    // 八卦阵飘字：减攻+加防两条，紧跟其后的 ENDLESS_BREATH（❤+二选一）也是 afterText 连续落
    //   → 视觉上凑成第二拍（掉血/坚盾是第一拍，靠攻击动画天然隔开）。
    [FACT_TYPES.BAGUA_ARRAY]: (data, index) => {
        const acts = [];
        if (data.atkDelta) acts.push({ kind: STAGE_ACTION_TYPES.STAT_CHANGE, statKind: 'atk', targetUid: data.unitUid ?? null, gain: Math.round(data.atkDelta), actorUid: data.unitUid ?? null, factIndex: index, timing: 'afterText' });
        if (data.defDelta) acts.push({ kind: STAGE_ACTION_TYPES.STAT_CHANGE, statKind: 'def', targetUid: data.unitUid ?? null, gain: Math.round(data.defDelta), actorUid: data.unitUid ?? null, factIndex: index, timing: 'afterText' });
        return acts;
    },
    [FACT_TYPES.CARRY_APPLY]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.STAT_CHANGE,
        actorUid: data.unitUid ?? data.unit?.uid ?? null,
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.METEOR_SHOWER_MAIN]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.STAT_CHANGE,
        actorUid: data.unitUid ?? data.unit?.uid ?? null,
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.METEOR_SPLASH_GROWTH]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.STAT_CHANGE,
        actorUid: data.unitUid ?? data.unit?.uid ?? null,
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.QIAN_KUN_UPGRADED]: (data, index) => {
        const actions = [];
        if (data.attackerUid && data.rebound) {
            actions.push({
                kind: STAGE_ACTION_TYPES.REBOUND,
                actorUid: data.attackerUid,
                targetUid: data.attackerUid,
                dmg: Math.round(data.rebound),
                factIndex: index,
                timing: 'afterText'
            });
        }
        if (data.zhangUid && data.selfDmg) {
            actions.push({
                kind: STAGE_ACTION_TYPES.REBOUND,
                actorUid: data.zhangUid,
                targetUid: data.zhangUid,
                dmg: Math.round(data.selfDmg),
                factIndex: index,
                timing: 'afterText'
            });
        }
        return actions;
    },
    [FACT_TYPES.QIAN_KUN_BASIC]: (data, index) => {
        const actions = [];
        if (data.attackerUid && data.rebound) {
            actions.push({
                kind: STAGE_ACTION_TYPES.REBOUND,
                actorUid: data.attackerUid,
                targetUid: data.attackerUid,
                dmg: Math.round(data.rebound),
                factIndex: index,
                timing: 'afterText'
            });
        }
        if (data.zhangUid && data.selfDmg) {
            actions.push({
                kind: STAGE_ACTION_TYPES.REBOUND,
                actorUid: data.zhangUid,
                targetUid: data.zhangUid,
                dmg: Math.round(data.selfDmg),
                factIndex: index,
                timing: 'afterText'
            });
        }
        return actions;
    },
    [FACT_TYPES.QIAN_KUN_DERIVED]: (data, index) => {
        const actions = [];
        // 先回血后加攻：heal 挂锚点0（治疗文本），atk 挂锚点1（攻击文本）
        if (data.healTargetUid && data.heal) {
            actions.push({
                kind: STAGE_ACTION_TYPES.HEAL,
                actorUid: data.healTargetUid,
                targetUid: data.healTargetUid,
                amount: Math.round(data.heal),
                anchorIndex: 0,
                factIndex: index
            });
        }
        if (data.atkTargetUid && data.atkGain) {
            actions.push({
                kind: STAGE_ACTION_TYPES.BUFF_EFFECT,
                effectType: BUFF_EFFECT_TYPES.ATK_BUFF,
                targetUid: data.atkTargetUid,
                gain: data.atkGain,
                anchorIndex: 1,
                factIndex: index
            });
        }
        return actions;
    },
    [FACT_TYPES.HORSE_SUMMON]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.SUMMON,
        actorUid: data.horseUid ?? null,
        pos: data.pos ?? data.horsePos,
        taunt: data.horseTaunt ?? null,
        factIndex: index,
        timing: 'beforeText'
    }),
    [FACT_TYPES.XIAO_ZHAO_HORSE]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.SUMMON,
        actorUid: data.horseUid ?? null,
        pos: data.pos ?? data.horsePos,
        taunt: data.horseTaunt ?? null,
        factIndex: index,
        timing: 'beforeText'
    }),
    [FACT_TYPES.HORSE_DESTROY]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.DESTROY,
        actorUid: data.horseUid ?? null,
        success: data.success,
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.XIN_HUN]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.BUFF_EFFECT,
        effectType: BUFF_EFFECT_TYPES.XIN_HUN,
        targetUid: data.zhouUid ?? null,
        dmg: data.hpDeduct ?? 0,
        factIndex: index,
        timing: 'beforeText'
    })
};

// 何太冲技能飘字/演出：箭靶标记（🎯×N）飘在出手者格；红血两仪互换带 swap 载荷 → 先翻连线换位 POS_SWAP。
//   带 floatText+floatUid 才产 SKILL_FLOAT；无浮字的报幕返回 null，只落战报行。
function translateSkillAnnounce(data, index) {
    if (!data) return null;
    // 三渡·枯禅轮回（2026-11-26 老板口径）：三格同时滑到新位置，带阵营色描边；
    //   不闪 3 下、不红锁、不来回、不做击退挤压，节奏放慢（fx/604 animatePosCycle）。
    if (Array.isArray(data.posCycle) && data.posCycle.length) {
        const acts = [{
            kind: STAGE_ACTION_TYPES.POS_CYCLE,
            cycle: data.posCycle,
            camp: data.camp,
            factIndex: index,
            timing: 'beforeText'
        }];
        if (data.floatText && data.floatUid != null) {
            acts.push({ kind: STAGE_ACTION_TYPES.SKILL_FLOAT, targetUid: data.floatUid, text: data.floatText, factIndex: index, timing: 'afterText' });
        }
        return acts;
    }
    // 两仪互换（红血）：带 swap 载荷的报幕先翻出一条「连线换位」POS_SWAP（beforeText——触发挂 ON_UNIT_ACTED，
    //   事实序在整段攻击组之后，先挨打成红血、演出完再播换位）；☯ 飘字照旧 afterText。
    //   返回数组由 translateFactsToStageActions 展平。
    if (data.swap && data.swap.aUid != null && data.swap.bUid != null) {
        const acts = [{
            kind: STAGE_ACTION_TYPES.POS_SWAP,
            actorUid: data.swap.aUid,
            targetUid: data.swap.bUid,
            oldPosA: data.swap.posA,
            oldPosB: data.swap.posB,
            connectLine: true,
            factIndex: index,
            timing: 'beforeText'
        }];
        if (data.floatText && data.floatUid != null) {
            acts.push({ kind: STAGE_ACTION_TYPES.SKILL_FLOAT, targetUid: data.floatUid, text: data.floatText, factIndex: index, timing: 'afterText' });
        }
        return acts;
    }
    // 谢逊反噬：播报载荷带 xieBetrayFx → 补一条 XIE_XUN_BETRAY 舞台动作（狮影扑击 + 爪痕 + 红闪 + 震屏）。
    //   dmg 只用于演出圈内部读数，成昆扣血仍由引擎正常流程负责。
    if (data.xieBetrayFx && data.xieBetrayFx.fromUid != null && data.xieBetrayFx.toUid != null) {
        const acts = [{
            kind: STAGE_ACTION_TYPES.XIE_XUN_BETRAY,
            actorUid: data.xieBetrayFx.fromUid,
            fromUid: data.xieBetrayFx.fromUid,
            toUid: data.xieBetrayFx.toUid,
            dmg: data.xieBetrayFx.dmg,
            factIndex: index,
            timing: 'beforeText'
        }];
        if (data.floatText && data.floatUid != null) {
            acts.push({ kind: STAGE_ACTION_TYPES.SKILL_FLOAT, targetUid: data.floatUid, text: data.floatText, factIndex: index, timing: 'afterText' });
        }
        return acts;
    }
    // 蓄意轰拳：播报载荷带 hlsBurst → 补一条 HANLISA_BURST 舞台动作（回放/从机没有引擎直发，
    //   靠这里补触发 fx/615；主机单机两条都到时 fx/615 按 seq 去重，取先到者）
    if (data.hlsBurst && data.hlsBurst.apexUid != null) {
        const acts = [{ kind: STAGE_ACTION_TYPES.HANLISA_BURST, actorUid: data.hlsBurst.apexUid, hlsBurst: data.hlsBurst, factIndex: index, timing: 'afterText' }];
        if (data.floatText && data.floatUid != null) {
            acts.push({ kind: STAGE_ACTION_TYPES.SKILL_FLOAT, targetUid: data.floatUid, text: data.floatText, factIndex: index, timing: 'afterText' });
        }
        return acts;
    }
    // 唐文亮冲刺：带 dash 载荷 → 补一条 DASH 舞台动作（先演位移，再落战报行）
    if (data.dash && data.dash.fromUid != null) {
        const acts = [{ kind: STAGE_ACTION_TYPES.DASH, actorUid: data.dash.fromUid, dash: data.dash, factIndex: index, timing: 'beforeText' }];
        if (data.floatText && data.floatUid != null) acts.push({ kind: STAGE_ACTION_TYPES.SKILL_FLOAT, targetUid: data.floatUid, text: data.floatText, factIndex: index, timing: 'afterText' });
        return acts;
    }
    // 雄鹰·恢复行动力：报幕带 restoreActed + floatUid=被恢复者 uid →
    //   除飘字外补一条 RESTORE_ACTED 舞台动作，让 render/420 把 _acted=false 同步进 store
    //   并清 _renderActed 视图镜像（判灰双路取或，镜像残留会仍判灰）。
    if (data.restoreActed && data.floatUid != null) {
        const acts = [{ kind: STAGE_ACTION_TYPES.RESTORE_ACTED, actorUid: data.floatUid, factIndex: index, timing: 'afterText' }];
        if (data.floatText) acts.push({ kind: STAGE_ACTION_TYPES.SKILL_FLOAT, targetUid: data.floatUid, text: data.floatText, factIndex: index, timing: 'afterText' });
        return acts;
    }
    // 谢逊反噬（成昆召唤的狮影倒戈）：SKILL_ANNOUNCE 载荷带 xieBetrayFx → 补一条 XIE_XUN_BETRAY 演出
    if (data.xieBetrayFx && data.xieBetrayFx.fromUid != null && data.xieBetrayFx.toUid != null) {
        return {
            kind: STAGE_ACTION_TYPES.XIE_XUN_BETRAY,
            actorUid: data.xieBetrayFx.fromUid,
            targetUid: data.xieBetrayFx.toUid,
            dmg: data.xieBetrayFx.dmg || 0,
            factIndex: index,
            timing: 'afterText'
        };
    }
    // 金刚不坏护罩被溅射打破：产出 IMMUNE 动作，splashBreak 标记让 render/420 只播碎裂不播飞撞
    if (data.shieldBreak && data.shieldTargetUid != null) {
        return {
            kind: STAGE_ACTION_TYPES.IMMUNE,
            actorUid: null,
            targetUid: data.shieldTargetUid,
            reason: '金刚不坏',
            splashBreak: true,
            factIndex: index,
            timing: 'afterText'
        };
    }
    // 战斗横幅（众志成城九人满员等）：fact 带 bannerText 时直接出阻塞横幅。
    //   此前本函数没有任何分支消费 bannerText，加上 407 见 line:false 直接 return null，
    //   这条彩蛋从上线起就是死的（既不落行也没横幅）。
    //   goldGlow：全体存活单位套金圈脉冲（420 的 BANNER.fx 消费）。
    if (data.bannerText) {
        const acts = [{
            kind: STAGE_ACTION_TYPES.BANNER, text: data.bannerText,
            // bannerSubtitle / bannerWar：众志成城九人满员的战报条增强（数值副标题 + 暗底金边 + 2.4s）
            subtitle: data.bannerSubtitle || null, warReport: !!data.bannerWar,
            goldGlow: true, factIndex: index, timing: 'beforeText'
        }];
        // 范遥现真身：bannerText 之外再补一条黑雾破壳/金圈/震屏（revealFx = 范遥 uid）
        if (data.revealFx != null) {
            acts.push({ kind: STAGE_ACTION_TYPES.FAN_YAO_REVEAL, actorUid: data.revealFx, factIndex: index, timing: 'beforeText' });
        }
        return acts;
    }
    // 轻量技能演出载荷（cue）：只出演出、不落行、不改数值；line:false 的缺口报幕也靠这里播出。
    //   一条 cue 只经这一条舞台动作 → 保证「同一动作只有一个演出者」。
    if (data.cue) {
        const acts = [{ kind: STAGE_ACTION_TYPES.SKILL_CUE, cue: data.cue, factIndex: index, timing: 'beforeText' }];
        if (data.floatText && data.floatUid != null) {
            acts.push({ kind: STAGE_ACTION_TYPES.SKILL_FLOAT, targetUid: data.floatUid, text: data.floatText, factIndex: index, timing: 'afterText' });
        }
        return acts;
    }
    // 标枪前压：从旧格滑到新格（引擎已改 unit.pos，若不补这段，播放时就只剩步末快照重绘 = 瞬移）
    if (data.advanceFrom != null && data.advanceTo != null && data.advanceFrom !== data.advanceTo && data.unitUid != null) {
        const acts = [{
            kind: STAGE_ACTION_TYPES.JAVELIN_MOVE,
            actorUid: data.unitUid,
            fromPos: data.advanceFrom,
            toPos: data.advanceTo,
            factIndex: index,
            timing: 'beforeText'
        }];
        // 高亮框留到滑行之后套上（原 highlight 动作语义不变）
        if (data.highlight) {
            acts.push({ kind: STAGE_ACTION_TYPES.SKILL_FLOAT, targetUid: data.unitUid, text: null, isHighlight: true, factIndex: index, timing: 'afterText' });
        }
        return acts;
    }
    // 唐文亮突进高亮：返回专用的高亮动作，不飘字
    if (data.highlight && data.unitUid != null) {
        return {
            kind: STAGE_ACTION_TYPES.SKILL_FLOAT,
            targetUid: data.unitUid,
            text: null,
            isHighlight: true,
            factIndex: index,
            timing: 'beforeText'
        };
    }
    // 空闻·业火轮回：整场一次性火浪（2026-12-01 改画独立浮层——格子 class 每帧重绘会被 resetCell 抹掉）。
    //   burnUids = 着火单位；burnHits = 每人实际掉血（浮层飘数字用）。
    if (data.burnField && Array.isArray(data.burnUids)) {
        const acts = [{
            kind: STAGE_ACTION_TYPES.BURN_FIELD,
            burnUids: data.burnUids,
            burnHits: Array.isArray(data.burnHits) ? data.burnHits : [],
            factIndex: index,
            timing: 'beforeText'
        }];
        if (data.floatText && data.floatUid != null) {
            acts.push({ kind: STAGE_ACTION_TYPES.SKILL_FLOAT, targetUid: data.floatUid, text: data.floatText, factIndex: index, timing: 'afterText' });
        }
        return acts;
    }
    if (!data.floatText || data.floatUid == null) return null;
    return {
        kind: STAGE_ACTION_TYPES.SKILL_FLOAT,
        targetUid: data.floatUid,
        text: data.floatText,
        small: !!data.floatSmall,
        energyUlt: data.energyUlt === true,
        skillName: data.energyUlt ? (data.skillName || '') : undefined,
        factIndex: index,
        timing: 'afterText'
    };
}
