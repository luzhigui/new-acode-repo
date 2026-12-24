// modules/327-elite-mingjiao-yangxiao.js — 明教精英「杨逍」：组件工厂（弹指/选敌/先机）
// 预估字节数：约 13.7 KB（14002 字节）
export const VER = 'modules/327-elite-mingjiao-yangxiao.js V1.2.5';
import { CONFIG, getSkillParams } from '../core/201-config-5v5-test.js';
import { emitEvent, getBattleRng, getStat } from '../core/214-battle-shared.js';
import { eventBus, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { FACT_TYPES, UNIT_EVENT_TYPES, CAMP_TYPES, SIGNAL_TYPES, STATE_CHANGE_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { pushSkillAnnounce, selfOrFindAlive, requireSkillParams, emitHpChange } from './305-elite-helpers.js';
import { isCCImmune } from '../core/218-state-keys.js';
import { resolveTargetRelation, teamOf } from '../core/203-battle-utils.js';
export function createYangXiaoComponent() {
    return {
        name: '杨逍',
        register(eventBus, A, B, log, self) {
            // 不写死阵营：按身份标记在两侧找，杨逍换边也照样生效。
            // 多实例化（老板拍板「完全真技能」）：组件认 self=本实例单位；self 阵亡回退全场 find
            const yangxiao = selfOrFindAlive(self, [...A, ...B], 'isYangXiao');
            if (!yangxiao) return;
            // 多实例守卫：JIN_MAI 全局递减（扫全场单位的点穴状态）只由「场上第一个存活杨逍」实例挂载，
            //   双杨逍都挂会每回合减两遍（_dianXueCd 直接清空、_jinMai rounds 双倍递减）
            const sameYang = [...A, ...B].filter(o => o.alive && o.isYangXiao).sort((a, b) => (a.pos - b.pos) || (a.uid < b.uid ? -1 : 1));
            const isPrimary = sameYang.length > 0 && sameYang[0].uid === yangxiao.uid;

            // 自带选敌（鹰眼分层：未行动优先）凌驾于癫之上（2026-11-25 老板）：
            //   癫照样能传染、必中照旧，但目标按杨逍自己的机制选，不被随机覆盖。
            yangxiao.state._ownTargetRule = true;

            const dian = requireSkillParams('杨逍', 'dianXueShenTong');
            const jie = requireSkillParams('杨逍', 'dianXueJieMai');
            const xian = getSkillParams('杨逍', 'xianJi') || { jumpProb: 0 };

            // ④ 先机：队友拟出手前（他自己还没出手时）各掷一次 jumpProb——
            //    命中即声明 declaration.jumpConsume=true：他插到本步队首先出手，本该先手的队友只是顺延
            //    （行动权不丢，下轮本队轮到时照常出手）；他一旦出过手就不再是候选 → 停止掷骰；
            //    他若已站在队友最前（无人可抢）则无从插队，不掷骰。
            eventBus.on(SIGNAL_TYPES.BEFORE_ACTION_SELECT, L.BEFORE_ACTION.YANGXIAO_JUMP, (data) => {
                const u = data.unit;
                if (!u || !u.isYangXiao || !u.alive || u.state._acted) return;
                if (u.uid !== yangxiao.uid) return;   // 多实例守卫：各实例只响应自己的单位，防双杨逍对同一出手掷两次骰（RNG 偏移）
                const ahead = (data.allySide || []).filter(m => m !== u && m.alive && !m.state._acted && m.pos < u.pos).sort((a, b) => a.pos - b.pos);
                if (ahead.length === 0) return;
                if (getBattleRng().next() >= (xian.jumpProb || 0)) return;
                data.declaration.jumpConsume = true;
                // 插队公告暂存到 state，由 core/209 buildAttackGroup 之后 unshift 到本击攻击组开头（跟本击一起播）。
                //   旧路径在攻击组外直接 log.push：报幕卡在「上一击尾巴」与「本击分隔符」之间，读起来像上一击触发的先机。
                u.state._pendingAnnounce = { skillName: '先机', note: `👟 ${u.name}·先机：抢先出手（${ahead[0].name} 顺延，行动权不丢）`, extra: { floatText: '👟', floatUid: u.uid, voiceCue: { name: '杨逍', event: 'xianji' } } };
            });

            // ① 命中后点穴/截脉判定（V1.2.0 老板拍板拆两骰）：点穴 dian.prob（60%）→ 眩晕+冷却；
            //    截脉 jie.prob（80%）→ 禁疗，与点穴成败无关；冷却中两者一起被挡（沿用「穴道还麻着」动静）。
            eventBus.on(SIGNAL_TYPES.HIT_CONFIRMED, L.HIT_CONFIRMED.DIAN_XUE, (data) => {
                const unit = data.unit;
                if (!unit || !unit.isYangXiao || !unit.alive) return;
                if (unit.uid !== yangxiao.uid) return;   // 多实例守卫：防双杨逍对同一次命中双掷骰/双点穴
                const target = data.target;
                if (!target || !target.alive) return;
                // 护罩挡下仍触发（dmg=0 但打中成立），见 19 号文档 §4.2
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                if (target.state._dianXueCd > 0) {                // 冷却中：cdRounds 回合内不再被点（老板拍板：失败也要有动静）
                    if (data.log) pushSkillAnnounce(data.log, unit, '弹指神通', `👆 ${unit.name} 弹指神通：${target.name} 穴道还麻着（冷却 ${target.state._dianXueCd} 回合），本次未发动`);
                    return;
                }
                const dianHit = getBattleRng().next() < dian.prob;
                const jieHit = getBattleRng().next() < (jie.prob != null ? jie.prob : 1);
                const reducePct = Math.round((1 - CONFIG.HEAL_REDUCE_MULT) * 100);   // 禁疗比例统一读公共常量（=33%）
                // 霸体（寒离飒等）免疫一切控制：点穴不中、截脉也不挂。
                //   2026-12-15 老板口径：原实现只拦点穴、截脉照挂——寒离飒照样被抑疗 -33%，与「免疫一切控制」冲突。
                if (isCCImmune(target)) {
                    if (dianHit && data.log) pushSkillAnnounce(data.log, unit, '弹指神通', `🛡️ ${target.name} 霸体护身，点穴无效`, { floatText: '🛡️', floatUid: target.uid });
                    if (jieHit && data.log) pushSkillAnnounce(data.log, unit, '弹指神通', `🛡️ ${target.name} 霸体护身，截脉无效`, { floatText: '🛡️', floatUid: target.uid });
                    if (dianHit || jieHit) return;
                }
                if (dianHit) {
                    Object.assign(target.state, { _stunned: true, _dianXueCd: dian.cdRounds });
                    emitHpChange(target, { _stunned: true });
                    emitStateChange(target, STATE_CHANGE_TYPES.STUNNED, {}, data.log);
                }
                if (jieHit) {
                    // OBJECT 字段在 state 拷贝里是浅拷贝，必须整对象换新，避免就地改漏到 UI 镜像
                    target.state._jinMai = { rounds: jie.rounds, ratio: CONFIG.HEAL_REDUCE_MULT };
                    emitHpChange(target, { _jinMai: target.state._jinMai });
                }
                if (!data.log) return;
                if (dianHit && jieHit) pushSkillAnnounce(data.log, unit, '弹指神通', `😵 ${unit.name} 弹指神通：点中 ${target.name} 穴道，本回合无法行动，并禁疗 ${jie.rounds} 回合（治疗/吸血回复减少 ${reducePct}%）`, { floatText: '😵', floatUid: target.uid, voiceCue: { name: '杨逍', event: 'dianxue' } });
                else if (dianHit) pushSkillAnnounce(data.log, unit, '弹指神通', `😵 ${unit.name} 弹指神通：点中 ${target.name} 穴道，本回合无法行动（脉未截住，本次未禁疗）`, { floatText: '😵', floatUid: target.uid, voiceCue: { name: '杨逍', event: 'dianxue' } });
                else if (jieHit) pushSkillAnnounce(data.log, unit, '弹指神通', `❌ ${unit.name} 弹指神通：${target.name} 穴道未中，但截脉奏效——禁疗 ${jie.rounds} 回合（治疗/吸血回复减少 ${reducePct}%）`, { floatText: '❌', floatUid: target.uid });
                else pushSkillAnnounce(data.log, unit, '弹指神通', `👆 ${unit.name} 弹指神通：未点中 ${target.name} 穴道，本次未发动`);
            });

            // ② 敌方全部已行动过 → 追击：本次伤害 ×allActedDmgRatio（与选敌排空回退飞行默认同一条件）
            eventBus.on(SIGNAL_TYPES.BEFORE_DAMAGE_CALC, L.BEFORE_DAMAGE_CALC.YANGXIAO_ALL_ACTED, (data) => {
                if (data.unit !== yangxiao || !yangxiao.alive) return;
                if (!dian.allActedDmgRatio) return;
                const enemySide = resolveTargetRelation(yangxiao, A) === 'enemy' ? A : B;
                const enemies = enemySide.filter(u => u.alive);
                if (enemies.length === 0 || !enemies.every(u => u.state._acted)) return;
                data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: dian.allActedDmgRatio, source: yangxiao, label: '弹指神通·追击' });
            });

            // ③ 回合开始：递减 _jinMai 剩余回合与 _dianXueCd 冷却；顺手清先机「免行动力」悬空标记
            if (isPrimary) eventBus.on(SIGNAL_TYPES.ON_ROUND_START, L.ROUND_START.JIN_MAI, (data) => {
                for (const u of [...(data.A || []), ...(data.B || [])]) {
                    if (!u.alive) continue;
                    const st = u.state;
                    if (st._jinMai && st._jinMai.rounds > 0) {
                        st._jinMai = { ...st._jinMai, rounds: st._jinMai.rounds - 1 };
                    }
                    if (st._dianXueCd > 0) st._dianXueCd -= 1;
                }
            });

            // ⑤ 先机免行动力：任何一次「真出手」后 30% 概率不消耗行动力
            //    命中/未命中/闪避/免疫四条信号各覆盖一条出手结果，一次出手只会走其中一条；
            //    PASS（眩晕/遮挡/休息）不走这四条，天然被排除，不会出现「被遮挡反复掷 30%」的死循环
            const _rollFreeAction = (data) => {
                const u = data && data.unit;
                if (!u || u !== yangxiao || !u.alive) return;
                if (getBattleRng().next() >= (xian.freeActionProb || 0)) return;
                yangxiao.state._xianJiFreePending = true;
            };
            eventBus.on(SIGNAL_TYPES.HIT_CONFIRMED, 95, _rollFreeAction);
            eventBus.on(SIGNAL_TYPES.AFTER_MISS, 95, _rollFreeAction);
            eventBus.on(SIGNAL_TYPES.AFTER_ATTACK_IMMUNE, 95, _rollFreeAction);
            eventBus.on(SIGNAL_TYPES.ON_DODGE, 95, _rollFreeAction);

            // 消费：行动完（ON_UNIT_ACTED）时若本击掷中，复原 _acted false
            eventBus.on(SIGNAL_TYPES.ON_UNIT_ACTED, 90, (data) => {
                if (data.unit !== yangxiao) return;
                if (!yangxiao.state._xianJiFreePending) return;
                yangxiao.state._xianJiFreePending = false;
                yangxiao.state._acted = false;
                // 免费出手公告暂存到 state，下次出手由 core/209 unshift 到该击攻击组开头（跟那次出手同组，不会飘在两组之间）。
                //   旧路径在 ON_UNIT_ACTED 里直接 log.push：公告出现在本击攻击组末尾之后，与下一击分隔符之间游离。
                yangxiao.state._pendingAnnounce = {
                    skillName: '先机',
                    note: `👟 ${yangxiao.name}·先机：本次出手未消耗行动力，本回合仍可出手`,
                    extra: { floatText: '👟', floatUid: yangxiao.uid, voiceCue: { name: '杨逍', event: 'xianji' } }
                };
            });

            // ── 左使令牌（2026-12-06）────────────────────────────────
            //   出手后生成一枚令牌（海克斯在场时才生成）；拖拽由 core/210 + player/512 处理
            eventBus.on(SIGNAL_TYPES.ON_UNIT_ACTED, L.ON_UNIT_ACTED.YANGXIAO_TOKEN, (data) => {
                const u = data.unit;
                if (!u || !u.isYangXiao || !u.alive) return;
                if (u.uid !== yangxiao.uid) return;
                const team = teamOf(u, data.A, data.B);
                const buffs = (team && team._activeBuffs) || [];
                if (!buffs.some(b => b && b.key === BUFF_TYPES.YANGXIAO_TOKEN)) return;
                u.state._tokenCount = (u.state._tokenCount || 0) + 1;
                if (data.log) pushSkillAnnounce(data.log, u, '左使令牌', `👟 左使令牌：${u.name} 生成令牌（剩余 ${u.state._tokenCount} 枚）`, { floatText: '👟', floatUid: u.uid });
            });

            // 令牌过期清零：回合开始队伍没有 YANGXIAO_TOKEN buff → 未分配令牌作废
            eventBus.on(SIGNAL_TYPES.ON_ROUND_START, L.ROUND_START.XIE_SUMMON + 3, (data) => {
                if (!yangxiao.alive) return;
                const team = teamOf(yangxiao, data.A, data.B);
                const buffs = (team && team._activeBuffs) || [];
                if (!buffs.some(b => b && b.key === BUFF_TYPES.YANGXIAO_TOKEN)) {
                    yangxiao.state._tokenCount = 0;
                }
            });
        }
    };
}

// 雄鹰（carry 海克斯召唤 · 飞行）：5 号位无人时由 core/204 spawnCarryEagle 顶位到场（整局仅 1 只，死了不补）。
//   命中后：己方一名「已行动过」的存活队友恢复行动力（_acted=false，不含自己 / 飞天 / 拒马）；
//   无人可恢复（只有自己、队友都未行动、或都飞天）→ 召唤一只同 M 值白板「雌鹰」永久存在。