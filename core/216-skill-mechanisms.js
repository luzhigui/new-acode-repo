// core/216-skill-mechanisms.js — 数据驱动技能机制的安装期校验与统一装配
// 预估字节数：约 27.0 KB
// V6.13.0 | 2026-12-28 Q1：被技能卡 mechanicType 接管的 type 跳过 core/219 校验与安装，不再需要空壳 handler 占位
// V6.11.0 | 2026-12-25 技能交互骨架第 3 期（存量搬家）：未归技能卡的旧机制安装时套 core/247 存量出招单作用域（自动记账广播，数值/RNG 零改动）
// V6.11.1 | 2026-12-25 #413：补登版本日志行（VER 已升，日志行漏写；逻辑零动）
// V6.12.0 | 2026-12-26 主梁 3：mechanics[].blocks 参数化效果积木声明式安装（core/248 积木注册表 + modules/381 默认积木）。
export const VER = 'core/216-skill-mechanisms.js V6.14.0';

import { readAttackSettlement } from './225-damage-settlement.js';
import { EXECUTION_LAYER as L, EFFECT_TYPES, registerSettlementHook } from '../infra/101-event-bus.js';
import { CONFIG } from './201-config-5v5.js';
import { getVoiceCue } from './202-unit.js';
import { registerDodgeRule } from './221-registry-dodge.js';
import { getBattleRng, previewHeal, getStat, stealShieldByHook, poisonBlockedByHook } from './214-battle-shared.js';
import { fmtHp } from '../infra/102-core-utils.js';
import { FACT_TYPES, CAMP_TYPES, SIGNAL_TYPES, MECHANIC_EFFECT_TYPES, MECHANIC_TARGET_RULES, STACK_RULES, TARGET_RULES } from '../infra/106-battle-enums.js';
import { pickTargetByRule } from './207-target-strategies.js';
import { canStackWith, teamOfDecl } from './203-battle-utils.js';
import { isImmuneTo } from './218-state-keys.js';
import { installMechanicByType, hasMechanicHandler, getMechanicHandler } from './219-mechanic-registry.js';
import { getAbilityCardByMechanicType, withLegacyAbilityScope } from './247-ability-context.js';
import { validateEffectBlocks, runEffectBlocks, getPoisonPayload, setPoisonPayload } from './248-effect-instances.js';

/**
 * mechanics 条目声明形状（content/001 characters.*.mechanics[] / 拍平后带 name 的声明）。
 * @typedef {Object} MechanicDecl
 * @property {string} name 角色名（buildMechanicDeclarations 拍平时补入）
 * @property {string} [type] 顶层机制类型（core/219 注册表/本地安装器）
 * @property {string} [targetRule] 选敌规则（仅 MECHANIC_TARGET_RULES 两值）
 * @property {string} [camp] 运行时阵营（withRuntimeCamp 补入）
 * @property {Object[]} [onHitEffects]
 * @property {Object[]} [beforeDamageEffects]
 * @property {Object[]} [attributeMods]
 * @property {Object[]} [dodgeRules]
 */
/** @typedef {Readonly<Record<string, string>>} FieldKindSchema */

// 四类内层容器允许的元素 type 名单（值来自 infra/106 枚举，JSON 侧字符串由安装期校验兜）。
/** @type {Readonly<Record<string, Set<string>>>} */
const LOCAL_EFFECT_TYPES = Object.freeze({
    onHitEffects: new Set(Object.values(MECHANIC_EFFECT_TYPES.ON_HIT)),
    beforeDamageEffects: new Set(Object.values(MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE)),
    attributeMods: new Set(Object.values(MECHANIC_EFFECT_TYPES.ATTRIBUTE_MODS)),
    dodgeRules: new Set(Object.values(MECHANIC_EFFECT_TYPES.DODGE_RULES))
});

