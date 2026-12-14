// modules/339-elite-mingjiao-zhangzhong.js — 明教·五散人 张中「召唤蹦蹦」
// 规则：①每回合开始按 prob 概率召唤；②张中攻击命中后按 attackSummonProb 召唤；
//   ③蹦蹦攻击命中后按 bengBengSummonProb 召唤（②③不限数量，受空位限制）；
//   ④己方角色死亡按 其m/deathSummonDivisor 概率补召（敌方死亡不补，张中已亡不补）。
//   召出单位参数全部来自 content 的 summonBengBeng，与谢逊幼狮同口径。
//   蹦蹦攻击或受击时给对方叠一层寒毒（独立毒账 _bengHanDu，本模块自结算，与寒离飒无关——V1.3.0）。
// 预估约 4700 字节
// V1.4.1 | 2026-12-14 删机制级 camp 前置：召蹦蹦显式传 self.camp（张中本人阵营）给 spawnUnit
// V1.4.2 | 2026-12-14 修「蹦蹦 攻击自己」：攻击后召唤走 data.allySide（攻击方视角=自己那队），
//   死亡补召改用绝对 A/B——原按 unit.camp 选 side，空智偷学张中时蹦蹦会生到对面队、阵营与队不一致。
// V1.4.3 | 2026-12-14 再修同源：攻击后召唤只认「本阵营的蹦蹦」（unit.camp === self.camp），
//   否则敌方蹦蹦（空智偷学侧）的命中也触发本 handler，生出阵营与队不一致的蹦蹦。
export const VER = 'modules/339-elite-mingjiao-zhangzhong.js V1.4.3';

import { registerSettlementHook, EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, FACT_TYPES, ROLE_TYPES, SKILL_CUE_KINDS } from '../infra/106-battle-enums.js';
import { getBattleRng, recordHpAudit, poisonBlockedByHook } from '../core/214-battle-shared.js';
import { spawnUnit, pickFreePos } from '../core/205-battle-horse.js';

import { pushSkillAnnounce, requireSkillParams } from './305-elite-helpers.js';

