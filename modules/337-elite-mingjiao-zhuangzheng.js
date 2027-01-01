import { setStateLinkAttack } from '../core/218-state-keys.js';
// modules/337-elite-mingjiao-zhuangzheng.js — 明教·天鹰教 庄铮「断锤三式」
// 预估字节数：约 21.5 KB
// V1.2.1 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.2.0 | 2026-12-25 技能交互骨架第 2 期：改写为技能卡 zhuangZheng.duanChui + 效果卡实例 duanChuiForm。
//   · 免疫/保命/反击/霸体/飞回回退 = 技能卡触发器；保命触发后留下的「断锤形态」= 单位身上的效果卡实例
//     （不只当回合有效：偷学过期也不影响已触发的形态继续每次出手 +N/+M、耗血）。
//   · 不再依赖 _duanChuiTriggered / _duanChuiN / _duanChuiM / A._duanChuiGrowFx；
//     _dmgCap / _duanChuiCountering / _duanChuiHalveCue 仍被核心与表现层读取，保留；_maxHpLock 已迁 duanChuiMaxHpLock 效果实例。
export const VER = 'modules/337-elite-mingjiao-zhuangzheng.js V1.2.2';
// V1.2.2 | 2027-01-01 第十七批：_maxHpLock 迁入 duanChuiMaxHpLock 效果实例（value），读写全链路改读实例