// 四类内层效果的必需字段契约：字段名必须与下方分发链实际读取的一致，改读取先改这里。
/** @type {Readonly<Record<string, Readonly<Record<string, FieldKindSchema>>>>} */
const INNER_FIELD_SCHEMA = Object.freeze({
    onHitEffects: Object.freeze({
        [MECHANIC_EFFECT_TYPES.ON_HIT.LEECH]: { minRatio: 'number', maxRatio: 'number' },
        [MECHANIC_EFFECT_TYPES.ON_HIT.HEAL_MAX_HP_PCT]: { pct: 'number' },
        [MECHANIC_EFFECT_TYPES.ON_HIT.POISON]: { duration: 'number', dotPercents: 'numberArray' },
        [MECHANIC_EFFECT_TYPES.ON_HIT.BONUS_LOST_HP]: { ratio: 'number' }
    }),
    beforeDamageEffects: Object.freeze({
        [MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.IGNORE_DEF]: { ratio: 'number' },
        [MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.DAMAGE_MULTIPLIER_IF_POISONED]: { bonus: 'number' },
        [MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.BONUS_LOST_HP]: { ratio: 'number' },
        [MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.BONUS_TARGET_CURRENT_HP]: { ratio: 'number' }
    }),
    attributeMods: Object.freeze({
        [MECHANIC_EFFECT_TYPES.ATTRIBUTE_MODS.FORTIFY_INCREMENT_MUL]: { mult: 'number' }
    }),
    dodgeRules: Object.freeze({
        [MECHANIC_EFFECT_TYPES.DODGE_RULES.LOST_HP_PERCENT]: { max: 'number' }
    })
});

const TARGET_RULE_TYPES = new Set(Object.values(MECHANIC_TARGET_RULES));

// 字段契约 kind 口径：number 有限数 / string 非空串 / nonEmptyArray 非空数组 /
//   numberArray 非空且元素全有限数 / stringArray 非空且元素全非空字符串。
function checkKind(value, kind) {
    if (kind === 'number') return typeof value === 'number' && Number.isFinite(value);
    if (kind === 'string') return typeof value === 'string' && value.length > 0;
    if (kind === 'nonEmptyArray') return Array.isArray(value) && value.length > 0;
    if (kind === 'numberArray') return Array.isArray(value) && value.length > 0
        && value.every(x => typeof x === 'number' && Number.isFinite(x));
    if (kind === 'stringArray') return Array.isArray(value) && value.length > 0
        && value.every(x => typeof x === 'string' && x.length > 0);
    return false;
}

// 按 schema 校验单个声明对象的字段，缺字段/类型错立即抛错（where 标明角色与机制，定位到具体数据行）。
function checkFields(obj, schema, where) {
    for (const [key, kind] of Object.entries(schema)) {
        if (!checkKind(obj ? obj[key] : undefined, kind)) {
            let got;
            try { got = JSON.stringify(obj ? obj[key] : undefined); } catch { got = String(obj ? obj[key] : undefined); }
            throw new Error(`[core/216] 机制字段 "${key}" 缺失或类型错（${where}，应为 ${kind}）：${got}`);
        }
    }
}

// 安装期交叉校验：数据声明的每个 type 都必须有人接、每个被读取的字段都必须齐全。
// 顶层 type：core/219 注册表（六大派精英 309~316、机制模块 301 系，字段契约取 handler.fields）或本地安装器（LOCAL_MECHANIC_FIELDS）；
// targetRule：必须在 MECHANIC_TARGET_RULES 内；
// 内层元素：必须落在所属容器的分发名单内且字段过 schema。任一不过立即抛错——
// 漏注册/改名漏跟/字段缺失必须在开局暴露，禁止机制静默失效或算出 NaN。
/**
 * @param {MechanicDecl[]} declarations
 */
