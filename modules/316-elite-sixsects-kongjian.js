// modules/316-elite-sixsects-kongjian.js — 少林精英「空见」：金刚不坏 / 逗你玩
// 预估字节数：约 13.8 KB（14102 字节）
// V1.2.8 | 2026-12-21 首次受伤判定改走 core/225 readAttackSettlement（带调用点抛错，阶段四扩展点收口）

import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { getBattleRng, addMod, refreshMaxHp, emitHpChange } from '../core/214-battle-shared.js';
import { eventBus } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, CAMP_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { pushSkillAnnounce, selfOrFindAlive, requireSkillParams, requireField, emitSkillActivated } from './305-elite-helpers.js';
import { teamOf, enemyTeamOf } from '../core/203-battle-utils.js';
export const VER = 'modules/316-elite-sixsects-kongjian.js V1.2.8';

// 触发监听排在常规 afterDamage 之后（吸血/嗜血/乘风等在 20~35），保证溅射受伤也记进待发队列
const TRIGGER_PRIORITY = 55;
// 待发队列的发送时机：AFTER_ATTACK（整组攻击结算完毕）
const FLUSH_PRIORITY = 60;
// 护罩消费：BEFORE_DAMAGE_APPLY 里排在飞天（SPIDER_IMMUNE=100）之后，飞天接管时不消耗护罩
const CONSUME_PRIORITY = 110;

