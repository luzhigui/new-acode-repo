// modules/331-custom-effects.js — 通用机制注册（dotTick 毒、反伤弟子护盾）+ 声明化 buff 效果装配器（2026-12-23 从 core/204 迁出）
// 预估字节数：约 34 KB（35263 字节）
export const VER = 'modules/331-custom-effects.js V1.4.0';


import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { registerSettlementHook, EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, FACT_TYPES, MECHANIC_TYPES, MECHANIC_META } from '../infra/106-battle-enums.js';
import { recordHpAudit, poisonBlockedByHook, addMod } from '../core/214-battle-shared.js';
import { CONFIG } from '../core/201-config-5v5-test.js';
const C = CONFIG;
import { isCCImmune, isImmuneTo } from '../core/218-state-keys.js';
import { fmtNum } from '../infra/102-core-utils.js';

// 机制注册表已下沉 core/219，本文件只负责注册具体机制
export { registerMechanicHandler, hasMechanicHandler, installMechanicByType } from '../core/219-mechanic-registry.js';

// dotTick：通用 DOT tick 原语（每回合按剩余数取档扣血）。
// 声明形态（type 值见 MECHANIC_TYPES.DOT_TICK）：
//   { type: "dotTick", stateKey: "_xuanmingPoison", factKey: "XUAN_MING_DOT", reason: "玄冥中毒", sourceName: "鹿杖客" }
// stateKey 指向的状态结构：{ remaining: number, dotPercents: [..] }
//   —— percentages 由施加端（onHitEffects: poison）写入 state，tick 端只负责按 remaining 取档。
registerMechanicHandler(MECHANIC_TYPES.DOT_TICK, {
    // reason/sourceName 可选（sourceName 缺省时 tick fact 不带 source）
    fields: { stateKey: 'string', factKey: 'string' },
    install({ eventBus, decl }) {
        const factType = FACT_TYPES[decl.factKey];
        if (!factType) throw new Error(`[dotTick] 未知 factKey: ${decl.factKey}`);
        const meta = MECHANIC_META[MECHANIC_TYPES.DOT_TICK];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority,
            handler: (data) => {
                const allUnits = [...(data.A || []), ...(data.B || [])];
                const source = decl.sourceName ? allUnits.find(u => u.name === decl.sourceName) : null;
                allUnits.forEach(u => {
                    if (!u.alive) return;
                    // 免疫毒素（庄铮·断锤形态/防化弟子）：毒不结算——直接抹掉，连抑疗一起消失；
                    //   回调 core/214 钩子，供防化弟子（modules/340）按「拦一次毒回一次奶」记账
                    if (isImmuneTo(u, 'poison')) {
                        const it = u.state[decl.stateKey];
                        if (it && it.remaining > 0) {
                            u.state[decl.stateKey] = null;
                            poisonBlockedByHook(u, { stateKey: decl.stateKey, declarations: data.declarations, log: data.log, A: data.A, B: data.B });
                        }
                        return;
                    }
                    const st = u.state[decl.stateKey];
                    if (!st || st.remaining <= 0) return;
                    st.remaining--;
                    // 不衰减 + 可叠加：固定取首档 pct，按 stacks 倍乘（无上限）
                    const stacks = st.stacks || 1;
                    const pct = (st.dotPercents[0] || 0) * stacks;
                    const dot = Math.floor(u.maxHp * pct);
                    if (dot > 0) {
                        data.declarations.push({
                            type: EFFECT_TYPES.ROUND_STAT_GRANT,
                            field: 'hp',
                            delta: -dot,
                            target: u,
                            source,
                            reason: decl.reason
                        });
                        // isDead 用预测值：毒是声明式扣血，u.hp 此刻尚未落账，结算阶段才 applyStatChange。
                        //   原 isDead: !u.alive 在声明期恒为 false ⇒ 寒毒致死从不带死亡标记。
                        data.log.push({ factType, data: { unitName: u.name, dot, uidD: u.uid, maxHp: u.maxHp, isDead: (u.hp - dot) <= 0, stacks } });
                        // 审计账本：玄冥中毒自身 hp 贡献记进 unit._audit.hp，供 stat-decl 对照器按
                        //   group='xuanMingDot' 比对「声明 dot vs 实际扣血」。审计容器全库无读点、详情弹窗只渲染 atk/def。
                        recordHpAudit(u, 'xuanMingDot', -dot, '玄冥中毒');
                    }
                });
            }
        });
    }
});

