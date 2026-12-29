import { getStatePermanentBuffs } from '../core/218-state-keys.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
// modules/352-hex-hooks-registry.js — 海克斯 219 注册面（团队加成/效果安装器/回合钩子/选人/窗口/属性钩子），从 modules/331 拆出
// 预估字节数：约 12.2 KB（12521 字节）
// V1.1.3 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.1.3（本轮核心改动为架构迁移/拆分收口）
// V1.1.0 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V1.1.0，此前漏写日志行；本次仅补日志、逻辑零改）
// V1.0.1 | 2026-12-23 351 拆分后改从 355/356/357 直接导入
// V1.0.0 | 2026-12-23 从 modules/331-custom-effects.js 拆出：所有 219 注册调用集中于此
import { isActed, setActed } from '../core/218-state-keys.js';
export const VER = 'modules/352-hex-hooks-registry.js V1.1.3';
import { hasHeroFlag } from '../core/202-unit.js';

const HEX = createLifecycleRegistrar();
import { isHorseUnit } from '../core/232-unit-kind.js';

import { eventBus, subscribeSignal } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, BUFF_TYPES, ROLE_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { hasBuff, hasBrotherPermanent, isBrotherHerselfWithPermanent, enemyTeamOf, isTeamHexExcluded } from '../core/203-battle-utils.js';
import { applyMindControl_Normal, applyMindControl_Sister, applyCloudBodyDodge_Normal, applyCloudBodyDodge_Sister, applyCloudBodyDodge_Brother } from './358-hex-effect-impls.js';
import { query, getBattleRng, isSisterHexEnhanced } from '../core/214-battle-shared.js';
import { isHolyFlameEnhanced } from '../core/208-registry-elite.js';
import { createLifecycleRegistrar } from '../core/219-mechanic-registry.js';
import { registerBloodthirst, registerHotBlood, registerLastStandLeech, registerWindAssault, registerMeteorShower, registerMindControl, registerWeiExclusive, registerChengKunSummon } from './350-single-buff-effects.js';
import { applyHolyFlameBonus, applyFortifyBonus, applySoulDrain, preparePermanentSoulDrain, applyCarryBonus, applyLastStandBonus, applyUnityBonus } from './355-team-hex-bonuses.js';
import { setLastStandTeams, drainLastStandFacts, registerLastStand, onUnitDeathFlyerRegen } from './356-last-stand.js';
import { registerHolyFire } from './357-holy-fire-revive.js';
import { spawnCarryEagle, spawnUnityRecruits, spawnBrotherPermanentUnityRecruit, spawnZhangRescueIfNeeded, spawnXieXunBetrayIfNeeded } from './353-team-hex-summons.js';

// ═══════════════════════════════════════════════════════════════
// 海克斯执行器注册面（219）：本文件是具体机制的归属地；core/204 只留装配/查询/摘要。
// ═══════════════════════════════════════════════════════════════
// 团队回合加成（顺序：圣火令 → 严阵以待 → carry → 背水一战 → 众志成城）
HEX.teamRoundBuff(BUFF_TYPES.HOLY_FLAME, (u, team, buffs, env) => applyHolyFlameBonus(u, buffs, { hasSister: env.hasSister, log: env.log }));
HEX.teamRoundBuff(BUFF_TYPES.FORTIFY, (u, team, buffs) => applyFortifyBonus(u, buffs, team));
HEX.teamRoundBuff(BUFF_TYPES.CARRY, (u, team, buffs, env) => applyCarryBonus(u, team, env.state, env.log));
HEX.teamRoundBuff(BUFF_TYPES.LAST_STAND, (u, team, buffs, env) => applyLastStandBonus(u, team, buffs, env.log));
HEX.teamRoundBuff(BUFF_TYPES.UNITY, (u, team, buffs, env) => applyUnityBonus(u, team, buffs, env.log));

