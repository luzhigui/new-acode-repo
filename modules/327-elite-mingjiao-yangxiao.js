// modules/327-elite-mingjiao-yangxiao.js — 明教精英「杨逍」：弹指神通 / 先机 / 左使令牌
// 预估字节数：约 13.5 KB
// V1.3.5 | 2027-01-01 第十六批：自带选敌规则（原 _ownTargetRule）迁入效果实例 ownTargetRule
// V1.3.4 | 2027-01-01 P0 第三批：截脉回血乘数/原因与鹰眼选敌状态改由本模块向 219 注册钩子
// V1.3.3 | 2026-12-29 弹指神通点脉冷却（原 _dianXueCd）迁入效果实例 dianXueCd.rounds
// V1.3.2 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.3.2（本轮核心改动为架构迁移/拆分收口）
// V1.3.0 | 2026-12-25 技能交互骨架第 2 期：由回合组件改写为技能卡 yangXiao.tanZhiShenTong（owner 杨逍）
//   · 点穴/截脉真正落到目标身上（眩晕/冷却/禁脉）走统一状态写入 writeState → 账本自动记账，冷谦据此咬；
//     两骰都没中、或被霸体挡下 ⇒ 账本为空 ⇒ 不广播。
//   · 同名多实例天然按卡实例各自守卫（data.unit === ctx.holder），不再用 yangxiao.uid 全局回退。
//   · JIN_MAI 全局递减只由「场上排序第一的存活杨逍」持有实例执行（保持旧 isPrimary 口径）。
import { CONFIG, getSkillParams } from '../core/201-config-5v5.js';
import { getBattleRng } from '../core/214-battle-shared.js';
import { EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, STATE_CHANGE_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { pushSkillAnnounce, requireSkillParams, emitHpChange } from './305-elite-helpers.js';
import { isCCImmune, isActed, setActed } from '../core/218-state-keys.js';
import { resolveTargetRelation, teamOf } from '../core/203-battle-utils.js';
import { registerAbilityCard, writeState } from '../core/247-ability-context.js';
import { addEffectInstance, getEffectInstance, updateEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';

export const VER = 'modules/327-elite-mingjiao-yangxiao.js V1.3.5';
import { hasHeroFlag } from '../core/202-unit.js';
import { registerHealMultiplierProvider, registerHealModReasonProvider, registerTargetRuleStateProvider } from '../core/219-mechanic-registry.js';

const CARD_ID = 'yangXiao.tanZhiShenTong';

// ④ 先机：队友拟出手前（他自己还没出手时）各掷一次 jumpProb
function rollJump(ctx, data) {
    const u = data && data.unit;
    if (!u || u !== ctx.holder || !u.alive || isActed(u)) return;
    const xian = getSkillParams(ctx.owner, 'xianJi') || { jumpProb: 0 };
    const ahead = (data.allySide || []).filter(m => m !== u && m.alive && !isActed(m) && m.pos < u.pos).sort((a, b) => a.pos - b.pos);
    if (ahead.length === 0) return;
    if (getBattleRng().next() >= (xian.jumpProb || 0)) return;
    data.declaration.jumpConsume = true;
    // 插队公告暂存到 state，由 core/209 buildAttackGroup 之后 unshift 到本击攻击组开头（跟本击一起播）
    u.state._pendingAnnounce = { skillName: '先机', note: `👟 ${u.name}·先机：抢先出手（${ahead[0].name} 顺延，行动权不丢）`, extra: { floatText: '👟', floatUid: u.uid, voiceCue: { name: '杨逍', event: 'xianji' } } };
}

// ① 命中后点穴/截脉判定（两骰：点穴 dian.prob → 眩晕+冷却；截脉 jie.prob → 禁脉，与点穴成败无关）
function rollDianXue(ctx, data) {
    const unit = data && data.unit;
    if (!unit || unit !== ctx.holder || !unit.alive) return;
    const target = data.target;
    if (!target || !target.alive) return;
    const dian = requireSkillParams(ctx.owner, 'dianXueShenTong');
    const jie = requireSkillParams(ctx.owner, 'dianXueJieMai');
    const cdInst = getEffectInstance(target, 'dianXueCd');
                if (cdInst && cdInst.rounds > 0) {                // 冷却中：cdRounds 回合内不再被点（失败也要有动静）
        if (data.log) pushSkillAnnounce(data.log, unit, '弹指神通', `👆 ${unit.name} 弹指神通：${target.name} 穴道还麻着（冷却 ${cdInst.rounds} 回合），本次未发动`);
        return;
    }
    const dianHit = getBattleRng().next() < dian.prob;
    const jieHit = getBattleRng().next() < (jie.prob != null ? jie.prob : 1);
    const reducePct = Math.round((1 - CONFIG.HEAL_REDUCE_MULT) * 100);   // 禁疗比例统一读公共常量（=33%）
    // 霸体（寒离飒等）免疫一切控制：点穴不中、截脉也不挂。
    if (isCCImmune(target)) {
        if (dianHit && data.log) pushSkillAnnounce(data.log, unit, '弹指神通', `🛡️ ${target.name} 霸体护身，点穴无效`, { floatText: '🛡️', floatUid: target.uid });
        if (jieHit && data.log) pushSkillAnnounce(data.log, unit, '弹指神通', `🛡️ ${target.name} 霸体护身，截脉无效`, { floatText: '🛡️', floatUid: target.uid });
        if (dianHit || jieHit) return;
    }
    if (dianHit) {
        writeState(target, '_stunned', true, 'stun');
        addEffectInstance(target, 'dianXueCd', { owner: unit.name, label: '点脉冷却', rounds: dian.cdRounds });
        emitHpChange(target, { _stunned: true });
        emitStateChange(target, STATE_CHANGE_TYPES.STUNNED, {}, data.log);
    }
    if (jieHit) {
        // 截脉禁疗改存 core/248 效果实例 jinMai（origin 2026-12-29：从 state._jinMai 迁出）
        addEffectInstance(target, 'jinMai', { owner: '杨逍', label: '截脉', rounds: jie.rounds, ratio: CONFIG.HEAL_REDUCE_MULT });
        emitHpChange(target);
    }
    if (!data.log) return;
    if (dianHit && jieHit) pushSkillAnnounce(data.log, unit, '弹指神通', `😵 ${unit.name} 弹指神通：点中 ${target.name} 穴道，本回合无法行动，并禁疗 ${jie.rounds} 回合（治疗/吸血回复减少 ${reducePct}%）`, { floatText: '😵', floatUid: target.uid, voiceCue: { name: '杨逍', event: 'dianxue' } });
    else if (dianHit) pushSkillAnnounce(data.log, unit, '弹指神通', `😵 ${unit.name} 弹指神通：点中 ${target.name} 穴道，本回合无法行动（脉未截住，本次未禁疗）`, { floatText: '😵', floatUid: target.uid, voiceCue: { name: '杨逍', event: 'dianxue' } });
    else if (jieHit) pushSkillAnnounce(data.log, unit, '弹指神通', `❌ ${unit.name} 弹指神通：${target.name} 穴道未中，但截脉奏效——禁疗 ${jie.rounds} 回合（治疗/吸血回复减少 ${reducePct}%）`, { floatText: '❌', floatUid: target.uid });
    else pushSkillAnnounce(data.log, unit, '弹指神通', `👆 ${unit.name} 弹指神通：未点中 ${target.name} 穴道，本次未发动`);
}

// ② 敌方全部已行动过 → 追击：本次伤害 ×allActedDmgRatio（被动修正，不计新出招）
function allActedMult(ctx, data) {
    const yangxiao = ctx.holder;
    if (data.unit !== yangxiao || !yangxiao.alive) return;
    const dian = requireSkillParams(ctx.owner, 'dianXueShenTong');
    if (!dian.allActedDmgRatio) return;
    const enemySide = resolveTargetRelation(yangxiao, ctx.A) === 'enemy' ? ctx.A : ctx.B;
    const enemies = enemySide.filter(u => u.alive);
    if (enemies.length === 0 || !enemies.every(u => isActed(u))) return;
    data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: dian.allActedDmgRatio, source: yangxiao, label: '弹指神通·追击' });
}

