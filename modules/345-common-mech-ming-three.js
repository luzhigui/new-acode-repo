// modules/345-common-mech-ming-three.js — 范遥（毁容潜伏） / 冷谦（冷面寒铁） / 胡青牛（见死不救）
// 预估字节数：约 17.8 KB（18216 字节）
// 线B收尾（2026-12-29）：状态直写改走 core/218 语义函数（setUntargetable/setStateOriginalPos/setStateBase*），行为零改
// V1.6.2 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V1.5.0 | 2026-12-25 技能交互骨架第 2 期：
//   · 冷谦 → 技能卡 lengQian.lengMianHanTie：只订阅出招账本 ABILITY_EXECUTED（实际改变了场上状态的技能发动才咬），
//     不再订阅 SKILL_ACTIVATED，也不再要求各技能手动喊一声。
//   · 范遥 → 技能卡 fanYao.huiRongQianFu + 效果卡实例 fanYaoLurk（潜伏/血仇/现身）：脱离 A._fanYaoFx 登记表与
//     _fanYaoRevealed / _fanYaoFeudCount / _stolenFanYaoActive 私有字段，偷学到期后潜伏效果照常走完自身寿命。
//   · 胡青牛（见死不救）保持原机制安装路径（空智偷它仍走 mechanics 路径）。
// V1.5.1 | 2026-12-28 范遥血仇/冷谦反噬/胡青牛护盾三处敌我判断改走 core/203 teamOf 统一关系（不再按 camp 判）
import { isActed, setActed, isPendingDeath, setUntargetable } from '../core/218-state-keys.js';
// V1.6.0 | 2026-12-29 线A-6：胡青牛·见死不救由 type handler 迁为 core/247 技能卡（HU_QING_NIU_FIELD 由 mechanicType 接管）
// V1.5.2 | 2026-12-29 线B收尾同步抬升 VER 后补版本日志行（ver-drift 断言②）；仅补日志行，逻辑零改
// V1.6.1 | 2026-12-29 范遥潜伏跳行动加攻改为 50% 概率触发（lurkAtkChance）
export const VER = 'modules/345-common-mech-ming-three.js V1.7.0';
// V1.7.0 | 2027-01-01 第十七批：潜伏门禁/见死不救减疗改走 219 钩子；_lurking / _huQingNiuField 迁入 fanYaoLurk / huQingNiuField 效果实例

import { processUnitAttack } from '../core/209-battle-attack.js';
import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerActionSkipHook } from '../core/208-registry-elite.js';
import { ACTION_GATE_CODES, teamOf, enemyTeamOf } from '../core/203-battle-utils.js';
import { getSkillParams } from '../core/201-config-5v5.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { addMod, applyStatChange, emitHpChange, grantTimedShield, refreshMaxHp, getBattleRng } from '../core/214-battle-shared.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';
import { pushSkillAnnounce, requireSkillParams } from './305-elite-helpers.js';
import { teamOfDecl } from '../core/203-battle-utils.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
import { registerEffectBehavior, getEffectInstance, addEffectInstance, updateEffectInstance, removeEffectInstance, ensureEffectMounted, hasEffectInstance } from '../core/248-effect-instances.js';
import { registerActionGateProvider, registerHealFieldReduceProvider, registerHealFieldReasonProvider } from '../core/219-mechanic-registry.js';

function hasModGroup(unit, stat, group) {
    return ((unit && unit._mods && unit._mods[stat]) || []).some(m => m && m.group === group);
}
function pickTeam(decl, A, B) {
    return teamOfDecl(decl, A, B);
}

// ═══════════════════════════════════════════════════════════
// 范遥：毁容潜伏（技能卡 + 效果卡实例 fanYaoLurk）
// ═══════════════════════════════════════════════════════════
const FAN_YAO_CARD = 'fanYao.huiRongQianFu';
const FAN_YAO_KIND = 'fanYaoLurk';


