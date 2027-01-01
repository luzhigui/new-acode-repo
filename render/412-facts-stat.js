// render/412-facts-stat.js — 效果域·属性召唤族 fact 渲染器
// 预估字节数：约 15.9 KB（16238 字节）
// V1.0.7 | 2027-01-01 看板 #523：renderSpiderDoubleStrikeFact 透传 doubleStrikeName（原缺名 → 判据只能反推后文攻击者、错归因）
export const VER = 'render/412-facts-stat.js V1.0.7';

import { registerFactRenderer } from './406-fact-registry.js';
import { FACT_TYPES, BUFF_SUBTYPES } from '../infra/106-battle-enums.js';
import { fmtNum, fmtAtk } from '../infra/102-core-utils.js';
import { CONFIG, getSisterHexEnhance } from '../core/201-config-5v5.js';

// 增量统一口径：符号写在数值外，数值只出绝对值（避免「+-2.6」「--3」这类双符号）
const sgn = (v) => `${v >= 0 ? '+' : '-'}${fmtNum(Math.abs(v || 0))}`;

export function renderZhangSwitchFact(fact) {
    return [
        { type:'info', text:`<span class="gold">⚔️ 张无忌切换近战形态！攻${sgn(fact.atkGain)}、防${sgn(fact.defGain)}、生命上限${sgn(fact.maxHpGain)}</span>`, isZhangSwitch:true, unitUid: fact.zhang.uid },
        { type:'info', text:`<span class="gold">🗣️ 张无忌：不好，要顶上去了！</span>`, isZhangTaunt:true }
    ];
}

export function renderMeteorShowerMainFact(fact) {
    return { type:'info', text:`<span class="gold">${fact.label}伤害加深：${fact.targetName} 额外-${fmtNum(Math.abs(fact.bonusDmg))}，防御-${fmtNum(Math.abs(fact.defReduce))}</span>` };
}

export function renderMeteorShowerSplashFact(fact) {
    const details = fact.targets.map(t => t.name).join('、');
    const word = fact.targets.length > 1 ? '各-' : '-';
    let text = `<span class="orange">${fact.label}溅射：${details}，${word}${fmtNum(Math.abs(fact.splashDmg))}，防御-${fmtNum(Math.abs(fact.defReduce))}</span>`;
    // 成长段由 METEOR_SPLASH_GROWTH fact 独立渲染，不在此追加（否则重复渲染两遍）
    // 胖远桥莽撞：吃了溅射也 +攻，文本由 modules/312 随 fact 下发
    if (fact.rageText) text += ' ' + fact.rageText;
    return { type:'buff-splash', text };
}

// Carry 应用
export function renderCarryApplyFact(fact) {
    // unitUid 透传（第 185 轮）：体检 148 的「同回合重复应用」判据要按 uid 归因，显示名做不到
    return { type:'info', unitUid: fact.unitUid, text:`<span class="gold">👑 carry：${fact.unitName} 获得队友属性加成 攻${sgn(fact.atk)} 防${sgn(fact.def)} 血上限${sgn(fact.hp)}</span>` };
}

// Buff 召唤
// 拒马落位只有一种东西：HORSE_SUMMON（巨马阵每回合刷新）与 XIAO_ZHAO_HORSE（小昭·妹永久巨马阵概率强刷）
//   都靠 horseUid 占一格、都靠 HORSE_DESTROY 消散，共用一套渲染，只换宣告词与嘶鸣。
function buildHorseSummonEntry(fact, label, taunt) {
    return {
        type: 'buff-summon',
        text: `<span class="gold">🐴 ${label}：${fact.horseName || '拒马'}出现在${fact.pos}号位！</span>`,
        buffType: BUFF_SUBTYPES.SUMMON,
        horsePos: fact.pos,
        horseUid: fact.horseUid,
        horseTaunt: fact.horseTaunt || taunt
    };
}
export function renderHorseSummonFact(fact) {
    return buildHorseSummonEntry(fact, '拒马阵', '嘶——！');
}

