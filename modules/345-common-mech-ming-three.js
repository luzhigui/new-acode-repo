// modules/345-common-mech-ming-three.js — 范遥（毁容潜伏） / 冷谦（冷面寒铁） / 胡青牛（见死不救）
// 预估字节数：约 17.7 KB（18124 字节）
export const VER = 'modules/345-common-mech-ming-three.js V1.4.0';

import { processUnitAttack } from '../core/209-battle-attack.js';
import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { registerActionSkipHook } from '../core/208-registry-elite.js';
import { ACTION_GATE_CODES } from '../core/203-battle-utils.js';
import { getSkillParams } from '../core/201-config-5v5-test.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, DAMAGE_SOURCES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { addMod, applyStatChange, emitHpChange, grantTimedShield, refreshMaxHp, getBattleRng } from '../core/214-battle-shared.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';
import { pushSkillAnnounce, requireSkillParams } from './305-elite-helpers.js';
import { teamOfDecl, enemyTeamOfDecl, teamOf, enemyTeamOf } from '../core/203-battle-utils.js';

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
    return teamOfDecl(decl, A, B);
}

// ── 范遥：毁容潜伏 ──
export const fanYaoLurkHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = pickTeam(decl, A, B);
        const selves = (selfTeam || []).filter(u => u && u.alive && u.name === decl.name);
        const allUnits = [...(A || []), ...(B || [])];
        const anyLingering = allUnits.some(u => u && u.alive && u.state && u.state._stolenFanYaoActive && !u.state._fanYaoRevealed);
        if (selves.length === 0 && !anyLingering) return;
        const FAN_YAO = requireSkillParams(decl.stolenFrom || decl.name, 'huiRongQianFu');
        FAN_YAO_FEUD_REVEAL = FAN_YAO.feudReveal;
        FAN_YAO_REVEAL_ATK = FAN_YAO.revealAtk;
        FAN_YAO_REVEAL_STRIKES = FAN_YAO.revealStrikes;
        const meta = MECHANIC_META[MECHANIC_TYPES.FAN_YAO_LURK];

        // 每回合 A/B 都是新克隆：把本回合「真正拥有潜伏技能者」与「偷学遗留效果者」合并驱动。
        //   技能只借当回合：下回合没有技能入口 → 不再新挂潜伏/不掷技能触发，但上回合已获得的潜伏状态
        //   （含偷学后一直潜伏、现身 +100% 与必中）按自身生命周期继续，直到现身/战斗结束。
        if (!A._fanYaoFx) {
            const registry = { holders: new Set(), stolenHolders: new Set() };
            Object.defineProperty(A, '_fanYaoFx', { value: registry, configurable: true });

            const isActiveLurker = (u) => !!(u && u.alive && u.state && !u.state._fanYaoRevealed
                && (registry.holders.has(u.uid) || u.state._stolenFanYaoActive));

            const hangUnit = (u) => {
                if (!isActiveLurker(u)) return;
                u.state._lurking = true;
                u.state._untargetable = true;
                if (registry.stolenHolders.has(u.uid)) u.state._stolenFanYaoActive = true;
            };

            const revealUnit = (u, data, reason) => {
                if (!u || !u.alive || !u.state || u.state._fanYaoRevealed) return;
                const isStolen = !!u.state._stolenFanYaoActive || registry.stolenHolders.has(u.uid);
                u.state._fanYaoRevealed = true;
                u.state._lurking = false;
                u.state._untargetable = false;
                if (!hasModGroup(u, 'atk', 'fanYaoReveal')) {
                    addMod(u, 'atk', {
                        source: '毁容潜伏', value: FAN_YAO_REVEAL_ATK,
                        ttl: 'permanent', op: 'mul', group: 'fanYaoReveal', kind: 'mechanic' });
                }
                u.state._neverMiss = true;
                u.state._ignoreDodge = true;
                if (isStolen) u.state._stolenFanYaoActive = true;
                pushSkillAnnounce(data && data.log, u, '毁容潜伏',
                    `🎭 ${u.name}现出真身！${reason}，攻击力永久 +100%，此后攻击必中且无视闪避${isStolen ? `（${decl.stolenBy || u.name}·偷学自${decl.stolenFrom || '范遥'}）` : ''}`,
                    {
                        floatText: '🎭', floatUid: u.uid, needsSeparator: true,
                        voiceCue: { name: '范遥', event: 'reveal' },
                        bannerText: `🎭 ${u.name} · 现出真身`,
                        bannerSubtitle: `${reason} · 攻击力永久 +100% · 此后攻击必中且无视闪避`,
                        bannerWar: true,
                        revealFx: u.uid
                    });

                const myTeam = teamOf(u, data && data.A ? data.A : A, data && data.B ? data.B : B);
                const foeTeam = enemyTeamOf(u, data && data.A ? data.A : A, data && data.B ? data.B : B);
                const actedBefore = u.state._acted;
                u.state._acted = false;
                try {
                    for (let i = 0; i < FAN_YAO_REVEAL_STRIKES; i++) {
                        if (!u.alive || u.state._pendingDeath) break;
                        const ok = processUnitAttack(u, myTeam, foeTeam, data && data.log, A, B, undefined, null, null);
                        if (!ok) break;
                    }
                } finally {
                    u.state._acted = actedBefore;
                }
            };

            // 每回合重挂潜伏（同时覆盖本回合技能持有者与偷学效果延续者）
            registerSettlementHook({
                when: SIGNAL_TYPES[meta.signalKeys[0]],
                priority: meta.priority[0],
                handler: () => {
                    const all = [...A || [], ...B || []];
                    for (const u of all) hangUnit(u);
                }
            });

            // 血仇：己方阵亡累加；满 3 层或只剩自己 → 现身（全局驱动，不依赖范遥本人存活）
            registerSettlementHook({
                when: SIGNAL_TYPES[meta.signalKeys[1]],
                priority: meta.priority[1],
                handler: (data) => {
                    const all = [...((data && data.A) || A || []), ...((data && data.B) || B || [])];
                    const dead = (data && data.deadUnits) || [];
                    for (const u of all) {
                        if (!isActiveLurker(u)) continue;
                        const ownDead = dead.filter(d => d && d.uid !== u.uid && d.camp === u.camp);
                        if (ownDead.length > 0) {
                            u.state._fanYaoFeudCount = (u.state._fanYaoFeudCount || 0) + ownDead.length;
                        }
                        const ownTeam = teamOf(u, data && data.A ? data.A : A, data && data.B ? data.B : B);
                        const aliveOwn = (ownTeam || []).filter(o => o && o.alive).length;
                        if ((u.state._fanYaoFeudCount || 0) >= FAN_YAO_FEUD_REVEAL) {
                            revealUnit(u, data, `血仇积满 ${FAN_YAO_FEUD_REVEAL} 层`);
                        } else if (aliveOwn <= 1) {
                            revealUnit(u, data, '同门尽殁，唯我独存');
                        }
                    }
                }
            });
        }

        for (const self of selves) {
            A._fanYaoFx.holders.add(self.uid);
            if (decl.stolenFrom) {
                A._fanYaoFx.stolenHolders.add(self.uid);
                self.state._stolenFanYaoActive = true;
            }
            if (!self.state._fanYaoRevealed) {
                self.state._lurking = true;
                self.state._untargetable = true;
            }
        }
        // 偷学遗留的潜伏单位也立即补挂（早于首回合 ON_ROUND_START 选敌）
        for (const u of allUnits) {
            if (u && u.alive && u.state && !u.state._fanYaoRevealed && u.state._stolenFanYaoActive) {
                u.state._lurking = true;
                u.state._untargetable = true;
            }
        }
    }
};

