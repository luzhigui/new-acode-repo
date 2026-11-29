// modules/345-common-mech-ming-three.js — 范遥（毁容潜伏） / 冷谦（冷面寒铁） / 胡青牛（见死不救）
// 定位：明教自家单位（modules/330 明教队池），不进六大派弱精英池、不改 squadVariants。
// 玩家口径（网页端终版任务书 2026-11-28，老板选 c 方案）：
//   范遥：潜伏期无法被选为目标（复用既有 _untargetable，core/203 canBeTargeted 消费）、且不出手；
//         不走 _stunned（那会播「被眩晕」），改用新增 _lurking，战报播「潜伏中」；
//         血仇 3 层（己方阵亡计数）或场上只剩自己 → 现身：攻击永久 +100%、必中、无视闪避，
//         并立刻对敌方连续发动 3 次攻击（每次重新选敌，被动出手不占行动权）。
//   冷谦：每次受到伤害，反噬来犯者「自身已损失生命 10%」的伤害（敌我皆可，排除自己），
//         直接 applyStatChange + emitHpChange（同 344 业火口径：不走 declarations，血条才同步）。
//   胡青牛：全场治疗 -33%（core/214 previewHeal / applyStatChange 已接 _huQingNiuField）；
//         任一角色阵亡 → 明教全体存活者获得阵亡者最大生命 10% 的限时护盾，持续 2 回合，
//         每笔独立记账（core/214 grantTimedShield / absorbTimedShield / tickTimedShields）。
// V1.0.0 | 2026-11-28 首次实装（明教三人：范遥 / 冷谦 / 胡青牛）
// V1.0.1 | 2026-11-29 补版本日志行（VER 常量已抬，漏写本行致 ver-drift 判领先）：8e52cf58 见死不救公告写明每人护盾数值（grantLines 逐人 +amt），限时护盾接入 UI 白条与斩杀判定。
// V1.0.2 | 2026-11-29 补版本日志行（VER 常量已抬，漏写本行致 ver-drift 判领先）：版本日志对齐，无逻辑改动。
// V1.0.3 | 2026-11-29 老板下调：见死不救护盾 阵亡者最大生命 20% → 10%。
// V1.0.4 | 2026-11-29 范遥现身即爆发：现形瞬间立刻对敌方连打 3 次（processUnitAttack 走完整伤害管线，打完还原 _acted）。
export const VER = 'modules/345-common-mech-ming-three.js V1.0.4';

import { processUnitAttack } from '../core/209-battle-attack.js';
import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, CAMP_TYPES, DAMAGE_SOURCES } from '../infra/106-battle-enums.js';
import { addMod, applyStatChange, emitHpChange, grantTimedShield } from '../core/214-battle-shared.js';
import { pushSkillAnnounce } from './305-elite-helpers.js';

// ── 数值唯一来源（改数值只改这里）──
const FAN_YAO_FEUD_REVEAL = 3;          // 血仇叠满 3 层现身
const FAN_YAO_REVEAL_ATK = 1.0;         // 现身后攻击 +100%
const FAN_YAO_REVEAL_STRIKES = 3;       // 现身后立刻对敌方连打 3 次
const LENG_QIAN_REBOUND_RATE = 0.10;    // 反噬：自身已损失生命 10%
const HU_QING_NIU_SHIELD_RATE = 0.10;   // 护盾：阵亡者最大生命 10%（2026-11-29 老板下调 20%→10%）
const HU_QING_NIU_SHIELD_ROUNDS = 2;    // 护盾持续 2 回合

// 永久词条防重：按 addMod 的 group 查（install 每回合重跑，state 标记会丢）
function hasModGroup(unit, stat, group) {
    return ((unit && unit._mods && unit._mods[stat]) || []).some(m => m && m.group === group);
}

function pickTeam(decl, A, B) {
    return decl.camp === CAMP_TYPES.ALLY ? A : B;
}

