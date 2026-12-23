// modules/331-custom-effects.js — 通用机制注册（dotTick 毒、反伤弟子护盾）+ 海克斯 buff 机制模块（2026-12-23 从 core/204 全量迁出）
// 预估字节数：约 92.5 KB（94726 字节）
export const VER = 'modules/331-custom-effects.js V2.3.0';

import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { eventBus, registerSettlementHook, EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { fmtNum, pushFact } from '../infra/102-core-utils.js';
import { SIGNAL_TYPES, FACT_TYPES, UNIT_EVENT_TYPES, BUFF_TYPES, BUFF_SUBTYPES, ROLE_TYPES, CAMP_TYPES, DAMAGE_TYPES, MECHANIC_TYPES, MECHANIC_META } from '../infra/106-battle-enums.js';
import { CONFIG, getGameData, getSkillParams, getBrotherHexEnhance, requireBuffField } from '../core/201-config-5v5-test.js';
import { getRoleBonus, applyHeroFlags } from '../core/202-unit.js';
import { hasBuff, getUnitRow, getUnitCol, getAdjacentPositions, isEffectivelyAlive, hasBrotherPermanent, isBrotherHerselfWithPermanent, resolveTargetRelation, teamOf, enemyTeamOf, isTeamHexExcluded } from '../core/203-battle-utils.js';
import { applyFortifyDef, applyHolyFlame_Normal, applyHolyFlame_Sister, applyHolyFlame_Brother, calcCarryBonus_Normal, calcCarryBonus_Sister, applyMindControl_Normal, applyMindControl_Sister, applyCloudBodyDodge_Normal, applyCloudBodyDodge_Sister, applyCloudBodyDodge_Brother } from '../core/215-buff-effects.js';
import { emitEvent, applyStatChange, refreshMaxHp, query, getBattleRng, addMod, getStat, removeModsByGroup, recordHpAudit, previewHeal, stealHealByHook, setHpLossHook, isSisterHexEnhanced, resolvePushOrStun, poisonBlockedByHook } from '../core/214-battle-shared.js';
import { findFreePos, pickFreePos, spawnUnit } from '../core/205-battle-horse.js';
import { isCCImmune, isImmuneTo } from '../core/218-state-keys.js';
import { isHolyFlameEnhanced } from '../core/208-registry-elite.js';
import { registerMechanicHandler, registerBuffEffectInstaller, registerTeamRoundBuffApplier, registerRoundSpawnHook, registerRoundInstallHook, registerRoundPrepHook, registerTeamRoundPrepHook, registerTeamRoundUnitDebuffApplier, registerRoundFactDrainHook, registerAfterPassActionHook, registerMeleeBlockExemptHook, registerBuffStatHook, registerDoubleStrikePicker, registerPreActionWindowHook, registerPostActionWindowHook } from '../core/219-mechanic-registry.js';
const C = CONFIG;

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

// ═══════════════════════════════════════════════════════════════
// 以下自 core/204 全量迁出的海克斯机制实现
// ═══════════════════════════════════════════════════════════════
export function applyHolyFlameBonus(unit, activeBuffs, ctx) {
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    const holyFlameBuff = activeBuffs.find(b => b.key === BUFF_TYPES.HOLY_FLAME);
    if (!holyFlameBuff) {
        // 团队圣火令过期后，小昭·妹自己续上（永久海克斯）。别删此分支：
        //   ⚠ 此处是妹妹「独享」圣火令，故意不走 hasBrotherPermanent(team, ...)；
        //   改成全队共享会让所有队友都永久续圣火令。后续别顺手收口。
        //   applyHolyFlame_Brother 曾导出后全仓零调用，导致「妹妹永久继承」只记账不生效。
        if (unit.isXiaoZhaoBrother && query('xiaoPermanentActive', unit, activeBuffs, BUFF_TYPES.HOLY_FLAME)) {
            applyHolyFlame_Brother(unit, null, activeBuffs, ctx.log);
        }
        return;
    }
    if (ctx.hasSister && !globalThis.MING_ABLATION?.noSisterHex) applyHolyFlame_Sister(unit, null, activeBuffs, ctx.log);
    else applyHolyFlame_Normal(unit, null, activeBuffs, ctx.log);
}



export function applyFortifyBonus(unit, activeBuffs, team) {
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    // 支持分阵营：六大派持有严阵以待时同样生效
    if (unit.role !== ROLE_TYPES.DEFENDER) return;
    if (activeBuffs.some(b => b.key === BUFF_TYPES.FORTIFY)) {
        applyFortifyDef(unit);
    } else if (hasBrotherPermanent(team, BUFF_TYPES.FORTIFY)) {
        // 妹永久补 fortify：团队严阵以待过期后，防战队友共享
        applyFortifyDef(unit);
    }
}

// 摄魂：对阵方使我方每存活单位攻击力 ×(1+ratio)。
//   与严阵以待同款「每回合重挂」口径——ttl:'round' 由回合开始统一清理，故整局持续、不做回合计数器。
//   逆风补偿：被削方每比施法方多 1 个存活单位（非马），减攻比例再 -perUnitBonus；被削方人数 ≤ 施法方时保底 atkBonus。
export function applySoulDrain(unit, casterActiveBuffs, ctx) {
    const hasTeam = hasBuff(casterActiveBuffs, BUFF_TYPES.SOUL_DRAIN);
    // 妹永久摄魂：团队摄魂过期后由 preparePermanentSoulDrain 每回合随机点名
    //   1 名敌方（写 _soulDrainRounds=2），此处只认 rounds>0 才削（基础值、不吃姊增强），稳态约 2 人同时在削。
    const permanentHit = !hasTeam && (unit.state?._soulDrainRounds || 0) > 0;
    if (!hasTeam && !permanentHit) return;
    const cfg = CONFIG.BUFFS.soulDrain;
    // 姊增强接线：仅团队版生效（施法方小昭·姊存活在场 → 减攻 -30%→-45%、逆风每多 1 人 -5%→-10%，hexEnhance.soulDrain）
    const enhance = (hasTeam && ctx?.casterSide && isSisterHexEnhanced(ctx.casterSide)) ? (getSkillParams('小昭', 'hexEnhance').soulDrain || null) : null;
    const atkBase = enhance ? enhance.atkBonus : cfg.atkBonus;
    const perUnit = enhance ? enhance.perUnitBonus : cfg.perUnitBonus;
    const extra = ctx ? Math.max(0, ctx.targetAlive - ctx.casterAlive) : 0;
    const ratio = atkBase - perUnit * extra;
    addMod(unit, 'atk', { source: '摄魂', value: ratio, ttl: 'round', op: 'mul', group: 'soulDrain', kind: 'buff' });
    // 数值声明 fact（体检对照 soulDrain group，不进画面）：ratio 与 addMod 同值（随人数下探为负，契约 allowNeg 放行）
    if (ctx?.log) ctx.log.push({ factType: FACT_TYPES.SOUL_DRAIN_APPLY, data: { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'atk', op: 'mul', ratio } });
    // 降防走乘法：defRatio = (1+defBonus)×(1+perRoundBonus)^(N-1) - 1，渐近封顶（线性版会在第 19 回合归零）。
    //   词条 mul 是多条求和，故先把累计乘率算好挂单条；ttl:'round' 每回合重挂，恒 1 条不残留。
    const round = ctx?.round || 1;
    const defRatio = (1 + requireBuffField('soulDrain', 'defBonus')) * Math.pow(1 + requireBuffField('soulDrain', 'perRoundBonus'), round - 1) - 1;
    addMod(unit, 'def', { source: '摄魂', value: defRatio, ttl: 'round', op: 'mul', group: 'soulDrain' , kind: 'buff' });
    if (ctx?.log) ctx.log.push({ factType: FACT_TYPES.SOUL_DRAIN_APPLY, data: { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'def', op: 'mul', ratio: defRatio } });
}

// 妹永久摄魂：团队版在场时不启用（团队版全体削）；妹持永久摄魂时每回合按 pointChance 概率随机点名 1 名敌方
//   （非巨马、非召唤物），写 _soulDrainRounds=pointRounds。core/210 先对存量 -1 再点名，稳态约 2 人同削。
export function preparePermanentSoulDrain(casterSide, targetSide, ctx) {
    if (!casterSide || !targetSide) return;
    if (hasBuff(casterSide._activeBuffs || [], BUFF_TYPES.SOUL_DRAIN)) return;
    const hasBrother = hasBrotherPermanent(casterSide, BUFF_TYPES.SOUL_DRAIN);
    if (!hasBrother) return;
    // 妹永久摄魂点名概率 / 持续回合：唯一真源 201 brother.soulDrain（缺则炸）
    const enh = getBrotherHexEnhance('soulDrain');
    if (!enh || enh.pointChance == null || enh.pointRounds == null) {
        throw new Error('002-hex-enhance.json 缺 brother.soulDrain.pointChance/pointRounds');
    }
    if (ctx.rng.next() >= enh.pointChance) return;
    const pool = targetSide.filter(u => isEffectivelyAlive(u) && !u.isHorse && !u.isSummon);
    if (!pool.length) return;
    const pick = pool[ctx.rng.nextInt(0, pool.length - 1)];
    pick.state._soulDrainRounds = enh.pointRounds;
}

// 受益面含拒马与狮子。副作用：拒马吃到攻加成后 atk>0，不再走「拒马休息」。
export function applyCarryBonus(unit, A, state, log) {
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    const activeBuffs = A._activeBuffs || [];
    const hasCarryActive = hasBuff(activeBuffs, BUFF_TYPES.CARRY);
    const sister = isSisterHexEnhanced(A);
    // 姊版多目标位读 002 sister.carry.targetPositions（此前硬编码 [4,5,6]，改配置不生效）
    let carryPositions = [5];
    if (sister) {
        const carryCfg = getSkillParams('小昭', 'hexEnhance').carry;
        if (!carryCfg || !Array.isArray(carryCfg.targetPositions)) {
            throw new Error('002-hex-enhance.json 缺 sister.carry.targetPositions');
        }
        carryPositions = carryCfg.targetPositions;
    }
    if (hasCarryActive && carryPositions.includes(unit.pos) && !unit.isXiaoZhaoSister && !unit.isXiaoZhaoBrother) {
        const bonus = sister ? calcCarryBonus_Sister(unit, A) : calcCarryBonus_Normal(unit, A);
        if (bonus.atkAbs) addMod(unit, 'atk', { source: 'carry', value: bonus.atkAbs, ttl: 'round', op: 'add', group: 'carry' , kind: 'buff' });
        if (bonus.defAbs) addMod(unit, 'def', { source: 'carry', value: bonus.defAbs, ttl: 'round', op: 'add', group: 'carry' , kind: 'buff' });
        if (bonus.hpAbs) { addMod(unit, 'maxHp', { source: 'carry', value: bonus.hpAbs, ttl: 'round', op: 'add', group: 'carry' , kind: 'buff' }); refreshMaxHp(unit, null, 'carry'); }
        // unitUid：单靠显示名无法区分同名单位（如两侧各 1 只「雄鹰」）。
        log.push({ factType: FACT_TYPES.CARRY_APPLY, data: { unitName: unit.name, unitUid: unit.uid, atk: bonus.atkAbs, def: bonus.defAbs, hp: bonus.hpAbs } });
    }
}

// carry 放开 5 号位门槛：5 号位无人时改召唤「雄鹰」顶位——整局仅 1 只（死了不补），
//   随回合开始进场，故 core/210 组件工厂循环能当回合挂上雄鹰技能；数值读 content buffs.carry.params.eagle。
export function spawnCarryEagle(team, log, camp) {
    if (!team || !team.length) return null;
    // carry 全场只能选一次后，雄鹰重召规则：carry 有效期内（buff 还在 remaining>0）每回合都检查，
    //   5 号位空且场上无雄鹰 → 补一只。雄鹰死了后下一回合能再召，直到 carry 过期。
    const buff = (team._activeBuffs || []).find(b => b.key === BUFF_TYPES.CARRY);
    if (!buff) return null;
    if (team.some(u => u.alive && u.pos === 5)) return null;
    if (team.some(u => u.isCarryEagle)) return null;
    const spec = C.BUFFS?.carry?.params?.eagle;
    if (!spec) return null;
    const eagle = spawnUnit(team, spec.name, spec.m, spec.role, 5, { atk: spec.atk, def: spec.def, maxHp: spec.maxHp }, camp);
    eagle.isCarryEagle = true;
    // 副将雄鹰由 carry buff 按位空补召，没有单一召唤者（整队口径），故不落 byName/byUid
    if (log) log.push({ factType: FACT_TYPES.SUMMON_UNIT, data: { summonName: eagle.name, summonUid: eagle.uid, pos: eagle.pos } });
    return eagle;
}

// 背水一战（lastStand）：己方单位当前血量低于 maxHp × hpThreshold 时，攻击力 ×(1+atkBonus)。
//   与摄魂/严阵以待同款「每回合重挂」口径——ttl:'round' 每回合统一清理后再判一次，血回上去即自然失效。
//   buff 整局持有（content permanent:true → player/512 给 remaining=Infinity）。
//   姊强化接线：小昭·姊在场且有团队背水 → 阈值 50%（002 hpThreshold）+吸血 20%（leechRatio）；加攻不写=回落团队 0.1（2026-11-11 老板拍板）。
//   妹永久接线：团队背水不在场时，只要**任一队友**血量低于阈值，妹（isXiaoZhaoBrother）也吃背水加成。
//   数值声明 fact（LAST_STAND_APPLY）：op:mul 乘法词条共享乘区、无独立增量，发乘率 ratio 供体检核对。
export function applyLastStandBonus(unit, team, activeBuffs, log, opts = {}) {
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    const cfg = C.BUFFS.lastStand;
    if (!cfg || unit.maxHp <= 0) return;

    // 已经触发过，首次挂载的永久词条不会被清理，直接返回，严禁每回合重复 addMod 叠加
    if (unit.state._lastStandTriggered) {
        return;
    }

    const teamHas = hasBuff(activeBuffs, BUFF_TYPES.LAST_STAND);
    const permOwned = isBrotherHerselfWithPermanent(unit, BUFF_TYPES.LAST_STAND);
    if (!teamHas && !permOwned) return;
    
    const enh = (teamHas && Array.isArray(team) && isSisterHexEnhanced(team))
        ? (getSkillParams('小昭', 'hexEnhance').lastStand || null) : null;
    const teamThreshold = (enh && enh.hpThreshold != null) ? enh.hpThreshold : requireBuffField('lastStand', 'hpThreshold');
    // 妹永久背水触发阈值：只在 permOwned 为真时才读 201——
    //   团队版场景（teamHas=true, permOwned=false）的普通单位不碰 201，避免 worker 无 201 环境误炸
    // b7a9784e 有意废弃 brother.lastStand.hpThreshold（002 改为空对象保留键存在）；
    //   缺键即「无独立阈值」：permLow 恒 false，纯妹永久场景由 modules/324 专属组件处理，不得抛错阻断整局。
    let permThreshold = null;
    if (permOwned) {
        const brotherLsEnh = getBrotherHexEnhance('lastStand');
        if (brotherLsEnh && brotherLsEnh.hpThreshold != null) {
            permThreshold = brotherLsEnh.hpThreshold;
        }
    }
    const teamLow = teamHas && unit.hp < unit.maxHp * teamThreshold;
    const permLow = permThreshold != null && permOwned && Array.isArray(team) && team.some(u => u.alive && u.hp < u.maxHp * permThreshold);
    
    // opts.force：断锤三式同刀代触发（2026-12-02 老板拍板「同时触发」口径）——不死触发瞬间血已被
    //   抬到锁值 36/36，过不了下面的阈值门，由 modules/337 强制代触发；数值与自然触发完全同源，
    //   _lastStandTriggered 照常落标记，后续钩子不会再发=战士加成全 battle 只吃一笔。
    if (!teamLow && !permLow && !opts.force) return;

    // 团队版不在场（纯妹永久场景）交给 modules/324 专属组件处理，避免双触发。
    //   团队版在场时走本函数老逻辑（团队版覆盖所有人，含妹）。
    if (!teamHas && permOwned) return;
    
    // 首次触发！
    unit.state._lastStandTriggered = true;
    // 挂上易伤标记：承受伤害系数以 content 为准（原默认 1.2 已与 content 1.5 漂移，改为必填 throw）
    unit.state._lastStandTakenMul = requireBuffField('lastStand', 'takenDmgMul');
    
    // 判定最终攻击加成（姐姐强化版若给定了专属数值则用姐姐的，否则走基础配置）
    const finalAtkBonus = (teamLow && enh && enh.atkBonus != null) ? enh.atkBonus : cfg.atkBonus;
    addMod(unit, 'atk', { source: '背水一战', value: finalAtkBonus, ttl: 'permanent', op: 'mul', group: 'lastStand' , kind: 'buff' });
    
    // 背水一战：防御力永久降低（用 mul 负词条，吃基础防御乘区）
    const finalDefPenalty = requireBuffField('lastStand', 'defPenalty');
    if (finalDefPenalty > 0) {
        addMod(unit, 'def', { source: '背水一战', value: -finalDefPenalty, ttl: 'permanent', op: 'mul', group: 'lastStand' , kind: 'buff' });
    }
    
    // 触发者获得一次战士加成
    const warriorBonus = getRoleBonus(ROLE_TYPES.WARRIOR);
    addMod(unit, 'atk', { source: '背水一战·战士', value: warriorBonus.atk, ttl: 'permanent', group: 'lastStandWarrior', op: 'add' , kind: 'buff' });
    addMod(unit, 'def', { source: '背水一战·战士', value: warriorBonus.def, ttl: 'permanent', group: 'lastStandWarrior', op: 'add' , kind: 'buff' });
    addMod(unit, 'maxHp', { source: '背水一战·战士', value: warriorBonus.maxHp, ttl: 'permanent', group: 'lastStandWarrior', op: 'add' , kind: 'buff' });
    refreshMaxHp(unit, null, '背水一战·战士');

    if (teamLow && enh && enh.leechRatio) {
        unit.state._lastStandLeechRatio = enh.leechRatio;
    } else {
        unit.state._lastStandLeechRatio = 0;
    }

    if (log) {
        log.push({ factType: FACT_TYPES.LAST_STAND_APPLY, data: { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'atk', op: 'mul', ratio: finalAtkBonus } });
        // 载荷补齐（体检总框架 D1/D4）：def 乘率与战士三条 add 词条此前只有 addMod、无声明 fact，
        //   账本侧看不到「声明」只能看落地值。def 用 LAST_STAND_APPLY（负乘率，契约侧只认正值则自动跳过），
        //   战士三条用通用 STAT_CHANGE_APPLY（field/delta 与 addMod 入参同值）。
        if (finalDefPenalty > 0) {
            log.push({ factType: FACT_TYPES.LAST_STAND_APPLY, data: { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'def', op: 'mul', ratio: -finalDefPenalty, group: 'lastStand' } });
        }
        log.push({ factType: FACT_TYPES.STAT_CHANGE_APPLY, data: { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'atk', delta: warriorBonus.atk, group: 'lastStandWarrior' } });
        log.push({ factType: FACT_TYPES.STAT_CHANGE_APPLY, data: { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'def', delta: warriorBonus.def, group: 'lastStandWarrior' } });
        log.push({ factType: FACT_TYPES.STAT_CHANGE_APPLY, data: { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'maxHp', delta: warriorBonus.maxHp, group: 'lastStandWarrior' } });
        log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, skillName: '背水一战', note: `🩸 背水一战：${unit.name} 永久获得攻击+${Math.round(finalAtkBonus * 100)}%，并获得一次战士加成；自身受到伤害增加${Math.round((unit.state._lastStandTakenMul - 1) * 100)}%`, line: false, floatText: '🩸背水一战！', floatUid: unit.uid } });
    }
}

