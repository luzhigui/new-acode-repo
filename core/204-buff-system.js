// core/204-buff-system.js — buff 公共流程（声明化装配查询/统计/摘要；具体海克斯实现已迁 modules/331）
// 预估字节数：约 4.2 KB（4320 字节）
// V7.0.0 | 2026-12-23 具体海克斯实现全量迁出 modules/331；本文件只保留 installBuffMechanics / computeBuffStats / logBuffSummary
export const VER = 'core/204-buff-system.js V7.0.0';
import { applyCloudBodyDodge_Normal, applyCloudBodyDodge_Sister, applyCloudBodyDodge_Brother } from './215-buff-effects.js';
import { getGameData } from './201-config-5v5-test.js';
import { hasBuff, isTeamHexExcluded, isBrotherHerselfWithPermanent } from './203-battle-utils.js';
// 2026-12-02 兼容：337（断锤）与体检 157 都从本文件 import hasBuff，但真身在 203；
//   这里补一个 re-export，避免“does not provide an export named 'hasBuff'”整页白屏
export { hasBuff };
import { isSisterHexEnhanced } from './214-battle-shared.js';
import { FACT_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { getBuffEffectInstaller } from './219-mechanic-registry.js';

export function computeBuffStats(unit, activeBuffs, allyTeam) {
    // 词条系统下，攻防由 getStat 统一计算；此处只保留闪避率计算
    if (isTeamHexExcluded(unit)) {
        // 妹背水后不吃团队云身（她自己的永久云身背水时已全部丢弃，不会走到该分支）
        return { atkBonus: 0, defBonus: 0, dodgeBonus: 0, hpBonus: 0, carryAtkAbs: 0, carryDefAbs: 0, carryHpAbs: 0 };
    }
    let dodgeBonus = 0;
    if (hasBuff(activeBuffs, BUFF_TYPES.CLOUD_BODY) && !unit.state._cloudBodySkip) {
        if (allyTeam && isSisterHexEnhanced(allyTeam)) dodgeBonus = applyCloudBodyDodge_Sister();
        else dodgeBonus = applyCloudBodyDodge_Normal();
    } else if (isBrotherHerselfWithPermanent(unit, BUFF_TYPES.CLOUD_BODY)) {
        dodgeBonus = applyCloudBodyDodge_Brother();
    }
    return { atkBonus: 0, defBonus: 0, dodgeBonus, hpBonus: 0, carryAtkAbs: 0, carryDefAbs: 0, carryHpAbs: 0 };
}

export function logBuffSummary(allyTeam, ctx) {
    const buffs = allyTeam._activeBuffs || [];
    const aliveUids = allyTeam.filter(u => u.alive).map(u => u.uid);
    // 圣火不熄复活账不随摘要下发（2026-11-28 A+B）：复活明细由复活当刻的 SKILL_ANNOUNCE 携带（reviveTier/reviveRatio/reviveHeal），
    //   体检 173 / 231 本就按那条事件逐 uid 归账；摘要只报当前生效效果，不再重复复活明细。
    buffs.forEach(b => {
        const data = { buff: b, allyTeamUids: aliveUids, doubleStrikeUids: ctx.doubleStrikeUids };
        ctx.log.push({ factType: FACT_TYPES.BUFF_SUMMARY, data });
    });
}

// Buff 声明化装配器：按 content buffs[*].effects 到 219 注册面查安装器。
//   V6.12.1 护栏：未注册的 effect 不再静默跳过——直接 throw（与 core/216 未知 type 同口径），
//   防「效果名写错 → 上池可抽 → 点了没反应 → 控制台零提示」。
//   例外：不走 219 安装器、由引擎别处显式承接的 effect 必须登记进本名单（不许悄悄漏）。
//   承接方一律写「函数名 / 入口名」，不写行号（行号随重构漂移，注释一漂就撒谎）。
const ENGINE_HANDLED_BUFF_EFFECTS = new Set([
    'zhangRescue',    // 承接：core/210 回合开头 spawnZhangRescueIfNeeded（快来护驾召唤）
    'zhangProdigy',   // 承接：core/212 武学奇才连击判定（按 BUFF_TYPES.ZHANG_PRODIGY 读队伍 buff）
]);
export function installBuffMechanics(eventBus) {
    const gd = getGameData();
    if (!gd || !gd.buffs) return;
    for (const [buffKey, buff] of Object.entries(gd.buffs)) {
        if (!buff.effects || !Array.isArray(buff.effects)) continue;
        for (const effectName of buff.effects) {
            const install = getBuffEffectInstaller(effectName);
            if (install) { install(eventBus); continue; }
            if (ENGINE_HANDLED_BUFF_EFFECTS.has(effectName)) continue;
            throw new Error(`[core/204] buff "${buffKey}" 的 effects 含未注册效果 "${effectName}"：请在 core/204 用 registerBuffEffectInstaller 注册；若由引擎别处显式承接，须登记进 ENGINE_HANDLED_BUFF_EFFECTS`);
        }
    }
}
