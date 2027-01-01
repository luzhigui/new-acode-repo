// modules/381-effect-blocks.js — 参数化效果积木实现（主梁 3：core/248 积木注册表的默认实现集）
// 预估字节数：约 26.0 KB（26606 字节）
// V1.4.3 | 2027-01-01 看板 #524：妙手回春 HEAL 事实 hpBefore/hpAfter 改为数值（原局部 fmtHp 返回字符串，血量账目非有限数契约失守）
// V1.4.2 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.4.1 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.4.0 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.4.0（本轮核心改动为架构迁移/拆分收口）
// V1.3.0 | 2026-12-28 木桩代受积木同步 V1.4.3 修复：合并候选池只换同队同列队友，不替换敌方、不把敌方名写进 _woodShareFor（上游自 340 迁入时漏同步）
// V1.2.0 | 2026-12-28 Q4/Q5：新增 beforeDamage / attributeMod / onHit / dodgeRule / sectBond / woodenDummy 积木，内容表内层数组与同门/木桩迁入积木声明
// V1.1.0 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V1.1.0，此前漏写日志行；本次仅补日志、逻辑零改）
// V1.0.0 | 2026-12-26 主梁 3：把「伤害/治疗/词条/护盾/眩晕/击退/位移/能量/公告/记账」十类最小效果原语
//   注册成 core/248 积木；content 的 mechanics[].blocks 或业务模块只需写 { key, params } 即可复用。
//   不引入新机制、不改任何既有数值/RNG；积木只调用 core/214、core/218、core/247、core/248 已有写入窗口。
export const VER = 'modules/381-effect-blocks.js V1.4.3';