// damageReflect：反伤护盾，纯数据接入
// 数据源：gameData.characters["反伤弟子"].mechanics
// 反伤弟子受击后反弹 30% 给攻击者
registerMechanicHandler(MECHANIC_TYPES.DAMAGE_REFLECT, {
    fields: { reflectRatio: 'number', defDown: 'number', jinMaiRounds: 'number' },
    install({ eventBus, decl }) {
        // 反弹率唯一来源：内容表 characters.反伤弟子.mechanics.damageReflect.reflectRatio（1 = 100%）
        const ratio = decl && decl.reflectRatio;
        if (typeof ratio !== 'number') throw new Error('缺机制参数: damageReflect.reflectRatio');
        const meta = MECHANIC_META[MECHANIC_TYPES.DAMAGE_REFLECT];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],
            handler: (data) => {
                const { unit, target } = data || {};
                // 阶段三（2026-12-21）：数值/状态改读统一结算事实 payload.settlement（core/209）；阶段四统一经 core/225 入口
                const settlement = readAttackSettlement(data, '331 反伤弟子');
                // 仅反伤弟子存活并实际承伤时触发。去名字字面量：用声明自带的 decl.name
                //   （buildMechanicDeclarations 注入的角色名），不再硬编码「反伤弟子」
                if (!target || target.name !== decl.name || !target.alive) return;
                // 护罩挡下仍触发，见 19 号文档 §4.2
                if ((!settlement.dmg || settlement.dmg <= 0) && !settlement.shielded) return;
                const value = Math.floor(settlement.dmg * ratio);
                if (value <= 0) return;
                // 2026-12-02 老板拍板：反伤同时削弱攻击者——抑疗 2 回合（-33%）+ 每次 -4 防御（可无限叠）
                const defDown = typeof decl.defDown === 'number' ? decl.defDown : 4;
                const jinRounds = typeof decl.jinMaiRounds === 'number' ? decl.jinMaiRounds : 2;
                const sideEffects = [];
                if (unit && defDown > 0) {
                    addMod(unit, 'def', { source: '反伤弟子', value: -defDown, ttl: 'permanent', group: 'reflectDefDown', op: 'add', kind: 'mechanic' });
                    sideEffects.push(`防御-${defDown}`);
                }
                // 抑疗属控制类削弱：免疫控制者（寒离飒等）不挂，反弹伤害与防御-4 照常
                if (unit && unit.state && jinRounds > 0 && !isCCImmune(unit)) {
                    // 独立字段（不与杨逍截脉共用 _jinMai）：剩余回合取较大值刷新，不叠加
                    const cur = unit.state._reflectJinMai;
                    const curR = cur && cur.rounds > 0 ? cur.rounds : 0;
                    unit.state._reflectJinMai = { rounds: Math.max(curR, jinRounds), ratio: CONFIG.HEAL_REDUCE_MULT };
                    sideEffects.push(`抑疗${Math.round((1 - CONFIG.HEAL_REDUCE_MULT) * 100)}%`);
                }
                if (!data.declarations) data.declarations = [];
                data.declarations.push({
                    type: EFFECT_TYPES.REBOUND,
                    value,
                    source: target,         // 反弹来源=反伤弟子
                    target: unit,            // 承受反弹者=进攻者
                    // 2026-11-04 补弹幕：factType 驱动 416 翻译 → REBOUND 舞台（飘字落攻击者头上）
                    factType: FACT_TYPES.DISCIPLE_REBOUND,
                    factData: { unitName: unit ? unit.name : '攻击者', sourceName: target.name, unitUid: unit ? unit.uid : null, rebound: value },
                    logText: `⚡ 反伤护盾：${target.name}反弹 ${fmtNum(value)} 点伤害给 ${unit ? unit.name : '攻击者'}${sideEffects.length ? `，并使其${sideEffects.join('、')}` : ''}`
                });
            }
        });
        // 反伤抑疗递减：只减本机制自己的字段；每单位每回合只减一次（防多个反伤弟子各减一遍）
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],
            handler: (data) => {
                [...(data.A || []), ...(data.B || [])].forEach(u => {
                    if (!u || !u.alive || !u.state) return;
                    if (u.state._reflectJinMaiTicked) return;
                    u.state._reflectJinMaiTicked = true;
                    const jm = u.state._reflectJinMai;
                    if (!jm || !(jm.rounds > 0)) return;
                    u.state._reflectJinMai = jm.rounds - 1 > 0 ? { ...jm, rounds: jm.rounds - 1 } : null;
                });
            }
        });
    }
});
import { eventBus } from '../infra/101-event-bus.js';
import { BUFF_TYPES, BUFF_SUBTYPES, ROLE_TYPES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { pushFact } from '../infra/102-core-utils.js';
import { getSkillParams, requireBuffField } from '../core/201-config-5v5-test.js';
import { hasBuff, getUnitRow, getAdjacentPositions, isEffectivelyAlive, hasBrotherPermanent, isBrotherHerselfWithPermanent, resolveTargetRelation } from '../core/203-battle-utils.js';
import { applyStatChange, getStat, getBattleRng, resolvePushOrStun, previewHeal, query, isSisterHexEnhanced } from '../core/214-battle-shared.js';
import { applyMindControl_Normal, applyMindControl_Sister } from '../core/215-buff-effects.js';
import { isTeamHexExcluded } from '../core/204-buff-system.js';
import { registerBuffEffectInstaller } from '../core/219-mechanic-registry.js';
// 嗜血狂刀：战士攻击吸血
export function submitBloodthirstDeclaration(data) {
    const { unit, target, allySide, enemySide, log } = data;
    const dmg = readAttackSettlement(data, '204 嗜血狂刀').dmg;
    if (!unit.alive) return;
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯（她有自己的背水掷骰吸血）
    const unitBuffs = allySide._activeBuffs || [];
    const hasSister = isSisterHexEnhanced(allySide);
    const isBrother = unit.isXiaoZhaoBrother;

    if (hasBuff(unitBuffs, BUFF_TYPES.BLOODTHIRST) && unit.role === ROLE_TYPES.WARRIOR && dmg > 0) {
        // 姊强化：吸血率翻倍（普通 80% → 强化 160%，读 content hexEnhance.bloodthirst.leechRatio）
        const enhanceBT = hasSister ? getSkillParams('小昭', 'hexEnhance').bloodthirst : null;
        const leechRatio = (enhanceBT && enhanceBT.leechRatio != null) ? enhanceBT.leechRatio : C.BUFFS.bloodthirst.leechRatio;
        // 声明量必须填原值：core/217 LEECH handler 落账时还会再走一次截脉/寒毒打折，
        //   这里若直接填 preview 值会被打两次折（50% 变 25%）；preview 只用于飘字/审计「实际落地值」
        const rawLeech = Math.floor(dmg * leechRatio);
        const leechVal = previewHeal(unit, rawLeech);
        const decl = { type: EFFECT_TYPES.LEECH, value: rawLeech, source: unit, factType: FACT_TYPES.BLOOD_THIRST_LEECH, factData: { unitName: unit.name, leechVal, isBrother, unitUid: unit.uid } };
        if (!data.declarations) data.declarations = [];
        if (leechVal > 0) {
            data.declarations.push(decl);
            // 审计账本：记进 unit._audit.hp，零游戏逻辑副作用
            recordHpAudit(unit, 'bloodthirstLeech', leechVal, '嗜血狂刀'); // 账本记实际落地值（与 factData.leechVal 同口径）
        }
        // 姊强化：移除必出双击逻辑，只保留数值翻倍（forceDoubleStrike 已从 002-hex-enhance.json 移除）
    } else if (hasBrotherPermanent(allySide, BUFF_TYPES.BLOODTHIRST) && unit.role === ROLE_TYPES.WARRIOR && dmg > 0) {
        // 同主分支：声明量填原值，preview 只用于飘字/审计
        const rawLeech = Math.floor(dmg * C.BUFFS.bloodthirst.leechRatio);
        const leechVal = previewHeal(unit, rawLeech);
        if (!data.declarations) data.declarations = [];
        if (leechVal > 0) {
            data.declarations.push({ type: EFFECT_TYPES.LEECH, value: rawLeech, source: unit, factType: FACT_TYPES.BLOOD_THIRST_LEECH, factData: { unitName: unit.name, leechVal, isBrother, unitUid: unit.uid } });
            // 审计账本（同分支 1）：记进 unit._audit.hp，零游戏逻辑副作用
            recordHpAudit(unit, 'bloodthirstLeech', leechVal, '嗜血狂刀'); // 账本记实际落地值（与 factData.leechVal 同口径）
        }
    }
}

export function registerBloodthirst(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.BLOODTHIRST,
        handler: (data) => { submitBloodthirstDeclaration(data); }
    });
}

