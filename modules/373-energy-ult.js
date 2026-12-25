// modules/373-energy-ult.js — 能量条 + 自动奥义（2026-12-25 新增，跨角色通用机制）
// 预估字节数：约 11 KB
// V1.0.0 | 2026-12-25 初版：出手 +10 / 受击随机 3~6 / 满 100 立即自动释放奥义并清零；
//   五个奥义：张无忌·九阳大成 / 韦一笑·青翼幻影 / 小昭·姊·蝶附双飞 / 小昭·妹·天罗地网 / 空智·醍醐灌顶。
//   参数唯一真源：content/001-game-data.json config.energyUlt（不在此写第二份数字）。
export const VER = 'modules/373-energy-ult.js V1.0.0';

import { getGameData } from '../core/201-config-5v5-test.js';
import { eventBus } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { registerRoundHook } from '../core/208-registry-elite.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';
import { getBattleRng, applyStatChange, emitHpChange, addMod, refreshMaxHp, getStat } from '../core/214-battle-shared.js';
import { pushSkillAnnounce } from './305-elite-helpers.js';

const ULT_SKILL_NAME = {
    zhang: '奥义·九阳大成',
    wei: '奥义·青翼幻影',
    sis: '奥义·蝶附·双飞',
    mei: '奥义·天罗地网',
    kongzhi: '奥义·醍醐灌顶'
};

function EU() {
    return getGameData().config.energyUlt;
}

function ultKeyOf(unit) {
    if (!unit) return null;
    if (unit.isZhang) return 'zhang';
    if (unit.isWei) return 'wei';
    if (unit.isXiaoZhaoSister) return 'sis';
    if (unit.isXiaoZhaoBrother) return 'mei';
    if (unit.isKongZhi) return 'kongzhi';
    return null;
}

function getEnergy(unit) {
    return (unit && unit.state && typeof unit.state._energy === 'number') ? unit.state._energy : 0;
}

function allUnitsOf(ctx) {
    const seen = new Set();
    const out = [];
    for (const arr of [ctx.allySide, ctx.enemySide, ctx.A, ctx.B]) {
        if (!Array.isArray(arr)) continue;
        for (const u of arr) {
            if (u && !seen.has(u.uid)) { seen.add(u.uid); out.push(u); }
        }
    }
    return out;
}

// 对手阵营：AFTER_ATTACK / AFTER_DAMAGE_APPLIED 的 allySide 是「出手方视角」——按单位归属判定，不能按 camp
function enemiesOf(unit, ctx) {
    if (Array.isArray(ctx.allySide) && ctx.allySide.includes(unit)) return ctx.enemySide || [];
    if (Array.isArray(ctx.enemySide) && ctx.enemySide.includes(unit)) return ctx.allySide || [];
    return unit.camp === CAMP_TYPES.ALLY ? (ctx.B || []) : (ctx.A || []);
}

function announce(ctx, unit, note, extra) {
    if (!ctx || !ctx.log) return;
    const key = ultKeyOf(unit);
    const skillName = ULT_SKILL_NAME[key] || '奥义';
    pushSkillAnnounce(ctx.log, unit, skillName, note, { floatText: '🌟', floatUid: unit.uid, ...(extra || {}) });
}

// ---------- 五个奥义效果：成功返回 true（调用方负责清零） ----------
function castZhang(unit, ctx) {
    const p = EU().zhang;
    addMod(unit, 'atk', { source: '奥义·九阳大成', value: p.atk, ttl: 'permanent', group: 'energyUltZhang', op: 'add', kind: 'growth' });
    addMod(unit, 'def', { source: '奥义·九阳大成', value: p.def, ttl: 'permanent', group: 'energyUltZhang', op: 'add', kind: 'growth' });
    addMod(unit, 'maxHp', { source: '奥义·九阳大成', value: p.maxHp, ttl: 'permanent', group: 'energyUltZhang', op: 'add', kind: 'growth' });
    refreshMaxHp(unit, null, '奥义·九阳大成');
    const maxHpNow = getStat(unit, 'maxHp');
    const healRaw = Math.max(1, Math.round(maxHpNow * p.healPct));
    applyStatChange(unit, 'hp', healRaw, unit, '奥义·九阳大成');
    emitHpChange(unit);
    announce(ctx, unit, `☀ 战士加成 +1 层（攻+${p.atk} 防+${p.def} 血+${p.maxHp}）+ 九阳回血 ${Math.round(p.healPct * 100)}%（+${healRaw}）`);
    return true;
}