export function validateMechanicDeclarations(declarations) {
    for (const decl of declarations) {
        if (!decl) continue;
        if (decl.type) {
            // 已被 core/247 技能卡 mechanicType 接管的 type：由卡自己负责参数校验与安装，不再要求 219 留空壳 handler
            const ownerCard = getAbilityCardByMechanicType(decl.type);
            if (!ownerCard) {
                const handler = getMechanicHandler(decl.type);
                if (!handler) {
                    throw new Error(`[core/216] 未知顶层机制 type "${decl.type}"（角色 ${decl.name}）：未在 core/219 注册（实现在 modules 侧 registerMechanicHandler 登记）`);
                }
                const schema = handler.fields || null;
                if (schema) checkFields(decl, schema, `角色 ${decl.name} 的顶层 ${decl.type}`);
            }
        }
        if (decl.targetRule !== undefined && !TARGET_RULE_TYPES.has(decl.targetRule)) {
            throw new Error(`[core/216] 未知 targetRule "${decl.targetRule}"（角色 ${decl.name}）：mechanics 入口只放行 ${[...TARGET_RULE_TYPES].join(' / ')}（MECHANIC_TARGET_RULES，由 installTargetRule 挂 BEFORE_SELECT_TARGET 钩子）；其余 TARGET_RULES 值不走本入口——不声明即默认选敌，癫/嘲讽等由对应机制接管`);
        }
        for (const [container, allow] of Object.entries(LOCAL_EFFECT_TYPES)) {
            const arr = decl[container];
            if (!Array.isArray(arr)) continue;
            const fieldSchema = INNER_FIELD_SCHEMA[container];
            for (const el of arr) {
                const t = el && el.type;
                if (typeof t !== 'string' || !allow.has(t)) {
                    throw new Error(`[core/216] 未知内层效果 type "${t}"（角色 ${decl.name} 的 ${container}）：不在 core/216 的分发名单内`);
                }
                checkFields(el, fieldSchema[t] || {}, `角色 ${decl.name} 的 ${container}.${t}`);
            }
        }
        if (decl.blocks !== undefined) {
            validateEffectBlocks(decl.blocks, `角色 ${decl.name} 的 blocks`);
            for (const b of decl.blocks) {
                if (b.when !== undefined && !resolveBlockSignal(b.when)) {
                    throw new Error(`[core/216] 效果积木 "${b.key}" 的 when 信号未知（角色 ${decl.name}）：${b.when}`);
                }
                if (b.priority !== undefined && typeof b.priority !== 'number') {
                    throw new Error(`[core/216] 效果积木 "${b.key}" 的 priority 必须是数字（角色 ${decl.name}）`);
                }
            }
        }
    }
}

// 从 gameData 拍平 mechanics 声明（{name, ...mech}），安装与体检对账共用，避免两处各写一份遍历。
/**
 * @param {*} gameData
 * @returns {MechanicDecl[]}
 */
export function buildMechanicDeclarations(gameData) {
    const declarations = [];
    if (!gameData || !gameData.characters) return declarations;
    for (const [name, character] of Object.entries(gameData.characters)) {
        if (!Array.isArray(character.mechanics)) continue;
        for (const mech of character.mechanics) {
            if (mech && typeof mech === 'object') declarations.push({ name, ...mech });
        }
    }
    return declarations;
}

// 阵营去角色化（V6.8.16）：content 机制级 camp 已全删，阵营一律取运行时 unit.camp；
//   按角色名在 A/B 两队找本体，找不到（本体不在场）返回 null —— 由 installDeclaredSkills 过滤掉，不安装。
//   圆真现形后 unit.name 已改成「成昆」，靠 modules/336 写的 state._originName 反查。
//   不返回原 decl：decl.camp 缺失时下游 11 个模块的 `decl.camp === ALLY ? A : B` 会一律判成敌方队。
/**
 * @param {MechanicDecl} decl
 * @param {*} A
 * @param {*} B
 * @returns {MechanicDecl|null}
 */
function withRuntimeCamp(decl, A, B) {
    if (!decl || !decl.name) return decl;
    const units = [...(A || []), ...(B || [])];
    const self = units.find(u => u && u.name === decl.name)
              || units.find(u => u && u.state && u.state._originName === decl.name);
    if (!self || !self.camp) return null;
    return { ...decl, camp: self.camp };
}

/**
 * @param {*} eventBus
 * @param {*} A
 * @param {*} B
 * @param {*} log
 * @param {MechanicDecl[]} declarations
 */
