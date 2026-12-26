// modules/352-hex-hooks-registry.js — 海克斯 219 注册面（团队加成/效果安装器/回合钩子/选人/窗口/属性钩子），从 modules/331 拆出
// 预估字节数：约 12.3 KB（12578 字节）
// V1.0.1 | 2026-12-23 351 拆分后改从 355/356/357 直接导入
// V1.0.0 | 2026-12-23 从 modules/331-custom-effects.js 拆出：所有 219 注册调用集中于此
import { isActed, setActed } from '../core/218-state-keys.js';
export const VER = 'modules/352-hex-hooks-registry.js V1.0.1';
import { isHorseUnit } from '../core/232-unit-kind.js';

import { eventBus } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, BUFF_TYPES, ROLE_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { hasBuff, hasBrotherPermanent, isBrotherHerselfWithPermanent, enemyTeamOf, isTeamHexExcluded } from '../core/203-battle-utils.js';
import { applyMindControl_Normal, applyMindControl_Sister, applyCloudBodyDodge_Normal, applyCloudBodyDodge_Sister, applyCloudBodyDodge_Brother } from './358-hex-effect-impls.js';
import { query, getBattleRng, isSisterHexEnhanced } from '../core/214-battle-shared.js';
import { isHolyFlameEnhanced } from '../core/208-registry-elite.js';
import { registerBuffEffectInstaller, registerTeamRoundBuffApplier, registerRoundSpawnHook, registerRoundInstallHook, registerRoundPrepHook, registerTeamRoundPrepHook, registerTeamRoundUnitDebuffApplier, registerRoundFactDrainHook, registerAfterPassActionHook, registerMeleeBlockExemptHook, registerBuffStatHook, registerDoubleStrikePicker, registerPreActionWindowHook, registerPostActionWindowHook } from '../core/219-mechanic-registry.js';
import { registerBloodthirst, registerHotBlood, registerLastStandLeech, registerWindAssault, registerMeteorShower, registerMindControl, registerWeiExclusive, registerChengKunSummon } from './350-single-buff-effects.js';
import { applyHolyFlameBonus, applyFortifyBonus, applySoulDrain, preparePermanentSoulDrain, applyCarryBonus, applyLastStandBonus, applyUnityBonus } from './355-team-hex-bonuses.js';
import { setLastStandTeams, drainLastStandFacts, registerLastStand, onUnitDeathFlyerRegen } from './356-last-stand.js';
import { registerHolyFire } from './357-holy-fire-revive.js';
import { spawnCarryEagle, spawnUnityRecruits, spawnBrotherPermanentUnityRecruit, spawnZhangRescueIfNeeded, spawnXieXunBetrayIfNeeded } from './353-team-hex-summons.js';

// ═══════════════════════════════════════════════════════════════
// 海克斯执行器注册面（219）：本文件是具体机制的归属地；core/204 只留装配/查询/摘要。
// ═══════════════════════════════════════════════════════════════
// 团队回合加成（顺序：圣火令 → 严阵以待 → carry → 背水一战 → 众志成城）
registerTeamRoundBuffApplier(BUFF_TYPES.HOLY_FLAME, (u, team, buffs, env) => applyHolyFlameBonus(u, buffs, { hasSister: env.hasSister, log: env.log }));
registerTeamRoundBuffApplier(BUFF_TYPES.FORTIFY, (u, team, buffs) => applyFortifyBonus(u, buffs, team));
registerTeamRoundBuffApplier(BUFF_TYPES.CARRY, (u, team, buffs, env) => applyCarryBonus(u, team, env.state, env.log));
registerTeamRoundBuffApplier(BUFF_TYPES.LAST_STAND, (u, team, buffs, env) => applyLastStandBonus(u, team, buffs, env.log));
registerTeamRoundBuffApplier(BUFF_TYPES.UNITY, (u, team, buffs, env) => applyUnityBonus(u, team, buffs, env.log));

// 声明化 buff 效果安装器
registerBuffEffectInstaller('bloodthirstLeech', registerBloodthirst);
registerBuffEffectInstaller('hotBloodHeal', registerHotBlood);
registerBuffEffectInstaller('windAssaultSplash', registerWindAssault);
registerBuffEffectInstaller('meteorShowerMain', registerMeteorShower);
registerBuffEffectInstaller('mindControlSwap', registerMindControl);
registerBuffEffectInstaller('holyFireRevive', registerHolyFire);
registerBuffEffectInstaller('lastStandLeech', registerLastStandLeech);
registerBuffEffectInstaller('lastStandTrigger', registerLastStand);
registerBuffEffectInstaller('weiExclusive', registerWeiExclusive);
registerBuffEffectInstaller('chengKunSummon', registerChengKunSummon);

