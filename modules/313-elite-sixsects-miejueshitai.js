import { isStateLinkAttack } from '../core/218-state-keys.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
// modules/313-elite-sixsects-miejueshitai.js — 六大派精英「灭绝师太」：反击 / 追击 / 峨眉掌法 / 三击吸血 / 召唤周芷若
// 预估字节数：约 18 KB（18231 字节）
// V7.1.4 | 2027-01-01 第十六批：待召唤周芷若落位（原 _pendingZhouPos）迁入效果实例 pendingZhouPos.pos
// V7.1.3 | 2026-12-30 P0 核心去角色化：注册灭绝出手计数冻结徽章提供器
// V7.1.2 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V7.1.1 | 2026-12-29 灭绝三剑出手计数（原 _attackCount）迁入效果实例 miejueAttackCount.count
// V7.1.0 | 2026-12-28 第二十二批收尾：删除残留 legacyWrap 壳卡（第 22 批已删 createMieJueShiTaiComponent 改真技能卡，尾部旧壳卡仍引用已删函数 → 灭绝师太在场回合安装期 ReferenceError）；同步清掉仅该壳卡使用的 eventBus 导入；8 触发器逻辑零改。
// V6.29.10 | 2026-12-23 灭绝三击 info 行挂非枚举 voiceCue，供 305 精准触发语音
// V6.29.11 | 2026-12-25 #413：补登版本日志行（VER 已升，日志行漏写；逻辑零动）
import { isActed, isPendingDeath } from '../core/218-state-keys.js';
export const VER = 'modules/313-elite-sixsects-miejueshitai.js V7.1.4';
import { subscribeSignal } from '../infra/101-event-bus.js';
import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { CONFIG, getSkillParams } from '../core/201-config-5v5.js';
import { spawnUnit, findFreePos } from '../core/205-battle-horse.js';
import { getBattleRng, previewHeal } from '../core/214-battle-shared.js';
import { EFFECT_TYPES, registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, FACT_TYPES, CAMP_TYPES, ROLE_TYPES, BUFF_TYPES, MECHANIC_TYPES, MECHANIC_META } from '../infra/106-battle-enums.js';
import { pushInfo, pushSkillAnnounce, pushGroupTailAnnounce, selfOrFindAlive, requireSkillParams, requireField } from './305-elite-helpers.js';
import { withAbilityFrame, noteEffect } from '../core/247-ability-context.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { teamOf } from '../core/203-battle-utils.js';
import { getEffectInstance, addEffectInstance, hasEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
import { registerFrozenBadgeProvider } from '../core/219-mechanic-registry.js';

// 灭绝师太（六大派·峨眉掌门·战士·M115）：反击 / 跟随攻击 / 每第三次攻击 / 召唤周芷若
// 新增，作为新第七关精英。四技能分工：
//   反击、每第三次攻击 → 本组件闭环（日志走 group.data.entries 的 { type:'info', text }）
//   跟随攻击 → 走 content mechanics 的 followAttack 声明（core/216 安装）。
//     队友是任意普通单位、没法逐个登记，所以声明挂在灭绝自己名下，而不是像玄冥联动那样挂在攻击者名下。
//   召唤周芷若 → 队友或她本人阵亡时在原位置召唤（全场 1 次），落位时机见下方 flushZhouSummon

// 灭绝师太出手计数的繁体轮换表：第 1/2/3 次依次「壹/貳/參」，第 4 次回到「壹」
const CN_NUM_TRA = ['壹', '貳', '參'];

// 召唤周芷若的统一落位入口：V6.28.0 起在死亡当帧（ON_UNIT_DEATH 记位后）当场调用；
//   同格「尸体 + 周芷若」由 render/403 保证「尸体优先渲、3 秒清尸后才露人」，不必等尸体被移除。
//   待落位标记写灭绝自己的 state（battle 级、跨回合克隆保留），不写队伍数组：
//   队伍数组每回合都会重新 map 出来（core/210 createRoundStepper），数组级标记过不了回合边界。
//   组件级 BEFORE_STATE_TRANSITION 监听保留作兜底（正常路径当场已召、anchor=-1 直接 return）。
function getPendingZhouPos(miejue) {
    const p = getEffectInstance(miejue, 'pendingZhouPos');
    return (p && typeof p.pos === 'number') ? p.pos : -1;
}
function flushZhouSummon(miejue, team, log) {
    const anchor = getPendingZhouPos(miejue);
    if (anchor < 0) return;
    removeEffectInstance(miejue, 'pendingZhouPos');
    // 名额跨实例共享（多实例化）：双灭绝时任一灭绝召过即全场封顶（周芷若全场仅 1 只），
    //   查全队所有灭绝（含阵亡者，state 跨回合克隆保留）——原设计「全场仅 1 次」不因补员而翻倍
    if (team.some(u => u.isMieJueShiTai && hasEffectInstance(u, 'summonedZhou'))) return;
    if (team.some(u => u.isZhouZhiruo && u.alive)) return;
    const summon = getSkillParams('灭绝师太', 'summonZhou');
    if (!summon) return;
    // 落位避让活人（与 modules/302 蛛落同一口径）：以阵亡者原格为 anchor 做「原格+1 环形顺延」
    //   （7→8,9,1,2,3,4,5,6），交给 core/205 findFreePos 取第一个空位——它只算 alive 占位，所以尸体不算占格，
    //   保留「周芷若与尸体同格、render 尸体优先」的既有设计；但拒马/狮子/其他召唤物这些活着的单位必须避让。
    //   旧版直接落原格，而回合开始 spawnHorse 可能恰好刷进刚空出的格（fuzz seed159 关7 r2「周芷若 与 拒马 同占格 7」）。
    const order = [];
    for (let i = 0; i < 9; i++) order.push(((anchor - 1 + i) % 9) + 1);
    const landPos = findFreePos(team, order);
    if (landPos == null) return; // 9 格全被活人占：放弃本次落位（同 spawnHorse 口径），绝不允许两个活人同格
    const zhou = spawnUnit(team, '周芷若', summon.m, ROLE_TYPES.WARRIOR, landPos, null, miejue.camp);
    addEffectInstance(miejue, 'summonedZhou', { owner: miejue.name, label: '已召唤周芷若', rounds: 0 });
    if (log) {
        log.push({ factType: FACT_TYPES.SUMMON_UNIT, data: { summonName: zhou.name, summonUid: zhou.uid, pos: landPos, byName: '灭绝师太', byUid: miejue.uid, voiceCue: { name: '灭绝师太', event: 'summon' } } });
    }
}

// （V6.28.0 已移除跨回合 ON_ROUND_START 兜底：core/210 每回合 clearAll()，模块顶层监听器活不过
//   第一回合，从未生效过；改为在 ON_UNIT_DEATH 里当场召唤，避免回合末暴毙不触发）

// 2026-12-28 线A-3：灭绝师太由 legacyWrap 拆成真技能卡（8 个触发器逐条等价，ctx.holder 认主，参数/队伍按每回合实时取）
registerAbilityCard({
    id: 'mieJueShiTai.eMeiShouWang',
    owner: '灭绝师太',
    label: '峨眉掌门',
    triggers: [
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.MIEJUE_COUNTER,
            handler(ctx, data) {
                const miejue = ctx.holder;
                if (!miejue || !miejue.isMieJueShiTai) return;
                if (data.target !== miejue || !miejue.alive || isPendingDeath(miejue)) return;
                const attacker = data.unit;
                if (!attacker || !attacker.alive || attacker === miejue) return;
                const counter = requireSkillParams('灭绝师太', 'counterAttack');
                if (getBattleRng().next() >= requireField(counter, 'prob', '灭绝师太.counterAttack')) return;
                if (!data.extraRequests) data.extraRequests = [];
                data.extraRequests.push({
                    unit: miejue, targetUid: attacker.uid, reason: 'counterAttack', dmgRatio: counter.dmgRatio,
                    actedMode: 'restore', actedSnapshot: isActed(miejue), priority: 12,
                    infoText: `<span class="gold">🗡 灭绝师太反击 ${attacker.name}！（伤害×${counter.dmgRatio}）</span>`
                });
            }
        },
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.MIEJUE_COUNTER,
            handler(ctx, data) {
                const miejue = ctx.holder;
                if (!miejue || !miejue.isMieJueShiTai || !miejue.alive || isPendingDeath(miejue)) return;
                const guard = CONFIG.BUFFS[BUFF_TYPES.MIEJUE_GUARD];
                if (!guard) return;
                const myTeam = teamOf(miejue, ctx.A, ctx.B);
                const buffs = (myTeam && myTeam._activeBuffs) || [];
                if (!buffs.some(b => b && b.key === BUFF_TYPES.MIEJUE_GUARD)) return;
                const attacker = data.unit;
                const target = data.target;
                if (!attacker || !attacker.alive || attacker === miejue) return;
                if (!target || target.camp !== miejue.camp || target.uid === miejue.uid) return;
                if (getBattleRng().next() >= requireField(guard, 'guardChance', 'buffs.miejueGuard')) return;
                if (!data.extraRequests) data.extraRequests = [];
                data.extraRequests.push({
                    unit: miejue, targetUid: attacker.uid, reason: 'miejueGuardCounter', dmgRatio: 0.8,
                    actedMode: 'restore', actedSnapshot: isActed(miejue), priority: 30
                });
                pushGroupTailAnnounce(data.group, miejue, '峨眉守望', `⚔️ 峨眉守望：${miejue.name} 反击 ${attacker.name}（伤害×0.8）`, { floatText: '⚔️', floatUid: miejue.uid }, data.log);
            }
        },
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.MIEJUE_CHASE,
            handler(ctx, data) {
                const miejue = ctx.holder;
                if (!miejue || !miejue.isMieJueShiTai || data.unit !== miejue || !miejue.alive || isPendingDeath(miejue)) return;
                const chase = requireSkillParams('灭绝师太', 'chaseAttack');
                const t = data.target;
                if (!t || !t.alive || isPendingDeath(t)) return;
                if (getBattleRng().next() >= requireField(chase, 'prob', '灭绝师太.chaseAttack')) return;
                if (!data.extraRequests) data.extraRequests = [];
                data.extraRequests.push({
                    unit: miejue, targetUid: t.uid, reason: 'chaseAttack', dmgRatio: chase.dmgMultiplier,
                    actedMode: 'restore', actedSnapshot: isActed(miejue), priority: 12
                });
                pushInfo(data, `<span class="gold">⚡ 灭绝师太追击 ${t.name}！（伤害×${chase.dmgMultiplier}）</span>`);
            }
        },
        {
            when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
            priority: L.BEFORE_DAMAGE_CALC.MIEJUE_NORMAL_MULT,
            handler(ctx, data) {
                const miejue = ctx.holder;
                if (!miejue || !miejue.isMieJueShiTai || data.unit !== miejue || !miejue.alive) return;
                if (miejue.state._extraDmgRatio > 0) return;
                const normal = requireSkillParams('灭绝师太', 'normalAttack');
                data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: normal.dmgMultiplier, source: miejue, label: '峨眉掌法' });
            }
        },
        {
            when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
            priority: L.BEFORE_DAMAGE_CALC.MIEJUE_THIRD_MULT,
            handler(ctx, data) {
                const miejue = ctx.holder;
                if (!miejue || !miejue.isMieJueShiTai || data.unit !== miejue || !miejue.alive) return;
                const third = requireSkillParams('灭绝师太', 'thirdStrike');
                const isThirdHit = ((((getEffectInstance(miejue, 'miejueAttackCount') || {}).count || 0) + 1) % third.interval) === 0;
                if (!isThirdHit) return;
                withAbilityFrame({ abilityId: 'miejue.thirdStrike', owner: '灭绝师太', label: '灭绝三击', holder: miejue, log: data.log }, () => {
                    data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: third.dmgMultiplier, source: miejue, label: '灭绝三击' });
                    noteEffect('damageMod', { label: '灭绝三击', value: third.dmgMultiplier, targetUid: miejue.uid, targetName: miejue.name });
                });
            }
        },
        {
            when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
            priority: L.AFTER_DAMAGE_APPLIED.MIEJUE_THIRD_LEECH,
            handler(ctx, data) {
                const miejue = ctx.holder;
                if (!miejue || !miejue.isMieJueShiTai || data.unit !== miejue || !miejue.alive) return;
                const third = requireSkillParams('灭绝师太', 'thirdStrike');
                const settlement = readAttackSettlement(data, '313 灭绝三击吸血');
                if ((!settlement.dmg || settlement.dmg <= 0) && !settlement.shielded) return;
                const prevAtkN = (getEffectInstance(miejue, 'miejueAttackCount') || {}).count || 0;
                const isThird = ((prevAtkN + 1) % third.interval) === 0;
                addEffectInstance(miejue, 'miejueAttackCount', { owner: miejue.name, label: '出剑计数', count: prevAtkN + 1, rounds: 0 });
                const count = prevAtkN + 1;
                if (data.group && data.group.data) {
                    data.group.data.miejueCountText = CN_NUM_TRA[(count - 1) % 3];
                    data.group.data.miejueHint = `<span class="gold small">（第 ${count} 次出手）</span>`;
                }
                if (!isThird) return;
                const leechVal = Math.floor(settlement.dmg * third.leechRatio);
                const capped = Math.max(0, Math.floor(Math.min(leechVal, miejue.maxHp - miejue.hp)));
                const actualHeal = previewHeal(miejue, capped);
                const hpBefore = miejue.hp;
                if (!data.declarations) data.declarations = [];
                data.declarations.push({ type: EFFECT_TYPES.LEECH, value: leechVal, source: miejue });
                if (data.group && data.group.data) data.group.data.miejueLeech = actualHeal;
                const mutedTag = actualHeal < capped ? '（治疗被削减）' : '';
                pushInfo(data, `<span class="gold">🩸 灭绝三击：第 ${count} 次出手，回复 ${fmtNum(actualHeal)} 点${mutedTag}，生命 ${fmtNum(hpBefore)} → ${fmtNum(hpBefore + actualHeal)}</span>`, { voiceCue: { name: '灭绝师太', event: 'third' } });
            }
        },
        {
            when: SIGNAL_TYPES.ON_UNIT_DEATH,
            priority: L.ON_UNIT_DEATH.MIEJUE_RECORD,
            handler(ctx, data) {
                const miejue = ctx.holder;
                if (!miejue || !miejue.isMieJueShiTai) return;
                const myTeam = teamOf(miejue, ctx.A, ctx.B);
                if (!myTeam) return;
                if (myTeam.some(u => u.isMieJueShiTai && hasEffectInstance(u, 'summonedZhou')) || getPendingZhouPos(miejue) >= 0) return;
                const dead = (data.deadUnits || []).find(u => myTeam.includes(u));
                if (!dead || dead.pos == null) return;
                addEffectInstance(miejue, 'pendingZhouPos', { owner: miejue.name, label: '待召唤周芷若', pos: dead.pos, rounds: 0 });
                flushZhouSummon(miejue, myTeam, data.log);
            }
        },
        {
            when: SIGNAL_TYPES.BEFORE_STATE_TRANSITION,
            priority: L.BEFORE_STATE_TRANSITION.MIEJUE_SUMMON,
            handler(ctx, data) {
                const miejue = ctx.holder;
                if (!miejue || !miejue.isMieJueShiTai) return;
                const myTeam = teamOf(miejue, ctx.A, ctx.B);
                if (myTeam) flushZhouSummon(miejue, myTeam, data.log);
            }
        }
    ]
});
// —— 跟随攻击（followAttack）：任意队友命中后，chance 概率由跟随者打同一目标，无每回合上限 ——
// 与玄冥联动的方向相反——联动是「攻击者声明带谁跟随」，队友固定；这里是「跟随者声明跟所有人」，
// 队友是任意单位、没法逐个登记，所以声明挂在跟随者名下。
// dmgRatio（可选）：跟随那手的伤害系数（如 0.6）——「越白嫖的出手越弱」。
//   不配 = 全额，跟随机制对其他角色仍可用。系数由 core/209 进额外攻击前写 state、伤害计算统一乘。
// 防乒乓：跟随攻击自身会走 AFTER_ATTACK，core/209 对 reason:'followAttack' 置 _isLinkAttack，
// 这里开头同样判 _isLinkAttack，保证一次额外攻击不会再触发一次跟随。
export const followAttackHandler = {
    // 契约与原 LOCAL_MECHANIC_FIELDS 一致：dmgRatio 是可选字段（不配 = 全额），不进 schema 强校验
    fields: { chance: 'number' },
    install({ decl }) {
        const meta = MECHANIC_META[MECHANIC_TYPES.FOLLOW_ATTACK];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority,
            handler: (data) => { submitFollowAttack(data, decl); }
        });
    }
};

