// modules/345-common-mech-ming-three.js — 范遥（毁容潜伏） / 冷谦（冷面寒铁） / 胡青牛（见死不救）
// 定位：明教自家单位（modules/330 明教队池），不进六大派弱精英池、不改 squadVariants。
// 玩家口径（网页端终版任务书 2026-11-28，老板选 c 方案）：
//   范遥：潜伏期无法被选为目标（复用既有 _untargetable，core/203 canBeTargeted 消费）、且不出手；
//         不走 _stunned（那会播「被眩晕」），改用新增 _lurking，战报播「潜伏中」；
//         血仇 3 层（己方阵亡计数）或场上只剩自己 → 现身：攻击永久 +100%、必中、无视闪避，
//         并立刻对敌方连续发动 3 次攻击（每次重新选敌，被动出手不占行动权）。
//   冷谦：任敌方单位「施展技能 / 被动出手」时，咬施法者「其最大生命 8%」真伤（普攻不咬、不咬自己），
//         每次咬成长四选二（攻+1 / 防+1 / 血上限+2.5 / 闪避+1%，两次可重复，永久不封顶）；
//         直接 applyStatChange + emitHpChange（同 344 业火口径：不走 declarations，血条才同步）。
//   胡青牛：全场治疗 -33%（core/214 previewHeal / applyStatChange 已接 _huQingNiuField）；
//         任一角色阵亡 → 明教全体存活者获得阵亡者最大生命 10% 的限时护盾，持续 2 回合，
//         每笔独立记账（core/214 grantTimedShield / absorbTimedShield / tickTimedShields）。
// V1.0.0 | 2026-11-28 首次实装（明教三人：范遥 / 冷谦 / 胡青牛）
// V1.1.0 | 2026-12-02 冷谦加强：反噬 5%→8%；成长三选一→四选二（新增闪避+1%，两次可重复），
//   闪避走 core/221 闪避规则表 + state._lengQianDodge；顺带修 330 pushWeakElite 缺职业硬抛。
// V1.0.1 | 2026-11-29 补版本日志行（VER 常量已抬，漏写本行致 ver-drift 判领先）：8e52cf58 见死不救公告写明每人护盾数值（grantLines 逐人 +amt），限时护盾接入 UI 白条与斩杀判定。
// V1.0.2 | 2026-11-29 补版本日志行（VER 常量已抬，漏写本行致 ver-drift 判领先）：版本日志对齐，无逻辑改动。
// V1.0.3 | 2026-11-29 老板下调：见死不救护盾 阵亡者最大生命 20% → 10%。
// V1.0.4 | 2026-11-29 范遥现身即爆发：现形瞬间立刻对敌方连打 3 次（processUnitAttack 走完整伤害管线，打完还原 _acted）。
// V1.0.5 | 2026-11-30 冷谦重做（老板任务书）：取消「目标是冷谦」限制 → 任一敌方施法者用技能就咬；
//   咬伤改为施法者最大生命 5% 真伤（DAMAGE_TYPES.TRUE）；每咬一次三选一成长（攻+1/防+1/血上限+2.5，永久不封顶）。
// V1.0.6 | 2026-11-30 溅射去重：同一次出手（同 group）只咬一口，流星溅射多目标不再连环咬。
// V1.0.7 | 2026-12-01 补战斗掉血飘字数字：冷面寒铁反噬 ❄️ → ❄️-N（血条缩短时头顶可见扣血量）
// V1.1.1 | 2026-12-02 冷面寒铁反噬图标恢复 💢（❄️ 是寒冰专属，不是冷谦的 logo；7c9528f9 曾改 💢，aca3f240 重做时被带回 ❄️）
// V1.2.0 | 2026-12-02 范遥/冷谦/胡青牛数值收口到 content params，代码不再写死
// V1.2.2 | 2026-12-03 现身播报用实际触发者名字（空智偷学后不再写死范遥）
// V1.2.3 | 2026-12-13 阶段 B：冷面寒铁改挂 SKILL_ACTIVATED（不再从 AFTER_DAMAGE_APPLIED 的伤害来源反推、
//   不再按 group 去重）；首次安装的过渡态下无人推信号 → 冷谦不咬（预期中间态）
export const VER = 'modules/345-common-mech-ming-three.js V1.2.3';   // V1.2.3 冷面寒铁改挂 SKILL_ACTIVATED

import { processUnitAttack } from '../core/209-battle-attack.js';
import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, DAMAGE_SOURCES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { addMod, applyStatChange, emitHpChange, grantTimedShield, refreshMaxHp, getBattleRng } from '../core/214-battle-shared.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';
import { pushSkillAnnounce, requireSkillParams } from './305-elite-helpers.js';