export function installDeclaredSkills(eventBus, A, B, log, declarations) {
    // 安装期先校验全部 type 都有人接，再登记任何 hook（fail-fast，不留半装状态）
    validateMechanicDeclarations(declarations);
    // 阵营去角色化（V6.8.16）：本体不在场的声明直接丢弃（withRuntimeCamp 返回 null → filter 掉），
    //   既不需要声明 camp，也不会把别人的机制装到自己队上。
    declarations = declarations.map(d => withRuntimeCamp(d, A, B)).filter(Boolean);
    for (const decl of declarations) {
        if (!decl || !decl.name) continue;
        installTargetRule(eventBus, A, B, decl);
        installAttributeModifiers(A, B, decl);
        installDodgeRules(decl);
    }
    installDeclaredBlocks(eventBus, A, B, log, declarations);
    installBeforeDamageEffects(eventBus, declarations);
    installOnHitEffects(eventBus, A, B, declarations);
    // 带 type 的声明（chainClaw / kuLian / xinHun / xingFen / dotTick / damageReflect /
    //   linkAttack / followAttack / phantomDisguise …）一律走机制注册表：具体实现由 modules 侧
    //   registerMechanicHandler 提供，core 只负责转发。
    for (const decl of declarations) {
        if (!decl || !decl.type) continue;
        // 技能卡 mechanicType 已接管的 type：由卡安装，跳过旧 handler（原 337/338/345 的空壳占位已删）
        if (getAbilityCardByMechanicType(decl.type)) continue;
        if (!hasMechanicHandler(decl.type)) {
            throw new Error(`[core/216] 未知机制 type "${decl.type}"（角色 ${decl.name}）：未在 core/219 注册`);
        }
        // 第 3 期存量搬家（core/247）：还没改成技能卡的旧机制统一套「存量出招单」作用域安装，
        //   旧 handler 一行不改，它挂的钩子触发经写入窗口真改状态后自动广播 ABILITY_EXECUTED。
        //   已归技能卡接管的（庄铮/冷谦…）由卡自己开单；偷学嫁接（有 stolenFrom 或已在外层作用域）沿用外层偷学单，不重复包。
        const legacyWrap = !getAbilityCardByMechanicType(decl.type) && !decl.stolenFrom
            && !(eventBus && typeof eventBus.inTriggerScope === 'function' && eventBus.inTriggerScope());
        const holder = legacyWrap
            ? ([...(A || []), ...(B || [])].find(u => u && u.alive && (u.name === decl.name || (u.state && u.state._originName === decl.name)))
               || [...(A || []), ...(B || [])].find(u => u && (u.name === decl.name || (u.state && u.state._originName === decl.name))))
            : null;
        if (holder) {
            withLegacyAbilityScope({ owner: decl.name, type: decl.type, label: decl.type, holder, A, B, log }, () => {
                installMechanicByType(eventBus, decl.type, A, B, log, decl);
            });
        } else {
            installMechanicByType(eventBus, decl.type, A, B, log, decl);
        }
    }
}

export function installFromGameData(eventBus, A, B, log, gameData) {
    installDeclaredSkills(eventBus, A, B, log, buildMechanicDeclarations(gameData));
}

function submitLowestHpTarget(data, decl) {
    if (data.unit.name !== decl.name) return;
    // 尊重更高优先级（数字更小）的 handler 已设的结果：癫（priority 1）已随机选好一个，
    //   此时 lowestHp（priority 20）不该覆盖成「血最少的敌人」——韦一笑中了癫就该不分敌友随机打。
    if (data.declaration.targetResult) return;
    const target = pickTargetByRule(TARGET_RULES.LOWEST_HP, data.unit, data.validTargets, { rng: getBattleRng() });
    if (target) {
        data.declaration.targetResult = target;
        data.declaration.targetRuleApplied = true;   // 自带选敌规则：嘲讽不得覆盖
    }
}