// 众志成城（unity）加成：按本阵营存活人数（拒马/幼狮/雄鹰/召唤物都算人）取最高达标档，攻防同乘。
//   与摄魂同款：ttl:'round' 每回合清理重挂，故整局持续、不做回合计数器；人数每回合现算。
//   数值声明 fact（UNITY_APPLY）：op:mul 乘法词条，攻/防各发一条乘率 ratio 供体检按乘率口径核对。
export function applyUnityBonus(unit, team, activeBuffs, log) {
    if (isTeamHexExcluded(unit)) return;   // 妹背水后不吃团队海克斯
    if (!hasBuff(activeBuffs, BUFF_TYPES.UNITY)) return;
    const cfg = C.BUFFS.unity;
    if (!cfg || !Array.isArray(cfg.tiers)) return;
    const aliveN = team.filter(u => u.alive).length;
    let tier = null;
    for (const t of cfg.tiers) { if (aliveN >= t.count) tier = t; }
    if (!tier) return;
    addMod(unit, 'atk', { source: '众志成城', value: tier.atkBonus, ttl: 'round', op: 'mul', group: 'unity' , kind: 'buff' });
    addMod(unit, 'def', { source: '众志成城', value: tier.defBonus, ttl: 'round', op: 'mul', group: 'unity' , kind: 'buff' });
    if (log) {
        log.push({ factType: FACT_TYPES.UNITY_APPLY, data: { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'atk', op: 'mul', ratio: tier.atkBonus } });
        log.push({ factType: FACT_TYPES.UNITY_APPLY, data: { unitName: unit.name, unitUid: unit.uid, camp: unit.camp, field: 'def', op: 'mul', ratio: tier.defBonus } });
        // announce 载荷（体检总框架 D1/D4）：与 lastStand/twDash 同口径，一半数值走 grants，
        //   规则侧不必再从两条 *_APPLY 里拼「本次众志成城到底加了多少」。
        log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: {
            unitName: unit.name, unitUid: unit.uid, camp: unit.camp, skillName: '众志成城', label: 'unity',
            note: `🤝 众志成城：${unit.name} 攻 +${Math.round(tier.atkBonus * 100)}%、防 +${Math.round(tier.defBonus * 100)}%（${aliveN} 人）`,
            line: false, grants: [{ uid: unit.uid, mulAtk: tier.atkBonus, mulDef: tier.defBonus }]
        } });
    }

    // 9人满员彩蛋：整局只弹一次。
    //   旧版 hasBanner 查的是 l.data.text，fact 结构里是 data.note（恒 false）；
    //   且 log 只是「当步」的 log，不是全局 → 9 人持续多回合会每回合弹一次。
    //   改全局标记，ui/715 resetBattleRuntime 每局清。不再依赖 unit.pos === 5
    //   （5 号位被击退腾空时条件不成立，会整局不触发）。
    if (aliveN >= 9 && unit.camp === CAMP_TYPES.ALLY && log) {
        if (!globalThis.__unityFullBannerShown) {
            globalThis.__unityFullBannerShown = true;
            log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: {
                unitName: unit.name, unitUid: unit.uid, camp: unit.camp, skillName: '众志成城',
                note: `🤝 众志成城 · 九人满员！全队攻防达到巅峰！`,
                line: true, bannerText: '🤝 众志成城 · 九人满员！',
                // 战报条（2026-11-19 老板拍板）：主标题下加数值副标题，一眼看出满员加了多少；
                //   数值取自同一 tier（9 人档），前端不写死。bannerWar 让渲染层出战报条样式
                bannerSubtitle: `全队 攻 +${Math.round(tier.atkBonus * 100)}% · 防 +${Math.round(tier.defBonus * 100)}%（${aliveN} 人满员）`,
                bannerWar: true
            } });
        }
    }
}