// 热血奋战：攻击后回复已损失生命
export function submitHotBloodDeclaration(data) {
    const { unit, allySide, enemySide, log } = data;
    if (!unit.alive || unit.hp >= unit.maxHp) return;
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    const unitBuffs = allySide._activeBuffs || [];
    const hasSister = isSisterHexEnhanced(allySide);
    const isBrother = unit.isXiaoZhaoBrother;
    // 热血奋战仅在持有该 buff 或小昭·妹本人带永久热血时触发；
    //   永久版只给妹本人（12-06 收口曾误改成本队共享，队友攻击也回血，12-09 改回）；回合版仍是团队 buff，全队共享。
    // 2026-11-22 三渡阵位热血奋战：7/9 号位敌方单位挂 _sanDuHotBlood 旗（342 阵位授予），同享热血管线
    const active = hasBuff(unitBuffs, BUFF_TYPES.HOT_BLOOD) || !!(unit.state && unit.state._sanDuHotBlood);
    const brotherActive = isBrotherHerselfWithPermanent(unit, BUFF_TYPES.HOT_BLOOD);
    if (!active && !brotherActive) return;
    const enhanceHB = hasSister ? query('xiaoHexEnhance', allySide, unitBuffs, BUFF_TYPES.HOT_BLOOD) : null;
    const leechPct = enhanceHB ? (enhanceHB.leechPct || C.BUFFS.hotBlood.leechRatio) : C.BUFFS.hotBlood.leechRatio;
    Object.assign(unit.state, { _hotBloodCount: (unit.state._hotBloodCount || 0) + 1 });
    let isDouble = false;
    // 翻倍节奏统一走 critPattern（元素=周期内第几次翻倍，末位=周期长度）：
    //   姊强化读 002（[1,2,3]=全部翻倍），普通版读 001（[1,3]=每3次的第1、3次）；
    //   妹永久版本来就走普通版分支（无 enhanceHB），自动读普通节奏。
    //   两边都没配才回落固定间隔翻倍（HOT_BLOOD_CRIT_INTERVAL 旧口径）。
    const hbPattern = (enhanceHB && Array.isArray(enhanceHB.critPattern)) ? enhanceHB.critPattern
        : (Array.isArray(C.BUFFS.hotBlood.critPattern) ? C.BUFFS.hotBlood.critPattern : null);
    if (hbPattern && hbPattern.length) {
        const cycleLen = hbPattern[hbPattern.length - 1] || C.HOT_BLOOD_CRIT_INTERVAL;
        const pos = (unit.state._hotBloodCount - 1) % cycleLen + 1;
        isDouble = hbPattern.includes(pos);
    } else {
        isDouble = unit.state._hotBloodCount % C.HOT_BLOOD_CRIT_INTERVAL === 0;
    }
    const ratio = isDouble ? leechPct * 2 : leechPct;
    // 声明量填原值（core/217 HEAL handler 落账时再走一次截脉/寒毒打折，填 preview 会二次打折）；
    //   preview 只用于飘字/审计的实际落地值
    const rawLeech = Math.min(Math.floor((unit.maxHp - unit.hp) * ratio), unit.maxHp - unit.hp);
    const leech = previewHeal(unit, rawLeech);
    if (leech > 0) {
        if (!data.declarations) data.declarations = [];
        data.declarations.push({ type: EFFECT_TYPES.HEAL, value: rawLeech, source: unit, isDouble, factType: FACT_TYPES.HOT_BLOOD_HEAL, factData: { unitName: unit.name, leech, tag: isDouble ? '❤️‍🔥 热血奋战(翻倍)' : '❤️ 热血奋战', isBrother, unitUid: unit.uid } });
        // 审计账本：记进 unit._audit.hp，零游戏逻辑副作用
        recordHpAudit(unit, 'hotBloodHeal', leech, '热血奋战'); // 账本记实际落地值（与 factData.leech 同口径）
    }
}