// 回合生命周期钩子（core/210 只遍历，不点名具体海克斯）
registerRoundSpawnHook('carryEagle', ({ A, B, log }) => { spawnCarryEagle(A, log, CAMP_TYPES.ALLY); spawnCarryEagle(B, log, CAMP_TYPES.ENEMY); });
registerRoundSpawnHook('unityRecruits', ({ A, B, log }) => { spawnUnityRecruits(A, log, CAMP_TYPES.ALLY); spawnUnityRecruits(B, log, CAMP_TYPES.ENEMY); });
registerRoundSpawnHook('brotherUnity', ({ A, B, log }) => { spawnBrotherPermanentUnityRecruit(A, log, CAMP_TYPES.ALLY); spawnBrotherPermanentUnityRecruit(B, log, CAMP_TYPES.ENEMY); });
registerRoundSpawnHook('zhangRescue', ({ A, B, log }) => { spawnZhangRescueIfNeeded(A, log, CAMP_TYPES.ALLY); spawnZhangRescueIfNeeded(B, log, CAMP_TYPES.ENEMY); });
registerRoundSpawnHook('xieXunBetray', ({ A, B, log }) => { spawnXieXunBetrayIfNeeded(A, log); spawnXieXunBetrayIfNeeded(B, log); });

registerRoundInstallHook('lastStandTeams', ({ A, B }) => setLastStandTeams(A, B));
registerRoundInstallHook('flyerRegen', ({ eventBus: bus, A, B }) => { bus.on(SIGNAL_TYPES.ON_UNIT_DEATH, 30, (data) => { onUnitDeathFlyerRegen(data, A, B, data.log); }); });

registerRoundPrepHook('permanentSoulDrain', ({ A, B, rng }) => {
    A.forEach(u => { if (u.state._soulDrainRounds > 0) u.state._soulDrainRounds -= 1; });
    B.forEach(u => { if (u.state._soulDrainRounds > 0) u.state._soulDrainRounds -= 1; });
    preparePermanentSoulDrain(A, B, { rng });
    preparePermanentSoulDrain(B, A, { rng });
});

registerTeamRoundPrepHook('soulDrainAndCloudBody', (team, enemy, buffs, enemyBuffs, env) => {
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

registerTeamRoundUnitDebuffApplier('soulDrain', (unit, team, enemy, buffs, enemyBuffs, env) => {
    const hasTeam = hasBuff(enemyBuffs, BUFF_TYPES.SOUL_DRAIN);
    if (!hasTeam || (env.soulDrainTargets && env.soulDrainTargets.has(unit.uid))) {
        applySoulDrain(unit, enemyBuffs, { log: env.log, casterAlive: env.casterAlive, targetAlive: env.targetAlive, round: env.round, casterSide: enemy });
    }
});

registerRoundFactDrainHook('lastStandFacts', (log) => drainLastStandFacts(log));

// 回合生命周期补充钩子（210 不再点名具体海克斯）
registerAfterPassActionHook('endlessBreathMindControl', ({ unit, currentTeam, A, B, log }) => {
    if (!unit.endlessBreath) return;
    const ebEnemySide = enemyTeamOf(unit, A, B);
    const ebBuffs = currentTeam._activeBuffs || [];
    if (!hasBuff(ebBuffs, BUFF_TYPES.MIND_CONTROL)) return;
    if (isSisterHexEnhanced(currentTeam)) applyMindControl_Sister(unit, currentTeam, ebEnemySide, log);
    else applyMindControl_Normal(unit, currentTeam, ebEnemySide, log);
});


registerMeleeBlockExemptHook('doubleStrikeAndBloodthirst', (u, team, ctx) => {
    const myHostUids = ctx.doubleStrikeUids;
    if (Array.isArray(myHostUids) && myHostUids.includes(u.uid)) return true;
    if (u.state && u.state._permanentBuffs && u.state._permanentBuffs.some(b => b.key === BUFF_TYPES.DOUBLE_STRIKE)) return true;
    if (u.role !== ROLE_TYPES.WARRIOR) return false;
    const teamBuffs = team._activeBuffs || [];
    return hasBuff(teamBuffs, BUFF_TYPES.BLOODTHIRST) || hasBrotherPermanent(team, BUFF_TYPES.BLOODTHIRST);
});

registerDoubleStrikePicker('doubleStrike', ({ A, B, ctx }) => {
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

registerPreActionWindowHook('zhangDestiny', (unit, allySide, enemySide, A) => {
    if (unit.isZhang && unit.camp === CAMP_TYPES.ALLY && hasBuff(A._activeBuffs, BUFF_TYPES.ZHANG_DESTINY)) {
        return { zhangTargetPickerWindow: { zhangUid: unit.uid } };
    }
    return null;
});

registerPostActionWindowHook('yangxiaoToken', (unit, allySide) => {
    if (!(unit.isYangXiao && (unit.state._tokenCount || 0) > 0
        && (allySide._activeBuffs || []).some(b => b && b.key === BUFF_TYPES.YANGXIAO_TOKEN))) return null;
    return {
        stepPayload: { yangxiaoTokenWindow: { yangxiaoUid: unit.uid } },
        after: (u, side) => {
            const tid = u.state._tokenTargetUid;
            if (u.state) delete u.state._tokenTargetUid;
            const mate = tid ? side.find(x => x && x.uid === tid && x.alive) : null;
            if (mate) {
                u.state._tokenCount = Math.max(0, (u.state._tokenCount || 0) - 1);
                if (isActed(mate)) setActed(mate, false);
                else mate.state._extraActions = (mate.state._extraActions || 0) + 1;
            }
        }
    };
});

registerBuffStatHook('cloudBodyDodge', (unit, activeBuffs, allyTeam) => {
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
