// modules/335-common-heal-ally.js — 峨眉素问·妙手回春（普通兵机制）
// 规则：每次攻击或被攻击（结算完伤害后），随机一名存活友方回复 healAmount 点生命值；
//       溢出部分转为永久防御，单次上限 overflowDefCap（2026-11-18 老板拍板：15 → 10）。
// V1.0.4 | 2026-12-12 妙手回春战报改印实落值：此前直接打 healAmount（名义），被截脉/寒毒/免疗时出现
//   「日志写 +15、血条只跳 +10」的假账；补 healActual / healNominal / healMods 写明被砍原因与原值。
export const VER = 'modules/335-common-heal-ally.js V1.0.4';

import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, FACT_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { getBattleRng, applyStatChange, addMod } from '../core/214-battle-shared.js';
import { fmtHp, fmtNum } from '../infra/102-core-utils.js';
import { pushSkillAnnounce } from './305-elite-helpers.js';
import { healModReasons } from '../core/217-effect-handlers.js';

export const healAllyOnHitHandler = {
    fields: { healAmount: 'number', overflowDefCap: 'number' },
    install({ eventBus, A, B, decl }) {
        const meta = MECHANIC_META[MECHANIC_TYPES.HEAL_ALLY_ON_HIT];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority,
            handler: (data) => {
                const { unit, target, log } = data;
                const isAttacker = unit && unit.alive && unit.name === decl.name;
                const isDefender = target && target.alive && target.name === decl.name;

                if (!isAttacker && !isDefender) return;

                const self = isAttacker ? unit : target;
                const myTeam = self.camp === CAMP_TYPES.ALLY ? data.A : data.B;
                
                // 找存活友方
                const pool = myTeam.filter(u => u.alive && !u.state._pendingDeath);
                if (pool.length === 0) return;

                // 随机挑一个
                const pick = pool[getBattleRng().nextInt(0, pool.length - 1)];

                // 溢出转防御（2026-11-13 老板拍板：素问太弱，满血溢出加永久防御，不封顶）
                //   治疗量 10 点，实际回血 = min(10, 缺口)，溢出 = 10 - 实际回血 → addMod 永久 def。
                //   之前「满血直接 return」改成「满血整笔转防御」——触发次数不变，但每次都有产出。
                //   溢出是永久 add（group 'healAllyDef'），30 回合累积到 +60~+100 防，越打越硬。
                // 2026-11-18 老板拍板削一刀：单次溢出转防御封顶 overflowDefCap（10），
                //   原口径 healAmount=15 时满血一次 +15 防，累积过快 → Δ 表素问 -9.9 明显偏强。
                const healAmount = Math.min(decl.healAmount, pick.maxHp - pick.hp);
                const overflow = Math.min(decl.overflowDefCap, decl.healAmount - healAmount);
                const hpBefore = Math.floor(pick.hp);
                if (healAmount > 0) {
                    applyStatChange(pick, 'hp', healAmount, self, '妙手回春');
                }
                // 实落值（截脉/寒毒抑疗、_dmgCap 免疗后会小于名义 healAmount）：战报一律印实落，
                //   名义与原值靠 healNominal / healMods 补在括号里（2026-12-12 老板报「截脉了还写满额」）
                const healed = Math.round(Math.max(0, pick.hp - hpBefore));
                if (overflow > 0) {
                    addMod(pick, 'def', { source: '妙手回春·溢甲', value: overflow, ttl: 'permanent', group: 'healAllyDef', op: 'add' });
                }
                // 溢出转防御必须有可见飘字（2026-11-18 老板实机：日志写「溢出 10 转防御」，场上只有 🌿，看不到加防）。
                //   回血本身有 HEAL fact 的 🌿 通道，这里改挂 🛡️+N 专表防值，两个数值各走各的飘字。
                const defFloat = overflow > 0 ? `🛡️+${fmtNum(overflow)}` : '🌿';

                if (log) {
                    // 只有真回血才推 HEAL fact（溢出全转防御时没有回血数值）
                    if (healAmount > 0) {
                        const mods = healModReasons(pick);
                        log.push({
                            factType: FACT_TYPES.HEAL,
                            data: {
                                unitName: pick.name,
                                heal: healed,
                                hpBefore: fmtHp(hpBefore),
                                hpAfter: fmtHp(pick.hp),
                                healActual: healed, healNominal: healAmount,
                                ...(mods.length > 0 ? { healMods: mods } : {}),
                                unitUid: pick.uid,
                                maxHp: pick.maxHp,
                                stacks: 1,
                                icon: '🌿',
                                label: '妙手回春',
                                mode: 'plusTrail',
                                anchorVerb: '回复'
                            }
                        });
                    }
                    const reason = isAttacker ? '攻击后' : '被攻击后';
                    if (healed > 0 && overflow > 0) {
                        pushSkillAnnounce(log, self, '妙手回春', `🌿 ${self.name} ${reason}触发妙手回春：${pick.name} 回复 ${fmtNum(healed)} 点生命，溢出 ${fmtNum(overflow)} 转防御`, { floatText: defFloat, floatUid: pick.uid });
                    } else if (healed > 0) {
                        pushSkillAnnounce(log, self, '妙手回春', `🌿 ${self.name} ${reason}触发妙手回春：${pick.name} 回复 ${fmtNum(healed)} 点生命`, { floatText: defFloat, floatUid: pick.uid });
                    } else if (overflow > 0) {
                        pushSkillAnnounce(log, self, '妙手回春', `🌿 ${self.name} ${reason}触发妙手回春：${pick.name} 满血，溢出 ${fmtNum(overflow)} 转防御`, { floatText: defFloat, floatUid: pick.uid });
                    }
                }
            }
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.HEAL_ALLY_ON_HIT, healAllyOnHitHandler);