// modules/367-elite-sixsects-blaze-lion.js — 炎魔狮王 handler，从 modules/342 拆出
// 预估字节数：约 7.8 KB（约 8000 字节）
// V1.4.1 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V1.0.0 | 2026-12-24 从 modules/342-elite-sixsects-san-du.js 拆出
// V1.1.0 | 2026-12-27 新增炎魔狮王专属能量奥义「奥义·炎爆·过载」：满能额外轰一发 28 点炎爆，
//          不影响原有蓄力循环，轰完立刻蓄力（_blazeCharged=true），等于额外多打一下
// V1.5.1 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V1.5.0 | 2026-12-30 加回能速度（老板拍板「炎魔和魔化加一下回能速度」）：每次炎爆命中造成伤害回复 6 点能量，
//   两发/回合≈+12（此前只靠挨打 3~6/次，平均峰值仅 37/100）
// V1.4.0 | 2026-12-29 奥义·炎爆·过载加 drainOk：满能补放 drain 里用全场队伍兜底释放（此前不认 drain，等不到带 ctx 时机）
// V1.3.0 | 2026-12-29 线A-6：炎魔狮王由 type handler 迁移为 core/247 技能卡（BLAZE_LION_KING 由 mechanicType 接管）
// V1.2.0 | 2026-12-28 奥义·炎爆·过载的额外一发改为必中（普通回合两发炎爆仍可闪避）
import { setStunnedFlag } from '../core/218-state-keys.js';
export const VER = 'modules/367-elite-sixsects-blaze-lion.js V1.5.1';

