// modules/367-elite-sixsects-blaze-lion.js — 炎魔狮王 handler，从 modules/342 拆出
// 预估字节数：约 8.5 KB（约 8650 字节）
// V1.0.0 | 2026-12-24 从 modules/342-elite-sixsects-san-du.js 拆出
// V1.1.0 | 2026-12-27 新增炎魔狮王专属能量奥义「奥义·炎爆·过载」：满能额外轰一发 28 点炎爆，
//          不影响原有蓄力循环，轰完立刻蓄力（_blazeCharged=true），等于额外多打一下
// V1.2.0 | 2026-12-28 奥义·炎爆·过载的额外一发改为必中（普通回合两发炎爆仍可闪避）
import { setStunnedFlag } from '../core/218-state-keys.js';
export const VER = 'modules/367-elite-sixsects-blaze-lion.js V1.2.0';

import { registerSettlementHook } from '../infra/101-event-bus.js';
import { isSummonUnit, markSummon } from '../core/232-unit-kind.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, SKILL_CUE_KINDS } from '../infra/106-battle-enums.js';
import { applyStatChange, getBattleRng, recordCombatStat, emitHpChange } from '../core/214-battle-shared.js';
import { computeBuffStats } from '../core/204-buff-system.js';
import { computeDodgeChance } from '../core/213-battle-attack-edge.js';
import { pushSkillAnnounce } from './305-elite-helpers.js';
import { teamOf, teamOfDecl } from '../core/203-battle-utils.js';
import { registerEnergyUlt } from './373-energy-ult.js';

const BLAZE_BURST_DMG = 28;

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
    return true;
}

// ── 炎魔狮王：被金刚伏魔圈锁死 ──
// V2.1.0：免疫控制；双发炎爆——回合开始固定 28 点，轮到自己蓄力，回合收尾（ROUND_SETTLED）再打 28 点
export const blazeLionKingHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selves = (teamOfDecl(decl, A, B) || []).filter(u => u && u.alive && u.name === decl.name);
        if (selves.length === 0) return;
        // 同名多实例：每只炎魔狮王各自装炎爆/蓄力钩子
        for (const self of selves) {
        // 炎魔免疫控制（2026-11-22 老板口径）：眩晕/击退/换位一律不吃
        self.state._ctrlImmune = true;

        // 普通炎爆统一走模块级 fireBlazeBurst，保持原有 RNG / 演出 / 战报口径不变
        const fireBurst = (dmg, data, title, forceSeparator) => fireBlazeBurst(self, dmg, data, title, forceSeparator, A, B);

        const meta = MECHANIC_META[MECHANIC_TYPES.BLAZE_LION_KING];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],
            handler: (data) => {
                if (!self.alive) return;
                // 永久无法行动：_stunned 每回合被重置，这里每回合重新压上（跳过出手/行动）
                setStunnedFlag(self, true);
                self.state._blazeCharged = false;
                // 回合开始固定一发 28（V2.7.14 老板口径：18 取消，统一按 28 打）
                fireBurst(BLAZE_BURST_DMG, data, '炎爆', true);
            }
        });

        // 蓄力循环（V2.7.16 老板口径：炎魔狮王不挨打引爆）：
        //   回合开始固定一发 28 → 轮到自己行动时进入蓄力 → 回合收尾蓄力完成打一发 28。
        //   「被攻击立刻引爆」只属于魔化谢逊，炎魔不挂该钩子。
        function enterCharge(data, label) {
            if (self.state._blazeCharged) return;
            self.state._blazeCharged = true;
            pushSkillAnnounce(data && data.log, self, '蓄力',
                `🔥 ${label}烈焰凝聚，蓄力待发…`,
                { floatText: '🔥', floatUid: self.uid, needsSeparator: true });
        }
        function fireCharged(data, label) {
            if (!self.state._blazeCharged) return;
            self.state._blazeCharged = false;
            fireBurst(BLAZE_BURST_DMG, data, label);
        }

        // 「轮到自己」：炎魔被眩晕跳过，走的是 PASS 分支的 ON_UNIT_ACTED，这里只负责开始蓄力
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],
            handler: (data) => {
                if (!self.alive || !data || data.unit !== self) return;
                enterCharge(data, '炎魔狮王');
            }
        });

        // 回合收尾（所有单位行动完、回合结束结算前）：蓄着就炸出去
        //   ⚠️ 不能挂 ON_ROUND_END——那是每次出手后广播，会一回合打很多次。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[2]],
            priority: meta.priority[2],
            handler: (data) => {
                if (!self.alive) return;
                fireCharged(data, '炎爆');
            }
        });
        }
    }
};

// 专属能量奥义（2026-12-27 老板口径）：满 100 能量额外再轰一发 28 点炎爆，不影响原有蓄力循环；
// 轰完后立刻蓄力（_blazeCharged=true），回合收尾照常再炸一发，等于额外多打一下。
// 2026-12-28 老板口径：奥义额外这一发必中（普通回合炎爆仍可闪）。
registerEnergyUlt({
    key: 'blazeLion',
    name: '奥义·炎爆·过载',
    priority: 10,
    needsCtx: true,
    match: (u) => !!(u && u.name === '炎魔狮王'),
    cast: (unit, ctx, api) => {
        const fired = fireBlazeBurst(unit, BLAZE_BURST_DMG, ctx, '炎爆·过载', false, ctx && ctx.A, ctx && ctx.B, (victim) => {
            api.announce(`💥 能量过载：额外朝 ${victim.name} 必中轰出一发炎爆，并立刻蓄力`);
        }, true);
        if (!fired) return false;
        unit.state._blazeCharged = true;
        return true;
    }
});

