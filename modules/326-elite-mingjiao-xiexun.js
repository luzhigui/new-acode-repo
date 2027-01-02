import { isStateLinkAttack } from '../core/218-state-keys.js';
// modules/326-elite-mingjiao-xiexun.js — 明教精英「金毛狮王谢逊」：狮吼/狂暴/群狮血誓
// 预估字节数：约 15.6 KB（16015 字节）
// V2.0.3 | 2027-01-02 #532 群狮血誓补狮同步发射 SUMMON_UNIT fact（与常规召唤同源，修复幼狮成长 uid 对不上召唤）
// V2.0.2 | 2026-12-29 幼狮召唤保底未中计数（原 _xieSummonMiss）迁入效果实例 xieSummonPity.count
// V2.0.1 | 2026-12-29 狮子归属 uid（原 _lionOwnerUid）迁入效果实例 lionOwner.ownerUid
// V2.0.0 | 2026-12-26 主梁 1：从 legacy registerElite 回合组件迁成 core/247 技能卡 xieXun.shiHou
//   （7 个触发器的 when/priority/handler 与旧 subscribeSignal 逐条等价；数值/公告/写入窗口零改动；
//    多实例按 ctx.holder 认主，比旧 selfOrFindAlive 更精确；不含安装期掷骰）。
import { isActed, isPendingDeath } from '../core/218-state-keys.js';
export const VER = 'modules/326-elite-mingjiao-xiexun.js V2.0.3';
import { isLionCubUnit, setUnitKind, UNIT_KINDS } from '../core/232-unit-kind.js';
import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { getSkillParams } from '../core/201-config-5v5.js';
import { getBenefitTargets, teamOf } from '../core/203-battle-utils.js';
import { spawnUnit, pickFreePos } from '../core/205-battle-horse.js';
import { applyHeroFlags, getRoleBonus } from '../core/202-unit.js';
import { emitEvent, applyStatChange, refreshMaxHp, getBattleRng, addMod, getStat } from '../core/214-battle-shared.js';
import { EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { FACT_TYPES, UNIT_EVENT_TYPES, SIGNAL_TYPES, BUFF_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { pushInfo, pushSkillAnnounce, requireSkillParams, emitHpChange, pushFact } from './305-elite-helpers.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
import { getEffectInstance, addEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';

const VOW_SHARE_RATIO = 0.5;   // 与 content buffs.lionVow.shareRatio 同值
const _hasVow = (team) => (team._activeBuffs || []).some(b => b.key === BUFF_TYPES.LION_VOW);

registerAbilityCard({
    id: 'xieXun.shiHou',
    owner: '金毛狮王谢逊',
    label: '狮子吼',
    triggers: [
        // ① 成长：上一回合留下的幼狮，本回合开始按所在位置成形（1-6 雄狮 / 7-9 母狮）。
        //    必须排在召唤之前（LION_GROW 15 < XIE_SUMMON 16）。
        {
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: L.ROUND_START.LION_GROW,
            handler(ctx, data) {
                const xiexun = ctx.holder;
                const myTeam = teamOf(xiexun, ctx.A, ctx.B);
                const summon = requireSkillParams('金毛狮王谢逊', 'summonLion');
                const cubs = myTeam.filter(u => isLionCubUnit(u) && u.alive && u.pos && (getEffectInstance(u, 'lionOwner') || {}).ownerUid === xiexun.uid);
                const growRng = getBattleRng();
                for (const cub of cubs) {
                    if (growRng.next() >= summon.grow.prob) continue;
                    const spec = cub.pos <= summon.grow.frontMax ? summon.grow.front : summon.grow.back;
                    const bonus = getRoleBonus(spec.role);
                    const tgtAtk = spec.atk + bonus.atk;
                    const tgtDef = spec.def + bonus.def;
                    const tgtMaxHp = spec.maxHp + bonus.maxHp;
                    const atkDelta = tgtAtk - summon.cub.atk;
                    const defDelta = tgtDef - summon.cub.def;
                    const maxHpDelta = tgtMaxHp - summon.cub.maxHp;
                    addMod(cub, 'atk', { source: '幼狮成长', value: atkDelta, ttl: 'permanent', group: 'lionGrow', op: 'add', kind: 'growth' });
                    addMod(cub, 'def', { source: '幼狮成长', value: defDelta, ttl: 'permanent', group: 'lionGrow', op: 'add', kind: 'growth' });
                    addMod(cub, 'maxHp', { source: '幼狮成长', value: maxHpDelta, ttl: 'permanent', group: 'lionGrow', op: 'add', kind: 'growth' });
                    refreshMaxHp(cub, null, '幼狮成长');
                    cub.name = spec.name;
                    cub.role = spec.role;
                    cub.m = spec.m;
                    applyHeroFlags(cub);
                    setUnitKind(cub, UNIT_KINDS.NORMAL);
                    emitEvent(cub, UNIT_EVENT_TYPES.HP_CHANGE, { hp: cub.hp, maxHp: cub.maxHp, alive: cub.alive, role: cub.role, atk: getStat(cub, 'atk'), def: getStat(cub, 'def') });
                    if (data && data.log) {
                        data.log.push({ factType: FACT_TYPES.LION_GROW, data: { name: spec.name, unitName: spec.name, unitUid: cub.uid, pos: cub.pos, atk: tgtAtk, def: tgtDef, maxHp: tgtMaxHp, atkDelta, defDelta, maxHpDelta } });
                    }
                }
            }
        },
        // ② 召唤：每回合开始 prob 概率，在随机空位召唤 1 只幼狮（落点随机 → 成长方向随机；无空位则不召）
        {
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: L.ROUND_START.XIE_SUMMON,
            handler(ctx, data) {
                const xiexun = ctx.holder;
                if (!xiexun.alive) return;
                const myTeam = teamOf(xiexun, ctx.A, ctx.B);
                const summon = requireSkillParams('金毛狮王谢逊', 'summonLion');
                const rng = getBattleRng();
                const missCount = (getEffectInstance(xiexun, 'xieSummonPity') || {}).count || 0;
                const probStep = summon.probStep != null ? summon.probStep : 0.2;
                const hpBonus = summon.summonMaxHpBonus != null ? summon.summonMaxHpBonus : 10;
                const curProb = Math.min(1, summon.prob + missCount * probStep);
                if (rng.next() >= curProb) { addEffectInstance(xiexun, 'xieSummonPity', { owner: xiexun.name, label: '幼狮召唤保底', count: missCount + 1, rounds: 0 }); return; }
                const pos = pickFreePos(myTeam, rng);
                if (pos == null) { addEffectInstance(xiexun, 'xieSummonPity', { owner: xiexun.name, label: '幼狮召唤保底', count: missCount + 1, rounds: 0 }); return; }
                const cub = spawnUnit(myTeam, summon.cub.name, summon.cub.m, summon.cub.role, pos,
                    { atk: summon.cub.atk, def: summon.cub.def, maxHp: summon.cub.maxHp, skipRoleBonus: summon.cub.skipRoleBonus },
                    xiexun.camp);
                addEffectInstance(cub, 'lionOwner', { owner: xiexun.name, label: '狮群归属', ownerUid: xiexun.uid, rounds: 0 });
                removeEffectInstance(xiexun, 'xieSummonPity');
                addMod(xiexun, 'maxHp', { source: '召唤狮子', value: hpBonus, ttl: 'permanent', group: 'xieXunSummonHp', op: 'add', kind: 'passive' });
                refreshMaxHp(xiexun, null, '召唤狮子');
                emitHpChange(xiexun);
                if (data && data.log) {
                    data.log.push({ factType: FACT_TYPES.SUMMON_UNIT, data: { summonName: cub.name, summonUid: cub.uid, pos, byName: xiexun.name, byUid: xiexun.uid } });
                }
            }
        },
        // ③ 雄狮·振奋：雄狮命中后，己方全体存活角色（含雄狮自己、谢逊）永久 +atkPerHit 攻。
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.LION_INSPIRE,
            handler(ctx, data) {
                const xiexun = ctx.holder;
                const myTeam = teamOf(xiexun, ctx.A, ctx.B);
                const inspire = requireSkillParams('金毛狮王谢逊', 'lionInspire');
                const lion = data.unit;
                if (!lion || !lion.isLionMale || !lion.alive) return;
                if ((getEffectInstance(lion, 'lionOwner') || {}).ownerUid !== xiexun.uid) return;
                const gain = inspire.atkPerHit;
                const targets = getBenefitTargets(myTeam).filter(u => !isLionCubUnit(u));
                if (targets.length === 0) return;
                pushSkillAnnounce(data.log, lion, '雄狮振奋', `🦁 雄狮振奋！己方全体攻 +${fmtNum(gain)}`, { line: false, floatText: '🦁雄狮振奋！', floatUid: lion.uid, voiceCue: { name: '金毛狮王谢逊', event: 'inspire' } });
                const inspireTargets = [];
                for (const t of targets) {
                    addMod(t, 'atk', { source: '振奋', value: gain, ttl: 'permanent', group: 'lionInspire', op: 'add', kind: 'buff' });
                    inspireTargets.push({ unitName: t.name, uid: t.uid, atkDelta: gain });
                    emitHpChange(t);
                }
                if (data.log) {
                    data.log.push({ factType: FACT_TYPES.LION_INSPIRE, data: { unitName: lion.name, targets: inspireTargets } });
                }
                pushInfo(data, `<span class="gold">🦁 雄狮振奋！己方全体攻击力 +${fmtNum(gain)}</span>`);
            }
        },
        // ④ 母狮·随动：母狮命中后，其他雄狮/母狮与谢逊各随动攻击一次，打母狮同一个目标。
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.LION_FOLLOW,
            handler(ctx, data) {
                const xiexun = ctx.holder;
                const myTeam = teamOf(xiexun, ctx.A, ctx.B);
                const lioness = data.unit;
                if (!lioness || !lioness.isLioness || !lioness.alive) return;
                if ((getEffectInstance(lioness, 'lionOwner') || {}).ownerUid !== xiexun.uid) return;
                if (isStateLinkAttack(lioness)) return;
                const target = data.target;
                if (!target || !target.alive || isPendingDeath(target)) return;
                const mates = myTeam.filter(u => u.alive && u.uid !== lioness.uid && !isLionCubUnit(u) && (u.isLionMale || u.isLioness || u.isXieXun))
                    .sort((a, b) => a.pos - b.pos);
                if (mates.length === 0) return;
                if (!data.extraRequests) data.extraRequests = [];
                for (const m of mates) {
                    data.extraRequests.push({
                        unit: m,
                        targetUid: target.uid,
                        reason: 'lionFollow',
                        actedMode: 'restore',
                        actedSnapshot: isActed(m),
                        priority: 44
                    });
                }
                pushInfo(data, `<span class="gold">🦁 母狮长啸！${mates.map(m => m.name).join('、')} 随动出击！</span>`);
            }
        },
        // ── 群狮血誓 ① 触发当回合补狮：雄狮/母狮/幼狮缺哪个补哪个 ──
        {
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: L.ROUND_START.XIE_SUMMON + 1,
            handler(ctx, data) {
                const xiexun = ctx.holder;
                if (!xiexun.alive) return;
                const team = teamOf(xiexun, ctx.A, ctx.B);
                if (!_hasVow(team)) return;
                const vowBuff = (team._activeBuffs || []).find(b => b.key === BUFF_TYPES.LION_VOW);
                if (!vowBuff || vowBuff._vowSpawned) return;
                vowBuff._vowSpawned = true;
                const hasMale = team.some(u => u.alive && u.isLionMale);
                const hasLioness = team.some(u => u.alive && u.isLioness);
                const hasCub = team.some(u => u.alive && isLionCubUnit(u));
                const spawnList = [];
                const FRONT = [1, 2, 3, 4, 5, 6];
                const BACK = [7, 8, 9];
                const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9];
                if (!hasMale) spawnList.push({ name: '雄狮', role: ROLE_TYPES.WARRIOR, atk: 18, def: 12, maxHp: 50, zone: FRONT });
                if (!hasLioness) spawnList.push({ name: '母狮', role: ROLE_TYPES.RANGED, atk: 20, def: 16, maxHp: 85, zone: BACK });
                if (!hasCub) spawnList.push({ name: '幼狮', role: ROLE_TYPES.DEFENDER, atk: 0, def: 4, maxHp: 40, skipRoleBonus: true, zone: ALL });
                const rng = getBattleRng();
                for (const spec of spawnList) {
                    const freeAll = ALL.filter(p => !team.some(u => u.alive && u.pos === p));
                    const freeZone = freeAll.filter(p => spec.zone.includes(p));
                    const free = freeZone.length > 0 ? freeZone : freeAll;
                    if (free.length === 0) break;
                    const pos = free[rng.nextInt(0, free.length - 1)];
                    const lion = spawnUnit(team, spec.name, 50, spec.role, pos, spec, xiexun.camp);
                    if (spec.name === '幼狮') setUnitKind(lion, UNIT_KINDS.LION_CUB);
                    else if (spec.name === '雄狮') lion.isLionMale = true;
                    else lion.isLioness = true;
                    addEffectInstance(lion, 'lionOwner', { owner: xiexun.name, label: '狮群归属', ownerUid: xiexun.uid, rounds: 0 });
                    if (data.log) pushFact(data.log, FACT_TYPES.SUMMON_UNIT, { summonName: lion.name, summonUid: lion.uid, pos, byName: xiexun.name, byUid: xiexun.uid });
                    if (data.log) pushSkillAnnounce(data.log, xiexun, '群狮血誓', `🦁 群狮血誓：${xiexun.name} 召唤 ${spec.name}！`, { floatText: '🦁', floatUid: xiexun.uid, voiceCue: { name: '金毛狮王谢逊', event: 'summon' } });
                    else pushInfo(data, `<span class="gold">🦁 群狮血誓：${xiexun.name} 召唤 ${spec.name}！</span>`);
                }
            }
        },
        // ── 群狮血誓 ② 伤害计算阶段砍半：狮子只吃一半、谢逊吃另一半 ──
        {
            when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
            priority: L.BEFORE_DAMAGE_CALC.LION_VOW_SHARE,
            handler(ctx, data) {
                const xiexun = ctx.holder;
                if (!xiexun.alive) return;
                const target = data.target;
                if (!target || !target.alive) return;
                if (!(target.isLionMale || target.isLioness || isLionCubUnit(target))) return;
                if (!_hasVow(teamOf(xiexun, ctx.A, ctx.B))) return;
                if (!data.declarations) data.declarations = [];
                data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: VOW_SHARE_RATIO, source: xiexun, label: '群狮血誓' });
            }
        },
        // ── 群狮血誓 ③ 伤害落地后：谢逊承担狮子实际吃到的那一半 ──
        {
            when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
            priority: L.AFTER_DAMAGE_APPLIED.LION_VOW_SHARE,
            handler(ctx, data) {
                const xiexun = ctx.holder;
                if (!xiexun.alive) return;
                const target = data.target;
                if (!target || !target.alive) return;
                if (!(target.isLionMale || target.isLioness || isLionCubUnit(target))) return;
                if (!_hasVow(teamOf(xiexun, ctx.A, ctx.B))) return;
                const settlement = readAttackSettlement(data, '326 群狮血誓');
                const share = Math.floor(settlement.hpLossApplied || 0);
                if (share <= 0) return;
                applyStatChange(xiexun, 'hp', -share, xiexun, '群狮血誓·分担');
                if (data.log) pushSkillAnnounce(data.log, xiexun, '群狮血誓', `🦁 群狮血誓：${xiexun.name} 替 ${target.name} 分担 ${share} 点伤害`, { floatText: `🦁-${share}`, floatUid: xiexun.uid });
            }
        }
    ]
});