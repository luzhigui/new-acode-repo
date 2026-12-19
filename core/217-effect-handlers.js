// core/217-effect-handlers.js — 伤害结算后的特效裁定器（回血、吸血、溅射、反伤等 Effect Handler）
// 预估字节数：约 36.8 KB（37652 字节）
export const VER = 'core/217-effect-handlers.js V6.4.3';

import { eventBus, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { applyStatChange, refreshMaxHp, query, emitEvent, addMod, getStat, recordHpAudit, killUnit, stealHealByHook, absorbTimedShield, absorbNineYangShield, emitHpChange } from './214-battle-shared.js';
import { flushBattleEvents, fmtHp, pushFact } from '../infra/102-core-utils.js';
import { SIGNAL_TYPES, BUFF_TYPES, BUFF_SUBTYPES, UNIT_EVENT_TYPES, ROLE_TYPES, FACT_TYPES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { registerCalcModifier } from './222-registry-calc.js';
import { isImmuneTo } from './218-state-keys.js';
import { isEffectivelyAlive } from './203-battle-utils.js';

const effectHandlers = new Map();

export function registerEffectHandler(type, handler) {
    const errors = validateEffectHandlerContract(type, handler);
    if (errors.length > 0) {
        throw new Error(`[16effect-handlers] 契约校验失败: ${errors.join('; ')}`);
    }
    effectHandlers.set(type, handler);
}

export function validateEffectHandlerContract(type, handler) {
    const errors = [];
    if (!type || typeof type !== 'string') {
        errors.push('type 必须是非空字符串');
    }
    if (typeof handler !== 'function') {
        errors.push('handler 必须是函数');
    }
    return errors;
}

export const EFFECT_HANDLER_CONTRACTS = Object.freeze({
    [EFFECT_TYPES.BONUS_DMG]: { requiredFields: ['target', 'value'] },
    [EFFECT_TYPES.LEECH]: { requiredFields: ['source', 'value'] },
    [EFFECT_TYPES.HEAL]: { requiredFields: ['source', 'value'] },
    [EFFECT_TYPES.SPLASH]: { requiredFields: ['targets', 'value'] },
    [EFFECT_TYPES.REBOUND]: { requiredFields: ['target', 'value'] },
    [EFFECT_TYPES.STAT_CHANGE]: { requiredFields: ['target', 'field', 'delta'] },
    [EFFECT_TYPES.EXECUTE]: { requiredFields: ['target'] },
    [EFFECT_TYPES.CLAW_CHAIN]: { requiredFields: ['target', 'hits'] },
});

export function validateDeclarationFields(type, decl) {
    const contract = EFFECT_HANDLER_CONTRACTS[type];
    if (!contract) return null;
    return contract.requiredFields.filter(f => decl[f] === undefined || decl[f] === null);
}

export const CALC_MODIFIER_CONTRACTS = Object.freeze({
    [EFFECT_TYPES.BREAK_DEF]: { requiredFields: ['value'] },
    [EFFECT_TYPES.IGNORE_DEF]: { requiredFields: ['value'] },
    [EFFECT_TYPES.BONUS_DMG]: { requiredFields: ['value'] },
    [EFFECT_TYPES.DMG_MULTIPLIER]: { requiredFields: ['value'] },
    [EFFECT_TYPES.DMG_REDUCTION]: { requiredFields: ['value'] },
});

export function validateCalcModifierFields(type, decl) {
    const contract = CALC_MODIFIER_CONTRACTS[type];
    if (!contract) return null;
    return contract.requiredFields.filter(f => decl[f] === undefined || decl[f] === null);
}

export function getEffectHandler(type) {
    if (!effectHandlers.has(type)) {
        console.warn(`[16effect-handlers] 未注册的结算类型: ${type}`);
        return null;
    }
    return effectHandlers.get(type);
}

export function hasEffectHandler(type) {
    return effectHandlers.has(type);
}

// 破防：永久负词条，不再直改 _baseDef
registerCalcModifier(EFFECT_TYPES.BREAK_DEF, (ctx) => {
    const { decl, unit, target, refs } = ctx;
    const reduce = Math.min(decl.value || 0, refs.defBase);
    refs.defBase -= reduce;
    addMod(target, 'def', { source: '破防', value: -reduce, ttl: 'permanent', group: 'breakDef', op: 'add', kind: 'mechanic' });
    refs.defReduced = reduce;
    if (reduce > 0) {
        refs.pendingDefReduceFact = { type: FACT_TYPES.BREAK_DEF, attackerName: unit.name, targetName: target.name, reduce };
    } else {
        // 实落减防为 0（refs.defBase 是 floor 后的防御，声明量 0.8 落在 0 之下）：不产 BREAK_DEF 条目。
        //   原实现照抄 decl.factData 会写「减防 0.8」而实际一点没减（体检声明-实际对照转交）；
        //   写 reduce:0 又会渲染出「-0」，故直接不产条目。
        refs.pendingDefReduceFact = null;
    }
});

registerCalcModifier(EFFECT_TYPES.IGNORE_DEF, (ctx) => {
    ctx.refs.ignoreDefRatio = Math.max(ctx.refs.ignoreDefRatio, ctx.decl.value || 0);
});

registerCalcModifier(EFFECT_TYPES.BONUS_DMG, (ctx) => {
    const val = ctx.decl.value || 0;
    ctx.refs.bonusDmgTotal += val;
    ctx.refs.bonusDmgEntries.push({ label: ctx.decl.label || '额外伤害', value: val });
});

registerCalcModifier(EFFECT_TYPES.DMG_MULTIPLIER, (ctx) => {
    const val = ctx.decl.value || 1;
    ctx.refs.dmgMultiplier *= val;
    ctx.refs.dmgMultiplierEntries.push({ label: ctx.decl.label || '额外加成', value: val });
});

registerCalcModifier(EFFECT_TYPES.DMG_REDUCTION, (ctx) => {
    const val = ctx.decl.value || 0;
    ctx.refs.bonusDmgTotal -= val;
    // 明细与总量同源：此前只扣总量不写明细，render/407 的「计算」行看不到这笔减伤，与最终伤害对不上
    //   （体检 181 转绿的依据）。负值由渲染层排版成「- 减伤N」。
    if (val > 0) ctx.refs.bonusDmgEntries.push({ label: ctx.decl.label || '减伤', value: -val });
});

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
            //   旧实现随后又 applyStatChange('hp', min(value, maxHp-hp)) 再回一次血 ⇒ 血涨了「上限增量 + 缺口回血」两份，
            //   且 factData.heal 只记第二次实落、与 maxHpDelta 分叉（体检 9045「heal=+1 但 maxHpDelta=3」）。
            //   这里不再二次回血：本次吸血实落 = 上限增量带来的等量抬血（满血打满血也等量上涨）。
            const newMaxHp = getStat(decl.source, 'maxHp');
            const maxHpDelta = Math.max(0, newMaxHp - cur);
            const actual = Math.max(0, Math.round(decl.source.hp - hpBefore));
            // 体检对照增量字段：把实际登记的上限增量与实落回血回写 factData
            //   （core/209 随后按引用落 WEI_LEECH fact；fact 原有 newMaxHp 是目标绝对值，体检无法反推增量）
            if (decl.factData) {
                decl.factData.maxHpDelta = maxHpDelta;
                decl.factData.heal = actual;
                decl.factData.healActual = actual;
                decl.factData.healNominal = delta > 0 ? delta : 0;
                decl.factData.newMaxHp = Math.floor(newMaxHp);
                // 端点取结算后的真实血量，对齐 HEAL handler（本文件 L218-219）：
                //   声明期端点是 previewHeal 预演值，同帧前序回血会让它偏——
                //   实测「背水一战吸血+0，19→21」实落 0、端点却写 2，战报说谎。
                decl.factData.hpBefore = fmtHp(hpBefore);
                decl.factData.hpAfter = fmtHp(decl.source.hp);
                if (actual > 0) {
                    const mods = healModReasons(decl.source);
                    if (mods.length > 0) decl.factData.healMods = mods;
                }
            }
            decl.source.leechDone = (decl.source.leechDone || 0) + actual;
            executed.push(decl);
            continue;
        }
        // 非 maxHp 通道（嗜血狂刀 / 热血奋战 / 灭绝等）：按缺口夹取 + applyStatChange 回血。
        const capped = Math.min(decl.value || 0, decl.source.maxHp - decl.source.hp);
        applyStatChange(decl.source, 'hp', capped, null, '吸血');
        // 显示与记账口径（不改数值）：heal 定为实落值——声明期 heal 是 previewHeal 预演（按当时 maxHp-hp 夹取），
        //   同帧前序回血/伤害会让预演与真正落地的值不等（体检 159「文本 +N 但 fact 流无 heal=N」的成因）。
        //   预演值改存 healNominal，供「被截脉/寒毒砍了多少」文案与对照。
        if (decl.factData) {
            // 取整口径对齐 previewHeal 出口（Math.round 级）：applyStatChange 内部按 ratio 实数相乘，
            //   直接相减会留下 3.999999999999993 这类浮点残渣（体检 159 判定「必须为非负整数」）
            const actual = Math.max(0, Math.round(decl.source.hp - hpBefore));
            decl.factData.heal = actual;
            decl.factData.healActual = actual;
            decl.factData.healNominal = capped;
            // 端点取结算后的真实血量，对齐 HEAL handler（本文件 L218-219）：
            //   声明期端点是 previewHeal 预演值，同帧前序回血会让它偏——
            //   实测「背水一战吸血+0，19→21」实落 0、端点却写 2，战报说谎。
            decl.factData.hpBefore = fmtHp(hpBefore);
            decl.factData.hpAfter = fmtHp(decl.source.hp);
            if (actual > 0) {
                const mods = healModReasons(decl.source);
                if (mods.length > 0) decl.factData.healMods = mods;
            }
        }
        decl.source.leechDone = (decl.source.leechDone || 0) + capped;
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
        // 金额 / 前后血量一律以「应用后」的实落值为准：声明提交时 hp 快照在同帧多次回血时会偏，
        //   直接覆盖 heal/hpBefore/hpAfter，保证「印的 = 落的」。
        // 取整口径对齐 LEECH handler（本文件 L157 Math.round）：applyStatChange 内部按 ratio 实数相乘，
        //   直接相减会留下 3.999999999999993 这类浮点残渣（落进账本后不会像战报那样被 fmtNum 洗掉）。
        //   ★ actual 必须算在 if (decl.factData) 之外：账本记账（下方 auditGroup）不依赖 factData 是否存在。
        const actual = Math.max(0, Math.round(decl.source.hp - hpBefore));
        // 溢出转盾（2026-12-03）：声明带 overflowToShield 时，回血真正落地后按「应发 - 实回」转永久护盾。
        //   必须在结算期算：声明期预演会被同帧前面的吸血/同名回血改变缺口（预演 +25、落地 +0 的分叉就出在这）。
        //   overflowValue = 应发额度（已过减疗打折），有别于 decl.value（原始值）。
        if (decl.overflowToShield) {
            const nominal = Math.max(0, Math.round(decl.overflowValue != null ? decl.overflowValue : (decl.value || 0)));
            const overflow = Math.max(0, nominal - actual);
            if (overflow > 0) {
                decl.source.state._permShield = (decl.source.state._permShield || 0) + overflow;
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
        if (decl.factData) {
            decl.factData.heal = actual;
            decl.factData.hpBefore = fmtHp(hpBefore);
            decl.factData.hpAfter = fmtHp(decl.source.hp);
            if (capped > 0) {
                // 声明带 healRaw（技能标称值，如胖远桥攻击回血 20）时，「原 N」用标称值，
                //   让战报能写清「应回20、实回9」；其它回血无 healRaw 仍用夹取后的 capped（行为不变）。
                const nominal = (typeof decl.factData.healRaw === 'number') ? decl.factData.healRaw : capped;
                decl.factData.healActual = actual;
                decl.factData.healNominal = nominal;
                let mods = healModReasons(decl.source);
                // 没有减疗原因但实落 < 标称值 = 只是快满血/上限空位不够，补一句原因，免得看着像凭空少了血。
                if (mods.length === 0 && nominal > actual) mods = ['接近满血'];
                if (mods.length > 0) decl.factData.healMods = mods;
            }
            delete decl.source.state._zhiQuNote;   // 智取后缀一次性，读后即清（防残留到下一次回血行）
        }
        // 审计账本：与 factData.heal 同源（同一个 actual 变量）。声明期只发预演的声明（core/216 九阳、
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
    if (st._jinMai && st._jinMai.rounds > 0) {
        const pct = Math.round((1 - (st._jinMai.ratio ?? 1)) * 100);
        mods.push(`点穴截脉（回复-${pct}%）`);
    }
    // 反伤弟子抑疗（独立字段，见 core/218 _reflectJinMai）
    if (st._reflectJinMai && st._reflectJinMai.rounds > 0) {
        const pct = Math.round((1 - (st._reflectJinMai.ratio ?? 1)) * 100);
        mods.push(`反伤抑疗（回复-${pct}%）`);
    }
    const xp = st._xuanmingPoison, hd = st._hlsHanDu, bd = st._bengHanDu;
    if (st._zhiQuNote) mods.push(st._zhiQuNote);   // 智取抢血后缀（341 写入，本函数消费）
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

registerEffectHandler(EFFECT_TYPES.SPLASH, (ctx) => {
    const executed = [];
    for (const decl of ctx.decls) {
        if (!decl.targets || decl.targets.length === 0) continue;
        for (const st of decl.targets) {
            if (!st.alive) continue;
            // 金刚不坏护罩（空见）：吸收一次伤害——不扣血、不发 SPLASH_DAMAGED（被挡=没受伤，不触发"友方受伤"）
            if (st.state && st.state._immuneShield) {
                const sh = st.state._immuneShield;
                st.state._immuneShield = null;
                if (ctx.log) ctx.log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: {
                    unitName: sh.sourceName || '金刚不坏', unitUid: sh.sourceUid || st.uid, camp: st.camp,
                    skillName: '金刚不坏', note: `🛡️ 金刚不坏：${st.name} 的护罩挡下溅射`,
                    // 溅射不经 BEFORE_DAMAGE_APPLY，产生不了 IMMUNE fact，靠这里捎带 shieldBreak 补碎裂演出
                    shieldBreak: true, shieldTargetUid: st.uid
                } });
                continue;
            }
            // 溅射吃护盾：顺序同 212（限时 → 临时 → 独立 → 永久）
            let splashLoss = decl.value || 0;
            if (splashLoss > 0 && st.state) {
                const t1 = absorbTimedShield(st, splashLoss); splashLoss -= t1;
                if (splashLoss > 0 && st.state._shield > 0) {
                    const a = Math.min(st.state._shield, splashLoss);
                    st.state._shield -= a; splashLoss -= a;
                }
                if (splashLoss > 0 && st.state._shieldExtra > 0) {
                    const a = Math.min(st.state._shieldExtra, splashLoss);
                    st.state._shieldExtra -= a; splashLoss -= a;
                }
                if (splashLoss > 0 && st.state._permShield > 0) {
                    const a = Math.min(st.state._permShield, splashLoss);
                    st.state._permShield -= a; splashLoss -= a;
                }
                // 九阳援护（张无忌）：2/4/6/8 号位队友自己的盾扣完后，剩余溅射由九阳护盾代挡
                if (splashLoss > 0) splashLoss -= absorbNineYangShield(st, splashLoss, ctx.allySide, ctx.enemySide, ctx.log);
            }
            applyStatChange(st, 'hp', -splashLoss, ctx.unit, '溅射', true, true, false, false, DAMAGE_TYPES.SPLASH);
            // A 型吸血：溅射扣血后按同一公式回给来源（B 型不吸，钩子只在韦一笑处注册）
            applyAllDamageLeech(ctx.unit, st, decl.value || 0, '溅射');
            // 审计账本：按 decl.buffType 分组记进 unit._audit.hp
            //   （流星赶月 METEOR_SPLASH / 乘风突袭 WIND_ASSAULT），无 buffType 的其他溅射不进契约、不记账
            const splashGroup = decl.buffType === BUFF_SUBTYPES.METEOR_SPLASH ? 'meteorSplash' : decl.buffType === BUFF_SUBTYPES.WIND_ASSAULT ? 'windSplash' : null;
            if (splashGroup) recordHpAudit(st, splashGroup, -(decl.value || 0), '溅射');
            // 溅射伤害逐目标广播：走窄通道，不重发 AFTER_DAMAGE_APPLIED
            //   （那条挂着 LEECH/流星/嗜血/九阳等十余条监听，重发等于把一次溅射当成一次完整攻击）
            // 补 log：监听者（莽撞类挨打增益）需要把「实际加了什么」发成数值声明 fact，
            //   而它只能从本信号取 log，缺 log 就等于盲区。传引用不复制，零成本。
            eventBus.emit(SIGNAL_TYPES.SPLASH_DAMAGED, {
                unit: st, target: st, attacker: ctx.unit,
                dmg: decl.value || 0, factData: decl.factData || null,
                log: ctx.log
            });
        }
        if (ctx.unit && ctx.unit.role === ROLE_TYPES.RANGED && decl.buffType === BUFF_SUBTYPES.METEOR_SPLASH) {
            const enhance = query('xiaoHexEnhance', ctx.allySide, ctx.unitBuffs, BUFF_TYPES.METEOR_SHOWER);
            const perSplash = enhance ? (enhance.atkPerSplash || 0) : 0;
            const hitCount = decl.targets.filter(t => t.alive).length;
            if (hitCount > 0 && perSplash > 0) {
                const growth = hitCount * perSplash;
                addMod(ctx.unit, 'atk', { source: '流星溅射成长', value: growth, ttl: 'permanent', group: 'meteorSplashGrowth', op: 'add', kind: 'growth' });
                ctx.log.push({ factType: FACT_TYPES.METEOR_SPLASH_GROWTH, data: { unitName: ctx.unit.name, growth } });
            }
        }
        executed.push(decl);
    }
    return { executed };
});

registerEffectHandler(EFFECT_TYPES.REBOUND, (ctx) => {
    const executed = [];
    for (const decl of ctx.decls) {
        if (!decl.target || !decl.target.alive) continue;
        applyStatChange(decl.target, 'hp', -(decl.value || 0), decl.source, '反弹', true, true, false, false, DAMAGE_TYPES.REFLECT);
        // A 型吸血：反伤落地后按来源结算（B 型不吸）
        applyAllDamageLeech(decl.source, decl.target, decl.value || 0, '反弹');
        // 审计账本：按 decl.factType 分组记进 unit._audit.hp
        //   （马形阵 HORSE_REBOUND / 张无忌反击 FORTIFY_REBOUND / 反伤弟子 DISCIPLE_REBOUND），无 factType 的闪避反击不进契约、不记账
        const reboundGroup = decl.factType === FACT_TYPES.HORSE_REBOUND ? 'horseRebound' : decl.factType === FACT_TYPES.FORTIFY_REBOUND ? 'fortifyRebound' : decl.factType === FACT_TYPES.DISCIPLE_REBOUND ? 'discipleRebound' : null;
        if (reboundGroup) recordHpAudit(decl.target, reboundGroup, -(decl.value || 0), '反弹');
        if (decl.source) decl.source.reboundDone = (decl.source.reboundDone || 0) + (decl.value || 0);
        // 严阵回血已改为 core/212 的独立 HEAL 声明，此处删掉旧的全额回血逻辑
        executed.push(decl);
    }
    return { executed };
});

registerEffectHandler(EFFECT_TYPES.STAT_CHANGE, (ctx) => {
    const executed = [];
    for (const decl of ctx.decls) {
        if (!decl.target || !decl.target.alive) continue;
        // 数值声明 fact：只在 addMod 落地的 atk/def 分支发（group=statChange），
        //   与 addMod 同 handler、同值（decl.delta），供体检对照器核对；hp 等走 applyStatChange 的不发
        const emitDeclFact = (field) => {
            if (ctx.log) ctx.log.push({
                factType: FACT_TYPES.STAT_CHANGE_APPLY,
                data: { unitName: decl.target.name, unitUid: decl.target.uid, field, delta: decl.delta, reason: decl.reason || '属性变更' }
            });
        };
        if (decl.field === 'atk') {
            addMod(decl.target, 'atk', { source: decl.reason || '属性变更', value: decl.delta, ttl: 'permanent', group: 'statChange', op: 'add', kind: 'mechanic' });
            emitDeclFact('atk');
        } else if (decl.field === 'def') {
            addMod(decl.target, 'def', { source: decl.reason || '属性变更', value: decl.delta, ttl: 'permanent', group: 'statChange', op: 'add' , kind: 'mechanic' });
            emitDeclFact('def');
        } else {
            applyStatChange(decl.target, decl.field, decl.delta, null, decl.reason || '属性变更');
        }
        executed.push(decl);
    }
    return { executed };
});

registerEffectHandler(EFFECT_TYPES.EXECUTE, (ctx) => {
    const executed = [];
    for (const decl of ctx.decls) {
        if (!decl.target || !decl.target.alive) continue;
        // 落地前广播（2026-11-18）：斩杀不是伤害、不经 BEFORE_DAMAGE_APPLY，庄铮·断锤三式若尚未触发
        //   会被直接带走（实机：34→5.8 后紧跟战士斩杀，技能一次没触发）。监听方可把本次拦截下来。
        const execPayload = { target: decl.target, source: decl.source, cancelled: false, reason: '', allySide: ctx.allySide, enemySide: ctx.enemySide };   // 补侧数组：掌门傀儡策反需要挪数组（2026-12-06）
        eventBus.emit(SIGNAL_TYPES.EXECUTE_APPLIED, execPayload);
        if (execPayload.cancelled) {
            if (execPayload.reason) {
                pushFact(ctx.log, FACT_TYPES.SKILL_ANNOUNCE, {
                    unitName: decl.target.name, unitUid: decl.target.uid, camp: decl.target.camp,
                    skillName: '免疫斩杀', note: execPayload.reason, line: false,
                    floatText: '🔨屹立不倒', floatUid: decl.target.uid
                });
            }
            decl._events = flushBattleEvents();
            executed.push(decl);
            continue;
        }
        // 死亡收口统一走 killUnit：处决是「把血归零」不是一次受伤，内部固定 ignoreCap=true
        //   （庄铮·断锤三式），并记审计账 + 挂 _pendingDeath（攻击组 isDead 据此标记）。
        decl.damageType = DAMAGE_TYPES.EXECUTE;
        killUnit(decl.target, decl.source, '斩杀');
        decl._events = flushBattleEvents();
        executed.push(decl);
    }
    return { executed };
});

registerEffectHandler(EFFECT_TYPES.CLAW_CHAIN, (ctx) => {
    const executed = [];
    for (const decl of ctx.decls) {
        if (!decl.target || !decl.target.alive) continue;
        let chainTarget = decl.target;
        let chainSource = decl.source;
        decl._events = decl._events || [];
        for (const hit of decl.hits) {
            if (!isEffectivelyAlive(chainTarget)) break;   // 已死/待死统一判据：core/203 isEffectivelyAlive
            // 先广播后扣血：小昭·姊乾坤衍生在 payload 上写回 reduce，本爪按「伤害−减伤」落地（下限 0）。
            //   监听方没触发（姐姐不在/张无忌在场/被爪者非友方）时 reduce 缺省，等价旧行为。
            //   衍生条目随 payload 回传，挂到本爪上，由 core/209 随爪击条目逐条落进攻击组 entries（战报/飘字与爪同序）。
            const clawPayload = { unit: chainSource, target: chainTarget, dmg: hit.dmg, derivedEntries: [] };
            eventBus.emit(SIGNAL_TYPES.CLAW_HIT_APPLIED, clawPayload);
            if (clawPayload.derivedEntries.length > 0) hit._derivedEntries = clawPayload.derivedEntries;
            // 落地值源头收敛到 1 位小数：设计值 hit.dmg 已是 1 位小数（modules/310 floor(×10)/10）、
            //   reduce 是整数，但二进制浮点相减会出尾巴（2.8−2=0.7999999999999998）——
            //   必须在源头收敛，只在显示出口洗会让 fact / 规则读到尾巴值。
            const applied = Math.round(Math.max(0, hit.dmg - (clawPayload.reduce || 0)) * 10) / 10;
            // 护盾优先抵扣（白骨爪是独立结算管线，绕过了常规攻击的护盾扣除，需在此手写）
            let hpLoss = applied;
            // 限时护盾（胡青牛）优先抵扣
            if (hpLoss > 0) {
                hpLoss -= absorbTimedShield(chainTarget, hpLoss);
            }
            if (chainTarget.state._shield > 0) {
                const a = Math.min(chainTarget.state._shield, hpLoss);
                chainTarget.state._shield -= a;
                hpLoss -= a;
            }
            if (chainTarget.state._shieldExtra > 0) {   // 20% 独立池与 core/212 同序：普通盾 → 独立池 → 永久盾
                const a = Math.min(chainTarget.state._shieldExtra, hpLoss);
                chainTarget.state._shieldExtra -= a;
                hpLoss -= a;
            }
            if (chainTarget.state._permShield > 0) {
                const a = Math.min(chainTarget.state._permShield, hpLoss);
                chainTarget.state._permShield -= a;
                hpLoss -= a;
            }
            // 九阳援护（张无忌）：2/4/6/8 号位队友自己的盾扣完后，剩余爪伤由九阳护盾代挡
            if (hpLoss > 0) hpLoss -= absorbNineYangShield(chainTarget, hpLoss, ctx.allySide, ctx.enemySide, ctx.log);
            hpLoss = Math.round(hpLoss * 10) / 10;   // ★ 源头收敛：护盾抵扣后的浮点减法仍出尾巴，fact/审计/掉血三方必须同源且收敛
            // 护盾抵挡量必须在截断前算好（截断吃掉的部分不是护盾吸的）
            const shieldAbsorb = Math.round((applied - hpLoss) * 10) / 10;
            // 单次受伤上限（庄铮·断锤三式）：与 core/212 主链路同口径，截在扣血之前——
            //   否则 applyStatChange 只掉 1 点血、战报/飘字却报 3.1（2026-11-14 实机：爪击三行全报 3/3.1/3.1）。
            if (chainTarget.state._dmgCap > 0) hpLoss = Math.min(hpLoss, chainTarget.state._dmgCap);
            applyStatChange(chainTarget, 'hp', -hpLoss, chainSource, '九阴白骨爪', true, true, false, false, DAMAGE_TYPES.TRUE);
            // 2026-11-18 老板拍板：白骨爪伤害也进寒离飒承伤桶——实扣值走窄通道（AFTER_DAMAGE_APPLIED 会惊动反击/吸血老监听，不发）
            eventBus.emit(SIGNAL_TYPES.CLAW_DAMAGE_APPLIED, { target: chainTarget, dmg: hpLoss, source: chainSource });
            // 审计账本：爪击自身 hp 贡献记进 unit._audit.hp，供体检按 group='clawHit' 比对
            recordHpAudit(chainTarget, 'clawHit', -hpLoss, '九阴白骨爪');
            // fact 回填实际落地值：本爪后血量 + **实际掉血**（减伤后、再扣护盾）+ 护盾抵挡量，播放层文本/血条都读这里；
            //   设计值另存 data.designedDmg —— 落地值被减伤后可为 0~设计值，体检靠它还原「设计下限」守护。
            //   dmg 必须是 hpLoss 而不是 applied：applyStatChange 与 recordHpAudit 用的都是 hpLoss，
            //   三方同源才成立（否则玩家看到「造成 13.4」而血条只掉 0）。护盾抵挡量另存 shieldAbsorb 只给渲染补充显示。
            hit.data.designedDmg = hit.dmg;
            hit.data.dmg = hpLoss;
            if (shieldAbsorb > 0) hit.data.shieldAbsorb = shieldAbsorb;
            hit.data.hpAfter = chainTarget.hp;
            hit.data._shield = chainTarget.state._shield || 0;
            hit.data._shieldExtra = chainTarget.state._shieldExtra || 0;
            hit.data._permShield = chainTarget.state._permShield || 0;
            hit._events = flushBattleEvents();
            if (hit._events && hit._events.length) decl._events.push(...hit._events);
        }
        if (decl.execute && isEffectivelyAlive(chainTarget)) {
            // 斩杀落地前广播（与 EXECUTE handler 同信号）：庄铮·断锤三式对白骨爪斩杀同样要能拦——
            //   2026-11-17 实机：庄铮 55 血被 5 段爪打到快 0，第 6 段「斩杀」直接带走，断锤一次没触发。
            const execGuard = { target: chainTarget, source: chainSource, cancelled: false, reason: '', allySide: ctx.allySide, enemySide: ctx.enemySide };   // 补侧数组：掌门傀儡策反需要挪数组（2026-12-06）
            eventBus.emit(SIGNAL_TYPES.EXECUTE_APPLIED, execGuard);
            if (execGuard.cancelled) {
                if (execGuard.reason) {
                    pushFact(ctx.log, FACT_TYPES.SKILL_ANNOUNCE, {
                        unitName: chainTarget.name, unitUid: chainTarget.uid, camp: chainTarget.camp,
                        skillName: '免疫斩杀', note: execGuard.reason, line: false,
                        floatText: '🔨屹立不倒', floatUid: chainTarget.uid
                    });
                }
                decl.execute = null;   // 斩杀条目作废，由上面的飘字/报幕替代
                decl._events = flushBattleEvents();
                executed.push(decl);
                continue;
            }
            // 斩杀那一刀也广播：照杀不减（noReduce），只触发乾坤衍生的治疗+加攻；条目挂 execute 随斩杀行落组
            const execPayload = { unit: chainSource, target: chainTarget, dmg: Math.round(chainTarget.hp), noReduce: true, derivedEntries: [] };
            eventBus.emit(SIGNAL_TYPES.CLAW_HIT_APPLIED, execPayload);
            if (execPayload.derivedEntries.length > 0) decl.execute._derivedEntries = execPayload.derivedEntries;
            // 斩杀伤害取广播后的血量（衍生治疗可能落在被爪者身上），保证 fact 数字 = 实际扣掉的量
            const execLoss = Math.round(chainTarget.hp);
            if (decl.execute.data) decl.execute.data.dmg = execLoss;
            // 白骨爪斩杀同样走 killUnit（此前直调 applyStatChange 漏了 ignoreCap → 庄铮 _dmgCap 下
            //   只掉 1 点血、fact 却写「斩杀」；这是漏传的第二个调用点，收口后不会再漏）
            chainTarget._lastDamageType = DAMAGE_TYPES.EXECUTE;
            killUnit(chainTarget, chainSource, '白骨爪斩杀');
            eventBus.emit(SIGNAL_TYPES.CLAW_DAMAGE_APPLIED, { target: chainTarget, dmg: execLoss, source: chainSource });
            decl.execute._events = flushBattleEvents();
            if (decl.execute._events && decl.execute._events.length) decl._events.push(...decl.execute._events);
        }
        executed.push(decl);
    }
    return { executed };
});

registerEffectHandler(EFFECT_TYPES.ROUND_STAT_GRANT, (ctx) => {
    const executed = [];
    for (const decl of ctx.decls) {
        const targets = decl.targets || (decl.target ? [decl.target] : []);
        for (const t of targets) {
            if (!t.alive) continue;
            if (decl.field === 'maxHp') {
                addMod(t, 'maxHp', { source: decl.reason || '回合属性', value: decl.delta, ttl: 'permanent', group: 'roundStatGrant', op: 'add', kind: 'mechanic' });
                refreshMaxHp(t, decl.source || null, decl.reason || '回合属性');
            } else if (decl.field === 'atk') {
                addMod(t, 'atk', { source: decl.reason || '回合属性', value: decl.delta, ttl: 'permanent', group: 'roundStatGrant', op: 'add' , kind: 'mechanic' });
            } else if (decl.field === 'def') {
                addMod(t, 'def', { source: decl.reason || '回合属性', value: decl.delta, ttl: 'permanent', group: 'roundStatGrant', op: 'add' , kind: 'mechanic' });
            } else {
                // 免疫收口：免毒者不吃一切 DOT 扣血（DOT 穿盾规则不变，只是免毒直接跳过）
                if (decl.field === 'hp' && isImmuneTo(t, 'poison')) continue;
                applyStatChange(t, decl.field, decl.delta, decl.source || null, decl.reason || '回合属性', true, true, false, false, DAMAGE_TYPES.DOT);
                // A 型吸血：DOT 扣血后按上毒者结算（B 型不吸；申明方无 source 时跳过）
                if (decl.field === 'hp' && decl.delta < 0) applyAllDamageLeech(decl.source, t, -decl.delta, '持续伤害');
            }
        }
        executed.push(decl);
    }
    return { executed };
});

export function resolveRoundStatGrants(declarations) {
    if (!declarations || declarations.length === 0) return [];
    const decls = declarations.filter(d => d && d.type === EFFECT_TYPES.ROUND_STAT_GRANT);
    if (decls.length === 0) return [];
    const result = getEffectHandler(EFFECT_TYPES.ROUND_STAT_GRANT)({
        decls,
        unit: null,
        target: null,
        group: null,
        allySide: null,
        unitBuffs: null,
        log: null
    });
    return result ? result.executed : [];
}