import { registerEffectBlock, addEffectInstance, removeEffectInstance, getPoisonPayload, setPoisonPayload, getEffectInstance, updateEffectInstance } from '../core/248-effect-instances.js';
import { applyStatChange, addMod, grantTimedShield, emitHpChange, getStat, resolvePushOrStun, moveUnitPosition } from '../core/214-battle-shared.js';
import { isCCImmune, isImmuneTo, setStunnedFlag } from '../core/218-state-keys.js';
import { writeState, noteEffect } from '../core/247-ability-context.js';
import { pushSkillAnnounce } from './305-elite-helpers.js';
import { isPendingDeath } from '../core/218-state-keys.js';
import { getBattleRng } from '../core/214-battle-shared.js';
import { teamOf as _teamOf203 } from '../core/203-battle-utils.js';
import { healModReasons } from '../core/217-effect-handlers.js';
import { FACT_TYPES, STACK_RULES } from '../infra/106-battle-enums.js';
import { EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { fmtHp } from '../infra/102-core-utils.js';
import { previewHeal, poisonBlockedByHook, refreshMaxHp } from '../core/214-battle-shared.js';
import { getStateBaseAtk, getStateBaseDef, getStateBaseMaxHp, setStateBaseAtk, setStateBaseDef, setStateBaseMaxHp } from '../core/218-state-keys.js';
import { getVoiceCue } from '../core/202-unit.js';
import { getGameData, CONFIG } from '../core/201-config-5v5.js';
import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { canStackWith, teamOfDecl } from '../core/203-battle-utils.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';
import { registerTargetFilter } from '../core/207-target-strategies.js';
import { requireSkillParams, requireField, pushFact } from './305-elite-helpers.js';

function pickUnit(ctx, which) {
    const c = ctx || {};
    if (which === 'target') return c.target || c.unit || c.source || null;
    return c.unit || c.source || c.target || null;
}

function pickAmount(unit, params) {
    if (typeof params.value === 'number') return Math.max(0, Math.floor(params.value));
    if (typeof params.pctMaxHp === 'number' && unit) {
        const maxHp = getStat(unit, 'maxHp') || unit.maxHp || 0;
        return Math.max(0, Math.floor(maxHp * params.pctMaxHp));
    }
    return 0;
}

// 1) 伤害：对目标扣血（走 core/237 applyStatChange 统一写入窗口，自动记账/审计）
registerEffectBlock('damage', {
    label: '伤害',
    fields: {},
    run(ctx, params) {
        const target = pickUnit(ctx, 'target');
        if (!target || !target.alive) return 0;
        const amount = pickAmount(target, params);
        if (!(amount > 0)) return 0;
        const source = ctx.source || ctx.unit || null;
        applyStatChange(target, 'hp', -amount, source, params.reason || '效果积木·伤害', true, false);
        return amount;
    }
});

// 2) 治疗：给单位回血（走 applyStatChange isHeal=true，吃减疗/上限夹取）
registerEffectBlock('heal', {
    label: '治疗',
    fields: {},
    run(ctx, params) {
        const unit = pickUnit(ctx, 'unit');
        if (!unit || !unit.alive) return 0;
        const amount = pickAmount(unit, params);
        if (!(amount > 0)) return 0;
        applyStatChange(unit, 'hp', amount, ctx.source || unit, params.reason || '效果积木·治疗', true, true);
        return amount;
    }
});

// 3) 属性词条：addMod（攻击/防御/生命上限等，可给永久或限时 ttl）
registerEffectBlock('statMod', {
    label: '属性词条',
    fields: { stat: 'string', value: 'number' },
    run(ctx, params) {
        const unit = pickUnit(ctx, params.target === 'target' ? 'target' : 'unit');
        if (!unit || !unit.alive) return null;
        const mod = {
            source: params.source || (ctx.decl && ctx.decl.name) || '效果积木',
            value: params.value,
            ttl: params.ttl || 'permanent',
            group: params.group || 'effectBlockStat',
            op: params.op || 'add',
            kind: params.kind || 'mechanic'
        };
        addMod(unit, params.stat, mod);
        return mod;
    }
});

// 4) 护盾：限时护盾（回合末递减，走 core/229 统一护盾）
registerEffectBlock('shield', {
    label: '护盾',
    fields: {},
    run(ctx, params) {
        const unit = pickUnit(ctx, 'unit');
        if (!unit || !unit.alive) return 0;
        const amount = pickAmount(unit, params);
        if (!(amount > 0)) return 0;
        const rounds = typeof params.rounds === 'number' && params.rounds > 0 ? Math.floor(params.rounds) : 2;
        grantTimedShield(unit, amount, rounds);
        emitHpChange(unit);
        return amount;
    }
});

// 5) 眩晕：设置回合级眩晕旗（控制免疫单位直接跳过）
registerEffectBlock('stun', {
    label: '眩晕',
    fields: {},
    run(ctx, params) {
        const target = pickUnit(ctx, params.target === 'unit' ? 'unit' : 'target');
        if (!target || !target.alive) return false;
        if (isCCImmune(target)) return false;
        setStunnedFlag(target, true);
        emitHpChange(target);
        return true;
    }
});

// 6) 击退：退无可退转眩晕（走 core/238 统一位移入口）
registerEffectBlock('push', {
    label: '击退',
    fields: {},
    run(ctx, params) {
        const target = pickUnit(ctx, params.target === 'unit' ? 'unit' : 'target');
        if (!target || !target.alive) return false;
        const team = (target.camp === 'ALLY' ? ctx.A : ctx.B) || ctx.team || [];
        resolvePushOrStun(target, team, ctx.log || [], params.label || '效果积木·击退');
        return true;
    }
});

// 7) 位移：把单位移动到指定站位号（1-9）
registerEffectBlock('movePos', {
    label: '位移',
    fields: { pos: 'number' },
    run(ctx, params) {
        const unit = pickUnit(ctx, params.target === 'target' ? 'target' : 'unit');
        if (!unit || !unit.alive) return false;
        return !!moveUnitPosition(unit, Math.floor(params.pos), ctx.log || []);
    }
});

// 8) 能量：直接增减能量（截断到 0..上限；上限读 content config.energyUlt.max，默认 100）
registerEffectBlock('energy', {
    label: '能量',
    fields: { amount: 'number' },
    run(ctx, params) {
        const unit = pickUnit(ctx, params.target === 'target' ? 'target' : 'unit');
        if (!unit || !unit.alive || !unit.state) return 0;
        const max = 100;
        const cur = typeof unit.state._energy === 'number' ? unit.state._energy : 0;
        const next = Math.max(0, Math.min(max, cur + Math.floor(params.amount)));
        writeState(unit, '_energy', next, 'energy');
        emitHpChange(unit);
        return next - cur;
    }
});

// 9) 公告：统一战报公告入口（pushSkillAnnounce）
registerEffectBlock('announce', {
    label: '公告',
    fields: { text: 'string' },
    run(ctx, params) {
        const unit = pickUnit(ctx, 'unit');
        if (!ctx || !ctx.log || !unit) return false;
        pushSkillAnnounce(ctx.log, unit, params.name || '效果', params.text, {
            floatText: params.floatText || '效果',
            floatUid: unit.uid,
            needsSeparator: !!params.needsSeparator
        });
        return true;
    }
});

// 10) 效果实例增删：给目标挂/摘一份 core/248 效果实例（效果行为由对应模块 registerEffectBehavior 提供）
registerEffectBlock('addEffect', {
    label: '挂效果实例',
    fields: { kind: 'string' },
    run(ctx, params) {
        const unit = pickUnit(ctx, params.target === 'target' ? 'target' : 'unit');
        if (!unit) return null;
        const data = Object.assign({ owner: params.owner || (ctx.decl && ctx.decl.name) || '', label: params.label || params.kind }, params.data || {});
        return addEffectInstance(unit, params.kind, data);
    }
});
registerEffectBlock('removeEffect', {
    label: '摘效果实例',
    fields: { kind: 'string' },
    run(ctx, params) {
        const unit = pickUnit(ctx, params.target === 'target' ? 'target' : 'unit');
        if (!unit) return false;
        return removeEffectInstance(unit, params.kind);
    }
});

// 11) 记账标记：在当前出招单上显式记一笔（给纯数值/无状态变化但需要被交互方看见的被动用）
registerEffectBlock('noteEffect', {
    label: '记账',
    fields: { kind: 'string' },
    run(ctx, params) {
        noteEffect(params.kind, params.detail || {});
        return true;
    }
});

// 13) 受击/出手后治疗友方（原 modules/335 素问·妙手回春迁入：通用「随机友方治疗 + 溢出转防御」积木）
registerEffectBlock('healAllyOnHit', {
    label: '受击/出手后随机治疗友方',
    fields: { healAmount: 'number', overflowDefCap: 'number' },
    run(ctx, params) {
        const d = ctx.data || {};
        const { unit, target } = d;
        const log = d.log || ctx.log;
        const A = ctx.A || d.A || [];
        const B = ctx.B || d.B || [];
        const declName = ctx.decl && ctx.decl.name;
        const isAttacker = unit && unit.alive && unit.name === declName;
        const isDefender = target && target.alive && target.name === declName;
        if (!isAttacker && !isDefender) return;
        const self = isAttacker ? unit : target;
        const myTeam = _teamOf203(self, A, B);
        const pool = myTeam.filter(u => u.alive && !isPendingDeath(u));
        if (pool.length === 0) return;
        const pick = pool[getBattleRng().nextInt(0, pool.length - 1)];
        const healAmount = Math.min(params.healAmount, pick.maxHp - pick.hp);
        const overflow = Math.min(params.overflowDefCap, params.healAmount - healAmount);
        const hpBefore = Math.floor(pick.hp);
        if (healAmount > 0) applyStatChange(pick, 'hp', healAmount, self, '妙手回春');
        const healed = Math.round(Math.max(0, pick.hp - hpBefore));
        if (overflow > 0) {
            addMod(pick, 'def', { source: '妙手回春·溢甲', value: overflow, ttl: 'permanent', group: 'healAllyDef', op: 'add', kind: 'buff' });
        }
        const defFloat = overflow > 0 ? `🛡️+${Math.round(overflow * 100) / 100}` : '🌿';
        if (log) {
            if (healAmount > 0) {
                const mods = healModReasons(pick);
                log.push({
                    factType: FACT_TYPES.HEAL,
                    data: { unitName: pick.name, heal: healed,
                        hpBefore: Math.round(hpBefore * 10) / 10, hpAfter: Math.round(pick.hp * 10) / 10,
                        healActual: healed, healNominal: healAmount, ...(mods.length > 0 ? { healMods: mods } : {}),
                        unitUid: pick.uid, maxHp: pick.maxHp, stacks: 1, icon: '🌿', label: '妙手回春',
                        mode: 'plusTrail', anchorVerb: '回复' }
                });
            }
            const reason = isAttacker ? '攻击后' : '被攻击后';
            const fmtNum = v => String(Math.round(v * 100) / 100);
            if (healed > 0 && overflow > 0) pushSkillAnnounce(log, self, '妙手回春', `🌿 ${self.name} ${reason}触发妙手回春：${pick.name} 回复 ${fmtNum(healed)} 点生命，溢出 ${fmtNum(overflow)} 转防御`, { floatText: defFloat, floatUid: pick.uid });
            else if (healed > 0) pushSkillAnnounce(log, self, '妙手回春', `🌿 ${self.name} ${reason}触发妙手回春：${pick.name} 回复 ${fmtNum(healed)} 点生命`, { floatText: defFloat, floatUid: pick.uid });
            else if (overflow > 0) pushSkillAnnounce(log, self, '妙手回春', `🌿 ${self.name} ${reason}触发妙手回春：${pick.name} 满血，溢出 ${fmtNum(overflow)} 转防御`, { floatText: defFloat, floatUid: pick.uid });
        }
    }
});

// 14) 伤害前声明类效果（原 core/216 beforeDamageEffects 内层数组迁入；ctx.data 为 BEFORE_DAMAGE_CALC 载荷）
registerEffectBlock('beforeDamage', {
    label: '伤害前效果',
    fields: { kind: 'string' },
    run(ctx, params) {
        const d = ctx.data || {};
        const unit = d.unit, target = d.target;
        if (!unit || unit.name !== (ctx.decl && ctx.decl.name)) return false;
        if (!d.declarations) d.declarations = [];
        if (params.kind === 'ignoreDef') {
            d.declarations.push({ type: EFFECT_TYPES.IGNORE_DEF, value: params.ratio, source: unit });
        } else if (params.kind === 'damageMultiplierIfPoisoned') {
            const xp = getPoisonPayload(target, '_xuanmingPoison');
            if (xp && xp.remaining > 0) {
                d.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: 1 + params.bonus, source: unit, label: params.label || '鹿角杖法' });
            }
        } else if (params.kind === 'bonusLostHp') {
            const bonus = Math.floor((unit.maxHp - unit.hp) * params.ratio);
            if (bonus > 0) d.declarations.push({ type: EFFECT_TYPES.BONUS_DMG, value: bonus, source: unit, label: params.label || '额外伤害' });
        } else if (params.kind === 'bonusTargetCurrentHp') {
            const trueDmg = target ? Math.floor(target.hp * params.ratio) : 0;
            if (trueDmg > 0) d.declarations.push({ type: EFFECT_TYPES.BONUS_DMG, value: trueDmg, source: unit, label: params.label || '额外伤害' });
        } else return false;
        return true;
    }
});

