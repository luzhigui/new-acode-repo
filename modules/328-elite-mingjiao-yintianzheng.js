// modules/328-elite-mingjiao-yintianzheng.js — 明教精英「殷天正」：白眉鹰王·反击三段
// 预估字节数：约 8.8 KB
// V1.4.1 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V1.4.0 | 2026-12-25 技能交互骨架第 2 期：由回合组件改写为技能卡 yinTianZheng.yingZhuaGong（owner 殷天正）
//   · 鹰爪功反击掷骰 / 出手 / 鹰王威压 / 老当益壮 全部是这张卡的触发器（各持卡实例按 ctx.holder 守卫）；
//   · 威压施压与老当益壮成长走 addMod → 账本自动记账（冷谦据此咬）；掷骰未中或未出手 ⇒ 账本为空 ⇒ 不广播。
import { isActed, isPendingDeath } from '../core/218-state-keys.js';
import { getBattleRng, addMod, refreshMaxHp } from '../core/214-battle-shared.js';
import { EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES } from '../infra/106-battle-enums.js';
import { pushInfo, pushSkillAnnounce, requireSkillParams } from './305-elite-helpers.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
import { getEffectInstance, updateEffectInstance, addEffectInstance } from '../core/248-effect-instances.js';

export const VER = 'modules/328-elite-mingjiao-yintianzheng.js V1.4.1';

const CARD_ID = 'yinTianZheng.yingZhuaGong';