function submitFollowAttack(data, decl) {
    const { unit, target, dmg, allySide } = data;
    if (!unit || isStateLinkAttack(unit) || dmg <= 0 || !target || !target.alive) return;
    // 同名多实例：每只存活灭绝各自独立掷骰，都可能跟随（多只可在同一次命中共出）
    const followers = allySide.filter(u => u && u.name === decl.name && u.alive && u.uid !== unit.uid);
    if (followers.length === 0) return;
    const chance = requireField(decl, 'chance', '灭绝师太.followAttack');
    for (const follower of followers) {
        if (getBattleRng().next() >= chance) continue;
        if (data.group && data.group.data && data.group.data.entries) {
            const ratioText = decl.dmgRatio != null ? `（伤害×${decl.dmgRatio}）` : '';
            data.group.data.entries.push({ type: 'info', text: `<span class="gold">🐺 ${follower.name} 跟随 ${unit.name} 出手！${ratioText}</span>` });
        }
        if (!data.extraRequests) data.extraRequests = [];
        data.extraRequests.push({
            unit: follower,
            targetUid: target.uid,
            reason: 'followAttack',
            dmgRatio: decl.dmgRatio ?? null,
            actedMode: 'restore',
            actedSnapshot: isActed(follower),
            priority: 45
        });
    }
}

registerFrozenBadgeProvider('miejueAttackCountBadge', (u) => ({
    attackCount: (getEffectInstance(u, 'miejueAttackCount') || { count: 0 }).count || 0
}));