// 声明化 buff 效果安装器
HEX.buffEffect('bloodthirstLeech', registerBloodthirst);
HEX.buffEffect('hotBloodHeal', registerHotBlood);
HEX.buffEffect('windAssaultSplash', registerWindAssault);
HEX.buffEffect('meteorShowerMain', registerMeteorShower);
HEX.buffEffect('mindControlSwap', registerMindControl);
HEX.buffEffect('holyFireRevive', registerHolyFire);
HEX.buffEffect('lastStandLeech', registerLastStandLeech);
HEX.buffEffect('lastStandTrigger', registerLastStand);
HEX.buffEffect('weiExclusive', registerWeiExclusive);
HEX.buffEffect('chengKunSummon', registerChengKunSummon);

// 回合生命周期钩子（core/210 只遍历，不点名具体海克斯）
HEX.spawn('carryEagle', ({ A, B, log }) => { spawnCarryEagle(A, log, CAMP_TYPES.ALLY); spawnCarryEagle(B, log, CAMP_TYPES.ENEMY); });
HEX.spawn('unityRecruits', ({ A, B, log }) => { spawnUnityRecruits(A, log, CAMP_TYPES.ALLY); spawnUnityRecruits(B, log, CAMP_TYPES.ENEMY); });
HEX.spawn('brotherUnity', ({ A, B, log }) => { spawnBrotherPermanentUnityRecruit(A, log, CAMP_TYPES.ALLY); spawnBrotherPermanentUnityRecruit(B, log, CAMP_TYPES.ENEMY); });
HEX.spawn('zhangRescue', ({ A, B, log }) => { spawnZhangRescueIfNeeded(A, log, CAMP_TYPES.ALLY); spawnZhangRescueIfNeeded(B, log, CAMP_TYPES.ENEMY); });
HEX.spawn('xieXunBetray', ({ A, B, log }) => { spawnXieXunBetrayIfNeeded(A, log); spawnXieXunBetrayIfNeeded(B, log); });

HEX.install('lastStandTeams', ({ A, B }) => setLastStandTeams(A, B));
HEX.install('flyerRegen', ({ eventBus: bus, A, B }) => { subscribeSignal(bus, SIGNAL_TYPES.ON_UNIT_DEATH, 30, (data) => { onUnitDeathFlyerRegen(data, A, B, data.log); }); });

HEX.prep('permanentSoulDrain', ({ A, B, rng }) => {
    A.forEach(u => { const sd = getEffectInstance(u, 'soulDrain'); if (sd && sd.rounds > 0) updateEffectInstance(u, 'soulDrain', { rounds: sd.rounds - 1 }); });
    B.forEach(u => { const sd = getEffectInstance(u, 'soulDrain'); if (sd && sd.rounds > 0) updateEffectInstance(u, 'soulDrain', { rounds: sd.rounds - 1 }); });
    preparePermanentSoulDrain(A, B, { rng });
    preparePermanentSoulDrain(B, A, { rng });
});