// ⑤ 先机免行动力：任何一次「真出手」后 freeActionProb 概率不消耗行动力
function rollFreeAction(ctx, data) {
    const u = data && data.unit;
    const yangxiao = ctx.holder;
    if (!u || u !== yangxiao || !yangxiao.alive) return;
    const xian = getSkillParams(ctx.owner, 'xianJi') || {};
    if (getBattleRng().next() >= (xian.freeActionProb || 0)) return;
    yangxiao.state._xianJiFreePending = true;
}

registerAbilityCard({
    id: CARD_ID,
    owner: '杨逍',
    label: '弹指神通',
    onInstall(ctx) {
        // 自带选敌（鹰眼分层：未行动优先）凌驾于癫之上（2026-11-25 老板）：癫照样传染、必中照旧，目标按杨逍自己的机制选
        addEffectInstance(ctx.holder, 'ownTargetRule', { owner: ctx.owner || '杨逍', label: '自带选敌规则', rounds: 0 });
    },
    triggers: [
        {
            when: SIGNAL_TYPES.BEFORE_ACTION_SELECT,
            priority: L.BEFORE_ACTION.YANGXIAO_JUMP,
            handler: rollJump
        },
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.DIAN_XUE,
            handler: rollDianXue
        },
        {
            when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
            priority: L.BEFORE_DAMAGE_CALC.YANGXIAO_ALL_ACTED,
            reactive: true,
            handler: allActedMult
        },
        // ③ 回合开始：递减 core/248 效果实例 jinMai 剩余回合与 _dianXueCd 冷却；只由「场上排序第一的存活杨逍」执行，防双杨逍递减两遍
        {
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: L.ROUND_START.JIN_MAI,
            reactive: true,
            handler(ctx, data) {
                const all = [...(ctx.A || []), ...(ctx.B || [])];
                const sameYang = all.filter(o => o && o.alive && hasHeroFlag(o, 'isYangXiao')).sort((a, b) => (a.pos - b.pos) || (a.uid < b.uid ? -1 : 1));
                const isPrimary = sameYang.length > 0 && sameYang[0].uid === ctx.holder.uid;
                if (!isPrimary) return;
                for (const u of [...((data && data.A) || ctx.A || []), ...((data && data.B) || ctx.B || [])]) {
                    if (!u || !u.alive) continue;
                    const jm = getEffectInstance(u, 'jinMai');
                    if (jm && jm.rounds > 0) {
                        updateEffectInstance(u, 'jinMai', { rounds: jm.rounds - 1 });
                    }
                    const cdTick = getEffectInstance(u, 'dianXueCd');
                if (cdTick && cdTick.rounds > 0) { const left = cdTick.rounds - 1; if (left > 0) updateEffectInstance(u, 'dianXueCd', { rounds: left }); else removeEffectInstance(u, 'dianXueCd'); }
                }
            }
        },
        // ⑤ 强制出手四条信号（一次出手只会走其中一条）
        { when: SIGNAL_TYPES.HIT_CONFIRMED, priority: 95, reactive: true, handler: rollFreeAction },
        { when: SIGNAL_TYPES.AFTER_MISS, priority: 95, reactive: true, handler: rollFreeAction },
        { when: SIGNAL_TYPES.AFTER_ATTACK_IMMUNE, priority: 95, reactive: true, handler: rollFreeAction },
        { when: SIGNAL_TYPES.ON_DODGE, priority: 95, reactive: true, handler: rollFreeAction },
        // 消费：行动完（ON_UNIT_ACTED）时若本击掷中，复原 _acted false
        {
            when: SIGNAL_TYPES.ON_UNIT_ACTED,
            priority: 90,
            reactive: true,
            handler(ctx, data) {
                const yangxiao = ctx.holder;
                if (!data || data.unit !== yangxiao) return;
                if (!yangxiao.state._xianJiFreePending) return;
                yangxiao.state._xianJiFreePending = false;
                setActed(yangxiao, false);
                // 免费出手公告暂存到 state，下次出手由 core/209 unshift 到该击攻击组开头
                yangxiao.state._pendingAnnounce = {
                    skillName: '先机',
                    note: `👟 ${yangxiao.name}·先机：本次出手未消耗行动力，本回合仍可出手`,
                    extra: { floatText: '👟', floatUid: yangxiao.uid, voiceCue: { name: '杨逍', event: 'xianji' } }
                };
            }
        },
        // 左使令牌（2026-12-06）：出手后生成一枚令牌（海克斯在场时才生成）；拖拽由 core/210 + player/512 处理
        {
            when: SIGNAL_TYPES.ON_UNIT_ACTED,
            priority: L.ON_UNIT_ACTED.YANGXIAO_TOKEN,
            reactive: true,
            handler(ctx, data) {
                const u = data && data.unit;
                const yangxiao = ctx.holder;
                if (!u || u !== yangxiao || !u.alive) return;
                const team = teamOf(u, data.A, data.B);
                const buffs = (team && team._activeBuffs) || [];
                if (!buffs.some(b => b && b.key === BUFF_TYPES.YANGXIAO_TOKEN)) return;
                const tok = getEffectInstance(u, 'yangxiaoToken');
                const nextCount = (tok && tok.count || 0) + 1;
                if (tok) updateEffectInstance(u, 'yangxiaoToken', { count: nextCount });
                else addEffectInstance(u, 'yangxiaoToken', { owner: u.name, label: '左使令牌', rounds: 0, count: nextCount });
                if (data.log) pushSkillAnnounce(data.log, u, '左使令牌', `👟 左使令牌：${u.name} 生成令牌（剩余 ${nextCount} 枚）`, { floatText: '👟', floatUid: u.uid });
            }
        },
        // 令牌过期清零：回合开始队伍没有 YANGXIAO_TOKEN buff → 未分配令牌作废
        {
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: L.ROUND_START.XIE_SUMMON + 3,
            reactive: true,
            handler(ctx, data) {
                const yangxiao = ctx.holder;
                if (!yangxiao.alive) return;
                const team = teamOf(yangxiao, (data && data.A) || ctx.A, (data && data.B) || ctx.B);
                const buffs = (team && team._activeBuffs) || [];
                if (!buffs.some(b => b && b.key === BUFF_TYPES.YANGXIAO_TOKEN)) {
                    removeEffectInstance(yangxiao, 'yangxiaoToken');
                }
            }
        }
    ]
});