// 15) 属性词条类效果（原 attributeMods 内层数组迁入；开局安装一次，给同名单位写状态）
registerEffectBlock('attributeMod', {
    label: '属性词条·开局',
    fields: { kind: 'string' },
    run(ctx, params) {
        const unit = ctx.unit;
        if (!unit || !unit.alive || unit.name !== (ctx.decl && ctx.decl.name)) return false;
        if (params.kind === 'fortifyIncrementMul') {
            Object.assign(unit.state, { _fortifyIncrement: CONFIG.FORTIFY_INCREMENT * params.mult, _fortifyCap: CONFIG.FORTIFY_CAP * params.mult });
            return true;
        }
        return false;
    }
});

// 16) 命中类效果（原 onHitEffects 内层数组迁入；ctx.data 为 HIT_CONFIRMED 载荷）
registerEffectBlock('onHit', {
    label: '命中触发效果',
    fields: { kind: 'string' },
    run(ctx, params) {
        const d = ctx.data || {};
        const unit = d.unit, target = d.target;
        if (!unit || !unit.alive || unit.name !== (ctx.decl && ctx.decl.name)) return false;
        const dmg = readAttackSettlement(d, '381 积木 onHit').dmg;
        const hasDamage = dmg > 0;
        if (params.kind === 'leech') {
            if (!hasDamage) return false;
            const lostPct = (unit.maxHp - unit.hp) / unit.maxHp;
            const ratio = params.minRatio + (params.maxRatio - params.minRatio) * lostPct;
            const rawHeal = Math.max(1, Math.floor(dmg * ratio));
            const heal = previewHeal(unit, rawHeal, true);
            const newMaxHp = getStat(unit, 'maxHp') + heal;
            if (!d.declarations) d.declarations = [];
            d.declarations.push({ type: EFFECT_TYPES.LEECH, value: rawHeal, source: unit, maxHp: newMaxHp, maxHpGain: heal, factType: FACT_TYPES.WEI_LEECH, factData: { unitName: unit.name, heal, newMaxHp: Math.floor(newMaxHp), unitUid: unit.uid, voiceCue: getVoiceCue(unit, 'leech') } });
            return true;
        }
        if (params.kind === 'healMaxHpPct') {
            const rawNominal = Math.floor(unit.maxHp * params.pct);
            const nominal = previewHeal(unit, rawNominal, true);
            const heal = previewHeal(unit, Math.min(rawNominal, Math.max(0, unit.maxHp - unit.hp)));
            if (!d.declarations) d.declarations = [];
            d.declarations.push({ type: EFFECT_TYPES.HEAL, value: rawNominal, source: unit, factType: FACT_TYPES.HEAL, auditGroup: 'nineYangHeal', auditSource: '九阳神功治疗', overflowToShield: true, overflowValue: nominal, overflowLabel: '九阳神功', overflowIcon: '☀️', factData: { unitName: unit.name, heal, hpBefore: fmtHp(unit.hp), hpAfter: fmtHp(unit.hp + heal), unitUid: unit.uid, maxHp: unit.maxHp, stacks: 1, icon: '☀️', label: '九阳神功回复', mode: 'plusTrail', anchorVerb: '回复' } });
            return true;
        }
        if (params.kind === 'poison') {
            if (isImmuneTo(target, 'poison')) {
                poisonBlockedByHook(target, { stateKey: '_xuanmingPoison', declarations: d.declarations, log: d.log, A: d.A, B: d.B });
                const blockedLine = { type: 'info', text: `<span class="purple">❄️ ${unit.name} 的玄冥神掌：${target.name} 免疫毒素，寒毒未附着</span>` };
                if (d.group && d.group.data && Array.isArray(d.group.data.entries)) d.group.data.entries.push(blockedLine);
                else if (d.log) d.log.push(blockedLine);
                return false;
            }
            const prev = getPoisonPayload(target, '_xuanmingPoison');
            const stackDecision = canStackWith(STACK_RULES.STACK, prev);
            const stacks = stackDecision.stacks;
            setPoisonPayload(target, '_xuanmingPoison', { remaining: params.duration, dotPercents: [...params.dotPercents], stacks }, unit.name);
            const poisonFact = { factType: FACT_TYPES.XUAN_MING_POISONED, data: { attackerName: unit.name, targetName: target.name, dotPercents: params.dotPercents, stacks, voiceCue: getVoiceCue(unit, 'poison') } };
            if (d.log) {
                const group = d.group;
                if (group) { const idx = d.log.indexOf(group); if (idx >= 0) d.log.splice(idx + 1, 0, poisonFact); else d.log.push(poisonFact); }
                else d.log.push(poisonFact);
            }
            return true;
        }
        return false;
    }
});

