import { getStatePermShield, getStateShield, setStatePermShield, setStateShield } from './218-state-keys.js';
// core/253-effect-combat-handlers.js — 内置溅射/反弹/属性变更/斩杀/连锁爪 Effect Handler（从 core/241 拆出）
// 预估字节数：约 18.8 KB（19259 字节）
// V1.1.2 | 2026-12-29 溅射破护罩改读写 kongJianShield 效果实例（原 _immuneShield）
// V1.1.1 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.1.1（本轮核心改动为架构迁移/拆分收口）
// V1.1.0 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V1.1.0，此前漏写日志行；本次仅补日志、逻辑零改）
// V1.0.0 | 2026-12-25 从 core/241-effect-handlers-impl.js 按效果族拆出

export const VER = 'core/253-effect-combat-handlers.js V1.1.2';
import { eventBus, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { applyStatChange, refreshMaxHp, query, emitEvent, addMod, getStat, recordHpAudit, killUnit, stealHealByHook, absorbTimedShield, absorbDamageViaHooks, emitHpChange } from './214-battle-shared.js';
import { flushBattleEvents, fmtHp, pushFact } from '../infra/102-core-utils.js';
import { SIGNAL_TYPES, BUFF_TYPES, BUFF_SUBTYPES, UNIT_EVENT_TYPES, ROLE_TYPES, FACT_TYPES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { registerCalcModifier } from './222-registry-calc.js';
import { isImmuneTo } from './218-state-keys.js';
import { isEffectivelyAlive } from './203-battle-utils.js';
import { resolveHealSettlement, attachHealMods, writeHealFactData } from './226-heal-settlement.js';
import { registerEffectHandler, getEffectHandler } from './240-effect-registry.js';
import { applyAllDamageLeech } from './252-effect-heal-handlers.js';
import { getExtraShieldPool, setExtraShieldPool } from './229-battle-shield-ops.js';
import { getEffectInstance, removeEffectInstance } from './248-effect-instances.js';
registerEffectHandler(EFFECT_TYPES.SPLASH, (ctx) => {
    const executed = [];
    for (const decl of ctx.decls) {
        if (!decl.targets || decl.targets.length === 0) continue;
        for (const st of decl.targets) {
            if (!st.alive) continue;
            // 金刚不坏护罩（空见）：吸收一次伤害——不扣血、不发 SPLASH_DAMAGED（被挡=没受伤，不触发"友方受伤"）
            const kjShield = st.state ? getEffectInstance(st, 'kongJianShield') : null;
            if (kjShield) {
                const sh = kjShield;
                removeEffectInstance(st, 'kongJianShield');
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
                if (splashLoss > 0 && getStateShield(st) > 0) {
                    const a = Math.min(getStateShield(st), splashLoss);
                    setStateShield(st, getStateShield(st) - (a)); splashLoss -= a;
                }
                if (splashLoss > 0 && getExtraShieldPool(st) > 0) {
                    const a = Math.min(getExtraShieldPool(st), splashLoss);
                    setExtraShieldPool(st, getExtraShieldPool(st) - a); splashLoss -= a;
                }
                if (splashLoss > 0 && getStatePermShield(st) > 0) {
                    const a = Math.min(getStatePermShield(st), splashLoss);
                    setStatePermShield(st, getStatePermShield(st) - (a)); splashLoss -= a;
                }
                // 九阳援护（张无忌）：2/4/6/8 号位队友自己的盾扣完后，剩余溅射由九阳护盾代挡
                if (splashLoss > 0) splashLoss -= absorbDamageViaHooks(st, splashLoss, ctx.allySide, ctx.enemySide, ctx.log);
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
        const reboundGroup = decl.factType === FACT_TYPES.HORSE_REBOUND ? 'horseRebound' : decl.factType === FACT_TYPES.FORTIFY_REBOUND ? 'fortifyRebound' : decl.factType === FACT_TYPES.DISCIPLE_REBOUND ? 'discipleRebound' : decl.factType === FACT_TYPES.DODGE_REBOUND ? 'dodgeRebound' : null;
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
            if (clawPayload.derivedEntries.length > 0) hit.followEntries = clawPayload.derivedEntries.map(e => ({ ...e, clawFast: true }));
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
            if (getStateShield(chainTarget) > 0) {
                const a = Math.min(getStateShield(chainTarget), hpLoss);
                setStateShield(chainTarget, getStateShield(chainTarget) - (a));
                hpLoss -= a;
            }
            if (getExtraShieldPool(chainTarget) > 0) {   // 20% 独立池与 core/212 同序：普通盾 → 独立池 → 永久盾
                const a = Math.min(getExtraShieldPool(chainTarget), hpLoss);
                setExtraShieldPool(chainTarget, getExtraShieldPool(chainTarget) - a);
                hpLoss -= a;
            }
            if (getStatePermShield(chainTarget) > 0) {
                const a = Math.min(getStatePermShield(chainTarget), hpLoss);
                setStatePermShield(chainTarget, getStatePermShield(chainTarget) - (a));
                hpLoss -= a;
            }
            // 九阳援护（张无忌）：2/4/6/8 号位队友自己的盾扣完后，剩余爪伤由九阳护盾代挡
            if (hpLoss > 0) hpLoss -= absorbDamageViaHooks(chainTarget, hpLoss, ctx.allySide, ctx.enemySide, ctx.log);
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
            hit.data._shield = getStateShield(chainTarget) || 0;
            hit.data._shieldExtra = getExtraShieldPool(chainTarget);
            hit.data._permShield = getStatePermShield(chainTarget) || 0;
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
            if (execPayload.derivedEntries.length > 0) decl.execute.followEntries = execPayload.derivedEntries.map(e => ({ ...e, clawFast: true }));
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
