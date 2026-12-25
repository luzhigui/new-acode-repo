// modules/373-energy-ult.js — 能量条 + 自动奥义（2026-12-25 新增，跨角色通用机制）
// 预估字节数：约 15.6 KB（15905 字节）
// V1.0.0 | 2026-12-25 初版：出手 +10 / 受击随机 3~6 / 满 100 立即自动释放奥义并清零；
//   五个专属奥义：张无忌·九阳大成 / 韦一笑·青翼幻影 / 小昭·姊·蝶附双飞 / 小昭·妹·天罗地网 / 空智·醍醐灌顶。
// V1.1.0 | 2026-12-25 无专属奥义的角色按职业给通用奥义：
//   防战·固守（回 20% 最大生命）/ 战士·职业精进（一次本职业加成）/ 远程·追击（随机再攻击一次）/
//   飞行·凌空（接下来 3 次被攻击，敌方未命中概率 +30%）。参数唯一真源：content/001-game-data.json config.energyUlt。
// V1.2.0 | 2026-12-25 对齐云顶口径：① 攻击被闪避仍算出手，出手者照常 +10（ON_DODGE）；
//   ② 受击回能只认「真的掉血」，且不分来源：非攻击伤害（技能直伤/反伤/闪避反击/毒等）走 HP_LOSS_APPLIED 按敌方来源回能，
//   普攻主伤害仍走 AFTER_DAMAGE_APPLIED（全被盾挡成 0 不回）；造成非普攻伤害的出手方不回能（只有完整出手才 +10）。
// V1.3.0 | 2026-12-25 #420：enemiesOf 兜底不再按 unit.camp 选边，统一走 core/203 resolveTargetRelation（修「拿阵营选边」守门）
export const VER = 'modules/373-energy-ult.js V1.3.0';
import { getGameData } from '../core/201-config-5v5-test.js';
import { eventBus } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { resolveTargetRelation } from '../core/203-battle-utils.js';
import { registerRoundHook } from '../core/208-registry-elite.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';
import { getBattleRng, applyStatChange, emitHpChange, addMod, refreshMaxHp, getStat } from '../core/214-battle-shared.js';
import { pushSkillAnnounce, applyRoleBonusMods } from './305-elite-helpers.js';

const ULT_SKILL_NAME = {
    zhang: '奥义·九阳大成',
    wei: '奥义·青翼幻影',
    sis: '奥义·蝶附·双飞',
    mei: '奥义·天罗地网',
    kongzhi: '奥义·醍醐灌顶',
    defender: '奥义·固守',
    warrior: '奥义·职业精进',
    ranged: '奥义·追击',
    flyer: '奥义·凌空'
};

function EU() {
    return getGameData().config.energyUlt;
}

// 专属奥义 5 人（优先于通用职业奥义）
function ultKeyOf(unit) {
    if (!unit) return null;
    if (unit.isZhang) return 'zhang';
    if (unit.isWei) return 'wei';
    if (unit.isXiaoZhaoSister) return 'sis';
    if (unit.isXiaoZhaoBrother) return 'mei';
    if (unit.isKongZhi) return 'kongzhi';
    return null;
}

// 通用职业奥义：防战→固守 / 飞行→凌空 / 远程系→追击 / 其余（战士、标枪等）→职业精进
function genericKeyOf(unit) {
    const r = unit && unit.role;
    if (r === ROLE_TYPES.DEFENDER) return 'defender';
    if (r === ROLE_TYPES.FLYER) return 'flyer';
    if (r === ROLE_TYPES.RANGED || r === ROLE_TYPES.BUTTERFLY || r === ROLE_TYPES.BLAZE_LORD) return 'ranged';
    return 'warrior';
}

function getEnergy(unit) {
    return (unit && unit.state && typeof unit.state._energy === 'number') ? unit.state._energy : 0;
}

function allUnitsOf(ctx) {
    const seen = new Set();
    const out = [];
    for (const arr of [ctx && ctx.allySide, ctx && ctx.enemySide, ctx && ctx.A, ctx && ctx.B]) {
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
    return resolveTargetRelation(unit, ctx.A) === 'enemy' ? (ctx.A || []) : (ctx.B || []);
}

function announce(ctx, unit, key, note, extra) {
    if (!ctx || !ctx.log) return;
    const skillName = ULT_SKILL_NAME[key] || '奥义';
    pushSkillAnnounce(ctx.log, unit, skillName, note, { floatText: '🌟', floatUid: unit.uid, ...(extra || {}) });
}

// ---------- 五个专属奥义：成功返回 true（调用方负责清零） ----------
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
    announce(ctx, unit, 'zhang', `☀ 战士加成 +1 层（攻+${p.atk} 防+${p.def} 血+${p.maxHp}）+ 九阳回血 ${Math.round(p.healPct * 100)}%（+${healRaw}）`);
    return true;
}

