import { getStatePermanentBuffs } from '../core/218-state-keys.js';
// modules/379-elite-shared-effects.js — 小昭永久海克斯/姊强化查询 + 飞行猎杀成长（从 modules/302 拆出）
// 预估字节数：约 8.8 KB（9000 字节）
export const VER = 'modules/379-elite-shared-effects.js V1.0.7';
// V1.0.7 | 2027-01-02 第十八批：姊强化放宽判据改读 butterflyHost 效果实例
// V1.0.6 | 2027-01-01 看板 #522：飞行·猎杀公告补 atkMul（击杀当刻乘区 statMulFactor(killer,'atk')），
//   供 9166 按「+3×当刻乘区」对账，不再误用终局乘区（终局 mul 变化后系统性误判 23 fail）
// V1.0.5 | 2027-01-01 第十六批：清掉死字段 _missChanceBonus 读数（2026-12-17 已取消未命中成长）
// V1.0.4 | 2027-01-01 P0 第三批：致命一击归因改由本模块向 219 注册写入钩子
// V1.0.3 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V1.0.2 | 2026-12-29 共享效果击杀归因改读 deathKiller.killerUid
// V1.0.1 | 2026-12-29 妹背水后团队海克斯豁免判定改读 brotherLastStandUsed 实例

import { hasHeroFlag } from '../core/202-unit.js';
import { isXiaoZhaoBrotherUnit } from '../core/232-unit-kind.js';
import { CONFIG } from '../core/201-config-5v5.js';
import { hasBuff } from '../core/203-battle-utils.js';
import { registerQuery, addMod, getStat, statMulFactor, isSisterHexEnhanced } from '../core/214-battle-shared.js';
import { FACT_TYPES, CAMP_TYPES, ROLE_TYPES, SIGNAL_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerRoundHook } from '../core/208-registry-elite.js';
import { registerDodgeRule, sealBaseDodgeRules } from '../core/221-registry-dodge.js';
import { pushSkillAnnounce, requireSkillParams, pushFact } from './305-elite-helpers.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { hasEffectInstance, getEffectInstance, addEffectInstance, updateEffectInstance } from '../core/248-effect-instances.js';
import { registerLethalBlowHook } from '../core/219-mechanic-registry.js';
// 永久海克斯 — 仅小昭·妹可用（isXiaoZhaoBrother）；姊走 hexEnhance 增强路线，不继承永久效果

export function addPermanentBuff(xiaoZhao, buffKey, buffName, extraFields = {}) {
    if (!xiaoZhao || !isXiaoZhaoBrotherUnit(xiaoZhao)) return;
    // 背水触发后永不继承（老板拍板 2026-11-10）：账本只保留背水一张，其他永久海克斯一律不再收
    if (hasEffectInstance(xiaoZhao, 'brotherLastStandUsed') && buffKey !== BUFF_TYPES.LAST_STAND) return;
    if (!CONFIG.XIAO_ZHAO_PERMANENT_BUFFS.includes(buffKey)) return;
    if (!getStatePermanentBuffs(xiaoZhao)) Object.assign(xiaoZhao.state, { _permanentBuffs: [] });
    if (getStatePermanentBuffs(xiaoZhao).some(b => b.key === buffKey)) return;
    getStatePermanentBuffs(xiaoZhao).push({
        key: buffKey,
        target: CAMP_TYPES.ALLY,
        remaining: Infinity,
        name: buffName,
        ...extraFields
    });
}

export function isXiaoZhaoPermanentActive(unit, activeBuffs, buffKey) {
    if (!unit || !isXiaoZhaoBrotherUnit(unit) || !getStatePermanentBuffs(unit)) return false;
    if (!CONFIG.XIAO_ZHAO_PERMANENT_BUFFS.includes(buffKey)) return false;
    if (activeBuffs && hasBuff(activeBuffs, buffKey)) return false;
    return getStatePermanentBuffs(unit).some(b => b.key === buffKey);
}

export function getXiaoZhaoHexEnhance(allyTeam, activeBuffs, hexKey, log) {
    // 诊断：每个返回 null 的分支都推一条 fact（只有调用方传了 log 才推，如 core/205 的生成/销毁两条链）。
    //   下一次「姊拒马为什么消散」直接从战报看到断在哪一关。
    const fail = (reason) => {
        if (log) {
            // 契约必填 unitUid/camp（infra/107；渲染器只读 note，uid 供对账）：
            //   姊在队伍里（含阵亡/未附身）→ 锚她自己，真值；完全不在场 → 合成标识 'sisterHex:<hex>'。
            //   camp 一律取队伍真值，无队伍回落 ALLY。
            const sis = Array.isArray(allyTeam) ? allyTeam.find(u => u && hasHeroFlag(u, 'isXiaoZhaoSister')) : null;
            const teamCamp = (Array.isArray(allyTeam) && allyTeam[0] && allyTeam[0].camp) || CAMP_TYPES.ALLY;
            pushFact(log, FACT_TYPES.SKILL_ANNOUNCE, {
                unitName: '小昭·姊', unitUid: (sis && sis.uid) || ('sisterHex:' + hexKey), camp: (sis && sis.camp) || teamCamp,
                skillName: '海克斯增强', note: `🔎 姊强化未生效（${hexKey}）：${reason}`
            });
        }
        return null;
    };
    // 判据放宽：统一入口（含姊影）或正在附身（_butterflyHost 有值）。
    //   附身中她仍在队伍、alive 正常；放宽是为覆盖「宿主/克隆边界下只剩附身标记、alive 已被置假」的瞬时态。
    const sisterEnhanced = isSisterHexEnhanced(allyTeam)
        || (allyTeam || []).some(u => u && hasHeroFlag(u, 'isXiaoZhaoSister') && u.state && (((getEffectInstance(u, 'butterflyHost') || {}).hostUid) || null));
    if (!sisterEnhanced) return fail('831 消融实验室关闭姊版海克斯 / 队伍里没有存活或附身中的小昭·姊');
    if (!hasBuff(activeBuffs, hexKey)) return fail(`团队没有生效中的 ${hexKey} buff`);
    const s = requireSkillParams('小昭', 'hexEnhance');
    if (!s[hexKey]) return fail('hexEnhance 数据缺该键');
    return s[hexKey];
}