// ── 冷谦：冷面寒铁 ──
export const lengQianReboundHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = pickTeam(decl, A, B);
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
                // 同名多实例：每只存活冷谦各自咬、各自成长
                const selves = [...(A || []), ...(B || [])].filter(u => u && u.alive && u.name === decl.name);
                if (selves.length === 0) return;
                const unit = data && data.unit;
                for (const self of selves) {
                    if (self.state._pendingDeath) { if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[拦] pendingDeath ${self.name} skillKey=${data && data.skillKey}`); continue; }
                    if (!unit || unit.uid === self.uid || !unit.alive) continue;   // 排除自己
                    if (unit.camp === self.camp) continue;   // 只咬敌方施法者

                    // 咬 = 施法者最大生命 8% 真伤
                    if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[咬] ${self.name} skillKey=${data && data.skillKey} unit=${data && data.unitName}`);
                    const dmg = Math.floor((unit.maxHp || 0) * LENG_QIAN_BITE_RATE);
                    if (dmg <= 0) { if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[零] ${unit.name} skillKey=${data && data.skillKey}`); continue; }
                    const before = Math.round(unit.hp);
                    applyStatChange(unit, 'hp', -dmg, self, '冷面寒铁反噬', true, true, false, false, DAMAGE_TYPES.TRUE);
                    emitHpChange(unit);

                    // 成长：每咬一次 4 选 2（攻+1 / 防+1 / 血上限+2.5 / 闪避+1%），抽两次、可重复，永久不封顶
                    for (let k = 0; k < LENG_QIAN_GROW_PICKS; k++) {
                        const roll = getBattleRng().nextInt(0, 3);
                        if (roll === 0) {
                            addMod(self, 'atk', { source: '冷面寒铁', value: LENG_QIAN_GROW_ATK, ttl: 'permanent', group: 'lengQianGrow', op: 'add' , kind: 'growth' });
                        } else if (roll === 1) {
                            addMod(self, 'def', { source: '冷面寒铁', value: LENG_QIAN_GROW_DEF, ttl: 'permanent', group: 'lengQianGrow', op: 'add' , kind: 'growth' });
                        } else if (roll === 2) {
                            addMod(self, 'maxHp', { source: '冷面寒铁', value: LENG_QIAN_GROW_HP, ttl: 'permanent', group: 'lengQianGrow', op: 'add' , kind: 'growth' });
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
            }
        });
    }
};

// ── 胡青牛：见死不救 ──
export const huQingNiuFieldHandler = {
    fields: {},
    // 见死不救：偷学后按持有者自身阵营生效，不再用静态 stealable 标记排除
    install({ A, B, decl }) {
        const selfTeam = pickTeam(decl, A, B);
        const selves = (selfTeam || []).filter(u => u && u.alive && u.name === decl.name);
        if (selves.length === 0) return;
        const HU_QING_NIU = requireSkillParams(decl.stolenFrom || decl.name, 'jianSiBuJiu');
        HU_QING_NIU_SHIELD_RATE = HU_QING_NIU.shieldRate;
        HU_QING_NIU_SHIELD_ROUNDS = HU_QING_NIU.shieldRounds;
        const all = [...(A || []), ...(B || [])];
        // 同名多实例：每只胡青牛各自坐诊、各自给阵亡护盾
        for (const self of selves) {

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
    }
};

registerMechanicHandler(MECHANIC_TYPES.FAN_YAO_LURK, fanYaoLurkHandler);
registerMechanicHandler(MECHANIC_TYPES.LENG_QIAN_REBOUND, lengQianReboundHandler);
registerMechanicHandler(MECHANIC_TYPES.HU_QING_NIU_FIELD, huQingNiuFieldHandler);

// 范遥·毁容潜伏：每因潜伏跳过一次行动，永久攻击 +lurkAtkPerSkip（2026-12-24 口径；core/209 只发通用跳过钩子）
registerActionSkipHook(ACTION_GATE_CODES.LURKING, (unit) => {
    if (!unit || !unit.alive || !unit.state || unit.state._acted) return;
    const lurkGain = (getSkillParams('范遥', 'huiRongQianFu') || {}).lurkAtkPerSkip || 0;
    if (!(lurkGain > 0)) return;
    addMod(unit, 'atk', { source: '毁容潜伏', value: lurkGain, ttl: 'permanent', op: 'add', group: 'fanYaoLurkGrow', kind: 'growth' });
    emitHpChange(unit);
});
