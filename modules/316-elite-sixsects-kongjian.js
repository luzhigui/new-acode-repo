// modules/316-elite-sixsects-kongjian.js — 少林精英「空见」：金刚不坏 / 逗你玩
// 预估字节数：约 14 KB
// V1.3.2 | 2026-12-29 金刚不坏护罩（原 _immuneShield）迁入 core/248 效果实例 kongJianShield
// V1.3.1 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.3.1（本轮核心改动为架构迁移/拆分收口）
// V1.3.0 | 2026-12-25 技能交互骨架第 2 期：由回合组件改写为技能卡 kongJian.jinGangBuHuai（owner 空见）
//   · 开局挂护罩 / 首次受伤 / 友方阵亡 / 大成续杯 / 渡人渡己 全部是这张卡的触发器与 onInstall；
//   · 挂护罩这个「实际改变状态」的动作由账本记账（writeState / addMod 自动记）→ 统一广播 ABILITY_EXECUTED；
//   · 外部伤害不再由空见手动喊信号。旧 createKongJianComponent 保留为空工厂（兼容旧引用）。
import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { getBattleRng, addMod, refreshMaxHp, emitHpChange } from '../core/214-battle-shared.js';
import { SIGNAL_TYPES, BUFF_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { pushSkillAnnounce, requireSkillParams, requireField } from './305-elite-helpers.js';
import { teamOf, enemyTeamOf } from '../core/203-battle-utils.js';
import { registerAbilityCard, writeState } from '../core/247-ability-context.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
import { registerImmuneShieldConsumeHook } from '../core/219-mechanic-registry.js';
export const VER = 'modules/316-elite-sixsects-kongjian.js V1.3.3';
// V1.3.3 | 2027-01-01 P0 第四批：攻击保底/溅射护罩消费改由本模块经 219 钩子接管，core 不点名 kongJianShield

// 触发监听排在常规 afterDamage 之后（吸血/嗜血/乘风等在 20~35），保证溅射受伤也记进待发队列
const TRIGGER_PRIORITY = 55;
// 待发队列的发送时机：AFTER_ATTACK（整组攻击结算完毕）
const FLUSH_PRIORITY = 60;
// 护罩消费：BEFORE_DAMAGE_APPLY 里排在飞天（SPIDER_IMMUNE=100）之后，飞天接管时不消耗护罩
const CONSUME_PRIORITY = 110;

const CARD_ID = 'kongJian.jinGangBuHuai';
const ARMOR = '金刚不坏';
const SELF_SECT = { name: '空见', skill: 'jinGangBuHuai' };

const freshKjFlags = () => ({ opening: false, allyHurt: false, allyDead: false, selfHurt: false, selfLow: false });
function ensureKjLedger(kj, reset = false) {
    const cur = getEffectInstance(kj, 'kongJianLedger');
    if (cur && !reset) return cur;
    addEffectInstance(kj, 'kongJianLedger', { owner: kj.name, label: '金刚不坏账本', used: 0, pending: 0, flags: freshKjFlags(), upgraded: false, salvationSnapshot: null });
    return getEffectInstance(kj, 'kongJianLedger');
}
const kjUsed = (kj) => ensureKjLedger(kj).used || 0;

function paramsOf(ctx) {
    const skill = requireSkillParams(SELF_SECT.name, SELF_SECT.skill);
    return {
        maxUses: requireField(skill, 'maxUses', '空见.jinGangBuHuai'),
        lowThreshold: requireField(skill, 'lowHpThreshold', '空见.jinGangBuHuai')
    };
}

// 施加一个护罩：候选 = 本队存活且无护罩；空见阵亡时不含自己
function grantOneShield(ctx, outLog, tag) {
    const kj = ctx.holder;
    const myTeam = teamOf(kj, ctx.A, ctx.B);
    const candidates = myTeam.filter(u => u.alive && !getEffectInstance(u, 'kongJianShield'));
    if (candidates.length === 0) return false;
    const rng = getBattleRng();
    const pick = candidates[rng.nextInt(0, candidates.length - 1)];
    addEffectInstance(pick, 'kongJianShield', { owner: kj.name, label: '金刚不坏护罩', sourceUid: kj.uid, sourceName: kj.name, rounds: 0 });
    emitHpChange(pick, { _effects: pick.state._effects });
    updateEffectInstance(kj, 'kongJianLedger', { used: kjUsed(kj) + 1 });
    if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[发] kongJianShield ${kj.name} → ${pick.name} (used=${kjUsed(kj)})`);
    // 金钟罩反馈：每次成功加持，空见自身防御永久 +1（2026-11-19 用户拍板）
    addMod(kj, 'def', { source: ARMOR, value: 1, op: 'add', ttl: 'permanent', group: 'jinGangBuHuai', kind: 'mechanic' });
    if (outLog) {
        const maxUses = paramsOf(ctx).maxUses;
        const nth = ensureKjLedger(kj).upgraded ? '' : `（第 ${kjUsed(kj)}/${maxUses} 次）`;
        pushSkillAnnounce(outLog, kj, ARMOR, `🛡️ 金刚不坏：${kj.name} 为 ${pick.name} 加持护罩${nth}（${tag}），自身防御+1`, { floatText: '🛡️', floatUid: kj.uid, voiceCue: { name: '空见', event: 'shield' } });
    }
    return true;
}

function checkUpgrade(ctx, outLog) {
    const kj = ctx.holder;
    if (ensureKjLedger(kj).upgraded) return;
    const maxUses = paramsOf(ctx).maxUses;
    if (kjUsed(kj) < maxUses) return;
    updateEffectInstance(kj, 'kongJianLedger', { upgraded: true });
    if (outLog) {
        pushSkillAnnounce(outLog, kj, '逗你玩', `🎭 逗你玩！${kj.name} 金刚不坏神功大成——「只能用五次」是逗你玩的，此后每回合自动加持护罩`, { voiceCue: { name: '空见', event: 'trick' } });
    }
}

// 触发一个条件：只入待发队列（已升级 / 已触发过 / 次数用尽 直接返回）；纯记账，不算「效果落地」
function trigger(ctx, flagKey, outLog, reason) {
    const kj = ctx.holder;
    const maxUses = paramsOf(ctx).maxUses;
    if (ensureKjLedger(kj).upgraded) return;
    const kjL0 = ensureKjLedger(kj);
    if ((kjL0.used || 0) + (kjL0.pending || 0) >= maxUses) return;
    const kjFlags = kjL0.flags || freshKjFlags();
    if (kjFlags[flagKey]) return;
    updateEffectInstance(kj, 'kongJianLedger', { flags: Object.assign({}, kjFlags, { [flagKey]: true }) });
    updateEffectInstance(kj, 'kongJianLedger', { pending: (ensureKjLedger(kj).pending || 0) + 1 });
    if (outLog) {
        pushSkillAnnounce(outLog, kj, ARMOR, `🛡️ ${reason}：金刚不坏神功发动`, { line: false, floatText: '🔔', floatUid: kj.uid });
    }
}

function onHurt(ctx, outLog, target, dmg, tag) {
    const kj = ctx.holder;
    const myTeam = teamOf(kj, ctx.A, ctx.B);
    if (!target || !myTeam.includes(target)) return;
    if (!dmg || dmg <= 0) return;
    const lowThreshold = paramsOf(ctx).lowThreshold;
    if (target.uid === kj.uid) {
        trigger(ctx, 'selfHurt', outLog, `${kj.name} 首次受伤${tag}`);
        if (kj.alive && kj.hp < kj.maxHp * lowThreshold) {
            trigger(ctx, 'selfLow', outLog, `${kj.name} 生命降至 ${Math.round(kj.hp / kj.maxHp * 100)}%${tag}`);
        }
    } else {
        trigger(ctx, 'allyHurt', outLog, `${target.name} 首次受伤${tag}`);
    }
}

registerAbilityCard({
    id: CARD_ID,
    owner: SELF_SECT.name,
    label: ARMOR,
    allowDead: true,   // 自己阵亡当刻仍要发出护罩（旧组件同样挂在 ON_UNIT_DEATH 上）
    onInstall(ctx) {
        const kj = ctx.holder;
        if (ctx.inst.stolen) {
            // 偷来的卡当回合是全新入口（只借一回合，不继承上次偷学的条件标记/次数）
            ensureKjLedger(kj, true);
        }
        const kjFlags = ensureKjLedger(kj).flags || freshKjFlags();
        // 条件0：开局（直接发出，此时没有攻击在跑）
        if (!kjFlags.opening) {
            updateEffectInstance(kj, 'kongJianLedger', { flags: Object.assign({}, kjFlags, { opening: true }) });
            grantOneShield(ctx, ctx.log, '开局');
        }
    },
    triggers: [
        // 条件1/2/4：友方受伤 / 自身首次受伤 / 自身血量≤阈值（被护罩挡掉的那一击走 IMMUNE 分支，天然不触发）
        {
            when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
            priority: TRIGGER_PRIORITY,
            handler(ctx, data) {
                if (!ctx.holder.alive) return;
                const settlement = readAttackSettlement(data, '316 空见首次受伤');
                onHurt(ctx, data.log, data.target, settlement.dmg, '');
            }
        },
        {
            when: SIGNAL_TYPES.SPLASH_DAMAGED,
            priority: 50,
            handler(ctx, data) {
                if (!ctx.holder.alive) return;
                onHurt(ctx, data.log, data.unit, data.dmg, '（溅射）');
            }
        },
        // 条件3：友方阵亡（含自己）
        {
            when: SIGNAL_TYPES.ON_UNIT_DEATH,
            priority: 30,
            handler(ctx, data) {
                const kj = ctx.holder;
                const kjL = ensureKjLedger(kj);
                if (!kjL.flags || kjL.flags.allyDead) return;
                const myTeam = teamOf(kj, ctx.A, ctx.B);
                const myDead = (data.deadUnits || []).filter(u => myTeam.includes(u));
                if (myDead.length === 0) return;
                updateEffectInstance(kj, 'kongJianLedger', { flags: Object.assign({}, kjL.flags, { allyDead: true }), pending: (kjL.pending || 0) + 1 });
                const selfDead = myDead.some(u => u.uid === kj.uid);
                if (selfDead) {
                    // 自己阵亡：立即发出（pending 没人处理）
                    while ((ensureKjLedger(kj).pending || 0) > 0) {
                        if (!grantOneShield(ctx, data.log, `${kj.name} 阵亡`)) break;
                        updateEffectInstance(kj, 'kongJianLedger', { pending: Math.max(0, (ensureKjLedger(kj).pending || 0) - 1) });
                    }
                    checkUpgrade(ctx, data.log);
                } else if (data.log) {
                    pushSkillAnnounce(data.log, kj, ARMOR, `🛡️ ${myDead.map(u => u.name).join('、')} 阵亡：金刚不坏神功发动`, { line: false, floatText: '🔔', floatUid: kj.uid });
                }
            }
        },
        // 待发队列：AFTER_ATTACK 统一发出
        {
            when: SIGNAL_TYPES.AFTER_ATTACK,
            priority: FLUSH_PRIORITY,
            handler(ctx, data) {
                const kj = ctx.holder;
                if ((ensureKjLedger(kj).pending || 0) <= 0) return;
                let sent = 0;
                while ((ensureKjLedger(kj).pending || 0) > 0) {
                    if (!grantOneShield(ctx, data.log, '触发')) break;
                    updateEffectInstance(kj, 'kongJianLedger', { pending: Math.max(0, (ensureKjLedger(kj).pending || 0) - 1) });
                    sent++;
                }
                updateEffectInstance(kj, 'kongJianLedger', { pending: 0 });   // 候选为空：本次作废，不跨轮保留
                if (sent > 0) checkUpgrade(ctx, data.log);
            }
        },
        // 升级后：每回合开始自动施加
        {
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: 25,
            handler(ctx, data) {
                const kj = ctx.holder;
                if (!kj.alive) return;
                if (!ensureKjLedger(kj).upgraded) return;
                grantOneShield(ctx, data.log, '大成');
            }
        },
        // 渡人渡己（空见专属海克斯，2026-12-07）：选到那回合补齐护罩 + 即时加成；此后每回合叠加。
        //   优先级 26（紧跟 25 的「大成」自动护罩之后）。
        {
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: 26,
            handler(ctx, data) {
                const kj = ctx.holder;
                if (!kj.alive) return;
                const maxUses = paramsOf(ctx).maxUses;
                const team = teamOf(kj, data.A, data.B);
                if (!team || !(team._activeBuffs || []).some(b => b.key === BUFF_TYPES.KONG_JIAN_SALVATION)) return;
                const foeTeam = enemyTeamOf(kj, data.A, data.B);

                // ① 选到那一回合：一次性（补齐护罩 + 即时加成 + 锁存快照），本回合不叠加
                if (!ensureKjLedger(kj).salvationSnapshot) {
                    // 2026-12-15 老板口径：已发护罩总数只按前 5 次计——逗你玩大成后自动续杯灌的计数不算
                    const usesAtPick = Math.min(kjUsed(kj), maxUses);
                    updateEffectInstance(kj, 'kongJianLedger', { salvationSnapshot: { uses: usesAtPick } });
                    let filled = 0;
                    while (kjUsed(kj) < maxUses) {
                        if (!grantOneShield(ctx, data.log, '渡人渡己补齐')) break;
                        filled++;
                    }
                    if (filled > 0) checkUpgrade(ctx, data.log);
                    const defBonus = usesAtPick * 5;
                    const hpBonus = Math.round(usesAtPick * 5 * 2.5);
                    if (defBonus > 0) addMod(kj, 'def', { source: '渡人渡己', value: defBonus, op: 'add', ttl: 'permanent', group: 'kongJianSalvation', kind: 'growth' });
                    if (hpBonus > 0) {
                        addMod(kj, 'maxHp', { source: '渡人渡己', value: hpBonus, op: 'add', ttl: 'permanent', group: 'kongJianSalvation', kind: 'growth' });
                        refreshMaxHp(kj, null, '渡人渡己');
                    }
                    emitHpChange(kj);
                    if (data.log) pushSkillAnnounce(data.log, kj, '渡人渡己', `🪷 渡人渡己：选到时已发 ${kjUsed(kj)} 次护罩（按前 ${maxUses} 次计）→ 防御+${defBonus}、生命上限+${hpBonus}，护罩补齐至 ${maxUses} 次`, { floatText: '🪷', floatUid: kj.uid });
                    return;
                }

                // ② 此后每回合叠加（不是刷新）
                const deadAllies = team.filter(u => !u.alive).length;
                const aliveAllies = team.filter(u => u.alive).length;
                const aliveFoes = (foeTeam || []).filter(u => u.alive).length;
                if (deadAllies > 0) addMod(kj, 'atk', { source: '渡人渡己', value: deadAllies * 2, op: 'add', ttl: 'permanent', group: 'kongJianSalvation', kind: 'growth' });
                if (aliveAllies > 0) addMod(kj, 'def', { source: '渡人渡己', value: aliveAllies, op: 'add', ttl: 'permanent', group: 'kongJianSalvation', kind: 'growth' });
                if (aliveFoes > 0) {
                    addMod(kj, 'maxHp', { source: '渡人渡己', value: aliveFoes * 5, op: 'add', ttl: 'permanent', group: 'kongJianSalvation', kind: 'growth' });
                    refreshMaxHp(kj, null, '渡人渡己');
                }
                emitHpChange(kj);
                if (data.log) pushSkillAnnounce(data.log, kj, '渡人渡己', `🪷 渡人渡己：阵亡队友 ${deadAllies}→攻击+${deadAllies * 2}，存活队友 ${aliveAllies}→防御+${aliveAllies}，存活敌人 ${aliveFoes}→生命上限+${aliveFoes * 5}`, { floatText: '🪷', floatUid: kj.uid });
            }
        },
        // 护罩消费：正规攻击（排在飞天之后；飞天接管时不消耗护罩）——纯防守消耗，不计新出招
        {
            when: SIGNAL_TYPES.BEFORE_DAMAGE_APPLY,
            priority: CONSUME_PRIORITY,
            reactive: true,
            handler(ctx, data) {
                const t = data.target;
                if (!t || !t.state || !getEffectInstance(t, 'kongJianShield')) return;
                if (Array.isArray(data.declarations) && data.declarations.some(d => d.immune)) return;
                if (!data.declarations) data.declarations = [];
                data.declarations.push({ immune: true, absorb: 'shield', reason: '🛡️ 金刚不坏：护罩挡下这一击' });
                removeEffectInstance(t, 'kongJianShield');
                emitHpChange(t, { _effects: t.state._effects });
            }
        }
    ]
});

// 兼容旧引用（core/208 注册入口已不再登记空见；本工厂保留为空壳）
export function createKongJianComponent() {
    return {
        name: '空见',
        register() {}
    };
}
// P0 第四批：引擎攻击保底与溅射的护罩消费改由本模块经 219 钩子接管，core 不点名 kongJianShield
registerImmuneShieldConsumeHook('kongJianShieldFallback', (target, ctx = {}) => {
    if (!target || !target.state) return null;
    const sh = getEffectInstance(target, 'kongJianShield');
    if (!sh) return null;
    if (ctx.phase === 'splash') {
        removeEffectInstance(target, 'kongJianShield');
        if (ctx.log) ctx.log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: {
            unitName: sh.sourceName || '金刚不坏', unitUid: sh.sourceUid || target.uid, camp: target.camp,
            skillName: '金刚不坏', note: `🛡️ 金刚不坏：${target.name} 的护罩挡下溅射`,
            shieldBreak: true, shieldTargetUid: target.uid
        } });
        return { intercepted: true };
    }
    removeEffectInstance(target, 'kongJianShield');
    return { immune: true, absorb: 'shield', reason: '🛡️ 金刚不坏：护罩挡下这一击' };
});
