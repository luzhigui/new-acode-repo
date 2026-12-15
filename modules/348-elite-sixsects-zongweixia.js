// modules/348-elite-sixsects-zongweixia.js — 宗维侠·起势（M100 崆峒具名精英，职业随机）
//   每回合开始按自身站位锁定一档，己方全体本回合前 params.times 次生效，用完即止，每回合重置：
//     1~3 号位：己方受到的前 3 次伤害 ×0.7（= 减伤 30%）
//     4~6 号位：己方前 3 次攻击命中后，攻击者回复自身已损失生命 30%
//     7~9 号位：己方前 3 次攻击伤害 ×1.3（= +30%）
//   宗维侠阵亡 → 本回合起势不再生效（已生效次数保留）。
//   计数口径：1~3 档按「受击次数」、4~6 / 7~9 档按「命中次数」；三档互斥（站位决定），共用一个 _qiShiCount。
//   闪避 / 未命中天然不计：
//     · BEFORE_DAMAGE_CALC 只在命中路径发出（core/212 calcFinalDamage 内 emit；MISS/DODGE 分支不进入，
//       同 modules/315:404 的口径注释）→ 1~3 / 7~9 档不会把落空算成一次；
//     · AFTER_DAMAGE_APPLIED 亦只在伤害实际落地后发 → 4~6 档天然只认命中。
//   减伤为什么不用 DMG_REDUCTION：core/217:112 的 DMG_REDUCTION 是「bonusDmgTotal -= value」固定点数扣减，
//     传 30 会变成「减 30 点」而不是「减 30%」；这里改用 DMG_MULTIPLIER=0.7（攻方伤害 ×0.7）等价于守方减伤 30%。
// 预估约 8.3 KB | 版本 V1.0.2
// V1.0.1 | 2026-12-09 修启动即崩：EFFECT_TYPES 从 infra/106 改从 infra/101 导入（106 从未导出该常量，
//   与 307/310~315/320~325 等 12 个模块同口径）。行为零变化。
// V1.0.2 | 2026-12-12 起势·愈战报补口径：HEAL fact 回写 healActual / healNominal / healMods，
//   被杨逍截脉/寒毒抑疗打折时写「回复 21（点穴截脉（回复-33%），原 32）」，不再只写实落值。行为零变化。
export const VER = 'modules/348-elite-sixsects-zongweixia.js V1.0.2';

