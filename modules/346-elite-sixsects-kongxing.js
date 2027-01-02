// modules/346-elite-sixsects-kongxing.js — 空性·以武会友
// 预估字节数：约 8.6 KB（约 8800 字节）
// V2.4.4 | 2027-01-02 Bug：金刚怒目播报挂 KONG_XING_FURY cue（空性怒目爆闪 + 逐目标雷目冲击环/伤害飘字）
// V2.4.3 | 2027-01-01 以武会友击杀目标时仅跳过目标成长，空性/队友仍按「每次命中」正常成长；队伍存活过滤补 hp>0
// V2.4.2 | 2026-12-30 #512 以武会友目标成长前补 hp>0 判定：攻击同击击杀的目标在死亡结算前仍 alive=true，禁止对 0 血目标加成长/回血
// V2.4.1 | 2026-12-29 修线A-6 迁移丢出手人判断：以武会友/金刚怒目只认空性本人命中（data.unit !== self 直接 return），全场任意命中不再触发
// V2.4.0 | 2026-12-29 线A-6：空性·以武会友由 type handler 迁移为 core/247 技能卡（KONG_XING_CLAW 由 mechanicType 接管）
export const VER = 'modules/346-elite-sixsects-kongxing.js V2.4.4';

import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, FACT_TYPES, BUFF_TYPES, DAMAGE_TYPES, SKILL_CUE_KINDS } from '../infra/106-battle-enums.js';
import { addMod, refreshMaxHp, getBattleRng, getStat, applyStatChange, emitHpChange } from '../core/214-battle-shared.js';
import { fmtHp, getAdjacentPositions } from '../infra/102-core-utils.js';
import { CONFIG } from '../core/201-config-5v5.js';
import { requireSkillParams, pushSkillAnnounce, pushFact } from './305-elite-helpers.js';
import { teamOf, enemyTeamOf } from '../core/203-battle-utils.js';
import { registerAbilityCard } from '../core/247-ability-context.js';

const KONG_XING_SKILL = 'kongXingClaw';

// 抬上限带来的血量提升必须自己发 HEAL fact（label 用技能名）。
//   不发的话 core/209 的 auditSilentHeals 会把它补成「🩹 静默回复+N」，玩家看不出这波血来自以武会友
//   （2026-12-01 老板报：空性技能日志只剩静默回复）。
const pushMaxHpHeal = (log, unit, hpBefore, atkGain, defGain, hpGain) => {
    if (!log || !unit) return;
    const healed = Math.round(Math.max(0, unit.hp - hpBefore));
    if (healed <= 0) return;
    pushFact(log, FACT_TYPES.HEAL, {
            unitName: unit.name, unitUid: unit.uid,
            heal: healed, hpBefore, hpAfter: unit.hp,
            maxHp: getStat(unit, 'maxHp'), stacks: 1,
            icon: '🐉', label: '以武会友', mode: 'plusTrail', anchorVerb: '回复',
            // 格子上只飘技能 logo（🐉），不飘回血数字：这是成长（攻/防/血上限），不是单纯回血（2026-12-14 老板口径）
            floatText: '🐉',
            // 一行写全（名字 + 攻防 + 血上限 + 血量变化）：走 render/410 的 customText 口子，
            //   避免「三条只有血量的行 + 一条汇总行」四行冗余（2026-12-01 老板报）
            customText: `🐉 以武会友：${unit.name} +${atkGain}攻 +${defGain}防 +${hpGain}血上限，回复${healed}（${fmtHp(hpBefore)}→${fmtHp(unit.hp)}）`
    });
};

const KONG_XING_META = MECHANIC_META[MECHANIC_TYPES.KONG_XING_CLAW];