export function registerHotBlood(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.HOT_BLOOD,
        handler: (data) => { submitHotBloodDeclaration(data); }
    });
}

// 背水一战·姐姐强化专属吸血（15%）
export function submitLastStandLeechDeclaration(data) {
    const { unit } = data;
    const dmg = readAttackSettlement(data, '204 背水姐姐吸血').dmg;
    if (!unit || !unit.alive || !dmg || dmg <= 0) return;
    const ratio = unit.state._lastStandLeechRatio;
    if (!ratio) return;

    const rawLeech = Math.floor(dmg * ratio);
    const leechVal = previewHeal(unit, rawLeech);
    if (leechVal > 0) {
        if (!data.declarations) data.declarations = [];
        data.declarations.push({
            type: EFFECT_TYPES.LEECH, value: rawLeech, source: unit,
            factType: FACT_TYPES.HEAL,
            factData: { unitName: unit.name, heal: leechVal, hpBefore: unit.hp, hpAfter: unit.hp + leechVal, unitUid: unit.uid, maxHp: unit.maxHp, stacks: 1, icon: '🩸', label: '背水一战吸血', mode: 'plusTrail', anchorVerb: '吸血' }
        });
        recordHpAudit(unit, 'lastStandLeech', leechVal, '背水一战吸血');
    }
}

