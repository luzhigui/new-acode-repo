// modules/339-elite-mingjiao-zhangzhong.js — 明教·五散人 张中「召唤蹦蹦」
// 预估字节数：约 13.8 KB（14136 字节）
// V1.6.1 | 2026-12-29 张中崩崩复仇找凶手改读 deathKiller.killerUid
// V1.6.0 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.6.0（本轮核心改动为架构迁移/拆分收口）
// V1.5.2 | 2026-12-19 必填假默认复扫：技能/机制参数改 requireField 必填 throw（默认值与 content 不一致的漂移项一并收口）
export const VER = 'modules/339-elite-mingjiao-zhangzhong.js V1.6.1';

import { registerSettlementHook, EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, FACT_TYPES, ROLE_TYPES, SKILL_CUE_KINDS } from '../infra/106-battle-enums.js';
import { getBattleRng, recordHpAudit, poisonBlockedByHook } from '../core/214-battle-shared.js';
import { spawnUnit, pickFreePos } from '../core/205-battle-horse.js';
import { isImmuneTo, isPendingDeath } from '../core/218-state-keys.js';

import { pushSkillAnnounce, requireSkillParams, requireField } from './305-elite-helpers.js';
import { teamOf, teamOfDecl } from '../core/203-battle-utils.js';
import { getPoisonPayload, setPoisonPayload, getEffectInstance } from '../core/248-effect-instances.js';

