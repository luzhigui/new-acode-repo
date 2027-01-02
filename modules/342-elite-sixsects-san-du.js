// modules/342-elite-sixsects-san-du.js — 少林三渡与炎魔狮王、魔化谢逊（第6关·正三角金刚伏魔阵 / 倒三角枯禅轮回阵）
// 预估字节数：约 18.3 KB（18789 字节）
// V2.8.4 | 2027-01-02 看板 #530：三渡队伍圣火不熄注入补 remaining=CONFIG.MAX_ROUND，修复摘要剩余回合 undefined
// V2.8.2 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V2.8.0 | 2026-12-24 炎魔狮王/魔化谢逊 handler 拆至 modules/367、368，共享判据迁至 modules/366
// V2.8.1 | 2026-12-25 #413：补登版本日志行（VER 已升，日志行漏写；逻辑零动）
// V2.8.3 | 2027-01-01 看板 #523：渡劫 DOUBLE_STRIKE fact 补 unitUid/source('selfSkill')（体检按 uid 归因并区分自带技能连击，不再靠名字反推）
import { isPendingDeath } from '../core/218-state-keys.js';
export const VER = 'modules/342-elite-sixsects-san-du.js V2.8.4';

import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { registerSettlementHook, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, FACT_TYPES, SKILL_CUE_KINDS, BUFF_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { addMod, applyStatChange, emitHpChange, getBattleRng, getStat, swapUnitPositions, refreshMaxHp } from '../core/214-battle-shared.js';
import { CONFIG, requireBuffField } from '../core/201-config-5v5.js';
import { computeBuffStats } from '../core/204-buff-system.js';
import { computeDodgeChance } from '../core/213-battle-attack-edge.js';
import { pushSkillAnnounce, applyRoleBonusMods, requireSkillParams } from './305-elite-helpers.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';
import { teamOf, teamOfDecl } from '../core/203-battle-utils.js';

import { findSelf, syncSanDuFortifyConsts, sanDuNameSet, SAN_DU_DEF_BONUS, SAN_DU_HP_BONUS, SAN_DU_FORTIFY_REBOUND, SAN_DU_KUCHAN_HEAL_RATE, DEMON_BURST_DMG, DEMON_SHOTS_PER_VOLLEY, DEMON_SHIELD_PCT } from './366-sixsects-san-du-shared.js';
import './367-elite-sixsects-blaze-lion.js';
import { demonXiexunHandler } from './368-elite-sixsects-demon-xiexun.js';
import { getEffectInstance, updateEffectInstance, addEffectInstance } from '../core/248-effect-instances.js';
// 三渡阵位账本（原 state._sanDuFortify / _sanDuWarriorBonus / _sanDuDoubleStrike / _sanDuLiuYun）
const _sanDuLedgerOf = (u) => getEffectInstance(u, 'sanDuLedger') || {};
const _setSanDuLedger = (u, patch) => {
    if (getEffectInstance(u, 'sanDuLedger')) updateEffectInstance(u, 'sanDuLedger', patch);
    else addEffectInstance(u, 'sanDuLedger', Object.assign({ owner: u.name, label: '三渡阵位账本', fortify: false, warriorBonus: false, doubleStrike: false, liuYun: false, rounds: 0 }, patch));
};
export { demonXiexunHandler };

// ── 三大高僧的固定被动 ──
// 三渡本尊名单：阵位技（2 号位严阵以待 / 受击反弹）只认三渡本人，
//   不能给站到 2 号位的任何队友——众志成城补员池会把只写 mechanics 的渡厄算成"有技能"召出来，
//   一旦队友被惑人心智换到 2 号位就会白拿严阵以待（2026-12-03 老板抓：峨眉弟子为什么有严阵以待）

export const monkFixedBuffHandler = {
    fields: { buffType: 'string' },
    install({ A, B, decl }) {
        const selfTeam = (teamOfDecl(decl, A, B) || []);
        const selves = selfTeam.filter(u => u && u.alive && u.name === decl.name);
        if (selves.length === 0) return;
        const meta = MECHANIC_META[MECHANIC_TYPES.MONK_FIXED_BUFF];
        syncSanDuFortifyConsts();
        // 三渡所在队伍开局携带「圣火不熄」（老板 2026-11-25 口径，正/倒三角通用）：
        //   走全局海克斯名额——每局首次有本队非巨马/非召唤单位阵亡 → 该单位原地复活一次（回 40% 最大生命）。
        //   挂在队伍 _activeBuffs（core/204 submitHolyFireRecord 认队伍 buff），不是每个三渡各发一份。
        const myTeam = selfTeam;
        if (!Array.isArray(myTeam._activeBuffs)) myTeam._activeBuffs = [];
        if (!myTeam._activeBuffs.some(b => b && b.key === BUFF_TYPES.HOLY_FIRE)) {
            myTeam._activeBuffs.push({ key: BUFF_TYPES.HOLY_FIRE, name: '圣火不熄', icon: '🕯️', remaining: CONFIG.MAX_ROUND, permanent: true });
        }
        // UI 永久海克斯徽章由 ui/719 updateBuffSlots 按阵容自愈补齐（2026-11-27 收口，本文件不再往 UI store 写）
        // 枯禅轮回阵（第6关倒三角变体）在场判定：本队含魔化谢逊 → 金刚伏魔阵 30 点平回血停用（V2.2.0）
        const kuchanActive = selfTeam.some(u => u && u.name === '魔化谢逊');
        // 同名多实例：每只同名三渡各自装个人被动；队级阵位/反弹钩子只装一份
        let selfTeamFortifyHooksInstalled = false;
        for (const self of selves) {
        // 三渡免疫控制（2026-11-22 老板口径）：眩晕/击退/换位一律不吃，守卫在 core/212+core/213
        self.state._ctrlImmune = true;

        if (decl.buffType === 'defense') {
            // 渡厄·首当其冲（个人技，绑人）：V2.7.23 老板口径——防御 +20% 且最大生命 +20%（永久，挂一次）。
            //   按 group 查重：install 每回合重跑时不再重复 push（addMod 不去重，core/214:442）。
            const hasShouDangDef = ((self._mods && self._mods.def) || [])
                .some(m => m && m.group === 'monkDef' && m.ttl === 'permanent');
            const hasShouDangHp = ((self._mods && self._mods.maxHp) || [])
                .some(m => m && m.group === 'monkDefHp' && m.ttl === 'permanent');
            if (!hasShouDangDef || !hasShouDangHp) {
                // V2.7.26：数值直接读严阵以待的两个共用常量（老板口径：首当其冲跟严阵以待走）
                if (!hasShouDangDef) addMod(self, 'def', { source: '首当其冲', value: SAN_DU_DEF_BONUS, ttl: 'permanent', op: 'mul', group: 'monkDef' , kind: 'passive' });
                if (!hasShouDangHp) addMod(self, 'maxHp', { source: '首当其冲', value: SAN_DU_HP_BONUS, ttl: 'permanent', op: 'mul', group: 'monkDefHp' , kind: 'passive' });
                refreshMaxHp(self, null, '首当其冲');
            }
            // V2.7.13 老板纠正：严阵以待不删——倒三角里渡厄照旧吃「个人严阵以待」（防御 +20% / 生命 +20% / 受击反弹 50%，
            //   不认站位，因为倒三角三渡站 1/3/8 永远不在 2 号位），并且再叠加一套防战职业加成。
            if (kuchanActive) {
                registerSettlementHook({
                    when: SIGNAL_TYPES[meta.signalKeys[0]],
                    priority: meta.priority[0],
                    handler: (data) => {
                        if (!self.alive) return;
                        // V2.7.27：严阵以待恢复「每回合临时词条」（与全局海克斯同口径，不是永久）。
                        //   防御 +20% / 最大生命 +20% / 反伤 50%；每回合开始由 core/210 清掉上回合词条再重挂。
                        const hasFortifyDef = ((self._mods && self._mods.def) || []).some(m => m && m.group === 'monkFortify' && m.ttl === 'round');
                        const hasFortifyHp = ((self._mods && self._mods.maxHp) || []).some(m => m && m.group === 'monkFortifyHp' && m.ttl === 'round');
                        if (!hasFortifyDef) addMod(self, 'def', { source: '严阵以待', value: SAN_DU_DEF_BONUS, ttl: 'round', op: 'mul', group: 'monkFortify' , kind: 'passive' });
                        if (!hasFortifyHp) addMod(self, 'maxHp', { source: '严阵以待', value: SAN_DU_HP_BONUS, ttl: 'round', op: 'mul', group: 'monkFortifyHp' , kind: 'passive' });
                        refreshMaxHp(self, null, '严阵以待');
                        _setSanDuLedger(self, { fortify: true });
                        pushSkillAnnounce(data && data.log, self, '严阵以待',
                            `🛡️ 严阵以待：${self.name} 防御 +${Math.round(SAN_DU_DEF_BONUS * 100)}%，最大生命 +${Math.round(SAN_DU_HP_BONUS * 100)}%，受击反弹 ${Math.round(SAN_DU_FORTIFY_REBOUND * 100)}%`);
                    }
                });
            }
            // V2.7.20 老板口径：渡厄已有「首当其冲 + 严阵以待」，不再叠加防战职业加成（上一条已撤）。
            // 阵位授予（认位不认人）：2 号位=严阵以待（防御 +20% / 生命 +20% / 受击反弹 50%）；7/9 号位只保留金刚伏魔阵回血
            if (!selfTeamFortifyHooksInstalled) {
            selfTeamFortifyHooksInstalled = true;
            registerSettlementHook({
                when: SIGNAL_TYPES[meta.signalKeys[1]],
                priority: meta.priority[1],
                handler: (data) => {
                    const team = ((teamOfDecl(decl, A, B) || []));
                    let fortifyUnit = null;
                    team.forEach(u => {
                        if (!u || !u.state) return;
                        const atTwo = u.alive && u.pos === 2 && sanDuNameSet().has(u.name);
                        if (atTwo) _setSanDuLedger(u, { fortify: true }); else if (getEffectInstance(u, 'sanDuLedger')) updateEffectInstance(u, 'sanDuLedger', { fortify: false });
                        if (!atTwo) {
                            // 上回合的 round 上限词条已被 core/210 清掉，但 maxHp 是存值：不在 2 号位时把存量收回来
                            if (u.alive && Math.abs(getStat(u, 'maxHp') - u.maxHp) > 0.01) refreshMaxHp(u, null, '严阵以待到期');
                            return;
                        }
                        // V2.7.27：2 号位严阵以待同样是「每回合临时词条」；离开 2 号位后把上一次的上限加成收回来
                        const hasPosDef = ((u._mods && u._mods.def) || []).some(m => m && m.group === 'sanDuPosFort' && m.ttl === 'round');
                        const hasPosHp = ((u._mods && u._mods.maxHp) || []).some(m => m && m.group === 'sanDuPosFortHp' && m.ttl === 'round');
                        if (!hasPosDef) addMod(u, 'def', { source: '严阵以待', value: SAN_DU_DEF_BONUS, ttl: 'round', op: 'mul', group: 'sanDuPosFort' , kind: 'passive' });
                        if (!hasPosHp) addMod(u, 'maxHp', { source: '严阵以待', value: SAN_DU_HP_BONUS, ttl: 'round', op: 'mul', group: 'sanDuPosFortHp' , kind: 'passive' });
                        refreshMaxHp(u, null, '严阵以待');
                        fortifyUnit = u;
                    });
                    if (fortifyUnit) {
                        pushSkillAnnounce(data && data.log, fortifyUnit, '严阵以待',
                            `🛡️ 严阵以待：${fortifyUnit.name} 防御 +${Math.round(SAN_DU_DEF_BONUS * 100)}%，最大生命 +${Math.round(SAN_DU_HP_BONUS * 100)}%，受击反弹 ${Math.round(SAN_DU_FORTIFY_REBOUND * 100)}%`);
                    }
                }
            });
            // 严阵以待反击：2 号位实际掉血后反弹 50% 给攻击者（FORTIFY_REBOUND 自带横幅 + 飘字 + 战报）
            registerSettlementHook({
                when: SIGNAL_TYPES[meta.signalKeys[4]],
                priority: meta.priority[4],
                handler: (data) => {
                    const { unit, target } = data || {};
                    // 阶段三（2026-12-21）：数值/状态改读统一结算事实 payload.settlement（core/209）；阶段四统一经 core/225 入口
                    const settlement = readAttackSettlement(data, '342 严阵以待反击');
                    if (!unit || !target || !target.alive || !target.state || !_sanDuLedgerOf(target).fortify) return;
                    if (!sanDuNameSet().has(target.name)) return;   // 反弹同属阵位技，只认三渡本人
                    // V2.7.8：倒三角里渡厄的个人「严阵以待」也置同一个旗，反弹口径一致
                    // V2.7.13：倒三角内不认站位（三渡站 1/3/8）；其它阵（正三角）仍只认 2 号位
                    if (!kuchanActive && target.pos !== 2) return;
                    // 护罩挡下仍触发，见 19 号文档 §4.2
                    if ((!settlement.dmg || settlement.dmg <= 0) && !settlement.shielded) return;
                    const value = Math.floor(settlement.dmg * SAN_DU_FORTIFY_REBOUND);
                    if (value <= 0) return;
                    if (!data.declarations) data.declarations = [];
                    data.declarations.push({
                        type: EFFECT_TYPES.REBOUND,
                        value,
                        source: target,
                        target: unit,
                        factType: FACT_TYPES.FORTIFY_REBOUND,
                        factData: { reboundDmg: value, unitName: unit.name, attackerUid: unit.uid, unitUid: target.uid, voiceCue: target.name === '渡厄' ? { name: '渡厄', event: 'rebound' } : null }
                    });
                }
            });
            }
        } else if (decl.buffType === 'doubleAttack') {
            // V2.7.8 老板口径：渡劫在概率连击之外，额外吃一套战士职业加成（content roles.战士 = +3攻/+3防/+30血）
            // V2.7.9 关键修复：core/210 每回合都会重跑 installDeclaredSkills → 安装必须幂等，只生效一次
            // V2.7.11：仅倒三角（枯禅轮回阵）生效
            if (kuchanActive && !_sanDuLedgerOf(self).warriorBonus) {
            _setSanDuLedger(self, { warriorBonus: true });
                applyRoleBonusMods(self, ROLE_TYPES.WARRIOR, '三渡·战士加成', 'sanDuWarrior');
            }
            // 渡劫·概率连击：每次命中/闪避后 80% 概率追加一次（不限每回合次数）
            // 格子 ⚡：连击不是轮盘抽的，step.doubleStrikeUid 里没有他 → 用常驻旗给格子补 logo
            _setSanDuLedger(self, { doubleStrike: true });
            const DOUBLE_RATE = requireSkillParams(decl.stolenFrom || decl.name, 'monkDoubleAttack').prob;
            const submitSecond = (data) => {
                if (!data || data.unit !== self || !self.alive) return;
                if (self.state._linkReason === 'doubleStrike') return;   // 连击追加的那一手不再递归触发连击
                // 概率掷骰走全仓惯例 nextInt(1,100)（205 同款）；nextFloat 不是本仓 RNG 的 API（EventBus 会吞 TypeError，症状=连击静默死）
                if (getBattleRng().nextInt(1, 100) > DOUBLE_RATE * 100) return;
                const fact = {
                    factType: FACT_TYPES.DOUBLE_STRIKE,
                    data: { success: true, unitName: self.name, unitUid: self.uid, source: 'selfSkill', voiceCue: self.name === '渡劫' ? { name: '渡劫', event: 'combo' } : null }
                };
                if (Array.isArray(data.deferredFacts)) data.deferredFacts.push(fact);
                else if (Array.isArray(data.log)) data.log.push(fact);
                if (!Array.isArray(data.extraRequests)) data.extraRequests = [];
                data.extraRequests.push({
                    unit: self,
                    targetUid: (data.target && data.target.alive && !isPendingDeath(data.target)) ? data.target.uid : null,
                    reason: 'doubleStrike',
                    actedMode: 'allow',
                    priority: 10,
                    ignoreBlock: true
                });
            };
            registerSettlementHook({ when: SIGNAL_TYPES[meta.signalKeys[5]], priority: meta.priority[5], handler: submitSecond });
            registerSettlementHook({ when: SIGNAL_TYPES[meta.signalKeys[6]], priority: meta.priority[6], handler: submitSecond });
        } else if (decl.buffType === 'dodge') {
            // 渡难·流云身法：闪避 +25%，V2.7.8 再追加 20%（合计 45%，仅倒三角枯禅轮回阵生效）
            _setSanDuLedger(self, { liuYun: true });
            const LIU_YUN = requireSkillParams(decl.stolenFrom || decl.name, 'monkLiuYun');
            const dodgeTotal = LIU_YUN.dodgeRate + (kuchanActive ? LIU_YUN.extraDodge : 0);
            registerDodgeRule((target) => (target && target.uid === self.uid && target.alive ? dodgeTotal : 0));
            registerSettlementHook({
                when: SIGNAL_TYPES[meta.signalKeys[2]],
                priority: meta.priority[2],
                handler: (data) => {
                    if (!self.alive) return;
                    pushSkillAnnounce(data && data.log, self, '流云身法',
                        `💨 流云身法：${self.name} 闪避 +${Math.round(dodgeTotal * 100)}%`);
                }
            });
        }

        // 共有：7~9 号位每回合开始回复 30 点生命
        //   2026-11-22 老板报：回血没日志没飘字——补 SKILL_ANNOUNCE 播报 + 飘字（满血回复 0 不刷行）。
        //   注意：本回复暂未接 343 智取抢血前置钩子（休息回血/飞行再生走的是 stealHealByHook），要接说一声。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[3]],
            priority: meta.priority[3],
            handler: (data) => {
                if (kuchanActive) return;   // 枯禅轮回阵在场：30 点平回血停用（8 号位 30% 接管）
                if (!self.alive || ![7, 8, 9].includes(self.pos)) return;
                const hpBefore = self.hp;
                applyStatChange(self, 'hp', 30, self, '金刚伏魔阵回复');
                const healed = self.hp - hpBefore;
                if (healed > 0) {
                    pushSkillAnnounce(data && data.log, self, '金刚伏魔阵',
                        `${self.name} 金刚伏魔阵回复 ${Math.round(healed)} 点生命（${Math.round(hpBefore)} → ${Math.round(self.hp)}）`,
                        // 回血=绿色日志 + 绿色飘字（老板 2026-11-22 口径：恢复类走绿色，伤害/加防才金色）
                        { floatText: '💚', floatUid: self.uid, tone: 'heal' });
                }
            }
        });
        }
    }
};

registerMechanicHandler(MECHANIC_TYPES.MONK_FIXED_BUFF, monkFixedBuffHandler);
registerMechanicHandler(MECHANIC_TYPES.DEMON_XIEXUN, demonXiexunHandler);
