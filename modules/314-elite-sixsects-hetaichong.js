import { isStateLinkAttack } from '../core/218-state-keys.js';
// modules/314-elite-sixsects-hetaichong.js — 六大派精英「何太冲」：两仪连接 / 箭靶标记 / 红血
// 预估字节数：约 20 KB（20500 字节）
// V7.1.3 | 2027-01-01 P0 第三批：两仪双修职业能力改由本模块向 219 注册
// V7.1.2 | 2026-12-30 第十五批：测试锁角色旗/账本迁入 core/248 效果实例并同步测试读数
// V7.1.1 | 2026-12-29 两仪搭档 uid 与双修职业（原 _liangyiPartnerUid/_dualSchools）迁入效果实例 liangyiLink
// V7.1.0 | 2026-12-29 版本日志补登：对齐已抬升的 VER 7.1.0（本轮核心改动为架构迁移/拆分收口）
// V7.0.0 | 2026-12-26 主梁 1：从 legacy registerElite 回合组件迁成 core/247 技能卡 heTaiChong.liangYi
//   （4 个触发器的 when/priority/handler 与旧 subscribeSignal 逐条等价；安装期两仪连接 + 标记计时递减迁到 onInstall，
//    数值/公告/写入窗口零改动；辅助函数改显式传参，不再依赖 register 闭包）。
import { isActed, setStunnedFlag, isPendingDeath } from '../core/218-state-keys.js';
export const VER = 'modules/314-elite-sixsects-hetaichong.js V7.1.3';
import { isHorseUnit } from '../core/232-unit-kind.js';
import { getRoleBonus } from '../core/202-unit.js';
import { addMod, getStat, getBattleRng, refreshMaxHp, swapUnitPositions, moveUnitPosition, emitEvent, applyStatChange } from '../core/214-battle-shared.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { applyRoleBonusMods, switchRoleOnly, pushSkillAnnounce, pushGroupTailAnnounce, findAlive, requireSkillParams, requireField, emitHpChange } from './305-elite-helpers.js';
import { EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, FACT_TYPES, ROLE_TYPES, STATE_CHANGE_TYPES, UNIT_EVENT_TYPES, BUFF_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { teamOf } from '../core/203-battle-utils.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
import { registerCombatSchoolProvider } from '../core/219-mechanic-registry.js';

// ========== 何太冲（六大派·昆仑·远程；「两仪双修」型弱精英） ==========
// 机制① 两仪连接：开局即与一名对系队友（远程连战士、战士连远程）结连（☯）
// 机制② 箭靶标记 🎯：何太冲命中即挂标（3 回合、不叠层）
// 机制③ 红血：血量 ≤40% 触发（每局限一次，行动结束帧判定）

// 连接搭档（存活才算；阵亡 / 未连接 → null，即单人态）
function partnerOf(team, u) {
    const link = u ? getEffectInstance(u, 'liangyiLink') : null;
    return (u && team && link && link.partnerUid != null) ? team.find(p => p.alive && p.uid === link.partnerUid) : null;
}
function addRoleBonus(unit, role, label, pendingGrants) {
    const bonus = applyRoleBonusMods(unit, role, label, 'heTaichongRed');
    if (pendingGrants) pendingGrants.push({ uid: unit.uid, atk: bonus.atk, def: bonus.def, maxHp: bonus.maxHp });
}
function switchRole(unit, role, label, outLog, pendingGrants) {
    addRoleBonus(unit, role, label, pendingGrants);
    switchRoleOnly(unit, role, label, outLog);
}
function soloRedBlood(he, team, u, outLog, pendingGrants) {
    addRoleBonus(u, ROLE_TYPES.WARRIOR, '红血·战士', pendingGrants);
    addRoleBonus(u, ROLE_TYPES.RANGED, '红血·远程', pendingGrants);
    let retreatPos = null;
    for (const mate of team) {
        if (!mate.alive || mate.uid === u.uid || isHorseUnit(mate)) continue;
        if (mate.pos < 1 || mate.pos > 6) continue;
        const back = mate.pos + 3;
        if (!team.some(x => x.alive && x.pos === back)) { retreatPos = back; break; }
    }
    if (retreatPos != null) {
        moveUnitPosition(u, retreatPos, outLog);
        switchRole(u, ROLE_TYPES.RANGED, '红血·转远程', outLog, pendingGrants);
        if (outLog) pushSkillAnnounce(outLog, u, '红血', `🩸 ${u.name} 红血：撤退至 ${retreatPos} 号位、转远程`, { floatText: '🩸', floatUid: u.uid, grants: pendingGrants });
    } else {
        addRoleBonus(u, ROLE_TYPES.WARRIOR, '红血·战士', pendingGrants);
        switchRole(u, ROLE_TYPES.WARRIOR, '红血·转战士', outLog, pendingGrants);
        if (outLog) pushSkillAnnounce(outLog, u, '红血', `🩸 ${u.name} 红血：退无可退、转战士`, { floatText: '🩸', floatUid: u.uid, grants: pendingGrants });
    }
}
function tryRedBlood(he, team, red, redThreshold, subject, outLog) {
    if (!subject || !subject.alive || getEffectInstance(subject, 'redBloodUsed')) return;
    if (subject.hp <= 0 || isPendingDeath(subject)) return;
    if (subject.hp > subject.maxHp * redThreshold) return;
    const pendingGrants = [];
    const partner = partnerOf(team, subject);
    const partnerRed = partner ? (partner.hp <= partner.maxHp * redThreshold) : false;
    addEffectInstance(subject, 'redBloodUsed', { owner: subject.name, label: '红血已触发', rounds: 0 });
    setStunnedFlag(subject, false);
    const hpBefore = Math.floor(subject.hp);
    if (partner && !partnerRed) {
        const myRole = subject.role, hisRole = partner.role;
        const myPos = subject.pos, hisPos = partner.pos;
        addEffectInstance(partner, 'redBloodUsed', { owner: partner.name, label: '红血已触发', rounds: 0 });
        const posSwapped = swapUnitPositions(subject, partner, outLog, { friendlyPull: true });
        switchRole(subject, hisRole, `两仪互换·${hisRole}`, outLog, pendingGrants);
        switchRole(partner, myRole, `两仪互换·${myRole}`, outLog, pendingGrants);

        const totalHp = subject.hp + partner.hp;
        const avgHp = Math.floor(totalHp / 2);
        const targetHp1 = Math.min(subject.maxHp, avgHp);
        const targetHp2 = Math.min(partner.maxHp, avgHp);
        const delta1 = targetHp1 - subject.hp;
        const delta2 = targetHp2 - partner.hp;
        const hpOld1 = subject.hp, hpOld2 = partner.hp;
        if (delta1 !== 0) applyStatChange(subject, 'hp', delta1, null, '两仪血量均摊', false, false);
        if (delta2 !== 0) applyStatChange(partner, 'hp', delta2, null, '两仪血量均摊', false, false);
        if (outLog && (delta1 !== 0 || delta2 !== 0)) {
            pushSkillAnnounce(outLog, subject, '血量均摊',
                `⚖️ 两仪血量均摊：${subject.name} ${fmtNum(hpOld1)} → ${fmtNum(targetHp1)}，${partner.name} ${fmtNum(hpOld2)} → ${fmtNum(targetHp2)}`,
                { floatText: '⚖️', floatUid: subject.uid });
        }

        if (outLog) pushSkillAnnounce(outLog, subject, '两仪互换', posSwapped
            ? `☯ 两仪互换：${subject.name} ⇄ ${partner.name}（互换职业与位置，血量均摊至 ${Math.floor((targetHp1 + targetHp2) / 2)}）`
            : `☯ 两仪互换：${subject.name} ⇄ ${partner.name}（职业已互换，位置被免疫挡下，血量均摊至 ${Math.floor((targetHp1 + targetHp2) / 2)}）`, { floatText: '☯', floatUid: subject.uid, swap: posSwapped ? { aUid: subject.uid, bUid: partner.uid, posA: myPos, posB: hisPos } : null, grants: pendingGrants, voiceCue: { name: '何太冲', event: 'swap' } });

        const swapHealPct = red.swapHealPct != null ? red.swapHealPct : 0.10;
        const swapHealLog = [];
        for (const u of [subject, partner]) {
            if (!u || !u.alive || u.hp >= u.maxHp) continue;
            const heal = Math.floor(u.maxHp * swapHealPct);
            if (heal <= 0) continue;
            const before = u.hp;
            applyStatChange(u, 'hp', heal, null, '两仪互换·回气', false, true);
            const real = u.hp - before;
            if (real > 0) swapHealLog.push(`${u.name} +${fmtNum(real)}`);
        }
        if (outLog && swapHealLog.length) {
            pushSkillAnnounce(outLog, subject, '两仪回气', `🩸 两仪回气：${swapHealLog.join('，')}（各回复 10% 最大生命）`, { floatText: '🩸', floatUid: subject.uid });
        }
    } else if (subject.uid === he.uid) {
        soloRedBlood(he, team, he, outLog, pendingGrants);
    }
    const healed = subject.hp - hpBefore;
    if (healed > 0 && outLog) {
        pushSkillAnnounce(outLog, subject, '红血加血', `🩸 ${subject.name} 红血：生命 +${fmtNum(healed)}（${fmtNum(hpBefore)} → ${fmtNum(hpBefore + healed)}）`, { floatText: `+${fmtNum(healed)}`, floatUid: subject.uid });
    }
}
function redThresholdOf(red) {
    return requireField(red, 'thresholdPct', '何太冲.redBlood') / 100;
}

registerAbilityCard({
    id: 'heTaiChong.liangYi',
    owner: '何太冲',
    label: '两仪双修',
    onInstall(ctx) {
        const he = ctx.holder, log = ctx.log;
        if (!he) return;
        const team = teamOf(he, ctx.A, ctx.B) || ctx.B;
        // ── 机制① 两仪连接（建立一次即绑定，不更换） ──
        const heLink = getEffectInstance(he, 'liangyiLink');
        if (!heLink || heLink.partnerUid == null) {
            const isWarriorSchool = (r) => r === ROLE_TYPES.WARRIOR;
            const isRangedSchool = (r) => r === ROLE_TYPES.RANGED;
            let candidates = [];
            if (isWarriorSchool(he.role)) {
                candidates = team.filter(u => u.alive && u.uid !== he.uid && !isHorseUnit(u) && isRangedSchool(u.role));
            } else if (isRangedSchool(he.role)) {
                candidates = team.filter(u => u.alive && u.uid !== he.uid && !isHorseUnit(u) && isWarriorSchool(u.role));
            }
            if (candidates.length > 0) {
                const partner = candidates[getBattleRng().nextInt(0, candidates.length - 1)];
                const bothSchools = [ROLE_TYPES.WARRIOR, ROLE_TYPES.RANGED];
                addEffectInstance(he, 'liangyiLink', { owner: he.name, label: '两仪连接', partnerUid: partner.uid, dualSchools: bothSchools.slice(), rounds: 0 });
                addEffectInstance(partner, 'liangyiLink', { owner: partner.name, label: '两仪连接', partnerUid: he.uid, dualSchools: bothSchools.slice(), rounds: 0 });
                emitHpChange(he, { _effects: he.state._effects });
                emitHpChange(partner, { _effects: partner.state._effects });
                if (log) pushSkillAnnounce(log, he, '两仪双修', `☯ 两仪连接：${he.name} 与 ${partner.name}`);
            }
        }
        // ── 箭靶标记 🎯 计时：每回合开始递减 ──
        for (const u of [...(ctx.A || []), ...(ctx.B || [])]) {
            const hm = getEffectInstance(u, 'heMark');
            if (hm && hm.rounds > 0) {
                if (hm.rounds - 1 > 0) updateEffectInstance(u, 'heMark', { rounds: hm.rounds - 1 });
                else removeEffectInstance(u, 'heMark');
            }
        }
    },
    triggers: [
        // ── 机制② 箭靶标记（加伤）+ 单人常态两仪独修 ──
        {
            when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
            priority: L.BEFORE_DAMAGE_CALC.HE_TAICHONG_MARK,
            handler(ctx, data) {
                const he = ctx.holder;
                const team = teamOf(he, ctx.A, ctx.B) || ctx.B;
                const mark = requireSkillParams('何太冲', 'targetMark');
                const red = requireSkillParams('何太冲', 'redBlood');
                const unit = data.unit;
                if (!unit || unit.camp !== he.camp) return;
                if (unit.uid === he.uid && !partnerOf(team, he)) {
                    data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: red.soloMult, source: he, label: '两仪独修' });
                }
                const t = data.target;
                const hm = getEffectInstance(t, 'heMark');
                if (!t || !t.state || !(hm && hm.rounds > 0)) return;
                const p = partnerOf(team, he);
                const isCarrier = unit.uid === he.uid || !!(p && unit.uid === p.uid);
                const mult = isCarrier ? mark.carrierMult : mark.allyMult;
                data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: mult, source: he, label: '箭靶标记' });
                if (data.log) pushSkillAnnounce(data.log, he, '箭靶标记', `箭靶标记 ×${mult}`, { line: false, floatText: `🎯×${mult}`, floatUid: unit.uid, voiceCue: { name: '何太冲', event: 'mark' } });
            }
        },
        // ── 机制③ 两仪同心（专属海克斯）：一方出手后搭档追加一击 ──
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.HE_TAICHONG_LINK,
            handler(ctx, data) {
                const he = ctx.holder;
                const team = teamOf(he, ctx.A, ctx.B) || ctx.B;
                const unit = data.unit;
                if (!unit || !he.alive) return;
                const p = partnerOf(team, he);
                if (!p || !p.alive) return;
                if (unit.uid !== he.uid && unit.uid !== p.uid) return;
                const t2 = teamOf(he, data.A, data.B);
                if (!t2 || !(t2._activeBuffs || []).some(b => b.key === BUFF_TYPES.HE_LIANG_YI_LINK)) return;
                if (isStateLinkAttack(unit)) return;
                const partner = unit.uid === he.uid ? p : he;
                if (!partner || !partner.alive) return;
                const t = data.target;
                if (!t || !t.alive) return;
                if (!data.extraRequests) data.extraRequests = [];
                data.extraRequests.push({ unit: partner, targetUid: t.uid, reason: 'liangYiLink', actedMode: 'restore', actedSnapshot: isActed(partner), priority: 41 });
            }
        },
        // ── 机制② 箭靶标记（挂标 / 一次性消耗） ──
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.HE_TAICHONG_MARK,
            handler(ctx, data) {
                const he = ctx.holder;
                const team = teamOf(he, ctx.A, ctx.B) || ctx.B;
                const mark = requireSkillParams('何太冲', 'targetMark');
                const unit = data.unit;
                if (!unit || unit.camp !== he.camp || !he.alive) return;
                const t = data.target;
                if (!t || !t.alive || !t.state) return;
                if (t.camp === he.camp) return;
                const prevHm = getEffectInstance(t, 'heMark');
                const consumed = !!(prevHm && prevHm.rounds > 0);
                if (consumed) removeEffectInstance(t, 'heMark');
                if (consumed && data.group && data.group.data) data.group.data.markBurst = true;
                const partner = partnerOf(team, he);
                const isCarrier = unit.uid === he.uid || (partner && unit.uid === partner.uid);
                if (!isCarrier) return;
                addEffectInstance(t, 'heMark', { owner: '何太冲', label: '箭靶标记', rounds: mark.rounds });
                if (consumed) {
                    if (data.log) pushGroupTailAnnounce(data.group, unit, '箭靶标记', `🎯 ${unit.name} 重新标记 ${t.name}`, { camp: he.camp, voiceCue: { name: '何太冲', event: 'mark' } }, data.log);
                } else if (data.log) {
                    pushGroupTailAnnounce(data.group, unit, '箭靶标记', `🎯 ${unit.name} 标记 ${t.name}`, { camp: he.camp, floatText: '🎯', floatUid: t.uid, voiceCue: { name: '何太冲', event: 'mark' } }, data.log);
                }
            }
        },
        // ── 机制③ 红血触发 ──
        {
            when: SIGNAL_TYPES.ON_UNIT_ACTED,
            priority: L.ON_UNIT_ACTED.HE_TAICHONG_RED_BLOOD,
            handler(ctx, data) {
                const he = ctx.holder;
                const team = teamOf(he, ctx.A, ctx.B) || ctx.B;
                const red = requireSkillParams('何太冲', 'redBlood');
                const redThreshold = redThresholdOf(red);
                const outLog = data.log || ctx.log;
                tryRedBlood(he, team, red, redThreshold, he, outLog);
                const p = partnerOf(team, he);
                if (p) tryRedBlood(he, team, red, redThreshold, p, outLog);
            }
        }
    ]
});

// P0 第三批：两仪连接授予的额外职业能力由本模块向 219 注册，core/246 不点名具体效果实例
registerCombatSchoolProvider('hetaichongLiangyiDualSchools', (u) => {
    const link = u ? getEffectInstance(u, 'liangyiLink') : null;
    return link && Array.isArray(link.dualSchools) ? link.dualSchools : null;
});