function castWei(unit, ctx) {
    const p = EU().wei;
    const cur = unit.state._energyDodge || 0;
    unit.state._energyDodge = Math.min(p.dodgeCap, cur + p.dodge);
    emitHpChange(unit);
    announce(ctx, unit, `💨 自身闪避永久 +${Math.round(p.dodge * 100)}%（当前闪避加成 +${(unit.state._energyDodge * 100).toFixed(0)}%）`);
    return true;
}

// 小昭·姊：只在附身中释放 —— 宿主获得一次额外行动
function castSis(unit, ctx) {
    const hostUid = unit.state._butterflyHost;
    if (!hostUid) return false;
    const host = allUnitsOf(ctx).find(u => u.uid === hostUid && u.alive);
    if (!host) return false;
    host.state._extraActions = (host.state._extraActions || 0) + 1;
    announce(ctx, unit, `🦋 宿主 ${host.name} 立刻获得一次额外行动`);
    return true;
}

// 小昭·妹：对敌方全体各打一发蛛袭（穿透公式 + 精通额外伤害）
function castMei(unit, ctx) {
    const p = EU().mei;
    const enemies = enemiesOf(unit, ctx).filter(u => u && u.alive);
    if (enemies.length === 0) return false;
    const atk = getStat(unit, 'atk');
    const masteryCount = (unit.state._masteredRoles && unit.state._masteredRoles.length) || 0;
    const extraDmgMap = p.extraDmgMap || [0];
    const extra = extraDmgMap[Math.min(masteryCount, extraDmgMap.length - 1)] || 0;
    let totalSum = 0;
    for (const t of enemies) {
        const def = getStat(t, 'def');
        const penetrationDmg = Math.floor(atk * (atk / (atk + def)) * p.penetrationRatio);
        const totalDmg = penetrationDmg + extra;
        totalSum += totalDmg;
        applyStatChange(t, 'hp', -totalDmg, unit, '奥义·天罗地网');
        emitHpChange(t);
    }
    emitHpChange(unit);
    announce(ctx, unit, `🕸️ 对敌方全体 ${enemies.length} 人各一发蛛袭（穿透 + 精通额外 +${extra}，合计 ${totalSum} 伤害）`);
    return true;
}

// 空智：武痴 7 项正面顿悟一次性全拿一遍（不走走火入魔）
function castKongzhi(unit, ctx) {
    const p = EU().kongzhi;
    addMod(unit, 'atk', { source: '奥义·醍醐灌顶', value: p.atk, ttl: 'permanent', group: 'energyUltKz', op: 'add', kind: 'growth' });
    addMod(unit, 'def', { source: '奥义·醍醐灌顶', value: p.def, ttl: 'permanent', group: 'energyUltKz', op: 'add', kind: 'growth' });
    addMod(unit, 'maxHp', { source: '奥义·醍醐灌顶', value: p.maxHp, ttl: 'permanent', group: 'energyUltKz', op: 'add', kind: 'growth' });
    refreshMaxHp(unit, null, '奥义·醍醐灌顶');
    const healRaw = Math.max(1, Math.round(getStat(unit, 'maxHp') * p.healPct));
    applyStatChange(unit, 'hp', healRaw, unit, '奥义·醍醐灌顶');
    unit.state._acted = false;   // 恢复行动力（与武痴「恢复行动力」同口径）
    unit.state._wuChiDodgeBonus = Math.min(p.dodgeCap, (unit.state._wuChiDodgeBonus || 0) + p.dodge);
    unit.state._wuChiHitBonus = (unit.state._wuChiHitBonus || 0) + p.hit;
    emitHpChange(unit);
    announce(ctx, unit, `🧘 七项顿悟全拿：攻+${p.atk} 防+${p.def} 血+${p.maxHp} 回血 ${healRaw} 恢复行动力 闪避+${Math.round(p.dodge * 100)}% 命中+${p.hit}%`);
    return true;
}