// 2026-12-29 线A-6：空性·以武会友由 type handler 迁移为 core/247 真技能卡（mechanicType 接管 KONG_XING_CLAW）
//   两个触发器与原 handler 逐条等价：HIT_CONFIRMED 成长 / 金刚怒目邻格真伤；ctx.holder 认主。
registerAbilityCard({
    id: 'kongXing.yiWuHuiYou',
    owner: '空性',
    label: '以武会友',
    mechanicType: [MECHANIC_TYPES.KONG_XING_CLAW],
    triggers: [
        {
            when: SIGNAL_TYPES[KONG_XING_META.signalKeys[0]],
            priority: KONG_XING_META.priority[0],
            handler(ctx, data) {
                const self = ctx.holder;
                if (!self || !self.alive || !(self.hp > 0)) return;
                if (!data || data.unit !== self) return;   // 只认空性本人出手命中（旧 handler 的 self.name === decl.name 口径）
                const target = data.target;
                if (!target) return;
                const P = requireSkillParams(ctx.card.owner, KONG_XING_SKILL);
                const log = data.log || ctx.log;

                // 目标：+4攻 +4防 +10血上限（与自身同档）；同击已击杀的 0 血目标跳过，不影响空性/队友成长
                if (target.alive && target.hp > 0) {
                    addMod(target, 'atk', { source: '以武会友', value: P.foeAtk, ttl: 'permanent', group: 'kongXingFoe', op: 'add', kind: 'growth' });
                    addMod(target, 'def', { source: '以武会友', value: P.foeDef, ttl: 'permanent', group: 'kongXingFoe', op: 'add', kind: 'growth' });
                    addMod(target, 'maxHp', { source: '以武会友', value: P.foeHp, ttl: 'permanent', group: 'kongXingFoe', op: 'add', kind: 'growth' });
                    const foeHpBefore = target.hp;
                    refreshMaxHp(target, null, '以武会友');
                    pushMaxHpHeal(log, target, foeHpBefore, P.foeAtk, P.foeDef, P.foeHp);
                }

                // 自己 + 随机一名存活队友；队友全死光时自身加成翻倍
                const myTeam = (teamOf(self, ctx.A, ctx.B) || []).filter(u => u && u.alive && u.hp > 0);
                const others = myTeam.filter(u => u.uid !== self.uid);
                const selfMul = others.length === 0 ? 2 : 1;
                const blessTargets = [self];
                if (others.length > 0) {
                    blessTargets.push(others[getBattleRng().nextInt(0, others.length - 1)]);
                }
                for (const t of blessTargets) {
                    const mul = (t.uid === self.uid) ? selfMul : 1;
                    addMod(t, 'atk', { source: '以武会友', value: P.selfAtk * mul, ttl: 'permanent', group: 'kongXingSelf', op: 'add', kind: 'growth' });
                    addMod(t, 'def', { source: '以武会友', value: P.selfDef * mul, ttl: 'permanent', group: 'kongXingSelf', op: 'add', kind: 'growth' });
                    addMod(t, 'maxHp', { source: '以武会友', value: P.selfHp * mul, ttl: 'permanent', group: 'kongXingSelf', op: 'add', kind: 'growth' });
                    const hpBefore = t.hp;
                    refreshMaxHp(t, null, '以武会友');
                    pushMaxHpHeal(log, t, hpBefore, P.selfAtk * mul, P.selfDef * mul, P.selfHp * mul);
                }
            }
        },
        {
            when: SIGNAL_TYPES[KONG_XING_META.signalKeys[1]],
            priority: KONG_XING_META.priority[1],
            handler(ctx, data) {
                const self = ctx.holder;
                if (!self || !self.alive) return;
                if (!data || data.unit !== self) return;   // 只认空性本人出手命中
                const target = data.target;
                if (!target) return;
                const selfTeam = teamOf(self, ctx.A, ctx.B);
                if (!((selfTeam._activeBuffs || []).some(b => b && b.key === BUFF_TYPES.KONG_XING_FURY))) return;
                const cfg = CONFIG.BUFFS[BUFF_TYPES.KONG_XING_FURY] || {};
                const ratio = cfg.splashRatio;
                if (!(ratio > 0)) throw new Error('content 缺 buffs.kongXingFury.splashRatio（空性·金刚怒目）');
                const dmg = Math.floor(getStat(self, 'atk') * ratio);
                if (dmg <= 0) return;
                const adj = getAdjacentPositions(target.pos);
                const foeTeam = enemyTeamOf(self, ctx.A, ctx.B);
                const hitNames = [];
                const hitTargets = [];
                for (const u of foeTeam) {
                    if (!u || !u.alive || !adj.includes(u.pos)) continue;
                    hitTargets.push({ uid: u.uid, camp: u.camp, pos: u.pos, dmg });
                    applyStatChange(u, 'hp', -dmg, self, '金刚怒目', true, true, false, false, DAMAGE_TYPES.TRUE);
                    emitHpChange(u);
                    hitNames.push(u.name);
                }
                const log = data.log || ctx.log;
                if (hitNames.length > 0 && log) {
                    pushSkillAnnounce(log, self, '金刚怒目', `👁️ 金刚怒目：波及 ${hitNames.join('、')}，各 ${dmg} 点真实伤害`, {
                        floatText: '👁️', floatUid: self.uid,
                        cue: {
                            kind: SKILL_CUE_KINDS.KONG_XING_FURY,
                            self: { uid: self.uid, camp: self.camp, pos: self.pos },
                            targets: hitTargets
                        }
                    });
                }
            }
        }
    ]
});