// 苦练
export function renderKuLianPriorityFact(fact) {
    return { type:'info', text:`<span class="gold">⚡ 苦练勤学：${fact.unitName} 率先行动！</span>` };
}
export function renderKuLianFact(fact) {
    return { type:'info', text:`<span class="gold">🏋️ 苦练强化：${fact.unitName} 激励全体队友${sgn(fact.atkBonus)}攻${sgn(fact.defBonus)}防${sgn(fact.hpBonus)}血上限（自身双倍）！</span>` };
}

// 概率连击
export function renderDoubleStrikeFact(fact) {
    if (fact.success) {
        // 透传 doubleStrikeName：banner 文案不带单位，判据（tests/health-rules/146）
        //   此前只能反推「banner 后第一条 attack-group 的攻击者」→ 母狮随动链插入即误报。
        //   字段名不用 unitName，避免与「文案里可读到的单位名」混淆；文案保持原样不动（不改 UI）。
        return {type:'info', text:`<span class="gold">⚡ 概率连击触发！</span>`, isDoubleStrikeBanner:true, doubleStrikeName: fact.unitName || null};
    }
    return {type:'info', text:`<span class="gray">⚡ 概率连击触发失败，${fact.unitName} 未能再次攻击</span>`};
}

// 远程成长
export function renderRangedGrowthFact(fact) {
    return {type:'detail', text:`<span class="blue small">🏹 ${fact.unitName} 远程熟练：攻击 ${sgn(fact.growth)} → ${fmtNum(fmtAtk(fact.newAtk))}</span>`};
}

// 坚盾
export function renderFortifyShieldFact(fact) {
    return {type:'detail', text:`<span class="blue small">🛡️ ${fact.unitName} ${fact.label}：防御${sgn(fact.increment)}（已叠${fact.current}/${fact.cap}）</span>`};
}

// 乾坤大挪移
export function renderQianKunUpgradedFact(fact) {
    const absorbText = fact.absorbed > 0 ? `，并用护盾替目标挡下 ${fmtNum(fact.absorbed)} 伤害` : '';
    return {
        type:'info',
        text:`<span class="gold">🦋 乾坤大挪移（升级版）：减伤${fmtNum(fact.reducePct * 100)}%${absorbText}，反弹${fmtNum(Math.abs(fact.rebound))}给${fact.attackerName}（${fact.zhangName}自伤${fmtNum(Math.abs(fact.selfDmg))}）</span>`,
        reboundDmg: fact.rebound,
        reboundTargetUid: fact.attackerUid,
        selfDmg: fact.selfDmg,
        selfDmgUid: fact.zhangUid
    };
}
export function renderQianKunBasicFact(fact) {
    const absorbText = fact.absorbed > 0 ? `，并用护盾替目标挡下 ${fmtNum(fact.absorbed)} 伤害` : '';
    return {
        type:'info',
        text:`<span class="gold">✨ 乾坤大挪移：减伤${fmtNum(fact.reducePct * 100)}%${absorbText}，反弹${fmtNum(Math.abs(fact.rebound))}给${fact.attackerName}（${fact.zhangName}自伤${fmtNum(Math.abs(fact.selfDmg))}）</span>`,
        reboundDmg: fact.rebound,
        reboundTargetUid: fact.attackerUid,
        selfDmg: fact.selfDmg,
        selfDmgUid: fact.zhangUid
    };
}

// 小昭蛛变
export function renderSpiderTransformFact(fact) {
    const gain = fact.masteryGain ? `，精通${sgn(fact.masteryGain.atk)}攻${sgn(fact.masteryGain.def)}防${sgn(fact.masteryGain.hp)}血` : '';
    return { type:'info', text:`<span class="gold">🕷️ 蛛变：${fact.unitName} 变换为<span class="gold">${fact.newRole}</span>（已精通${fact.mastered}/4${gain}）</span>` };
}

export function renderSpiderStrikeFact(fact) {
    // 补文字行：特效仍由 stageAction 驱动（不重复），这里只写「打谁、掉多少、是否击杀」。
    const detail = fact.extraDmg ? `（穿透${fmtNum(fact.penetrationDmg)} + 精通${fmtNum(fact.extraDmg)}）` : '';
    const dead = fact.isDead ? ' 💀击杀' : '';
    return { type:'info', text:`<span class="gold">🕷️ 蛛袭：${fact.unitName} 对 ${fact.targetName} 造成 ${fmtNum(fact.totalDmg)} 伤害${detail}${dead}</span>` };
}