export function registerLastStandLeech(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.LEECH,
        handler: (data) => { submitLastStandLeechDeclaration(data); }
    });
}

// 乘风突袭：飞行单位攻击时波及同行 + 概率击退
export function submitWindAssaultDeclaration(data) {
    const { unit, target, allySide, enemySide, log } = data;
    const dmg = readAttackSettlement(data, '204 乘风突袭').dmg;
    const rng = getBattleRng();
    if (!unit.alive || !target || !target.alive) return;
    if (target.camp === unit.camp) return;
    const unitBuffs = allySide._activeBuffs || [];
    const active = hasBuff(unitBuffs, BUFF_TYPES.WIND_ASSAULT) && unit.role === ROLE_TYPES.FLYER;
    const brotherActive = unit.role === ROLE_TYPES.FLYER && hasBrotherPermanent(allySide, BUFF_TYPES.WIND_ASSAULT);
    if (!active && !brotherActive) return;
    const enhance = query('xiaoHexEnhance', allySide, unitBuffs, BUFF_TYPES.WIND_ASSAULT);
    const hitProb = enhance ? Math.floor(enhance.hitProb * 100) : Math.floor(C.BUFFS.windAssault.hitProb * 100);
    const pushProb = enhance ? Math.floor(enhance.pushProb * 100) : Math.floor(C.BUFFS.windAssault.pushProb * 100);
    const label = brotherActive ? '🕷️ 蛛风' : '🦅 乘风突袭';
    if (rng.nextInt(1, 100) <= hitProb) {
        // 姊强化不再额外加伤（改为持续 +1 回合，见 modules/329 createBuffObject）
        const row = getUnitRow(target.pos);
        const rowTargets = enemySide.filter(u => isEffectivelyAlive(u) && getUnitRow(u.pos) === row && u.uid !== target.uid && !(u.state._flyMode === 'butterfly') && !(u.state._flyMode === 'spider') && !u.state._spiderFlying);
        if (rowTargets.length > 0) {
            const splashDmg = Math.floor(dmg);
            // 主伤被护罩全吸收时 dmg=0：0 伤害的溅射仍会触发挨打增益/流星成长等副作用，直接不声明
            if (splashDmg > 0) {
                if (!data.declarations) data.declarations = [];
                data.declarations.push({ type: EFFECT_TYPES.SPLASH, value: splashDmg, targets: rowTargets, buffType: BUFF_SUBTYPES.WIND_ASSAULT, attackerUid: unit.uid, primaryUid: target.uid, splashUids: rowTargets.map(t => t.uid), splashDmg, factType: FACT_TYPES.WIND_ASSAULT_SPLASH, factData: { label, targets: rowTargets.map(t => ({ uid: t.uid, name: t.name })), splashDmg } });
            } else if (log) {
                log.push({ factType: FACT_TYPES.WIND_ASSAULT_FAIL, data: { label, reason: '主伤为 0，不产生溅射' } });
            }
        } else {
            log.push({ factType: FACT_TYPES.WIND_ASSAULT_FAIL, data: { label, reason: '波及无同行目标' } });
        }
    } else {
        log.push({ factType: FACT_TYPES.WIND_ASSAULT_FAIL, data: { label, reason: '波及触发失败' } });
    }
    if (rng.nextInt(1, 100) <= pushProb) {
        // 击退/眩晕统一判定：7-9 号位退无可退改为眩晕（与胖远桥·年轻气盛共用 core/214）
        // 取队口径：allySide/enemySide 是「攻击方视角」的别名（allySide=攻击方自己那队），而 target.camp 是全局阵营
        //   ——必须拿 unit.camp 作参照，不能拿 CAMP_TYPES.ALLY。原写法 `target.camp === CAMP_TYPES.ALLY ? allySide : enemySide`
        //   在敌方飞行单位触发时会取到攻击方自己那队，把敌方单位换进我方格（跨阵营换位、同阵营双人同格）。
        //   同文件 submitMeteorShowerDeclaration 用的就是 `target.camp === unit.camp` 的正确写法。
        const targetTeam = resolveTargetRelation(target, allySide) === 'enemy' ? enemySide : allySide;
        resolvePushOrStun(target, targetTeam, log, label);
    } else {
        log.push({ factType: FACT_TYPES.WIND_ASSAULT_FAIL, data: { label, reason: '击退触发失败' } });
    }
    eventBus.emit(SIGNAL_TYPES.ON_POSITION_SWAP, { allySide, enemySide, log });
}