import { registerSettlementHook, EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, CAMP_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { getStat, applyStatChange, emitHpChange } from '../core/214-battle-shared.js';
// 截脉/寒毒抑疗原因清单（core/217 导出）：战报要写「回复 21（点穴截脉（回复-33%），原 32）」
import { healModReasons } from '../core/217-effect-handlers.js';
import { requireSkillParams, pushSkillAnnounce, pushFact } from './305-elite-helpers.js';

const SKILL_KEY = 'qiShi';
const SKILL_NAME = '起势';

export function createZongWeiXiaComponent() {
    return {
        register(eventBus, A, B, log, self) {
            if (!self || self.name !== '宗维侠') return;
            const P = requireSkillParams('宗维侠', SKILL_KEY);
            const times = P.times;
            const myTeam = self.camp === CAMP_TYPES.ALLY ? A : B;

            // 站位档位：1~3 守 / 4~6 愈 / 7~9 攻；pos 未落位（null）则本回合无档
            const tierOf = () => {
                const pos = self.pos;
                if (pos == null) return null;
                if (pos >= 1 && pos <= 3) return 'guard';
                if (pos >= 4 && pos <= 6) return 'heal';
                if (pos >= 7 && pos <= 9) return 'atk';
                return null;
            };
            const canTrigger = () => self.alive && (self.state._qiShiCount || 0) < times;
            const bump = () => { self.state._qiShiCount = (self.state._qiShiCount || 0) + 1; };
            const usedText = () => `本回合第 ${self.state._qiShiCount}/${times} 次`;

            // 回合开始：计数清零 + 播报本回合锁定的档位（state 字段每回合也会被 resetStateFields 归零，这里再显式清一次）
            registerSettlementHook({
                when: SIGNAL_TYPES.ON_ROUND_START,
                priority: 48,
                handler: (data) => {
                    self.state._qiShiCount = 0;
                    if (!self.alive) return;
                    const tier = tierOf();
                    if (!tier) return;
                    const map = {
                        guard: `🏔️ 起势·守：己方本回合前 ${times} 次受到的伤害 -${P.guardPct}%`,
                        heal: `🏔️ 起势·愈：己方本回合前 ${times} 次攻击命中后，回复自身已损失生命 ${P.healPct}%`,
                        atk: `🏔️ 起势·攻：己方本回合前 ${times} 次攻击伤害 +${P.atkPct}%`
                    };
                    pushSkillAnnounce((data && data.log) || log, self, SKILL_NAME, map[tier], { floatText: '🏔️', floatUid: self.uid });
                }
            });

            // 1~3 号位：己方受到的伤害 ×0.7（前 times 次）
            registerSettlementHook({
                when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
                priority: 25,
                handler: (data) => {
                    if (!canTrigger() || tierOf() !== 'guard') return;
                    if (data.noReduce) return;                       // 破掌/斩杀等显式「照杀不减」的伤害不吃减伤
                    const target = data.target;
                    if (!target || !target.alive || !myTeam.includes(target)) return;
                    if (myTeam.includes(data.unit)) return;          // 己方内耗/自损不算「受到伤害」
                    if (!data.declarations) data.declarations = [];
                    data.declarations.push({
                        type: EFFECT_TYPES.DMG_MULTIPLIER,
                        value: 1 - P.guardPct / 100,
                        source: self,
                        label: '起势·守'
                    });
                    bump();
                    pushSkillAnnounce(data.log || log, self, SKILL_NAME, `🏔️ 起势·守：${target.name} 本次伤害 -${P.guardPct}%（${usedText()}）`, { floatText: '🏔️', floatUid: target.uid });
                }
            });

            // 4~6 号位：己方前 times 次攻击命中后，攻击者回复自身已损失生命 params.healPct%
            registerSettlementHook({
                when: SIGNAL_TYPES.HIT_CONFIRMED,
                priority: L.HIT_CONFIRMED.ZONG_HEAL_ON_HIT,
                handler: (data) => {
                    if (!canTrigger() || tierOf() !== 'heal') return;
                    const unit = data.unit;
                    if (!unit || !unit.alive || !myTeam.includes(unit)) return;
                    // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                    const maxHp = getStat(unit, 'maxHp') || 0;
                    const lost = Math.max(0, maxHp - unit.hp);
                    const heal = Math.floor(lost * P.healPct / 100);
                    if (heal <= 0) return;
                    const hpBefore = unit.hp;
                    applyStatChange(unit, 'hp', heal, self, '起势·愈');
                    emitHpChange(unit);
                    const healed = Math.round(Math.max(0, unit.hp - hpBefore));
                    bump();
                    const outLog = data.log || log;
                    if (outLog) {
                        // 名义 heal（已损失生命×30%）落地前会被截脉/寒毒打折，实落值 heal 通常更小。
                        //   必须回写 healNominal / healMods，render/413 才会写「回复 21（点穴截脉（回复-33%），原 32）」
                        //   （2026-12-12 老板报：只写「回复 21 点生命」，看不出被截了脉、该回多少）。
                        const mods = healModReasons(unit);
                        pushFact(outLog, FACT_TYPES.HEAL, {
                                unitUid: unit.uid, unitName: unit.name, healUnitUid: unit.uid,
                                heal: healed, hpBefore, hpAfter: unit.hp,
                                healActual: healed, healNominal: heal,
                                ...(mods.length > 0 ? { healMods: mods } : {}),
                                label: '起势·愈', icon: '🏔️', anchorVerb: '回复', mode: 'colonPlain'
                        });
                    }
                }
            });

            // 7~9 号位：己方前 times 次攻击伤害 ×1.3（命中才计，落空不进 BEFORE_DAMAGE_CALC）
            registerSettlementHook({
                when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
                priority: 26,
                handler: (data) => {
                    if (!canTrigger() || tierOf() !== 'atk') return;
                    if (!data.unit || !myTeam.includes(data.unit)) return;
                    if (!data.declarations) data.declarations = [];
                    data.declarations.push({
                        type: EFFECT_TYPES.DMG_MULTIPLIER,
                        value: 1 + P.atkPct / 100,
                        source: self,
                        label: '起势·攻'
                    });
                    bump();
                    pushSkillAnnounce(data.log || log, self, SKILL_NAME, `🏔️ 起势·攻：${data.unit.name} 本次伤害 +${P.atkPct}%（${usedText()}）`, { floatText: '🏔️', floatUid: data.unit.uid });
                }
            });
        }
    };
}
