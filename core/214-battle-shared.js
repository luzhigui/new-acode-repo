// core/214-battle-shared.js — 属性词条系统 + 战斗状态收口（addMod / getStat / applyStatChange / killUnit / refreshMaxHp）
// V6.6.0 | 2026-12-09 mul 词条改为连乘并加 5% 乘区下限（修摄魂+妒心奇毒叠加把攻防压到负数）
// V6.4.15 | 2026-11-20 断锤锁血期 maxHp 加保命下限（不得低于 _maxHpLock），修「保留 6 点」实际只剩 2.9
// V6.4.16 | 2026-11-29 新增 getTimedShieldTotal：限时护盾（胡青牛见死不救）求和，供 UI 白条与斩杀有效血量使用
// V6.4.20 | 2026-12-02 新增 absorbNineYangShield：张无忌用九阳 _permShield 替 2/4/6/8 号位队友挡剩余伤害
// V6.6.1 | 2026-12-14 recordHpAudit 增记落地血量 hpAfter + 认领标记：供 core/209 静默回血审计认领
//   「回血事件晚一组落地」的账，修峨眉守望反击组重复补「🩹 静默回复」。
export const VER = 'core/214-battle-shared.js V6.6.1';
// V6.5.0 | 2026-12-04 新增 isSisterHexEnhanced(team)：姐姐强化判定唯一入口（含小昭·妹姊影窗口，ablation 内置）
// V6.4.19 | 2026-11-29 属性写入守卫改顶层 _allowStatWrite（enumerable 修正）；删死代码 getNextAvailableUnit
// V6.4.18 | 2026-11-29 新增次数限制原语 canTrigger/markTriggered（只 round 版，_triggers 每回合 clone 自然丢）；
//   整场累计版待 clone 支持保留字段后再开，本批无调用方。
// V6.4.17 | 2026-11-29 补版本日志行（VER 常量已抬，漏写本行致 ver-drift 判领先）：版本日志对齐，无逻辑改动。