// 众志成城补员：首回合场上有几人补到 4（姐姐强化补到 6；已达目标人数则不补），之后每回合 +1，
//   直到 buff 到期（唯一上限是 9 格站位）。目标人数读 content unity.recruitTarget / hexEnhance.unity.recruitTarget。
//   首回合标记挂 buff 对象（跨回合同一对象，且只出现在持有它的阵营列表里，天然按阵营隔离）。
//   召唤细节（精英技能全开 + 属性下限钳制）收在 spawnOneUnityRecruit，团队补员与妹永久召唤共用。
//   必须在 core/210 组件工厂循环「之前」调用，召唤物当回合才能被注册面挂上技能。
export function spawnUnityRecruits(team, log, camp) {
    if (!team || !team.length) return;
    const buff = (team._activeBuffs || []).find(b => b.key === BUFF_TYPES.UNITY);
    if (!buff) return;
    const cfg = C.BUFFS.unity;
    if (!cfg) return;
    // 姊强化接线：小昭·姊在场且有团队众志 → 补员 M 值 / 首回合目标人数取 hexEnhance.unity
    const enh = query('xiaoHexEnhance', team, team._activeBuffs || [], BUFF_TYPES.UNITY);
    const m = (enh && enh.recruitM != null) ? enh.recruitM : cfg.recruitM;
    const target = (enh && enh.recruitTarget != null) ? enh.recruitTarget : requireBuffField('unity', 'recruitTarget');
    const aliveN = team.filter(u => u.alive).length;
    let toSpawn;
    if (!buff._spawnStarted) {
        buff._spawnStarted = true;
        if (aliveN >= target) return;          // 到手已达标：首回合不召，从第二回合起才 +1
        toSpawn = target - aliveN;             // 首回合补差额（普通版一次补到 4）
    } else {
        toSpawn = 1;                           // 第二回合起每回合 +1
    }
    if (toSpawn <= 0) return;
    for (let i = 0; i < toSpawn; i++) {
        if (!spawnOneUnityRecruit(team, log, m, '众志成城', camp)) break;   // 9 格全被活人占：放弃本次落位
    }
}