function submitHighestHpPctTarget(data, decl) {
    if (data.unit.name !== decl.name) return;
    // 同上：癫已抢先选中的，不覆盖（宋青书中癫同理）。
    if (data.declaration.targetResult) return;
    // 百分比并列改随机：原 reduce 平局取末位，而拒马/幼狮恒满血又 push 在队尾，
    //   宋青书整局只会盯着召唤物打。走统一入口取最高百分比 + 并列随机。
    const target = pickTargetByRule(TARGET_RULES.HIGHEST_HP_PCT, data.unit, data.validTargets, { rng: getBattleRng() });
    if (target) {
        data.declaration.targetResult = target;
        data.declaration.targetRuleApplied = true;   // 自带选敌规则：嘲讽不得覆盖
    }
}

function installTargetRule(eventBus, A, B, decl) {
    if (!decl.targetRule) return;
    const rule = decl.targetRule;
    // 未知值已在安装期 validateMechanicDeclarations 抛错，这里只接合法两条。
    if (rule === TARGET_RULES.LOWEST_HP) {
        registerSettlementHook({
            when: SIGNAL_TYPES.BEFORE_SELECT_TARGET,
            // 先于嘲讽（PANG_TAUNT_FORCE=18）执行：血最少锁定要能挡住嘲讽覆盖
            priority: L.BEFORE_SELECT_TARGET.PANG_TAUNT_FORCE - 1,
            handler: (data) => { submitLowestHpTarget(data, decl); }
        });
    } else if (rule === TARGET_RULES.HIGHEST_HP_PCT) {
        registerSettlementHook({
            when: SIGNAL_TYPES.BEFORE_SELECT_TARGET,
            // 同 lowestHp：先于嘲讽执行，自带选敌规则优先于嘲讽覆盖
            priority: L.BEFORE_SELECT_TARGET.PANG_TAUNT_FORCE - 1,
            handler: (data) => { submitHighestHpPctTarget(data, decl); }
        });
    }
}

function submitBeforeDamageEffects(data, decls) {
    for (const decl of decls) {
        if (data.unit.name !== decl.name) continue;
        for (const eff of decl.beforeDamageEffects) {
            if (eff.type === MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.IGNORE_DEF) {
                data.declarations.push({ type: EFFECT_TYPES.IGNORE_DEF, value: eff.ratio, source: data.unit });
            } else if (eff.type === MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.DAMAGE_MULTIPLIER_IF_POISONED) {
                const xp = getPoisonPayload(data.target, '_xuanmingPoison');
                if (xp && xp.remaining > 0) {
                    data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: 1 + eff.bonus, source: data.unit, label: '鹿角杖法' });
                }
            } else if (eff.type === MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.BONUS_LOST_HP) {
                const lostHp = data.unit.maxHp - data.unit.hp;
                const bonus = Math.floor(lostHp * eff.ratio);
                if (bonus > 0) data.declarations.push({ type: EFFECT_TYPES.BONUS_DMG, value: bonus, source: data.unit, label: eff.label || '额外伤害' });
            } else if (eff.type === MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.BONUS_TARGET_CURRENT_HP) {
                const trueDmg = Math.floor(data.target.hp * eff.ratio);
                if (trueDmg > 0) data.declarations.push({ type: EFFECT_TYPES.BONUS_DMG, value: trueDmg, source: data.unit, label: eff.label || '额外伤害' });
            }
        }
    }
}

function installBeforeDamageEffects(eventBus, declarations) {
    const decls = declarations.filter(d => d && d.name && d.beforeDamageEffects && d.beforeDamageEffects.length > 0);
    if (decls.length === 0) return;
    registerSettlementHook({
        when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
        priority: L.BEFORE_DAMAGE_CALC.TRUE_DMG,
        handler: (data) => { submitBeforeDamageEffects(data, decls); }
    });
}

function installAttributeModifiers(A, B, decl) {
    if (!decl.attributeMods || decl.attributeMods.length === 0) return;
    const side = teamOfDecl(decl, A, B);   // 2026-12-24 去角色化收口：camp 直连选边改统一入口（宿主优先+camp 回退）
    // 同名多实例：属性词条给该阵营所有同名存活单位各挂一份（原来只取首个，第二只白板）
    const targets = (side || []).filter(u => u && u.alive && u.name === decl.name);
    if (targets.length === 0) return;
    for (const target of targets) {
        for (const mod of decl.attributeMods) {
            if (mod.type === MECHANIC_EFFECT_TYPES.ATTRIBUTE_MODS.FORTIFY_INCREMENT_MUL) {
                Object.assign(target.state, { _fortifyIncrement: CONFIG.FORTIFY_INCREMENT * mod.mult, _fortifyCap: CONFIG.FORTIFY_CAP * mod.mult });
            }
        }
    }
}

