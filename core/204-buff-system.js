// core/204-buff-system.js — buff 公共流程（声明化装配查询/统计/摘要；具体海克斯实现已迁 modules/331）
// 预估字节数：约 3.6 KB（3718 字节）
// V7.1.0 | 2026-12-23 computeBuffStats 改走 219 buffStatHook 注册面，流云身法闪避逻辑迁 modules/331，204 不含任何具体海克斯
// V7.1.1 | 2027-01-01 看板 #523：logBuffSummary 附 doubleStrikeNames（从实时队伍取），渲染不再只靠 GlobalStore 快照漏掉刚召唤的连击者
export const VER = 'core/204-buff-system.js V7.1.1';
import { getGameData } from './201-config-5v5.js';
import { hasBuff } from './203-battle-utils.js';
// 2026-12-02 兼容：337（断锤）与体检 157 都从本文件 import hasBuff，但真身在 203；
//   这里补一个 re-export，避免“does not provide an export named 'hasBuff'”整页白屏
export { hasBuff };
import { FACT_TYPES } from '../infra/106-battle-enums.js';
import { getBuffEffectInstaller, getBuffStatHooks } from './219-mechanic-registry.js';

export function computeBuffStats(unit, activeBuffs, allyTeam) {
    // 词条系统下攻防由 getStat 统一计算；这里只汇总「通用 buff 属性钩子」的返回值（具体海克斯闪避等由模块注册）
    const stats = { atkBonus: 0, defBonus: 0, dodgeBonus: 0, hpBonus: 0, carryAtkAbs: 0, carryDefAbs: 0, carryHpAbs: 0 };
    for (const fn of getBuffStatHooks()) {
        const extra = fn(unit, activeBuffs, allyTeam);
        if (!extra) continue;
        for (const k of Object.keys(stats)) {
            if (typeof extra[k] === 'number') stats[k] += extra[k];
        }
    }
    return stats;
}
export function logBuffSummary(allyTeam, ctx) {
    const buffs = allyTeam._activeBuffs || [];
    const aliveUids = allyTeam.filter(u => u.alive).map(u => u.uid);
    // 圣火不熄复活账不随摘要下发（2026-11-28 A+B）：复活明细由复活当刻的 SKILL_ANNOUNCE 携带（reviveTier/reviveRatio/reviveHeal），
    //   体检 173 / 231 本就按那条事件逐 uid 归账；摘要只报当前生效效果，不再重复复活明细。
    const dsUids = Array.isArray(ctx.doubleStrikeUids) ? ctx.doubleStrikeUids : [];
    // #523：概率连击宣告名单在这里按实时队伍解析成名字；render 侧按 GlobalStore 快照反查会漏掉
    //   本回合刚召唤出来的连击者（seed8 s3 u242 金毛狮王谢逊被选中却未出现在摘要里）。
    const dsNames = dsUids.map(uid => {
        const u = allyTeam.find(x => x && x.uid === uid);
        return u ? u.name : null;
    }).filter(Boolean);
    buffs.forEach(b => {
        const data = { buff: b, allyTeamUids: aliveUids, doubleStrikeUids: ctx.doubleStrikeUids };
        if (dsNames.length) data.doubleStrikeNames = dsNames;
        ctx.log.push({ factType: FACT_TYPES.BUFF_SUMMARY, data });
    });
}

// Buff 声明化装配器：按 content buffs[*].effects 到 219 注册面查安装器。
//   V6.12.1 护栏：未注册的 effect 不再静默跳过——直接 throw（与 core/216 未知 type 同口径），
//   防「效果名写错 → 上池可抽 → 点了没反应 → 控制台零提示」。
//   例外：不走 219 安装器、由引擎别处显式承接的 effect 必须登记进本名单（不许悄悄漏）。
//   承接方一律写「函数名 / 入口名」，不写行号（行号随重构漂移，注释一漂就撒谎）。
const ENGINE_HANDLED_BUFF_EFFECTS = new Set([
    'zhangRescue',    // 承接：modules/331 spawnZhangRescueIfNeeded（经 219 roundSpawnHook 回合开头召唤）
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