export function registerWindAssault(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.WIND_ASSAULT,
        handler: (data) => { submitWindAssaultDeclaration(data); }
    });
}

// 流星赶月：远程攻击加深 + 溅射 + 降防
export function submitMeteorShowerDeclaration(data) {
    const { unit, target, allySide, enemySide, log } = data;
    const dmg = readAttackSettlement(data, '204 流星赶月').dmg;
    if (!unit.alive || !target || !target.alive) return;
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    const unitBuffs = allySide._activeBuffs || [];
    const isBrother = unit.isXiaoZhaoBrother;
    const active = hasBuff(unitBuffs, BUFF_TYPES.METEOR_SHOWER) && unit.role === ROLE_TYPES.RANGED;
    const brotherActive = unit.role === ROLE_TYPES.RANGED && hasBrotherPermanent(allySide, BUFF_TYPES.METEOR_SHOWER);
    if (!active && !brotherActive) return;
    // 姊强化·飞箭雨：全屏真伤，与下方「主目标加伤 + 溅射 + 降防」叠加（V6.8.2 删 return：
    //   原实现直接 return 跳过整套结算，姐姐版实际只剩真伤）
    const meteorEnh = query('xiaoHexEnhance', allySide, unitBuffs, BUFF_TYPES.METEOR_SHOWER);
    if (active && meteorEnh && meteorEnh.trueDmgPct > 0) {
        const foes = (enemySide || []).filter(u => isEffectivelyAlive(u) && !u.isHorse);
        if (!data.declarations) data.declarations = [];
        const rows = [];
        for (const u of foes) {
            const dmg = Math.floor(getStat(u, 'maxHp') * meteorEnh.trueDmgPct);
            if (dmg <= 0) continue;
            data.declarations.push({ type: EFFECT_TYPES.BONUS_DMG, value: dmg, target: u, label: '☄️ 飞箭雨' });
            rows.push(`${u.name} 受 ${dmg} 真伤`);
        }
        if (log) {
            eventBus.emit(FX_SIGNALS.METEOR_RAIN, { enemySide });
            log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: {
                unitName: unit.name, unitUid: unit.uid, camp: unit.camp, skillName: '流星赶月·飞箭雨',
                note: `☄️ 飞箭雨！${rows.join('、')}`,
                floatText: '☄️', floatUid: unit.uid
            } });
        }
    }
    const label = brotherActive ? '🦋 蝶星' : '☄️ 流星赶月';
    const bonusDmg = Math.floor(dmg * C.BUFFS.meteorShower.bonusRatio);
    const mainDefReduce = requireBuffField('meteorShower', 'mainDefReduce');
    const splashDefReduce = requireBuffField('meteorShower', 'splashDefReduce');
    if (!data.declarations) data.declarations = [];
    data.declarations.push({ type: EFFECT_TYPES.STAT_CHANGE, field: 'def', delta: -mainDefReduce, target, reason: '流星赶月', logText: null });
    data.declarations.push({ type: EFFECT_TYPES.BONUS_DMG, value: bonusDmg, target, buffType: BUFF_SUBTYPES.METEOR_BONUS, factType: FACT_TYPES.METEOR_SHOWER_MAIN, factData: { label, targetName: target.name, targetUid: target.uid, bonusDmg, defReduce: mainDefReduce } });
    const splashDmg = Math.floor(dmg * C.BUFFS.meteorShower.splashRatio);
    const adjPositions = getAdjacentPositions(target.pos);
    const splashSide = resolveTargetRelation(target, allySide) === 'enemy' ? enemySide : allySide;
    const splashTargets = splashSide.filter(u => isEffectivelyAlive(u) && adjPositions.includes(u.pos) && !(u.state._flyMode === 'butterfly') && !(u.state._flyMode === 'spider') && !u.state._spiderFlying);
    // 0 伤害溅射不声明：主伤被护罩全吸收时 dmg=0，声明出去会白触发挨打增益/流星成长（体检 2/156 场）
    if (splashTargets.length > 0 && splashDmg > 0) {
        data.declarations.push({ type: EFFECT_TYPES.SPLASH, value: splashDmg, targets: splashTargets, buffType: BUFF_SUBTYPES.METEOR_SPLASH, attackerUid: unit.uid, primaryUid: target.uid, splashUids: splashTargets.map(st => st.uid), splashDmg, factType: FACT_TYPES.METEOR_SHOWER_SPLASH, factData: { label, targets: splashTargets.map(st => ({ uid: st.uid, name: st.name })), splashDmg, defReduce: splashDefReduce } });
        for (const st of splashTargets) {
            data.declarations.push({ type: EFFECT_TYPES.STAT_CHANGE, field: 'def', delta: -splashDefReduce, target: st, reason: '流星溅射', logText: null });
        }
    }
}