// ── 范遥：毁容潜伏 ──
export const fanYaoLurkHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = pickTeam(decl, A, B);
        const foeTeam = decl.camp === CAMP_TYPES.ALLY ? B : A;
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;

        // 潜伏重挂：每回合刷新（_lurking / _untargetable 都是整场字段，需显式维持）
        const hang = () => {
            if (!self.alive || self.state._fanYaoRevealed) return;
            self.state._lurking = true;
            self.state._untargetable = true;
        };
        hang();   // install 时先挂一次（早于首回合 ON_ROUND_START 的选敌）

        const reveal = (data, reason) => {
            if (!self.alive || self.state._fanYaoRevealed) return;
            self.state._fanYaoRevealed = true;
            self.state._lurking = false;
            self.state._untargetable = false;
            if (!hasModGroup(self, 'atk', 'fanYaoReveal')) {
                addMod(self, 'atk', {
                    source: '毁容潜伏', value: FAN_YAO_REVEAL_ATK,
                    ttl: 'permanent', op: 'mul', group: 'fanYaoReveal'
                });
            }
            self.state._neverMiss = true;
            self.state._ignoreDodge = true;
            pushSkillAnnounce(data && data.log, self, '毁容潜伏',
                `🎭 范遥现出真身！${reason}，攻击力永久 +100%，此后攻击必中且无视闪避`,
                { floatText: '🎭', floatUid: self.uid, needsSeparator: true });

            // 现身即爆发：立刻对敌方连打 3 次（每次重新选敌；必中/无视闪避已在上面生效）。
            //   被动出手不占本回合行动权，打完还原 _acted（同 337 断锤反击口径）。
            const actedBefore = self.state._acted;
            self.state._acted = false;
            try {
                for (let i = 0; i < FAN_YAO_REVEAL_STRIKES; i++) {
                    if (!self.alive || self.state._pendingDeath) break;
                    const ok = processUnitAttack(self, selfTeam, foeTeam, data && data.log, A, B, undefined, null, null);
                    if (!ok) break;   // 没产出攻击组（已死/无目标/受控）就停手
                }
            } finally {
                self.state._acted = actedBefore;
            }
        };

        // 每回合重挂潜伏
        registerSettlementHook({
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: 20,
            handler: () => { hang(); }
        });

        // 血仇：己方阵亡累加；满 3 层或只剩自己 → 现身
        registerSettlementHook({
            when: SIGNAL_TYPES.ON_UNIT_DEATH,
            priority: 32,
            handler: (data) => {
                if (!self.alive || self.state._fanYaoRevealed) return;
                const dead = (data && data.deadUnits) || [];
                const ownDead = dead.filter(u => u && u.uid !== self.uid && u.camp === self.camp);
                if (ownDead.length > 0) {
                    self.state._fanYaoFeudCount = (self.state._fanYaoFeudCount || 0) + ownDead.length;
                }
                const aliveOwn = (selfTeam || []).filter(u => u && u.alive).length;
                if ((self.state._fanYaoFeudCount || 0) >= FAN_YAO_FEUD_REVEAL) {
                    reveal(data, `血仇积满 ${FAN_YAO_FEUD_REVEAL} 层`);
                } else if (aliveOwn <= 1) {
                    reveal(data, '同门尽殁，唯我独存');
                }
            }
        });
    }
};

// ── 冷谦：冷面寒铁 ──
export const lengQianReboundHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = pickTeam(decl, A, B);
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;

        registerSettlementHook({
            when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
            priority: L.AFTER_DAMAGE_APPLIED.LENG_QIAN_COUNTER,
            handler: (data) => {
                if (!data || data.target !== self || !self.alive) return;
                if (self.state._pendingDeath) return;          // 本击已打进待死，不再反噬
                if (!data.dmg || data.dmg <= 0) return;
                // 只反「技能 / 被动出手」（2026-11-29 拍板：专治花里胡哨）——普攻与系统伤害一律不反噬
                const dc = data.group && data.group.data && data.group.data.dmgCalc;
                const dmgSource = dc ? dc.damageSource : null;
                if (dmgSource !== DAMAGE_SOURCES.SKILL && dmgSource !== DAMAGE_SOURCES.PASSIVE) return;
                const attacker = data.unit;
                if (!attacker || attacker === self || !attacker.alive) return;   // 敌我皆可，排除自己
                const lost = Math.max(0, self.maxHp - self.hp);
                const dmg = Math.floor(lost * LENG_QIAN_REBOUND_RATE);
                if (dmg <= 0) return;
                const before = Math.round(attacker.hp);
                applyStatChange(attacker, 'hp', -dmg, self, '冷面寒铁');
                emitHpChange(attacker);
                pushSkillAnnounce(data.log, self, '冷面寒铁',
                    `💢 冷谦反噬 ${attacker.name}，损失 ${dmg} 点生命（${before} → ${Math.round(attacker.hp)}）`,
                    { floatText: '💢', floatUid: attacker.uid });
            }
        });
    }
};