// 众志成城·单次补员（团队补员与妹永久召唤共用）：随机空位 + 池内随机 + 精英技能全开 + 属性下限钳制。
//   召唤走 core/205 spawnUnit（自动 isSummon；英雄旗由本函数 applyHeroFlags 补打 → 精英技能全开）；属性下限：攻 <1 补到 1、
//   防 <5 补到 5、生命上限 <25 补到 25。攻击力下限（老板定案 2026-11-09）：防战吃 -8 职业攻后，m=15 的补员
//   基础攻可能为负 → getStat 显示 0，任何百分比加成（背水/众志）乘 0 仍是 0；改成攻 <1 补到 1。
//   口径同 spawnHorse/spawnUnit(stats)：建人阶段直接写基础值并同步 state._base* / _init*（getStat 只认 _base*，
//   不回写则加成后仍读旧值）+ 满血 hp。
//   重名保护取消（定案「完全真技能」）：补员精英不降级白板，组件多实例化由 core/210 传 self 支撑。
export function spawnOneUnityRecruit(team, log, m, byName, camp) {
    if (!team || !team.length) return null;
    const cfg = C.BUFFS.unity;
    if (!cfg) return null;
    // 阵营以调用方显式传入为准；缺省才退回“第一个活人”的旧猜法
    const sideCamp = camp || team.find(u => u.alive)?.camp;
    const pool = (cfg.recruitPool && cfg.recruitPool[sideCamp === CAMP_TYPES.ENEMY ? 'enemy' : 'ally']) || [];
    if (!pool.length) return null;
    const rng = getBattleRng();
    const order = [];
    for (let p = 1; p <= 9; p++) order.push(p);
    for (let j = order.length - 1; j > 0; j--) { const k = rng.nextInt(0, j); [order[j], order[k]] = [order[k], order[j]]; }
    const landPos = findFreePos(team, order);
    if (landPos == null) return null;   // 9 格全被活人占：放弃本次落位
    const pick = pool[rng.nextInt(0, pool.length - 1)];
    const recruit = spawnUnit(team, pick.name, m, pick.role, landPos, null, sideCamp);
    // 英雄旗：spawnUnit 不打旗，补员只有自带 flag 的小昭能认出形态；胖远桥等靠 content flag 的精英
    //   没旗 → 组件 findAlive 找不到自己 → 召唤出来是个没技能的空壳（2026-12-03 老板抓）
    applyHeroFlags(recruit);
    // 形态旗：池条目带 flag（小昭·姊 isXiaoZhaoSister / 小昭·妹 isXiaoZhaoBrother）→ 落身份标记，
    //   组件工厂才认得出，不会召出一个无技能的空壳「小昭」
    if (pick.flag) recruit[pick.flag] = true;
    if (recruit.atk < 1) { recruit.atk = 1; recruit.state._baseAtk = 1; recruit.state._initAtk = 1; }
    if (recruit.def < 5) { recruit.def = 5; recruit.state._baseDef = 5; recruit.state._initDef = 5; }
    if (recruit.maxHp < 25) {
        recruit.maxHp = 25;
        recruit.hp = 25;
        recruit.state._baseMaxHp = 25;
        recruit.state._initMaxHp = 25;
    }
    recruit.isUnityRecruit = true;
    // 众志补员由 buff 机制按名额补召（byName 传的是阵型/技能名，不是某个单位），故无 byUid
    if (log) log.push({ factType: FACT_TYPES.SUMMON_UNIT, data: { summonName: recruit.name, summonUid: recruit.uid, pos: landPos, byName: byName || '众志成城', campLabel: sideCamp === CAMP_TYPES.ENEMY ? '六大派' : '明教' } });
    return recruit;
}

// 妹永久众志：团队众志不在场时，早于组件工厂循环补召 1 人（技能全开）。
//   原逻辑挂在 323 的 ON_ROUND_START（prepareSoulDrain 阶段），晚于 installRoundMechanics 的工厂循环，
//   召出来的单位当回合是白板、下回合才挂上组件。挪到 prepareRoundSpawns 阶段（与团队版 spawnUnityRecruits 同时机）。
export function spawnBrotherPermanentUnityRecruit(team, log, camp) {
    if (!team || !team.length) return;
    if (hasBuff(team._activeBuffs || [], BUFF_TYPES.UNITY)) return;   // 团队版在场：走 spawnUnityRecruits
    const bro = team.find(u => u.isXiaoZhaoBrother && u.alive);
    if (!bro) return;
    if (!hasBrotherPermanent(team, BUFF_TYPES.UNITY)) return;
    const unEnh = getBrotherHexEnhance('unity');
    if (!unEnh || unEnh.summonChance == null) throw new Error('002-hex-enhance.json 缺 brother.unity.summonChance');
    if (unEnh.recruitM == null || unEnh.recruitM <= 0) throw new Error('002-hex-enhance.json 缺 brother.unity.recruitM');
    if (getBattleRng().next() < unEnh.summonChance) {
        spawnOneUnityRecruit(team, log, unEnh.recruitM, '小昭·妹', camp);
    }
}

// 背水一战·实时触发：受伤扣血后，若跌破阈值立即原地触发（回合开始逻辑保留作为初始/毒发兜底）
//   V6.9.7（2026-11-19 老板拍板）：改挂 applyStatChange 的掉血即时钩子——旧版只挂 AFTER_DAMAGE_APPLIED，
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
        if (!u || !u.alive || (u.state && u.state._lastStandTriggered)) return;
        const team = teamOf(u, _standTeams.A, _standTeams.B);
        if (!Array.isArray(team)) return;
        applyLastStandBonus(u, team, team._activeBuffs || [], _standPendingFacts);
    });
}

// 飞行职业基础再生：每有一个非拒马角色阵亡，全场所有存活飞行立即回复 baseRegen 生命。
// 数值唯一来源：content 的 roles.飞行.baseRegen；挂 ON_UNIT_DEATH（core/213 死亡广播），由 core/210 每回合注册监听。
// 回血弹幕走 fact 管线（render/410 渲染，isHealEntry 飘 "+N"）。
export function onUnitDeathFlyerRegen(data, A, B, log) {
    const dead = (data && data.deadUnits ? data.deadUnits : []).filter(u => u && !u.isHorse);
    if (dead.length === 0) return;
    const regen = getGameData().roles?.[ROLE_TYPES.FLYER]?.baseRegen;
    if (typeof regen !== 'number' || regen <= 0) return;
    const gain = regen * dead.length;
    for (const u of [...A, ...B]) {
        if (!isEffectivelyAlive(u) || u.isHorse || u.role !== ROLE_TYPES.FLYER) continue;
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
            if (u.state && u.state._zhiQuNote) {
                fd.healMods = [u.state._zhiQuNote];
                fd.healNominal = want;
                delete u.state._zhiQuNote;
            }
            log.push({ factType: FACT_TYPES.FLYER_REGEN, data: fd });
            // 审计账本：value 与 fact heal 同一个 healed，保精确相等
            recordHpAudit(u, 'flyerRegen', healed, '飞行再生');
        } else if (u.state && u.state._zhiQuNote) {
            delete u.state._zhiQuNote;   // 没落账（满血/被免疗）时清掉，防后缀残留到下一次回血行
        }
        // 动作行（飞行再生）已落地，再补智取副作用；没落动作行时也要并回，抢走的血不能凭空消失
        if (deferredHealFacts) log.push(...deferredHealFacts);
    }
}