// ── 数值唯一来源（改数值只改这里）──
// 数值统一由 content skills.* 的 params 在 install 时注入（不再代码写死）
let FAN_YAO_FEUD_REVEAL;
let FAN_YAO_REVEAL_ATK;
let FAN_YAO_REVEAL_STRIKES;
let LENG_QIAN_BITE_RATE;
let LENG_QIAN_GROW_PICKS;
let LENG_QIAN_GROW_ATK;
let LENG_QIAN_GROW_DEF;
let LENG_QIAN_GROW_HP;
let LENG_QIAN_GROW_DODGE;
let HU_QING_NIU_SHIELD_RATE;
let HU_QING_NIU_SHIELD_ROUNDS;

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
        const FAN_YAO = requireSkillParams(decl.stolenFrom || decl.name, 'huiRongQianFu');
        FAN_YAO_FEUD_REVEAL = FAN_YAO.feudReveal;
        FAN_YAO_REVEAL_ATK = FAN_YAO.revealAtk;
        FAN_YAO_REVEAL_STRIKES = FAN_YAO.revealStrikes;

        // 潜伏重挂：每回合刷新（_lurking / _untargetable 都是整场字段，需显式维持）
        const hang = () => {
            if (!self.alive || self.state._fanYaoRevealed) return;
            self.state._lurking = true;
            self.state._untargetable = true;
            if (decl.stolenFrom) self.state._stolenFanYaoActive = true;   // 偷学登记：下回合开头由 341 统一清（偷学=本回合生效，2026-12-03 老板抓）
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
            if (decl.stolenFrom) self.state._stolenFanYaoActive = true;   // 偷学现身的爆发词条同属本回合，登记待清
            pushSkillAnnounce(data && data.log, self, '毁容潜伏',
                // 名字不能用写死的「范遥」：空智偷学后真正触发的是空智（2026-12-03 老板抓日志名不对）
                `🎭 ${self.name}现出真身！${reason}，攻击力永久 +100%，此后攻击必中且无视闪避${decl.stolenFrom ? `（${decl.stolenBy || self.name}·偷学自${decl.stolenFrom}）` : ''}`,
                {
                    floatText: '🎭', floatUid: self.uid, needsSeparator: true,
                    // 现身演出：整屏横幅 + 全场金圈（419 bannerText 分支消费，goldGlow 恒开）
                    bannerText: `🎭 ${self.name} · 现出真身`,
                    bannerSubtitle: `${reason} · 攻击力永久 +100% · 此后攻击必中且无视闪避`,
                    bannerWar: true,
                    // 黑雾破壳 + 震屏（419 补 FAN_YAO_REVEAL 舞台动作 → render/420 渲染）
                    revealFx: self.uid
                });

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
        const meta = MECHANIC_META[MECHANIC_TYPES.FAN_YAO_LURK];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],
            handler: () => { hang(); }
        });

        // 血仇：己方阵亡累加；满 3 层或只剩自己 → 现身
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],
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
        const LENG_QIAN = requireSkillParams(decl.stolenFrom || decl.name, 'lengMianHanTie');
        LENG_QIAN_BITE_RATE = LENG_QIAN.biteRate;
        LENG_QIAN_GROW_PICKS = LENG_QIAN.growPicks;
        LENG_QIAN_GROW_ATK = LENG_QIAN.growAtk;
        LENG_QIAN_GROW_DEF = LENG_QIAN.growDef;
        LENG_QIAN_GROW_HP = LENG_QIAN.growHp;
        LENG_QIAN_GROW_DODGE = LENG_QIAN.growDodge;

        // 闪避成长接闪避规则表（221）：210 每回合 clearEliteDodgeRules 后由本 install 重装
        registerDodgeRule((target) => (target && target.alive && target.state && target.state._lengQianDodge) || 0);

        const meta = MECHANIC_META[MECHANIC_TYPES.LENG_QIAN_REBOUND];
        registerSettlementHook({
            // 阶段 B（2026-12-13）：改挂 SKILL_ACTIVATED——只认「技能发动」，不再从 AFTER_DAMAGE_APPLIED
            //   的伤害来源反推（普攻不咬、溅射不连环、也不需要按 group 去重：一次发动只推一条）。
            when: SIGNAL_TYPES.SKILL_ACTIVATED,
            priority: meta.priority,
            handler: (data) => {
                // 拦截原因也打出来：发 = 咬 + 拦，才能证明「差的那几次都落在阵亡后」而不靠推断
                if (!self.alive) { if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[拦] dead ${self.name} skillKey=${data && data.skillKey}`); return; }
                if (self.state._pendingDeath) { if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[拦] pendingDeath ${self.name} skillKey=${data && data.skillKey}`); return; }
                const unit = data && data.unit;
                if (!unit || unit.uid === self.uid || !unit.alive) {
                    if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[拦] self ${self.name} skillKey=${data && data.skillKey}`);
                    return;   // 排除自己
                }
                if (unit.camp === self.camp) {
                    if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[拦] camp ${self.name} skillKey=${data && data.skillKey}`);
                    return;   // 只咬敌方施法者
                }

                // 咬 = 施法者最大生命 8% 真伤
                if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[咬] ${self.name} skillKey=${data && data.skillKey} unit=${data && data.unitName}`);
                const dmg = Math.floor((unit.maxHp || 0) * LENG_QIAN_BITE_RATE);
                if (dmg <= 0) { if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[零] ${unit.name} skillKey=${data && data.skillKey}`); return; }
                const before = Math.round(unit.hp);
                applyStatChange(unit, 'hp', -dmg, self, '冷面寒铁反噬', true, true, false, false, DAMAGE_TYPES.TRUE);
                emitHpChange(unit);

                // 成长：每咬一次 4 选 2（攻+1 / 防+1 / 血上限+2.5 / 闪避+1%），抽两次、可重复，永久不封顶
                for (let k = 0; k < LENG_QIAN_GROW_PICKS; k++) {
                    const roll = getBattleRng().nextInt(0, 3);
                    if (roll === 0) {
                        addMod(self, 'atk', { source: '冷面寒铁', value: LENG_QIAN_GROW_ATK, ttl: 'permanent', group: 'lengQianGrow', op: 'add' });
                    } else if (roll === 1) {
                        addMod(self, 'def', { source: '冷面寒铁', value: LENG_QIAN_GROW_DEF, ttl: 'permanent', group: 'lengQianGrow', op: 'add' });
                    } else if (roll === 2) {
                        addMod(self, 'maxHp', { source: '冷面寒铁', value: LENG_QIAN_GROW_HP, ttl: 'permanent', group: 'lengQianGrow', op: 'add' });
                        refreshMaxHp(self, null, '冷面寒铁');
                    } else {
                        self.state._lengQianDodge = (self.state._lengQianDodge || 0) + LENG_QIAN_GROW_DODGE;
                    }
                }
                emitHpChange(self);

                pushSkillAnnounce(data.log, self, '冷面寒铁',
                    `💢 冷谦反噬：${unit.name} 施展技能遭咬 ${dmg} 点（${before} → ${Math.round(unit.hp)}）`,
                    { floatText: `💢-${dmg}`, floatUid: unit.uid });
            }
        });
    }
};

