// modules/315-elite-sixsects-tangwenliang.js — 六大派精英「唐文亮」（崆峒·标枪弱精英·M104）：七伤拳/回春术/冲刺/同归于尽
// 预估字节数：约 21 KB（21199 字节）
// V8.2.3 | 2026-12-30 P0 核心去角色化：注册七伤计数/回春层数冻结徽章提供器
// V8.2.2 | 2026-12-29 同归于尽找凶手改读 deathKiller.killerUid
// V8.2.1 | 2026-12-29 七伤自损计数（原 _qiShangCount）迁入效果实例 qiShangDamage.count
// V8.2.0 | 2026-12-29 版本日志补登：对齐已抬升的 VER 8.2.0（本轮核心改动为架构迁移/拆分收口）
// V8.1.1 | 2026-12-29 同归于尽反噬：先读凌空当前层数算未命中，再扣 1 层
// V8.0.0 | 2026-12-27 线 A「卡 + 专属舞台」：从 legacy registerElite 回合组件迁成 core/247 技能卡 tangWenLiang.qiShangQuan
//   （8 个触发器的 when/priority/handler 与旧 subscribeSignal 逐条等价；数值/公告/写入窗口零改动；
//    专属冲刺舞台仍由 fact 载荷 dash + fx/616 负责，卡只产机制逻辑与载荷；allowDead 保同归于尽阵亡反噬与旧组件一致）。
export const VER = 'modules/315-elite-sixsects-tangwenliang.js V8.2.3';
import { isHorseUnit } from '../core/232-unit-kind.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
import { registerFrozenBadgeProvider } from '../core/219-mechanic-registry.js';
function addSelfDamageDebt(u, amt) {
    const d = getEffectInstance(u, 'selfDamageDebt');
    if (d) updateEffectInstance(u, 'selfDamageDebt', { amount: (d.amount || 0) + amt });
    else addEffectInstance(u, 'selfDamageDebt', { owner: u.name, label: '伤己累计', rounds: 0, amount: amt });
}

