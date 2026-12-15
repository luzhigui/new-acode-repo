// modules/309-elite-sixsects-zhouzhiruo.js — 六大派精英「周芷若」：组件工厂（空壳，由灭绝师太召唤入场）
// V7.0.0 | 2026-12-06 专属海克斯「掌门傀儡」：斩杀 80% 策反（EXECUTE_APPLIED 拦截，priority 6 排在庄铮断锤 5 之后）
//   + 消散倒计时（ON_ROUND_END，PUPPET_DISSIPATE=25）。策反硬约束（老板验收版任务书）：
//   camp 翻转 + side 数组挪动一个事务做完（判负 210:853 / 圣火 204:756 认数组，猎杀 302:378 认 camp）；
//   isSummon=true 挡圣火/护驾真角色判据；消散直接 splice 不设 _pendingDeath 不走 killUnit 不演死亡。
// V7.0.1 | 2026-12-15 掌门傀儡策反取边改「按数组归属」：原 `src.camp/target.camp === ALLY ? data.allySide : data.enemySide`
//   把攻击方视角别名当绝对阵营，六大派出手时 fromSide/toSide/herSide 会指到对面队（挪错数组 → 策反失灵/挪走错人）。
export const VER = 'modules/309-elite-sixsects-zhouzhiruo.js V7.0.1';

import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, FACT_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { pushFact } from '../infra/102-core-utils.js';
import { hasBuff } from '../core/203-battle-utils.js';   // hasBuff 真身在 203（204 只 import 不导出）
import { getBattleRng } from '../core/214-battle-shared.js';
import { getGameData } from '../core/201-config-5v5-test.js';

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
                    // data.allySide/enemySide 是「攻击方视角」别名（210 L726）：按数组归属认队，不拿 camp 选边
                    const herSide = (data.allySide || []).includes(src) ? data.allySide : data.enemySide;
                    if (!herSide || !herSide._activeBuffs || !hasBuff(herSide._activeBuffs, BUFF_TYPES.ZHOU_PUPPET)) return;
                    const buffDef = (getGameData().buffs || {}).zhouZhiRuoPuppet || {};
                    const chance = buffDef.puppetChance != null ? buffDef.puppetChance : 0.8;
                    const rounds = buffDef.puppetRounds != null ? buffDef.puppetRounds : 3;
                    const roll = getBattleRng().nextInt(1, 100);
                    if (roll > Math.round(chance * 100)) return;   // 未中 80%：放行斩杀，原样杀死
                    const target = data.target;
                    if (!target || !target.alive || target.isSummon || target.isHorse) return;   // 拒马/召唤物不策反
                    // —— 策反事务：camp 翻转 + side 数组挪动同步做（判负/圣火认数组，猎杀认 camp）——
                    const fromSide = (data.allySide || []).includes(target) ? data.allySide : data.enemySide;
                    const toSide = (data.allySide || []).includes(src) ? data.allySide : data.enemySide;
                    if (fromSide) { const i = fromSide.indexOf(target); if (i >= 0) fromSide.splice(i, 1); }
                    if (toSide && !toSide.includes(target)) toSide.push(target);
                    target.state._puppetOriginalCamp = target.camp;
                    target.camp = src.camp;
                    target.state._puppetRounds = rounds;
                    target.isSummon = true;   // 硬约束：圣火不熄(204:760)/护驾判「真角色」会排除它，不占名额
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