// 兼容旧引用（core/208 注册入口已不再登记杨逍；本工厂保留为空壳）
export function createYangXiaoComponent() {
    return {
        name: '杨逍',
        register() {}
    };
}

// P0 第三批：截脉回血乘数/原因与鹰眼选敌状态由本模块向 219 注册，core/237、core/252、core/207 不点名具体效果实例
registerHealMultiplierProvider('yangxiaoJinMaiHealReduce', (u) => {
    const jm = getEffectInstance(u, 'jinMai');
    return jm && jm.rounds > 0 ? (jm.ratio ?? 1) : 1;
});
registerHealModReasonProvider('yangxiaoJinMaiReason', (u) => {
    const jm = getEffectInstance(u, 'jinMai');
    if (jm && jm.rounds > 0) {
        const pct = Math.round((1 - (jm.ratio ?? 1)) * 100);
        return `点穴截脉（回复-${pct}%）`;
    }
    return null;
});
registerTargetRuleStateProvider('yangxiaoPointLockState', (u) => {
    const cd = getEffectInstance(u, 'dianXueCd');
    const jm = getEffectInstance(u, 'jinMai');
    return {
        pointLockOnCd: !!(cd && cd.rounds > 0),
        healReduced: !!(jm && jm.rounds > 0)
    };
});