registerAbilityCard({
    id: FAN_YAO_CARD,
    owner: '范遥',
    label: '毁容潜伏',
    mechanicType: [MECHANIC_TYPES.FAN_YAO_LURK],
    onInstall(ctx) {
        const u = ctx.holder;
        let inst = getEffectInstance(u, FAN_YAO_KIND);
        if (!inst) {
            inst = addEffectInstance(u, FAN_YAO_KIND, {
                owner: ctx.owner,
                label: '毁容潜伏',
                feudCount: 0,
                revealed: false,
                stolenBy: ctx.inst.stolen ? u.name : null
            });
        } else if (ctx.inst.stolen && !inst.stolenBy) {
            updateEffectInstance(u, FAN_YAO_KIND, { stolenBy: u.name });
        }
        if (!inst.revealed) {
            // 安装期立即补挂潜伏（早于首回合 ON_ROUND_START 选敌）
            setUntargetable(u, true);
            ensureEffectMounted(u, FAN_YAO_KIND, ctx.A, ctx.B, ctx.log);
        }
    }
});

registerEffectBehavior(FAN_YAO_KIND, {
    mount(ctx) {
        const u = ctx.unit;
        const meta = MECHANIC_META[MECHANIC_TYPES.FAN_YAO_LURK];
        const live = () => {
            const inst = getEffectInstance(u, FAN_YAO_KIND);
            return inst && !inst.revealed ? inst : null;
        };
        const hang = () => {
            if (!u || !u.alive || !live()) return;
            setUntargetable(u, true);
        };
        // 每回合重挂潜伏（同时覆盖本回合技能持有者与偷学效果延续者）
        hang();
        ctx.register({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],
            reactive: true,
            key: `effect:${FAN_YAO_KIND}#hang@${u.uid}`,
            handler: () => hang()
        });

        const revealUnit = (c, data, reason) => {
            const inst = live();
            if (!inst || !u.alive || !u.state) return;
            const owner = inst.owner || '范遥';
            const params = requireSkillParams(owner, 'huiRongQianFu');
            const revealAtk = params.revealAtk;
            const revealStrikes = params.revealStrikes;
            const isStolen = !!inst.stolenBy && inst.stolenBy !== owner;
            updateEffectInstance(u, FAN_YAO_KIND, { revealed: true });
            setUntargetable(u, false);
            if (!hasModGroup(u, 'atk', 'fanYaoReveal')) {
                addMod(u, 'atk', {
                    source: '毁容潜伏', value: revealAtk,
                    ttl: 'permanent', op: 'mul', group: 'fanYaoReveal', kind: 'mechanic'
                });
            }
            u.state._neverMiss = true;
            u.state._ignoreDodge = true;
            pushSkillAnnounce(data && data.log, u, '毁容潜伏',
                `🎭 ${u.name}现出真身！${reason}，攻击力永久 +100%，此后攻击必中且无视闪避${isStolen ? `（${inst.stolenBy}·偷学自${owner}）` : ''}`,
                {
                    floatText: '🎭', floatUid: u.uid, needsSeparator: true,
                    voiceCue: { name: '范遥', event: 'reveal' },
                    bannerText: `🎭 ${u.name} · 现出真身`,
                    bannerSubtitle: `${reason} · 攻击力永久 +100% · 此后攻击必中且无视闪避`,
                    bannerWar: true,
                    revealFx: u.uid
                });
            const A2 = (data && data.A) || c.A;
            const B2 = (data && data.B) || c.B;
            const myTeam = teamOf(u, A2, B2);
            const foeTeam = enemyTeamOf(u, A2, B2);
            const actedBefore = isActed(u);
            setActed(u, false);
            try {
                for (let i = 0; i < revealStrikes; i++) {
                    if (!u.alive || isPendingDeath(u)) break;
                    const ok = processUnitAttack(u, myTeam, foeTeam, data && data.log, A2, B2, undefined, null, null);
                    if (!ok) break;
                }
            } finally {
                setActed(u, actedBefore);
            }
        };

        // 血仇：己方阵亡累加；满 feudReveal 层或只剩自己 → 现身（不依赖范遥本人存活）
        ctx.register({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],
            key: `effect:${FAN_YAO_KIND}#feud@${u.uid}`,
            handler: (c, data) => {
                const inst = live();
                if (!inst || !u.alive) return;
                const owner = inst.owner || '范遥';
                const params = requireSkillParams(owner, 'huiRongQianFu');
                const feudReveal = params.feudReveal;
                const dead = (data && data.deadUnits) || [];
                const A2 = (data && data.A) || c.A;
                const B2 = (data && data.B) || c.B;
                const ownTeam = teamOf(u, A2, B2);
                const ownDead = dead.filter(d => {
                    if (!d || d.uid === u.uid) return false;
                    if (A2 && B2) return teamOf(d, A2, B2) === ownTeam;
                    return d.camp === u.camp;
                });
                if (ownDead.length > 0) {
                    updateEffectInstance(u, FAN_YAO_KIND, { feudCount: (inst.feudCount || 0) + ownDead.length });
                }
                const aliveOwn = (ownTeam || []).filter(o => o && o.alive).length;
                if ((inst.feudCount || 0) >= feudReveal) {
                    revealUnit(c, data, `血仇积满 ${feudReveal} 层`);
                } else if (aliveOwn <= 1) {
                    revealUnit(c, data, '同门尽殁，唯我独存');
                }
            }
        });
    }
});