// 宋青书新婚 / 性奋
export function renderXingFenRetryFact(fact) {
    return { type:'info', text:`<span class="gold">💗 性奋：${fact.unitName} 获得额外攻击机会！</span>` };
}
export function renderXinHunFact(fact) {
    return {
        type:'info',
        text:`<span class="gold">💒 新婚：${fact.attackerName}攻击，${fact.targetName}被扣除${fmtNum(Math.abs(fact.hpDeduct))}点血量，叠加一层快乐(${fmtNum(fact.healPct*100)}%)！当前快乐层数：${fact.stackCount}</span>`,
        buffType: BUFF_SUBTYPES.ELITE_XINHUN,
        zhouUid: fact.zhouUid,
        zhouHpAfter: fact.zhouHpAfter,
        hpDeduct: fact.hpDeduct
    };
}
export function renderXingFenCostFact(fact) {
    return { type:'info', text:`<span class="red">💗 性奋代价：${fact.unitName} 血量上限 ${fmtNum(fact.oldMaxHp)} → ${fmtNum(fact.newMaxHp)}（-${fmtNum(Math.abs(fact.penalty))}）</span>` };
}

// 融会贯通
export function renderRongHuiBonusFact(fact) {
    return { type:'info', text:`<span class="red">🔥 融会贯通额外${sgn(fact.extra)}（目标攻击${fmtNum(fmtAtk(fact.targetAtk))} 防御${fmtNum(fact.targetDef)}，攻防之差×${fmtNum(CONFIG.ZHANG_RONGHUI_RATIO*100)}%）</span>` };
}

// 小昭·妹 拒马 / 连击
export function renderXiaoZhaoHorseFact(fact) {
    return buildHorseSummonEntry(fact, '小昭·妹强刷', '嗷——！');
}
export function renderSpiderDoubleStrikeFact(fact) {
    return {type:'info', text:`<span class="gold">🕷️ 连蛛：小昭·妹永久概率连击触发！</span>`, isDoubleStrikeBanner:true, doubleStrikeName: (fact && fact.unitName) || '小昭·妹'};
}

// 战士斩杀
// 斩杀图标顺序：伤害行（render/407）斩杀时不再提前标 💀，阵亡标记由本行统一出。
export function renderWarriorExecuteFact(fact) {
    return { type:'info', text:`<span class="red">⚔️ 战士斩杀！${fact.unitName} 直接击杀 ${fact.targetName}！💀阵亡💀</span>` };
}

// 巨马反伤 / 严阵以待反弹
export function renderHorseReboundFact(fact) {
    return { type:'info', text:`<span class="red">🐴 巨马反伤：${fact.unitName} 受到 ${fmtNum(fact.rebound)} 点反伤</span>` };
}
// 反伤弟子·反伤护盾（2026-11-04 补弹幕）：unitName=挨反弹的攻击者，sourceName=反弹来源
export function renderDiscipleReboundFact(fact) {
    return { type:'info', text:`<span class="red">⚡ 反伤护盾：${fact.sourceName}反弹 ${fmtNum(fact.rebound)} 点给 ${fact.unitName}</span>` };
}
export function renderFortifyReboundFact(fact) {
    // 姊强化回血与 core/212 同源：开关读 002 sister.fortify.healOnRebound，落地量 floor(反弹/3)；
    //   引擎在 healVal === 0 时不产 HEAL 行，这里同样不印「回复」，避免出现「回复 4.3 / 回复 0.x」
    const sisterCfg = fact.hasSister ? getSisterHexEnhance('fortify') : null;
    const heal = (sisterCfg && sisterCfg.healOnRebound) ? Math.floor(fact.reboundDmg / 3) : 0;
    const healText = heal > 0 ? `（姐姐强化：回复${fmtNum(heal)}）` : '';
    return { type:'info', text:`<span class="gold">🛡️ 严阵以待反弹${fmtNum(fact.reboundDmg)}给${fact.unitName}${healText}</span>` };
}

