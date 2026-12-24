// modules/338-elite-mingjiao-pengyingyu.js — 明教·五散人 彭莹玉「双面观音」
// 预估字节数：约 10.2 KB
export const VER = 'modules/338-elite-mingjiao-pengyingyu.js V1.1.0';

import { registerSettlementHook, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, FACT_TYPES, SKILL_CUE_KINDS } from '../infra/106-battle-enums.js';
import { canBeTargeted, resolveTargetRelation, teamOfDecl } from '../core/203-battle-utils.js';
import { isCCImmune } from '../core/218-state-keys.js';
import { getBattleRng } from '../core/214-battle-shared.js';
import { getSkillParams, getFemaleCharacters } from '../core/201-config-5v5-test.js';
import { pushSkillAnnounce } from './305-elite-helpers.js';


export const doubleFaceHandler = {
    fields: {},
    install({ eventBus, A, B, decl }) {
        const selfTeam = teamOfDecl(decl, A, B);
        const selves = (selfTeam || []).filter(u => u.alive && u.name === decl.name);
        const ownerName = decl.stolenFrom || decl.name;
        const params = getSkillParams(ownerName, 'doubleFace') || getSkillParams(decl.name, 'doubleFace');
        if (!params) throw new Error(`缺技能参数: ${ownerName}.doubleFace`);
        const disguiseChance = params.disguiseChance;
        const openingChance = params.openingChance;
        const duration = params.duration;
        const dmgBonus = params.dmgBonus;
        if (dmgBonus == null) throw new Error('缺技能参数: 彭莹玉.doubleFace.dmgBonus');
        const meta = MECHANIC_META[MECHANIC_TYPES.DOUBLE_FACE];

        // 每回合 A/B 都是新克隆：把本回合的「当前拥有双面观音技能者」集合挂到 A 上，
        //   效果钩子每回合只注册一次，但同时服务：
        //   ① 本回合真正拥有双面观音技能的单位（彭莹玉本人 / 当回合偷到的空智）——可触发/续期；
        //   ② 上回合偷学留下女装效果、但本回合已无技能的单位——只延续倒计时与增伤/改打队友，不再掷骰触发。
        if (!A._doubleFaceFx) {
            const registry = { holders: new Set() };
            Object.defineProperty(A, '_doubleFaceFx', { value: registry, configurable: true });

            registerSettlementHook({
                when: SIGNAL_TYPES[meta.signalKeys[0]],
                priority: meta.priority[0],
                handler: (data) => {
                    const all = [...((data && data.A) || A || []), ...((data && data.B) || B || [])];
                    for (const u of all) {
                        if (!u || !u.alive || !u.state) continue;
                        const isHolder = registry.holders.has(u.uid);
                        const rounds = u.state._crossdressRounds || 0;
                        if (rounds <= 0 && !isHolder) continue;
                        if (rounds > 0) {
                            u.state._crossdressRounds = rounds - 1;
                            if (u.state._crossdressRounds === 0) {
                                // 刚褪装（进入 0）：妆容碎屑往下散（line:false 不落战报行），名字牌保持本名不动
                                if (data.log && u.pos != null) {
                                    pushSkillAnnounce(data.log, u, '双面观音', '', {
                                        line: false,
                                        cue: { kind: SKILL_CUE_KINDS.UNVEIL, unit: { uid: u.uid, camp: u.camp, pos: u.pos } }
                                    });
                                }
                                continue;
                            }
                            if (isHolder) {
                                // 仍在女装：有技能者照常掷骰（每回合恰好一次）。成功＝当前剩余回合 +1 顺延。
                                u.state._crossdressRolled = true;
                                if (getBattleRng().next() < disguiseChance) {
                                    u.state._crossdressRounds += 1;
                                    pushSkillAnnounce(data.log, u, '双面观音', `${u.name} 女装延长 1 回合（剩余 ${u.state._crossdressRounds} 回合）。`);
                                } else {
                                    pushSkillAnnounce(data.log, u, '双面观音', `${u.name} 女装未能延续（本回合未触发，剩余 ${u.state._crossdressRounds} 回合）。`);
                                }
                            } else {
                                // 技能已随偷学过期：女装效果按自身剩余回合自然延续，不再额外掷骰。
                                pushSkillAnnounce(data.log, u, '双面观音', `${u.name} 女装效果延续（剩余 ${u.state._crossdressRounds} 回合）。`);
                            }
                            continue;
                        }
                        // 只有当前拥有技能者才会从 0 掷骰起女装（首回合 openingChance，之后 disguiseChance）
                        const chance = u.state._crossdressRolled ? disguiseChance : openingChance;
                        u.state._crossdressRolled = true;
                        if (getBattleRng().next() >= chance) {
                            pushSkillAnnounce(data.log, u, '双面观音', `${u.name} 女装未能延续（本回合未触发）。`);
                            continue;
                        }
                        u.state._crossdressRounds = duration;
                        const cue = u.pos != null
                            ? { kind: SKILL_CUE_KINDS.DISGUISE, unit: { uid: u.uid, camp: u.camp, pos: u.pos }, rounds: duration }
                            : null;
                        pushSkillAnnounce(data.log, u, '双面观音', `${u.name} 女装上阵，众人不忍下手（${duration} 回合）。`, { cue });
                    }
                }
            });

            // 女装增伤：女装中的单位对敌方造成的伤害 ×dmgBonus
            registerSettlementHook({
                when: SIGNAL_TYPES[meta.signalKeys[1]],
                priority: meta.priority[1],
                handler: (data) => {
                    const u = data.unit;
                    if (!u || !u.alive || !u.state) return;
                    if ((u.state._crossdressRounds || 0) <= 0) return;
                    if (!data.target || data.target.camp === u.camp) return;
                    data.declarations.push({
                        type: EFFECT_TYPES.DMG_MULTIPLIER,
                        value: dmgBonus,
                        source: u,
                        label: `双面观音（伤害×${dmgBonus}）`
                    });
                }
            });

            // 女装＝「别人不忍下手」：敌方照常可以选她，选中后改打「攻击方自己的队友」。
            registerSettlementHook({
                when: SIGNAL_TYPES[meta.signalKeys[2]],
                priority: meta.priority[2],
                handler: (data) => {
                    const disguised = data.target;
                    if (!disguised || !disguised.alive || !disguised.state) return;
                    if ((disguised.state._crossdressRounds || 0) <= 0) return;
                    if (data.unit && isCCImmune(data.unit)) return;   // 霸体免疫魅惑（不被改打队友）
                    if (!data.unit || data.unit.camp === disguised.camp) return;
                    if (getFemaleCharacters().includes(data.unit.name)) return;   // 女性不识女装，照常打她
                    const mates = (resolveTargetRelation(data.unit, data.A) === 'enemy' ? data.B : data.A)
                        .filter(u => u && u.alive && u.uid !== data.unit.uid && canBeTargeted(u))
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
                            deceiverUid: disguised.uid, deceiverCamp: disguised.camp, deceiverPos: disguised.pos
                        }
                    };
                }
            });
        }

        for (const self of selves) {
            A._doubleFaceFx.holders.add(self.uid);
            // 当回合新偷到双面观音算一次全新触发入口：若当前没有女装，应按 openingChance 判定；
            //   已有女装延续则不会因此重置剩余回合。
            if (decl.stolenBy) self.state._crossdressRolled = false;
        }
    }
};

registerMechanicHandler(MECHANIC_TYPES.DOUBLE_FACE, doubleFaceHandler);