function submitOnHitEffects(data, onHitDecls) {
    const unit = data.unit;
    const target = data.target;
    // 阶段四（2026-12-21）：HIT_CONFIRMED 顶层旧 data.dmg 退场，改读统一结算事实（core/225 入口）
    const dmg = readAttackSettlement(data, '216 onHitEffects').dmg;
    // 2026-12-15 信号即语义：本 hook 改挂 HIT_CONFIRMED（打中即触发，护罩挡下 dmg=0 照发）。
    //   原先 dmg<=0 整体早退会把「护罩挡下」也当成没打中；按规则分档：
    //   上毒 / 九阳回血属 hit（dmg 无关）照常触发；吸血 / 额外伤害属 damage（依赖实扣伤害）仍需 dmg>0。
    if (!unit || !unit.alive) return;
    const hasDamage = dmg > 0;

    for (const decl of onHitDecls) {
        if (unit.name !== decl.name) continue;
        for (const eff of decl.onHitEffects) {
            if (eff.type === MECHANIC_EFFECT_TYPES.ON_HIT.LEECH) {
                if (!hasDamage) continue;
                const lostPct = (unit.maxHp - unit.hp) / unit.maxHp;
                const ratio = eff.minRatio + (eff.maxRatio - eff.minRatio) * lostPct;
                // 吸血量：rawHeal 未打折。上限增量 heal 只吃减疗、**不夹当前血量缺口**（rawOnly=true）——
                //   满血时缺口=0，用默认口径会把上限增量也算成 0（2026-11-30 老板报「吸血+0，上限→85」）。
                //   内容表「等量提升生命上限和当前血量，无上限」⇒ core/217 抬上限后由 refreshMaxHp 等量抬血，
                //   血与上限等量上涨（满血打满血），不再二次 applyStatChange 回血。
                const rawHeal = Math.max(1, Math.floor(dmg * ratio));
                const heal = previewHeal(unit, rawHeal, true);
                const newMaxHp = getStat(unit, 'maxHp') + heal;   // 与 core/217 L123 的 getStat 同源：unit.maxHp 已被 refreshMaxHp floor 成整数、getStat 保留 1 位小数，两者差 0.5 ⇒ heal=+3 但 delta=2.5，少抬的 0.5 永久丢失
                if (!data.declarations) data.declarations = [];
                // maxHpGain：本次应抬的上限增量（=本次实回 heal）。handler 优先按它累加，
                //   不再用「目标绝对上限 - 当前上限」相减——同帧第二击的 maxHp 是在第一击之前算的，
                //   相减得到 0，第二击吸血就不抬上限了。
                data.declarations.push({ type: EFFECT_TYPES.LEECH, value: rawHeal, source: unit, maxHp: newMaxHp, maxHpGain: heal, factType: FACT_TYPES.WEI_LEECH, factData: { unitName: unit.name, heal, newMaxHp: Math.floor(newMaxHp), unitUid: unit.uid, voiceCue: getVoiceCue(unit, 'leech') } });
            } else if (eff.type === MECHANIC_EFFECT_TYPES.ON_HIT.HEAL_MAX_HP_PCT) {
                // 满血转护盾（与寒离飒左拳·九阳同口径）：rawOnly 拿打折后应发额度，
                //   应发 − 实回 = 溢出，进永久护盾 _permShield（截脉/寒毒都算在 nominal 里）
                const rawNominal = Math.floor(unit.maxHp * eff.pct);
                // ★ 第三参 true（rawOnly）不可丢：只打折、不夹 maxHp 缺口。丢了满血时 nominal 会被 gap=0
                //   夹成 0 ⇒ 满血九阳永不给护盾；改成用 rawNominal 直接算又会让「被打折掉的治疗量变护盾」。
                const nominal = previewHeal(unit, rawNominal, true);
                // 实回按 core/217 HEAL handler 口径（先夹 maxHp 缺口、再打折），保证文案/飘字 = 血条
                const heal = previewHeal(unit, Math.min(rawNominal, Math.max(0, unit.maxHp - unit.hp)));
                // 回血声明恒发（含满血 heal=0）：溢出转盾交给 core/217 结算期按实回算。
                //   旧版满血时 heal=0 直接跳过声明，九阳护盾永远发不出来（2026-12-03 老板报）。
                if (!data.declarations) data.declarations = [];
                // 账本不在声明期记：auditGroup/auditSource 只是「账本归属」载荷，真正记账在 core/217 HEAL
                //   结算 handler 里按「applyStatChange 前后 hp 差（应用后实落量）」写同一 group——
                //   声明期只有 previewHeal 预演，同帧前序回血/伤害会让预演≠落地 ⇒ 账本与 fact.heal 分叉。
                data.declarations.push({ type: EFFECT_TYPES.HEAL, value: rawNominal, source: unit, factType: FACT_TYPES.HEAL, auditGroup: 'nineYangHeal', auditSource: '九阳神功治疗', overflowToShield: true, overflowValue: nominal, overflowLabel: '九阳神功', overflowIcon: '☀️', factData: { unitName: unit.name, heal, hpBefore: fmtHp(unit.hp), hpAfter: fmtHp(unit.hp + heal), unitUid: unit.uid, maxHp: unit.maxHp, stacks: 1, icon: '☀️', label: '九阳神功回复', mode: 'plusTrail', anchorVerb: '回复' } });
            } else if (eff.type === MECHANIC_EFFECT_TYPES.ON_HIT.POISON) {
                // 免疫毒素（庄铮·断锤形态 / 防化弟子）：完全不上毒，格子不挂 ❄️。
                //   必须回调 core/214 拦毒钩子并落一行提示——否则鹿杖客打免疫目标时战报完全静默，
                //   玩家以为玄冥神掌没上毒（2026-11-25 老板报）；此前 319 寒毒 / 331 dotTick / 339 蹦蹦毒
                //   三个消费点都调了 poisonBlockedByHook，只有本处裸 continue，防化弟子的拦毒回血永远不触发。
                if (isImmuneTo(target, 'poison')) {
                    poisonBlockedByHook(target, { stateKey: '_xuanmingPoison', declarations: data.declarations, log: data.log, A: data.A, B: data.B });
                    const blockedLine = { type: 'info', text: `<span class="purple">❄️ ${unit.name} 的玄冥神掌：${target.name} 免疫毒素，寒毒未附着</span>` };
                    if (data.group && data.group.data && Array.isArray(data.group.data.entries)) data.group.data.entries.push(blockedLine);
                    else if (data.log) data.log.push(blockedLine);
                    continue;
                }
                // 不衰减 + 可叠加 + 无上限：每命中 stacks+1、remaining 刷新为 duration。
                //   每回合伤害 = maxHp × dotPercents[0] × stacks（结算见 modules/331 dotTick）
                const prev = getPoisonPayload(target, '_xuanmingPoison');
                const stackDecision = canStackWith(STACK_RULES.STACK, prev);
                const stacks = stackDecision.stacks;
                setPoisonPayload(target, '_xuanmingPoison', { remaining: eff.duration, dotPercents: [...eff.dotPercents], stacks }, unit.name);
                const poisonFact = { factType: FACT_TYPES.XUAN_MING_POISONED, data: { attackerName: unit.name, targetName: target.name, dotPercents: eff.dotPercents, stacks, voiceCue: getVoiceCue(unit, 'poison') } };
                if (data.log) {
                    const group = data.group;
                    if (group) {
                        const idx = data.log.indexOf(group);
                        if (idx >= 0) data.log.splice(idx + 1, 0, poisonFact);
                        else data.log.push(poisonFact);
                    } else {
                        data.log.push(poisonFact);
                    }
                }
            } else if (eff.type === MECHANIC_EFFECT_TYPES.ON_HIT.BONUS_LOST_HP) {
                if (!hasDamage) continue;
                const lostHp = unit.maxHp - unit.hp;
                const bonus = Math.floor(lostHp * eff.ratio);
                if (bonus > 0) {
                    if (!data.declarations) data.declarations = [];
                    data.declarations.push({ type: EFFECT_TYPES.BONUS_DMG, value: bonus, source: unit, label: eff.label || '额外伤害', logText: null });
                }
            }
        }
    }
}