export function registerMeteorShower(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.METEOR_SHOWER,
        handler: (data) => { submitMeteorShowerDeclaration(data); }
    });
}

// 惑人心智：最前排攻击后扰乱双方换位
export function registerMindControl(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_ATTACK,
        priority: L.AFTER_ATTACK.MIND_CONTROL,
        handler: (data) => {
            const { unit, allySide, enemySide, log } = data;
            if (!unit.alive) return;
            const buffs = allySide._activeBuffs || [];
            const hasSister = isSisterHexEnhanced(allySide);
            if (hasBuff(buffs, BUFF_TYPES.MIND_CONTROL)) {
                if (hasSister) applyMindControl_Sister(unit, allySide, enemySide, log);
                else applyMindControl_Normal(unit, allySide, enemySide, log);
            }
        }
    });
}

// ═══════════════════════════════════════════════════════════════
// 以下为 2026-12-23 从 core/204-buff-system.js 迁出的声明化 buff 效果处理器（原 204 只留通用流程）。
// ═══════════════════════════════════════════════════════════════
export function registerWeiExclusive(eventBus) {
    // 效果1：命中追加已损失生命 10% 真伤
    //   优先级 LEECH + 4（44）：空档，排在斩断（WARRIOR_EXECUTE 45）之前，
    //   追加伤害落地后目标血量更低，斩杀判定更容易进阈值
    eventBus.on(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, L.AFTER_DAMAGE_APPLIED.LEECH + 4, (data) => {
        const { unit, target } = data;
        const dmg = readAttackSettlement(data, '204 青翼追魂').dmg;
        // 身份定位：韦一笑专属 buff 注册
        if (!unit || !unit.isWei || !unit.alive) return;
        if (!target || !target.alive) return;
        if (!dmg || dmg <= 0) return;
        const allySide = resolveTargetRelation(unit, data.A) === 'enemy' ? data.B : data.A;
        if (!allySide || !hasBuff(allySide._activeBuffs, BUFF_TYPES.WEI_EXCLUSIVE)) return;
        const lostHp = Math.max(0, target.maxHp - target.hp);
        if (lostHp <= 0) return;
        const bonusDmg = Math.floor(lostHp * 0.15);
        if (bonusDmg <= 0) return;
        if (!data.declarations) data.declarations = [];
        data.declarations.push({
            type: EFFECT_TYPES.BONUS_DMG,
            value: bonusDmg,
            target,
            source: unit,
            label: '青翼追魂',
            // 结果类播报：必须留在攻击组尾部（render/407 默认把 SKILL_ANNOUNCE 当报幕提到组首）
            tailEntry: true,
            // 走 SKILL_ANNOUNCE 事实：战报行 + 头顶飘字同源（旧版只有 logText，没有飘字，2026-12-03 老板报）
            factType: FACT_TYPES.SKILL_ANNOUNCE,
            factData: {
                unitName: unit.name, unitUid: unit.uid, camp: unit.camp,
                skillName: '青翼追魂',
                note: `🦇 青翼追魂：${unit.name} 对 ${target.name} 追加 ${fmtNum(bonusDmg)} 点真实伤害`,
                line: true,
                floatText: `🦇-${fmtNum(bonusDmg)}`,
                floatUid: target.uid
            }
        });
    });

    // 效果2：闪避后追击（每回合 1 次、不消耗行动力）
    //   防环：_weiExclusiveFiredThisRound 挡住本回合第二次；
    //   counterAttack 进 LINK_REASONS → 执行期 _isLinkAttack = true，追击自身不会再触发追击
    eventBus.on(SIGNAL_TYPES.ON_DODGE, 50, (data) => {
        const { unit, target } = data;
        if (!target || !target.isWei || !target.alive) return;
        if (!unit || !unit.alive) return;
        if (target.state._weiExclusiveFiredThisRound) return;
        const allySide = resolveTargetRelation(target, data.A) === 'enemy' ? data.B : data.A;
        if (!allySide || !hasBuff(allySide._activeBuffs, BUFF_TYPES.WEI_EXCLUSIVE)) return;
        if (!data.extraRequests) return;   // 引擎未提供通道（旧版本兼容，防御性 return）
        target.state._weiExclusiveFiredThisRound = true;
        data.extraRequests.push({
            unit: target,
            targetUid: unit.uid,
            reason: 'counterAttack',
            actedMode: 'restore',
            actedSnapshot: target.state._acted,
            priority: 13,
            infoText: `<span class="gold">🦇 青翼追魂：${target.name} 闪避后追击 ${unit.name}</span>`
        });
    });
}