function castWei(unit, ctx) {
    const p = EU().wei;
    const cur = unit.state._energyDodge || 0;
    unit.state._energyDodge = Math.min(p.dodgeCap, cur + p.dodge);
    emitHpChange(unit);
    announce(ctx, unit, 'wei', `💨 自身闪避永久 +${Math.round(p.dodge * 100)}%（当前闪避加成 +${(unit.state._energyDodge * 100).toFixed(0)}%）`);
    return true;
}

// 小昭·姊：只在附身中释放 —— 宿主获得一次额外行动
function castSis(unit, ctx) {
    const hostUid = unit.state._butterflyHost;
    if (!hostUid) return false;
    const host = allUnitsOf(ctx).find(u => u.uid === hostUid && u.alive);
    if (!host) return false;
    host.state._extraActions = (host.state._extraActions || 0) + 1;
    announce(ctx, unit, 'sis', `🦋 宿主 ${host.name} 立刻获得一次额外行动`);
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
    announce(ctx, unit, 'mei', `🕸️ 对敌方全体 ${enemies.length} 人各一发蛛袭（穿透 + 精通额外 +${extra}，合计 ${totalSum} 伤害）`);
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
    announce(ctx, unit, 'kongzhi', `🧘 七项顿悟全拿：攻+${p.atk} 防+${p.def} 血+${p.maxHp} 回血 ${healRaw} 恢复行动力 闪避+${Math.round(p.dodge * 100)}% 命中+${p.hit}%`);
    return true;
}

// ---------- 通用职业奥义（无专属奥义的按职业） ----------
function castDefender(unit, ctx) {
    const p = EU().generic;
    const healRaw = Math.max(1, Math.round(getStat(unit, 'maxHp') * p.defenderHealPct));
    applyStatChange(unit, 'hp', healRaw, unit, '奥义·固守');
    emitHpChange(unit);
    announce(ctx, unit, 'defender', `🛡 回复 ${Math.round(p.defenderHealPct * 100)}% 生命（+${healRaw}）`);
    return true;
}

function castWarrior(unit, ctx) {
    const bonus = applyRoleBonusMods(unit, unit.role, '奥义·职业精进', 'energyUltRoleBonus');
    emitHpChange(unit);
    announce(ctx, unit, 'warrior', `⚔ 获得一次${unit.role}职业加成（攻+${bonus.atk} 防+${bonus.def} 血+${bonus.maxHp}）`);
    return true;
}

// 远程：随机对一个存活敌人追加一次完整攻击（走 core/234 额外攻击通道，reason 已登记 PASSIVE_ATTACK_POLICY）
function castRanged(unit, ctx) {
    const enemies = enemiesOf(unit, ctx).filter(u => u && u.alive);
    if (enemies.length === 0) return false;
    if (!Array.isArray(ctx.extraRequests)) return false;
    const target = enemies[getBattleRng().nextInt(0, enemies.length - 1)];
    ctx.extraRequests.push({ unit, targetUid: target.uid, reason: 'energyUltVolley', priority: 50 });
    announce(ctx, unit, 'ranged', `🏹 随机对 ${target.name} 再攻击一次`);
    return true;
}

// 飞行：接下来 3 次被攻击，敌方未命中概率 +30%（221 闪避规则表 + ON_DODGE/AFTER_DAMAGE_APPLIED 扣层）
function castFlyer(unit, ctx) {
    const p = EU().generic;
    unit.state._energyFlyerLeft = p.flyerCharges;
    emitHpChange(unit);
    announce(ctx, unit, 'flyer', `🕊 接下来 ${p.flyerCharges} 次被攻击，敌方未命中概率 +${Math.round(p.flyerMissChance * 100)}%`);
    return true;
}

const CASTERS = {
    zhang: castZhang, wei: castWei, sis: castSis, mei: castMei, kongzhi: castKongzhi,
    defender: castDefender, warrior: castWarrior, ranged: castRanged, flyer: castFlyer
};