// 17) 闪避规则（原 dodgeRules 内层数组迁入；无 when，安装时注册规则）
registerEffectBlock('dodgeRule', {
    label: '闪避规则',
    fields: { kind: 'string', max: 'number' },
    run(ctx, params) {
        if (params.kind !== 'lostHpPercent') return false;
        const name = ctx.decl && ctx.decl.name;
        registerDodgeRule((unit) => {
            if (!unit || unit.name !== name || !unit.alive) return 0;
            const lostPct = (unit.maxHp - unit.hp) / unit.maxHp;
            return lostPct * params.max;
        });
        return true;
    }
});

// 18) 同门同心（原 modules/347 sectBondHandler 迁入；通用积木，内容 skills.sectBond 取参）
registerEffectBlock('sectBond', {
    label: '同门同心',
    fields: {},
    run(ctx) {
        const self = ctx.unit;
        const A = ctx.A || [], B = ctx.B || [];
        if (!self || !self.alive || !self.state || self.name !== (ctx.decl && ctx.decl.name) || (getEffectInstance(self, 'sectBondLedger') || {}).applied) return false;
        const chars = getGameData()?.characters || {};
        const sect = (chars[self.name] || {}).sect;
        if (!sect) return false;
        const team = teamOfDecl(ctx.decl, A, B) || [];
        const allies = team.filter(u => {
            if (!u || !u.alive || u === self) return false;
            const cfg = chars[u.name];
            return !!(cfg && cfg.named && (cfg.poolTier || 0) >= 100 && cfg.sect === sect);
        });
        if (allies.length === 0) return false;
        const p = requireSkillParams(self.name, 'sectBond');
        const stacks = Math.min(p.maxStacks != null ? p.maxStacks : 2, allies.length);
        const atkGain = requireField(p, 'atkPerAlly', 'sectBond') * stacks;
        const defGain = requireField(p, 'defPerAlly', 'sectBond') * stacks;
        const hpGain = requireField(p, 'hpPerAlly', 'sectBond') * stacks;
        if (getEffectInstance(self, 'sectBondLedger')) updateEffectInstance(self, 'sectBondLedger', { applied: true, stacks });
        else addEffectInstance(self, 'sectBondLedger', { owner: self.name, label: '同门同心', applied: true, allyGiven: false, stacks, rounds: 0 });
        if (atkGain) addMod(self, 'atk', { source: '同门同心', value: atkGain, ttl: 'permanent', group: 'sectBond', op: 'add', kind: 'passive' });
        if (defGain) addMod(self, 'def', { source: '同门同心', value: defGain, ttl: 'permanent', group: 'sectBond', op: 'add', kind: 'passive' });
        if (hpGain) { addMod(self, 'maxHp', { source: '同门同心', value: hpGain, ttl: 'permanent', group: 'sectBond', op: 'add', kind: 'passive' }); refreshMaxHp(self, null, '同门同心'); emitHpChange(self); }
        const eAtk = requireField(p, 'eliteAtkPerAlly', 'sectBond');
        const eDef = requireField(p, 'eliteDefPerAlly', 'sectBond');
        const eHp = requireField(p, 'eliteHpPerAlly', 'sectBond');
        const eliteGained = [];
        for (const ally of allies) {
            if (!ally.state || (getEffectInstance(ally, 'sectBondLedger') || {}).allyGiven) continue;
            if (getEffectInstance(ally, 'sectBondLedger')) updateEffectInstance(ally, 'sectBondLedger', { allyGiven: true });
            else addEffectInstance(ally, 'sectBondLedger', { owner: ally.name, label: '同门同心·互惠', applied: false, allyGiven: true, stacks: 0, rounds: 0 });
            if (eAtk) addMod(ally, 'atk', { source: '同门同心', value: eAtk, ttl: 'permanent', group: 'sectBondAlly', op: 'add', kind: 'passive' });
            if (eDef) addMod(ally, 'def', { source: '同门同心', value: eDef, ttl: 'permanent', group: 'sectBondAlly', op: 'add', kind: 'passive' });
            if (eHp) { addMod(ally, 'maxHp', { source: '同门同心', value: eHp, ttl: 'permanent', group: 'sectBondAlly', op: 'add', kind: 'passive' }); refreshMaxHp(ally, null, '同门同心'); emitHpChange(ally); }
            eliteGained.push(ally.name);
        }
        if (ctx.log) {
            pushFact(ctx.log, FACT_TYPES.SECT_BOND, { unitName: self.name, sect, stacks, allies: allies.map(a => a.name), eliteGains: { names: eliteGained, atk: eAtk, def: eDef, hp: eHp } });
            pushSkillAnnounce(ctx.log, self, '同门同心', `🤝 同门同心：${self.name} 得同门 ${allies.map(a => a.name).join('、')} 相助，攻+${atkGain}/防+${defGain}/生命上限+${hpGain}（${stacks} 层）${eliteGained.length ? `；${eliteGained.join('、')} 各+${eAtk}/+${eDef}/+${eHp}` : ''}`);
        }
        return true;
    }
});

