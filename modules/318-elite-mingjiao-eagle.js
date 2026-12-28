// modules/318-elite-mingjiao-eagle.js — 明教精英「雄鹰」：技能卡（carry 海克斯召唤·飞行）
// 预估字节数：约 3.6 KB（3700 字节）
// V2.0.0 | 2026-12-27 线A：从 legacy registerElite 回合组件迁成 core/247 技能卡 eagle.zhenChi（1 个触发器等价）
export const VER = 'modules/318-elite-mingjiao-eagle.js V2.0.0';
import { isActed, setActed } from '../core/218-state-keys.js';
import { isHorseUnit } from '../core/232-unit-kind.js';
import { CONFIG } from '../core/201-config-5v5.js';
import { spawnUnit } from '../core/205-battle-horse.js';
import { getBattleRng } from '../core/214-battle-shared.js';
import { isAirborne, teamOf } from '../core/203-battle-utils.js';
import { EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { FACT_TYPES, SIGNAL_TYPES } from '../infra/106-battle-enums.js';
import { registerAbilityCard } from '../core/247-ability-context.js';

registerAbilityCard({
    id: 'eagle.zhenChi',
    owner: '雄鹰',
    label: '雄鹰振翅',
    triggers: [
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.EAGLE_RESTORE,
            handler(ctx, data) {
                const u = ctx.holder;
                if (!u || !u.isCarryEagle || !u.alive) return;
                // 只有雄鹰自己的攻击命中才振翅（desc："雄鹰命中后……"）——2026-12-28 修：
                //   此前缺攻击者守卫，全场任何单位命中（雌鹰/队友/敌方）广播 HIT_CONFIRMED 都会触发，
                //   实测一次命中触发一次恢复（寒离飒被连白恢复两次各+32蓄力）。
                if (data.unit !== u) return;
                const myTeam = teamOf(u, ctx.A, ctx.B);
                const spec = CONFIG.BUFFS?.carry?.params?.eagle;
                if (!spec || !spec.female) return;
                const femSpec = spec.female;
                // 飞天态（蝶/蛛/FSM attached·flying）不可被当作正常队友：与 core/210 行动跳过口径一致
                const pool = myTeam.filter(t => t.alive && t.uid !== u.uid && isActed(t) && !isHorseUnit(t) && !isAirborne(t));
                if (pool.length > 0) {
                    const pick = pool[getBattleRng().nextInt(0, pool.length - 1)];
                    setActed(pick, false);
                    if (data.log) data.log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: {
                        unitName: u.name, unitUid: u.uid, camp: u.camp, skillName: '雄鹰',
                        note: `🦅 雄鹰振翅！${pick.name} 恢复行动力`, floatText: '🦅', floatUid: pick.uid,
                        // 恢复行动力：引擎只改账本 state._acted，UI 判灰是账本或视图镜像双路取或
                        //   （render/403）——补 restoreActed 标记让 render/419 翻出 RESTORE_ACTED 舞台动作双清
                        restoreActed: true
                    } });
                    return;
                }
                // 无人可恢复 → 召唤白板雌鹰（永久存在，不做数量上限）
                const occupied = new Set(myTeam.filter(t => t.alive).map(t => t.pos));
                const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(p => !occupied.has(p));
                if (free.length === 0) return;
                const pos = free[getBattleRng().nextInt(0, free.length - 1)];
                const fem = spawnUnit(myTeam, femSpec.name, femSpec.m, femSpec.role, pos, { atk: femSpec.atk, def: femSpec.def, maxHp: femSpec.maxHp }, u.camp);
                fem.isEagleFemale = true;
                if (data.log) data.log.push({ factType: FACT_TYPES.SUMMON_UNIT, data: { summonName: fem.name, summonUid: fem.uid, pos, byName: u.name, byUid: u.uid } });
            }
        }
    ]
});

// 殷天正（白眉鹰王·明教·防战·弱精英 m104）：反击 / 反击削敌 / 反击自壮
// ① 鹰爪功：被攻击后 (基础 22% + 老当益壮累计) 概率反击攻击者，伤害×dmgRatio，走 extraRequests 过完整伤害管线
// ② 鹰王威压：殷天正「反击命中」后永久削目标攻/防各 2（addMod 无 ttl = 整局累积，可无限叠加）；普攻命中不触发
// ③ 老当益壮：殷天正「反击命中」后自身永久 +攻/防各 2，并累计反击概率 +2%（反击率封顶 0.9）；普攻命中不触发
// ②③ 的「仅反击」判定靠 core/209 runExtraAttackRequests 执行期写在 yin.state._linkReason 上的 'counterAttack'