const CASTERS = { zhang: castZhang, wei: castWei, sis: castSis, mei: castMei, kongzhi: castKongzhi };

// 满能量 → 自动释放；释放成功才清零（小昭·姊未附身时保留满能量等下次附身）
function tryCastUlt(unit, ctx) {
    const key = ultKeyOf(unit);
    if (!key) return false;
    const ok = CASTERS[key](unit, ctx);
    if (ok) {
        unit.state._energy = 0;
        emitHpChange(unit);
    }
    return ok;
}

function gainEnergy(unit, amount, ctx) {
    if (!unit || !unit.alive || !(amount > 0)) return;
    const cfg = EU();
    const before = getEnergy(unit);
    if (before >= cfg.max) {
        // 已满：没有奥义的角色停在满值不再积攒；有奥义但因条件不满足（如姊未附身）保留满值待触发
        return;
    }
    unit.state._energy = Math.min(cfg.max, before + amount);
    emitHpChange(unit);
    if (unit.state._energy >= cfg.max) {
        tryCastUlt(unit, ctx);
    }
}

// 出手（命中/未命中都算）：出手者 +10；若出手者是「被小昭·姊附身的宿主」，附身中的姊同步 +10
function onAttackAction(attacker, ctx) {
    const cfg = EU();
    if (!attacker || !attacker.alive) return;
    gainEnergy(attacker, cfg.attackGain, ctx);
    for (const u of allUnitsOf(ctx)) {
        if (u.alive && u.isXiaoZhaoSister && u.state && u.state._butterflyHost === attacker.uid) {
            gainEnergy(u, cfg.attackGain, ctx);
        }
    }
}

// 受击（命中落地的主目标）：随机 +hitMin~hitMax
function onDamaged(target, ctx) {
    if (!target || !target.alive) return;
    const cfg = EU();
    const gain = getBattleRng().nextInt(cfg.hitMin, cfg.hitMax);
    gainEnergy(target, gain, ctx);
}

function installEnergyUltHooks() {
    // 每回合 210 clearAll 后由 219 round hook 重挂（顶层直接挂第一回合后失效）
    registerDodgeRule((unit) => (unit && unit.alive && unit.state && unit.state._energyDodge) || 0);

    eventBus.on(SIGNAL_TYPES.AFTER_ATTACK, 33, (data) => {
        if (!data || !data.unit) return;
        onAttackAction(data.unit, { log: data.log, A: data.A, B: data.B, allySide: data.allySide, enemySide: data.enemySide });
    });

    eventBus.on(SIGNAL_TYPES.AFTER_MISS, 33, (data) => {
        if (!data || !data.unit) return;
        // AFTER_MISS 在 MISS fact 入 log 之前发：声明行先落 deferredFacts，由 core/209 紧跟 MISS 之后并回
        onAttackAction(data.unit, { log: data.deferredFacts || data.log, A: data.A, B: data.B, allySide: data.allySide, enemySide: data.enemySide });
    });

    eventBus.on(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, 33, (data) => {
        if (!data || !data.target) return;
        onDamaged(data.target, { log: data.log, A: data.A, B: data.B, allySide: data.allySide, enemySide: data.enemySide });
    });
}

registerRoundHook(installEnergyUltHooks);