import { processUnitAttack } from '../core/209-battle-attack.js';
import { EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, SKILL_CUE_KINDS, STATE_CHANGE_TYPES, DAMAGE_TYPES, ROLE_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { applyLastStandBonus } from './355-team-hex-bonuses.js';
import { hasBuff, teamOf, enemyTeamOf } from '../core/203-battle-utils.js';
import { isCCImmune, isActed, setActed, setStunnedFlag, isPendingDeath } from '../core/218-state-keys.js';
import { applyStatChange, addMod, getStat, refreshMaxHp } from '../core/214-battle-shared.js';
import { getRoleBonus } from '../core/202-unit.js';
import { canBeTargeted } from '../core/203-battle-utils.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
import { registerEffectBehavior, getEffectInstance, addEffectInstance, updateEffectInstance, ensureEffectMounted } from '../core/248-effect-instances.js';
import { registerMaxHpBaseLockProvider } from '../core/219-mechanic-registry.js';

import { pushSkillAnnounce, pushGroupTailAnnounce, requireSkillParams, emitHpChange } from './305-elite-helpers.js';
import { fmtNum } from '../infra/102-core-utils.js';

const META = MECHANIC_META[MECHANIC_TYPES.DUAN_CHUI];
const FORM_KIND = 'duanChuiForm';

function paramsOf(owner) {
    const params = requireSkillParams(owner, 'duanChui');
    if (params.atkHalfRatio == null) throw new Error(`缺技能参数: ${owner}.duanChui.atkHalfRatio`);
    if (params.defHalfRatio == null) throw new Error(`缺技能参数: ${owner}.duanChui.defHalfRatio`);
    return params;
}

// 不死触发（普通伤害 / 白骨爪 / 斩杀三条管线共用）。调用前 self 必须仍存活、且尚未触发。
function triggerDuanChui(ctx, self) {
    const A = ctx.A, B = ctx.B;
    const selfTeam = teamOf(self, A, B);
    const params = paramsOf(ctx.owner);
    const keepHp = params.keepHp;
    const cap = params.cap;
    const selfCost = params.selfCost;
    // 2026-11-12 老板拍板：触发瞬间 maxHp 锁到 keepHp（8 点），面板显示 8/8，而不是 8/162。
    const lastStandPending = Array.isArray(selfTeam?._activeBuffs)
        && hasBuff(selfTeam._activeBuffs, BUFF_TYPES.LAST_STAND)
        && !(getEffectInstance(self, 'lastStand') || {}).triggered;
    const maxHpLockValue = lastStandPending ? keepHp + getRoleBonus(ROLE_TYPES.WARRIOR).maxHp : keepHp;
    if (getEffectInstance(self, 'duanChuiMaxHpLock')) updateEffectInstance(self, 'duanChuiMaxHpLock', { value: maxHpLockValue });
    else addEffectInstance(self, 'duanChuiMaxHpLock', { owner: self.name, label: '断锤三式·锁血', value: maxHpLockValue, rounds: 0 });
    refreshMaxHp(self, null, '断锤三式·锁血', { bypassHealGuard: true });   // 保命本体绕禁疗
    if (Math.abs(self.hp - keepHp) > 1e-6) applyStatChange(self, 'hp', keepHp - self.hp, null, '断锤保命', false, false);
    if (lastStandPending) {
        refreshMaxHp(self, null, '断锤·不死+背水', { bypassHealGuard: true });   // 保命本体绕禁疗
        applyLastStandBonus(self, selfTeam, selfTeam._activeBuffs, null, { force: true });
    }
    self.state._dmgCap = cap;
    Object.assign(self.state, {
        _ctrlImmune: true,
        _neverMiss: true,
        _ignoreDodge: true,
        _immuneExecute: true,
        _immunePoison: true
    });
    setStunnedFlag(self, false);
    // 触发瞬间攻击力真减半：N = 当前 getStat(atk) 的一半（不取整），写入 -N 使减半后恰为原值一半；
    //   此后每次出手 +N 递增（成长由效果卡实例 duanChuiForm 驱动）。
    const atkNow = getStat(self, 'atk');
    const n = atkNow * params.atkHalfRatio;
    if (n > 0) {
        addMod(self, 'atk', { source: '断锤三式·减半', value: -n, ttl: 'permanent', group: 'duanChuiHalve', op: 'add', kind: 'mechanic' });
    }
    const defNow = getStat(self, 'def');
    const m = defNow * params.defHalfRatio;
    if (m > 0) {
        addMod(self, 'def', { source: '断锤三式·减半', value: -m, ttl: 'permanent', group: 'duanChuiHalve', op: 'add', kind: 'mechanic' });
    }
    self.state._duanChuiHalveCue = (self.pos != null && n > 0)
        ? { kind: SKILL_CUE_KINDS.ATK_HALVE, unit: { uid: self.uid, camp: self.camp, pos: self.pos }, amount: n }
        : null;
    // 断锤形态 = 效果卡实例：即使下回合卡不在（偷学过期），形态也继续跑
    addEffectInstance(self, FORM_KIND, {
        owner: ctx.owner,
        label: '断锤三式',
        keepHp, cap, selfCost,
        n: n > 0 ? n : 0,
        m: m > 0 ? m : 0
    });
    ensureEffectMounted(self, FORM_KIND, A, B, ctx.log);
    return lastStandPending;
}


registerAbilityCard({
    id: 'zhuangZheng.duanChui',
    owner: '庄铮',
    label: '断锤三式',
    mechanicType: [MECHANIC_TYPES.DUAN_CHUI],
    onInstall(ctx) {
        const self = ctx.holder;
        // 2026-12-01 老板报：庄铮被战士斩杀时日志仍写「直接击杀/阵亡」、不死也没提示。
        //   断锤三式的斩杀免疫必须开场就挂；提前挂后 core/203 getExecuteBlockReason 直接拦下。
        self.state._immuneExecute = true;
    },
    triggers: [
        // ① 首击保命：先把血收到 keepHp，再挂 _dmgCap —— 顺序反了会把自己这一收截成只掉 cap 点。
        {
            when: SIGNAL_TYPES[META.signalKeys[0]],
            priority: META.priority[0],
            handler(ctx, data) {
                const self = ctx.holder;
                if (!data || data.target !== self || !self.alive) return;
                const params = paramsOf(ctx.owner);
                const form = getEffectInstance(self, FORM_KIND);
                if (form) {
                    // 自愈（2026-11-20）：形态在、单次上限丢了 → 补回 cap
                    if (!(self.state._dmgCap > 0)) self.state._dmgCap = params.cap;
                    return;
                }
                if (self.hp - data.dmg > 0) return;
                const lastStandCombo = triggerDuanChui(ctx, self);
                const keepHp = params.keepHp;
                data.declarations.push({ immune: true, absorb: 'immune', reason: lastStandCombo
                    ? `🔨 断锤三式：${self.name} 屹立不倒（背水一战同刀触发，血锁 ${fmtNum(keepHp)}+${fmtNum(getRoleBonus(ROLE_TYPES.WARRIOR).maxHp)}=${fmtNum(keepHp + getRoleBonus(ROLE_TYPES.WARRIOR).maxHp)}）`
                    : `🔨 断锤三式：${self.name} 屹立不倒` });
            }
        },
        // ①-白骨爪保命（2026-11-18 老板拍板）：白骨爪走 core/217 独立结算，不发 BEFORE_DAMAGE_APPLY
        {
            when: SIGNAL_TYPES[META.signalKeys[1]],
            priority: META.priority[1],
            handler(ctx, data) {
                const self = ctx.holder;
                if (!data || data.target !== self || !self.alive) return;
                const params = paramsOf(ctx.owner);
                if (getEffectInstance(self, FORM_KIND)) {
                    if (!(self.state._dmgCap > 0)) self.state._dmgCap = params.cap;   // 上限丢失自愈
                    return;
                }
                if (self.hp - data.dmg > 0) return;
                triggerDuanChui(ctx, self);
                data.reduce = Math.max(data.reduce || 0, data.dmg);
                self.state._duanChuiHalveCue = null;   // 白骨爪不经过 AFTER_ATTACK_IMMUNE，cue 不会被消费，清掉免得残留
            }
        },
        // ①-斩杀保命（2026-11-18 补）：战士斩杀走 EXECUTE→killUnit，不是一次伤害、不经 BEFORE_DAMAGE_APPLY
        {
            when: SIGNAL_TYPES[META.signalKeys[2]],
            priority: META.priority[2],
            handler(ctx, data) {
                const self = ctx.holder;
                if (!data || data.target !== self || !self.alive) return;
                if (getEffectInstance(self, FORM_KIND)) return;
                const keepHp = paramsOf(ctx.owner).keepHp;
                triggerDuanChui(ctx, self);
                self.state._duanChuiHalveCue = null;   // 同上：不走 AFTER_ATTACK_IMMUNE，cue 不会被消费
                data.cancelled = true;
                data.reason = `🔨 断锤三式：${self.name} 屹立不倒，保留 ${fmtNum((getEffectInstance(self, 'duanChuiMaxHpLock') || {}).value ?? keepHp)} 点生命（攻击减半）`;
            }
        },
        // ①-反击：只在免疫分支（保命那一下必然走这里），锁攻击者为目标直接出手一次
        {
            when: SIGNAL_TYPES[META.signalKeys[3]],
            priority: META.priority[3],
            handler(ctx, data) {
                const self = ctx.holder;
                if (!data || data.target !== self || !data.unit || data.unit.name === self.name) return;
                if (!getEffectInstance(self, FORM_KIND) || self.state._duanChuiCountering || !self.alive) return;
                const keepHp = paramsOf(ctx.owner).keepHp;
                const form = getEffectInstance(self, FORM_KIND);
                const halveCue = self.state._duanChuiHalveCue;
                self.state._duanChuiHalveCue = null;
                pushSkillAnnounce(data.log, self, '断锤三式', `${self.name} 锤裂人未倒——保留 ${fmtNum((getEffectInstance(self, 'duanChuiMaxHpLock') || {}).value ?? keepHp)} 点生命，攻击减半（N=${fmtNum(form.n || 0)}）！`, { cue: halveCue, voiceCue: { name: ctx.owner, event: 'undying' } });
                const attacker = data.unit;
                if (!attacker.alive || isPendingDeath(attacker)) return;
                if (!canBeTargeted(attacker)) return;
                const myTeam = teamOf(self, data.A, data.B);
                const foeTeam = enemyTeamOf(self, data.A, data.B);
                const actedBefore = isActed(self);
                self.state._duanChuiCountering = true;
                setStateLinkAttack(self, true);
                self.state._linkReason = 'counterAttack';
                setActed(self, false);   // 已行动过也要能反手（被动出手不消耗行动权）
                try {
                    // 按「谁打我反谁」口径：锁定池随攻击方阵营走（同阵营→己方队伍里找攻击方）
                    const counterPool = attacker.camp === self.camp ? myTeam : foeTeam;
                    const ok = processUnitAttack(self, myTeam, counterPool, data.log, data.A, data.B, data.state, null, attacker.uid);
                    if (!ok) {
                        console.warn('[337] 断锤反击未产出：',
                            'self.alive=' + self.alive, 'hp=' + self.hp,
                            '_pendingDeath=' + isPendingDeath(self),
                            'attacker=' + attacker.name, 'attacker.alive=' + attacker.alive,
                            'attacker._pendingDeath=' + isPendingDeath(attacker));
                    }
                } finally {
                    setStateLinkAttack(self, false);
                    self.state._linkReason = null;
                    self.state._duanChuiCountering = false;
                    setActed(self, actedBefore);
                }
            }
        },
        // 霸体免疫眩晕：任何路径设 _stunned（杨逍点穴 / 寒离飒撞边 / 惑心换位等）都即时清掉
        {
            when: SIGNAL_TYPES[META.signalKeys[5]],
            priority: META.priority[5],
            handler(ctx, data) {
                const self = ctx.holder;
                if (!data || data.unitUid !== self.uid) return;
                if (data.changeType !== STATE_CHANGE_TYPES.STUNNED) return;
                if (!isCCImmune(self)) return;
                setStunnedFlag(self, false);
                emitHpChange(self, { _stunned: false });
            }
        },
        // 姐姐附身飞回时血量回退：附身期间 refreshMaxHp「上限升则等量加血」绕过拒绝回血给了庄铮加血，
        //   飞回后按契约「超 keepHp 保留 keepHp，低于保留当前值」收口。
        {
            when: SIGNAL_TYPES[META.signalKeys[6]],
            priority: META.priority[6],
            handler(ctx, data) {
                const self = ctx.holder;
                if (!data || data.changeType !== STATE_CHANGE_TYPES.RETURNED) return;
                if (data.hostUid !== self.uid) return;
                const form = getEffectInstance(self, FORM_KIND);
                if (!form) return;
                const keepHp = form.keepHp;
                if (self.hp > keepHp) {
                    // ignoreCap=true：_dmgCap 会把负向 delta 夹到 -1；血量回退是形态收口、不是一次受伤，与 killUnit 同口径。
                    applyStatChange(self, 'hp', keepHp - self.hp, null, '蝶变飞回血量回退', false, false, true);
                    emitHpChange(self);
                }
            }
        }
    ]
});

// 效果卡实例行为：断锤形态「每次出手 +N/+M、扣 selfCost」（每回合重挂，不依赖当前技能持有者）
registerEffectBehavior(FORM_KIND, {
    mount(ctx) {
        const u = ctx.unit;
        ctx.register({
            when: SIGNAL_TYPES[META.signalKeys[4]],
            priority: META.priority[4],
            reactive: true,   // 常驻形态的被动成长，不算一次新出招
            key: `effect:${FORM_KIND}#grow@${u.uid}`,
            handler(c, data) {
                if (!data || data.unit !== u || !u.alive || !u.state) return;
                const form = getEffectInstance(u, FORM_KIND);
                if (!form) return;
                const n = form.n;
                const m = form.m;
                const selfCost = form.selfCost;
                if (n > 0) {
                    addMod(u, 'atk', { source: '断锤三式', value: n, ttl: 'permanent', group: 'duanChuiGrow', op: 'add', kind: 'growth' });
                }
                if (m > 0) {
                    addMod(u, 'def', { source: '断锤三式', value: m, ttl: 'permanent', group: 'duanChuiGrow', op: 'add', kind: 'growth' });
                }
                if (data.log && u.pos != null && (n > 0 || m > 0)) {
                    const parts = [];
                    if (n > 0) parts.push(`攻击 +${fmtNum(n)} → ${fmtNum(Math.floor(getStat(u, 'atk')))}`);
                    if (m > 0) parts.push(`防御 +${fmtNum(m)} → ${fmtNum(Math.floor(getStat(u, 'def')))}`);
                    const cue = n > 0
                        ? { kind: SKILL_CUE_KINDS.ATK_GROW, unit: { uid: u.uid, camp: u.camp, pos: u.pos }, amount: n }
                        : undefined;
                    pushGroupTailAnnounce(data.group, u, '断锤三式', `🔨 断锤三式：${u.name} ${parts.join('，')}`, cue ? { cue } : {}, data.log);
                }
                if (u.hp > 1) applyStatChange(u, 'hp', -selfCost, null, '断锤·耗血', false, false, false, false, DAMAGE_TYPES.SELF);
            }
        });
    }
});


// 第十七批：断锤锁血上限经 219 提供给 core/236，核心不点名 duanChuiMaxHpLock
registerMaxHpBaseLockProvider('duanChuiMaxHpLock', (unit) => {
    const inst = getEffectInstance(unit, 'duanChuiMaxHpLock');
    return inst && typeof inst.value === 'number' ? inst.value : null;
});
