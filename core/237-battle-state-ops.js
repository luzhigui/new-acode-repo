import { getStateBaseAtk, getStateBaseDef, getStateBaseMaxHp, getStatePermShield, getStateShield, setStateBaseAtk, setStateBaseDef, setStateBaseMaxHp } from './218-state-keys.js';
// core/237-battle-state-ops.js — 战斗状态变更收口（applyStatChange/killUnit/refreshMaxHp/rebasePanel/previewHeal 等），从 core/214 拆出
// 预估字节数：约 19.7 KB（20139 字节）
// V1.2.7 | 2027-01-01 P0 第三批：回血乘数/禁疗旗/致命归因改走 219 模块钩子，核心不点名具体效果实例
// V1.2.6 | 2026-12-30 第十三批：角色私旗/关系账本迁入 core/248 效果实例
// V1.2.5 | 2026-12-29 击杀归因（原 _killerUid）迁入效果实例 deathKiller.killerUid
// V1.2.4 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.2.4（本轮核心改动为架构迁移/拆分收口）
// V1.2.0 | 2026-12-25 阶段 1.1：属性直写收口到 withStatWrite（applyStatChange/refreshMaxHp/rebasePanel）
// V1.1.1 | 2026-12-25 HP_CHANGE 事件补传 _shieldExtra，四池护盾变更状态账完整
// V1.1.0 | 2026-12-25 3be5e55c 技能交互骨架：接入 core/247-ability-context.js 的 noteEffect
// V1.0.0 | 2026-12-24 从 core/214-battle-shared.js 拆出；钩子槽随本文件走，暂不改调用方
import { isDeadFlag, setDeadFlag, isPendingDeath, setPendingDeath } from './218-state-keys.js';
export const VER = 'core/237-battle-state-ops.js V1.2.9';
// V1.2.9 | 2027-01-02 第十九批：飞天无敌 hp 拦截改读 219 空中形态提供者，不再直读 _spiderFlying
// V1.2.8 | 2027-01-01 第十七批：胡青牛见死不救减疗改走 219 阶段减疗提供者，核心不点名 _huQingNiuField
import { CONFIG } from './201-config-5v5.js';
import { eventBus } from '../infra/101-event-bus.js';
import { UNIT_EVENT_TYPES, SIGNAL_TYPES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { emitCoreEvent, recordCombatStat } from './235-combat-stats.js';
import { getStat, addMod, recordHpAudit, withStatWrite } from './236-stat-mods.js';
import { noteEffect } from './247-ability-context.js';
import { getPoisonPayload } from './248-effect-instances.js';
import { getHealMultiplierProviders, getHealReduceFlagProviders, getHealFieldReduceProviders, getLethalBlowHooks, getAirborneState } from './219-mechanic-registry.js';
import { getExtraShieldPool } from './229-battle-shield-ops.js';

const C = CONFIG;

export function finalizeDeaths(team) {
    for (const u of team) {
        if (u.hp <= 0 && u.alive) {
            killUnit(u, null, '死亡结算');
            u.alive = false;
            setDeadFlag(u, true);
            if (!u.state._deathTime) u.state._deathTime = Date.now();
            emitCoreEvent(u, UNIT_EVENT_TYPES.HP_CHANGE, { hp: u.hp, maxHp: u.maxHp, alive: false, atk: u.atk, def: u.def, _isDead: true });
        }
    }
}

// ── 次数限制原语（V6.4.18）──
// 语义：'round' = 每回合一次（跨回合自动清）。
// 为什么挂在单位对象上而不是 state：
//   _trig_xxx 是动态 key，进 state 会撞 core/218 的 assertStateFullyRegistered 断言（clone 时当场炸）。
// 为什么能自动清：
//   Unit.clone() 的通用循环跳过所有 `_` 前缀顶层字段（core/202），所以 _triggers 每回合 clone 后自然丢失，
//   正好是「每回合一次」想要的语义。
// ⚠ 整场累计版（_triggersPersist）需要 clone 显式保留，clone 目前做不到（会静默丢）→ 暂不提供，
//   等 clone 增加保留列表后再开，避免「整场限制」失效却查不出来。
// 调用方约定：
//   if (!canTrigger(u, 'xxx')) return; markTriggered(u, 'xxx');
export function canTrigger(unit, key) {
    if (!unit) return false;
    return !(unit._triggers && unit._triggers[key]);
}
export function markTriggered(unit, key) {
    if (!unit) return;
    unit._triggers = unit._triggers || {};
    unit._triggers[key] = true;
}

// P0 第三批：回血打折统一从模块钩子取乘数（截脉/反伤抑疗等），核心不再点名具体效果实例
function collectHealMultipliers(unit) {
    const out = [];
    for (const fn of getHealMultiplierProviders()) {
        try {
            const v = fn(unit);
            for (const f of (Array.isArray(v) ? v : [v])) {
                if (typeof f === 'number' && f > 0 && f !== 1) out.push(f);
            }
        } catch (e) { /* 机制侧异常不打断回血 */ }
    }
    return out;
}
function hasHealReduceFlag(unit, baseFlag) {
    if (baseFlag) return true;
    for (const fn of getHealReduceFlagProviders()) {
        try { if (fn(unit)) return true; } catch (e) { /* 机制侧异常不打断回血 */ }
    }
    return false;
}

// 治疗预演：返回「这次治疗实际能落多少」，口径与 applyStatChange 内部完全一致
//   （截脉 → 寒毒抑疗 → maxHp 溢出夹取）。所有治疗类 factData / 文案 / 飘字都该用它，
//   否则声明值会被打折落地，出现「战报写 +42、血条只跳 +21」的假账。
// 注意：同一帧连续多次治疗时，后一次的可用空间按「前一次已落」计算——调用方按声明顺序调即可。
export function previewHeal(target, raw, rawOnly = false) {
    if (!target || !(raw > 0)) return 0;
    let applied = raw;
    const st = target.state;
    for (const f of collectHealMultipliers(target)) applied = Math.round(applied * f);
    if (st) {
        const xp = getPoisonPayload(target, '_xuanmingPoison'), hd = getPoisonPayload(target, '_hlsHanDu'), bd = getPoisonPayload(target, '_bengHanDu');
        const poisoned = (xp && xp.remaining > 0 && (xp.stacks || 1) > 0)
            || (hd && hd.remaining > 0 && (hd.stacks || 1) > 0)
            || (bd && bd.remaining > 0 && (bd.stacks || 1) > 0)
            || hasHealReduceFlag(target, false);          // 拼命弟子等：禁疗统一走 CONFIG.HEAL_REDUCE_MULT（减疗 33%）
        if (poisoned) applied = Math.round(applied * C.HEAL_REDUCE_MULT);
        // 阶段减疗提供者（如胡青牛·见死不救）：保持旧顺序在寒毒/统一减疗旗之后单独 round
        for (const fn of getHealFieldReduceProviders()) {
            try { if (fn(target)) applied = Math.round(applied * C.HEAL_REDUCE_MULT); } catch (e) { /* 机制侧异常不打断回血 */ }
        }
    }
    // rawOnly=true：只打折、不夹 maxHp 溢出——供「满血转护盾」类机制拿应发额度
    if (rawOnly) return Math.max(0, Math.floor(applied));
    return Math.max(0, Math.floor(Math.min(applied, target.maxHp - target.hp)));
}

// isHeal=false：本次 hp 抬升不是「治疗/吸血回复」语义（形态变换、生命上限同步、伤害回退、复活落账），
//   不吃杨逍截脉的减疗。默认 true = 正常治疗语义。
// ignoreCap=true：**只由 killUnit 使用**——死亡收口的「把血归零」不是一次受伤，不吃 _dmgCap
//   （否则被截在 0 以上 → 出现 alive=false 却 hp=97 的分裂状态；fuzz s76/r35 平局清算即此路径）。
//   任何其它直扣血出口都不得传 true，否则 _dmgCap 形同废止。
// 掉血即时钩子（全局唯一）：由 buff 机制侧注册，applyStatChange 所有 hp 负向落账后回调。
//   只传 unit（不带日志）——日志由注册方挂队列，由回合侧按步收口。
let _hpLossHook = null;
export function setHpLossHook(fn) { _hpLossHook = typeof fn === 'function' ? fn : null; }
// 回血前置钩子（张松溪·智取抢血）：不走 EFFECT_TYPES.HEAL 声明的直回血出口（飞行再生/休息回复…）
//   在 applyStatChange 之前先过它，返回实际可落账的值。core 不反向 import modules，故由 341 注册。
let _healStealHook = null;
export function setHealStealHook(fn) { _healStealHook = typeof fn === 'function' ? fn : null; }
export function stealHealByHook(unit, amount, A, B, log) {
    if (!(amount > 0) || !_healStealHook) return amount;
    try { return _healStealHook(unit, amount, A, B, log); } catch (e) { return amount; }
}
// 护盾前置钩子（张松溪·智取抢盾）：护盾入池前先过它，返回实际留给原主的护盾值。
//   core 不反向 import modules，故由 341 自注册；未注册时原样返回（等价未触发智取）。
let _shieldStealHook = null;
export function setShieldStealHook(fn) { _shieldStealHook = typeof fn === 'function' ? fn : null; }
export function stealShieldByHook(unit, amount, A, B, log) {
    if (!(amount > 0) || !_shieldStealHook) return amount;
    try { return _shieldStealHook(unit, amount, A, B, log); } catch (e) { return amount; }
}
// 毒被免疫拦下（331 dotTick / 319 寒毒 / 339 蹦蹦毒 三处统一回调）：防化弟子用它做「拦一次毒回一次奶」。
//   core 不反向 import modules，故由 modules/340 注册。ctx 透传结算期的 declarations/log/A/B。
let _poisonBlockedHook = null;
export function setPoisonBlockedHook(fn) { _poisonBlockedHook = typeof fn === 'function' ? fn : null; }
export function poisonBlockedByHook(target, ctx) {
    if (!_poisonBlockedHook || !target) return;
    try { _poisonBlockedHook(target, ctx || {}); } catch (e) { /* 机制侧异常不打断结算 */ }
}

export function applyStatChange(target, field, delta, source, reason, record = true, isHeal = true, ignoreCap = false, ignoreHealReduce = false, damageType = null) {
    // ignoreHealReduce（2026-11-17 老板拍板）：真实吸血通道——跳过截脉/寒毒抑疗打折（庄铮断锤免疗不受此旗影响，那是免疫不是抑疗）
    if (delta === 0 || !target || !target.alive) return false;
    // 天上无敌：小昭·妹飞天期间免疫一切 hp 伤害（正规攻击另有 BEFORE_DAMAGE_APPLY 免疫声明，
    //   这里兜住毒/反弹/自伤这类直扣血路径）。只挡掉血不挡治疗。
    if (field === 'hp' && delta < 0 && getAirborneState(target).spiderFlying) return false;
    // 断锤三式·异常状态（庄铮）：保命触发后（_dmgCap 生效）不接受任何回血——
    //   老板口径 2026-11-09：免疫/异常状态单位不能被治疗（与斩杀同口径，同读 _dmgCap）。
    //   收口在所有 hp 正向落账处（吸血/回血/生生不息/布袋放生/休息回复…），不做逐出口修改。
    if (field === 'hp' && delta > 0 && isHeal && target.state && target.state._dmgCap > 0) return false;
    // 拼命弟子：禁疗不是「拒疗」——与截脉/寒毒同口径打折（读 CONFIG.HEAL_REDUCE_MULT），在下面的统一打折块里处理
    // 杨逍·点穴截脉（反治疗）：被点穴目标眩晕解除后 rounds 回合内，受到的治疗/吸血回复按 ratio 打折。
    //   单点收口在所有 hp 正向落账处——全库 10+ 个治疗出口（吸血/回血/生生不息/快乐回血/飞行再生/休息回复/
    //   反弹回复/乾坤衍生…），逐个改必漏；ratio 与 rounds 由 modules 侧从 content 写进 core/248 效果实例 jinMai，此处只读。
    let applied = delta;
    // 单次受伤上限（庄铮·断锤三式，字段 _dmgCap 单一来源）：收口所有直扣血出口
    //   （毒/反弹/真伤/自伤）。正规攻击路径会先在 core/212 applyAttackResult 截断 hpLoss，
    //   那里必须在死亡标记之前截，故两处都读同一字段、只各截一次。
    if (field === 'hp' && delta < 0 && !ignoreCap && target.state && target.state._dmgCap > 0) {
        applied = Math.max(delta, -target.state._dmgCap);
    }
    // 打折口径收口到 previewHeal（公式单点维护，文案/飘字同源）。
    //   注意这里不夹 maxHp 溢出——applyStatChange 下面本来就会夹，重复夹会改变「溢出前」的中间值。
    if (isHeal && field === 'hp' && delta > 0) {
        applied = delta;
        if (!ignoreHealReduce) {
            for (const f of collectHealMultipliers(target)) applied = applied * f;
            if (target.state) {
                const xp = getPoisonPayload(target, '_xuanmingPoison');
                const hd = getPoisonPayload(target, '_hlsHanDu');
                const bd = getPoisonPayload(target, '_bengHanDu');
                const poisoned = (xp && xp.remaining > 0 && (xp.stacks || 1) > 0)
                    || (hd && hd.remaining > 0 && (hd.stacks || 1) > 0)
                    || (bd && bd.remaining > 0 && (bd.stacks || 1) > 0)
                    || hasHealReduceFlag(target, false); // 拼命弟子禁疗（与寒毒/截脉共用统一乘数）
                if (poisoned) applied = applied * C.HEAL_REDUCE_MULT;
                // 阶段减疗提供者（如胡青牛·见死不救）：与既有寒毒同写法，不额外 round
                for (const fn of getHealFieldReduceProviders()) {
                    try { if (fn(target)) applied = applied * C.HEAL_REDUCE_MULT; } catch (e) { /* 机制侧异常不打断回血 */ }
                }
            }
        }
    }
    const oldVal = target[field];
    // 实数累加：内部不再截到 0.1 格（面板只显示取整值，见 infra/102 fmtNum）
    const stepped = target[field] + applied;
    withStatWrite(target, () => {
        target[field] = field === 'hp' ? Math.min(target.maxHp, Math.max(0, stepped)) : stepped;
        if (field === 'hp' || field === 'maxHp') target[field] = Math.max(0, target[field]);
    });
    // 技能卡账本（2026-12-25）：血量真的变了就自动记一笔（技能无需自己喊一声）
    if (field === 'hp' && target.hp !== oldVal) {
        noteEffect('hp', { targetUid: target.uid, targetName: target.name, delta: target.hp - oldVal, source: source && source.name });
    }
    if (field === 'hp' && delta < 0) {
        // 伤害类型标签（瞬时字段）：不进 state / 不登记 218，只给同一帧的监听器读；
        //   调用方没传就兜底 TRUE（= 直扣真伤），保证任何漏网扣血路径也有标签。
        target._lastDamageType = damageType || DAMAGE_TYPES.TRUE;
    }
    if (field === 'hp' && record) {
        // 承伤记全额，输出记实际值；治疗记产出者，溢出不记
        const actualDelta = target.hp - oldVal;
        if (delta < 0) {
            recordCombatStat(source, target, 'damage', {
                rawAmount: Math.abs(delta),
                actualAmount: Math.abs(actualDelta)
            });
        } else if (actualDelta > 0) {
            recordCombatStat(source, target, 'heal', {
                actualAmount: actualDelta
            });
        }
    }
    if (field === 'hp' && target.hp < oldVal) {
        // 2026-11-21 老板拍板：承伤期间所有实扣伤害都进承伤桶（毒掉血/圣火令/反弹/溅射…全走本咽喉统一广播实扣值）。
        //   寒离飒桶改单监听本信号；旧 AFTER_DAMAGE/CLAW 两个入桶口同日撤除防双计。
        eventBus.emit(SIGNAL_TYPES.HP_LOSS_APPLIED, { target, dmg: Math.abs(target.hp - oldVal), source, reason });
    }
    if (field === 'hp' && target.hp <= 0) {
        setPendingDeath(target, true);
        if (!target.state._deathTime) target.state._deathTime = Date.now();
        // 击杀者记账（唐文亮·同归于尽反噬击杀者用）：存 uid 不存引用（战报快照深拷/JSON 序列化会炸引用）。
        //   source 为空（死亡结算/自损）不写入；有 source 即覆盖 = 补刀者算最后一击的凶手
        // 只在「血从 >0 被打到 ≤0」的那一下记账，后续任何对尸体的扣血都不覆盖
        if (source && source.uid && oldVal > 0) {
            for (const fn of getLethalBlowHooks()) {
                try { fn(target, { source, oldVal, damageType }); } catch (e) { /* 机制侧异常不打断结算 */ }
            }
            // 毒死 / 反伤死 / 自损死不算击杀；_killerUid 照写供追溯（唐文亮、周颠读它找凶手）
            const dt = damageType || DAMAGE_TYPES.TRUE;
            target.state._killCredit = (dt !== DAMAGE_TYPES.DOT && dt !== DAMAGE_TYPES.REFLECT && dt !== DAMAGE_TYPES.SELF);
        }
    }
    if (field === 'hp' && target.hp < oldVal && target.hp > 0 && target.alive && _hpLossHook) {
        // 掉血即时钩子（背水一战等「挨打立刻触发」类机制）：收口全部扣血出口——
        //   AFTER_DAMAGE_APPLIED 只覆盖正规攻击，反击/白骨爪/毒/圣火令/反弹都不发那条信号，
        //   旧版只挂信号 → 这些路径跌破阈值只能等下一回合开始才触发（老板 2026-11-19 报）。
        try { _hpLossHook(target); } catch (e) { /* 机制异常不得打断扣血 */ }
    }
    emitCoreEvent(target, UNIT_EVENT_TYPES.HP_CHANGE, {
        hp: target.hp, maxHp: target.maxHp, alive: target.alive,
        atk: target.atk, def: target.def, _isDead: isDeadFlag(target) || false,
        dmgDealt: target.dmgDealt, dmgTaken: target.dmgTaken,
        healDone: target.healDone, reboundDone: target.reboundDone,
        leechDone: target.leechDone, dodgeCount: target.dodgeCount,
        critCount: target.critCount, survivedRounds: target.survivedRounds,
        _baseAtk: getStateBaseAtk(target), _baseDef: getStateBaseDef(target), _baseMaxHp: getStateBaseMaxHp(target),
        _shield: getStateShield(target) || 0, _shieldExtra: getExtraShieldPool(target), _permShield: getStatePermShield(target) || 0
    });
    return isPendingDeath(target) || false;
}

// 死亡收口唯一出口（第 184 轮）：所有「直接把血归零」的调用点都必须走这里，禁止各自
//   applyStatChange(..., ignoreCap=true)（今天已经漏过一处：白骨爪斩杀被 _dmgCap 截成 1 点血）。
// 内部固定三件事：
//   ① ignoreCap=true —— 归零血不是一次受伤，不吃 _dmgCap（庄铮·断锤三式）；
//   ② recordHpAudit(group='death') —— 账本记实际落地值，逐步真值对照可核对「归零」这笔；
//   ③ _pendingDeath=true —— 只标待死，善后（alive=false / 死亡信号）仍由 resolveDeaths /
//      finalizeDeaths 统一裁定（保留「替死」清标记取消死亡的语义）。
// record 沿用旧口径：有击杀者（真伤/斩杀）记战斗统计，无 source（死亡结算清场）不记。
// 飞天无敌（_spiderFlying）会让归零扣血失效：此时 hp 仍 >0，绝不挂 _pendingDeath
//   （否则又造出 alive=false 却 hp>0 的分裂状态）。
export function killUnit(target, source, reason) {
    if (!target || !target.alive) return false;
    const before = target.hp;
    if (before > 0) {
        applyStatChange(target, 'hp', -before, source || null, reason || '死亡结算', !!source, true, true);
        if (target.hp > 0) return false;
        recordHpAudit(target, 'death', target.hp - before, reason || '死亡结算');
    }
    setPendingDeath(target, true);
    return true;
}

// maxHp 词条化：所有 maxHp 变更走 addMod('maxHp')，本函数把 unit.maxHp 从 getStat 同步过来，
// 并按"升则等量加、降则等比降"缩放 hp。addMod 后 / 移除词条后都应调用本函数。
export function refreshMaxHp(target, source, reason, opts = {}) {
    if (!target || !target.alive) return;
    const oldMaxHp = target.maxHp;
    if (oldMaxHp <= 0) return;
    // 上限保留实数（旧实现在此 floor 到整数，把 0.3 血上限加成直接抹平）
    const newMaxHp = Math.max(1, getStat(target, 'maxHp'));
    if (newMaxHp === oldMaxHp) return;
    const oldHp = target.hp;
    withStatWrite(target, () => { target.maxHp = newMaxHp; });
    let newHp;
    // 等比缩放保留实数；oldMaxHp>0 已由上方守卫，不会除零
    if (newMaxHp > oldMaxHp) {
        newHp = oldHp + (newMaxHp - oldMaxHp);
    } else {
        newHp = oldHp * (newMaxHp / oldMaxHp);
    }
    newHp = Math.min(newHp, target.maxHp);
    const delta = newHp - oldHp;
    if (newHp <= 0) {
        killUnit(target, null, 'maxHp变更致死');
    } else if (delta !== 0) {
        // 2026-12-23 条款3收口：上限变更衍生补血默认走禁疗守卫（isHeal=true）；断锤保命自身（337）以 bypassHealGuard 显式绕过。
        applyStatChange(target, 'hp', delta, source, reason, false, !(opts && opts.bypassHealGuard));
    }
}

// 面板换底唯一出口（形态变换类：336 现原形→成昆；以后的换面板机制同走这里）。
//   只换「底数」——m / _baseAtk / _baseDef / _baseMaxHp / _initAtk / _initDef / _initMaxHp；
//   已有 _mods（addMod/buff/光环）一格不动，新底数由 getStat 现算叠加。
//   血量口径：ratio 是调用方算好的「换底瞬间 hp/maxHp」，换算到新上限，不引入固定百分比常量。
//   _hpDmgRatio 刻意不跟随模板（沿用换底前的比例），与 336 现状逐位一致；要跟随模板须先拍板。
//   不套 applyStatChange：形态换算不是受伤/治疗语义，且它的 floor 落账会把 tenth 差值丢 0.1
//   （实测 13% 的 (旧血, 新血) 组合会少一格），故在同一出口内精确落血 + 记 hp 审计。
export function rebasePanel(target, tpl, ratio, reason) {
    if (!target || !tpl || !target.alive) return false;
    const beforeHp = target.hp;
    target.m = tpl.m;
    setStateBaseAtk(target, getStateBaseAtk(tpl));
    setStateBaseDef(target, getStateBaseDef(tpl));
    setStateBaseMaxHp(target, getStateBaseMaxHp(tpl));
    target.state._initAtk = tpl.state._initAtk;
    target.state._initDef = tpl.state._initDef;
    target.state._initMaxHp = tpl.state._initMaxHp;
    withStatWrite(target, () => {
        target.atk = getStateBaseAtk(tpl);
        target.def = getStateBaseDef(tpl);
        target.maxHp = getStat(target, 'maxHp');
    });
    target.hp = Math.max(1, Math.round(ratio * target.maxHp * 10) / 10);
    emitCoreEvent(target, UNIT_EVENT_TYPES.HP_CHANGE, {
        hp: target.hp, maxHp: target.maxHp, alive: target.alive, role: target.role,
        atk: target.atk, def: target.def,
        _baseAtk: getStateBaseAtk(target), _baseDef: getStateBaseDef(target), _baseMaxHp: getStateBaseMaxHp(target)
    });
    const delta = target.hp - beforeHp;
    if (delta !== 0) recordHpAudit(target, 'panelRebase', delta, reason || '面板换底');
    return true;
}
