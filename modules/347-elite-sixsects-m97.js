// modules/347-elite-sixsects-m97.js — 六大派 M97 机制弟子
//   武当弟子·太极推手（被近战攻击 50% 反击 ×0.8，反击时自身回 3% 最大生命）
//   崆峒弟子·七伤拳（出手前自损 5% 最大生命，本次伤害×1.5）
//   峨眉弟子·峨眉剑意（命中自身攻击 +2，无上限）
// V1.0.0 | 2026-11-30 首次实装
// V1.1.0 | 2026-11-30 三个 M97 弟子加强：崆峒 3%→5%/×1.3→×1.5；峨眉 +1→+2 攻；武当 30%→50%/×0.6→×0.8 + 反击成功回 3% 血
export const VER = 'modules/347-elite-sixsects-m97.js V1.1.0';

import { registerSettlementHook, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, CAMP_TYPES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { addMod, applyStatChange, getStat, getBattleRng, emitHpChange } from '../core/214-battle-shared.js';
import { isMelee } from '../core/203-battle-utils.js';
import { pushSkillAnnounce, requireSkillParams } from './305-elite-helpers.js';

// ── 1. 武当弟子：太极推手（被近战攻击后 50% 反击 ×0.8，反击时自身回 3% 血）──
export const taijiPushHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;
        // 参数在 content skills.taijiPush.params（decl 只带 mechanics 条目，不含技能参数）
        const params = requireSkillParams(decl.name, 'taijiPush');
        const prob = params.prob;
        const dmgRatio = params.dmgRatio;
        const selfHealPct = params.selfHealPct != null ? params.selfHealPct : 0.03;

        registerSettlementHook({
            when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
            priority: L.AFTER_DAMAGE_APPLIED.YIN_COUNTER,   // 与鹰爪功反击同层，语义一致
            handler: (data) => {
                if (data.target !== self || !self.alive) return;
                if (!data.dmg || data.dmg <= 0) return;
                if (self.state._pendingDeath) return;
                const attacker = data.unit;
                if (!attacker || !attacker.alive || attacker === self) return;
                if (!isMelee(attacker.role)) return;                // 只对近战反击
                if (getBattleRng().next() >= prob) return;

                // 反击成功的当下先回血（不是等反击命中后）：本击已经确定要反击了，
                // 回血可以让他在被集火时多活一轮、多反几次。
                const heal = Math.floor(self.maxHp * selfHealPct);
                if (heal > 0 && self.hp < self.maxHp) {
                    applyStatChange(self, 'hp', heal, self, '太极推手·回气', false, true);
                    emitHpChange(self);
                }

                if (!data.extraRequests) data.extraRequests = [];
                data.extraRequests.push({
                    unit: self,
                    targetUid: attacker.uid,
                    reason: 'counterAttack',
                    dmgRatio,
                    actedMode: 'restore',
                    actedSnapshot: self.state._acted,
                    priority: 12,
                    infoText: `<span class="gold">☯ 武当弟子太极推手反击 ${attacker.name}！（伤害×${dmgRatio}）</span>`
                });
            }
        });
    }
};

// ── 2. 崆峒弟子：七伤拳（出手前自损 3% 最大生命，本次伤害×1.3）──
export const kongtongQiShangHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;
        const params = requireSkillParams(decl.name, 'qiShang');
        const selfHpPct = params.selfHpPct;
        const dmgBonus = params.dmgBonus;

        // 出手前自损：留 1 血不死（BEFORE_ATTACK 对每个出手者都会发，必须按 data.unit 过滤）
        registerSettlementHook({
            when: SIGNAL_TYPES.BEFORE_ATTACK,
            priority: 50,   // L.BEFORE_ATTACK 为空对象，无常量可用
            handler: (data) => {
                if (!data || data.unit !== self) return;
                if (!self.alive || self.hp <= 1) return;
                const selfDmg = Math.max(1, Math.floor(self.maxHp * selfHpPct));
                const loss = Math.min(selfDmg, self.hp - 1);
                if (loss > 0) {
                    applyStatChange(self, 'hp', -loss, null, '七伤拳·自损', false, true, false, false, DAMAGE_TYPES.SELF);
                    emitHpChange(self);
                }
            }
        });

        // 本次伤害 ×(1+dmgBonus)
        registerSettlementHook({
            when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
            priority: L.BEFORE_DAMAGE_CALC.QISHANG + 1,   // 排在唐文亮七伤拳之后，同门不同人
            handler: (data) => {
                if (data.unit !== self || !self.alive) return;
                if (!data.declarations) data.declarations = [];
                data.declarations.push({
                    type: EFFECT_TYPES.DMG_MULTIPLIER,
                    value: 1 + dmgBonus,
                    source: self,
                    label: '七伤拳'
                });
            }
        });
    }
};

// ── 3. 峨眉弟子：峨眉剑意（每次命中自身攻击永久 +1，无上限）──
export const emeiSwordIntentHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;
        const params = requireSkillParams(decl.name, 'swordIntent');
        const atkPerHit = params.atkPerHit;

        registerSettlementHook({
            when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
            priority: L.AFTER_DAMAGE_APPLIED.RANGED_GROWTH,   // 与远程成长同层，语义一致
            handler: (data) => {
                if (data.unit !== self || !self.alive) return;
                if (!data.dmg || data.dmg <= 0) return;
                addMod(self, 'atk', { source: '峨眉剑意', value: atkPerHit, ttl: 'permanent', group: 'emeiSword', op: 'add' });
                emitHpChange(self);
                if (data.log) {
                    const newAtk = Math.floor(getStat(self, 'atk'));
                    pushSkillAnnounce(data.log, self, '峨眉剑意', `🗡️ 峨眉剑意：${self.name} 攻击 +${atkPerHit}（当前 ${newAtk}）`, { line: false, floatText: '🗡️', floatUid: self.uid });
                }
            }
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.TAIJI_PUSH, taijiPushHandler);
registerMechanicHandler(MECHANIC_TYPES.KONGTONG_QI_SHANG, kongtongQiShangHandler);
registerMechanicHandler(MECHANIC_TYPES.EMEI_SWORD_INTENT, emeiSwordIntentHandler);