import { getRoleBonus } from '../core/202-unit.js';
import { addMod, applyStatChange, emitEvent, getBattleRng, getStat, moveUnitPosition, refreshMaxHp, recordHpAudit, previewHeal, grantTimedShield } from '../core/214-battle-shared.js';
import { computeBuffStats } from '../core/204-buff-system.js';
import { computeDodgeChance, snapshotUnitForFact } from '../core/211-battle-attack-steps.js';
import { getMissBreakdown, makeFXSnapshot, isAirborne, resolveTargetRelation, teamOf } from '../core/203-battle-utils.js';
import { isCCImmune, setActed, isPendingDeath } from '../core/218-state-keys.js';
import { flushBattleEvents, fmtHp, fmtNum } from '../infra/102-core-utils.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { applyRoleBonusMods, switchRoleOnly, pushSkillAnnounce, findAlive, requireSkillParams, addHuiChunStack, tickHuiChun } from './305-elite-helpers.js';
import { EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, FACT_TYPES, CAMP_TYPES, ROLE_TYPES, STATE_CHANGE_TYPES, UNIT_EVENT_TYPES, DAMAGE_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { PUSH_PATH, forceInsert, forceInsertAnyColumn, findAllyDashLanding } from './375-tangwenliang-position.js';
import { registerAbilityCard } from '../core/247-ability-context.js';

// 职业加成（冲刺转战士用，与何太冲红血同款口径：addMod 词条 + refreshMaxHp 同步）
function addRoleBonus(unit, role, label) {
    return applyRoleBonusMods(unit, role, label, 'twDash');
}
// 换职业 + 广播（HP_CHANGE 让 UI 重画攻防，ROLE_CHANGED 走 59 状态变更通道）
function switchRole(unit, role, label, outLog) {
    switchRoleOnly(unit, role, label, outLog);
}
// 落地：moved 已是「末端→前端」顺序，正序调用不会撞格
function applyMoves(moves, log) {
    for (const m of moves) moveUnitPosition(m.unit, m.to, log);
}
// 冲刺存活判据（所有冲刺入口共用）
function dashBlocked(tw, declarations) {
    if (!tw.alive || tw.hp <= 0 || isPendingDeath(tw)) return true;
    if (!Array.isArray(declarations)) return false;
    return declarations.some(d => d && d.type === EFFECT_TYPES.EXECUTE && d.target === tw);
}
// ③ 冲刺·七伤齐发
function doDash(tw, A, B, dash, hc, target, outLog) {
    if (dashBlocked(tw)) return;
    const frontPos = ((target.pos - 1) % 3) + 1;
    const twFromPos = tw.pos;
    const targetFromPos = target.pos;
    const allyTeam = teamOf(target, A, B);
    const enemyTeam = teamOf(tw, A, B);
    let allyRes = { ok: true, moved: [] };
    let enemyRes;
    if (target.camp === tw.camp) {
        const land = findAllyDashLanding(enemyTeam, target, tw, tw.uid);
        if (land) {
            const moved = [];
            if (land.mateTo !== target.pos) moved.push({ unit: target, from: target.pos, to: land.mateTo });
            if (land.twTo !== tw.pos) moved.push({ unit: tw, from: tw.pos, to: land.twTo, isDash: true });
            enemyRes = { ok: true, moved };
        } else {
            enemyRes = { ok: true, moved: [] };
        }
    } else {
        allyRes = target.pos > 3 ? forceInsertAnyColumn(allyTeam, target, frontPos) : { ok: true, moved: [] };
        enemyRes = forceInsertAnyColumn(enemyTeam, tw, frontPos);
    }
    if (enemyRes.ok) applyMoves(enemyRes.moved, outLog);
    if (allyRes.ok) applyMoves(allyRes.moved, outLog);

    const targetHpBefore = target.hp;
    const toFoe = Math.max(0, Math.min(Math.round(target.hp * dash.dmgRatio), Math.floor(target.hp) - 1));
    if (toFoe > 0) applyStatChange(target, 'hp', -toFoe, tw, '冲刺·七伤齐发');
    const targetHpAfter = target.hp;
    const twHpBefore = tw.hp;
    const toSelf = Math.max(0, Math.min(Math.round(tw.hp * dash.selfDmgRatio), Math.floor(tw.hp) - 1));
    if (toSelf > 0) { applyStatChange(tw, 'hp', -toSelf, null, '冲刺·七伤齐发自损', false, true, false, false, DAMAGE_TYPES.SELF); addSelfDamageDebt(tw, toSelf); }
    const twHpAfter = tw.hp;

    addRoleBonus(tw, ROLE_TYPES.WARRIOR, '冲刺·转战士');
    const rb = getRoleBonus(ROLE_TYPES.WARRIOR);
    if (outLog) outLog.push({ factType: FACT_TYPES.TW_DASH_APPLY, data: { unitName: tw.name, unitUid: tw.uid, camp: tw.camp, atk: rb.atk, def: rb.def, maxHp: rb.maxHp } });
    switchRole(tw, ROLE_TYPES.WARRIOR, '冲刺·转战士', outLog);
    tw.state._isDashStrikeFx = true; // 标记本击跳过物理攻击动画
    if (outLog) {
        const moves = [...(enemyRes.ok ? enemyRes.moved : []), ...(allyRes.ok ? allyRes.moved : [])]
            .map(m => ({ uid: m.unit.uid, camp: m.unit.camp, from: m.from, to: m.to, isDash: !!m.isDash }));
        const blockText = (res) => {
            if (res.reason === 'full') return '无空位';
            if (res.reason === 'all-blocked') return '全部列被免疫/飞天/布袋挡下、整侧不动';
            const b = res.blocked;
            return `被 ${b.name}${isAirborne(b) ? '（飞天/附身）' : '免疫/布袋'} 挡下、整侧不动`;
        };
        const listText = (res) => res.moved.map(m => `${m.unit.name} ${m.from}→${m.to}`).join('、');
        const enemyText = enemyRes.ok
            ? (listText(enemyRes) || '唐文亮原地未动')
            : `唐文亮无法落位（${blockText(enemyRes)}）`;
        const allyText = targetFromPos > 3
            ? (allyRes.ok ? (listText(allyRes) || `${target.name} 原地未动`) : `目标侧${blockText(allyRes)}`)
            : `${target.name} 已在前排`;
        pushSkillAnnounce(outLog, tw, '冲刺·七伤齐发', `⚡ 唐文亮冲刺·七伤齐发：${enemyText}；${allyText}。双方各受当前生命 ${Math.round(dash.dmgRatio * 100)}% 真伤（目标 -${toFoe} / 自身 -${toSelf}），转近战战士`,
            { floatText: `⚡-${toFoe}`, floatUid: target.uid, voiceCue: { name: '唐文亮', event: 'dash' },
              grants: [{ uid: tw.uid, atk: rb.atk, def: rb.def, maxHp: rb.maxHp }],
              needsSeparator: true,
              dash: { fromUid: tw.uid, fromPos: twFromPos, toPos: tw.pos, fromCamp: tw.camp,
                      targetUid: target.uid, targetFromPos, targetToPos: target.pos, targetCamp: target.camp,
                      moves,
                      hits: [
                          toFoe > 0 ? { uid: target.uid, dmg: toFoe, hpBefore: targetHpBefore, hpAfter: targetHpAfter } : null,
                          toSelf > 0 ? { uid: tw.uid, dmg: toSelf, hpBefore: twHpBefore, hpAfter: twHpAfter } : null
                      ].filter(Boolean) } });
        addHuiChunStack(tw, hc.rounds, outLog);
    }
}

registerAbilityCard({
    id: 'tangWenLiang.qiShangQuan',
    owner: '唐文亮',
    label: '七伤拳',
    allowDead: true,
    triggers: [
        // 出手计数 + 冲刺触发 + 回春术叠层（选敌完成、命中/闪避判定之前）
        {
            when: SIGNAL_TYPES.AFTER_SELECT_TARGET,
            priority: 12,
            handler(ctx, data) {
                const tw = ctx.holder, A = ctx.A, B = ctx.B;
                if (data.unit !== tw || !tw.alive) return;
                if (dashBlocked(tw)) return;
                const qi = requireSkillParams('唐文亮', 'qiShangQuan');
                const hc = requireSkillParams('唐文亮', 'huiChunShu');
                const dash = requireSkillParams('唐文亮', 'chongCi');
                const qiPrev = getEffectInstance(tw, 'qiShangDamage');
                const n = ((qiPrev && qiPrev.count) || 0) + 1;
                addEffectInstance(tw, 'qiShangDamage', { owner: tw.name, label: '七伤自损', count: n, rounds: 0 });
                const idx = ((n - 1) % dash.cycle) + 1;
                if (idx === dash.cycle && data.target) {
                    doDash(tw, A, B, dash, hc, data.target, data.log);
                } else if (getBattleRng().nextInt(1, 100) <= Math.round(hc.chance * 100)) {
                    addHuiChunStack(tw, hc.rounds, data.log);
                }
            }
        },
        // ① 七伤拳：出手前自损 + 本次伤害倍率
        {
            when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
            priority: L.BEFORE_DAMAGE_CALC.QISHANG,
            handler(ctx, data) {
                const tw = ctx.holder;
                if (data.unit !== tw || !tw.alive) return;
                if (isPendingDeath(tw)) return;
                const qi = requireSkillParams('唐文亮', 'qiShangQuan');
                const dash = requireSkillParams('唐文亮', 'chongCi');
                const lowHp = tw.hp < tw.maxHp * qi.lowHpThreshold;
                const mult = 1 + qi.dmgBonus + (lowHp ? qi.lowHpExtra : 0);
                data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: mult, source: tw, label: lowHp ? '七伤拳·临危' : '七伤拳' });
                const want = Math.max(qi.minSelfDmg, Math.round(tw.maxHp * qi.selfHpPct));
                const real = Math.min(want, Math.max(0, Math.floor(tw.hp) - 1));
                Object.assign(tw.state, { _qiShangDmg: 0, _qiShangNote: null, _qiShangBanner: null });
                let idxInCycle = 0;
                if (real > 0) {
                    applyStatChange(tw, 'hp', -real, null, '七伤拳自损', false, true, false, false, DAMAGE_TYPES.SELF);
                    addSelfDamageDebt(tw, real);
                    idxInCycle = ((((getEffectInstance(tw, 'qiShangDamage') || { count: 0 }).count) - 1) % dash.cycle) + 1;
                    tw.state._qiShangDmg = real;
                }
                tw.state._qiShangNote = `👊 唐文亮七伤拳：自损 ${fmtNum(real)} 点生命${real <= 0 ? '（残血保命，已无可损）' : (idxInCycle > 0 ? `（伤己 ${idxInCycle}/${dash.cycle}）` : '')}，本次伤害 ×${mult.toFixed(2)}${(lowHp && qi.lowHpExtra > 0) ? '（临危加成）' : ''}`;
                tw.state._qiShangBanner = idxInCycle === dash.cycle ? '💢 七伤齐发！' : null;
            }
        },
        // 被攻击推进七伤：每次被命中必涨 1 次计数；满 cycle → 冲刺 + 赠送一次攻击
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: 60,
            handler(ctx, data) {
                const tw = ctx.holder, A = ctx.A, B = ctx.B;
                if (data.target !== tw || !tw.alive) return;
                if (dashBlocked(tw, data.declarations)) return;
                const attacker = data.unit;
                if (!attacker || !attacker.alive || attacker === tw) return;
                const qi = requireSkillParams('唐文亮', 'qiShangQuan');
                const hc = requireSkillParams('唐文亮', 'huiChunShu');
                const dash = requireSkillParams('唐文亮', 'chongCi');
                const qiPrev = getEffectInstance(tw, 'qiShangDamage');
                const n = ((qiPrev && qiPrev.count) || 0) + 1;
                addEffectInstance(tw, 'qiShangDamage', { owner: tw.name, label: '七伤自损', count: n, rounds: 0 });
                const want = Math.max(qi.minSelfDmg, Math.round(tw.maxHp * qi.selfHpPct));
                const real = Math.min(want, Math.max(0, Math.floor(tw.hp) - 1));
                if (real > 0) {
                    applyStatChange(tw, 'hp', -real, null, '七伤拳自损', false, true, false, false, DAMAGE_TYPES.SELF);
                    addSelfDamageDebt(tw, real);
                }
                pushSkillAnnounce(data.log, tw, '七伤拳',
                    `👊 唐文亮七伤拳（被击）：自损 ${real} 点（伤己 ${((n - 1) % dash.cycle) + 1}/${dash.cycle}）`,
                    { floatText: `💥-${real}`, floatUid: tw.uid });

                if (((n - 1) % dash.cycle) + 1 === dash.cycle) {
                    doDash(tw, A, B, dash, hc, attacker, data.log);
                    setActed(tw, true);
                    if (!data.extraRequests) data.extraRequests = [];
                    data.extraRequests.push({
                        unit: tw,
                        targetUid: attacker.alive ? attacker.uid : null,
                        reason: 'dashStrike',
                        priority: 13,
                        infoText: `<span class="gold">⚡ ${tw.name} 被打急了眼，趁势反手一拳！</span>`
                    });
                    return;
                }
                if (getBattleRng().nextInt(1, 100) <= Math.round(hc.chance * 100)) {
                    addHuiChunStack(tw, hc.rounds, data.log);
                }
            }
        },
        // ①-b 攻击组内演出把手：把本击的报幕文本/横幅/自损量搬进本击攻击组
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: 55,
            handler(ctx, data) {
                const tw = ctx.holder;
                if (data.unit !== tw) return;
                const selfDmg = tw.state._qiShangDmg;
                const note = tw.state._qiShangNote;
                const banner = tw.state._qiShangBanner;
                Object.assign(tw.state, { _qiShangDmg: 0, _qiShangNote: null, _qiShangBanner: null });
                const gd = data.group && data.group.data;
                if (!gd) return;
                if (note && Array.isArray(gd.entries)) gd.entries.unshift({ type: 'info', text: note });
                if (selfDmg > 0) gd.qiShangSelfDmg = selfDmg;
                if (banner) gd.qiShangBanner = banner;
            }
        },
        // ② 回春术：回合开始清 tick 标记与一次性冲刺动画标记
        {
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: 33,
            handler(ctx) {
                const tw = ctx.holder;
                if (!tw.alive) return;
                tw.state._hcTickedThisTurn = false;
                tw.state._isDashStrikeFx = false;
            }
        },
        // ⑤ 伤己养众（专属海克斯）：回合开始把上回合自损总量转成全队等量护盾（限时 1 回合）
        {
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: 34,
            handler(ctx, data) {
                const tw = ctx.holder;
                if (!tw.alive) return;
                const team = teamOf(tw, data.A, data.B);
                if (!team || !(team._activeBuffs || []).some(b => b.key === BUFF_TYPES.TANG_SELF_DAMAGE_SHIELD)) return;
                const debtInst = getEffectInstance(tw, 'selfDamageDebt');
                const amt = Math.floor((debtInst && debtInst.amount) || 0);
                if (debtInst) removeEffectInstance(tw, 'selfDamageDebt');
                if (amt <= 0) return;
                for (const u of team.filter(x => x.alive)) grantTimedShield(u, amt, 1);
                if (data.log) pushSkillAnnounce(data.log, tw, '伤己养众', `💉 伤己养众：${tw.name} 上回合自损 ${amt} 点，化为全队护盾 ${amt} 点（1 回合）`, { floatText: '💉', floatUid: tw.uid });
            }
        },
        // ③ 行动完 tick：本回合行动结束触发回春回血
        {
            when: SIGNAL_TYPES.ON_UNIT_ACTED,
            priority: 55,
            handler(ctx, data) {
                const tw = ctx.holder;
                if (data.unit !== tw || !tw.alive) return;
                if (isPendingDeath(tw)) return;
                if (tw.state._hcTickedThisTurn) return;
                const hcInst = getEffectInstance(tw, 'huiChun');
                if (!hcInst || !Array.isArray(hcInst.stacks) || hcInst.stacks.length === 0) return;
                const hc = requireSkillParams('唐文亮', 'huiChunShu');
                tickHuiChun(tw, hc, data.log);
                tw.state._hcTickedThisTurn = true;
            }
        },
        // ④ 同归于尽：阵亡时反噬击杀者
        {
            when: SIGNAL_TYPES.ON_UNIT_DEATH,
            priority: L.ON_UNIT_DEATH.TONG_GUI,
            handler(ctx, data) {
                const dead = ctx.holder;
                if (!dead || !(data.deadUnits || []).includes(dead)) return;
                const tong = requireSkillParams('唐文亮', 'tongGuiYuJin');
                const allies = [...(data.allySide || []), ...(data.enemySide || [])];
                const deadOnA = resolveTargetRelation(dead, data.allySide || []) !== 'enemy';
                const valid = v => v && v.alive && !isPendingDeath(v) && !isHorseUnit(v) && v.camp !== dead.camp;
                let victim = allies.find(u => u.uid === (getEffectInstance(dead, 'deathKiller') || {}).killerUid && valid(u)) || null;
                if (!victim) {
                    const pool = (deadOnA ? data.enemySide : data.allySide) || [];
                    const candidates = pool.filter(valid);
                    if (!candidates.length) return;
                    victim = candidates[getBattleRng().nextInt(0, candidates.length - 1)];
                }
                const deadSide = deadOnA ? data.allySide : data.enemySide;
                const victimSide = resolveTargetRelation(victim, data.allySide || []) !== 'enemy' ? data.allySide : data.enemySide;
                const rng = getBattleRng();
                const missChance = getMissBreakdown(dead, deadSide, victimSide, victim).total;
                const flyerInst = getEffectInstance(victim, 'energyFlyer');
                if (flyerInst && flyerInst.charges > 0) {
                    if (flyerInst.charges - 1 > 0) updateEffectInstance(victim, 'energyFlyer', { charges: flyerInst.charges - 1 });
                    else removeEffectInstance(victim, 'energyFlyer');
                }
                if (missChance > 0 && rng.nextInt(1, 100) <= missChance) {
                    if (data.log) pushSkillAnnounce(data.log, dead, '同归于尽', `💥 唐文亮·同归于尽：阵亡反噬 ${victim.name} → 打空了`, { floatText: '💥', floatUid: dead.uid });
                    return;
                }
                const defenderStats = computeBuffStats(victim, victimSide && victimSide._activeBuffs, victimSide);
                const dodgeChance = computeDodgeChance(victim, dead, defenderStats);
                if (dodgeChance > 0 && rng.nextInt(1, 100) <= dodgeChance * 100) {
                    if (data.log) pushSkillAnnounce(data.log, dead, '同归于尽', `💥 唐文亮·同归于尽：阵亡反噬 ${victim.name} → 被闪避了`, { floatText: '💥', floatUid: dead.uid });
                    return;
                }
                const want = Math.max(1, Math.round(victim.maxHp * tong.reflectRatio));
                applyStatChange(victim, 'hp', -want, dead, '同归于尽');
                if (data.log) pushSkillAnnounce(data.log, dead, '同归于尽', `💥 唐文亮同归于尽：反噬击杀者 ${victim.name}，扣 ${want} 点生命`, { floatText: `💥-${want}`, floatUid: victim.uid, voiceCue: { name: '唐文亮', event: 'death' } });
            }
        }
    ]
});

registerFrozenBadgeProvider('tangWenliangBadges', (u) => ({
    qiShangCount: (getEffectInstance(u, 'qiShangDamage') || { count: 0 }).count,
    hasHcStacks: !!(u.state && getEffectInstance(u, 'huiChun') && getEffectInstance(u, 'huiChun').stacks.length > 0)
}));
