// modules/381-effect-blocks.js — 参数化效果积木实现（主梁 3：core/248 积木注册表的默认实现集）
// 预估字节数：约 7.5 KB
// V1.1.0 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V1.1.0，此前漏写日志行；本次仅补日志、逻辑零改）
// V1.0.0 | 2026-12-26 主梁 3：把「伤害/治疗/词条/护盾/眩晕/击退/位移/能量/公告/记账」十类最小效果原语
//   注册成 core/248 积木；content 的 mechanics[].blocks 或业务模块只需写 { key, params } 即可复用。
//   不引入新机制、不改任何既有数值/RNG；积木只调用 core/214、core/218、core/247、core/248 已有写入窗口。
export const VER = 'modules/381-effect-blocks.js V1.1.0';

import { registerEffectBlock, addEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
import { applyStatChange, addMod, grantTimedShield, emitHpChange, getStat, resolvePushOrStun, moveUnitPosition } from '../core/214-battle-shared.js';
import { isCCImmune, setStunnedFlag } from '../core/218-state-keys.js';
import { writeState, noteEffect } from '../core/247-ability-context.js';
import { pushSkillAnnounce } from './305-elite-helpers.js';
import { isPendingDeath } from '../core/218-state-keys.js';
import { getBattleRng } from '../core/214-battle-shared.js';
import { teamOf as _teamOf203 } from '../core/203-battle-utils.js';
import { healModReasons } from '../core/217-effect-handlers.js';
import { FACT_TYPES } from '../infra/106-battle-enums.js';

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
                const fmtHp = v => String(Math.round(v * 10) / 10);
                log.push({
                    factType: FACT_TYPES.HEAL,
                    data: { unitName: pick.name, heal: healed, hpBefore: fmtHp(hpBefore), hpAfter: fmtHp(pick.hp),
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
