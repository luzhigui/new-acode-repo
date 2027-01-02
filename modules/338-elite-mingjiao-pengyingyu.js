// modules/338-elite-mingjiao-pengyingyu.js — 明教·五散人 彭莹玉「双面观音」
// 预估字节数：约 11.7 KB（11945 字节）
// V1.2.0 | 2026-12-25 技能交互骨架第 2 期：改写为技能卡 pengYingYu.doubleFace + 效果卡实例 doubleFaceDisguise。
// V1.2.2 | 2026-12-30 P0 核心去角色化：注册双面观音女装冻结徽章提供器
// V1.2.1 | 2026-12-25 #413：补登版本日志行（VER 已升，日志行漏写；逻辑零动）
//   · 技能卡只负责「持有者（彭莹玉 / 当回合偷到的空智）每回合开始掷骰：新起女装 / 续期 / 褪装」；
//   · 女装本身是落在单位身上的效果卡实例（rounds / rolled）：倒数、褪装、增伤、改打队友都由效果行为驱动，
//     不依赖当前技能持有者（空智偷学到期后女装照常走完剩余回合，不再额外掷骰）。
//   · 不再使用 A._doubleFaceFx / _crossdressRounds / _crossdressRolled 私有登记表；
//     外部读「是否女装中」统一走 hasDisguiseEffect(unit)（core/210 徽标、render/403 名称牌已同步）。
// V1.2.3 | 2027-01-02 看板 #531：女装改目标选「攻击方自己队友」改按攻击方 camp 取边，不再走 resolveTargetRelation（被成昆幻影伪装先手写 _charmedBy 时会把 A/B 选反打成敌方）
export const VER = 'modules/338-elite-mingjiao-pengyingyu.js V1.2.3';

import { EFFECT_TYPES } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, FACT_TYPES, SKILL_CUE_KINDS, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { canBeTargeted } from '../core/203-battle-utils.js';
import { isCCImmune } from '../core/218-state-keys.js';
import { getBattleRng } from '../core/214-battle-shared.js';
import { getSkillParams, getFemaleCharacters } from '../core/201-config-5v5.js';
import { pushSkillAnnounce } from './305-elite-helpers.js';
import { registerAbilityCard, isCardHolder } from '../core/247-ability-context.js';
import { registerEffectBehavior, getEffectInstance, addEffectInstance, updateEffectInstance, ensureEffectMounted, hasEffectInstance } from '../core/248-effect-instances.js';
import { registerFrozenBadgeProvider } from '../core/219-mechanic-registry.js';

const META = MECHANIC_META[MECHANIC_TYPES.DOUBLE_FACE];
const CARD_ID = 'pengYingYu.doubleFace';
const KIND = 'doubleFaceDisguise';

function paramsOf(owner) {
    const params = getSkillParams(owner, 'doubleFace') || getSkillParams('彭莹玉', 'doubleFace');
    if (!params) throw new Error(`缺技能参数: ${owner}.doubleFace`);
    if (params.dmgBonus == null) throw new Error('缺技能参数: 彭莹玉.doubleFace.dmgBonus');
    return params;
}

/** 该单位此刻是否处于女装中（效果卡实例 rounds > 0）——表现层/徽标统一查这里 */
export function hasDisguiseEffect(unit) {
    const inst = getEffectInstance(unit, KIND);
    return !!(inst && (inst.rounds || 0) > 0);
}


