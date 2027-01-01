// modules/349-generic-mechanics.js — 通用机制处理器（dotTick 毒 / damageReflect 反伤），从 modules/331 拆出
// 预估字节数：约 9.1 KB（9310 字节）
// V1.3.1 | 2027-01-01 P0 第三批：反伤抑疗回血乘数/原因改由本模块向 219 注册钩子
// V1.3.0 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.3.0（本轮核心改动为架构迁移/拆分收口）
// V1.1.0 | 裸 log.push 改走 pushFact
export const VER = 'modules/349-generic-mechanics.js V1.3.1';

import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { eventBus, registerSettlementHook, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { fmtNum, pushFact } from '../infra/102-core-utils.js';
import { SIGNAL_TYPES, FACT_TYPES, MECHANIC_TYPES, MECHANIC_META } from '../infra/106-battle-enums.js';
import { CONFIG } from '../core/201-config-5v5.js';
import { applyStatChange, addMod, recordHpAudit, poisonBlockedByHook } from '../core/214-battle-shared.js';
import { isCCImmune, isImmuneTo } from '../core/218-state-keys.js';
import { registerMechanicHandler, registerHealMultiplierProvider, registerHealModReasonProvider } from '../core/219-mechanic-registry.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance, removeEffectInstance, getPoisonPayload, setPoisonPayload } from '../core/248-effect-instances.js';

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
                        const it = getPoisonPayload(u, decl.stateKey);
                        if (it && it.remaining > 0) {
                            setPoisonPayload(u, decl.stateKey, null);
                            poisonBlockedByHook(u, { stateKey: decl.stateKey, declarations: data.declarations, log: data.log, A: data.A, B: data.B });
                        }
                        return;
                    }
                    const st = getPoisonPayload(u, decl.stateKey);
                    if (!st || st.remaining <= 0) return;
                    setPoisonPayload(u, decl.stateKey, Object.assign({}, st, { remaining: st.remaining - 1 }));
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
                        pushFact(data.log, factType, { unitName: u.name, dot, uidD: u.uid, maxHp: u.maxHp, isDead: (u.hp - dot) <= 0, stacks });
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
                    // 独立效果实例 reflectJinMai（不与杨逍截脉共用 jinMai）：剩余回合取较大值刷新，不叠加
                    const cur = getEffectInstance(unit, 'reflectJinMai');
                    const curR = cur && cur.rounds > 0 ? cur.rounds : 0;
                    addEffectInstance(unit, 'reflectJinMai', { owner: '反伤弟子', label: '抑疗', rounds: Math.max(curR, jinRounds), ratio: CONFIG.HEAL_REDUCE_MULT });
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
                    const jm = getEffectInstance(u, 'reflectJinMai');
                    if (!jm || !(jm.rounds > 0)) return;
                    if (jm.rounds - 1 > 0) updateEffectInstance(u, 'reflectJinMai', { rounds: jm.rounds - 1 });
                    else removeEffectInstance(u, 'reflectJinMai');
                });
            }
        });
    }
});

// P0 第三批：反伤抑疗的回血乘数与原因文本由本模块向 219 注册，core/237、core/252 不点名具体效果实例
registerHealMultiplierProvider('reflectJinMaiHealReduce', (u) => {
    const jm = getEffectInstance(u, 'reflectJinMai');
    return jm && jm.rounds > 0 ? (jm.ratio ?? 1) : 1;
});
registerHealModReasonProvider('reflectJinMaiReason', (u) => {
    const jm = getEffectInstance(u, 'reflectJinMai');
    if (jm && jm.rounds > 0) {
        const pct = Math.round((1 - (jm.ratio ?? 1)) * 100);
        return `反伤抑疗（回复-${pct}%）`;
    }
    return null;
});