export const summonBengBengHandler = {
    fields: {},
    install({ eventBus, A, B, decl }) {
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        const self = selfTeam.find(u => u.alive && u.name === decl.name);
        if (!self) return;

        const params = requireSkillParams(decl.stolenFrom || decl.name, 'summonBengBeng');

        // 公共召唤体（V1.4.0 抽出）：回合召唤 / 攻击召唤 / 死亡补召 三处共用。
        //   在 myTeam（张中所在阵营）随机空位召一只蹦蹦；无空位静默放弃。
        const summonBeng = (myTeam, log) => {
            if (!self.alive || self.state._pendingDeath) return;
            // 落位走 core/205 pickFreePos（每方各自占 1-9，随机取一格；无空位返回 null）
            const pos = pickFreePos(myTeam, getBattleRng());
            if (pos == null) return;
            const unit = spawnUnit(myTeam, '蹦蹦', params.m, ROLE_TYPES.WARRIOR, pos,
                { atk: params.atk, def: params.def, maxHp: params.maxHp, skipRoleBonus: true }, self.camp);
            unit.isBengBeng = true;   // 蹦蹦专属标记，供寒毒监听判定
            if (log) {
                log.push({
                    factType: FACT_TYPES.SUMMON_UNIT,
                    data: {
                        summonName: unit.name, summonUid: unit.uid, pos, byName: self.name, byUid: self.uid,
                        // 演出：从张中格到空位留一串残影、落点轻闪（fx/619 只读定位，不影响召唤）
                        cue: (self.pos != null)
                            ? { kind: SKILL_CUE_KINDS.SUMMON_MOVE, from: { uid: self.uid, camp: self.camp, pos: self.pos }, to: { uid: unit.uid, camp: unit.camp, pos } }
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
                if (!self.alive || self.state._pendingDeath) return;
                // 2026-11-08 召唤概率：读 content summonBengBeng.prob（未配置默认 1.0 = 旧行为）。
                //   prob < 1.0 才掷骰：未配置时不消耗 RNG，保持旧随机序列逐字节一致。
                const prob = params.prob != null ? params.prob : 1.0;
                if (prob < 1.0 && getBattleRng().next() >= prob) return;
                const myTeam = self.camp === CAMP_TYPES.ALLY ? data.A : data.B;
                summonBeng(myTeam, data.log);
            }
        });

        // 攻击后召唤（V1.4.0 老板拍板）：张中命中后 0.2 / 蹦蹦命中后 0.1，不限数量（受空位限制）。
        //   只认命中（dmg>0）：闪避走 AFTER_MISS 不在此列；被免疫的本击不广播 AFTER_ATTACK（core/10）。
        //   召唤方恒为张中（按 self.camp 定阵营），与攻击者阵营一致（蹦蹦必属张中阵营）。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],   // 45 之后的空档（50）：在所有追加攻击结算完再掷
            handler: (data) => {
                const { unit, dmg, log } = data;
                if (!unit || !unit.alive || !dmg || dmg <= 0) return;
                if (!self.alive || self.state._pendingDeath) return;
                const isZhangzhong = unit.uid === self.uid;
                const isBeng = !!unit.isBengBeng;
                if (!isZhangzhong && !isBeng) return;
                // 只认自己阵营的蹦蹦：空智偷学张中后敌方也有一窝蹦蹦，它们命中不该由本 handler 补召
                //   （原缺此判，会把敌方蹦蹦的命中算成「我的蹦蹦」，生出一只阵营与队不一致的蹦蹦 → 自伤）
                if (isBeng && unit.camp !== self.camp) return;
                const prob = isZhangzhong ? (params.attackSummonProb ?? 0) : (params.bengBengSummonProb ?? 0);
                if (prob <= 0) return;
                if (getBattleRng().next() >= prob) return;
                // data.allySide / enemySide 是「攻击方视角」别名（210 L726：allySide = 攻击者自己那队），
                //   召唤方恒为张中/蹦蹦本人那队，故直接用 allySide；原按 unit.camp 三元选 side 会在
                //   六大派（空智偷学）侧把蹦蹦生到对面队（V1.4.2 修，阵营不一致 → 蹦蹦攻击自己）。
                summonBeng(data.allySide, log);
            }
        });

        // 死亡补召（V1.4.0 老板拍板）：己方（张中阵营）任一角色死亡，按 其m值/deathSummonDivisor
        //   概率补召一只（M100→0.1，蹦蹦 m10→0.01）。敌方死亡不补；张中已亡不补（召唤者不在场）。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[2]],
            priority: meta.priority[2],   // 圣火复活判定(+1 毒钩)之后：被救回的不算死
            handler: (data) => {
                if (!self.alive || self.state._pendingDeath) return;
                for (const dead of (data.deadUnits || [])) {
                    if (!dead || dead.camp !== self.camp) continue;      // 只算己方死亡
                    const prob = (dead.m || 0) / (params.deathSummonDivisor || 1000);
                    if (prob <= 0) continue;
                    if (getBattleRng().next() >= prob) continue;
                    // 同上：allySide/enemySide 是攻击方视角（死者的对手可能正在出手），
                    //   补召必须落到张中自己那队，用绝对 A/B（V1.4.2 修）。
                    const myTeam = self.camp === CAMP_TYPES.ALLY ? A : B;
                    summonBeng(myTeam, data.log);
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
                if (target.isBengBeng && target.state._pendingDeath) return;              // 致死一击 → 死亡钩子管
                const victim = unit.isBengBeng ? target : unit;                           // 谁被挂毒：蹦蹦的对手
                if (!victim.alive) return;
                // 免疫毒素（庄铮·断锤形态/防化弟子）：毒没上身，回调防化记账（拦一次毒回一次奶）
                if (victim.state && victim.state._immunePoison) {
                    poisonBlockedByHook(victim, { stateKey: '_bengHanDu', declarations: data.declarations, log, A: data.A, B: data.B });
                    return;
                }

                const duration = params.poisonDuration ?? 3;
                const dotPercents = params.poisonDot || [0.04];
                const prev = victim.state._bengHanDu;
                const stacks = (prev && prev.remaining > 0 && prev.stacks > 0 ? prev.stacks : 0) + 1;
                victim.state._bengHanDu = { remaining: duration, dotPercents: [...dotPercents], stacks };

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
                    if (u.state && u.state._immunePoison) {
                        const it = u.state._bengHanDu;
                        if (it && it.remaining > 0) {
                            u.state._bengHanDu = null;
                            poisonBlockedByHook(u, { stateKey: '_bengHanDu', declarations: data.declarations, log: data.log, A: data.A, B: data.B });
                        }
                        return;
                    }
                    const st = u.state._bengHanDu;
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
                    if (!dead || !dead.isBengBeng || !dead.state || !dead.state._killerUid) continue;
                    const killer = [...(data.allySide || []), ...(data.enemySide || [])]
                        .find(u => u && u.uid === dead.state._killerUid);
                    if (!killer || !killer.alive) continue;
                    if (killer.camp === dead.camp) continue;                             // 友方误伤不挂
                    // 免疫毒素（庄铮·断锤形态）：完全不上毒
                    if (killer.state && killer.state._immunePoison) continue;
                    const duration = params.poisonDuration ?? 3;
                    const dotPercents = params.poisonDot || [0.04];
                    const prev = killer.state._bengHanDu;
                    const stacks = (prev && prev.remaining > 0 && prev.stacks > 0 ? prev.stacks : 0) + 1;
                    killer.state._bengHanDu = { remaining: duration, dotPercents: [...dotPercents], stacks };
                    if (data.log) pushSkillAnnounce(data.log, dead, '蹦蹦寒气',
                        `❄️ ${killer.name} 击杀蹦蹦，寒气反噬（${stacks} 层）`,
                        { floatText: '❄️', floatUid: killer.uid });
                }
            }
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.SUMMON_BENGBENG, summonBengBengHandler);