HEX.teamPrep('soulDrainAndCloudBody', (team, enemy, buffs, enemyBuffs, env) => {
    env.hasSister = env.isAlly ? isHolyFlameEnhanced(team) : false;
    // 摄魂：普通版上限 4 人（不足 4 人全员生效）；姊强化版影响敌方所有人
    const hasTeamSoulDrain = hasBuff(enemyBuffs, BUFF_TYPES.SOUL_DRAIN);
    const hasSisterSoulDrain = hasTeamSoulDrain && isSisterHexEnhanced(enemy);
    let soulDrainTargets = null;
    if (hasTeamSoulDrain) {
        const aliveTeam = team.filter(u => u.alive && !isHorseUnit(u));
        if (hasSisterSoulDrain) {
            soulDrainTargets = new Set(aliveTeam.map(u => u.uid));
        } else {
            const count = Math.min(4, aliveTeam.length);
            const shuffled = [...aliveTeam];
            const rng = getBattleRng();
            for (let i = shuffled.length - 1; i > 0; i--) {
                const j = rng.nextInt(0, i);
                [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
            }
            soulDrainTargets = new Set(shuffled.slice(0, count).map(u => u.uid));
        }
    }
    env.soulDrainTargets = soulDrainTargets;

    // 流云身法：团队版每回合随机少一人享受加成；姊强化 noSkip 时全员都不跳过
    if (hasBuff(buffs, BUFF_TYPES.CLOUD_BODY)) {
        const cloudEnh = query('xiaoHexEnhance', team, buffs, BUFF_TYPES.CLOUD_BODY);
        const aliveCloudTeam = team.filter(u => u.alive);
        if (cloudEnh && cloudEnh.noSkip) {
            aliveCloudTeam.forEach(u => { u.state._cloudBodySkip = false; });
        } else if (aliveCloudTeam.length > 1) {
            const rng = getBattleRng();
            const skipIdx = rng.nextInt(0, aliveCloudTeam.length - 1);
            aliveCloudTeam.forEach((u, idx) => { u.state._cloudBodySkip = (idx === skipIdx); });
        } else if (aliveCloudTeam.length === 1) {
            aliveCloudTeam[0].state._cloudBodySkip = false;
        }
    } else {
        team.forEach(u => { u.state._cloudBodySkip = false; });
    }
    // 妹背水后不吃团队海克斯：云身跳过强制置真（姊强化 noSkip 也不豁免）
    team.forEach(u => { if (isTeamHexExcluded(u)) u.state._cloudBodySkip = true; });
});

HEX.teamDebuff('soulDrain', (unit, team, enemy, buffs, enemyBuffs, env) => {
    const hasTeam = hasBuff(enemyBuffs, BUFF_TYPES.SOUL_DRAIN);
    if (!hasTeam || (env.soulDrainTargets && env.soulDrainTargets.has(unit.uid))) {
        applySoulDrain(unit, enemyBuffs, { log: env.log, casterAlive: env.casterAlive, targetAlive: env.targetAlive, round: env.round, casterSide: enemy });
    }
});

HEX.factDrain('lastStandFacts', (log) => drainLastStandFacts(log));

// 回合生命周期补充钩子（210 不再点名具体海克斯）
HEX.afterPass('endlessBreathMindControl', ({ unit, currentTeam, A, B, log }) => {
    if (!unit.endlessBreath) return;
    const ebEnemySide = enemyTeamOf(unit, A, B);
    const ebBuffs = currentTeam._activeBuffs || [];
    if (!hasBuff(ebBuffs, BUFF_TYPES.MIND_CONTROL)) return;
    if (isSisterHexEnhanced(currentTeam)) applyMindControl_Sister(unit, currentTeam, ebEnemySide, log);
    else applyMindControl_Normal(unit, currentTeam, ebEnemySide, log);
});


HEX.meleeBlock('doubleStrikeAndBloodthirst', (u, team, ctx) => {
    const myHostUids = ctx.doubleStrikeUids;
    if (Array.isArray(myHostUids) && myHostUids.includes(u.uid)) return true;
    if (u.state && getStatePermanentBuffs(u) && getStatePermanentBuffs(u).some(b => b.key === BUFF_TYPES.DOUBLE_STRIKE)) return true;
    if (u.role !== ROLE_TYPES.WARRIOR) return false;
    const teamBuffs = team._activeBuffs || [];
    return hasBuff(teamBuffs, BUFF_TYPES.BLOODTHIRST) || hasBrotherPermanent(team, BUFF_TYPES.BLOODTHIRST);
});

HEX.doubleStrike('doubleStrike', ({ A, B, ctx }) => {
    let unitUids = [];
    let enemyUids = [];
    if (hasBuff(A._activeBuffs, BUFF_TYPES.DOUBLE_STRIKE)) {
        const candidates = A.filter(u => u.alive && !isHorseUnit(u) && !isTeamHexExcluded(u));
        if (candidates.length > 0) {
            const i1 = ctx.rng.nextInt(0, candidates.length - 1);
            const i2 = ctx.rng.nextInt(0, candidates.length - 1);
            const first = candidates[i1];
            unitUids.push(first.uid);
            for (let k = 0; k < candidates.length; k++) {
                const cand = candidates[(i2 + k) % candidates.length];
                if (cand.uid !== first.uid) { unitUids.push(cand.uid); break; }
            }
        }
    }
    if (hasBuff(B._activeBuffs, BUFF_TYPES.DOUBLE_STRIKE)) {
        const candidates = B.filter(u => u.alive && !isHorseUnit(u));
        if (candidates.length > 0) {
            const i1 = ctx.rng.nextInt(0, candidates.length - 1);
            const i2 = ctx.rng.nextInt(0, candidates.length - 1);
            const first = candidates[i1];
            enemyUids.push(first.uid);
            for (let k = 0; k < candidates.length; k++) {
                const cand = candidates[(i2 + k) % candidates.length];
                if (cand.uid !== first.uid) { enemyUids.push(cand.uid); break; }
            }
        }
    }
    return { unitUids, enemyUids };
});

HEX.preAction('zhangDestiny', (unit, allySide, enemySide, A) => {
    if (hasHeroFlag(unit, 'isZhang') && unit.camp === CAMP_TYPES.ALLY && hasBuff(A._activeBuffs, BUFF_TYPES.ZHANG_DESTINY)) {
        return { zhangTargetPickerWindow: { zhangUid: unit.uid } };
    }
    return null;
});

HEX.postAction('yangxiaoToken', (unit, allySide) => {
    const tok = getEffectInstance(unit, 'yangxiaoToken');
    if (!(hasHeroFlag(unit, 'isYangXiao') && tok && (tok.count || 0) > 0
        && (allySide._activeBuffs || []).some(b => b && b.key === BUFF_TYPES.YANGXIAO_TOKEN))) return null;
    return {
        stepPayload: { yangxiaoTokenWindow: { yangxiaoUid: unit.uid } },
        after: (u, side) => {
            const tid = u.state._tokenTargetUid;
            if (u.state) delete u.state._tokenTargetUid;
            const mate = tid ? side.find(x => x && x.uid === tid && x.alive) : null;
            if (mate) {
                const nextTok = Math.max(0, (tok.count || 0) - 1);
                if (nextTok > 0) updateEffectInstance(u, 'yangxiaoToken', { count: nextTok });
                else removeEffectInstance(u, 'yangxiaoToken');
                if (isActed(mate)) setActed(mate, false);
                else {
                    const eaInst = getEffectInstance(mate, 'extraAction');
                    if (eaInst) updateEffectInstance(mate, 'extraAction', { charges: (eaInst.charges || 0) + 1 });
                    else addEffectInstance(mate, 'extraAction', { owner: u.name, label: '左使令牌', rounds: 0, charges: 1 });
                }
            }
        }
    };
});

HEX.buffStat('cloudBodyDodge', (unit, activeBuffs, allyTeam) => {
    if (isTeamHexExcluded(unit)) return null;
    let dodgeBonus = 0;
    if (hasBuff(activeBuffs, BUFF_TYPES.CLOUD_BODY) && !unit.state._cloudBodySkip) {
        if (allyTeam && isSisterHexEnhanced(allyTeam)) dodgeBonus = applyCloudBodyDodge_Sister();
        else dodgeBonus = applyCloudBodyDodge_Normal();
    } else if (isBrotherHerselfWithPermanent(unit, BUFF_TYPES.CLOUD_BODY)) {
        dodgeBonus = applyCloudBodyDodge_Brother();
    }
    return { dodgeBonus };
});

HEX.commit();