// 满能量 → 自动释放；释放成功才清零（小昭·姊未附身时保留满能量等下次附身）
function tryCastUlt(unit, ctx) {
    const key = ultKeyOf(unit) || genericKeyOf(unit);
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
        // 已满但之前没能释放（如小昭·姊未附身）：这次有出手/受击机会再试一次，仍然不放就保持满值
        tryCastUlt(unit, ctx);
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

// 受击回能（统一入口）：存活且本击真的掉血（hp>0）才随机 +hitMin~hitMax
function addHitEnergy(target, ctx) {
    if (!target || !target.alive || target.hp <= 0) return;
    const cfg = EU();
    const gain = getBattleRng().nextInt(cfg.hitMin, cfg.hitMax);
    gainEnergy(target, gain, ctx);
}

// 攻击流程命中落地（AFTER_DAMAGE_APPLIED）：先扣飞行·凌空次数；掉血才回能（全被护盾/免疫挡成 0 不回）
function onDamaged(target, ctx) {
    if (!target || !target.alive) return;
    if (target.state && target.state._energyFlyerLeft > 0) target.state._energyFlyerLeft--;
    if (!(ctx && ctx.hpLossApplied > 0)) return;
    addHitEnergy(target, ctx);
}

function installEnergyUltHooks() {
    // 每回合 210 clearAll 后由 219 round hook 重挂（顶层直接挂第一回合后失效）
    //   规则表闪避加成：韦一笑·青翼幻影（永久）+ 飞行·凌空（剩余被攻击次数内 +30%）
    registerDodgeRule((unit) => {
        if (!unit || !unit.alive || !unit.state) return 0;
        let bonus = unit.state._energyDodge || 0;
        if (unit.state._energyFlyerLeft > 0) bonus += (EU().generic.flyerMissChance || 0);
        return bonus;
    });

    eventBus.on(SIGNAL_TYPES.AFTER_ATTACK, 33, (data) => {
        if (!data || !data.unit) return;
        onAttackAction(data.unit, data);
    });

    eventBus.on(SIGNAL_TYPES.AFTER_MISS, 33, (data) => {
        if (!data || !data.unit) return;
        // AFTER_MISS 在 MISS fact 入 log 之前发：声明行先落 deferredFacts，由 core/209 紧跟 MISS 之后并回
        onAttackAction(data.unit, { ...data, log: data.deferredFacts || data.log });
    });

    eventBus.on(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, 33, (data) => {
        if (!data || !data.target) return;
        onDamaged(data.target, data);
    });

    // 闪避分支（core/248）：云顶口径「普攻发出去就算出手」→ 被闪避照样给出手者 +10（含附身中姊同步 +10）
    //   ON_DODGE 的 data 带 log/A/B/extraRequests，可直接作为出手 ctx；闪避本身不给闪避方回能
    eventBus.on(SIGNAL_TYPES.ON_DODGE, 33, (data) => {
        if (!data) return;
        const dodger = data.target;
        // 飞行·凌空：被闪避也算一次被攻击，消耗一层
        if (dodger && dodger.state && dodger.state._energyFlyerLeft > 0) dodger.state._energyFlyerLeft--;
        if (data.unit && data.unit.alive) onAttackAction(data.unit, data);
    });

    // 受击回能·非攻击来源（core/237 掉血唯一咽喉 HP_LOSS_APPLIED）：
    //   云顶口径「敌方造成的伤害落身上掉血就回能，不分来源」→ 技能直伤/反伤/闪避反击/中毒等都在这里算；
    //   普攻主伤害 reason==='攻击伤害' 由 AFTER_DAMAGE_APPLIED 那口统一加，这里跳过防双计。
    //   此载荷无 log / A / B：不依赖 ctx 的奥义当场放（无战报行）；依赖阵营或额外攻击通道的（妹/姊/远程）保持满能量待下次出手或受击时释放。
    eventBus.on(SIGNAL_TYPES.HP_LOSS_APPLIED, 33, (data) => {
        if (!data || !data.target) return;
        const t = data.target;
        if (data.reason === '攻击伤害') return;
        if (!(data.dmg > 0) || !t.alive || t.hp <= 0) return;
        const src = data.source;
        if (!src || src.uid === t.uid || !src.camp || !t.camp || src.camp === t.camp) return;
        addHitEnergy(t, { log: null, A: null, B: null });
    });
}

registerRoundHook(installEnergyUltHooks);