import { isSummonUnit, markSummon } from '../core/232-unit-kind.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, SKILL_CUE_KINDS } from '../infra/106-battle-enums.js';
import { applyStatChange, getBattleRng, recordCombatStat, emitHpChange } from '../core/214-battle-shared.js';
import { computeBuffStats } from '../core/204-buff-system.js';
import { computeDodgeChance } from '../core/213-battle-attack-edge.js';
import { pushSkillAnnounce } from './305-elite-helpers.js';
import { teamOf } from '../core/203-battle-utils.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
import { registerEnergyUlt, grantEnergy } from './373-energy-ult.js';
import { hasEffectInstance, addEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';

const BLAZE_BURST_DMG = 28;
const BLAZE_BURST_ENERGY = 6;   // 2026-12-30 老板拍板：每次炎爆命中造成伤害回复 6 点能量（炎爆命中即回，被闪开不回）

// 炎爆统一出口：普通回合两发与能量奥义额外一发共用，保证选目标/闪避/演出/战报口径一致
// forceHit=true 时跳过闪避判定（奥义额外炎爆必中）
function fireBlazeBurst(self, dmg, data, title, forceSeparator, fallbackA, fallbackB, beforeEffect, forceHit) {
    if (!self || !self.alive) return false;
    const A = (data && data.A) || fallbackA;
    const B = (data && data.B) || fallbackB;
    const pool = (A || []).filter(u => u && u.alive && u.camp === CAMP_TYPES.ALLY && !isSummonUnit(u));
    if (pool.length === 0) return false;
    const victim = pool[getBattleRng().nextInt(0, pool.length - 1)];
    if (typeof beforeEffect === 'function') beforeEffect(victim);
    // 可被闪避：只判闪避率（规则型 + buff 闪避），不走进攻链 resolveAttackHit，
    // 因此不会触发闪避后的反伤/眩晕/追击（老板口径：可闪，但无闪避反击）。
    if (!forceHit) {
        const vSide = teamOf(victim, A, B);
        const dodgeStats = computeBuffStats(victim, (vSide && vSide._activeBuffs) || [], vSide);
        const dodgeRate = computeDodgeChance(victim, self, dodgeStats);
        if (dodgeRate > 0 && getBattleRng().nextInt(1, 100) <= Math.round(dodgeRate * 100)) {
            // 被闪开：与普通闪避同口径，计入闪避次数 + 闪避承伤（来袭 28 点真伤），只不触发闪避反击
            victim.dodgeCount++;
            emitHpChange(victim, { dodgeCount: victim.dodgeCount });
            recordCombatStat(self, victim, 'dodge', { rawAmount: dmg, actualAmount: 0 });
            pushSkillAnnounce(data && data.log, self, title,
                `炎魔狮王${title}轰向 ${victim.name}，被其身法闪开！`,
                {
                    floatText: '💨', floatUid: victim.uid,
                    needsSeparator: true,
                    separatorForce: forceSeparator || undefined,
                    voiceCue: { name: '炎魔狮王', event: 'burst' }
                });
            return true;
        }
    }
    applyStatChange(victim, 'hp', -dmg, self, `炎魔狮王·${title}`, true, false);
    pushSkillAnnounce(data && data.log, self, title,
        `炎魔狮王${title}轰向 ${victim.name}，造成 ${dmg} 点真实伤害！`,
        {
            cue: {
                kind: SKILL_CUE_KINDS.BLAZE_BURST,
                self: { uid: self.uid, camp: self.camp, pos: self.pos },
                target: { uid: victim.uid, camp: victim.camp, pos: victim.pos }
            },
            needsSeparator: true,
            floatText: `🔥-${dmg}`, floatUid: victim.uid,
            separatorForce: forceSeparator || undefined,
            voiceCue: { name: '炎魔狮王', event: 'burst' }
        });
    // 2026-12-30 加回能：炎爆命中造成伤害回 6 点能量（放在公告之后，避免回能满触发的奥义行插在炎爆行前面）
    grantEnergy(self, BLAZE_BURST_ENERGY, data);
    return true;
}

// ── 炎魔狮王：被金刚伏魔圈锁死 ──
// V2.1.0：免疫控制；双发炎爆——回合开始固定 28 点，轮到自己蓄力，回合收尾（ROUND_SETTLED）再打 28 点
// 2026-12-29 线A-6：炎魔狮王由 type handler 迁移为 core/247 技能卡（mechanicType 接管 BLAZE_LION_KING）
//   三触发器与原 handler 逐条等价：回合开始固定炎爆+眩晕 / 轮到自己蓄力 / 回合收尾蓄满发射；ctx.holder 认主。
const BLAZE_META = MECHANIC_META[MECHANIC_TYPES.BLAZE_LION_KING];
registerAbilityCard({
    id: 'blazeLionKing.jinGangLock',
    owner: '炎魔狮王',
    label: '炎魔狮王',
    mechanicType: [MECHANIC_TYPES.BLAZE_LION_KING],
    onInstall(ctx) {
        const self = ctx.holder;
        if (!self || !self.alive) return;
        self.state._ctrlImmune = true;
    },
    triggers: [
        {
            when: SIGNAL_TYPES[BLAZE_META.signalKeys[0]],
            priority: BLAZE_META.priority[0],
            handler(ctx, data) {
                const self = ctx.holder;
                if (!self || !self.alive) return;
                setStunnedFlag(self, true);
                removeEffectInstance(self, 'blazeCharged');
                fireBlazeBurst(self, BLAZE_BURST_DMG, data, '炎爆', true, ctx.A, ctx.B);
            }
        },
        {
            when: SIGNAL_TYPES[BLAZE_META.signalKeys[1]],
            priority: BLAZE_META.priority[1],
            handler(ctx, data) {
                const self = ctx.holder;
                if (!self || !self.alive || !data || data.unit !== self) return;
                if (hasEffectInstance(self, 'blazeCharged')) return;
                addEffectInstance(self, 'blazeCharged', { owner: self.name, label: '炎魔蓄力', rounds: 0 });
                pushSkillAnnounce(data.log || ctx.log, self, '蓄力',
                    `🔥 炎魔狮王烈焰凝聚，蓄力待发…`,
                    { floatText: '🔥', floatUid: self.uid, needsSeparator: true });
            }
        },
        {
            when: SIGNAL_TYPES[BLAZE_META.signalKeys[2]],
            priority: BLAZE_META.priority[2],
            handler(ctx, data) {
                const self = ctx.holder;
                if (!self || !self.alive) return;
                if (!hasEffectInstance(self, 'blazeCharged')) return;
                removeEffectInstance(self, 'blazeCharged');
                fireBlazeBurst(self, BLAZE_BURST_DMG, data, '炎爆', false, ctx.A, ctx.B);
            }
        }
    ]
});

// 专属能量奥义（2026-12-27 老板口径）：满 100 能量额外再轰一发 28 点炎爆，不影响原有蓄力循环；
// 轰完后立刻蓄力（_blazeCharged=true），回合收尾照常再炸一发，等于额外多打一下。
// 2026-12-28 老板口径：奥义额外这一发必中（普通回合炎爆仍可闪）。
registerEnergyUlt({
    key: 'blazeLion',
    name: '奥义·炎爆·过载',
    priority: 10,
    needsCtx: true,
    drainOk: true,
    match: (u) => !!(u && u.name === '炎魔狮王'),
    cast: (unit, ctx, api) => {
        const fired = fireBlazeBurst(unit, BLAZE_BURST_DMG, ctx, '炎爆·过载', false, ctx && ctx.A, ctx && ctx.B, (victim) => {
            api.announce(`💥 能量过载：额外朝 ${victim.name} 必中轰出一发炎爆，并立刻蓄力`);
        }, true);
        if (!fired) return false;
        addEffectInstance(unit, 'blazeCharged', { owner: unit.name, label: '炎魔蓄力', rounds: 0 });
        return true;
    }
});