export const summonBengBengHandler = {
    fields: {},
    install({ eventBus, A, B, decl }) {
        const selfTeam = teamOfDecl(decl, A, B);
        const aliveSelves = () => (teamOfDecl(decl, A, B) || []).filter(u => u.alive && u.name === decl.name);
        const selves = aliveSelves();
        if (selves.length === 0) return;
        const self = selves[0];

        const params = requireSkillParams(decl.stolenFrom || decl.name, 'summonBengBeng');

        // 公共召唤体（V1.4.0 抽出）：回合召唤 / 攻击召唤 / 死亡补召 三处共用。
        //   在 myTeam（张中所在阵营）随机空位召一只蹦蹦；无空位静默放弃。
        //   caster = 本次触发召唤的那只张中（同名多实例各自出与自己绑定的召唤与演出）
        const summonBeng = (myTeam, log, caster) => {
            if (!caster || !caster.alive || isPendingDeath(caster)) return;
            // 落位走 core/205 pickFreePos（每方各自占 1-9，随机取一格；无空位返回 null）
            const pos = pickFreePos(myTeam, getBattleRng());
            if (pos == null) return;
            const unit = spawnUnit(myTeam, '蹦蹦', params.m, ROLE_TYPES.WARRIOR, pos,
                { atk: params.atk, def: params.def, maxHp: params.maxHp, skipRoleBonus: true }, caster.camp);
            unit.isBengBeng = true;   // 蹦蹦专属标记，供寒毒监听判定
            if (log) {
                log.push({
                    factType: FACT_TYPES.SUMMON_UNIT,
                    data: {
                        summonName: unit.name, summonUid: unit.uid, pos, byName: caster.name, byUid: caster.uid,
                        // 演出：从张中格到空位留一串残影、落点轻闪（fx/619 只读定位，不影响召唤）
                        cue: (caster.pos != null)
                            ? { kind: SKILL_CUE_KINDS.SUMMON_MOVE, from: { uid: caster.uid, camp: caster.camp, pos: caster.pos }, to: { uid: unit.uid, camp: unit.camp, pos } }
                            : null
                    }
                });
            }
        };

        const meta = MECHANIC_META[MECHANIC_TYPES.SUMMON_BENGBENG];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],
            handler: (data) => {
                // 同名多实例：每只存活张中各自独立掷骰、各自召唤
                for (const caster of aliveSelves()) {
                    if (isPendingDeath(caster)) continue;
                    // 2026-11-08 召唤概率：读 content summonBengBeng.prob（未配置默认 1.0 = 旧行为）。
                    //   prob < 1.0 才掷骰：未配置时不消耗 RNG，保持旧随机序列逐字节一致。
                    const prob = params.prob != null ? params.prob : 1.0;
                    if (prob < 1.0 && getBattleRng().next() >= prob) continue;
                    const myTeam = teamOf(caster, data.A, data.B);
                    summonBeng(myTeam, data.log, caster);
                }
            }
        });

        // 攻击后召唤（V1.4.0 老板拍板）：张中命中后 0.2 / 蹦蹦命中后 0.1，不限数量（受空位限制）。
        //   只认命中（dmg>0）：闪避走 AFTER_MISS 不在此列；被免疫的本击不广播 AFTER_ATTACK（core/209）。
        //   召唤方恒为张中（按 caster.camp 定阵营），与攻击者阵营一致（蹦蹦必属张中阵营）。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],   // 45 之后的空档（50）：在所有追加攻击结算完再掷
            handler: (data) => {
                const { unit, dmg, log } = data;
                if (!unit || !unit.alive || !dmg || dmg <= 0) return;
                const selvesNow = aliveSelves();
                if (selvesNow.length === 0) return;
                const isZhangzhong = unit.name === decl.name;
                const isBeng = !!unit.isBengBeng;
                if (!isZhangzhong && !isBeng) return;
                if (isZhangzhong) {
                    // 出手的是哪只张中，就由哪只触发补召
                    const caster = selvesNow.find(u => u.uid === unit.uid) || unit;
                    const prob = params.attackSummonProb ?? 0;
                    if (prob <= 0) return;
                    if (getBattleRng().next() >= prob) return;
                    summonBeng(data.allySide, log, caster);
                    return;
                }
                const caster = selvesNow[0];
                // 只认自己阵营的蹦蹦：空智偷学张中后敌方也有一窝蹦蹦，它们命中不该由本 handler 补召
                //   （原缺此判，会把敌方蹦蹦的命中算成「我的蹦蹦」，生出一只阵营与队不一致的蹦蹦 → 自伤）
                if (isBeng && unit.camp !== caster.camp) return;
                const prob = params.bengBengSummonProb ?? 0;
                if (prob <= 0) return;
                if (getBattleRng().next() >= prob) return;
                // data.allySide / enemySide 是「攻击方视角」别名（210 L726：allySide = 攻击者自己那队），
                //   召唤方恒为张中/蹦蹦本人那队，故直接用 allySide；原按 unit.camp 三元选 side 会在
                //   六大派（空智偷学）侧把蹦蹦生到对面队（V1.4.2 修，阵营不一致 → 蹦蹦攻击自己）。
                summonBeng(data.allySide, log, caster);
            }
        });

        // 死亡补召（V1.4.0 老板拍板）：己方（张中阵营）任一角色死亡，按 其m值/deathSummonDivisor
        //   概率补召一只（M100→0.1，蹦蹦 m10→0.01）。敌方死亡不补；张中已亡不补（召唤者不在场）。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[2]],
            priority: meta.priority[2],   // 圣火复活判定(+1 毒钩)之后：被救回的不算死
            handler: (data) => {
                for (const caster of aliveSelves()) {
                    if (isPendingDeath(caster)) continue;
                    for (const dead of (data.deadUnits || [])) {
                        if (!dead || dead.camp !== caster.camp) continue;      // 只算己方死亡
                        const prob = (dead.m || 0) / (params.deathSummonDivisor || 1000);
                        if (prob <= 0) continue;
                        if (getBattleRng().next() >= prob) continue;
                        // 同上：allySide/enemySide 是攻击方视角（死者的对手可能正在出手），
                        //   补召必须落到张中自己那队，用绝对 A/B（V1.4.2 修）。
                        const myTeam = teamOf(caster, A, B);
                        summonBeng(myTeam, data.log, caster);
                    }
                }
            }
        });

        // 蹦蹦攻击或受击时，给对方叠一层寒毒（2026-11-08 建钩；2026-11-10 V1.3.0 毒归挂毒方）
        //   只给敌方挂：unit.camp === target.camp 直接跳过（防惑心换位/友军互殴误挂）。
        //   毒账用蹦蹦专属 _bengHanDu（不与寒离飒 _hlsHanDu 混桶），结算在本模块下方 ON_ROUND_START。
        //   致死一击不在此挂（避免与 ON_UNIT_DEATH 凶手毒双挂）：蹦蹦被打到 _pendingDeath 时让路给死亡钩子。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[3]],
            priority: meta.priority[3],   // 30~35 之间的空档（31），不抢既有钩子
            handler: (data) => {
                const { unit, target, log } = data;
                if (!unit || !target) return;
                if (unit.camp === target.camp) return;                                   // 只给敌方挂毒
                if (!unit.isBengBeng && !target.isBengBeng) return;                       // 本击至少一方是蹦蹦
                if (target.isBengBeng && isPendingDeath(target)) return;              // 致死一击 → 死亡钩子管
                const victim = unit.isBengBeng ? target : unit;                           // 谁被挂毒：蹦蹦的对手
                if (!victim.alive) return;
                // 免疫毒素（庄铮·断锤形态/防化弟子）：毒没上身，回调防化记账（拦一次毒回一次奶）
                if (isImmuneTo(victim, 'poison')) {
                    poisonBlockedByHook(victim, { stateKey: '_bengHanDu', declarations: data.declarations, log, A: data.A, B: data.B });
                    return;
                }

                const duration = requireField(params, 'poisonDuration', '张中.summonBengBeng');
                const dotPercents = requireField(params, 'poisonDot', '张中.summonBengBeng');
                const prev = getPoisonPayload(victim, '_bengHanDu');
                const stacks = (prev && prev.remaining > 0 && prev.stacks > 0 ? prev.stacks : 0) + 1;
                setPoisonPayload(victim, '_bengHanDu', { remaining: duration, dotPercents: [...dotPercents], stacks }, unit.name);

                if (log) {
                    const beng = unit.isBengBeng ? unit : target;
                    pushSkillAnnounce(log, beng, '蹦蹦寒气',
                        `❄️ 蹦蹦的寒气侵入 ${victim.name}（${stacks} 层）`,
                        { floatText: '❄️', floatUid: victim.uid });
                }
            }
        });

        // 蹦蹦毒结算（2026-11-10 毒归挂毒方，TA 拍板）：回合开始独立扣血，不依赖寒离飒在不在。
        //   钩子随张中编入战场安装、战斗期常驻；毒账在受害者身上（_bengHanDu），扣到回合数耗尽为止，
        //   张中/蹦蹦/寒离飒死活都不影响扣血。结算口径照抄 319 寒毒（floor(maxHp×档位×层数)，不衰减）。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[4]],
            priority: meta.priority[4],   // 319 寒毒(+1) 同窗口之后
            handler: (data) => {
                const allUnits = [...(data.A || []), ...(data.B || [])];
                allUnits.forEach(u => {
                    if (!u.alive) return;
                    // 免疫毒素（庄铮·断锤形态/防化弟子）：毒抹掉（抑疗随之消失），回调防化记账
                    if (isImmuneTo(u, 'poison')) {
                        const it = getPoisonPayload(u, '_bengHanDu');
                        if (it && it.remaining > 0) {
                            setPoisonPayload(u, '_bengHanDu', null);
                            poisonBlockedByHook(u, { stateKey: '_bengHanDu', declarations: data.declarations, log: data.log, A: data.A, B: data.B });
                        }
                        return;
                    }
                    const st = getPoisonPayload(u, '_bengHanDu');
                    if (!st || st.remaining <= 0) return;
                    st.remaining--;
                    const stacks = st.stacks || 1;
                    const dot = Math.floor(u.maxHp * (st.dotPercents[0] || 0) * stacks);
                    if (dot <= 0) return;
                    data.declarations.push({ type: EFFECT_TYPES.ROUND_STAT_GRANT, field: 'hp', delta: -dot, target: u, source: self, reason: '蹦蹦寒毒' });
                    if (data.log) pushSkillAnnounce(data.log, self, '蹦蹦寒气',
                        `❄️ 蹦蹦寒毒发作：${u.name} 损失 ${dot} 点生命${stacks > 1 ? `（${stacks} 层）` : ''}`,
                        { floatText: '❄️', floatUid: u.uid });
                    recordHpAudit(u, 'bengHanDuDot', -dot, '蹦蹦寒毒');
                });
            }
        });

        // 致死毒（2026-11-10 TA 拍板：任何伤害打死蹦蹦，正主必中毒）：
        //   凶手唯一来源 = _killerUid（core/214 伤害归零时记账，溅射/DOT/反弹都带 source 覆盖；
        //   无来源的清场死亡不挂）。致死主击已在主钩子让路，这里单点负责，同击不会双挂。
        //   阵营判断按死者 camp 对比，不用 allySide 语义（履历 51 该载荷有坑）。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[5]],
            priority: meta.priority[5],   // 圣火复活判定之后：被救回的蹦蹦不算死
            handler: (data) => {
                for (const dead of (data.deadUnits || [])) {
                    if (!dead || !dead.isBengBeng || !dead.state || !((getEffectInstance(dead, 'deathKiller') || {}).killerUid)) continue;
                    const killer = [...(data.allySide || []), ...(data.enemySide || [])]
                        .find(u => u && u.uid === (getEffectInstance(dead, 'deathKiller') || {}).killerUid);
                    if (!killer || !killer.alive) continue;
                    if (killer.camp === dead.camp) continue;                             // 友方误伤不挂
                    // 免疫毒素（庄铮·断锤形态）：完全不上毒
                    if (isImmuneTo(killer, 'poison')) continue;
                    const duration = requireField(params, 'poisonDuration', '张中.summonBengBeng');
                    const dotPercents = requireField(params, 'poisonDot', '张中.summonBengBeng');
                    const prev = getPoisonPayload(killer, '_bengHanDu');
                    const stacks = (prev && prev.remaining > 0 && prev.stacks > 0 ? prev.stacks : 0) + 1;
                    setPoisonPayload(killer, '_bengHanDu', { remaining: duration, dotPercents: [...dotPercents], stacks }, self.name);
                    if (data.log) pushSkillAnnounce(data.log, dead, '蹦蹦寒气',
                        `❄️ ${killer.name} 击杀蹦蹦，寒气反噬（${stacks} 层）`,
                        { floatText: '❄️', floatUid: killer.uid });
                }
            }
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.SUMMON_BENGBENG, summonBengBengHandler);