// 圣火不熄（海克斯·死亡交互）：每局首次己方（非巨马）单位阵亡 → 该单位原地复活。
//   时机复用「灭绝召唤周芷若」的两段式：当帧只记死位（当帧复活会顶掉死亡特效），
//   落位延到下一个行动步 BEFORE_STATE_TRANSITION；回合最后一手阵亡没有下一步，由 ON_ROUND_START 兜底。
//   与灭绝的关键区别：复活对象＝原单位本体，不调 spawnUnit 新建。
//   与 小昭·妹飞天/结茧 的分工：那套钩在 ON_BEFORE_DEATH（当场清 _pendingDeath 取消死亡，根本走不到
//   ON_UNIT_DEATH），所以「能保命就保命、保不住（真死）才轮到海克斯」——两者不会同帧抢触发。
export function submitHolyFireRecord(data) {
    const teams = [data.allySide, data.enemySide].filter(Boolean);
    // 按死者认领名额：先确定死的是谁、属于哪支队伍，再查那支队伍有没有圣火。
    // 名额只给「真角色」：拒马与召唤物阵亡不占名额。
    const owner = teams.find(t => (data.deadUnits || []).some(u => u && t.includes(u) && !u.isHorse && !u.isSummon && u.pos != null)
        && hasBuff(t._activeBuffs || [], BUFF_TYPES.HOLY_FIRE));
    if (owner) {
        // 名额：普通版 1 次；姊强化 reviveCount 可到 2 次。按队伍求和（已用 + 待复活占用），
        //   _holyFireUses 记在阵亡者本人 state（跨回合存活），故同一人第二次阵亡也能累加。
        const hfEnh = isSisterHexEnhanced(owner) ? (getSkillParams('小昭', 'hexEnhance').holyFire || null) : null;
        const reviveCount = (hfEnh && hfEnh.reviveCount != null) ? hfEnh.reviveCount : 1;
        const usedCount = owner.reduce((n, u) => n + (((u.state && u.state._holyFireUses) || 0) + (u.state && u.state._holyFire === 'pending' ? 1 : 0)), 0);
        const pendingExists = owner.some(u => u.state && u.state._holyFire === 'pending');
        if (!pendingExists && usedCount < reviveCount) {
            const victim = (data.deadUnits || []).find(u => u && owner.includes(u) && !u.isHorse && !u.isSummon);
            if (victim && victim.pos != null) victim.state._holyFire = 'pending';
        }
    }
    // 妹永久补 holyFire：小昭·妹自己阵亡，独立名额再复活一次。
    for (const team of teams) {
        const bro = (data.deadUnits || []).find(u => u && team.includes(u) && u.isXiaoZhaoBrother && !u.isHorse && !u.isSummon);
        if (!bro || bro.pos == null) continue;
        if (bro.state._holyFire === 'pending') continue;
        if (bro.state._holyFireSelf === 'pending' || bro.state._holyFireSelf === 'used') continue;
        // 用 isBrotherHerselfWithPermanent 而非 hasBrotherPermanent：bro 已阵亡（alive=false），后者恒 false 会废掉独立复活名额
        if (!isBrotherHerselfWithPermanent(bro, BUFF_TYPES.HOLY_FIRE)) continue;
        bro.state._holyFireSelf = 'pending';
    }
}

function reviveHolyFireUnit(u, team, log, slot) {
    const mark = slot === 'self' ? '_holyFireSelf' : '_holyFire';
    // 复活前补账（体检转交，保守方案）：毒 DOT 等在回合开始把血打到 0 只停成 _pendingDeath，
    //   若在 resolveDeaths 之前被复活，_pendingDeath 会被直接清掉、死亡永不再结算 → 该 uid 从未被登记死亡。
    //   这里在复活动作之前补一条 UNIT_DEATH（零时机变化：不改判死/不改结算顺序）。
    //   _pendingDeath 仍为真 ⇒ 从未走过 resolveDeaths，不会与正式死亡登记重复。
    if (Array.isArray(log) && u.state._pendingDeath && u.hp <= 0) {
        log.push({ factType: FACT_TYPES.UNIT_DEATH, data: {
            uid: u.uid, name: u.name, camp: u.camp,
            reason: '复活前补账（待死未结算）', hpBefore: u.hp, hpAfter: u.hp
        } });
    }
    u.state[mark] = 'used';
        // 姊增强接线：复活方小昭·姊存活在场 → 回血 40%→60%（hexEnhance.holyFire）
    const enhance = isSisterHexEnhanced(team) ? (getSkillParams('小昭', 'hexEnhance').holyFire || null) : null;
    // 妹永久名额（slot='self'）回血固定 30%（content.buffs.holyFire.brotherReviveRatio），
    //   不吃姊增强——与「永久版一律用团队基础值」的既定口径一致（圣火令/摄魂同款）
    // 妹独立名额（slot='self'）回血率唯一真源 = 201 brother.holyFire.reviveRatio（缺则炸）；
    //   团队名额（slot 非 self）有姊强化走姊表，否则回落普通版
    let ratio;
    let reviveTier;
    if (slot === 'self') {
        const brotherHFEnh = getBrotherHexEnhance('holyFire');
        if (!brotherHFEnh || brotherHFEnh.reviveRatio == null) {
            throw new Error('002-hex-enhance.json 缺 brother.holyFire.reviveRatio');
        }
        ratio = brotherHFEnh.reviveRatio;
        reviveTier = 1;               // 妹独立名额每局 1 次，档位恒第 1 次
    } else {
        // 姊强化：首复活 70% / 次复活 40%（读 002 sister.holyFire，按**全队**已复活次数选档）；无强化回落普通版
        //   档位必须按队伍累计：名额（reviveCount=2）是队伍级的，若按被复活者自己的 _holyFireUses 选档，
        //   第二个复活的角色仍会拿到 70%（2026-11-14 实机：张中 复活回 109，应为 40%）。
        const used = (team || []).reduce((n, x) => n + (((x && x.state && x.state._holyFireUses) || 0)), 0);
        ratio = enhance
            ? (used === 0 ? (enhance.firstReviveRatio != null ? enhance.firstReviveRatio : 1.0)
                          : (enhance.secondReviveRatio != null ? enhance.secondReviveRatio : 0.7))
            : requireBuffField('holyFire', 'reviveRatio');
        u.state._holyFireUses = used + 1;
        reviveTier = used + 1;        // 第几次复活（体检按档位反推 70% / 40%）
    }
    // 落位取格：原格若被活人占（召唤物/换位挤进来）→ core/205 findFreePos 按「原格+1 环形顺延」取首个空位
    //   （findFreePos 只算 alive 占位、尸体不占格，故通常直接原地复活）
    let landPos = u.pos;
    if (team.some(o => o !== u && o.alive && o.pos === u.pos)) {
        const order = [];
        for (let i = 0; i < 9; i++) order.push(((u.pos - 1 + i) % 9) + 1);
        landPos = findFreePos(team, order);
        if (landPos == null) return;   // 9 格全被活人占：放弃本次复活，保持阵亡
    }
    // 以蜘蛛卵形态阵亡（卵被打碎＝真死）时先清掉卵的攻防修正，避免 0 攻/卵防复活
    if (u.state._spiderEgg) removeModsByGroup(u, 'spiderEgg');
    u.pos = landPos;
    u.alive = true;
    Object.assign(u.state, { _isDead: false, _pendingDeath: false, _deathTime: 0 });
    // 回血出口与生生不息等同口径（目标血值取整；core/214 applyStatChange 自行落 0.1 精度）；复活不回写治疗统计
    // 文案报实际落地值：下面 isHeal=false 不吃截脉/寒毒，故不能用 previewHeal（会误打折），按 maxHp 缺口夹取即实际值
    const reviveRaw = Math.round(u.maxHp * ratio);
    const reviveHeal = Math.min(reviveRaw, Math.max(0, u.maxHp - u.hp));
    const hpBeforeRevive = u.hp;
    applyStatChange(u, 'hp', reviveRaw, null, '圣火不熄', false, false);
    // 复活即可动：删「当回合眩晕」（原 withStun 置 _stunned 挡本回合剩余行动），_acted 统一清 false——
    //   回合中复活（BEFORE_STATE_TRANSITION）本轮没动过就补上这一手，动过则多给一手（每局仅 1 次，代价可控）；
    //   回合开始兜底同口径。
    u.state._acted = false;
    emitEvent(u, UNIT_EVENT_TYPES.HP_CHANGE, { hp: u.hp, maxHp: u.maxHp, alive: true, atk: getStat(u, 'atk'), def: getStat(u, 'def'), _stunned: false });
    // 圣火不熄复活是唯一不走 spawnUnit 的登场路径：补发统一「单位登场」信号（2026-12-08）
    eventBus.emit(SIGNAL_TYPES.ON_UNIT_SPAWNED, { unit: u, team, log: null });
    // 复活账（体检归账）：实际回复量/原始量/档位/名额写进本人 state，随每回合 BUFF_SUMMARY 下发；
    //   复活公告也补结构化字段，体检不必再从 note 中文里抠数字（note 文案保持不变）。
    const reviveSlot = slot === 'self' ? 'self' : 'team';
    const rec = {
        uid: u.uid, name: u.name, camp: u.camp,
        slot: reviveSlot, tier: reviveTier, ratio,
        heal: reviveHeal, raw: reviveRaw, maxHp: u.maxHp,
        hpBefore: hpBeforeRevive, hpAfter: u.hp
    };
    if (!u.state._holyFireRevives) u.state._holyFireRevives = [];
    u.state._holyFireRevives.push(rec);
    if (log) {
        log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: {
            unitName: u.name, unitUid: u.uid, camp: u.camp, skillName: '圣火不熄',
            note: `🕯️ 圣火不熄！${u.name} 原地复活，回复 ${fmtNum(reviveHeal)} 点生命`,
            floatText: '🕯️', floatUid: u.uid,
            healUnitUid: u.uid, healAmount: reviveHeal,
            hpBefore: hpBeforeRevive, hpAfter: u.hp,
            reviveTier, reviveRatio: ratio, reviveSlot, reviveMaxHp: u.maxHp, reviveRaw
        } });
    }
}