registerAbilityCard({
    id: CARD_ID,
    owner: '殷天正',
    label: '鹰爪功',
    triggers: [
        // ② 鹰王威压：反击命中后削目标攻防（永久，跨回合延续）；仅「反击命中」才触发（普攻命中不削人）
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.YIN_PRESSURE,
            handler(ctx, data) {
                const yin = ctx.holder;
                if (!data || data.unit !== yin || !yin.alive) return;
                if (data.unit.state._linkReason !== 'counterAttack') return;
                const t = data.target;
                if (!t || !t.alive) return;
                const weiya = requireSkillParams(ctx.owner, 'yingWangWeiYa');
                addMod(t, 'atk', { source: '鹰王威压', value: -weiya.atkDown, op: 'add', ttl: 'permanent', group: 'yingWangWeiYa', kind: 'passive' });
                addMod(t, 'def', { source: '鹰王威压', value: -weiya.defDown, op: 'add', ttl: 'permanent', group: 'yingWangWeiYa', kind: 'passive' });
                addMod(t, 'maxHp', { source: '鹰王威压', value: -weiya.maxHpDown, op: 'add', ttl: 'permanent', group: 'yingWangWeiYa', kind: 'passive' });
                refreshMaxHp(t, yin, '鹰王威压');   // 降则等比缩当前血（约定口径），血上限真落地
                pushInfo(data, `<span class="gold">🦅 殷天正鹰王威压：${t.name} 攻 −${weiya.atkDown}、防 −${weiya.defDown}、血上限 −${weiya.maxHpDown}（永久累积）</span>`);
                pushSkillAnnounce(data.log, yin, '鹰王威压', `📉 鹰王威压！${t.name} 攻 −${weiya.atkDown}·防 −${weiya.defDown}·血上限 −${weiya.maxHpDown}`,
                    { line: false, floatText: '📉鹰王威压！', floatUid: yin.uid, voiceCue: { name: '殷天正', event: 'counter' } });
            }
        },
        // ① 鹰爪功反击：被攻击后 prob 概率反击攻击者，伤害×dmgRatio，必中。
        //   掷骰在此、出手推迟到 AFTER_ATTACK（本击主伤害与白骨爪连锁都落地后再执行）
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.YIN_COUNTER,
            reactive: true,   // 掷骰/暂存出击请求只是记账，不算已生效的出招（真正改变状态的是后面的威压/成长两段）
            handler(ctx, data) {
                const yin = ctx.holder;
                if (!data || data.target !== yin || !yin.alive) return;
                if (isPendingDeath(yin)) return;                 // 本击已把他打进待死，不再反击
                const attacker = data.unit;
                if (!attacker || !attacker.alive || attacker === yin) return;
                const counter = requireSkillParams(ctx.owner, 'yingZhuaGong');
                // 反击不限每回合次数
                const prob = Math.min(0.9, (counter.counterProb ?? 0) + ((getEffectInstance(yin, 'yinCounterBonus') || {}).probBonus || 0));
                if (getBattleRng().next() >= prob) return;
                yin.state._yinCounterPending = {
                    attackerUid: attacker.uid,
                    attackerName: attacker.name,
                    dmgRatio: counter.dmgRatio,
                    actedSnapshot: isActed(yin)
                };
            }
        },
        // ①续 鹰爪功反击出手：挂在 AFTER_ATTACK，把暂存的反击转成本次出手的额外攻击请求
        {
            when: SIGNAL_TYPES.AFTER_ATTACK,
            priority: L.AFTER_ATTACK.YIN_COUNTER_FIRE,
            reactive: true,
            handler(ctx, data) {
                const yin = ctx.holder;
                if (!data || data.target !== yin) return;
                const pend = yin.state._yinCounterPending;
                if (!pend) return;
                yin.state._yinCounterPending = null;
                if (!data.extraRequests) data.extraRequests = [];
                data.extraRequests.push({
                    unit: yin,
                    targetUid: pend.attackerUid,
                    reason: 'counterAttack',
                    dmgRatio: pend.dmgRatio,
                    ignoreDodge: true,   // 鹰爪功反击必中（2026-11-19 用户拍板）
                    actedMode: 'restore',
                    actedSnapshot: pend.actedSnapshot,
                    priority: 12,
                    infoText: `<span class="gold">🦅 殷天正鹰爪功反击 ${pend.attackerName}！（伤害×${pend.dmgRatio}）</span>`
                });
            }
        },
        // ③ 老当益壮：反击命中后自身永久成长，反击概率累计（封顶 0.9 由上面 prob 的 min 兜住）
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.YIN_GROW,
            handler(ctx, data) {
                const yin = ctx.holder;
                if (!data || data.unit !== yin || !yin.alive) return;
                if (data.unit.state._linkReason !== 'counterAttack') return;
                const grow = requireSkillParams(ctx.owner, 'laoDangYiZhuang');
                addMod(yin, 'atk', { source: '老当益壮', value: grow.atkGain, op: 'add', ttl: 'permanent', group: 'laoDangYiZhuang', kind: 'growth' });
                addMod(yin, 'def', { source: '老当益壮', value: grow.defGain, op: 'add', ttl: 'permanent', group: 'laoDangYiZhuang', kind: 'growth' });
                addMod(yin, 'maxHp', { source: '老当益壮', value: grow.maxHpGain, op: 'add', ttl: 'permanent', group: 'laoDangYiZhuang', kind: 'growth' });
                refreshMaxHp(yin, yin, '老当益壮');   // 升则等量加当前血
                const yinBonus = ((getEffectInstance(yin, 'yinCounterBonus') || {}).probBonus || 0) + grow.probGain;
                if (getEffectInstance(yin, 'yinCounterBonus')) updateEffectInstance(yin, 'yinCounterBonus', { probBonus: yinBonus });
                else addEffectInstance(yin, 'yinCounterBonus', { owner: yin.name, label: '鹰爪功反击率成长', probBonus: yinBonus, rounds: 0 });
                pushInfo(data, `<span class="gold">💪 殷天正老当益壮：攻 +${fmtNum(grow.atkGain)}、防 +${fmtNum(grow.defGain)}、血上限 +${fmtNum(grow.maxHpGain)}、反击率 +${Math.round(grow.probGain * 100)}%</span>`);
            }
        }
    ]
});

// 兼容旧引用（core/208 注册入口已不再登记殷天正；本工厂保留为空壳）
export function createYinTianZhengComponent() {
    return {
        name: '殷天正',
        register() {}
    };
}