// ═══════════════════════════════════════════════════════════════
// 成昆专属 · 召唤谢逊 · 反噬倒计时（2026-12-04）
//   ① ON_UNIT_ACTED：成昆每次走完一次行动（攻击/休息/被遮挡）后，记下当下生命值作为
//      「出手那一刻当前生命值」快照（_xieXunBetrayHpSnapshot）。
//   ② ROUND_SETTLED：每回合收尾递减 _xieXunBetrayRounds；归零 = 第 5 回合结束 →
//      谢逊识破成昆是坏人，直扣快照 50% 真伤。直扣走 applyStatChange，不进 processUnitAttack /
//      攻击链，故不会被护盾、乾坤大挪移、严阵反弹、幻影伪装改写。
// ═══════════════════════════════════════════════════════════════
export function registerChengKunSummon(eventBus) {
    // 成昆出手那一刻的生命快照
    eventBus.on(SIGNAL_TYPES.ON_UNIT_ACTED, 6, (data) => {
        const unit = data && data.unit;
        // 身份定位：成昆专属反噬分支
        if (!unit || !unit.isChengKun) return;
        if ((unit.state._xieXunBetrayRounds || 0) <= 0) return;
        unit.state._xieXunBetrayHpSnapshot = unit.hp;
    });

    // 5 回合倒计时 + 第 5 回合结束反噬
    eventBus.on(SIGNAL_TYPES.ROUND_SETTLED, 6, (data) => {
        const { A, B, log } = data || {};
        for (const team of [A, B]) {
            for (const u of (team || [])) {
                if (!u || !u.isChengKun) continue;
                const rounds = u.state._xieXunBetrayRounds || 0;
                if (rounds <= 0) continue;
                const next = rounds - 1;
                u.state._xieXunBetrayRounds = next;
                if (next > 0) continue;
                const summon = (team || []).find(x => x && x.uid === u.state._xieXunBetraySummonUid) || null;
                const snapshot = u.state._xieXunBetrayHpSnapshot || u.hp;
                u.state._xieXunBetraySummonUid = null;
                u.state._xieXunBetrayHpSnapshot = 0;
                // 谢逊已阵亡 → 没人识破，反噬不发生（2026-12-04 老板拍板；字段照清，避免残留）
                if (!summon || !summon.alive) continue;
                const dmg = Math.floor(snapshot * 0.5);
                if (!u.alive || dmg <= 0) continue;
                applyStatChange(u, 'hp', -dmg, summon, '谢逊识破', true, false, false, false, DAMAGE_TYPES.TRUE);
                if (log) pushFact(log, FACT_TYPES.SKILL_ANNOUNCE, {
                    unitName: summon ? summon.name : '谢逊',
                    unitUid: summon ? summon.uid : null,
                    camp: u.camp,
                    skillName: '谢逊识破',
                    note: `🦁 谢逊识破成昆真面目，对其造成 ${fmtNum(dmg)} 点真实伤害！`,
                    line: true,
                    floatText: `💥-${fmtNum(dmg)}`,
                    floatUid: u.uid,
                    // 谢逊反噬演出载荷（只给演出用，不改伤害）：fromUid=谢逊（狮影起点）→ toUid=成昆（命中落点）
                    xieBetrayFx: { fromUid: summon.uid, toUid: u.uid, dmg }
                });
            }
        }
    });
}

// 从 core/204 迁出的声明化 buff 效果安装器自注册（219 注册面）。
registerBuffEffectInstaller('bloodthirstLeech', registerBloodthirst);
registerBuffEffectInstaller('hotBloodHeal', registerHotBlood);
registerBuffEffectInstaller('windAssaultSplash', registerWindAssault);
registerBuffEffectInstaller('meteorShowerMain', registerMeteorShower);
registerBuffEffectInstaller('mindControlSwap', registerMindControl);
registerBuffEffectInstaller('lastStandLeech', registerLastStandLeech);
registerBuffEffectInstaller('weiExclusive', registerWeiExclusive);
registerBuffEffectInstaller('chengKunSummon', registerChengKunSummon);
