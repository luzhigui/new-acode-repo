// modules/348-elite-sixsects-zongweixia.js — 宗维侠·起势（M100 崆峒具名精英，职业随机）
// 预估字节数：约 7 KB（7200 字节）
// V2.0.0 | 2026-12-26 主梁 1：从 legacy registerElite 回合组件迁成 core/247 技能卡 zongWeiXia.qiShi
//   （触发器 when/priority/handler 与旧组件逐条等价；数值/公告/写入窗口零改动；旧 createZongWeiXiaComponent 不再注册）。
export const VER = 'modules/348-elite-sixsects-zongweixia.js V2.0.0';

import { EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { getStat, applyStatChange, emitHpChange } from '../core/214-battle-shared.js';
// 截脉/寒毒抑疗原因清单（core/217 导出）：战报要写「回复 21（点穴截脉（回复-33%），原 32）」
import { healModReasons } from '../core/217-effect-handlers.js';
import { requireSkillParams, pushSkillAnnounce, pushFact } from './305-elite-helpers.js';
import { teamOf } from '../core/203-battle-utils.js';
import { registerAbilityCard } from '../core/247-ability-context.js';

const SKILL_KEY = 'qiShi';
const SKILL_NAME = '起势';

registerAbilityCard({
    id: 'zongWeiXia.qiShi',
    owner: '宗维侠',
    label: SKILL_NAME,
    triggers: [
        // 回合开始：播报本回合锁定的档位（不再限次数）
        {
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: 48,
            handler(ctx, data) {
                const self = ctx.holder;
                if (!self || !self.alive) return;
                const tier = tierOf(self);
                if (!tier) return;
                const P = requireSkillParams(ctx.owner, SKILL_KEY);
                const map = {
                    guard: `🏔️ 起势·守：己方本回合受到的伤害 -${P.guardPct}%`,
                    heal: `🏔️ 起势·愈：己方攻击命中后，回复自身已损失生命 ${P.healPct}%`,
                    atk: `🏔️ 起势·攻：己方攻击伤害 +${P.atkPct}%`
                };
                pushSkillAnnounce((data && data.log) || ctx.log, self, SKILL_NAME, map[tier], { floatText: '🏔️', floatUid: self.uid });
            }
        },
        // 1~3 号位：己方受到的伤害 ×0.7（前 times 次）
        {
            when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
            priority: 25,
            handler(ctx, data) {
                const self = ctx.holder;
                if (!self || !self.alive || tierOf(self) !== 'guard') return;
                if (data.noReduce) return;                       // 破掌/斩杀等显式「照杀不减」的伤害不吃减伤
                const myTeam = teamOf(self, ctx.A, ctx.B);
                const target = data.target;
                if (!target || !target.alive || !myTeam.includes(target)) return;
                if (myTeam.includes(data.unit)) return;          // 己方内耗/自损不算「受到伤害」
                const P = requireSkillParams(ctx.owner, SKILL_KEY);
                if (!data.declarations) data.declarations = [];
                data.declarations.push({
                    type: EFFECT_TYPES.DMG_MULTIPLIER,
                    value: 1 - P.guardPct / 100,
                    source: self,
                    label: '起势·守'
                });
                pushSkillAnnounce(data.log || ctx.log, self, SKILL_NAME, `🏔️ 起势·守：${target.name} 本次伤害 -${P.guardPct}%`, { floatText: '🏔️', floatUid: target.uid });
            }
        },
        // 4~6 号位：己方前 times 次攻击命中后，攻击者回复自身已损失生命 params.healPct%
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.ZONG_HEAL_ON_HIT,
            handler(ctx, data) {
                const self = ctx.holder;
                if (!self || !self.alive || tierOf(self) !== 'heal') return;
                const myTeam = teamOf(self, ctx.A, ctx.B);
                const unit = data.unit;
                if (!unit || !unit.alive || !myTeam.includes(unit)) return;
                const P = requireSkillParams(ctx.owner, SKILL_KEY);
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                const maxHp = getStat(unit, 'maxHp') || 0;
                const lost = Math.max(0, maxHp - unit.hp);
                const heal = Math.floor(lost * P.healPct / 100);
                if (heal <= 0) return;
                const hpBefore = unit.hp;
                applyStatChange(unit, 'hp', heal, self, '起势·愈');
                emitHpChange(unit);
                const healed = Math.round(Math.max(0, unit.hp - hpBefore));
                const outLog = data.log || ctx.log;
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
        },
        // 7~9 号位：己方前 times 次攻击伤害 ×1.3（命中才计，落空不进 BEFORE_DAMAGE_CALC）
        {
            when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
            priority: 26,
            handler(ctx, data) {
                const self = ctx.holder;
                if (!self || !self.alive || tierOf(self) !== 'atk') return;
                const myTeam = teamOf(self, ctx.A, ctx.B);
                if (!data.unit || !myTeam.includes(data.unit)) return;
                const P = requireSkillParams(ctx.owner, SKILL_KEY);
                if (!data.declarations) data.declarations = [];
                data.declarations.push({
                    type: EFFECT_TYPES.DMG_MULTIPLIER,
                    value: 1 + P.atkPct / 100,
                    source: self,
                    label: '起势·攻'
                });
                pushSkillAnnounce(data.log || ctx.log, self, SKILL_NAME, `🏔️ 起势·攻：${data.unit.name} 本次伤害 +${P.atkPct}%`, { floatText: '🏔️', floatUid: data.unit.uid });
            }
        }
    ]
});

// 站位档位：1~3 守 / 4~6 愈 / 7~9 攻；pos 未落位（null）则本回合无档
function tierOf(self) {
    const pos = self && self.pos;
    if (pos == null) return null;
    if (pos >= 1 && pos <= 3) return 'guard';
    if (pos >= 4 && pos <= 6) return 'heal';
    if (pos >= 7 && pos <= 9) return 'atk';
    return null;
}