// 下一个行动步落位（复活即可动，见 reviveHolyFireUnit 注）
export function flushHolyFire(data) {
    for (const team of [data.A, data.B]) {
        if (!team) continue;
        const victim = team.find(u => u.state && u.state._holyFire === 'pending');
        if (victim) reviveHolyFireUnit(victim, team, data.log);
        const bro = team.find(u => u.state && u.state._holyFireSelf === 'pending');
        if (bro) reviveHolyFireUnit(bro, team, data.log, 'self');
    }
}

// 回合开始兜底（阵亡发生在回合最后一手 → 无「下一行动步」）
export function flushHolyFireRoundStart(data) {
    for (const team of [data.A, data.B]) {
        if (!team) continue;
        const victim = team.find(u => u.state && u.state._holyFire === 'pending');
        if (victim) reviveHolyFireUnit(victim, team, data.log);
        const bro = team.find(u => u.state && u.state._holyFireSelf === 'pending');
        if (bro) reviveHolyFireUnit(bro, team, data.log, 'self');
    }
}

export function registerHolyFire() {
    registerSettlementHook({ when: SIGNAL_TYPES.ON_UNIT_DEATH, priority: L.ON_UNIT_DEATH.HOLY_FIRE, handler: submitHolyFireRecord });
    registerSettlementHook({ when: SIGNAL_TYPES.BEFORE_STATE_TRANSITION, priority: L.BEFORE_STATE_TRANSITION.HOLY_FIRE, handler: flushHolyFire });
    registerSettlementHook({ when: SIGNAL_TYPES.ON_ROUND_START, priority: L.ROUND_START.HOLY_FIRE, handler: flushHolyFireRoundStart });
}

// ═══════════════════════════════════════════════════════════════
// 张无忌专属 · 快来护驾（2026-11-13 立，2026-11-17 迁入 core）
//   先算张无忌队当前空位 → 从明教带技能角色池筛「能落到锚点空位」的候选
//   → 随机抽 1 人 → 落位。
//   排除规则：① 已在队同名（不重复召唤）② 固定站位锚点不在空位里就排除
//   （寒离飒要 2 号位、小昭 4 号位、韦一笑 6 号位、金毛狮王谢逊 7 号位——来自 modules/330 建队锚点）
//   姐姐：默认向右飞（_flyDirection），不弹窗。
//   ⚠ 为什么从 modules/302 迁到 core/204：专属改走普通池后任何回合都可能选中，
//   召唤必须由引擎回合开头执行（core/210）。core 不允许反向 import modules（层方向铁律），
//   且 core/204 本就是 buff 机制的归属地（众志成城补员 spawnOneUnityRecruit 同在此文件）。
// ═══════════════════════════════════════════════════════════════
export function summonZhangRescue(team, log, camp) {
    if (!team || !team.length) return null;
    const occupied = new Set(team.filter(u => u.alive).map(u => u.pos));
    const freePositions = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(p => !occupied.has(p));
    if (freePositions.length === 0) return null;

    const usedNames = new Set(team.filter(u => u.alive).map(u => u.name));
    const gd = getGameData();
    // 固定站位锚点：直接读 content 的 tool.stdPos（唯一真源；小昭两形态在 forms 里），不再抄第二份
    const stdPosOf = (n, form) => {
        const ch = gd.characters && gd.characters[n];
        if (!ch) return null;
        if (form && ch.forms && ch.forms[form] && ch.forms[form].stdPos != null) return ch.forms[form].stdPos;
        return (ch.tool && ch.tool.stdPos != null) ? ch.tool.stdPos : null;
    };
    const ROLE_POOL = [ROLE_TYPES.WARRIOR, ROLE_TYPES.DEFENDER, ROLE_TYPES.RANGED, ROLE_TYPES.FLYER, ROLE_TYPES.JAVELIN, '蝴蝶'];
    const candidates = Object.keys(gd.characters || {}).filter(n => {
        const ch = gd.characters[n];
        if (!ch || !ch.tags.includes('明教') || !ch.skills) return false;
        if (usedNames.has(n)) return false;
        // 姐姐/妹的基础名都是「小昭」，content key 是「小昭」，读 forms.sister 的锚点
        const anchor = n === '小昭' ? stdPosOf(n, 'sister') : stdPosOf(n);
        if (anchor != null) return freePositions.includes(anchor);
        return true;
    });
    if (candidates.length === 0) return null;

    const rng = getBattleRng();
    const pickedName = candidates[rng.nextInt(0, candidates.length - 1)];
    const ch = gd.characters[pickedName];
    // content key 是「小昭」，实际建单位用「小昭·姊」
    const finalName = pickedName === '小昭' ? '小昭·姊' : pickedName;
    let landPos;
    const anchorPos = finalName === '小昭·姊' ? stdPosOf('小昭', 'sister')
        : finalName === '小昭·妹' ? stdPosOf('小昭', 'brother')
        : stdPosOf(finalName);
    if (anchorPos != null && freePositions.includes(anchorPos)) {
        landPos = anchorPos;
    } else {
        landPos = freePositions[rng.nextInt(0, freePositions.length - 1)];
    }
    const role = ch.role || ch.tags.find(t => ROLE_POOL.includes(t)) || ROLE_TYPES.WARRIOR;
    const unit = spawnUnit(team, finalName, ch.m, role, landPos, null, camp);
    if (finalName === '小昭·姊' && team._flyDirection == null) team._flyDirection = 'right';
    pushFact(log, FACT_TYPES.SUMMON_UNIT, {
        summonName: finalName, summonUid: unit.uid, pos: landPos,
        // 身份定位：快来护驾必找张无忌本人
        byName: '张无忌', byUid: (team.find(u => u.isZhang) || {}).uid || null
    });
    return unit;
}

