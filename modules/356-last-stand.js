// modules/356-last-stand.js — 背水一战实时触发与飞行职业再生，从 modules/351 拆出
// 预估字节数：约 5.8 KB（5890 字节）
// V1.0.2 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.0.1 | 2026-12-29 飞行再生智取后缀改读并清除 zhiQuNote 效果实例
// V1.0.0 | 2026-12-23 从 modules/351-team-hex-effects.js 拆出背水实时触发与飞行再生
export const VER = 'modules/356-last-stand.js V1.0.2';
import { isHorseUnit } from '../core/232-unit-kind.js';

import { eventBus, registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { fmtNum, pushFact } from '../infra/102-core-utils.js';
import { SIGNAL_TYPES, FACT_TYPES, BUFF_TYPES, ROLE_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { CONFIG, getGameData, getSkillParams, getBrotherHexEnhance, requireBuffField } from '../core/201-config-5v5.js';
import { getRoleBonus } from '../core/202-unit.js';
import { hasBuff, isEffectivelyAlive, hasBrotherPermanent, isBrotherHerselfWithPermanent, teamOf, isTeamHexExcluded } from '../core/203-battle-utils.js';
import { emitHpChange, applyStatChange, refreshMaxHp, query, addMod, removeModsByGroup, recordHpAudit, stealHealByHook, setHpLossHook, isSisterHexEnhanced } from '../core/214-battle-shared.js';
import { findFreePos } from '../core/205-battle-horse.js';

const C = CONFIG;
import { applyLastStandBonus } from './355-team-hex-bonuses.js';
import { getEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
// 背水一战·实时触发：受伤扣血后，若跌破阈值立即原地触发（回合开始逻辑保留作为初始/毒发兜底）
//   自 V6.9.7（2026-11-19 老板拍板）：改挂 applyStatChange 的掉血即时钩子——旧版只挂 AFTER_DAMAGE_APPLIED，
//   反击/白骨爪/寒毒/圣火令/反弹这些窄通道不发那条信号，跌破阈值只能拖到下一回合开始才触发。
//   fact 先进内存队列，由回合侧（210）按步 drain 收口，保证战报可见。
let _standTeams = { A: null, B: null };
export function setLastStandTeams(A, B) { _standTeams = { A, B }; }
const _standPendingFacts = [];
export function drainLastStandFacts(log) {
    if (!log) return;
    while (_standPendingFacts.length) log.push(_standPendingFacts.shift());
}
export function registerLastStand(eventBus) {
    setHpLossHook((u) => {
        if (!u || !u.alive || (u.state && (getEffectInstance(u, 'lastStand') || {}).triggered)) return;
        const team = teamOf(u, _standTeams.A, _standTeams.B);
        if (!Array.isArray(team)) return;
        applyLastStandBonus(u, team, team._activeBuffs || [], _standPendingFacts);
    });
}

// 飞行职业基础再生：每有一个非拒马角色阵亡，全场所有存活飞行立即回复 baseRegen 生命。
// 数值唯一来源：content 的 roles.飞行.baseRegen；挂 ON_UNIT_DEATH（core/213 死亡广播），由 core/210 每回合注册监听。
// 回血弹幕走 fact 管线（render/410 渲染，isHealEntry 飘 "+N"）。
export function onUnitDeathFlyerRegen(data, A, B, log) {
    const dead = (data && data.deadUnits ? data.deadUnits : []).filter(u => u && !isHorseUnit(u));
    if (dead.length === 0) return;
    const regen = getGameData().roles?.[ROLE_TYPES.FLYER]?.baseRegen;
    if (typeof regen !== 'number' || regen <= 0) return;
    const gain = regen * dead.length;
    for (const u of [...A, ...B]) {
        if (!isEffectivelyAlive(u) || isHorseUnit(u) || u.role !== ROLE_TYPES.FLYER) continue;
        const before = u.hp;
        // 智取抢血（2026-11-19 老板拍板：飞行再生/休息回血也属回血，可被抢）：
        //   按缺口夹取后再过 341 注册的前置钩子，返回实落值；钩子内部自带「敌方/我方」与满血判定。
        const want = Math.min(gain, Math.max(0, u.maxHp - u.hp));
        const stealLogStart = log ? log.length : 0;
        const kept = stealHealByHook(u, want, A, B, log);
        // 动作播报优先（2026-12-06）：343 抢血瞬间会 push「💡 智取」与受益者回血行，先摘下暂存，
        //   等本动作的「🕊️ 飞行再生」行落地后再并回——保证「先动作、后被动结果」；否则被动结果
        //   会排到回血行前面（与 core/210 木桩休息回血的 deferredHealFacts 同款做法，只调顺序）。
        let deferredHealFacts = null;
        if (log && log.length > stealLogStart) deferredHealFacts = log.splice(stealLogStart);
        applyStatChange(u, 'hp', kept, null, '飞行再生');
        if (log && u.hp > before) {
            // 回血出口保实数：hp 是 0.1 精度（applyStatChange 落 step 到 0.1），差值的浮点尾巴（73.7-63.7 =
            //   10.000000000000007）由显示侧 fmtNum 收口；原 Math.round 会把 0.4 的真实回复取整成 0，
            //   打出「飞行再生：XX 回复 0 点生命」的空行（守卫 u.hp > before 已保证实际有回血）。
            const healed = Math.max(0, u.hp - before);
            const fd = { unitName: u.name, unitUid: u.uid, heal: healed, deadCount: dead.length };
            // 智取后缀（341 写 _zhiQuNote）挂到本行，读后即清
            const zqFly = u ? getEffectInstance(u, 'zhiQuNote') : null;
            if (zqFly && zqFly.text) {
            fd.healMods = [zqFly.text];
            fd.healNominal = want;
            }
            if (zqFly) removeEffectInstance(u, 'zhiQuNote');
            pushFact(log, FACT_TYPES.FLYER_REGEN, fd);
            // 审计账本：value 与 fact heal 同一个 healed，保精确相等
            recordHpAudit(u, 'flyerRegen', healed, '飞行再生');
        } else if (u && getEffectInstance(u, 'zhiQuNote')) {
        removeEffectInstance(u, 'zhiQuNote');
        }
        // 动作行（飞行再生）已落地，再补智取副作用；没落动作行时也要并回，抢走的血不能凭空消失
        if (deferredHealFacts) log.push(...deferredHealFacts);
    }
}
