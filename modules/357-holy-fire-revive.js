// modules/357-holy-fire-revive.js — 圣火不熄复活实现（记名额/落位复活/回合兜底/注册），从 modules/351 拆出
// 预估字节数：约 12.9 KB（12867 字节）
// V1.0.3 | 2027-01-01 圣火不熄同一单位每局只复活一次：团队/独立名额均跳过已复活单位
// V1.0.2 | 2026-12-29 圣火团队/独立名额标记、使用次数与复活账（原 _holyFire 族4键）迁入效果实例 holyFireLedger
// V1.0.1 | 2026-12-29 圣火复活清卵修正判定改读 isInSpiderEgg
// V1.0.0 | 2026-12-23 从 modules/351-team-hex-effects.js 拆出圣火不熄复活
import { setActed, isPendingDeath } from '../core/218-state-keys.js';
export const VER = 'modules/357-holy-fire-revive.js V1.0.3';
import { isHorseUnit, isXiaoZhaoBrotherUnit, isSummonUnit } from '../core/232-unit-kind.js';

import { eventBus, registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { fmtNum, pushFact } from '../infra/102-core-utils.js';
import { SIGNAL_TYPES, FACT_TYPES, BUFF_TYPES, ROLE_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { CONFIG, getGameData, getSkillParams, getBrotherHexEnhance, requireBuffField } from '../core/201-config-5v5.js';
import { getRoleBonus } from '../core/202-unit.js';
import { hasBuff, isEffectivelyAlive, hasBrotherPermanent, isBrotherHerselfWithPermanent, teamOf, isTeamHexExcluded } from '../core/203-battle-utils.js';
import { emitHpChange, applyStatChange, refreshMaxHp, query, addMod, removeModsByGroup, recordHpAudit, stealHealByHook, setHpLossHook, isSisterHexEnhanced } from '../core/214-battle-shared.js';
import { findFreePos } from '../core/205-battle-horse.js';
import { isInSpiderEgg } from './380-xiaozhao-brother-helpers.js';
import { getEffectInstance, addEffectInstance } from '../core/248-effect-instances.js';
const hfOf = (u) => (u ? getEffectInstance(u, 'holyFireLedger') : null) || {};
const setHf = (u, patch) => { addEffectInstance(u, 'holyFireLedger', Object.assign({ owner: u.name, label: '圣火令名额账本', rounds: 0 }, patch)); };
const alreadyRevived = (u) => (hfOf(u).revives || []).length > 0;

const C = CONFIG;
// 圣火不熄（海克斯·死亡交互）：每局首次己方（非巨马）单位阵亡 → 该单位原地复活。
//   时机复用「灭绝召唤周芷若」的两段式：当帧只记死位（当帧复活会顶掉死亡特效），
//   落位延到下一个行动步 BEFORE_STATE_TRANSITION；回合最后一手阵亡没有下一步，由 ON_ROUND_START 兜底。
//   与灭绝的关键区别：复活对象＝原单位本体，不调 spawnUnit 新建。
//   与 小昭·妹飞天/结茧 的分工：那套钩在 ON_BEFORE_DEATH（当场清 _pendingDeath 取消死亡，根本走不到
//   ON_UNIT_DEATH），所以「能保命就保命、保不住（真死）才轮到海克斯」——两者不会同帧抢触发。
export function submitHolyFireRecord(data) {
    const teams = [data.allySide, data.enemySide].filter(Boolean);
    // 按死者认领名额：先确定死的是谁、属于哪支队伍，再查那支队伍有没有圣火。
    // 名额只给「真角色」：拒马与召唤物阵亡不占名额。
    const owner = teams.find(t => (data.deadUnits || []).some(u => u && t.includes(u) && !isHorseUnit(u) && !isSummonUnit(u) && u.pos != null)
        && hasBuff(t._activeBuffs || [], BUFF_TYPES.HOLY_FIRE));
    if (owner) {
        // 名额：普通版 1 次；姊强化 reviveCount 可到 2 次。按队伍求和（已用 + 待复活占用），
        //   _holyFireUses 记在阵亡者本人 state（跨回合存活），故同一人第二次阵亡也能累加。
        const hfEnh = isSisterHexEnhanced(owner) ? (getSkillParams('小昭', 'hexEnhance').holyFire || null) : null;
        const reviveCount = (hfEnh && hfEnh.reviveCount != null) ? hfEnh.reviveCount : 1;
        const usedCount = owner.reduce((n, u) => n + ((hfOf(u).uses || 0) + (hfOf(u).teamMark === 'pending' ? 1 : 0)), 0);
        const pendingExists = owner.some(u => hfOf(u).teamMark === 'pending');
        if (!pendingExists && usedCount < reviveCount) {
            const victim = (data.deadUnits || []).find(u => u && owner.includes(u) && !isHorseUnit(u) && !isSummonUnit(u) && !alreadyRevived(u));
            if (victim && victim.pos != null) setHf(victim, { teamMark: 'pending' });
        }
    }
    // 妹永久补 holyFire：小昭·妹自己阵亡，独立名额再复活一次。
    for (const team of teams) {
        const bro = (data.deadUnits || []).find(u => u && team.includes(u) && isXiaoZhaoBrotherUnit(u) && !isHorseUnit(u) && !isSummonUnit(u));
        if (!bro || bro.pos == null || alreadyRevived(bro)) continue;
        if (hfOf(bro).teamMark === 'pending') continue;
        const bsm = hfOf(bro).selfMark; if (bsm === 'pending' || bsm === 'used') continue;
        // 用 isBrotherHerselfWithPermanent 而非 hasBrotherPermanent：bro 已阵亡（alive=false），后者恒 false 会废掉独立复活名额
        if (!isBrotherHerselfWithPermanent(bro, BUFF_TYPES.HOLY_FIRE)) continue;
        setHf(bro, { selfMark: 'pending' });
    }
}

function reviveHolyFireUnit(u, team, log, slot) {
        // 复活前补账（体检转交，保守方案）：毒 DOT 等在回合开始把血打到 0 只停成 _pendingDeath，
    //   若在 resolveDeaths 之前被复活，_pendingDeath 会被直接清掉、死亡永不再结算 → 该 uid 从未被登记死亡。
    //   这里在复活动作之前补一条 UNIT_DEATH（零时机变化：不改判死/不改结算顺序）。
    //   _pendingDeath 仍为真 ⇒ 从未走过 resolveDeaths，不会与正式死亡登记重复。
    if (Array.isArray(log) && isPendingDeath(u) && u.hp <= 0) {
        pushFact(log, FACT_TYPES.UNIT_DEATH, {
            uid: u.uid, name: u.name, camp: u.camp,
            reason: '复活前补账（待死未结算）', hpBefore: u.hp, hpAfter: u.hp
        });
    }
    if (slot === 'self') setHf(u, { selfMark: 'used' }); else setHf(u, { teamMark: 'used' });
        // 姊增强接线：复活方小昭·姊存活在场 → 回血 40%→60%（hexEnhance.holyFire）
    const enhance = isSisterHexEnhanced(team) ? (getSkillParams('小昭', 'hexEnhance').holyFire || null) : null;
    // 妹永久名额（slot='self'）回血固定 30%（content.buffs.holyFire.brotherReviveRatio），
    //   不吃姊增强——与「永久版一律用团队基础值」的既定口径一致（圣火令/摄魂同款）
    // 妹独立名额（slot='self'）回血率唯一真源 = 201 brother.holyFire.reviveRatio（缺则炸）；
    //   团队名额（slot 非 self）有姊强化走姊表，否则回落普通版
    let ratio;
    let reviveTier;
    if (slot === 'self') {
        const brotherHFEnh = getBrotherHexEnhance('holyFire');
        if (!brotherHFEnh || brotherHFEnh.reviveRatio == null) {
            throw new Error('002-hex-enhance.json 缺 brother.holyFire.reviveRatio');
        }
        ratio = brotherHFEnh.reviveRatio;
        reviveTier = 1;               // 妹独立名额每局 1 次，档位恒第 1 次
    } else {
        // 姊强化：首复活 70% / 次复活 40%（读 002 sister.holyFire，按**全队**已复活次数选档）；无强化回落普通版
        //   档位必须按队伍累计：名额（reviveCount=2）是队伍级的，若按被复活者自己的 _holyFireUses 选档，
        //   第二个复活的角色仍会拿到 70%（2026-11-14 实机：张中 复活回 109，应为 40%）。
        const used = (team || []).reduce((n, x) => n + (hfOf(x).uses || 0), 0);
        ratio = enhance
            ? (used === 0 ? (enhance.firstReviveRatio != null ? enhance.firstReviveRatio : 1.0)
                          : (enhance.secondReviveRatio != null ? enhance.secondReviveRatio : 0.7))
            : requireBuffField('holyFire', 'reviveRatio');
        setHf(u, { uses: used + 1 });
        reviveTier = used + 1;        // 第几次复活（体检按档位反推 70% / 40%）
    }
    // 落位取格：原格若被活人占（召唤物/换位挤进来）→ core/205 findFreePos 按「原格+1 环形顺延」取首个空位
    //   （findFreePos 只算 alive 占位、尸体不占格，故通常直接原地复活）
    let landPos = u.pos;
    if (team.some(o => o !== u && o.alive && o.pos === u.pos)) {
        const order = [];
        for (let i = 0; i < 9; i++) order.push(((u.pos - 1 + i) % 9) + 1);
        landPos = findFreePos(team, order);
        if (landPos == null) return;   // 9 格全被活人占：放弃本次复活，保持阵亡
    }
    // 以蜘蛛卵形态阵亡（卵被打碎＝真死）时先清掉卵的攻防修正，避免 0 攻/卵防复活
    if (isInSpiderEgg(u)) removeModsByGroup(u, 'spiderEgg');
    u.pos = landPos;
    u.alive = true;
    Object.assign(u.state, { _isDead: false, _pendingDeath: false, _deathTime: 0 });
    // 回血出口与生生不息等同口径（目标血值取整；core/214 applyStatChange 自行落 0.1 精度）；复活不回写治疗统计
    // 文案报实际落地值：下面 isHeal=false 不吃截脉/寒毒，故不能用 previewHeal（会误打折），按 maxHp 缺口夹取即实际值
    const reviveRaw = Math.round(u.maxHp * ratio);
    const reviveHeal = Math.min(reviveRaw, Math.max(0, u.maxHp - u.hp));
    const hpBeforeRevive = u.hp;
    applyStatChange(u, 'hp', reviveRaw, null, '圣火不熄', false, false);
    // 复活即可动：删「当回合眩晕」（原 withStun 置 _stunned 挡本回合剩余行动），_acted 统一清 false——
    //   回合中复活（BEFORE_STATE_TRANSITION）本轮没动过就补上这一手，动过则多给一手（每局仅 1 次，代价可控）；
    //   回合开始兜底同口径。
    setActed(u, false);
    emitHpChange(u, { _stunned: false, _effects: u.state._effects });
    // 圣火不熄复活是唯一不走 spawnUnit 的登场路径：补发统一「单位登场」信号（2026-12-08）
    eventBus.emit(SIGNAL_TYPES.ON_UNIT_SPAWNED, { unit: u, team, log: null });
    // 复活账（体检归账）：实际回复量/原始量/档位/名额写进本人 state，随每回合 BUFF_SUMMARY 下发；
    //   复活公告也补结构化字段，体检不必再从 note 中文里抠数字（note 文案保持不变）。
    const reviveSlot = slot === 'self' ? 'self' : 'team';
    const rec = {
        uid: u.uid, name: u.name, camp: u.camp,
        slot: reviveSlot, tier: reviveTier, ratio,
        heal: reviveHeal, raw: reviveRaw, maxHp: u.maxHp,
        hpBefore: hpBeforeRevive, hpAfter: u.hp
    };
    setHf(u, { revives: [...(hfOf(u).revives || []), rec] });
    if (log) {
        pushFact(log, FACT_TYPES.SKILL_ANNOUNCE, {
            unitName: u.name, unitUid: u.uid, camp: u.camp, skillName: '圣火不熄',
            note: `🕯️ 圣火不熄！${u.name} 原地复活，回复 ${fmtNum(reviveHeal)} 点生命`,
            floatText: '🕯️', floatUid: u.uid,
            healUnitUid: u.uid, healAmount: reviveHeal,
            hpBefore: hpBeforeRevive, hpAfter: u.hp,
            reviveTier, reviveRatio: ratio, reviveSlot, reviveMaxHp: u.maxHp, reviveRaw
        }, { voiceCue: u.name === '渡厄' ? { name: '渡厄', event: 'revive' } : null });
    }
}

// 下一个行动步落位（复活即可动，见 reviveHolyFireUnit 注）
export function flushHolyFire(data) {
    for (const team of [data.A, data.B]) {
        if (!team) continue;
        const victim = team.find(u => hfOf(u).teamMark === 'pending');
        if (victim) reviveHolyFireUnit(victim, team, data.log);
        const bro = team.find(u => hfOf(u).selfMark === 'pending');
        if (bro) reviveHolyFireUnit(bro, team, data.log, 'self');
    }
}

// 回合开始兜底（阵亡发生在回合最后一手 → 无「下一行动步」）
export function flushHolyFireRoundStart(data) {
    for (const team of [data.A, data.B]) {
        if (!team) continue;
        const victim = team.find(u => hfOf(u).teamMark === 'pending');
        if (victim) reviveHolyFireUnit(victim, team, data.log);
        const bro = team.find(u => hfOf(u).selfMark === 'pending');
        if (bro) reviveHolyFireUnit(bro, team, data.log, 'self');
    }
}

export function registerHolyFire() {
    registerSettlementHook({ when: SIGNAL_TYPES.ON_UNIT_DEATH, priority: L.ON_UNIT_DEATH.HOLY_FIRE, handler: submitHolyFireRecord });
    registerSettlementHook({ when: SIGNAL_TYPES.BEFORE_STATE_TRANSITION, priority: L.BEFORE_STATE_TRANSITION.HOLY_FIRE, handler: flushHolyFire });
    registerSettlementHook({ when: SIGNAL_TYPES.ON_ROUND_START, priority: L.ROUND_START.HOLY_FIRE, handler: flushHolyFireRoundStart });
}