// 19) 木桩弟子（原 modules/340 woodenDummyHandler 迁入；面板转换 + 同列代受筛选）
registerEffectBlock('woodenDummy', {
    label: '木桩代受',
    fields: {},
    run(ctx) {
        const A = ctx.A || [], B = ctx.B || [];
        const decl = ctx.decl || {};
        const myTeam = teamOfDecl(decl, A, B) || [];
        const selves0 = myTeam.filter(u => u.name === decl.name);
        const P = requireSkillParams(decl.stolenFrom || decl.name, 'basicStrike');
        for (const dummy of selves0) {
            if (!dummy || !dummy.state || getEffectInstance(dummy, 'woodenDummyConverted')) continue;
            addEffectInstance(dummy, 'woodenDummyConverted', { owner: dummy.name, label: '木桩面板已转换', rounds: 0 });
            const atk = getStateBaseAtk(dummy) ?? getStat(dummy, 'atk');
            setStateBaseAtk(dummy, 0);
            setStateBaseDef(dummy, (getStateBaseDef(dummy) ?? getStat(dummy, 'def')) + atk * P.defConvert);
            setStateBaseMaxHp(dummy, (getStateBaseMaxHp(dummy) ?? getStat(dummy, 'maxHp')) + atk * P.hpConvert);
            refreshMaxHp(dummy);
        }
        registerTargetFilter('woodenDummyShare', (unit, candidates) => {
            const team = teamOfDecl(decl, A, B) || [];
            const pool = Array.isArray(candidates) ? candidates : [];
            const dummies = team.filter(u => u && u.name === decl.name && u.alive && u.pos != null && pool.some(c => c && c.uid === u.uid));
            const self = dummies.find(d => pool.some(c => c && c !== d && team.some(t => t && t.uid === c.uid) && c.pos != null && (c.pos - 1) % 3 === (d.pos - 1) % 3));
            if (!self) return null;
            // 只筛与木桩同队的同列队友：旧版直接按列号筛 pool，遇到合并池（癫的不分敌友池）会把敌方单位也算进来替换掉并记进 _woodShareFor
            const sameCol = pool.filter(c => c && c !== self && team.some(t => t && t.uid === c.uid) && c.pos != null && (c.pos - 1) % 3 === (self.pos - 1) % 3);
            if (sameCol.length === 0) return null;
            const replaced = sameCol.filter(c => c && pool.includes(c));
            if (replaced.length > 0) self.state._woodShareFor = replaced.map(c => c.name).join('、');
            return pool.map(c => sameCol.includes(c) ? self : c);
        });
        return true;
    }
});