// ── 胡青牛：见死不救 ──
export const huQingNiuFieldHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = pickTeam(decl, A, B);
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;
        const all = [...(A || []), ...(B || [])];

        // 全场减疗：每回合先把所有人标记清掉，胡青牛活着再全场重挂（死后 aura 自然消失）
        const hang = (data) => {
            for (const u of all) if (u && u.state) u.state._huQingNiuField = false;
            if (!self.alive) return;
            for (const u of all) if (u && u.alive && u.state) u.state._huQingNiuField = true;
            if (!self.state._huQingNiuAnnounced) {
                self.state._huQingNiuAnnounced = true;
                pushSkillAnnounce(data && data.log, self, '见死不救',
                    '💊 胡青牛坐诊：全场治疗效果 -33%', { floatText: '💊', floatUid: self.uid, needsSeparator: true });
            }
        };
        hang(null);

        registerSettlementHook({
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: 18,
            handler: hang
        });

        // 任一角色阵亡 → 明教全体存活者获得「阵亡者最大生命 20%」限时护盾（2 回合，每笔独立记账）
        registerSettlementHook({
            when: SIGNAL_TYPES.ON_UNIT_DEATH,
            priority: 33,
            handler: (data) => {
                if (!self.alive) return;
                const dead = (data && data.deadUnits) || [];
                const targets = (selfTeam || []).filter(u => u && u.alive && u.camp === self.camp);
                if (!dead.length || !targets.length) return;
                const parts = [];
                const grantLines = [];
                const perUid = new Map();
                for (const d of dead) {
                    const amt = Math.floor((d.maxHp || 0) * HU_QING_NIU_SHIELD_RATE);
                    if (amt <= 0) continue;
                    for (const u of targets) {
                        grantTimedShield(u, amt, HU_QING_NIU_SHIELD_ROUNDS);
                        perUid.set(u.uid, (perUid.get(u.uid) || 0) + amt);
                    }
                    // 公告写清每人拿到多少（老板点名：不能只说「全体获得护盾」不给数值）
                    grantLines.push(`${d.name} 阵亡 → ${targets.map(u => `${u.name} +${amt}`).join('、')}`);
                }
                if (!grantLines.length) return;
                pushSkillAnnounce(data.log, self, '见死不救',
                    `🛡️ 见死不救：明教全体获得限时护盾（${HU_QING_NIU_SHIELD_ROUNDS} 回合）｜${grantLines.join('；')}`,
                    { floatText: '🛡️', floatUid: self.uid, needsSeparator: true });
                // 每人头上再飘一个 +N（只飘字不占日志行，2026-11-29 老板点名要数值）
                for (const u of targets) {
                    const gain = perUid.get(u.uid) || 0;
                    if (gain > 0) pushSkillAnnounce(data.log, self, '见死不救', '', { line: false, floatText: `+${gain}`, floatUid: u.uid });
                }
            }
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.FAN_YAO_LURK, fanYaoLurkHandler);
registerMechanicHandler(MECHANIC_TYPES.LENG_QIAN_REBOUND, lengQianReboundHandler);
registerMechanicHandler(MECHANIC_TYPES.HU_QING_NIU_FIELD, huQingNiuFieldHandler);