// 召唤：谢逊狮子 / 灭绝召唤周芷若
export function renderSummonUnitFact(fact) {
    // 阵营前缀：众志成城双方都可能持有，只写「众志成城 召唤」分不清是谁召的（2026-11-23 老板误读张中）
    const by = fact.byName ? `（${fact.campLabel ? `${fact.campLabel}·` : ''}${fact.byName} 召唤）` : '';
    return { type:'info', text:`<span class="gold">🐾 ${fact.summonName} 出现在 ${fact.pos} 号位${by}</span>` };
}

// 谢逊幼狮成长（一回合后按位置成形为雄狮 / 母狮）
export function renderLionGrowFact(fact) {
    return { type:'info', text:`<span class="gold">🦁 幼狮成长为${fact.name}（${fact.pos} 号位）：攻 ${fmtNum(fmtAtk(fact.atk))} / 防 ${fmtNum(fact.def)} / 血 ${fmtNum(fact.maxHp)}</span>` };
}

// 流星溅射成长
export function renderMeteorSplashGrowthFact(fact) {
    return { type:'info', text:`<span class="gold">⚡ ${fact.unitName} 攻击${sgn(fact.growth)}</span>` };
}

// 附录：raw HTML → factType 渲染
export function renderXingFenExtraAttackFact(fact) {
    return { type:'info', text:`<span class="gold">💗 性奋：${fact.unitName} 获得额外攻击机会！</span>` };
}

export function renderClawNoHealFact(fact) {
    return { type:'info', text:`<span class="gray">💚 宋青书已满血，白骨爪未能回复生命</span>` };
}

export function renderSpiderDeadTargetFact(fact) {
    return { type:'info', text:`<span class="gray">🕷️ 蛛袭：目标已死亡，攻击取消</span>` };
}

export function renderXingFenGrantFact(fact) {
    return { type:'buff-summary', text:`<span class="gold">💗 性奋：${fact.songName} 受${fact.zhouName}激励，本回合每次攻击后可再次攻击！</span>`, buffType: BUFF_SUBTYPES.ELITE_XINGFEN };
}

export function renderClawHitFact(fact) {
    // 爪伤出口统一走 fmtNum：爪雨是「累减→重算」循环，浮点尾巴（0.6000…01）会在爪间渗透，
    //   无论源头哪条缝渗的，显示出口统一洗掉浮点尾巴（不自己另写取整）。
    // designedDmg 透传：设计值随条目带出（core/217 回填），体检规则可还原「设计下限」守护
    //   （落地值 dmg 被减伤后可为 0~设计值，不能再当设计值用）
    // shieldAbsorb：core/217 在护盾抵扣后另记的抵挡量（只用于显示补充）。dmg 本身是**实际掉血**，
    //   与血条/账本同源；护盾吃掉的那部分只在这里以文字补充，避免「造成 13.4 点伤害」而目标一点血没掉。
    const absorbed = fmtNum(fact.shieldAbsorb) || 0;
    const dmgText = absorbed <= 0
        ? `造成 ${fmtNum(fact.dmg)} 点伤害`
        : (fmtNum(fact.dmg) === 0
            ? `伤害被护盾全部抵挡（${absorbed} 点）`
            : `造成 ${fmtNum(fact.dmg)} 点伤害，护盾抵挡 ${absorbed} 点`);
    return { type:'info', hpAfter: fmtNum(fact.hpAfter), clawTargetUid: fact.targetUid, dmg: fmtNum(fact.dmg), designedDmg: fact.designedDmg, text:`<span style="color:#222">🐾 九阴白骨爪${fact.depth>0?'连锁':'追击'}！${fact.unitName} 对 ${fact.targetName} ${dmgText}${fact.jealous?(fact.jealousTier===2?'【嫉妒2】':'【嫉妒】'):''}</span>` };
}

export function renderClawExecuteFact(fact) {
    const dmgText = fact.dmg !== undefined ? `造成 <span class="red">${fmtNum(fact.dmg)}</span> 点伤害` : '造成致命一击';
    return { type:'info', text:`<span style="color:#222">🐾 九阴白骨爪斩杀！${fact.unitName} 对 ${fact.targetName} ${dmgText}【斩杀】</span>` };
}