import { CONFIG } from './201-config-5v5-test.js';   // getSkillParams 随 checkZhangSwitch 迁 modules/27，此处成死 import 已清
import { pushBattleEvent, pushFact } from '../infra/102-core-utils.js';
import { FACT_TYPES, UNIT_EVENT_TYPES, ROLE_TYPES, STATE_CHANGE_TYPES, SIGNAL_TYPES, DAMAGE_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { eventBus } from '../infra/101-event-bus.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { isAirborne } from './203-battle-utils.js';
import { isCCImmune } from './218-state-keys.js';     // 免控语义（core/218 标签表单一真源）   // 飞天/附身判据全库唯一一份（第 184 轮收口）
const C = CONFIG;

// 战斗统计统一记账入口（唯一入口）。承伤记 rawAmount（减免前全额），
// 输出记 actualAmount（clamp 后）。禁止绕过此函数直接改统计字段。
function recordCombatStat(source, target, type, opts = {}) {
    if (!target || !target.alive) return;
    const rawAmount = opts.rawAmount ?? opts.actualAmount ?? 0;
    const actualAmount = opts.actualAmount ?? 0;

    switch (type) {
        case 'damage':
            // 承伤 = 来袭全额（防御减免前总量）；输出 = 实际损血量（clamp 后）
            target.dmgTaken += Math.abs(rawAmount);
            if (actualAmount > 0 && source) {
                source.dmgDealt = (source.dmgDealt || 0) + actualAmount;
            }
            break;

        case 'heal':
            // 治疗记产出者（source 优先，无 source 记自己），溢出治疗不记
            if (actualAmount > 0) {
                (source || target).healDone += actualAmount;
            }
            break;

        case 'rebound':
            // 反弹：source 记 reboundDone，target 记承伤
            if (source) {
                source.reboundDone = (source.reboundDone || 0) + Math.abs(rawAmount);
            }
            target.dmgTaken += Math.abs(rawAmount);
            break;

        case 'leech':
            // 吸血：治疗记 source，leechDone 也记 source
            if (source) {
                source.healDone += actualAmount;
                source.leechDone = (source.leechDone || 0) + actualAmount;
            }
            break;

        case 'dodge':
            // 闪避：承伤 = 来袭攻击力（rawAmount），无实际输出
            target.dmgTaken += Math.abs(rawAmount);
            break;

        case 'immuneRollback':
            // 免疫回退：承伤已记，只退输出
            if (source && actualAmount > 0) {
                source.dmgDealt = Math.max(0, (source.dmgDealt || 0) - actualAmount);
            }
            break;

        default:
            break;
    }
    if (source && source.uid !== target.uid && (type === 'damage' || type === 'heal' || type === 'rebound' || type === 'leech')) {
        emitCoreEvent(source, UNIT_EVENT_TYPES.HP_CHANGE, {
            hp: source.hp, maxHp: source.maxHp, alive: source.alive,
            atk: source.atk, def: source.def, _isDead: source.state?._isDead || false,
            dmgDealt: source.dmgDealt, healDone: source.healDone,
            reboundDone: source.reboundDone, leechDone: source.leechDone
        });
    }
}

function emitFullUnitState(unit, eventType) {
    emitCoreEvent(unit, eventType, {
        uid: unit.uid,
        name: unit.name,
        role: unit.role,
        camp: unit.camp,
        pos: unit.pos,
        hp: unit.hp,
        maxHp: unit.maxHp,
        atk: unit.atk,
        def: unit.def,
        alive: unit.alive,
        isHorse: unit.isHorse || false,
        _isDead: unit.state._isDead || false,
        _baseAtk: unit.state._baseAtk,
        _baseDef: unit.state._baseDef,
        _baseMaxHp: unit.state._baseMaxHp,
        _initAtk: unit.state._initAtk,
        _initDef: unit.state._initDef,
        _initMaxHp: unit.state._initMaxHp,
        _hpDmgRatio: unit.state._hpDmgRatio,
        _originalPos: unit.state._originalPos
    });
}

let _battleRng = null;
export function setBattleRng(rng) { _battleRng = rng; }
export function getBattleRng() { return _battleRng; }

// 表现 RNG：只服务台词/击杀台词这类纯表演，与战斗 RNG 独立序列。
// 由 createRoundStepper 用同一 seed 派生注入，改台词池大小不再污染战斗随机流。
// 未注入时回退到战斗 RNG，保证老调用路径不崩。
let _presentationRng = null;
export function setPresentationRng(rng) { _presentationRng = rng; }
export function getPresentationRng() { return _presentationRng || _battleRng; }

function finalizeDeaths(team) {
    for (const u of team) {
        if (u.hp <= 0 && u.alive) {
            killUnit(u, null, '死亡结算');
            u.alive = false;
            u.state._isDead = true;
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
function canTrigger(unit, key) {
    if (!unit) return false;
    return !(unit._triggers && unit._triggers[key]);
}
function markTriggered(unit, key) {
    if (!unit) return;
    unit._triggers = unit._triggers || {};
    unit._triggers[key] = true;
}

function swapUnitPositions(unitA, unitB, log, opts = {}) {
    if (!unitA || !unitB) return false;
    // 控制位移免疫（寒离飒·开局常驻）：惑心换位等一切换位对免疫者不生效——只掉血不动窝。
    //   例外（2026-11-15 老板拍板）：友方拉（何太冲两仪互换，同侧换位）放行——免疫挡的是
    //   敌方冲刺拉到位移，自家队友的拉走不在其列。opts.friendlyPull=true 时不吃免疫。
    // 返回布尔：原静默 return 让调用方在换位失败时照发"换位成功"战报（体检 114 家族案）。
    if (!opts.friendlyPull && (isCCImmune(unitA) || isCCImmune(unitB))) return false;
    const posA = unitA.pos;
    const posB = unitB.pos;
    unitA.pos = posB;
    unitB.pos = posA;
    // emitEvent 只是导出别名，模块内部必须用真实函数名 emitCoreEvent
    emitCoreEvent(unitA, UNIT_EVENT_TYPES.POS_CHANGE, { pos: posB });
    emitCoreEvent(unitB, UNIT_EVENT_TYPES.POS_CHANGE, { pos: posA });
    emitStateChange(unitA, STATE_CHANGE_TYPES.POSITION, { fromPos: posA, toPos: posB }, log);
    emitStateChange(unitB, STATE_CHANGE_TYPES.POSITION, { fromPos: posB, toPos: posA }, log);
    return true;
}

function moveUnitPosition(unit, newPos, log) {
    if (!unit || newPos == null) return false;
    // 免疫也挡"移动"分支：原只挡 swap，唐文亮拽免疫者且前排空着时走 move 分支 → 硬拽走、免疫破功
    //   （体检 114 家族案的反向洞）。返回布尔供调用方照实报幕。
    if (isCCImmune(unit)) return false;
    const oldPos = unit.pos;
    unit.pos = newPos;
    // 同上：模块内部用 emitCoreEvent，不用导出别名 emitEvent
    emitCoreEvent(unit, UNIT_EVENT_TYPES.POS_CHANGE, { pos: newPos });
    emitStateChange(unit, STATE_CHANGE_TYPES.POSITION, { fromPos: oldPos, toPos: newPos }, log);
    return true;
}

// 击退 / 眩晕统一判定（乘风突袭、胖远桥·年轻气盛共用）：
//   目标后方一格（pos+3）可用 → 击退：有人则换位、无人则移动；
//   越界（7/8/9 号位往后推）→ 退无可退，改为眩晕一回合（_stunned 回合级，回合开始自动清）。
//   V7.5.15 身后格被「天上/附身单位」占着 → 同样退无可退 → 眩晕（老板定调：飞天/附身
//   期间原格保留、不被换位——旧版 find 只查 pos+alive，会把天上的蝶蛛拽去换位。判据与核心循环
//   getFronts / 惑心换位同口径：_spiderFlying / _flyMode 蝶蛛 / _butterflyHost / FSM attached·flying）。
// team 必须是目标自己那一队（换位/落点判断都在本队内找）。
function resolvePushOrStun(target, team, log, label) {
    if (!target || !target.alive) return;
    // 控制位移免疫（寒离飒·开局常驻）：击退/撞晕都不吃（乘风突袭、胖远桥、拒马蛛同走此门）
    if (isCCImmune(target)) return;
    const behindPos = target.pos + 3;
    const behindUnit = behindPos <= 9 ? team.find(u => u.pos === behindPos && u.alive) : null;
    // 附身占位可被挤开（老板 2026-11 定调）：蝶形态（_flyMode='butterfly' / _butterflyHost 有值）
    //   虽算 isAirborne，但她那一格是「附身占位」不是实心人墙 → 走换位，占位被挤到目标原格，
    //   附身结束飞回正好落在被挤到的位置。其余飞天态（蛛飞 / FSM flying）仍视为实心、不给换位。
    const behindIsAttachPlaceholder = !!(behindUnit && behindUnit.state
        && (behindUnit.state._butterflyHost || behindUnit.state._fsmPhase === 'attached'));
    const behindBlockedByAir = behindPos <= 9 && !!behindUnit && isAirborne(behindUnit) && !behindIsAttachPlaceholder;
    if (behindPos <= 9 && !behindBlockedByAir) {
        const oldPos = target.pos;
        if (behindUnit) {
            const behindOldPos = behindUnit.pos;
            // 身后格站着免疫者 = 推不动 → 与"退无可退"同语义，落到下面眩晕分支，不写假 PUSH 战报
            if (swapUnitPositions(target, behindUnit, log)) {
                log.push({ factType: FACT_TYPES.WIND_ASSAULT_PUSH, data: { label, target: { uid: target.uid, name: target.name }, behindUnit: { uid: behindUnit.uid, name: behindUnit.name }, oldPos, behindPos, behindOldPos } });
                return;
            }
        } else if (moveUnitPosition(target, behindPos, log)) {
            log.push({ factType: FACT_TYPES.WIND_ASSAULT_PUSH, data: { label, target: { uid: target.uid, name: target.name }, behindUnit: null, oldPos, behindPos } });
            return;
        }
    }
    target.state._stunned = true;
    emitCoreEvent(target, UNIT_EVENT_TYPES.HP_CHANGE, { hp: target.hp, maxHp: target.maxHp, alive: target.alive, atk: getStat(target, 'atk'), def: getStat(target, 'def'), _stunned: true });
    emitStateChange(target, STATE_CHANGE_TYPES.STUNNED, {}, log);
    log.push({ factType: FACT_TYPES.PUSH_STUN, data: { label, target: { uid: target.uid, name: target.name }, pos: target.pos } });
}

function emitCoreEvent(unit, eventType, payload) {
    pushBattleEvent({ unitUid: unit.uid, eventType, payload });
}

// 治疗预演：返回「这次治疗实际能落多少」，口径与 applyStatChange 内部完全一致
//   （截脉 → 寒毒抑疗 → maxHp 溢出夹取）。所有治疗类 factData / 文案 / 飘字都该用它，
//   否则声明值会被打折落地，出现「战报写 +42、血条只跳 +21」的假账。
// 注意：同一帧连续多次治疗时，后一次的可用空间按「前一次已落」计算——调用方按声明顺序调即可。
function previewHeal(target, raw, rawOnly = false) {
    if (!target || !(raw > 0)) return 0;
    let applied = raw;
    const st = target.state;
    if (st && st._jinMai && st._jinMai.rounds > 0) applied = Math.round(applied * st._jinMai.ratio);
    // 反伤弟子抑疗（独立字段，由 modules/331 挂/递减，见 core/218 _reflectJinMai）
    if (st && st._reflectJinMai && st._reflectJinMai.rounds > 0) applied = Math.round(applied * st._reflectJinMai.ratio);
    if (st) {
        const xp = st._xuanmingPoison, hd = st._hlsHanDu, bd = st._bengHanDu;
        const poisoned = (xp && xp.remaining > 0 && (xp.stacks || 1) > 0)
            || (hd && hd.remaining > 0 && (hd.stacks || 1) > 0)
            || (bd && bd.remaining > 0 && (bd.stacks || 1) > 0)
            || st._healBan;                                   // 拼命弟子：禁疗统一走 CONFIG.HEAL_REDUCE_MULT（减疗 33%）
        if (poisoned) applied = Math.round(applied * C.HEAL_REDUCE_MULT);
        // 胡青牛·见死不救：全场 -33%（与寒毒同系数）
        if (st._huQingNiuField) applied = Math.round(applied * C.HEAL_REDUCE_MULT);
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

function applyStatChange(target, field, delta, source, reason, record = true, isHeal = true, ignoreCap = false, ignoreHealReduce = false, damageType = null) {
    // ignoreHealReduce（2026-11-17 老板拍板）：真实吸血通道——跳过截脉/寒毒抑疗打折（庄铮断锤免疗不受此旗影响，那是免疫不是抑疗）
    if (delta === 0 || !target || !target.alive) return false;
    // 天上无敌：小昭·妹飞天期间免疫一切 hp 伤害（正规攻击另有 BEFORE_DAMAGE_APPLY 免疫声明，
    //   这里兜住毒/反弹/自伤这类直扣血路径）。只挡掉血不挡治疗。
    if (field === 'hp' && delta < 0 && target.state && target.state._spiderFlying) return false;
    // 断锤三式·异常状态（庄铮）：保命触发后（_dmgCap 生效）不接受任何回血——
    //   老板口径 2026-11-09：免疫/异常状态单位不能被治疗（与斩杀同口径，同读 _dmgCap）。
    //   收口在所有 hp 正向落账处（吸血/回血/生生不息/布袋放生/休息回复…），不做逐出口修改。
    if (field === 'hp' && delta > 0 && isHeal && target.state && target.state._dmgCap > 0) return false;
    // 拼命弟子：禁疗不是「拒疗」——与截脉/寒毒同口径打折（读 CONFIG.HEAL_REDUCE_MULT），在下面的统一打折块里处理
    // 杨逍·点穴截脉（反治疗）：被点穴目标眩晕解除后 rounds 回合内，受到的治疗/吸血回复按 ratio 打折。
    //   单点收口在所有 hp 正向落账处——全库 10+ 个治疗出口（吸血/回血/生生不息/快乐回血/飞行再生/休息回复/
    //   反弹回复/乾坤衍生…），逐个改必漏；ratio 与 rounds 由 modules 侧从 content 写进 _jinMai，此处只读。
    let applied = delta;
    // 单次受伤上限（庄铮·断锤三式，字段 _dmgCap 单一来源）：收口所有直扣血出口
    //   （毒/反弹/真伤/自伤）。正规攻击路径会先在 core/12 applyAttackResult 截断 hpLoss，
    //   那里必须在死亡标记之前截，故两处都读同一字段、只各截一次。
    if (field === 'hp' && delta < 0 && !ignoreCap && target.state && target.state._dmgCap > 0) {
        applied = Math.max(delta, -target.state._dmgCap);
    }
    // 打折口径收口到 previewHeal（公式单点维护，文案/飘字同源）。
    //   注意这里不夹 maxHp 溢出——applyStatChange 下面本来就会夹，重复夹会改变「溢出前」的中间值。
    if (isHeal && field === 'hp' && delta > 0) {
        applied = delta;
        if (!ignoreHealReduce) {
            if (target.state && target.state._jinMai && target.state._jinMai.rounds > 0) {
                applied = applied * target.state._jinMai.ratio;
            }
            // 反伤弟子抑疗（独立字段，与截脉互不影响）
            if (target.state && target.state._reflectJinMai && target.state._reflectJinMai.rounds > 0) {
                applied = applied * target.state._reflectJinMai.ratio;
            }
            if (target.state) {
                const xp = target.state._xuanmingPoison;
                const hd = target.state._hlsHanDu;
                const bd = target.state._bengHanDu;
                const poisoned = (xp && xp.remaining > 0 && (xp.stacks || 1) > 0)
                    || (hd && hd.remaining > 0 && (hd.stacks || 1) > 0)
                    || (bd && bd.remaining > 0 && (bd.stacks || 1) > 0)
                    || target.state._healBan;                 // 拼命弟子禁疗（与寒毒/截脉共用统一乘数）
                if (poisoned) applied = applied * C.HEAL_REDUCE_MULT;
                // 胡青牛·见死不救：全场 -33%（与既有寒毒同写法，不额外 round）
                if (target.state._huQingNiuField) applied = applied * C.HEAL_REDUCE_MULT;
            }
        }
    }
    const oldVal = target[field];
    // 实数累加：内部不再截到 0.1 格（面板只显示取整值，见 infra/102 fmtNum）
    const stepped = target[field] + applied;
    const _wasAllow1 = target._allowStatWrite;
    target._allowStatWrite = true;
    target[field] = field === 'hp' ? Math.min(target.maxHp, Math.max(0, stepped)) : stepped;
    if (field === 'hp' || field === 'maxHp') target[field] = Math.max(0, target[field]);
    target._allowStatWrite = _wasAllow1;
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
        target.state._pendingDeath = true;
        if (!target.state._deathTime) target.state._deathTime = Date.now();
        // 击杀者记账（唐文亮·同归于尽反噬击杀者用）：存 uid 不存引用（战报快照深拷/JSON 序列化会炸引用）。
        //   source 为空（死亡结算/自损）不写入；有 source 即覆盖 = 补刀者算最后一击的凶手
        // 只在「血从 >0 被打到 ≤0」的那一下记账，后续任何对尸体的扣血都不覆盖
        if (source && source.uid && oldVal > 0) {
            target.state._killerUid = source.uid;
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
        atk: target.atk, def: target.def, _isDead: target.state._isDead || false,
        dmgDealt: target.dmgDealt, dmgTaken: target.dmgTaken,
        healDone: target.healDone, reboundDone: target.reboundDone,
        leechDone: target.leechDone, dodgeCount: target.dodgeCount,
        critCount: target.critCount, survivedRounds: target.survivedRounds,
        _baseAtk: target.state._baseAtk, _baseDef: target.state._baseDef, _baseMaxHp: target.state._baseMaxHp,
        _shield: target.state._shield || 0, _permShield: target.state._permShield || 0
    });
    return target.state._pendingDeath || false;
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
function killUnit(target, source, reason) {
    if (!target || !target.alive) return false;
    const before = target.hp;
    if (before > 0) {
        applyStatChange(target, 'hp', -before, source || null, reason || '死亡结算', !!source, true, true);
        if (target.hp > 0) return false;
        recordHpAudit(target, 'death', target.hp - before, reason || '死亡结算');
    }
    target.state._pendingDeath = true;
    return true;
}

// maxHp 词条化：所有 maxHp 变更走 addMod('maxHp')，本函数把 unit.maxHp 从 getStat 同步过来，
// 并按"升则等量加、降则等比降"缩放 hp。addMod 后 / 移除词条后都应调用本函数。
function refreshMaxHp(target, source, reason) {
    if (!target || !target.alive) return;
    const oldMaxHp = target.maxHp;
    if (oldMaxHp <= 0) return;
    // 上限保留实数（旧实现在此 floor 到整数，把 0.3 血上限加成直接抹平）
    const newMaxHp = Math.max(1, getStat(target, 'maxHp'));
    if (newMaxHp === oldMaxHp) return;
    const oldHp = target.hp;
    const _wasAllow2 = target._allowStatWrite;
    target._allowStatWrite = true;
    target.maxHp = newMaxHp;
    target._allowStatWrite = _wasAllow2;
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
        applyStatChange(target, 'hp', delta, source, reason, false, false);
    }
}

// 面板换底唯一出口（形态变换类：336 现原形→成昆；以后的换面板机制同走这里）。
//   只换「底数」——m / _baseAtk / _baseDef / _baseMaxHp / _initAtk / _initDef / _initMaxHp；
//   已有 _mods（addMod/buff/光环）一格不动，新底数由 getStat 现算叠加。
//   血量口径：ratio 是调用方算好的「换底瞬间 hp/maxHp」，换算到新上限，不引入固定百分比常量。
//   _hpDmgRatio 刻意不跟随模板（沿用换底前的比例），与 336 现状逐位一致；要跟随模板须先拍板。
//   不套 applyStatChange：形态换算不是受伤/治疗语义，且它的 floor 落账会把 tenth 差值丢 0.1
//   （实测 13% 的 (旧血, 新血) 组合会少一格），故在同一出口内精确落血 + 记 hp 审计。
function rebasePanel(target, tpl, ratio, reason) {
    if (!target || !tpl || !target.alive) return false;
    const beforeHp = target.hp;
    target.m = tpl.m;
    target.state._baseAtk = tpl.state._baseAtk;
    target.state._baseDef = tpl.state._baseDef;
    target.state._baseMaxHp = tpl.state._baseMaxHp;
    target.state._initAtk = tpl.state._initAtk;
    target.state._initDef = tpl.state._initDef;
    target.state._initMaxHp = tpl.state._initMaxHp;
    const _wasAllow3 = target._allowStatWrite;
    target._allowStatWrite = true;
    target.atk = tpl.state._baseAtk;
    target.def = tpl.state._baseDef;
    target.maxHp = getStat(target, 'maxHp');
    target._allowStatWrite = _wasAllow3;
    target.hp = Math.max(1, Math.round(ratio * target.maxHp * 10) / 10);
    emitCoreEvent(target, UNIT_EVENT_TYPES.HP_CHANGE, {
        hp: target.hp, maxHp: target.maxHp, alive: target.alive, role: target.role,
        atk: target.atk, def: target.def,
        _baseAtk: target.state._baseAtk, _baseDef: target.state._baseDef, _baseMaxHp: target.state._baseMaxHp
    });
    const delta = target.hp - beforeHp;
    if (delta !== 0) recordHpAudit(target, 'panelRebase', delta, reason || '面板换底');
    return true;
}

const _queries = {};
export function registerQuery(name, fn) { _queries[name] = fn; }
export function query(name, ...args) { return _queries[name] ? _queries[name](...args) : undefined; }

// 「姐姐强化」判定统一入口（2026-12-04）：
//   语义 = 这支队伍当前享有小昭·姊级强化。两种来源：
//     ① 队伍里有存活的小昭·姊；
//     ② 队伍里有存活的小昭·妹，且该队的 _activeBuffs 里有姊影（她自己靠 buff 到期/阵亡自动失效）。
//   ablation 放在入口内部：任何消费点走它即自动继承降级语义。
//   必须按队伍判定，不能全局判断，否则跨阵营串味。
//   注意：team 必须是 A/B 原数组（带 _activeBuffs）；filter 副本在妹妹分支会恒 false。
export function isSisterHexEnhanced(team) {
    if (globalThis.MING_ABLATION?.noSisterHex) return false;
    if (!Array.isArray(team)) return false;
    if (team.some(u => u && u.alive && u.isXiaoZhaoSister)) return true;
    if (!team.some(u => u && u.alive && u.isXiaoZhaoBrother)) return false;
    return (team._activeBuffs || []).some(b => b && b.key === BUFF_TYPES.SISTER_SHADOW);
}

// ========== 属性词条系统 ==========
// 属性只算不存：所有加成登记为词条，getStat 现算。
// 词条结构：{ source, value, ttl, group, op }
//   ttl: 'permanent' | 'round' | 'attached'
//   op:  'add'（默认）| 'mul'（百分比，存 0.3 表示 +30%）
// 计算规则：所有 add 求和，所有 mul 连乘后统一乘：(base + addSum) × Π(1+value)，乘区下限 5%（2026-12-09 方案 A）
export function addMod(unit, stat, mod) {
    if (!unit) return;
    if (!unit._mods) unit._mods = { atk: [], def: [], maxHp: [] };
    if (!unit._mods[stat]) unit._mods[stat] = [];
    // 偷学回合戳（2026-12-12）：空智·偷学期间（state._stealEpoch 非空），来源命中 _stealSources 白名单的词条打戳，
    //   供 modules/341 下回合开头精确回收「偷来的永久属性」——否则 ttl:'permanent' 会整局残留。
    if (mod && mod.stealEpoch == null && mod.source && unit.state && unit.state._stealEpoch != null
        && Array.isArray(unit.state._stealSources) && unit.state._stealSources.indexOf(mod.source) >= 0) {
        mod.stealEpoch = unit.state._stealEpoch;
    }
    unit._mods[stat].push(mod);
}

// hp 审计账本：体检对照器要核对「声明 heal/dot vs 实际落账」，此前这些纯记账条目
//   混在 _mods['hp'] 里（全库无 getStat('hp') 调用点，故零行为副作用），但污染了词条容器——
//   一旦将来 hp 上词条系统，这些审计账会变成真实加成。现物理隔离到 unit._audit.hp：
//   条目形状与 _mods 同构（{source,value,ttl:'permanent',group,op:'add'}），对照器按 group 累加的算法不变。
//   注意：clone() 必须浅拷该数组（共享元素引用），对照器的逐步按引用差集依赖这一点。
export function recordHpAudit(unit, group, value, source) {
    if (!unit || !group) return;
    if (!unit._audit) unit._audit = { hp: [] };
    if (!unit._audit.hp) unit._audit.hp = [];
    // hpAfter：落地当刻血量（2026-12-14）。静默回血审计用它认领「回血事件比回血行晚一组落地」的那笔账——
    //   否则本组会把上一组已播报过的回血再补一条「🩹 静默回复」（张无忌热血+九阳被峨眉守望反击组重复补账）。
    unit._audit.hp.push({
        source: source || '审计', value, ttl: 'permanent', group, op: 'add',
        hpAfter: unit.hp, _healClaimed: false
    });
}

export function removeModsByTTL(unit, ttl) {
    if (!unit || !unit._mods) return;
    for (const stat of Object.keys(unit._mods)) {
        unit._mods[stat] = unit._mods[stat].filter(m => m.ttl !== ttl);
    }
}

export function removeModsByGroup(unit, group) {
    if (!unit || !unit._mods) return;
    for (const stat of Object.keys(unit._mods)) {
        unit._mods[stat] = unit._mods[stat].filter(m => m.group !== group);
    }
}

// ── 限时护盾（胡青牛·见死不救）──
// 每笔独立记账：扣盾只扣 amount，remaining 是剩余回合；到期整笔移除，
// 已被消耗的部分不会二次扣除。
export function grantTimedShield(unit, amount, rounds) {
    if (!unit || !unit.state) return;
    if (!(amount > 0)) return;
    if (!Array.isArray(unit.state._timedShieldQueue)) unit.state._timedShieldQueue = [];
    unit.state._timedShieldQueue.push({ amount, remaining: rounds > 0 ? rounds : 1 });
}

// 扣盾：按笔先进先出，返回本次吃掉多少
export function absorbTimedShield(unit, hpLoss) {
    const q = unit && unit.state && unit.state._timedShieldQueue;
    if (!Array.isArray(q) || q.length === 0 || hpLoss <= 0) return 0;
    let absorbed = 0;
    for (const entry of q) {
        if (hpLoss <= 0) break;
        if (!entry || !(entry.amount > 0)) continue;
        const a = Math.min(entry.amount, hpLoss);
        entry.amount -= a;
        hpLoss -= a;
        absorbed += a;
    }
    unit.state._timedShieldQueue = q.filter(e => e && e.amount > 0);
    return absorbed;
}

// ── 九阳援护（张无忌，2026-12-02 老板）──
//   只有张无忌用「九阳满血溢出」叠出来的 _permShield 可以跨人替队友挡；
//   其他护盾（限时/临时/独立/别人的永久盾）一律不跨人。
//   只护 2/4/6/8 号位队友，且必须等队友自己的盾全部扣完、还剩伤害时才轮到它。
//   注：张无忌身上 _permShield 的唯一写入方就是 core/216 九阳（寒离飒/张松溪的永久盾写在他们自己身上）。
export const NINE_YANG_GUARD_POSITIONS = [2, 4, 6, 8];

export function absorbNineYangShield(target, hpLoss, allySide, enemySide, log) {
    if (!target || !(hpLoss > 0)) return 0;
    if (!NINE_YANG_GUARD_POSITIONS.includes(target.pos)) return 0;
    const side = (Array.isArray(allySide) && allySide.some(u => u && u.uid === target.uid)) ? allySide : enemySide;
    // 身份定位：九阳护体找张无忌本人
    const zhang = (side || []).find(u => u && u.alive && u.isZhang && u.uid !== target.uid);
    if (!zhang || !zhang.state) return 0;
    const pool = zhang.state._permShield || 0;
    if (!(pool > 0)) return 0;
    const a = Math.min(pool, hpLoss);
    zhang.state._permShield = pool - a;
    if (log) {
        pushFact(log, FACT_TYPES.SKILL_ANNOUNCE, {
            unitName: zhang.name, unitUid: zhang.uid, camp: zhang.camp,
            skillName: '九阳护盾',
            note: `🛡️ 九阳护盾：${zhang.name} 为 ${target.name} 抵挡 ${Math.round(a * 10) / 10} 点`,
            floatText: '🛡️', floatUid: target.uid
        });
    }
    return a;
}

// 回合开始：remaining-1，到 0 整笔移除；返回本次到期消散的总点数（供回合清理补日志）
export function tickTimedShields(unit) {
    const q = unit && unit.state && unit.state._timedShieldQueue;
    if (!Array.isArray(q) || q.length === 0) return 0;
    let expired = 0;
    for (const entry of q) {
        if (!entry || !(entry.remaining > 0)) continue;
        entry.remaining -= 1;
        if (entry.remaining <= 0 && entry.amount > 0) expired += entry.amount;
    }
    unit.state._timedShieldQueue = q.filter(e => e && e.remaining > 0 && e.amount > 0);
    return expired;
}

// 限时护盾当前总量（UI 白条 / 斩杀有效血量共用）：每笔独立记账，这里只做求和展示，不改账本
export function getTimedShieldTotal(unit) {
    const q = unit && unit.state && unit.state._timedShieldQueue;
    if (!Array.isArray(q)) return 0;
    return q.reduce((s, e) => s + (e && e.amount > 0 ? e.amount : 0), 0);
}

// 乘区下限（2026-12-09 方案 A）：多套 mul 削弱连乘后不得低于此值，防止属性跌到 0/负数
const MUL_FACTOR_FLOOR = 0.05;

export function getStat(unit, stat) {
    if (!unit) return 0;
    const baseKey = '_base' + stat.charAt(0).toUpperCase() + stat.slice(1);
    const base = unit.state?.[baseKey] ?? unit[stat] ?? 0;
    const mods = (unit._mods && unit._mods[stat]) || [];
    let addSum = 0;
    let mulFactor = 1;
    for (const m of mods) {
        // mul 词条改为连乘：多套乘法削弱/加成并存时按真实乘法复合（2026-12-09 老板拍板方案 A）。
        //   原实现是求和（mulSum += value），摄魂 -43% 与妒心奇毒 -62% 会相加成 -105%，属性跌成负数。
        if (m.op === 'mul') mulFactor *= (1 + m.value);
        else addSum += m.value;
    }
    // 乘区下限：整体乘数不低于 5%，防止多套削弱叠穿到 0/负数。
    if (mulFactor < MUL_FACTOR_FLOOR) mulFactor = MUL_FACTOR_FLOOR;
    // 引擎内部一律实数：不在此处截到 0.1 格（旧实现 floor 会吃掉吸取/加成的小数尾巴）。
    //   显示层统一取整见 infra/102 fmtNum；显示结果不回写数据。
    const result = (base + addSum) * mulFactor;
    // 基数上限锁（庄铮·断锤三式，2026-11-13 老板拍板修正）：
    //   原实现是绝对值锁（直接 return lock），把所有词条加成吞掉——carry / 蝶变附身 / 众志补员的
    //   maxHp 加成全部失效，附身飞回也不会回落。改成「基数锁」：锁定期间 base 强制等于锁值、
    //   maxHp = (lock + addSum) × mulFactor（mul 已改为连乘）。
    //   这样 carry 能吃到、carry 结束后回合末清临时词条 → 自然回到锁值；附身飞回同理。
    //   下限 Math.max(1, ...) 保护：极端情况下负词条把结果推成 0 时庄铮不会立刻死（1 血也能撑几击）。
    if (stat === 'maxHp') {
        const lock = unit.state?._maxHpLock;
        if (typeof lock === 'number' && lock > 0) {
            // 保命下限（2026-11-20）：锁血期 maxHp 不得低于锁值。负向 maxHp 词条（冲刺激活时的减法、
            //   减上限 debuff）会把 (lock+addSum) 压到 2.9，导致「保留 6 点生命」实际只剩 2.9。
            return Math.max(lock, 1, (lock + addSum) * mulFactor);
        }
    }
    return Math.max(0, result);
}

// 乘区因子（mul 连乘积）：与 getStat 的 (base + addSum) x mulFactor 严格同源。
//   用途：凡「实际增减量必须等于声明值」的机制（吸星按面板百分比吸取/扣减），
//   add 层落 1 点会被乘区放大成 mulFactor 倍 => 受害者实损 != 施术者所得，差额凭空消失。
//   正确姿势：add 词条写 声明值 / statMulFactor(u, stat)，落地后逐人逐属性 before/after 实测。
function statMulFactor(unit, stat) {
    if (!unit) return 1;
    const mods = (unit._mods && unit._mods[stat]) || [];
    let mulFactor = 1;
    for (const m of mods) if (m.op === 'mul') mulFactor *= (1 + m.value);
    // 与 getStat 同源：同样套用乘区下限（2026-12-09 方案 A）
    if (mulFactor < MUL_FACTOR_FLOOR) mulFactor = MUL_FACTOR_FLOOR;
    // 乘区被削到非正时按下限兜底，避免除零/负值反号
    return mulFactor;
}

// V6.4.8 | 2026-11-08 新增 emitHpChange —— 血量/攻防广播唯一出口，从 modules/305 下移而来：原实作
//          置于 modules 层，core 自身那 22 处永远够不到入口（core→modules 属反向依赖），规则形同虚设。
//          305 改为转口，对外签名与 payload 逐字节不变。守卫见 tests/entry-path-guard.mjs。
// 广播单位数值变化（UI 重画攻防血）：固定 5 字段，extra 追加或覆盖。
//   ★ 单一入口：裸写 emitEvent(unit, UNIT_EVENT_TYPES.HP_CHANGE, {...}) 一律应改调本函数。
//   ★ 为何在 core/214 而非 modules/305：core 是业务最低层，modules 以上都能 import；
//     入口若放 modules，core 自己够不到（反向依赖），规则会留 22 处活口。
function emitHpChange(unit, extra) {
    emitCoreEvent(unit, UNIT_EVENT_TYPES.HP_CHANGE, {
        hp: unit.hp, maxHp: unit.maxHp, alive: unit.alive,
        atk: getStat(unit, 'atk'), def: getStat(unit, 'def'),
        ...(extra || {})
    });
}

export {
    statMulFactor,
    emitCoreEvent as emitEvent,
    emitHpChange,
    emitFullUnitState,
    finalizeDeaths,
    canTrigger,
    markTriggered,
    swapUnitPositions,
    moveUnitPosition,
    resolvePushOrStun,
    applyStatChange,
    killUnit,
    previewHeal,
    refreshMaxHp,
    rebasePanel,
    recordCombatStat
};