function installOnHitEffects(eventBus, A, B, declarations) {
    const onHitDecls = declarations.filter(d => d && d.name && d.onHitEffects && d.onHitEffects.length > 0);
    if (onHitDecls.length === 0) return;
    registerSettlementHook({
        // 2026-12-15 信号即语义：on-hit 类效果统一挂 HIT_CONFIRMED（命中即触发，护罩挡下也发）
        when: SIGNAL_TYPES.HIT_CONFIRMED,
        priority: L.HIT_CONFIRMED.ON_HIT,
        handler: (data) => { submitOnHitEffects(data, onHitDecls); }
    });
}

function installDodgeRules(decl) {
    if (!decl.dodgeRules || decl.dodgeRules.length === 0) return;
    for (const rule of decl.dodgeRules) {
        if (rule.type === MECHANIC_EFFECT_TYPES.DODGE_RULES.LOST_HP_PERCENT) {
            registerDodgeRule((unit) => {
                if (unit.name !== decl.name || !unit.alive) return 0;
                const lostPct = (unit.maxHp - unit.hp) / unit.maxHp;
                return lostPct * rule.max;
            });
        }
    }
}
// ═══════════════════════════════════════════════════════════
// 参数化效果积木（主梁 3）：content mechanics[].blocks 声明式安装
//   blocks: [{ key, params?, when?, priority? }]
//   · 不写 when：安装期立即按顺序执行（如开局给词条/护盾）；
//   · 写 when：挂到对应信号（SIGNAL_TYPES 的键名或信号字符串），触发时执行；
//     此时积木 ctx.unit/source=持有者角色，ctx.target=信号 data.target（没有则回落到持有者）。
//   积木列表由 modules/381-effect-blocks.js 注册到 core/248；未注册 key / 缺参数在安装期直接抛错。
// ═══════════════════════════════════════════════════════════
function resolveBlockSignal(when) {
    if (typeof when !== 'string' || !when) return null;
    const mapped = SIGNAL_TYPES[when] || when;
    const all = typeof SIGNAL_TYPES === 'object' ? Object.values(SIGNAL_TYPES) : [];
    return all.indexOf(mapped) >= 0 ? mapped : null;
}