// ── 注册 ────────────────────────────────────────────────
registerFactRenderer(FACT_TYPES.ZHANG_SWITCH, renderZhangSwitchFact);
registerFactRenderer(FACT_TYPES.METEOR_SHOWER_MAIN, renderMeteorShowerMainFact);
registerFactRenderer(FACT_TYPES.METEOR_SHOWER_SPLASH, renderMeteorShowerSplashFact);
registerFactRenderer(FACT_TYPES.CARRY_APPLY, renderCarryApplyFact);
registerFactRenderer(FACT_TYPES.HORSE_SUMMON, renderHorseSummonFact);
registerFactRenderer(FACT_TYPES.KU_LIAN_PRIORITY, renderKuLianPriorityFact);
registerFactRenderer(FACT_TYPES.KU_LIAN, renderKuLianFact);
registerFactRenderer(FACT_TYPES.DOUBLE_STRIKE, renderDoubleStrikeFact);
registerFactRenderer(FACT_TYPES.RANGED_GROWTH, renderRangedGrowthFact);
registerFactRenderer(FACT_TYPES.FORTIFY_SHIELD, renderFortifyShieldFact);
registerFactRenderer(FACT_TYPES.QIAN_KUN_UPGRADED, renderQianKunUpgradedFact);
registerFactRenderer(FACT_TYPES.QIAN_KUN_BASIC, renderQianKunBasicFact);
registerFactRenderer(FACT_TYPES.SPIDER_TRANSFORM, renderSpiderTransformFact);
registerFactRenderer(FACT_TYPES.SPIDER_STRIKE, renderSpiderStrikeFact);
registerFactRenderer(FACT_TYPES.XING_FEN_RETRY, renderXingFenRetryFact);
registerFactRenderer(FACT_TYPES.XIN_HUN, renderXinHunFact);
registerFactRenderer(FACT_TYPES.XING_FEN_COST, renderXingFenCostFact);
registerFactRenderer(FACT_TYPES.RONG_HUI_BONUS, renderRongHuiBonusFact);
registerFactRenderer(FACT_TYPES.XIAO_ZHAO_HORSE, renderXiaoZhaoHorseFact);
registerFactRenderer(FACT_TYPES.SPIDER_DOUBLE_STRIKE, renderSpiderDoubleStrikeFact);
registerFactRenderer(FACT_TYPES.WARRIOR_EXECUTE, renderWarriorExecuteFact);
registerFactRenderer(FACT_TYPES.HORSE_REBOUND, renderHorseReboundFact);
registerFactRenderer(FACT_TYPES.DISCIPLE_REBOUND, renderDiscipleReboundFact);
registerFactRenderer(FACT_TYPES.FORTIFY_REBOUND, renderFortifyReboundFact);

// 闪避反击反弹（2026-12-23）：原闪避反弹无 factType，直扣血不进战报——回放「凭空掉血」主因
export function renderDodgeReboundFact(fact) {
    return { type:'info', text:`<span class="gold">🌀 闪避反击！${fact.unitName} 受反弹 ${fmtNum(fact.reboundDmg)}</span>` };
}
registerFactRenderer(FACT_TYPES.DODGE_REBOUND, renderDodgeReboundFact);
registerFactRenderer(FACT_TYPES.SUMMON_UNIT, renderSummonUnitFact);
registerFactRenderer(FACT_TYPES.LION_GROW, renderLionGrowFact);
registerFactRenderer(FACT_TYPES.METEOR_SPLASH_GROWTH, renderMeteorSplashGrowthFact);
registerFactRenderer(FACT_TYPES.XING_FEN_EXTRA_ATTACK, renderXingFenExtraAttackFact);
registerFactRenderer(FACT_TYPES.CLAW_NO_HEAL, renderClawNoHealFact);
registerFactRenderer(FACT_TYPES.SPIDER_DEAD_TARGET, renderSpiderDeadTargetFact);
registerFactRenderer(FACT_TYPES.XING_FEN_GRANT, renderXingFenGrantFact);
registerFactRenderer(FACT_TYPES.CLAW_HIT, renderClawHitFact);
registerFactRenderer(FACT_TYPES.CLAW_EXECUTE, renderClawExecuteFact);