registerAbilityCard({
    id: CARD_ID,
    owner: '彭莹玉',
    label: '双面观音',
    mechanicType: [MECHANIC_TYPES.DOUBLE_FACE],
    onInstall(ctx) {
        // 当回合新偷到双面观音算一次全新触发入口：若当前没有女装，应按 openingChance 判定（rolled 归零）
        if (!ctx.inst.stolen) return;
        const u = ctx.holder;
        const inst = getEffectInstance(u, KIND);
        if (inst) updateEffectInstance(u, KIND, { rolled: false });
        else addEffectInstance(u, KIND, { owner: '彭莹玉', label: '双面观音', rounds: 0, rolled: false });
    },
    triggers: [
        {
            when: SIGNAL_TYPES[META.signalKeys[0]],
            priority: META.priority[0],
            handler(ctx, data) {
                const u = ctx.holder;
                const log = (data && data.log) || ctx.log;
                if (!u || !u.alive || !u.state) return;
                const params = paramsOf(ctx.owner);
                const { disguiseChance, openingChance, duration } = params;
                let inst = getEffectInstance(u, KIND);
                let rounds = inst ? (inst.rounds || 0) : 0;
                if (rounds > 0) {
                    rounds -= 1;
                    updateEffectInstance(u, KIND, { rounds });
                    if (rounds === 0) {
                        // 刚褪装（进入 0）：妆容碎屑往下散（line:false 不落战报行），名字牌保持本名不动
                        if (log && u.pos != null) {
                            pushSkillAnnounce(log, u, '双面观音', '', {
                                line: false,
                                cue: { kind: SKILL_CUE_KINDS.UNVEIL, unit: { uid: u.uid, camp: u.camp, pos: u.pos } }
                            });
                        }
                        return;
                    }
                    // 仍在女装：有技能者照常掷骰（每回合恰好一次）。成功＝当前剩余回合 +1 顺延。
                    updateEffectInstance(u, KIND, { rolled: true });
                    if (getBattleRng().next() < disguiseChance) {
                        updateEffectInstance(u, KIND, { rounds: rounds + 1 });
                        pushSkillAnnounce(log, u, '双面观音', `${u.name} 女装延长 1 回合（剩余 ${rounds + 1} 回合）。`);
                    } else {
                        pushSkillAnnounce(log, u, '双面观音', `${u.name} 女装未能延续（本回合未触发，剩余 ${rounds} 回合）。`);
                    }
                    return;
                }
                // 从 0 掷骰起女装：首回合 openingChance，之后 disguiseChance
                const rolled = !!(inst && inst.rolled);
                if (!inst) {
                    inst = addEffectInstance(u, KIND, { owner: ctx.owner, label: '双面观音', rounds: 0, rolled: false });
                    ensureEffectMounted(u, KIND, ctx.A, ctx.B, log);
                }
                updateEffectInstance(u, KIND, { rolled: true });
                const chance = rolled ? disguiseChance : openingChance;
                if (getBattleRng().next() >= chance) {
                    pushSkillAnnounce(log, u, '双面观音', `${u.name} 女装未能延续（本回合未触发）。`);
                    return;
                }
                updateEffectInstance(u, KIND, { rounds: duration, owner: ctx.owner });
                ensureEffectMounted(u, KIND, ctx.A, ctx.B, log);
                const cue = u.pos != null
                    ? { kind: SKILL_CUE_KINDS.DISGUISE, unit: { uid: u.uid, camp: u.camp, pos: u.pos }, rounds: duration }
                    : null;
                pushSkillAnnounce(log, u, '双面观音', `${u.name} 女装上阵，众人不忍下手（${duration} 回合）。`, { cue });
            }
        }
    ]
});