function installDeclaredBlocks(eventBus, A, B, log, declarations) {
    for (const decl of declarations) {
        if (!Array.isArray(decl.blocks) || decl.blocks.length === 0) continue;
        const all = [...(A || []), ...(B || [])];
        const holder = all.find(u => u && u.alive && (u.name === decl.name || (u.state && u.state._originName === decl.name)))
            || all.find(u => u && (u.name === decl.name || (u.state && u.state._originName === decl.name)));
        if (!holder) continue;
        const installOne = () => {
            for (const block of decl.blocks) {
                const where = `角色 ${decl.name} 的 blocks.${block.key}`;
                if (block.when !== undefined) {
                    const when = resolveBlockSignal(block.when);
                    const priority = typeof block.priority === 'number' ? block.priority : 0;
                    registerSettlementHook({
                        when,
                        priority,
                        handler: (data) => {
                            const d = data || {};
                            const target = d.target || holder;
                            return runEffectBlocks([block], {
                                A: d.A || A, B: d.B || B, log: d.log || log,
                                unit: holder, source: holder, target, decl, data: d
                            }, where);
                        }
                    });
                } else {
                    runEffectBlocks([block], { A, B, log, unit: holder, source: holder, target: holder, decl }, where);
                }
            }
        };
        withLegacyAbilityScope({ owner: decl.name, type: 'blocks', label: 'blocks', holder, A, B, log }, installOne);
    }
}