export function createKongJianComponent() {
    return {
        name: '空见',
        register(eventBus, A, B, log, self) {
            const kj = selfOrFindAlive(self, [...A, ...B], 'isKongJian');
            if (!kj) return;
            const myTeam = teamOf(kj, A, B);

            const skill = requireSkillParams('空见', 'jinGangBuHuai');
            const maxUses = requireField(skill, 'maxUses', '空见.jinGangBuHuai');
            const lowThreshold = requireField(skill, 'lowHpThreshold', '空见.jinGangBuHuai');

            // 首次注册时初始化五个条件标记（battle 级字段，跨回合保留）
            if (!kj.state._kongJianFlags) {
                Object.assign(kj.state, {
                    _kongJianFlags: { opening: false, allyHurt: false, allyDead: false, selfHurt: false, selfLow: false }
                });
            }

            // 施加一个护罩：候选 = 本队存活且无护罩；空见阵亡时不含自己
            function grantOneShield(outLog, tag) {
                const candidates = myTeam.filter(u => u.alive && !u.state._immuneShield);
                if (candidates.length === 0) return false;
                const rng = getBattleRng();
                const pick = candidates[rng.nextInt(0, candidates.length - 1)];
                pick.state._immuneShield = { sourceUid: kj.uid, sourceName: kj.name };
                kj.state._kongJianUsed = (kj.state._kongJianUsed || 0) + 1;
                // 阶段 B（2026-12-13）：护罩「真的挂到目标身上」= 金刚不坏发动完成 → 推一次技能发动（冷谦据此咬）
                if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[发] kongJianShield ${kj.name} → ${pick.name} (used=${kj.state._kongJianUsed})`);
                emitSkillActivated(kj, 'kongJianShield', outLog, { targetUid: pick.uid });
                // 金钟罩反馈：每次成功加持，空见自身防御永久 +1（2026-11-19 用户拍板）
                addMod(kj, 'def', { source: '金刚不坏', value: 1, op: 'add', ttl: 'permanent', group: 'jinGangBuHuai', kind: 'mechanic' });
                if (outLog) {
                    const nth = kj.state._kongJianUpgraded ? '' : `（第 ${kj.state._kongJianUsed}/${maxUses} 次）`;
                    pushSkillAnnounce(outLog, kj, '金刚不坏', `🛡️ 金刚不坏：${kj.name} 为 ${pick.name} 加持护罩${nth}（${tag}），自身防御+1`, { floatText: '🛡️', floatUid: kj.uid, voiceCue: { name: '空见', event: 'shield' } });
                }
                return true;
            }

            function checkUpgrade(outLog) {
                if (kj.state._kongJianUpgraded) return;
                if ((kj.state._kongJianUsed || 0) < maxUses) return;
                kj.state._kongJianUpgraded = true;
                if (outLog) {
                    pushSkillAnnounce(outLog, kj, '逗你玩', `🎭 逗你玩！${kj.name} 金刚不坏神功大成——「只能用五次」是逗你玩的，此后每回合自动加持护罩`, { voiceCue: { name: '空见', event: 'trick' } });
                }
            }

            // 触发一个条件：只入待发队列（已升级 / 已触发过 / 次数用尽 直接返回）
            function trigger(flagKey, outLog, reason) {
                if (kj.state._kongJianUpgraded) return;
                if ((kj.state._kongJianUsed || 0) + (kj.state._kongJianPending || 0) >= maxUses) return;
                if (kj.state._kongJianFlags[flagKey]) return;
                kj.state._kongJianFlags[flagKey] = true;
                kj.state._kongJianPending = (kj.state._kongJianPending || 0) + 1;
                if (outLog) {
                    pushSkillAnnounce(outLog, kj, '金刚不坏', `🛡️ ${reason}：金刚不坏神功发动`, { line: false, floatText: '🔔', floatUid: kj.uid });
                }
            }

            // —— 条件0：开局（直接发出，此时没有攻击在跑） ——
            if (!kj.state._kongJianFlags.opening) {
                kj.state._kongJianFlags.opening = true;
                grantOneShield(log, '开局');
            }

            // —— 条件1/2/4：友方受伤 / 自身首次受伤 / 自身血量≤70% ——
            //   被护罩挡掉的那一击走 IMMUNE 分支，不到 AFTER_DAMAGE_APPLIED / SPLASH_DAMAGED，天然不触发
            function onHurt(outLog, target, dmg, tag) {
                if (!target || !myTeam.includes(target)) return;
                if (!dmg || dmg <= 0) return;
                if (target.uid === kj.uid) {
                    trigger('selfHurt', outLog, `${kj.name} 首次受伤${tag}`);
                    if (kj.alive && kj.hp < kj.maxHp * lowThreshold) {
                        trigger('selfLow', outLog, `${kj.name} 生命降至 ${Math.round(kj.hp / kj.maxHp * 100)}%${tag}`);
                    }
                } else {
                    trigger('allyHurt', outLog, `${target.name} 首次受伤${tag}`);
                }
            }
            eventBus.on(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, TRIGGER_PRIORITY, (data) => {
                // 阶段三（2026-12-21）：数值改读统一结算事实 payload.settlement（core/209），缺了直接抛错
                const settlement = readAttackSettlement(data, '316 空见首次受伤');
                onHurt(data.log, data.target, settlement.dmg, '');
            });
            eventBus.on(SIGNAL_TYPES.SPLASH_DAMAGED, 50, (data) => {
                onHurt(data.log, data.unit, data.dmg, '（溅射）');
            });

            // —— 条件3：友方阵亡（含自己） ——
            eventBus.on(SIGNAL_TYPES.ON_UNIT_DEATH, 30, (data) => {
                if (kj.state._kongJianFlags.allyDead) return;
                const myDead = (data.deadUnits || []).filter(u => myTeam.includes(u));
                if (myDead.length === 0) return;
                kj.state._kongJianFlags.allyDead = true;
                kj.state._kongJianPending = (kj.state._kongJianPending || 0) + 1;
                const selfDead = myDead.some(u => u.uid === kj.uid);
                if (selfDead) {
                    // 自己阵亡：立即发出（组件下一回合不再注册，pending 没人处理）
                    while (kj.state._kongJianPending > 0) {
                        if (!grantOneShield(data.log, `${kj.name} 阵亡`)) break;
                        kj.state._kongJianPending--;
                    }
                    checkUpgrade(data.log);
                } else if (data.log) {
                    pushSkillAnnounce(data.log, kj, '金刚不坏', `🛡️ ${myDead.map(u => u.name).join('、')} 阵亡：金刚不坏神功发动`, { line: false, floatText: '🔔', floatUid: kj.uid });
                }
            });

            // —— 待发队列：AFTER_ATTACK 统一发出 ——
            eventBus.on(SIGNAL_TYPES.AFTER_ATTACK, FLUSH_PRIORITY, (data) => {
                if ((kj.state._kongJianPending || 0) <= 0) return;
                let sent = 0;
                while (kj.state._kongJianPending > 0) {
                    if (!grantOneShield(data.log, '触发')) break;
                    kj.state._kongJianPending--;
                    sent++;
                }
                kj.state._kongJianPending = 0;   // 候选为空：本次作废，不跨轮保留
                if (sent > 0) checkUpgrade(data.log);
            });

            // —— 升级后：每回合开始自动施加 ——
            eventBus.on(SIGNAL_TYPES.ON_ROUND_START, 25, (data) => {
                if (!kj.alive) return;
                if (!kj.state._kongJianUpgraded) return;
                grantOneShield(data.log, '大成');
            });

            // —— 渡人渡己（空见专属海克斯，2026-12-07）：选到那回合补齐护罩 + 即时加成；此后每回合叠加 ——
            //   ① 选到时：按「选到时已给次数」锁存快照（_kongJianSalvationSnapshot），不足 5 次补齐到 5 次；
            //      即时加成 = 旧次数 ×5 防御、同一数字 ×5×2.5 生命上限（一次性，按快照算不随后续次数变）。
            //   ② 此后每回合叠加：已阵亡队友×2 攻击 + 存活队友×1 防御 + 存活敌人×5 生命上限，
            //      全部 ttl:'permanent' + group:'kongJianSalvation'，体检可按 group 逐回合对照。
            //   优先级 26（紧跟 25 的「大成」自动护罩之后）。
            eventBus.on(SIGNAL_TYPES.ON_ROUND_START, 26, (data) => {
                if (!kj.alive) return;
                const team = teamOf(kj, data.A, data.B);
                if (!team || !(team._activeBuffs || []).some(b => b.key === BUFF_TYPES.KONG_JIAN_SALVATION)) return;
                const foeTeam = enemyTeamOf(kj, data.A, data.B);

                // ① 选到那一回合：一次性（补齐护罩 + 即时加成 + 锁存快照），本回合不叠加
                if (!kj.state._kongJianSalvationSnapshot) {
                    // 2026-12-15 老板口径：已发护罩总数只按前 5 次计——逗你玩大成后自动续杯灌的计数不算
                    const usesAtPick = Math.min(kj.state._kongJianUsed || 0, maxUses);
                    kj.state._kongJianSalvationSnapshot = { uses: usesAtPick };
                    let filled = 0;
                    while ((kj.state._kongJianUsed || 0) < maxUses) {
                        if (!grantOneShield(data.log, '渡人渡己补齐')) break;
                        filled++;
                    }
                    if (filled > 0) checkUpgrade(data.log);
                    const defBonus = usesAtPick * 5;
                    const hpBonus = Math.round(usesAtPick * 5 * 2.5);
                    if (defBonus > 0) addMod(kj, 'def', { source: '渡人渡己', value: defBonus, op: 'add', ttl: 'permanent', group: 'kongJianSalvation' , kind: 'growth' });
                    if (hpBonus > 0) {
                        addMod(kj, 'maxHp', { source: '渡人渡己', value: hpBonus, op: 'add', ttl: 'permanent', group: 'kongJianSalvation' , kind: 'growth' });
                        refreshMaxHp(kj, null, '渡人渡己');
                    }
                    emitHpChange(kj);
                    if (data.log) pushSkillAnnounce(data.log, kj, '渡人渡己', `🪷 渡人渡己：选到时已发 ${kj.state._kongJianUsed || 0} 次护罩（按前 ${maxUses} 次计）→ 防御+${defBonus}、生命上限+${hpBonus}，护罩补齐至 ${maxUses} 次`, { floatText: '🪷', floatUid: kj.uid });
                    return;
                }

                // ② 此后每回合叠加（不是刷新）
                const deadAllies = team.filter(u => !u.alive).length;
                const aliveAllies = team.filter(u => u.alive).length;
                const aliveFoes = (foeTeam || []).filter(u => u.alive).length;
                if (deadAllies > 0) addMod(kj, 'atk', { source: '渡人渡己', value: deadAllies * 2, op: 'add', ttl: 'permanent', group: 'kongJianSalvation' , kind: 'growth' });
                if (aliveAllies > 0) addMod(kj, 'def', { source: '渡人渡己', value: aliveAllies, op: 'add', ttl: 'permanent', group: 'kongJianSalvation' , kind: 'growth' });
                if (aliveFoes > 0) {
                    addMod(kj, 'maxHp', { source: '渡人渡己', value: aliveFoes * 5, op: 'add', ttl: 'permanent', group: 'kongJianSalvation' , kind: 'growth' });
                    refreshMaxHp(kj, null, '渡人渡己');
                }
                emitHpChange(kj);
                if (data.log) pushSkillAnnounce(data.log, kj, '渡人渡己', `🪷 渡人渡己：阵亡队友 ${deadAllies}→攻击+${deadAllies * 2}，存活队友 ${aliveAllies}→防御+${aliveAllies}，存活敌人 ${aliveFoes}→生命上限+${aliveFoes * 5}`, { floatText: '🪷', floatUid: kj.uid });
            });

            // —— 护罩消费：正规攻击（排在飞天之后；飞天接管时不消耗护罩） ——
            eventBus.on(SIGNAL_TYPES.BEFORE_DAMAGE_APPLY, CONSUME_PRIORITY, (data) => {
                const t = data.target;
                if (!t || !t.state || !t.state._immuneShield) return;
                if (Array.isArray(data.declarations) && data.declarations.some(d => d.immune)) return;
                if (!data.declarations) data.declarations = [];
                data.declarations.push({ immune: true, absorb: 'shield', reason: '🛡️ 金刚不坏：护罩挡下这一击' });
                t.state._immuneShield = null;
            });
        }
    };
}