// 引擎回合开头调用（core/210）：持有「快来护驾」且尚未召过 → 召一次。
//   必须早于组件工厂循环，召出来的单位当回合才能被注册面挂上精英技能（与众志成城同款时序）。
//   幂等：buff 对象上的 _rescueSpawned 跨回合有效（同一 buff 对象在 A/B 的 _activeBuffs 里）。
export function spawnZhangRescueIfNeeded(team, log = null, camp) {
    if (!team || !team.length) return null;
    const buff = (team._activeBuffs || []).find(b => b.key === BUFF_TYPES.ZHANG_RESCUE);
    if (!buff || buff._rescueSpawned) return null;
    // 身份定位：护驾机制绑定张无忌本人
    if (!team.some(u => u.alive && u.isZhang)) return null;
    buff._rescueSpawned = true;
    return summonZhangRescue(team, log, camp);
}

// ═══════════════════════════════════════════════════════════════
// 成昆专属 · 召唤谢逊（2026-12-04）
//   海克斯 heroRequirement:'isChengKun' → 只有成昆在场才进候选池。
//   回合开头（core/210 prepareRoundSpawns 阶段，早于组件工厂循环）随机三选一召唤到己方随机空位：
//     金毛狮王谢逊（modules/317 registerElite 按名字挂组件）/ 炎魔狮王 / 魔化谢逊
//     （后两者由 content.characters.mechanics 声明按名字挂 342 的 blazeLionKing / demonXiexun handler）。
//   召唤时在成昆 state 记 _xieXunBetrayRounds=5 + _xieXunBetraySummonUid，反噬倒计时见 registerChengKunSummon。
//   幂等：buff 对象上的 _xieXunSpawned 跨回合有效，一局只召一次。
// ═══════════════════════════════════════════════════════════════
const XIE_XUN_FORM_NAMES = ['金毛狮王谢逊', '炎魔狮王', '魔化谢逊'];
const ROLE_NAME_SET = new Set(Object.values(ROLE_TYPES));

export function spawnXieXunBetrayIfNeeded(team, log = null) {
    if (!team || !team.length) return null;
    const buff = (team._activeBuffs || []).find(b => b.key === BUFF_TYPES.CHENG_KUN_SUMMON);
    if (!buff || buff._xieXunSpawned) return null;
    // 身份定位：成昆召唤谢逊，必须找成昆本人
    const chengKun = team.find(u => u.alive && u.isChengKun);
    if (!chengKun) return null;
    const gd = getGameData();
    const rng = getBattleRng();
    let name = XIE_XUN_FORM_NAMES[rng.nextInt(0, XIE_XUN_FORM_NAMES.length - 1)];
    // 炎魔/魔化的 mechanics 声明在 content 里写死 camp:'enemy'，按名字读取无法按实例改；
    // 成昆若不在六大派侧，召这两个形态会是白板 → 兜底改召金毛狮王（按名字挂组件，camp 自适应）
    if (chengKun.camp !== CAMP_TYPES.ENEMY && name !== '金毛狮王谢逊') name = '金毛狮王谢逊';
    const ch = gd && gd.characters && gd.characters[name];
    if (!ch) return null;
    const landPos = pickFreePos(team, rng);
    if (landPos == null) return null;   // 9 格全被活人占：放弃本次落位（下回合再试）
    const role = ch.role || ch.tags.find(t => ROLE_NAME_SET.has(t)) || ROLE_TYPES.WARRIOR;
    // 炎魔狮王 / 魔化谢逊的 content.fixedStats 是锁定数值（与 modules/330 建队同口径），不吃职业加成
    const fixedStats = ch.fixedStats ? { ...ch.fixedStats, skipRoleBonus: true } : null;
    const summon = spawnUnit(team, name, ch.m, role, landPos, fixedStats, chengKun.camp);
    buff._xieXunSpawned = true;
    chengKun.state._xieXunBetrayRounds = 5;
    chengKun.state._xieXunBetraySummonUid = summon.uid;
    chengKun.state._xieXunBetrayHpSnapshot = chengKun.hp;   // 初始快照：全程未出手时以召唤时血量为准
    if (log) pushFact(log, FACT_TYPES.SUMMON_UNIT, {
        summonName: summon.name, summonUid: summon.uid, pos: landPos,
        byName: '成昆', byUid: chengKun.uid
    });
    return summon;
}

// ═══════════════════════════════════════════════════════════════
// 海克斯执行器注册面（219）：本文件是具体机制的归属地；core/204 只留装配/查询/摘要。
// ═══════════════════════════════════════════════════════════════
// 团队回合加成（顺序：圣火令 → 严阵以待 → carry → 背水一战 → 众志成城）
registerTeamRoundBuffApplier(BUFF_TYPES.HOLY_FLAME, (u, team, buffs, env) => applyHolyFlameBonus(u, buffs, { hasSister: env.hasSister, log: env.log }));
registerTeamRoundBuffApplier(BUFF_TYPES.FORTIFY, (u, team, buffs) => applyFortifyBonus(u, buffs, team));
registerTeamRoundBuffApplier(BUFF_TYPES.CARRY, (u, team, buffs, env) => applyCarryBonus(u, team, env.state, env.log));
registerTeamRoundBuffApplier(BUFF_TYPES.LAST_STAND, (u, team, buffs, env) => applyLastStandBonus(u, team, buffs, env.log));
registerTeamRoundBuffApplier(BUFF_TYPES.UNITY, (u, team, buffs, env) => applyUnityBonus(u, team, buffs, env.log));

// 声明化 buff 效果安装器
registerBuffEffectInstaller('bloodthirstLeech', registerBloodthirst);
registerBuffEffectInstaller('hotBloodHeal', registerHotBlood);
registerBuffEffectInstaller('windAssaultSplash', registerWindAssault);
registerBuffEffectInstaller('meteorShowerMain', registerMeteorShower);
registerBuffEffectInstaller('mindControlSwap', registerMindControl);
registerBuffEffectInstaller('holyFireRevive', registerHolyFire);
registerBuffEffectInstaller('lastStandLeech', registerLastStandLeech);
registerBuffEffectInstaller('lastStandTrigger', registerLastStand);
registerBuffEffectInstaller('weiExclusive', registerWeiExclusive);
registerBuffEffectInstaller('chengKunSummon', registerChengKunSummon);

// 回合生命周期钩子（core/210 只遍历，不点名具体海克斯）
registerRoundSpawnHook('carryEagle', ({ A, B, log }) => { spawnCarryEagle(A, log, CAMP_TYPES.ALLY); spawnCarryEagle(B, log, CAMP_TYPES.ENEMY); });
registerRoundSpawnHook('unityRecruits', ({ A, B, log }) => { spawnUnityRecruits(A, log, CAMP_TYPES.ALLY); spawnUnityRecruits(B, log, CAMP_TYPES.ENEMY); });
registerRoundSpawnHook('brotherUnity', ({ A, B, log }) => { spawnBrotherPermanentUnityRecruit(A, log, CAMP_TYPES.ALLY); spawnBrotherPermanentUnityRecruit(B, log, CAMP_TYPES.ENEMY); });
registerRoundSpawnHook('zhangRescue', ({ A, B, log }) => { spawnZhangRescueIfNeeded(A, log, CAMP_TYPES.ALLY); spawnZhangRescueIfNeeded(B, log, CAMP_TYPES.ENEMY); });
registerRoundSpawnHook('xieXunBetray', ({ A, B, log }) => { spawnXieXunBetrayIfNeeded(A, log); spawnXieXunBetrayIfNeeded(B, log); });

registerRoundInstallHook('lastStandTeams', ({ A, B }) => setLastStandTeams(A, B));
registerRoundInstallHook('flyerRegen', ({ eventBus: bus, A, B }) => { bus.on(SIGNAL_TYPES.ON_UNIT_DEATH, 30, (data) => { onUnitDeathFlyerRegen(data, A, B, data.log); }); });

registerRoundPrepHook('permanentSoulDrain', ({ A, B, rng }) => {
    A.forEach(u => { if (u.state._soulDrainRounds > 0) u.state._soulDrainRounds -= 1; });
    B.forEach(u => { if (u.state._soulDrainRounds > 0) u.state._soulDrainRounds -= 1; });
    preparePermanentSoulDrain(A, B, { rng });
    preparePermanentSoulDrain(B, A, { rng });
});

