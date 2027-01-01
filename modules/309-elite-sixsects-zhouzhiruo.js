// modules/309-elite-sixsects-zhouzhiruo.js — 六大派精英「周芷若」：技能卡（掌门傀儡专属海克斯；chainClaw 由 content mechanics 驱动）
// 预估字节数：约 5.5 KB（5600 字节）
// V8.0.3 | 2027-01-01 P0 第三批：掌门傀儡策反关系施加者改由本模块向 219 注册
// V8.0.2 | 2026-12-30 第十三批：角色私旗/关系账本迁入 core/248 效果实例
// V8.0.1 | 2026-12-29 掌门傀儡剩余回合（原 _puppetRounds）迁入效果实例 puppetTimer.rounds
// V8.0.0 | 2026-12-27 线A：从 legacy registerElite 回合组件迁成 core/247 技能卡 zhouZhiRuo.zhangMenPuppet（2 个触发器等价）
export const VER = 'modules/309-elite-sixsects-zhouzhiruo.js V8.0.3';
import { isHorseUnit, isSummonUnit, markSummon } from '../core/232-unit-kind.js';
import { EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, FACT_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { pushFact } from '../infra/102-core-utils.js';
import { hasBuff, resolveTargetRelation } from '../core/203-battle-utils.js';
import { getBattleRng } from '../core/214-battle-shared.js';
import { requireBuffField } from '../core/201-config-5v5.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
import { registerRelationOverrideProvider } from '../core/219-mechanic-registry.js';

registerAbilityCard({
    id: 'zhouZhiRuo.zhangMenPuppet',
    owner: '周芷若',
    label: '掌门傀儡',
    triggers: [
        {
            when: SIGNAL_TYPES.EXECUTE_APPLIED,
            priority: 6,
            key: 'zhouZhiRuoPuppetExecute',
            handler(ctx, data) {
                if (!data || data.cancelled) return;
                const src = data.source;
                if (!src || src !== ctx.holder || !src.alive) return;
                const herSide = resolveTargetRelation(src, data.allySide || []) === 'enemy' ? data.enemySide : data.allySide;
                if (!herSide || !herSide._activeBuffs || !hasBuff(herSide._activeBuffs, BUFF_TYPES.ZHOU_PUPPET)) return;
                const chance = requireBuffField('zhouZhiRuoPuppet', 'puppetChance');
                const rounds = requireBuffField('zhouZhiRuoPuppet', 'puppetRounds');
                const roll = getBattleRng().nextInt(1, 100);
                if (roll > Math.round(chance * 100)) return;
                const target = data.target;
                if (!target || !target.alive || isSummonUnit(target) || isHorseUnit(target)) return;
                const fromSide = resolveTargetRelation(target, data.allySide || []) === 'enemy' ? data.enemySide : data.allySide;
                const toSide = resolveTargetRelation(src, data.allySide || []) === 'enemy' ? data.enemySide : data.allySide;
                if (fromSide) { const i = fromSide.indexOf(target); if (i >= 0) fromSide.splice(i, 1); }
                if (toSide && !toSide.includes(target)) toSide.push(target);
                if (getEffectInstance(target, 'puppetBetrayal')) updateEffectInstance(target, 'puppetBetrayal', { originalCamp: target.camp, betrayedBy: src.uid });
                else addEffectInstance(target, 'puppetBetrayal', { owner: src.name, label: '掌门傀儡·策反', originalCamp: target.camp, betrayedBy: src.uid, rounds: 0 });
                target.camp = src.camp;
                addEffectInstance(target, 'puppetTimer', { owner: '掌门傀儡', label: '傀儡剩余回合', rounds });
                markSummon(target);
                data.cancelled = true;
                data.reason = '🪆 掌门傀儡：' + target.name + ' 被策反为傀儡（' + rounds + ' 回合后消散）';
            }
        },
        {
            when: SIGNAL_TYPES.ON_ROUND_END,
            priority: L.ROUND_END.PUPPET_DISSIPATE,
            key: 'zhouZhiRuoPuppetDissipate',
            handler(ctx, data) {
                for (const side of [data.A, data.B]) {
                    if (!Array.isArray(side)) continue;
                    for (let i = side.length - 1; i >= 0; i--) {
                        const u = side[i];
                        const r = u ? (getEffectInstance(u, 'puppetTimer') || {}).rounds : 0;
                        if (!r || r <= 0) continue;
                        if (r - 1 <= 0) {
                            if (data.log) pushFact(data.log, FACT_TYPES.SKILL_ANNOUNCE, {
                                unitName: u.name, unitUid: u.uid, camp: u.camp,
                                skillName: '掌门傀儡', note: u.name + ' 的傀儡时效已到，直接消散',
                                line: true, floatText: '🪆', floatUid: u.uid
                            });
                            u.alive = false;
                            removeEffectInstance(u, 'puppetTimer');
                            removeEffectInstance(u, 'puppetBetrayal');
                            side.splice(i, 1);
                        } else {
                            updateEffectInstance(u, 'puppetTimer', { rounds: r - 1 });
                        }
                    }
                }
            }
        }
    ]
});

// P0 第三批：掌门傀儡策反的「关系施加者」由本模块向 219 注册，core/246 不点名具体效果实例
registerRelationOverrideProvider('zhouzhiruoPuppetBetrayal', (u) => {
    const pb = getEffectInstance(u, 'puppetBetrayal');
    return pb && pb.betrayedBy ? pb.betrayedBy : null;
});