// 查询注册
registerQuery('xiaoHexEnhance', getXiaoZhaoHexEnhance);
registerQuery('xiaoPermanentActive', isXiaoZhaoPermanentActive);

// 飞行·猎杀成长（全局机制，不属于某个角色）：每击杀 1 名敌人，攻击永久 +3（与残血光环同值），
//   另 +3% 闪避；不改未命中、不加上限（2026-12-17 老板拍板取消未命中与生命上限变动）。
//   作用范围：双方飞行单位对称生效——敌方飞行击杀我方同样成长（老板口径 2026-11-09）；
//   排除项与改动前一致：只算杀敌（队友误伤不计）、杀者须存活且 role=FLYER。
//   必须经 registerRoundHook 每回合重挂：core/210 每回合 eventBus.clearAll()，顶层直接挂会第一回合后失效。
export function registerFlyerKillGrowth() {
    registerSettlementHook({
        when: SIGNAL_TYPES.ON_UNIT_DEATH,
        priority: L.ON_UNIT_DEATH.XIAO_CARRY_COUNT + 1,
        handler: (data) => {
            for (const dead of (data.deadUnits || [])) {
                if (dead.camp === CAMP_TYPES.ALLY) continue;        // 只算杀敌，队友误伤/自损不计
                const killerUid = dead ? (getEffectInstance(dead, 'deathKiller') || {}).killerUid : null;   // core/214 applyStatChange 致命伤害时写入
                if (!killerUid) continue;
                // 毒死 / 反伤死 / 自损死不算击杀（_killCredit 由 core/214 写入）
                if (dead.state && dead.state._killCredit === false) continue;
                const all = [...(data.allySide || []), ...(data.enemySide || [])];
                const killer = all.find(u => u.uid === killerUid);
                if (!killer || !killer.alive || killer.role !== ROLE_TYPES.FLYER) continue;
                const atkBefore = getStat(killer, 'atk');
                const atkMul = statMulFactor(killer, 'atk');
                const auraAtk = CONFIG.FLY_BLOOD_AURA_ATK;
                addMod(killer, 'atk', { source: '飞行·猎杀', value: auraAtk, ttl: 'permanent', group: 'flyerKill', op: 'add' , kind: 'growth' });
                // 击杀回额外成长：+3% 闪避（按击杀数累计，规则表读 _flyerKillCount）；不再加上限
                const flyerKillInst = getEffectInstance(killer, 'flyerKill');
                if (flyerKillInst) updateEffectInstance(killer, 'flyerKill', { count: (flyerKillInst.count || 0) + 1 });
                else addEffectInstance(killer, 'flyerKill', { owner: killer.name, label: '飞行·猎杀击杀数', count: 1, rounds: 0 });
                const atkAfter = getStat(killer, 'atk');
                // 战报 + 头顶 🦇 飘字（金钟罩同款 floatText 路径：从格子升起后淡出）。
                //   每次击杀独立一条，连续成长就连着升多个，不合并。
                pushSkillAnnounce(data.log, killer, '飞行·猎杀',
                    `🦇 ${killer.name} 飞行·猎杀（击杀 ${dead.name}）：攻击 ${fmtNum(atkBefore)} → ${fmtNum(atkAfter)}，闪避 +3%`,
                    {
                        floatText: '🦇', floatUid: killer.uid,
                        atkBefore, atkAfter, atkMul, missChance: 0,
                        missDelta: 0, neverMiss: !!killer.state._neverMiss,
                        deadName: dead.name, deadUid: dead.uid
                    });
            }
        }
    });
}
registerRoundHook(registerFlyerKillGrowth);

// 飞行·猎杀击杀闪避：每击杀 +3% 闪避，读 _flyerKillCount。
//   顶层注册 + 再封口：进基础段，clearEliteDodgeRules 每局清精英不伤本条；本模块每回合被
//   roundHook 重挂的是上面那个 fn，本条只在模块求值时注册一次，不会叠。
registerDodgeRule((target) => {
    const n = (target && (getEffectInstance(target, 'flyerKill') || {}).count) || 0;
    return n > 0 ? Math.min(n * 0.03, 1) : 0;
});
sealBaseDodgeRules();

// P0 第三批：致命一击归因写入由本模块向 219 注册，core/237 不点名具体效果实例
registerLethalBlowHook('deathKillerAttribution', (target, ctx) => {
    const src = ctx && ctx.source;
    if (!target || !src || !src.uid) return;
    addEffectInstance(target, 'deathKiller', { owner: target.name, label: '致命一击归因', killerUid: src.uid, rounds: 0 });
});

// ═══════════════════════════════════════════════════════════════