registerTeamRoundPrepHook('soulDrainAndCloudBody', (team, enemy, buffs, enemyBuffs, env) => {
    env.hasSister = env.isAlly ? isHolyFlameEnhanced(team) : false;
    // 摄魂：普通版上限 4 人（不足 4 人全员生效）；姊强化版影响敌方所有人
    const hasTeamSoulDrain = hasBuff(enemyBuffs, BUFF_TYPES.SOUL_DRAIN);
    const hasSisterSoulDrain = hasTeamSoulDrain && isSisterHexEnhanced(enemy);
    let soulDrainTargets = null;
    if (hasTeamSoulDrain) {
        const aliveTeam = team.filter(u => u.alive && !u.isHorse);
        if (hasSisterSoulDrain) {
            soulDrainTargets = new Set(aliveTeam.map(u => u.uid));
        } else {
            const count = Math.min(4, aliveTeam.length);
            const shuffled = [...aliveTeam];
            const rng = getBattleRng();
            for (let i = shuffled.length - 1; i > 0; i--) {
                const j = rng.nextInt(0, i);
                [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
            }
            soulDrainTargets = new Set(shuffled.slice(0, count).map(u => u.uid));
        }
    }
    env.soulDrainTargets = soulDrainTargets;

    // 流云身法：团队版每回合随机少一人享受加成；姊强化 noSkip 时全员都不跳过
    if (hasBuff(buffs, BUFF_TYPES.CLOUD_BODY)) {
        const cloudEnh = query('xiaoHexEnhance', team, buffs, BUFF_TYPES.CLOUD_BODY);
        const aliveCloudTeam = team.filter(u => u.alive);
        if (cloudEnh && cloudEnh.noSkip) {
            aliveCloudTeam.forEach(u => { u.state._cloudBodySkip = false; });
        } else if (aliveCloudTeam.length > 1) {
            const rng = getBattleRng();
            const skipIdx = rng.nextInt(0, aliveCloudTeam.length - 1);
            aliveCloudTeam.forEach((u, idx) => { u.state._cloudBodySkip = (idx === skipIdx); });
        } else if (aliveCloudTeam.length === 1) {
            aliveCloudTeam[0].state._cloudBodySkip = false;
        }
    } else {
        team.forEach(u => { u.state._cloudBodySkip = false; });
    }
    // 妹背水后不吃团队海克斯：云身跳过强制置真（姊强化 noSkip 也不豁免）
    team.forEach(u => { if (isTeamHexExcluded(u)) u.state._cloudBodySkip = true; });
});

registerTeamRoundUnitDebuffApplier('soulDrain', (unit, team, enemy, buffs, enemyBuffs, env) => {
    const hasTeam = hasBuff(enemyBuffs, BUFF_TYPES.SOUL_DRAIN);
    if (!hasTeam || (env.soulDrainTargets && env.soulDrainTargets.has(unit.uid))) {
        applySoulDrain(unit, enemyBuffs, { log: env.log, casterAlive: env.casterAlive, targetAlive: env.targetAlive, round: env.round, casterSide: enemy });
    }
});

registerRoundFactDrainHook('lastStandFacts', (log) => drainLastStandFacts(log));

// 回合生命周期补充钩子（210 不再点名具体海克斯）
registerAfterPassActionHook('endlessBreathMindControl', ({ unit, currentTeam, A, B, log }) => {
    if (!unit.endlessBreath) return;
    const ebEnemySide = enemyTeamOf(unit, A, B);
    const ebBuffs = currentTeam._activeBuffs || [];
    if (!hasBuff(ebBuffs, BUFF_TYPES.MIND_CONTROL)) return;
    if (isSisterHexEnhanced(currentTeam)) applyMindControl_Sister(unit, currentTeam, ebEnemySide, log);
    else applyMindControl_Normal(unit, currentTeam, ebEnemySide, log);
});


registerMeleeBlockExemptHook('doubleStrikeAndBloodthirst', (u, team, ctx) => {
    const myHostUids = ctx.doubleStrikeUids;
    if (Array.isArray(myHostUids) && myHostUids.includes(u.uid)) return true;
    if (u.state && u.state._permanentBuffs && u.state._permanentBuffs.some(b => b.key === BUFF_TYPES.DOUBLE_STRIKE)) return true;
    if (u.role !== ROLE_TYPES.WARRIOR) return false;
    const teamBuffs = team._activeBuffs || [];
    return hasBuff(teamBuffs, BUFF_TYPES.BLOODTHIRST) || hasBrotherPermanent(team, BUFF_TYPES.BLOODTHIRST);
});

registerDoubleStrikePicker('doubleStrike', ({ A, B, ctx }) => {
    let unitUids = [];
    let enemyUids = [];
    if (hasBuff(A._activeBuffs, BUFF_TYPES.DOUBLE_STRIKE)) {
        const candidates = A.filter(u => u.alive && !u.isHorse && !isTeamHexExcluded(u));
        if (candidates.length > 0) {
            const i1 = ctx.rng.nextInt(0, candidates.length - 1);
            const i2 = ctx.rng.nextInt(0, candidates.length - 1);
            const first = candidates[i1];
            unitUids.push(first.uid);
            for (let k = 0; k < candidates.length; k++) {
                const cand = candidates[(i2 + k) % candidates.length];
                if (cand.uid !== first.uid) { unitUids.push(cand.uid); break; }
            }
        }
    }
    if (hasBuff(B._activeBuffs, BUFF_TYPES.DOUBLE_STRIKE)) {
        const candidates = B.filter(u => u.alive && !u.isHorse);
        if (candidates.length > 0) {
            const i1 = ctx.rng.nextInt(0, candidates.length - 1);
            const i2 = ctx.rng.nextInt(0, candidates.length - 1);
            const first = candidates[i1];
            enemyUids.push(first.uid);
            for (let k = 0; k < candidates.length; k++) {
                const cand = candidates[(i2 + k) % candidates.length];
                if (cand.uid !== first.uid) { enemyUids.push(cand.uid); break; }
            }
        }
    }
    return { unitUids, enemyUids };
});

registerPreActionWindowHook('zhangDestiny', (unit, allySide, enemySide, A) => {
    if (unit.isZhang && unit.camp === CAMP_TYPES.ALLY && hasBuff(A._activeBuffs, BUFF_TYPES.ZHANG_DESTINY)) {
        return { zhangTargetPickerWindow: { zhangUid: unit.uid } };
    }
    return null;
});

registerPostActionWindowHook('yangxiaoToken', (unit, allySide) => {
    if (!(unit.isYangXiao && (unit.state._tokenCount || 0) > 0
        && (allySide._activeBuffs || []).some(b => b && b.key === BUFF_TYPES.YANGXIAO_TOKEN))) return null;
    return {
        stepPayload: { yangxiaoTokenWindow: { yangxiaoUid: unit.uid } },
        after: (u, side) => {
            const tid = u.state._tokenTargetUid;
            if (u.state) delete u.state._tokenTargetUid;
            const mate = tid ? side.find(x => x && x.uid === tid && x.alive) : null;
            if (mate) {
                u.state._tokenCount = Math.max(0, (u.state._tokenCount || 0) - 1);
                if (mate.state._acted) mate.state._acted = false;
                else mate.state._extraActions = (mate.state._extraActions || 0) + 1;
            }
        }
    };
});

registerBuffStatHook('cloudBodyDodge', (unit, activeBuffs, allyTeam) => {
    if (isTeamHexExcluded(unit)) return null;
    let dodgeBonus = 0;
    if (hasBuff(activeBuffs, BUFF_TYPES.CLOUD_BODY) && !unit.state._cloudBodySkip) {
        if (allyTeam && isSisterHexEnhanced(allyTeam)) dodgeBonus = applyCloudBodyDodge_Sister();
        else dodgeBonus = applyCloudBodyDodge_Normal();
    } else if (isBrotherHerselfWithPermanent(unit, BUFF_TYPES.CLOUD_BODY)) {
        dodgeBonus = applyCloudBodyDodge_Brother();
    }
    return { dodgeBonus };
});
