import { addEffectInstance, getEffectInstance, updateEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
// modules/373-energy-ult.js — 能量条 + 自动奥义（2026-12-25 新增，跨角色通用机制）
// 预估字节数：约 30 KB（约 30300 字节）
// V2.11.0 | 2027-01-02 新增「击杀回能」：每击杀 1 个敌方非召唤角色，凶手 +killGain 能量（content.config.energyUlt.killGain=10）；
//   口径同飞行·猎杀：读 deathKiller.killerUid + _killCredit（毒死/反伤死/自损死不记击杀）、同阵营误杀不计、
//   召唤物不计、凶手须存活；回能走 raw={log:null} 入队路径，飘字与满能释放交步末 drain 带 log 收口（不在死亡结算里重入释放）。
// V2.10.2 | 2027-01-01 P0 第三批：飞行·凌空未命中修正与被攻击扣层改由本模块向 219 注册
// V2.10.1 | 2026-12-30 第十五批：测试锁角色旗/账本迁入 core/248 效果实例并同步测试读数
// V2.10.0 | 2026-12-29 方案A：drain 满能补放不再一律跳过 needsCtx——标注 drainOk 的奥义（炎魔狮王·炎爆·过载 /
//   魔化谢逊·魔化狂潮）可用 _teams 全场队伍兜底释放（此前炎魔狮王 110 次上场 0 次开大）；会打死人但无 drainOk 的
//   （妹·天罗地网）与依赖额外攻击通道的（远程·追击）保持原样。配套 core/210/213 补 drain 后死亡收口
// V2.9.1 | 2026-12-29 版本日志补登：对齐已抬升的 VER 2.9.1（本轮核心改动为架构迁移/拆分收口）
// V1.0.0 | 2026-12-25 初版：出手 +10 / 受击随机 3~6 / 满 100 立即自动释放奥义并清零；
//   五个专属奥义：张无忌·九阳大成 / 韦一笑·青翼幻影 / 小昭·姊·蝶附双飞 / 小昭·妹·天罗地网 / 空智·醍醐灌顶。
// V1.1.0 | 2026-12-25 无专属奥义的角色按职业给通用奥义：
//   防战·固守（回 20% 最大生命）/ 战士·职业精进（一次本职业加成）/ 远程·追击（随机再攻击一次）/
//   飞行·凌空（接下来 3 次被攻击，敌方未命中概率 +30%）。参数唯一真源：content/001-game-data.json config.energyUlt。
// V1.2.0 | 2026-12-25 对齐云顶口径：① 攻击被闪避仍算出手，出手者照常 +10（ON_DODGE）；
//   ② 受击回能只认「真的掉血」，且不分来源：非攻击伤害（技能直伤/反伤/闪避反击/毒等）走 HP_LOSS_APPLIED 按敌方来源回能，
//   普攻主伤害仍走 AFTER_DAMAGE_APPLIED（全被盾挡成 0 不回）；造成非普攻伤害的出手方不回能（只有完整出手才 +10）。
// V1.3.0 | 2026-12-25 #420：enemiesOf 兜底不再按 unit.camp 选边，统一走 core/203 resolveTargetRelation（修「拿阵营选边」守门）
// V2.0.0 | 2026-12-25 能量机制收口（四条一起落）：
//   ① 释放时机/上下文统一：满能若发生在无 log 的 HP_LOSS_APPLIED 里 → 不当场硬放，先挂起队列，步末由 219
//      registerRoundFactDrainHook 带完整 log/A/B 统一结算；会打死人的奥义（妹·天罗地网 / 远程·追击）只等带 ctx 的
//      正常攻击时机再放（不塞进 makeStep 开头 drain，避免挂 _pendingDeath 后无人 resolveDeaths）。
//      tryCastUlt 改为「先清零再执行，失败退回原值」，消除 applyStatChange 内嵌触发时的重入/重复释放。
//   ② 能量表现：回能飘字 `+N⚡`（line:false 只飘不落行）与「能量蓄满」短战报统一进延迟 fact 队列由 drain 收口。
//   ③ P4 专属奥义注册表化：新增 registerEnergyUlt({key,name,match,priority,cast}) 与 getEnergyUltKit()，
//      五个角色专属奥义迁回各自角色模块自注册（320/321/322/323/341），本文件只留通用规则 + 4 个职业通用奥义。
//   ④ 回放真值：_energy 进 core/210 makeStep.frozenValues / player/506 FROZEN_DISPLAY_FIELDS，render/403 优先读冻结值。
// V2.0.1 | 2026-12-25 无头模拟自查修：HP_LOSS_APPLIED 回能满时 gainEnergy/retryFull 禁止无 log 直接 executeCast
//   （此前会静默放掉奥义——战报/飘字全丢、能量已清零）；一律先挂队，步末 drain 带 log 统一释放。
// V2.1.0 | 2026-12-26 能量机制后续优化：① 满能待发标记 unit._energyHold（满 100 因附身/追击等条件未放时为 true，
//   成功释放/能量回落清掉，供 render/403 区分「可立即释放」与「满能待发」）；② 奥义公告带 energyUlt:true 并
//   独立成行，render/407 渲染为金色「⚡ 奥义·xxx · 效果」醒目行；③ addHitEnergy 对 hitMin/hitMax 均为 0
//   直接早退，支持 tools/8019-cli-bench --no-energy 正评关能量。
// V2.2.0 | 2026-12-26 阶段 3.3：5 处裸 eventBus.on 迁到 registerSettlementHook（统一结算注册入口）
// V2.3.0 | 2026-12-26 主梁 1：专属奥义注册表从模块私有数组迁到 core/247 通用触发器名册（kind='energyUlt'），行为不变。
// V2.4.0 | 2026-12-27 炎魔狮王改用专属奥义（modules/367 自注册，priority 10）：通用远程奥义不再匹配 BLAZE_LORD（炎魔）
// V2.5.0 | 2026-12-28 三渡（渡厄/渡劫/渡难）统一改用奥义·职业精进（priority 5，压过防战/飞行通用奥义），按本局职业给对应职业加成
// V2.6.0 | 2026-12-28 三渡同气连枝：任一三渡实际回复能量时，同阵营另外两渡各同时回复其 1/2（向下取整；共享回能不二次扩散）
// V2.7.0 | 2026-12-28 新增对外统一加能出口 grantEnergy（供成昆幻影伪装成功混乱敌人后回 5 能量）
// V2.8.0 | 2026-12-28 空闻业火修复：业火焚身不再给任何一方回能（此前只喂敌方充电）；回能过滤与三渡同气连枝
//   改走 core/203 teamOf 统一敌我关系（不再按 camp 判敌我，魅惑/傀儡/策反场景不再判错）
// V2.8.1 | 2026-12-28 口径回修：① 空闻业火改为敌我双方中招掉血都按受击回能（含空闻己方与空闻自身）；
//   ② 飞行·凌空改回设计本意「敌方未命中率 +30%」，由 core/246 计算 + core/258 每次被攻击扣 1 层，不再塞进闪避规则表
// V2.9.0 | 2026-12-28 周芷若·九阴白骨爪回能：每爪真实掉血，周芷若与受击方各按受击档随机 +hitMin~hitMax；
//   被护盾全挡成 0 掉血不回；击杀/斩杀那一下受击方已死不回，周芷若仍按实扣回
export const VER = 'modules/373-energy-ult.js V2.11.0';
// V2.10.3 | 2027-01-02 第十八批：附身姊出手回能判断改读 butterflyHost 效果实例
import { hasHeroFlag } from '../core/202-unit.js';
import { isSummonUnit } from '../core/232-unit-kind.js';
import { registerTriggerSpec, resolveTriggerSpec } from '../core/247-ability-context.js';
import { getGameData } from '../core/201-config-5v5.js';
import { registerSettlementHook } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, ROLE_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { pushFact } from '../infra/102-core-utils.js';
import { resolveTargetRelation, teamOf } from '../core/203-battle-utils.js';
import { registerRoundHook } from '../core/208-registry-elite.js';
import { registerRoundInstallHook, registerRoundFactDrainHook, registerMissChanceModifierProvider, registerAttackAttemptHook } from '../core/219-mechanic-registry.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';
import { getBattleRng, applyStatChange, emitHpChange, addMod, refreshMaxHp, getStat } from '../core/214-battle-shared.js';
import { pushSkillAnnounce, applyRoleBonusMods } from './305-elite-helpers.js';

function EU() {
    return getGameData().config.energyUlt;
}

// ── 专属奥义触发器（主梁 1）：登记到 core/247 通用触发器名册（kind='energyUlt'），本模块不再私建数组注册表；
//   各角色模块自注册；priority 越大越优先，职业通用奥义 priority=0 ──
const ENERGY_ULT_KIND = 'energyUlt';
export function registerEnergyUlt(spec) {
    if (!spec || typeof spec.match !== 'function' || typeof spec.cast !== 'function') return;
    registerTriggerSpec(ENERGY_ULT_KIND, {
        key: spec.key,
        name: spec.name || '奥义',
        priority: typeof spec.priority === 'number' ? spec.priority : 10,
        match: spec.match,
        cast: spec.cast,
        // 会打死人的奥义：只有带正常攻击 ctx（后续会走 resolveDeaths）时才放，不进 makeStep 开头的 drain
        needsCtx: !!spec.needsCtx,
        // 依赖额外攻击通道（core/234 extraRequests），没有 extraRequests 就保持满能等下一次
        needsExtraRequests: !!spec.needsExtraRequests,
        // 2026-12-29 方案A：needsCtx 里「全场兜底放也不破坏结算」的奥义（炎爆·过载 / 魔化狂潮）——
        //   drain 里允许用 _teams.A/_teams.B 兜底释放（core/210/213 已补 drain 后死亡收口）
        drainOk: !!spec.drainOk
    });
}

function resolveUltHandler(unit) {
    return resolveTriggerSpec(ENERGY_ULT_KIND, unit);
}

// ── 每回合阵营引用（drain 只拿得到 log，靠 227 install hook 注入的 A/B 兜底） ──
let _teams = { A: null, B: null };
function setEnergyTeams(A, B) { _teams = { A: A || null, B: B || null }; }
let _pendingCasts = [];       // 满能待放队列 [{uid}]
let _pendingFacts = [];       // 延迟 fact 队列：回能飘字 / 蓄满战报

function getEnergy(unit) {
    return (unit && unit.state && typeof unit.state._energy === 'number') ? unit.state._energy : 0;
}

function allUnitsOf(ctx) {
    const seen = new Set();
    const out = [];
    for (const arr of [ctx && ctx.allySide, ctx && ctx.enemySide, ctx && ctx.A, ctx && ctx.B, _teams.A, _teams.B]) {
        if (!Array.isArray(arr)) continue;
        for (const u of arr) {
            if (u && !seen.has(u.uid)) { seen.add(u.uid); out.push(u); }
        }
    }
    return out;
}

function findAliveByUid(uid) {
    return allUnitsOf(null).find(u => u && u.uid === uid && u.alive) || null;
}

// 对手阵营：AFTER_ATTACK / AFTER_DAMAGE_APPLIED 的 allySide 是「出手方视角」——按单位归属判定，不能按 camp
function enemiesOf(unit, ctx) {
    if (ctx && Array.isArray(ctx.allySide) && ctx.allySide.includes(unit)) return ctx.enemySide || [];
    if (ctx && Array.isArray(ctx.enemySide) && ctx.enemySide.includes(unit)) return ctx.allySide || [];
    const A = (ctx && ctx.A) || _teams.A;
    return resolveTargetRelation(unit, A) === 'enemy' ? (A || []) : (_teams.B || []);
}

function buildViewCtx(raw) {
    const A = (raw && raw.A) || _teams.A || null;
    const B = (raw && raw.B) || _teams.B || null;
    return {
        log: (raw && raw.log) || null,
        A, B,
        allySide: raw && raw.allySide,
        enemySide: raw && raw.enemySide,
        extraRequests: (raw && raw.extraRequests) || null,
        fromDrain: !!(raw && raw.fromDrain),
        raw: raw || null
    };
}

function announce(view, unit, handler, note, extra) {
    if (!view || !view.log || !unit) return;
    pushSkillAnnounce(view.log, unit, handler.name || '奥义', note, {
        floatText: '⚡奥义',
        floatUid: unit.uid,
        energyUlt: true,
        needsSeparator: true,
        separatorForce: true,
        ...(extra || {})
    });
}

// 给角色模块 cast(unit, ctx, api) 用的工具箱（各角色模块只管效果本身，不用自己 import 十几条底层 API）
export function getEnergyUltKit() {
    return { EU, getStat, getBattleRng, applyStatChange, emitHpChange, addMod, refreshMaxHp, applyRoleBonusMods, pushSkillAnnounce };
}

function makeApi(unit, handler, view) {
    return {
        ...getEnergyUltKit(),
        units: () => allUnitsOf(view),
        enemies: () => enemiesOf(unit, view).filter(u => u && u.alive),
        findUnit: (uid) => allUnitsOf(view).find(u => u && u.uid === uid && u.alive) || null,
        announce: (note, extra) => announce(view, unit, handler, note, extra)
    };
}

// ── 延迟 fact 队列（回能飘字 / 蓄满战报）：统一由 drain 带 log 收口 ──
function queueGainFloat(unit, gain) {
    if (!unit || !(gain > 0)) return;
    _pendingFacts.push({ kind: 'float', uid: unit.uid, name: unit.name, camp: unit.camp, text: `+${gain}⚡` });
}
function queueFullLine(unit) {
    if (!unit) return;
    const max = EU().max;
    _pendingFacts.push({ kind: 'line', uid: unit.uid, name: unit.name, camp: unit.camp, text: `⚡ ${unit.name} 能量蓄满（${max}/${max}）` });
}
function flushEnergyFacts(log) {
    if (!log || _pendingFacts.length === 0) return;
    const items = _pendingFacts.splice(0);
    for (const it of items) {
        const unit = findAliveByUid(it.uid);
        if (unit) {
            const opts = it.kind === 'line'
                ? { note: it.text, data: { needsSeparator: false } }
                : { note: '', data: { floatText: it.text, floatUid: it.uid, line: false, needsSeparator: false } };
            pushSkillAnnounce(log, unit, '能量', opts.note, opts.data);
        } else {
            // 单位已不在场上（阵亡/退场）：直接补一条最小 fact，避免整批丢弃导致后面的飘字消失
            const data = {
                unitName: it.name, unitUid: it.uid, camp: it.camp, skillName: '能量', label: '能量',
                note: it.kind === 'line' ? it.text : '',
                needsSeparator: false,
                ...(it.kind === 'line' ? {} : { floatText: it.text, floatUid: it.uid, line: false })
            };
            try { pushFact(log, FACT_TYPES.SKILL_ANNOUNCE, data); } catch (e) { /* 忽略 */ }
        }
    }
}

// ── 释放核心：先清零再执行，失败退回原值（防内嵌 applyStatChange 重入导致重复放/多扣能量） ──
function executeCast(unit, handler, view) {
    if (view.log) flushEnergyFacts(view.log);
    const prev = getEnergy(unit);
    unit.state._energy = 0;
    let ok = false;
    try {
        ok = !!handler.cast(unit, view, makeApi(unit, handler, view));
    } catch (e) {
        ok = false;
        if (typeof console !== 'undefined' && console.error) console.error('[能量奥义] 执行异常:', handler.key, e);
    }
    if (!ok) {
        unit.state._energy = prev;
        unit._energyHold = true;
        return false;
    }
    unit._energyHold = false;
    emitHpChange(unit);
    return true;
}

// 满能量 → 自动释放（统一入口）。raw 可为 null（drain 场景通过 view.fromDrain 区分）
function tryCastUlt(unit, raw) {
    if (!unit || !unit.alive) return false;
    if (getEnergy(unit) < EU().max) return false;
    const handler = resolveUltHandler(unit);
    if (!handler) return false;
    const view = buildViewCtx(raw);
    if (handler.needsExtraRequests && !Array.isArray(view.extraRequests)) return false;
    if (handler.needsCtx && view.fromDrain && !handler.drainOk) return false;
    return executeCast(unit, handler, view);
}

function queuePendingCast(unit) {
    if (!unit || !unit.uid) return;
    unit._energyHold = true;
    if (!_pendingCasts.some(e => e.uid === unit.uid)) _pendingCasts.push({ uid: unit.uid });
}

// 219 回合 fact 收口钩子（core/210 makeStep / 回合末、core/213 resolveDeaths 都会调）：drain 只带 log
function drainEnergyUltPending(log) {
    if (!log) return;
    flushEnergyFacts(log);
    if (_pendingCasts.length === 0) return;
    const list = _pendingCasts.splice(0);
    for (const it of list) {
        const unit = findAliveByUid(it.uid);
        if (!unit) continue;
        if (getEnergy(unit) < EU().max) continue;
        const handler = resolveUltHandler(unit);
        if (!handler) continue;
        // 依赖额外攻击通道（远程·追击）/ 会打死人且未声明 drainOk（妹·天罗地网）：drain 里不放，保持满能，等下一次带 ctx 的攻击时机（retryFull）
        if (handler.needsExtraRequests || (handler.needsCtx && !handler.drainOk)) {
            unit._energyHold = true;
            continue;
        }
        const view = buildViewCtx({ log, fromDrain: true });
        executeCast(unit, handler, view);
    }
    flushEnergyFacts(log);
}

function gainEnergy(unit, amount, raw, fromSanDuShare) {
    if (!unit || !unit.alive || !(amount > 0)) return;
    const cfg = EU();
    const before = getEnergy(unit);
    if (before >= cfg.max) {
        // 已满但之前没能释放（小昭·姊未附身 / 远程缺额外攻击通道 / 满能挂起）：这次有出手/受击机会再试一次
        retryFull(unit, raw);
        return;
    }
    const after = Math.min(cfg.max, before + amount);
    const gained = after - before;
    unit.state._energy = after;
    if (after < cfg.max) unit._energyHold = false;
    emitHpChange(unit);
    queueGainFloat(unit, gained);
    // 三渡同气连枝：任一人本次实际回能 >0，同阵营另两渡各同步回其 1/2（向下取整）；
    // 共享回能自身不再触发二次扩散（fromSanDuShare=true），避免 0.5 递归无限套娃。
    if (gained > 0 && !fromSanDuShare && isSanDuUnit(unit)) {
        const share = Math.floor(gained / 2);
        if (share > 0) {
            const seen = new Set();
            const A = _teams.A;
            const B = _teams.B;
            for (const u of allUnitsOf(raw)) {
                if (!u || !u.alive || u.uid === unit.uid || seen.has(u.uid)) continue;
                if (!isSanDuUnit(u)) continue;
                const sameSide = (A && B) ? (teamOf(u, A, B) === teamOf(unit, A, B)) : (u.camp === unit.camp);
                if (!sameSide) continue;
                seen.add(u.uid);
                gainEnergy(u, share, raw, true);
            }
        }
    }
    if (after >= cfg.max) {
        queueFullLine(unit);
        // 有 log 的正常战斗时机（出手/受击/闪避）当场放；无 log 的 HP_LOSS_APPLIED 一律挂起，步末 drain 统一带 log 放
        if (raw && raw.log) {
            if (!tryCastUlt(unit, raw)) queuePendingCast(unit);
        } else {
            queuePendingCast(unit);
        }
    }
}

// 对外统一加能入口：供其他角色机制调用（不暴露共享能量内部参数，统一走满能释放/待发队列）
export function grantEnergy(unit, amount, raw) {
    gainEnergy(unit, amount, raw);
}

// 满能重试：任意带 log 的时机都试一次，把 drain 放不了的（远程/妹/姊未附身）补放掉；无 log 不试（防静默放）
function retryFull(unit, raw) {
    if (!unit || !unit.alive) return;
    if (!(raw && raw.log)) return;
    if (getEnergy(unit) < EU().max) { unit._energyHold = false; return; }
    if (!tryCastUlt(unit, raw)) queuePendingCast(unit);
}

// 出手（命中/未命中都算）：出手者 +10；若出手者是「被小昭·姊附身的宿主」，附身中的姊同步 +10
function onAttackAction(attacker, ctx) {
    const cfg = EU();
    if (!attacker || !attacker.alive) return;
    gainEnergy(attacker, cfg.attackGain, ctx);
    for (const u of allUnitsOf(ctx)) {
        if (u.alive && hasHeroFlag(u, 'isXiaoZhaoSister') && u.state && (((getEffectInstance(u, 'butterflyHost') || {}).hostUid) || null) === attacker.uid) {
            gainEnergy(u, cfg.attackGain, ctx);
        }
    }
}

// 受击档随机回能（统一摇号出口）：存活且 hitMin~hitMax >0 才随机加能
function addEnergyRoll(unit, raw) {
    if (!unit || !unit.alive) return;
    const cfg = EU();
    const lo = Math.max(0, cfg.hitMin || 0);
    const hi = Math.max(lo, cfg.hitMax || 0);
    // --no-energy 正评开关把 hitMin/hitMax 置 0：直接早退，别把 0 范围丢给 RNG
    if (!(hi > 0)) return;
    const gain = getBattleRng().nextInt(lo, hi);
    if (!(gain > 0)) return;
    gainEnergy(unit, gain, raw);
}

// 受击回能（统一入口）：存活且本击真的掉血（hp>0）才随机 +hitMin~hitMax
function addHitEnergy(target, raw) {
    if (!target || !target.alive || target.hp <= 0) return;
    addEnergyRoll(target, raw);
}

// 攻击流程命中落地（AFTER_DAMAGE_APPLIED）：掉血才回能（全被护盾/免疫挡成 0 不回）；凌空层数已在 core/258 攻击入口扣
function onDamaged(target, ctx) {
    if (!target || !target.alive) return;
    if (!(ctx && ctx.hpLossApplied > 0)) { retryFull(target, ctx); return; }
    addHitEnergy(target, ctx);
}

// ── 通用职业奥义（无专属奥义者按职业，priority=0） ──
function castDefender(unit, ctx, api) {
    const p = api.EU().generic;
    const healRaw = Math.max(1, Math.round(api.getStat(unit, 'maxHp') * p.defenderHealPct));
    api.applyStatChange(unit, 'hp', healRaw, unit, '奥义·固守');
    api.emitHpChange(unit);
    api.announce(`🛡 回复 ${Math.round(p.defenderHealPct * 100)}% 生命（+${healRaw}）`);
    return true;
}

function castWarrior(unit, ctx, api) {
    const bonus = api.applyRoleBonusMods(unit, unit.role, '奥义·职业精进', 'energyUltRoleBonus');
    api.emitHpChange(unit);
    api.announce(`⚔ 获得一次${unit.role}职业加成（攻+${bonus.atk} 防+${bonus.def} 血+${bonus.maxHp}）`);
    return true;
}

// 远程：随机对一个存活敌人追加一次完整攻击（走 core/234 额外攻击通道，reason 已登记 PASSIVE_ATTACK_POLICY）
function castRanged(unit, ctx, api) {
    const enemies = api.enemies();
    if (enemies.length === 0) return false;
    const target = enemies[api.getBattleRng().nextInt(0, enemies.length - 1)];
    ctx.extraRequests.push({ unit, targetUid: target.uid, reason: 'energyUltVolley', priority: 50 });
    api.announce(`🏹 随机对 ${target.name} 再攻击一次`);
    return true;
}

// 飞行：接下来 3 次被攻击，敌方未命中概率 +30%（core/246 未命中率 + core/258 攻击入口扣层）
function castFlyer(unit, ctx, api) {
    const p = api.EU().generic;
    addEffectInstance(unit, 'energyFlyer', { owner: unit.name, label: '飞行·凌空', rounds: 0, charges: p.flyerCharges });
    api.emitHpChange(unit);
    api.announce(`🕊 接下来 ${p.flyerCharges} 次被攻击，敌方未命中概率 +${Math.round(p.flyerMissChance * 100)}%`);
    return true;
}

function isDefenderUnit(u) { return u && u.role === ROLE_TYPES.DEFENDER; }
function isFlyerUnit(u) { return u && u.role === ROLE_TYPES.FLYER; }
function isRangedUnit(u) {
    const r = u && u.role;
    return r === ROLE_TYPES.RANGED || r === ROLE_TYPES.BUTTERFLY;
}
function isSanDuUnit(u) {
    return !!(u && (u.name === '渡厄' || u.name === '渡劫' || u.name === '渡难'));
}

registerEnergyUlt({ key: 'defender', name: '奥义·固守', priority: 0, match: isDefenderUnit, cast: castDefender });
registerEnergyUlt({ key: 'flyer', name: '奥义·凌空', priority: 0, match: isFlyerUnit, cast: castFlyer });
registerEnergyUlt({ key: 'ranged', name: '奥义·追击', priority: 0, match: isRangedUnit, cast: castRanged, needsExtraRequests: true, needsCtx: true });
registerEnergyUlt({ key: 'sanDuWarrior', name: '奥义·职业精进', priority: 5, match: isSanDuUnit, cast: castWarrior });
registerEnergyUlt({ key: 'warrior', name: '奥义·职业精进', priority: -10, match: (u) => !!u, cast: castWarrior });

function installEnergyUltHooks() {
    const on = (signal, handler) => registerSettlementHook({ when: signal, priority: 33, handler });
    // 每回合 210 clearAll 后由 219 round hook 重挂（顶层直接挂第一回合后失效）
    //   规则表闪避加成：韦一笑·青翼幻影（永久）；凌空走未命中率，不再塞进闪避
    registerDodgeRule((unit) => {
        if (!unit || !unit.alive || !unit.state) return 0;
        return (getEffectInstance(unit, 'energyDodge') || {}).value || 0;
    });

    on(SIGNAL_TYPES.AFTER_ATTACK, (data) => {
        if (!data || !data.unit) return;
        onAttackAction(data.unit, data);
    });

    on(SIGNAL_TYPES.AFTER_MISS, (data) => {
        if (!data || !data.unit) return;
        // AFTER_MISS 在 MISS fact 入 log 之前发：声明行先落 deferredFacts，由 core/209 紧跟 MISS 之后并回
        onAttackAction(data.unit, { ...data, log: data.deferredFacts || data.log });
    });

    on(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, (data) => {
        if (!data || !data.target) return;
        onDamaged(data.target, data);
    });

    // 闪避分支（core/248）：云顶口径「普攻发出去就算出手」→ 被闪避照样给出手者 +10（含附身中姊同步 +10）
    //   ON_DODGE 的 data 带 log/A/B/extraRequests，可直接作为出手 ctx；闪避本身不给闪避方回能
    on(SIGNAL_TYPES.ON_DODGE, (data) => {
        if (!data) return;
        if (data.unit && data.unit.alive) onAttackAction(data.unit, data);
    });

    // 受击回能·非攻击来源（core/237 掉血唯一咽喉 HP_LOSS_APPLIED）：
    //   云顶口径「敌方造成的伤害落身上掉血就回能，不分来源」→ 技能直伤/反伤/闪避反击/中毒等都在这里算；
    //   普攻主伤害 reason==='攻击伤害' 由 AFTER_DAMAGE_APPLIED 那口统一加，这里跳过防双计。
    //   此载荷无 log / A / B：回能飘字与满能释放先入队列，步末由 drainEnergyUltPending 带完整 log 收口。
    on(SIGNAL_TYPES.HP_LOSS_APPLIED, (data) => {
        if (!data || !data.target) return;
        const t = data.target;
        if (data.reason === '攻击伤害') return;
        // 空闻业火：全场无差别灼烧，但中招掉血就是受击 → 敌我双方（含空闻自己）都按受击回能
        if (data.reason === '业火焚身') {
            if (data.dmg > 0 && t.alive && t.hp > 0) addHitEnergy(t, { log: null, A: _teams.A, B: _teams.B });
            return;
        }
        if (!(data.dmg > 0)) return;
        const src = data.source;
        if (!src || src.uid === t.uid) return;
        const A = _teams.A;
        const B = _teams.B;
        const sameSide = (A && B) ? (teamOf(src, A, B) === teamOf(t, A, B)) : (src.camp === t.camp);
        if (sameSide) return;
        // 周芷若·九阴白骨爪：每爪真实掉血，施法者与受击方各按受击档随机回能；受击方死亡那一下只有施法者回
        const isBoneClaw = data.reason === '九阴白骨爪' || data.reason === '白骨爪斩杀';
        if (isBoneClaw && hasHeroFlag(src, 'isZhouZhiruo')) {
            addEnergyRoll(src, { log: null, A, B });
        }
        if (!t.alive || t.hp <= 0) return;
        addHitEnergy(t, { log: null, A, B });
    });

    // 击杀回能（V2.11.0）：每击杀 1 个敌方「非召唤角色」→ 凶手 +killGain 能量（默认 10）。
    //   口径同飞行·猎杀：deathKiller.killerUid 由 core/237 致死出口写入，_killCredit=false 的毒死/反伤死/自损死不算击杀；
    //   同阵营误杀不计、召唤物（拒马/狮子/周芷若/魔化幻影等）不计、凶手须存活。
    //   与 HP_LOSS_APPLIED 一样 raw 不带 log：飘字 / 蓄满 / 待发全部入队，步末 drain 统一带 log 收口，不在死亡结算里重入释放。
    on(SIGNAL_TYPES.ON_UNIT_DEATH, (data) => {
        if (!data || !Array.isArray(data.deadUnits)) return;
        const cfg = EU();
        const killGain = cfg.killGain || 0;
        if (!(killGain > 0)) return;
        const A = _teams.A;
        const B = _teams.B;
        const pool = [];
        const seen = new Set();
        for (const arr of [data.allySide, data.enemySide, A, B]) {
            if (!Array.isArray(arr)) continue;
            for (const u of arr) {
                if (u && u.uid && !seen.has(u.uid)) { seen.add(u.uid); pool.push(u); }
            }
        }
        for (const dead of data.deadUnits) {
            if (!dead || isSummonUnit(dead)) continue;
            if (dead.state && dead.state._killCredit === false) continue;
            const killerUid = (getEffectInstance(dead, 'deathKiller') || {}).killerUid;
            if (!killerUid) continue;
            const killer = pool.find(u => u.uid === killerUid);
            if (!killer || !killer.alive || killer.uid === dead.uid) continue;
            if (A && B && teamOf(killer, A, B) === teamOf(dead, A, B)) continue;
            gainEnergy(killer, killGain, { log: null, A, B });
        }
    });
}

// 回合安装：每回合注入最新 A/B（core/227 installRoundMechanics 里 eventBus.clearAll 之后调用）
registerRoundInstallHook('energyUltTeams', ({ A, B }) => {
    setEnergyTeams(A, B);
    _pendingCasts = [];
    _pendingFacts = [];
});
// 步末 fact 收口（模块顶层注册一次，不被 clearAll 清）
registerRoundFactDrainHook('energyUltPending', drainEnergyUltPending);
registerRoundHook(installEnergyUltHooks);

// P0 第三批：飞行·凌空的未命中修正与被攻击扣层由本模块向 219 注册，core/246、core/258 不点名具体效果实例
registerMissChanceModifierProvider('energyUltFlyerMiss', (unit, target) => {
    const inst = target ? getEffectInstance(target, 'energyFlyer') : null;
    const left = (inst && inst.charges) || 0;
    if (!(left > 0)) return null;
    const pct = Math.round(((getGameData()?.config?.energyUlt?.generic?.flyerMissChance) || 0) * 100 * 10) / 10;
    return pct > 0 ? { label: '凌空×' + left, value: pct } : null;
});
registerAttackAttemptHook('energyUltFlyerCharges', {
    peek(target) {
        const inst = target ? getEffectInstance(target, 'energyFlyer') : null;
        return (inst && inst.charges) || 0;
    },
    consume(target) {
        const inst = target ? getEffectInstance(target, 'energyFlyer') : null;
        if (!inst || !(inst.charges > 0)) return;
        if (inst.charges - 1 > 0) updateEffectInstance(target, 'energyFlyer', { charges: inst.charges - 1 });
        else removeEffectInstance(target, 'energyFlyer');
    }
});