// 效果卡实例行为：女装倒计时 / 增伤 / 改打队友（每回合重挂，不依赖当前技能持有者）
registerEffectBehavior(KIND, {
    mount(ctx) {
        const u = ctx.unit;
        const live = () => {
            const inst = getEffectInstance(u, KIND);
            return inst && (inst.rounds || 0) > 0 ? inst : null;
        };

        // ① 非持有者（技能已随偷学过期）：女装效果按自身剩余回合自然延续，不再额外掷骰。
        //   持有者由技能卡 handler 处理（卡触发器先于效果挂载注册，顺序与旧版一致：先倒数再掷骰）。
        ctx.register({
            when: SIGNAL_TYPES[META.signalKeys[0]],
            priority: META.priority[0],
            reactive: true,
            key: `effect:${KIND}#tick@${u.uid}`,
            handler(c, data) {
                const log = (data && data.log) || c.log;
                if (!u || !u.alive || !u.state) return;
                if (isCardHolder(CARD_ID, u)) return;   // 持有者交给技能卡，不重复结算
                let rounds = (getEffectInstance(u, KIND) || {}).rounds || 0;
                if (rounds <= 0) return;
                rounds -= 1;
                updateEffectInstance(u, KIND, { rounds });
                if (rounds === 0) {
                    if (log && u.pos != null) {
                        pushSkillAnnounce(log, u, '双面观音', '', {
                            line: false,
                            cue: { kind: SKILL_CUE_KINDS.UNVEIL, unit: { uid: u.uid, camp: u.camp, pos: u.pos } }
                        });
                    }
                    return;
                }
                pushSkillAnnounce(log, u, '双面观音', `${u.name} 女装效果延续（剩余 ${rounds} 回合）。`);
            }
        });

        // ② 女装增伤：女装中的单位对敌方造成的伤害 ×dmgBonus（纯被动修正，不计出招账）
        ctx.on({
            when: SIGNAL_TYPES[META.signalKeys[1]],
            priority: META.priority[1],
            key: `effect:${KIND}#dmg@${u.uid}`,
            handler(c, data) {
                const atk = data.unit;
                if (atk !== u || !atk || !atk.alive) return;
                if (!live()) return;
                if (!data.target || data.target.camp === atk.camp) return;
                const dmgBonus = paramsOf(c.owner).dmgBonus;
                data.declarations.push({
                    type: EFFECT_TYPES.DMG_MULTIPLIER,
                    value: dmgBonus,
                    source: atk,
                    label: `双面观音（伤害×${dmgBonus}）`
                });
            }
        });

        // ③ 女装＝「别人不忍下手」：敌方照常可以选她，选中后改打「攻击方自己的队友」
        ctx.on({
            when: SIGNAL_TYPES[META.signalKeys[2]],
            priority: META.priority[2],
            key: `effect:${KIND}#retarget@${u.uid}`,
            handler(c, data) {
                const disguised = data.target;
                if (disguised !== u || !disguised || !disguised.alive || !disguised.state) return;
                if (!live()) return;
                if (data.unit && isCCImmune(data.unit)) return;   // 霸体免疫魅惑（不被改打队友）
                if (!data.unit || data.unit.camp === disguised.camp) return;
                if (getFemaleCharacters().includes(data.unit.name)) return;   // 女性不识女装，照常打她
                const mates = (data.unit.camp === CAMP_TYPES.ALLY ? data.A : data.B)
                    .filter(x => x && x.alive && x.uid !== data.unit.uid && canBeTargeted(x))
                    .sort((a, b) => (a.pos == null ? 99 : a.pos) - (b.pos == null ? 99 : b.pos));
                if (mates.length === 0) {
                    data.target = null;
                    data.skipReason = `${data.unit.name} 不忍对${disguised.name}下手，身边已无可替之人，这一击落空`;
                    return;
                }
                const victim = mates[0];
                data.target = victim;
                if (data.unit && data.unit.state) data.unit.state._charmedBy = disguised.uid;
                data.phantomFact = {
                    factType: FACT_TYPES.PHANTOM_CONFUSE,
                    data: {
                        unitName: data.unit.name, deceiver: disguised.name, targetName: victim.name, sourceSkill: '双面观音',
                        deceiverUid: disguised.uid, deceiverCamp: disguised.camp, deceiverPos: disguised.pos,
                        voiceCue: disguised.name === '成昆' ? { name: '成昆', event: 'confuse' } : null
                    }
                };
            }
        });
    }
});


registerFrozenBadgeProvider('doubleFaceDisguiseBadge', (u) => ({
    crossdress: hasEffectInstance(u, 'doubleFaceDisguise', { live: true })
}));
