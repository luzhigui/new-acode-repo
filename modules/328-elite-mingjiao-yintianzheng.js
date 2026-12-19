// modules/328-elite-mingjiao-yintianzheng.js — 明教精英「殷天正」：组件工厂（白眉鹰王·防战·反击三段）
// 预估字节数：约 8.7 KB（8863 字节）
export const VER = 'modules/328-elite-mingjiao-yintianzheng.js V1.3.2';

import { getBattleRng, addMod, refreshMaxHp } from '../core/214-battle-shared.js';
import { eventBus, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES } from '../infra/106-battle-enums.js';
import { pushInfo, pushSkillAnnounce, selfOrFindAlive, requireSkillParams } from './305-elite-helpers.js';
import { fmtNum } from '../infra/102-core-utils.js';
export function createYinTianZhengComponent() {
    return {
        name: '殷天正',
        register(eventBus, A, B, log, self) {
            // 不写死阵营：按身份标记在两侧找，殷天正换边也照样生效。
            // 多实例化（老板拍板「完全真技能」）：组件认 self=本实例单位；self 阵亡回退全场 find
            const yin = selfOrFindAlive(self, [...A, ...B], 'isYinTianZheng');
            if (!yin) return;

            const counter = requireSkillParams('殷天正', 'yingZhuaGong');
            const weiya = requireSkillParams('殷天正', 'yingWangWeiYa');
            const grow = requireSkillParams('殷天正', 'laoDangYiZhuang');

            // ② 鹰王威压（16→此处 18）：反击命中后削目标攻防（永久，跨回合延续）
            eventBus.on(SIGNAL_TYPES.HIT_CONFIRMED, L.HIT_CONFIRMED.YIN_PRESSURE, (data) => {
                if (data.unit !== yin || !yin.alive) return;
                // 护罩挡下仍触发（dmg=0 但打中成立），见 19 号文档 §4.2
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                // 收窄为「仅反击命中」（老板拍板）：靠 core/209 runExtraAttackRequests 执行期写在攻击者
                //   state 上的 _linkReason 识别本次出手是不是鹰爪功反击——普攻命中不再削人
                if (data.unit.state._linkReason !== 'counterAttack') return;
                const t = data.target;
                if (!t || !t.alive) return;
                addMod(t, 'atk', { source: '鹰王威压', value: -weiya.atkDown, op: 'add', ttl: 'permanent', group: 'yingWangWeiYa', kind: 'passive' });
                addMod(t, 'def', { source: '鹰王威压', value: -weiya.defDown, op: 'add', ttl: 'permanent', group: 'yingWangWeiYa' , kind: 'passive' });
                addMod(t, 'maxHp', { source: '鹰王威压', value: -weiya.maxHpDown, op: 'add', ttl: 'permanent', group: 'yingWangWeiYa' , kind: 'passive' });
                refreshMaxHp(t, yin, '鹰王威压');   // 降则等比缩当前血（core/214 口径），血上限真落地
                pushInfo(data, `<span class="gold">🦅 殷天正鹰王威压：${t.name} 攻 −${weiya.atkDown}、防 −${weiya.defDown}、血上限 −${weiya.maxHpDown}（永久累积）</span>`);
                // 头顶弹幕「第二段」：反击那一记已有 ⚔️反击！ 徽章（core/209 reason 链路），
                //   此处补「鹰王威压」飘字，让「先反击、命中后再压」两段式一眼可见。
                //   line:false —— 战报行已由上方 pushInfo 承担，此处只走头顶飘字不重复落行
                pushSkillAnnounce(data.log, yin, '鹰王威压', `📉 鹰王威压！${t.name} 攻 −${weiya.atkDown}·防 −${weiya.defDown}·血上限 −${weiya.maxHpDown}`,
                    { line: false, floatText: '📉鹰王威压！', floatUid: yin.uid });
            });

            // ① 鹰爪功反击：被攻击后 prob 概率反击攻击者，伤害×dmgRatio，可被闪避
            //   改「掷骰在此、出手推迟到 AFTER_ATTACK」：本击的主伤害此刻已落地，但同一击的后置连锁
            //   （周芷若白骨爪斩）在 AFTER_ATTACK 之后才落地；原先在 AFTER_DAMAGE_APPLIED 就 push 反击请求、由
            //   core/209 L295 执行完毕 → 他先反击、后死于爪链（「已经死了还能反击」）。现在只掷骰 + 暂存，
            //   由 YIN_COUNTER_FIRE 挂到 AFTER_ATTACK 的 extraRequests（core/209 L355 执行，晚于爪链落地），
            //   届时已死于本击连锁者被 runExtraAttackRequests 的 _pendingDeath 守卫拦掉；提示行同样推迟。
            eventBus.on(SIGNAL_TYPES.HIT_CONFIRMED, L.HIT_CONFIRMED.YIN_COUNTER, (data) => {
                if (data.target !== yin || !yin.alive) return;
                if (yin.state._pendingDeath) return;                 // 本击已把他打进待死，不再反击
                // 护罩挡下仍触发（dmg=0 但打中成立），见 19 号文档 §4.2
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                const attacker = data.unit;
                if (!attacker || !attacker.alive || attacker === yin) return;
                // 反击上限：每回合对同一施法者最多 2 次（_counterBySource 回合级清零）
                const cbs = yin.state._counterBySource || (yin.state._counterBySource = {});
                if ((cbs[attacker.uid] || 0) >= 2) return;
                const prob = Math.min(0.9, (counter.counterProb ?? 0) + (yin.state._counterProbBonus || 0));
                if (getBattleRng().next() >= prob) return;
                cbs[attacker.uid] = (cbs[attacker.uid] || 0) + 1;
                yin.state._yinCounterPending = {
                    attackerUid: attacker.uid,
                    attackerName: attacker.name,
                    dmgRatio: counter.dmgRatio,
                    actedSnapshot: yin.state._acted
                };
            });

            // ①续 鹰爪功反击出手：挂在 AFTER_ATTACK（priority 低于 CLAW 40，保住掷骰/结算相对顺序不变），
            //   把暂存的反击转成本次出手的额外攻击请求（core/209 L355 统一执行）
            eventBus.on(SIGNAL_TYPES.AFTER_ATTACK, L.AFTER_ATTACK.YIN_COUNTER_FIRE, (data) => {
                if (data.target !== yin) return;
                const pend = yin.state._yinCounterPending;
                if (!pend) return;
                yin.state._yinCounterPending = null;
                if (!data.extraRequests) data.extraRequests = [];
                data.extraRequests.push({
                    unit: yin,
                    targetUid: pend.attackerUid,
                    reason: 'counterAttack',
                    dmgRatio: pend.dmgRatio,
                    ignoreDodge: true,   // 鹰爪功反击必中（2026-11-19 用户拍板；core/209 额外请求通道原生支持）
                    actedMode: 'restore',
                    actedSnapshot: pend.actedSnapshot,
                    priority: 12,
                    infoText: `<span class="gold">🦅 殷天正鹰爪功反击 ${pend.attackerName}！（伤害×${pend.dmgRatio}）</span>`
                });
            });

            // ③ 老当益壮：反击命中后自身永久成长，反击概率累计（封顶由上面 prob 的 min 0.9 兜住）
            eventBus.on(SIGNAL_TYPES.HIT_CONFIRMED, L.HIT_CONFIRMED.YIN_GROW, (data) => {
                if (data.unit !== yin || !yin.alive) return;
                // 护罩挡下仍触发（dmg=0 但打中成立），见 19 号文档 §4.2
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                // 同②：仅反击命中才成长（普攻命中不再滚雪球）
                if (data.unit.state._linkReason !== 'counterAttack') return;
                addMod(yin, 'atk', { source: '老当益壮', value: grow.atkGain, op: 'add', ttl: 'permanent', group: 'laoDangYiZhuang', kind: 'growth' });
                addMod(yin, 'def', { source: '老当益壮', value: grow.defGain, op: 'add', ttl: 'permanent', group: 'laoDangYiZhuang' , kind: 'growth' });
                addMod(yin, 'maxHp', { source: '老当益壮', value: grow.maxHpGain, op: 'add', ttl: 'permanent', group: 'laoDangYiZhuang' , kind: 'growth' });
                refreshMaxHp(yin, yin, '老当益壮');   // 升则等量加当前血（与唐文亮冲刺加成同口径）
                yin.state._counterProbBonus = (yin.state._counterProbBonus || 0) + grow.probGain;
                pushInfo(data, `<span class="gold">💪 殷天正老当益壮：攻 +${fmtNum(grow.atkGain)}、防 +${fmtNum(grow.defGain)}、血上限 +${fmtNum(grow.maxHpGain)}、反击率 +${Math.round(grow.probGain * 100)}%</span>`);
            });
        }
    };
}