// ═══════════════════════════════════════════════════════════
// 冷谦：冷面寒铁（技能卡；只订阅出招账本 ABILITY_EXECUTED）
// ═══════════════════════════════════════════════════════════

registerAbilityCard({
    id: 'lengQian.lengMianHanTie',
    owner: '冷谦',
    label: '冷面寒铁',
    mechanicType: [MECHANIC_TYPES.LENG_QIAN_REBOUND],
    onInstall(ctx) {
        // 闪避成长接闪避规则表（221）：210 每回合 clearEliteDodgeRules 后需重装；同一回合只挂一条（同名多实例不重复加）
        const A = ctx.A;
        if (A && !A._lengQianDodgeRuleOn) {
            Object.defineProperty(A, '_lengQianDodgeRuleOn', { value: true, configurable: true });
            registerDodgeRule((target) => (target && target.alive && (getEffectInstance(target, 'lengQianDodge') || {}).value) || 0);
        }
    },
    triggers: [
        {
            // 出招账本：一张技能卡发动并「实际改变了场上状态」后账本才广播；普攻不广播；
            //   一次发动只广播一次（冷谦只咬 1 口）；被霸体/免疫全挡、骰子没中 ⇒ 账本为空 ⇒ 不咬。
            when: SIGNAL_TYPES.ABILITY_EXECUTED,
            priority: L.ABILITY_EXECUTED.LENG_QIAN_COUNTER,
            reactive: true,
            handler(ctx, data) {
                const self = ctx.holder;
                if (!self || !self.alive) return;
                if (isPendingDeath(self)) { if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[拦] pendingDeath ${self.name} skillKey=${data && data.abilityId}`); return; }
                const unit = data && data.unit;   // 施法者（出招账本的持有者）
                if (!unit || unit.uid === self.uid || !unit.alive) return;   // 排除自己
                const sameSide = (ctx && ctx.A && ctx.B)
                    ? (teamOf(unit, ctx.A, ctx.B) === teamOf(self, ctx.A, ctx.B))
                    : (unit.camp === self.camp);
                if (sameSide) return;   // 只咬敌方施法者
                const LENG_QIAN = requireSkillParams(ctx.owner, 'lengMianHanTie');
                const biteRate = LENG_QIAN.biteRate;
                const growPicks = LENG_QIAN.growPicks;
                if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[咬] ${self.name} skillKey=${data && data.abilityId} unit=${data && data.unitName}`);
                const dmg = Math.floor((unit.maxHp || 0) * biteRate);
                if (dmg <= 0) { if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[零] ${unit.name} skillKey=${data && data.abilityId}`); return; }
                const before = Math.round(unit.hp);
                applyStatChange(unit, 'hp', -dmg, self, '冷面寒铁反噬', true, true, false, false, DAMAGE_TYPES.TRUE);
                emitHpChange(unit);

                // 成长：每咬一次 4 选 2（攻+1 / 防+1 / 血上限+2.5 / 闪避+1%），抽两次、可重复，永久不封顶
                for (let k = 0; k < growPicks; k++) {
                    const roll = getBattleRng().nextInt(0, 3);
                    if (roll === 0) {
                        addMod(self, 'atk', { source: '冷面寒铁', value: LENG_QIAN.growAtk, ttl: 'permanent', group: 'lengQianGrow', op: 'add', kind: 'growth' });
                    } else if (roll === 1) {
                        addMod(self, 'def', { source: '冷面寒铁', value: LENG_QIAN.growDef, ttl: 'permanent', group: 'lengQianGrow', op: 'add', kind: 'growth' });
                    } else if (roll === 2) {
                        addMod(self, 'maxHp', { source: '冷面寒铁', value: LENG_QIAN.growHp, ttl: 'permanent', group: 'lengQianGrow', op: 'add', kind: 'growth' });
                        refreshMaxHp(self, null, '冷面寒铁');
                    } else {
                        const lqDodge = ((getEffectInstance(self, 'lengQianDodge') || {}).value || 0) + LENG_QIAN.growDodge;
                        if (getEffectInstance(self, 'lengQianDodge')) updateEffectInstance(self, 'lengQianDodge', { value: lqDodge });
                        else addEffectInstance(self, 'lengQianDodge', { owner: self.name, label: '冷面寒铁闪避成长', value: lqDodge, rounds: 0 });
                    }
                }
                emitHpChange(self);

                pushSkillAnnounce(data.log, self, '冷面寒铁',
                    `💢 冷谦反噬：${unit.name} 施展技能遭咬 ${dmg} 点（${before} → ${Math.round(unit.hp)}）`,
                    { floatText: `💢-${dmg}`, floatUid: unit.uid });
            }
        }
    ]
});

// ═══════════════════════════════════════════════════════════
// 胡青牛：见死不救（保持原机制安装路径）
// ═══════════════════════════════════════════════════════════
// 2026-12-29 线A-6：胡青牛·见死不救由 type handler 迁移为 core/247 真技能卡（mechanicType 接管 HU_QING_NIU_FIELD）
//   全场减疗光环 + 阵亡限时护盾两触发器逐条等价；ctx.holder 认主，多实例各自挂光环/各自结算。
function huQingNiuHang(self, ctx, data) {
    if (!self) return;
    const all = [...(ctx.A || []), ...(ctx.B || [])];
    for (const u of all) {
        if (!u || !u.state) continue;
        const should = !!(self.alive && u.alive);
        const has = !!getEffectInstance(u, 'huQingNiuField');
        if (should && !has) addEffectInstance(u, 'huQingNiuField', { owner: self.name, label: '见死不救', rounds: 0 });
        else if (!should && has) removeEffectInstance(u, 'huQingNiuField');
    }
    if (!self.alive) return;
    if (!hasEffectInstance(self, 'huQingNiuAnnounced')) {
        addEffectInstance(self, 'huQingNiuAnnounced', { owner: self.name, label: '胡青牛坐诊已公告', rounds: 0 });
        pushSkillAnnounce(data && data.log, self, '见死不救',
            '💊 胡青牛坐诊：全场治疗效果 -33%', { floatText: '💊', floatUid: self.uid, needsSeparator: true });
    }
}

function huQingNiuShield(self, ctx, data) {
    if (!self || !self.alive) return;
    const HP = requireSkillParams(ctx.card.owner, 'jianSiBuJiu');
    const selfTeam = teamOf(self, ctx.A, ctx.B);
    const dead = (data && data.deadUnits) || [];
    const targets = (selfTeam || []).filter(u => u && u.alive);
    if (!dead.length || !targets.length) return;
    const grantLines = [];
    const perUid = new Map();
    for (const d of dead) {
        const amt = Math.floor((d.maxHp || 0) * HP.shieldRate);
        if (amt <= 0) continue;
        for (const u of targets) {
            grantTimedShield(u, amt, HP.shieldRounds);
            perUid.set(u.uid, (perUid.get(u.uid) || 0) + amt);
        }
        grantLines.push(`${d.name} 阵亡 → ${targets.map(u => `${u.name} +${amt}`).join('、')}`);
    }
    if (!grantLines.length) return;
    pushSkillAnnounce(data.log, self, '见死不救',
        `🛡️ 见死不救：明教全体获得限时护盾（${HP.shieldRounds} 回合）｜${grantLines.join('；')}`,
        { floatText: '🛡️', floatUid: self.uid, needsSeparator: true });
    for (const u of targets) {
        const gain = perUid.get(u.uid) || 0;
        if (gain > 0) pushSkillAnnounce(data.log, self, '见死不救', '', { line: false, floatText: `+${gain}`, floatUid: u.uid, floatSmall: true });
    }
}

const HU_QING_NIU_META = MECHANIC_META[MECHANIC_TYPES.HU_QING_NIU_FIELD];
registerAbilityCard({
    id: 'huQingNiu.jianSiBuJiu',
    owner: '胡青牛',
    label: '见死不救',
    mechanicType: [MECHANIC_TYPES.HU_QING_NIU_FIELD],
    onInstall(ctx) {
        huQingNiuHang(ctx.holder, ctx, null);
    },
    triggers: [
        {
            when: SIGNAL_TYPES[HU_QING_NIU_META.signalKeys[0]],
            priority: HU_QING_NIU_META.priority[0],
            handler(ctx, data) { huQingNiuHang(ctx.holder, ctx, data); }
        },
        {
            when: SIGNAL_TYPES[HU_QING_NIU_META.signalKeys[1]],
            priority: HU_QING_NIU_META.priority[1],
            handler(ctx, data) { huQingNiuShield(ctx.holder, ctx, data); }
        }
    ]
});

// 范遥·毁容潜伏：每因潜伏跳过一次行动，有 lurkAtkChance 概率永久攻击 +lurkAtkPerSkip（2026-12-29 口径；core/209 只发通用跳过钩子）
registerActionSkipHook(ACTION_GATE_CODES.LURKING, (unit) => {
    if (!unit || !unit.alive || !unit.state || isActed(unit)) return;
    const params = getSkillParams('范遥', 'huiRongQianFu') || {};
    const lurkGain = params.lurkAtkPerSkip || 0;
    if (!(lurkGain > 0)) return;
    const lurkChance = params.lurkAtkChance == null ? 0.5 : params.lurkAtkChance;
    if (lurkChance < 1 && getBattleRng().next() >= lurkChance) return;
    addMod(unit, 'atk', { source: '毁容潜伏', value: lurkGain, ttl: 'permanent', op: 'add', group: 'fanYaoLurkGrow', kind: 'growth' });
    emitHpChange(unit);
});
// P0 第四批 / 第十七批：潜伏行动门禁与见死不救减疗由本模块经 219 接管，core 不点名具体效果实例
registerActionGateProvider('fanYaoLurkGate', (unit) => {
    const inst = getEffectInstance(unit, 'fanYaoLurk');
    if (inst && !inst.revealed) return { code: ACTION_GATE_CODES.LURKING, label: '潜伏' };
    return null;
});
registerHealFieldReduceProvider('huQingNiuFieldReduce', (unit) => !!getEffectInstance(unit, 'huQingNiuField'));
registerHealFieldReasonProvider('huQingNiuFieldReason', (unit) => getEffectInstance(unit, 'huQingNiuField') ? '见死不救（回复-33%）' : null);