// ── 胡青牛：见死不救 ──
export const huQingNiuFieldHandler = {
    fields: {},
    // 阵营绑定光环：不可被空智偷学（偷来会按偷学者阵营绑队，护盾发给对面）
    stealable: false,
    install({ A, B, decl }) {
        const selfTeam = pickTeam(decl, A, B);
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;
        const HU_QING_NIU = requireSkillParams(decl.stolenFrom || decl.name, 'jianSiBuJiu');
        HU_QING_NIU_SHIELD_RATE = HU_QING_NIU.shieldRate;
        HU_QING_NIU_SHIELD_ROUNDS = HU_QING_NIU.shieldRounds;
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

        const metaField = MECHANIC_META[MECHANIC_TYPES.HU_QING_NIU_FIELD];
        registerSettlementHook({
            when: SIGNAL_TYPES[metaField.signalKeys[0]],
            priority: metaField.priority[0],
            handler: hang
        });

        // 任一角色阵亡 → 明教全体存活者获得「阵亡者最大生命 20%」限时护盾（2 回合，每笔独立记账）
        registerSettlementHook({
            when: SIGNAL_TYPES[metaField.signalKeys[1]],
            priority: metaField.priority[1],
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
                    if (gain > 0) pushSkillAnnounce(data.log, self, '见死不救', '', { line: false, floatText: `+${gain}`, floatUid: u.uid, floatSmall: true });
                }
            }
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.FAN_YAO_LURK, fanYaoLurkHandler);
registerMechanicHandler(MECHANIC_TYPES.LENG_QIAN_REBOUND, lengQianReboundHandler);
registerMechanicHandler(MECHANIC_TYPES.HU_QING_NIU_FIELD, huQingNiuFieldHandler);
