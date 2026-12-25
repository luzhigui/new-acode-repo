// modules/309-elite-sixsects-zhouzhiruo.js — 六大派精英「周芷若」：组件工厂（空壳，由灭绝师太召唤入场）
// 预估字节数：约 5.7 KB（5826 字节）
export const VER = 'modules/309-elite-sixsects-zhouzhiruo.js V7.0.2';
import { isHorseUnit, isSummonUnit, markSummon } from '../core/232-unit-kind.js';

import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, FACT_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { pushFact } from '../infra/102-core-utils.js';
import { hasBuff, resolveTargetRelation } from '../core/203-battle-utils.js';   // hasBuff 真身在 203（204 只 import 不导出）
import { getBattleRng } from '../core/214-battle-shared.js';
import { getGameData, requireBuffField } from '../core/201-config-5v5-test.js';

export function createZhouZhiruoComponent() {
    return {
        name: '周芷若',
        register(eventBus, A, B, log, self) {
            // ── ① 斩杀策反：EXECUTE_APPLIED 拦截（庄铮断锤 priority 5 在前，本钩子 6 在后并尊重已 cancelled）──
            // key 去重：组件 register 每回合重跑，eventBus.on 按函数引用判重会叠加，registerSettlementHook 传 key 只挂一次。
            registerSettlementHook({
                when: SIGNAL_TYPES.EXECUTE_APPLIED,
                priority: 6,
                key: 'zhouZhiRuoPuppetExecute',
                handler: (data) => {
                    if (!data || data.cancelled) return;   // 断锤等更高优先级已拦下（免疫斩杀），不重复处理
                    const src = data.source;
                    if (!src || src.name !== '周芷若' || !src.alive) return;
                    // 周芷若队伍须挂着「掌门傀儡」海克斯
                    // data.allySide/enemySide 是「攻击方视角」别名：关系统一走 resolveTargetRelation，不拿 camp 选边
                    const herSide = resolveTargetRelation(src, data.allySide || []) === 'enemy' ? data.enemySide : data.allySide;
                    if (!herSide || !herSide._activeBuffs || !hasBuff(herSide._activeBuffs, BUFF_TYPES.ZHOU_PUPPET)) return;
                    const chance = requireBuffField('zhouZhiRuoPuppet', 'puppetChance');
                    const rounds = requireBuffField('zhouZhiRuoPuppet', 'puppetRounds');
                    const roll = getBattleRng().nextInt(1, 100);
                    if (roll > Math.round(chance * 100)) return;   // 未中 80%：放行斩杀，原样杀死
                    const target = data.target;
                    if (!target || !target.alive || isSummonUnit(target) || isHorseUnit(target)) return;   // 拒马/召唤物不策反
                    // —— 策反事务：camp 翻转 + side 数组挪动同步做（判负/圣火认数组，猎杀认 camp）——
                    const fromSide = resolveTargetRelation(target, data.allySide || []) === 'enemy' ? data.enemySide : data.allySide;
                    const toSide = resolveTargetRelation(src, data.allySide || []) === 'enemy' ? data.enemySide : data.allySide;
                    if (fromSide) { const i = fromSide.indexOf(target); if (i >= 0) fromSide.splice(i, 1); }
                    if (toSide && !toSide.includes(target)) toSide.push(target);
                    target.state._puppetOriginalCamp = target.camp;
                    target.state._betrayedBy = src.uid;   // 策反施加者：关系按施加者算（resolveTargetRelation）
                    target.camp = src.camp;
                    target.state._puppetRounds = rounds;
                    markSummon(target);   // 硬约束：圣火不熄(204:760)/护驾判「真角色」会排除它，不占名额
                    // 拦下斩杀：目标活着变傀儡
                    data.cancelled = true;
                    data.reason = '🪆 掌门傀儡：' + target.name + ' 被策反为傀儡（' + rounds + ' 回合后消散）';
                }
            });
            // ── ② 傀儡消散：ON_ROUND_END 倒计时归零 → 直接 splice 出数组，不设 _pendingDeath、不走 killUnit、不演死亡 ──
            registerSettlementHook({
                when: SIGNAL_TYPES.ON_ROUND_END,
                priority: L.ROUND_END.PUPPET_DISSIPATE,
                key: 'zhouZhiRuoPuppetDissipate',
                handler: (data) => {
                    for (const side of [data.A, data.B]) {
                        if (!Array.isArray(side)) continue;
                        for (let i = side.length - 1; i >= 0; i--) {
                            const u = side[i];
                            const r = u && u.state && u.state._puppetRounds;
                            if (!r || r <= 0) continue;
                            if (r - 1 <= 0) {
                                // 消散：只清格子+移除，不演死亡（不设 _pendingDeath / 不走 killUnit / 不推 UNIT_DEATH）
                                if (data.log) pushFact(data.log, FACT_TYPES.SKILL_ANNOUNCE, {
                                    unitName: u.name, unitUid: u.uid, camp: u.camp,
                                    skillName: '掌门傀儡', note: u.name + ' 的傀儡时效已到，直接消散',
                                    line: true, floatText: '🪆', floatUid: u.uid
                                });
                                u.alive = false;
                                u.state._puppetRounds = 0;
                                u.state._puppetOriginalCamp = null;
                                u.state._betrayedBy = null;
                                side.splice(i, 1);
                            } else {
                                u.state._puppetRounds = r - 1;
                            }
                        }
                    }
                }
            });
        }
    };
}