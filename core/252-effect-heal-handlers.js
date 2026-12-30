import { getStatePermShield, setStatePermShield } from './218-state-keys.js';
// core/252-effect-heal-handlers.js — 内置额外伤害/吸血/回血 Effect Handler 与回血原因清单（从 core/241 拆出）
// 预估字节数：约 13 KB（13401 字节）
// V1.0.6 | 2026-12-30 P0 核心去角色化（第二批）：智取便签清理/原因改走 219 回血钩子，core 不点名 zhiQuNote
// V1.0.5 | 2026-12-29 回血原因智取后缀改读并清除 zhiQuNote 效果实例
// V1.0.4 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.0.4（本轮核心改动为架构迁移/拆分收口）
// V1.0.1 | 2026-12-28 溢出转盾改经 core/260 状态访问器，修正写入对象为 decl.source
// V1.0.0 | 2026-12-25 从 core/241-effect-handlers-impl.js 按效果族拆出

export const VER = 'core/252-effect-heal-handlers.js V1.0.6';
import { eventBus, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { applyStatChange, refreshMaxHp, query, emitEvent, addMod, getStat, recordHpAudit, killUnit, stealHealByHook, absorbTimedShield, absorbDamageViaHooks, emitHpChange } from './214-battle-shared.js';
import { flushBattleEvents, fmtHp, pushFact } from '../infra/102-core-utils.js';
import { SIGNAL_TYPES, BUFF_TYPES, BUFF_SUBTYPES, UNIT_EVENT_TYPES, ROLE_TYPES, FACT_TYPES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { registerCalcModifier } from './222-registry-calc.js';
import { isImmuneTo } from './218-state-keys.js';
import { isEffectivelyAlive } from './203-battle-utils.js';
import { resolveHealSettlement, attachHealMods, writeHealFactData } from './226-heal-settlement.js';
import { registerEffectHandler, getEffectHandler } from './240-effect-registry.js';
import { getEffectInstance, getPoisonPayload } from './248-effect-instances.js';
import { getHealFactWriteHooks, getHealModReasonProviders } from './219-mechanic-registry.js';

registerEffectHandler(EFFECT_TYPES.BONUS_DMG, (ctx) => {
    const executed = [];
    for (const decl of ctx.decls) {
        if (!decl.target || !decl.target.alive) continue;
        // 免疫收口：免毒者不吃毒系真伤（只认带「毒」的 label，其余真伤照常）
        if (isImmuneTo(decl.target, 'poison') && decl.label && decl.label.includes('毒')) continue;
        applyStatChange(decl.target, 'hp', -(decl.value || 0), ctx.unit, '额外伤害', true, true, false, false, DAMAGE_TYPES.TRUE);
        executed.push(decl);
    }
    return { executed };
});

registerEffectHandler(EFFECT_TYPES.LEECH, (ctx) => {
    const executed = [];
    for (const decl of ctx.decls) {
        if (!decl.source || !decl.source.alive) continue;
        const hpBefore = decl.source.hp;
        let settled;
        if (decl.maxHp != null || decl.maxHpGain != null) {
            // 词条化：每次吸血只加上限增量，避免旧实现按 base 差值重复叠加。
            //   * 优先 maxHpGain（声明期算好的本次应抬量）：maxHp 是「目标绝对上限」，同帧第二击的
            //     它是在第一击之前算的，相减恒 0 => 第二次吸血白吸。没有 maxHpGain 的老调用点回落原算法。
            const cur = getStat(decl.source, 'maxHp');
            const delta = decl.maxHpGain != null ? decl.maxHpGain : (decl.maxHp - cur);
            if (delta > 0) {
                addMod(decl.source, 'maxHp', { source: '吸血上限提升', value: delta, ttl: 'permanent', group: 'leechMaxHp', op: 'add', kind: 'growth' });
                refreshMaxHp(decl.source, null, '吸血上限提升');
            } else if (delta < 0) {
                // 声明目标上限 < 当前上限（cur 被别处抬高了），旧实现静默置 0 = 悄悄没抬上限；
                //   显式告警，避免「战报写抬了、实际上限没动」的静默失真
                console.warn('[LEECH] maxHpDelta<0 被静默吞：decl.maxHp=' + decl.maxHp + ' cur=' + cur + ' unit=' + (decl.source && decl.source.name));
            }
            // 内容表「等量提升生命上限和当前血量」：refreshMaxHp 已按上限增量等量抬血（升则 hp += ΔmaxHp），
            //   不再二次回血：本次吸血实落 = 上限增量带来的等量抬血（满血打满血也等量上涨）。
            const newMaxHp = getStat(decl.source, 'maxHp');
            // 统一结算结果（core/226）：实落 / 前后端点 / 上限增量 / 减疗原因一次产出，
            //   fact 与统计只读同一结果，不再各自相减反推（旧实现 fact 与 leechDone 口径分叉）。
            settled = resolveHealSettlement({ hpBefore, hpAfter: decl.source.hp, nominal: delta > 0 ? delta : 0, maxHpBefore: cur, maxHpAfter: newMaxHp });
            if (settled.actual > 0) settled = attachHealMods(settled, healModReasons(decl.source));
            // 体检对照增量字段：把实际登记的上限增量与实落回血回写 factData
            //   （core/209 随后按引用落 WEI_LEECH fact；fact 原有 newMaxHp 是目标绝对值，体检无法反推增量）
            writeHealFactData(decl.factData, settled, { writeNominal: true, writeMaxHp: true });
        } else {
            // 非 maxHp 通道（嗜血狂刀 / 热血奋战 / 灭绝等）：按缺口夹取 + applyStatChange 回血。
            const capped = Math.min(decl.value || 0, decl.source.maxHp - decl.source.hp);
            applyStatChange(decl.source, 'hp', capped, null, '吸血');
            // 显示与记账口径（不改数值）：heal 定为实落值——声明期 heal 是 previewHeal 预演（按当时 maxHp-hp 夹取），
            //   同帧前序回血/伤害会让预演与真正落地的值不等（体检 159「文本 +N 但 fact 流无 heal=N」的成因）。
            //   预演值改存 healNominal，供「被截脉/寒毒砍了多少」文案与对照。
            settled = resolveHealSettlement({ hpBefore, hpAfter: decl.source.hp, nominal: capped });
            if (settled.actual > 0) settled = attachHealMods(settled, healModReasons(decl.source));
            writeHealFactData(decl.factData, settled, { writeNominal: true });
        }
        // 统计与账本读同一实落结果：leechDone 不再按打折前的 capped 记（旧版会被截脉/寒毒抬高账面）。
        decl.source.leechDone = (decl.source.leechDone || 0) + settled.actual;
        if (decl.auditGroup && settled.actual > 0) {
            recordHpAudit(decl.source, decl.auditGroup, settled.actual, decl.auditSource || '吸血');
        }
        executed.push(decl);
    }
    return { executed };
});

registerEffectHandler(EFFECT_TYPES.HEAL, (ctx) => {
    const executed = [];
    for (const decl of ctx.decls) {
        if (!decl.source || !decl.source.alive) continue;
        const capped0 = Math.min(decl.value || 0, decl.source.maxHp - decl.source.hp);
        // 智取抢血（张松溪，2026-11-19）：回血实落 0.5，张松溪与其 needy 队友各分 0.25（341 单点分配）
        //   core 不反向 import modules：341 自注册 stealHealByHook，未注册时原样返回。
        const capped = stealHealByHook(decl.source, capped0, ctx.allySide, ctx.enemySide, ctx.log);
        const hpBefore = decl.source.hp;
        if (capped > 0) {
            applyStatChange(decl.source, 'hp', capped, null, '回血');
        }
        // 显示口径（不改数值）：被点穴截脉/寒毒打折时，实落值通常小于声明值，把实落值与原因回写 factData，
        //   战报据此写「实际值（原因，原 N）」，不再把声明值当成回血量。
        // 金额 / 前后血量一律以「应用后」的实落值为准：声明提交时 hp 快照在同帧多次回血时会偏。
        // 统一结算结果（core/226）：实落 / 前后端点 / 减疗原因一次产出；★ actual 在 if (decl.factData) 之外，
        //   账本记账（下方 auditGroup）不依赖 factData 是否存在。
        let settled = resolveHealSettlement({
            hpBefore,
            hpAfter: decl.source.hp,
            nominal: (decl.factData && typeof decl.factData.healRaw === 'number') ? decl.factData.healRaw : capped
        });
        const actual = settled.actual;
        // 溢出转盾（2026-12-03）：声明带 overflowToShield 时，回血真正落地后按「应发 - 实回」转永久护盾。
        //   必须在结算期算：声明期预演会被同帧前面的吸血/同名回血改变缺口（预演 +25、落地 +0 的分叉就出在这）。
        //   overflowValue = 应发额度（已过减疗打折），有别于 decl.value（原始值）。
        if (decl.overflowToShield) {
            const nominal = Math.max(0, Math.round(decl.overflowValue != null ? decl.overflowValue : (decl.value || 0)));
            const overflow = Math.max(0, nominal - actual);
            if (overflow > 0) {
                setStatePermShield(decl.source, (getStatePermShield(decl.source) || 0) + overflow);
                emitHpChange(decl.source);
                if (ctx.log) {
                    pushFact(ctx.log, FACT_TYPES.SKILL_ANNOUNCE, {
                        unitName: decl.source.name, unitUid: decl.source.uid, camp: decl.source.camp,
                        skillName: decl.overflowLabel || '溢出转盾',
                        note: `${decl.overflowIcon || '☀️'} ${decl.overflowLabel || '溢出转盾'}：溢出转盾 +${overflow}`,
                        line: true
                    });
                }
            }
        }
        if (capped > 0) {
            // 声明带 healRaw（技能标称值，如胖远桥攻击回血 20）时，「原 N」用标称值；
            //   其它回血无 healRaw 仍用夹取后的 capped（行为不变）。
            // 没有减疗原因但实落 < 标称值 = 只是快满血/上限空位不够，补一句原因，免得看着像凭空少了血。
            settled = attachHealMods(settled, healModReasons(decl.source), { nearFullFallback: true });
        }
        if (decl.factData) {
            writeHealFactData(decl.factData, settled, { writeNominal: capped > 0 });
            for (const fn of getHealFactWriteHooks()) fn({ unit: decl.source, factData: decl.factData, settled });
        }
        // 审计账本：与 factData.heal 同源（同一个 settled.actual）。声明期只发预演的声明（core/216 九阳、
        //   modules/319 左拳九阳已改为声明只带 auditGroup/auditSource），记账统一收口到这里，
        //   保证「账本 == fact.heal == applyStatChange 的实际 hp 增量」三者恒等。
        //   无 auditGroup 的其它 HEAL 声明（嗜血/热血/幻影/乾坤衍生/掷骰回血…）行为完全不变。
        if (decl.auditGroup && actual > 0) {
            recordHpAudit(decl.source, decl.auditGroup, actual, decl.auditSource || '回血');
        }
        executed.push(decl);
    }
    return { executed };
});

// 回血被修正的原因清单（只在状态里查，不重算数值）：供战报「实际值（原因，原 N）」后缀用。
//   2026-11-19 导出：modules/311 生生不息直扣血（不走 HEAL 声明），也要挂同一份原因清单。
export function healModReasons(unit) {
    const st = (unit && unit.state) || {};
    const mods = [];
    const jinMai = getEffectInstance(unit, 'jinMai');
    if (jinMai && jinMai.rounds > 0) {
        const pct = Math.round((1 - (jinMai.ratio ?? 1)) * 100);
        mods.push(`点穴截脉（回复-${pct}%）`);
    }
    // 反伤弟子抑疗（独立效果实例 reflectJinMai）
    const reflectJinMai = getEffectInstance(unit, 'reflectJinMai');
    if (reflectJinMai && reflectJinMai.rounds > 0) {
        const pct = Math.round((1 - (reflectJinMai.ratio ?? 1)) * 100);
        mods.push(`反伤抑疗（回复-${pct}%）`);
    }
    for (const fn of getHealModReasonProviders()) {
        const extra = fn(unit);
        if (Array.isArray(extra)) mods.push(...extra.filter(Boolean));
        else if (extra) mods.push(extra);
    }
    const xp = getPoisonPayload(unit, '_xuanmingPoison'), hd = getPoisonPayload(unit, '_hlsHanDu'), bd = getPoisonPayload(unit, '_bengHanDu');
    const poisoned = (xp && xp.remaining > 0 && (xp.stacks || 1) > 0)
        || (hd && hd.remaining > 0 && (hd.stacks || 1) > 0)
        || (bd && bd.remaining > 0 && (bd.stacks || 1) > 0);
    if (poisoned) mods.push('寒毒抑疗削减');
    if (st._huQingNiuField) mods.push('见死不救（回复-33%）');
    return mods;
}

// A 型「全伤害吸血」（韦一笑）：溅射 / DOT / 反伤 这类不走 AFTER_DAMAGE_APPLIED 的伤害，
//   由模块自注册钩子补结算，core 不反向 import modules（与 stealHealByHook 同套路）。
let _allDamageLeechHook = null;
export function setAllDamageLeechHook(fn) { _allDamageLeechHook = fn; }
function applyAllDamageLeech(sourceUnit, targetUnit, dmg, reason) {
    if (!_allDamageLeechHook || !sourceUnit || !targetUnit || !(dmg > 0)) return;
    try { _allDamageLeechHook({ source: sourceUnit, target: targetUnit, dmg, reason }); }
    catch (e) { console.warn('[allDamageLeech] hook 异常:', e); }
}

export { applyAllDamageLeech };
