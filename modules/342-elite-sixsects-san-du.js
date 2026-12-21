// modules/342-elite-sixsects-san-du.js — 少林三渡与炎魔狮王、魔化谢逊（第6关·正三角金刚伏魔阵 / 倒三角枯禅轮回阵）
// 预估字节数：约 40.2 KB（41144 字节）
// V2.7.39 | 2026-12-21 AFTER_DAMAGE_APPLIED 数值消费口（严阵反弹/魔化/枯禅轮回）改读统一结算事实 payload.settlement（core/209）
export const VER = 'modules/342-elite-sixsects-san-du.js V2.7.39';

import { registerSettlementHook, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, FACT_TYPES, SKILL_CUE_KINDS, BUFF_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { addMod, applyStatChange, emitHpChange, getBattleRng, getStat, swapUnitPositions, refreshMaxHp } from '../core/214-battle-shared.js';
import { CONFIG, requireBuffField } from '../core/201-config-5v5-test.js';
import { computeBuffStats } from '../core/204-buff-system.js';
import { computeDodgeChance } from '../core/213-battle-attack-edge.js';
import { pushSkillAnnounce, applyRoleBonusMods, requireSkillParams } from './305-elite-helpers.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';
import { teamOf, teamOfDecl } from '../core/203-battle-utils.js';

// 本回合在场的自己（decl.camp 指明站在哪一方；三渡/谢逊只会出现在敌方 B 队）
function findSelf(A, B, decl) {
    const team = teamOfDecl(decl, A, B);
    return (team || []).find(u => u && u.name === decl.name) || null;
}

// 三渡数值唯一来源（老板 2026-11-27 拍板：首当其冲与严阵以待共用同一组数值，不写死两处）
// 严阵以待只有一份定义（content/buffs.fortify，core/215 落地）：三渡/首当其冲都读它，不另写数值
let SAN_DU_DEF_BONUS = 0;          // 防御 +20%
let SAN_DU_HP_BONUS = 0;            // 最大生命 +20%
let SAN_DU_FORTIFY_REBOUND = 0;
// ⚠️ 不能在模块顶层读 CONFIG.BUFFS：它是 getGameData() 的懒取代理，worker / 无头（以及首屏 import 早于
//   数据加载时）gameData 还是 null → 直接 TypeError。改为 install 时同步一次。
function syncSanDuFortifyConsts() {
    SAN_DU_DEF_BONUS = requireBuffField('fortify', 'defBonus');
    SAN_DU_HP_BONUS = requireBuffField('fortify', 'hpBonus');
    SAN_DU_FORTIFY_REBOUND = requireBuffField('fortify', 'reboundRatio');
} // 受击反弹 50%
// 流云/连击数值读 content monkLiuYun / monkDoubleAttack 的 params，不在此写死

// ── 枯禅轮回阵（第6关倒三角变体）数值唯一来源 ──
// 三渡本尊名单唯一来源：content encounters.sanDuLayouts.names（懒读+缓存）。
//   缺配置当场抛错，不设内置名单兜底（内置名单=隐性第二真源，改配置却悄悄不生效）。
let _sanDuNameSet = null;
function sanDuNameSet() {
    if (_sanDuNameSet) return _sanDuNameSet;
    const names = CONFIG.SAN_DU_LAYOUTS && CONFIG.SAN_DU_LAYOUTS.names;
    if (!Array.isArray(names) || names.length === 0) {
        throw new Error('[modules/342] 缺 encounters.sanDuLayouts.names（content/001-game-data.json）：三渡本尊名单唯一真源，禁止内置名单兜底');
    }
    _sanDuNameSet = new Set(names);
    return _sanDuNameSet;
}
const SAN_DU_KUCHAN_HEAL_RATE = 0.2;   // 8 号位枯禅回血：20% 最大生命（V2.7.10 老板下调：40% 几乎回满，太强）
// 渡厄/渡劫 的追加加成统一走 content roles 的职业加成表（V2.7.12 老板口径），不再本地写死数值
const DEMON_BURST_DMG = 18;            // 魔化谢逊每发 18 点（打敌方=真伤 / 落自家=回血）；现行值以 content params.burstDmg 为准
const DEMON_SHOTS_PER_VOLLEY = 1;      // 每次「开轰」一发（V2.5.0 老板：轰两下太夸张，改回一发）
const DEMON_SHIELD_PCT = 0.06;         // 每释放一次叠 6% 最大生命护盾（现行值以 content params.shieldPct 为准）
// V2.7.8 老板口径：取消「每轰一炮叠护盾」——倒三角不再有护盾。
// （枯禅轮回：跌破 70%/40% 两档触发；血最少者优先回 8 号位，无随机分支）

// 圣火不熄的 UI 徽章不在这里写：唯一出口是 ui/719 updateBuffSlots（按 UI.enemyTeam 阵容自愈补齐）。
//   本文件只负责引擎侧效果（队伍 _activeBuffs 复活名额），避免两处各写一份 activeBuffs 互相覆盖（2026-11-27）。

// ── 三大高僧的固定被动 ──
// 三渡本尊名单：阵位技（2 号位严阵以待 / 受击反弹）只认三渡本人，
//   不能给站到 2 号位的任何队友——众志成城补员池会把只写 mechanics 的渡厄算成"有技能"召出来，
//   一旦队友被惑人心智换到 2 号位就会白拿严阵以待（2026-12-03 老板抓：峨眉弟子为什么有严阵以待）

export const monkFixedBuffHandler = {
    fields: { buffType: 'string' },
    install({ A, B, decl }) {
        const self = findSelf(A, B, decl);
        if (!self) return;
        const meta = MECHANIC_META[MECHANIC_TYPES.MONK_FIXED_BUFF];
        syncSanDuFortifyConsts();
        // 三渡免疫控制（2026-11-22 老板口径）：眩晕/击退/换位一律不吃，守卫在 core/212+core/213
        self.state._ctrlImmune = true;
        // 三渡所在队伍开局携带「圣火不熄」（老板 2026-11-25 口径，正/倒三角通用）：
        //   走全局海克斯名额——每局首次有本队非巨马/非召唤单位阵亡 → 该单位原地复活一次（回 40% 最大生命）。
        //   挂在队伍 _activeBuffs（core/204 submitHolyFireRecord 认队伍 buff），不是每个三渡各发一份。
        const myTeam = ((teamOfDecl(decl, A, B) || []));
        if (!Array.isArray(myTeam._activeBuffs)) myTeam._activeBuffs = [];
        if (!myTeam._activeBuffs.some(b => b && b.key === BUFF_TYPES.HOLY_FIRE)) {
            myTeam._activeBuffs.push({ key: BUFF_TYPES.HOLY_FIRE, name: '圣火不熄', icon: '🕯️', permanent: true });
        }
        // UI 永久海克斯徽章由 ui/719 updateBuffSlots 按阵容自愈补齐（2026-11-27 收口，本文件不再往 UI store 写）
        // 枯禅轮回阵（第6关倒三角变体）在场判定：本队含魔化谢逊 → 金刚伏魔阵 30 点平回血停用（V2.2.0）
        const kuchanActive = (((teamOfDecl(decl, A, B) || [])))
            .some(u => u && u.name === '魔化谢逊');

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
                        self.state._sanDuFortify = true;
                        pushSkillAnnounce(data && data.log, self, '严阵以待',
                            `🛡️ 严阵以待：${self.name} 防御 +${Math.round(SAN_DU_DEF_BONUS * 100)}%，最大生命 +${Math.round(SAN_DU_HP_BONUS * 100)}%，受击反弹 ${Math.round(SAN_DU_FORTIFY_REBOUND * 100)}%`);
                    }
                });
            }
            // V2.7.20 老板口径：渡厄已有「首当其冲 + 严阵以待」，不再叠加防战职业加成（上一条已撤）。
            // 阵位授予（认位不认人）：2 号位=严阵以待（防御 +20% / 生命 +20% / 受击反弹 50%）；7/9 号位只保留金刚伏魔阵回血
            registerSettlementHook({
                when: SIGNAL_TYPES[meta.signalKeys[1]],
                priority: meta.priority[1],
                handler: (data) => {
                    const team = ((teamOfDecl(decl, A, B) || []));
                    let fortifyUnit = null;
                    team.forEach(u => {
                        if (!u || !u.state) return;
                        const atTwo = u.alive && u.pos === 2 && sanDuNameSet().has(u.name);
                        u.state._sanDuFortify = atTwo;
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
                when: SIGNAL_TYPES[meta.signalKeys[5]],
                priority: meta.priority[5],
                handler: (data) => {
                    const { unit, target } = data || {};
                    // 阶段三（2026-12-21）：数值/状态改读统一结算事实 payload.settlement（core/209），缺了直接抛错
                    const settlement = data && data.settlement;
                    if (!settlement) throw new Error('342 严阵以待反击: AFTER_DAMAGE_APPLIED 缺 settlement（core/209 统一结算事实）');
                    if (!unit || !target || !target.alive || !target.state || !target.state._sanDuFortify) return;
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
                        factData: { reboundDmg: value, unitName: unit.name, attackerUid: unit.uid, unitUid: target.uid }
                    });
                }
            });
        } else if (decl.buffType === 'doubleAttack') {
            // V2.7.8 老板口径：渡劫在概率连击之外，额外吃一套战士职业加成（content roles.战士 = +3攻/+3防/+30血）
            // V2.7.9 关键修复：core/210 每回合都会重跑 installDeclaredSkills → 安装必须幂等，只生效一次
            // V2.7.11：仅倒三角（枯禅轮回阵）生效
            if (kuchanActive && !self.state._sanDuWarriorBonus) {
                self.state._sanDuWarriorBonus = true;
                applyRoleBonusMods(self, ROLE_TYPES.WARRIOR, '三渡·战士加成', 'sanDuWarrior');
            }
            // 渡劫·概率连击：命中/闪避后 80% 概率追加一次（每回合只掷一次骰，不 100% 必发）
            // 格子 ⚡：连击不是轮盘抽的，step.doubleStrikeUid 里没有他 → 用常驻旗给格子补 logo
            self.state._sanDuDoubleStrike = true;
            const DOUBLE_RATE = requireSkillParams(decl.stolenFrom || decl.name, 'monkDoubleAttack').prob;
            const submitSecond = (data) => {
                if (!data || data.unit !== self || !self.alive) return;
                if (self.state._doubleStrikeRolled) return;
                self.state._doubleStrikeRolled = true;
                if (self.state._doubleStriked) return;
                // 概率掷骰走全仓惯例 nextInt(1,100)（205 同款）；nextFloat 不是本仓 RNG 的 API（EventBus 会吞 TypeError，症状=连击静默死）
                if (getBattleRng().nextInt(1, 100) > DOUBLE_RATE * 100) return;
                self.state._doubleStriked = true;
                const fact = {
                    factType: FACT_TYPES.DOUBLE_STRIKE,
                    data: { success: true, unitName: self.name }
                };
                if (Array.isArray(data.deferredFacts)) data.deferredFacts.push(fact);
                else if (Array.isArray(data.log)) data.log.push(fact);
                if (!Array.isArray(data.extraRequests)) data.extraRequests = [];
                data.extraRequests.push({
                    unit: self,
                    targetUid: (data.target && data.target.alive && !data.target.state._pendingDeath) ? data.target.uid : null,
                    reason: 'doubleStrike',
                    actedMode: 'allow',
                    priority: 10,
                    ignoreBlock: true
                });
            };
            registerSettlementHook({ when: SIGNAL_TYPES[meta.signalKeys[6]], priority: meta.priority[6], handler: submitSecond });
            registerSettlementHook({ when: SIGNAL_TYPES[meta.signalKeys[7]], priority: meta.priority[7], handler: submitSecond });
            // 每回合重置掷骰与追加标记（_doubleStriked 由核心统一清，这里只补掷骰标记）
            registerSettlementHook({
                when: SIGNAL_TYPES[meta.signalKeys[2]],
                priority: meta.priority[2],
                handler: () => { self.state._doubleStrikeRolled = false; self.state._doubleStriked = false; }
            });
        } else if (decl.buffType === 'dodge') {
            // 渡难·流云身法：闪避 +25%，V2.7.8 再追加 20%（合计 45%，仅倒三角枯禅轮回阵生效）
            self.state._sanDuLiuYun = true;
            const LIU_YUN = requireSkillParams(decl.stolenFrom || decl.name, 'monkLiuYun');
            const dodgeTotal = LIU_YUN.dodgeRate + (kuchanActive ? LIU_YUN.extraDodge : 0);
            registerDodgeRule((target) => (target && target.uid === self.uid && target.alive ? dodgeTotal : 0));
            registerSettlementHook({
                when: SIGNAL_TYPES[meta.signalKeys[3]],
                priority: meta.priority[3],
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
            when: SIGNAL_TYPES[meta.signalKeys[4]],
            priority: meta.priority[4],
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
};

// ── 炎魔狮王：被金刚伏魔圈锁死 ──
// V2.1.0：免疫控制；双发炎爆——回合开始固定 18 点，轮到自己蓄力，回合收尾（ROUND_SETTLED）再打 28 点
export const blazeLionKingHandler = {
    fields: {},
    install({ A, B, decl }) {
        const self = findSelf(A, B, decl);
        if (!self) return;
        // 炎魔免疫控制（2026-11-22 老板口径）：眩晕/击退/换位一律不吃
        self.state._ctrlImmune = true;

        // 炎爆统一出口：随机挑一名明教非召唤单位，真伤 + 火球演出 + 战报
        //   forceSeparator：回合开始那发紧跟「第N回合开始」头，播放层默认不画分隔符（省墨），
        //   但炎爆是独立伤害事件，必须强制自成一组，所以单独抬一个 separatorForce 放行。
        function fireBurst(dmg, data, title, forceSeparator) {
            if (!self.alive) return;
            const pool = (((data && data.A) || A) || []).filter(u => u && u.alive && u.camp === CAMP_TYPES.ALLY && !u.isSummon);
            if (pool.length === 0) return;
            const victim = pool[getBattleRng().nextInt(0, pool.length - 1)];
            // 可被闪避：只判闪避率（规则型 + buff 闪避），不走进攻链 resolveAttackHit，
            //   因此不会触发闪避后的反伤/眩晕/追击（老板口径：可闪，但无闪避反击）。
            const vSide = teamOf(victim, (data && data.A) || A, (data && data.B) || B);
            const dodgeStats = computeBuffStats(victim, (vSide && vSide._activeBuffs) || [], vSide);
            const dodgeRate = computeDodgeChance(victim, self, dodgeStats);
            if (dodgeRate > 0 && getBattleRng().nextInt(1, 100) <= Math.round(dodgeRate * 100)) {
                pushSkillAnnounce(data && data.log, self, title,
                    `炎魔狮王${title}轰向 ${victim.name}，被其身法闪开！`,
                    {
                        floatText: '💨', floatUid: victim.uid,
                        needsSeparator: true,
                        separatorForce: forceSeparator || undefined
                    });
                return;
            }
            applyStatChange(victim, 'hp', -dmg, self, `炎魔狮王·${title}`, true, false);
            pushSkillAnnounce(data && data.log, self, title,
                `炎魔狮王${title}轰向 ${victim.name}，造成 ${dmg} 点真实伤害！`,
                {
                    cue: {
                        kind: SKILL_CUE_KINDS.BLAZE_BURST,
                        self: { uid: self.uid, camp: self.camp, pos: self.pos },
                        target: { uid: victim.uid, camp: victim.camp, pos: victim.pos }
                    },
                    needsSeparator: true,
                    floatText: `🔥-${dmg}`, floatUid: victim.uid,
                    separatorForce: forceSeparator || undefined
                });
        }

        const meta = MECHANIC_META[MECHANIC_TYPES.BLAZE_LION_KING];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],
            handler: (data) => {
                if (!self.alive) return;
                // 永久无法行动：_stunned 每回合被重置，这里每回合重新压上（跳过出手/行动）
                self.state._stunned = true;
                self.state._blazeCharged = false;
                // 回合开始固定一发 28（V2.7.14 老板口径：18 取消，统一按 28 打）
                fireBurst(28, data, '炎爆', true);
            }
        });

        // 蓄力循环（V2.7.16 老板口径：炎魔狮王不挨打引爆）：
        //   回合开始固定一发 28 → 轮到自己行动时进入蓄力 → 回合收尾蓄力完成打一发 28。
        //   「被攻击立刻引爆」只属于魔化谢逊，炎魔不挂该钩子。
        function enterCharge(data, label) {
            if (self.state._blazeCharged) return;
            self.state._blazeCharged = true;
            pushSkillAnnounce(data && data.log, self, '蓄力',
                `🔥 ${label}烈焰凝聚，蓄力待发…`,
                { floatText: '🔥', floatUid: self.uid, needsSeparator: true });
        }
        function fireCharged(data, label) {
            if (!self.state._blazeCharged) return;
            self.state._blazeCharged = false;
            fireBurst(28, data, label);
        }

        // 「轮到自己」：炎魔被眩晕跳过，走的是 PASS 分支的 ON_UNIT_ACTED，这里只负责开始蓄力
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],
            handler: (data) => {
                if (!self.alive || !data || data.unit !== self) return;
                enterCharge(data, '炎魔狮王');
            }
        });

        // 回合收尾（所有单位行动完、回合结束结算前）：蓄着就炸出去
        //   ⚠️ 不能挂 ON_ROUND_END——那是每次出手后广播，会一回合打很多次。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[2]],
            priority: meta.priority[2],
            handler: (data) => {
                if (!self.alive) return;
                fireCharged(data, '炎爆');
            }
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.MONK_FIXED_BUFF, monkFixedBuffHandler);
registerMechanicHandler(MECHANIC_TYPES.BLAZE_LION_KING, blazeLionKingHandler);

// ── 魔化谢逊：被金刚伏魔圈锁死（第6关倒三角·枯禅轮回阵核心，V2.2.0） ──
// 锁 5 号位不动（攻 0，输出全走收尾真伤）；回合收尾对全场随机 2 发 28 点真伤（敌我不分=魔化）；
// 任一三渡血量首次跌破 70%/40% 时驱动枯禅轮回：三渡按实际站位顺时针轮转 1→3→8→1。
// 真伤按任务书口径不可闪避（与炎爆 V2.1.3 的「可闪」口径不同）——要改成可闪说一声。
export const demonXiexunHandler = {
    fields: {},
    install({ A, B, decl }) {
        const self = findSelf(A, B, decl);
        if (!self) return;
        // 数值唯一来源：content characters['魔化谢逊'].mechanics[0].params（缺项才回退下方内置常量）
        const P = decl.params || {};
        const pBurstDmg = P.burstDmg != null ? P.burstDmg : DEMON_BURST_DMG;
        const pShieldPct = P.shieldPct != null ? P.shieldPct : DEMON_SHIELD_PCT;
        const pShots = P.shotsPerVolley != null ? P.shotsPerVolley : DEMON_SHOTS_PER_VOLLEY;
        self.state._ctrlImmune = true;   // 免疫控制（同炎魔）
        self._allowStatWrite = true;     // 合法直写：三渡不普攻，构造期规范值
        self.atk = 0;                    // 不普攻：攻 0（含基础值），输出全走收尾真伤
        self._allowStatWrite = false;
        self.state._baseAtk = 0;
        self.state._noRestMark = true;   // 格子不显示 😴 休息标记（老板 2026-11-24 报「谢逊职业 logo 是个晕」）
        const meta = MECHANIC_META[MECHANIC_TYPES.DEMON_XIEXUN];
        // 三渡花名册（本队、存活）
        const trio = () => (((teamOfDecl(decl, A, B) || [])))
            .filter(u => u && sanDuNameSet().has(u.name) && u.alive);

        // 开局先轰一发 28（轰完立刻续蓄）；之后只由 ①被攻击 ②回合收尾 触发开轰。
        // 每回合压 _stunned（同炎魔：_stunned 会被引擎每回合重置）
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],
            handler: () => {
                if (!self.alive) return;
                self.state._stunned = true;
                self.state._demonOpened = false;
                // 老板 2026-11-26：开局这一发不再挂在 ROUND_START——拒马/幼狮等召唤也发生在 ROUND_START，
                //   同一步里渲染会直接显示扣完血的结果（拒马 30 → 2，中间的 30 看不到）。
                //   改为本回合「第一个单位行动前」开轰（下方 BEFORE_ACTION_SELECT），此时召唤物已按初始血量渲染过。
            }
        });

        // 开局轰（比 ROUND_START 晚一步）：本回合第一个单位行动前轰一发 28，轰完续蓄；每回合只一次。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[2]],
            priority: meta.priority[2],
            handler: (data) => {
                if (!self.alive) return;
                if (self.state._demonOpened) return;
                self.state._demonOpened = true;
                fireVolley(data, true);
            }
        });

        // 魔化真伤统一出口（V2.2.1 起可被闪避；自家人改为回血）
        //   ⚠️ 不能挂 ON_ROUND_END——那是每次出手后广播，会一回合打很多次。
        // V2.2.1：真伤可被闪避（老板 2026-11-24 口径，与正三角炎爆一致）——先判闪避率，
        //   闪开则本次不掉血、飘「闪避！」；不走进攻链，因此不触发闪避后的反击/追击。
        // V2.2.2（2026-11-24 老板口径）：恢复敌我不分，但打到自家人时改为**回血 28**（不判闪避）——
        //   魔化谢逊发狂不分敌我，落在三渡身上反而是「拍醒队友」。
        function demonStrike(data) {
            if (!self.alive) return;
            const aSide = ((data && data.A) || A) || [];
            const bSide = ((data && data.B) || B) || [];
            const pool = [...aSide, ...bSide].filter(u => u && u.alive && !u.isSummon && u.uid !== self.uid);
            if (pool.length === 0) return;
            const victim = pool[getBattleRng().nextInt(0, pool.length - 1)];
            // 自家人：改判回血，不回血判闪避
            if (victim.camp === self.camp) {
                const hpBefore = victim.hp;
                applyStatChange(victim, 'hp', pBurstDmg, self, '魔化·枯禅回血');
                emitHpChange(victim);
                const healed = Math.max(0, Math.round(victim.hp - hpBefore));
                pushSkillAnnounce(data && data.log, self, '魔化',
                    `💚 魔化谢逊反手一掌拍醒 ${victim.name}，回复 ${healed} 点生命`,
                    {
                        floatText: '💚', floatUid: victim.uid, tone: 'heal', needsSeparator: true,
                        // 老板 2026-11-24 口径：回血不要火球，要「圣光/十字架」那种治疗演出
                        cue: {
                            kind: SKILL_CUE_KINDS.DEMON_HEAL,
                            target: { uid: victim.uid, camp: victim.camp, pos: victim.pos }
                        }
                    });
                return;
            }
            const vSide = victim.camp === CAMP_TYPES.ALLY ? aSide : bSide;
            const dodgeStats = computeBuffStats(victim, (vSide && vSide._activeBuffs) || [], vSide);
            const dodgeRate = computeDodgeChance(victim, self, dodgeStats);
            if (dodgeRate > 0 && getBattleRng().nextInt(1, 100) <= Math.round(dodgeRate * 100)) {
                pushSkillAnnounce(data && data.log, self, '魔化',
                    `💀 魔化谢逊扑向 ${victim.name}，被其身法闪开！`,
                    { floatText: '闪避！', floatUid: victim.uid, needsSeparator: true });
                return;
            }
            const hpBefore = victim.hp;
            applyStatChange(victim, 'hp', -pBurstDmg, self, '魔化·枯禅真伤', true, false);
            // 真伤不走攻击链，没有扣血广播 → 格子血条不刷新（老板 2026-11-26 报「轰了但血条像没变」）
            emitHpChange(victim);
            const lost = Math.max(0, Math.round(hpBefore - victim.hp));
            pushSkillAnnounce(data && data.log, self, '魔化',
                `💀 魔化谢逊发狂，对 ${victim.name} 造成 ${lost} 点真实伤害（${Math.round(hpBefore)} → ${Math.max(0, Math.round(victim.hp))}）！`,
                {
                    floatText: `💀-${lost}`, floatUid: victim.uid, needsSeparator: true,
                    // 老板 2026-11-24 报「谢逊打伤害没有炎爆那种演出」：复用炎爆三段（凝球→飞行→爆开）
                    cue: {
                        kind: SKILL_CUE_KINDS.DEMON_BURST,
                        slow: true,   // 老板 2026-11-25：开轰动画慢一点，看得清
                        self: { uid: self.uid, camp: self.camp, pos: self.pos },
                        target: { uid: victim.uid, camp: victim.camp, pos: victim.pos }
                    }
                });
        }
        // 蓄力循环（V2.5.0，2026-11-25 老板口径）：
        //   开局轰一发 28 → 蓄力；蓄力状态下 ①被攻击 ②回合收尾 —— 任一发生就再轰一发，
        //   轰完立刻续蓄（所以只要还在挨打，就会一直「挨一下→轰一发→再蓄」）。
        //   落到明教=28 真伤（可闪避），落到自家三渡=回 28 生命（圣光演出）。
        function enterCharge(data, silent) {
            self.state._demonCharged = true;
            // 回合收尾补轰后的续蓄静默（老板 2026-11-29：收尾那下别再刷「蓄力待发」）
            if (silent) return;
            pushSkillAnnounce(data && data.log, self, '蓄力',
                '🔥 魔化谢逊魔气凝聚，蓄力待发…',
                { floatText: '🔥', floatUid: self.uid, needsSeparator: true });
        }
        function fireVolley(data, force, silentCharge) {
            if (!force && !self.state._demonCharged) return;
            self.state._demonCharged = false;
            for (let i = 0; i < pShots; i++) demonStrike(data);
            // 每释放一次（轰人/给队友回血都算）叠 pShieldPct 比例的最大生命护盾（content params.shieldPct）
            const shield = Math.floor(getStat(self, 'maxHp') * pShieldPct);
            if (shield > 0) {
                self.state._shield = (self.state._shield || 0) + shield;
                pushSkillAnnounce(data && data.log, self, '魔化',
                    `🛡️ 魔化谢逊魔气护体，获得 ${shield} 点护盾（当前 ${Math.round(self.state._shield)}）`,
                    { floatText: '🛡️', floatUid: self.uid });
            }
            enterCharge(data, silentCharge);   // 轰完立刻重新蓄力
        }
        // 被攻击：蓄力中就开轰（没蓄力就先蓄，正常流程下开局已蓄满，此分支只在极端时序出现）
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[3]],
            priority: meta.priority[3],
            handler: (data) => {
                if (!self.alive || !data || data.target !== self) return;
                const settlement = data.settlement;
                if (!settlement) throw new Error('342 魔化谢逊: AFTER_DAMAGE_APPLIED 缺 settlement（core/209 统一结算事实）');
                if (!(settlement.dmg > 0)) return;
                if (self.state._demonCharged) fireVolley(data);
                else enterCharge(data);
            }
        });
        // 回合收尾：蓄力中就开轰（轰完续蓄，下一回合开局即处于蓄力）
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[5]],
            priority: meta.priority[5],
            handler: (data) => { if (self.alive) fireVolley(data, true, true); }
        });

        // 枯禅轮回（老板 2026-11-26 口径）：三渡**每被攻击一次**就判定一次——
        //   把当前血量比例最低的那位换到 8 号位（本身已在 8 号位则不动、不播报）。
        //   不再用 70%/40% 血量阈值，也不再额外 1/3 对调；回血仍走「8 号位轮到行动前，每回合一次」。
        //   ！三渡免疫控制，swapUnitPositions 必须 friendlyPull:true 放行 core/214 的免控拦截（自家阵法轮转=友方拉）。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[4]],
            priority: meta.priority[4],
            handler: (data) => {
                if (!data || !data.target) return;
                const settlement = data.settlement;
                if (!settlement) throw new Error('342 枯禅轮回: AFTER_DAMAGE_APPLIED 缺 settlement（core/209 统一结算事实）');
                if (!(settlement.dmg > 0)) return;
                const monks = trio();
                if (monks.length < 3) return;
                if (!monks.includes(data.target)) return;   // 只认三渡自己挨打
                const at = (p) => monks.find(u => u.pos === p) || null;
                const at8 = at(8);
                if (!at8) return;
                // 老板 2026-11-27 口径：按「绝对血量」最低者换位（三渡最大血不同，比比例会让高血职业抢 8 号位）
                const lowest = monks.reduce((a, b) => (b.hp < a.hp ? b : a));
                if (lowest === at8) return;   // 血最少的已在 8 号位：不旋转，也不回血（V2.7.21 老板口径：不转就不回）
                // 三人整体旋转（老板 2026-11-27 口径）：不是两两互换，是顺时针/逆时针三个格子一起转；
                //   方向自动选「能让血最少者落到 8 号位」的那一边。血最少者本来就在 8 号位 → 不转，也不回血。
                const ring = monks.slice().sort((a, b) => a.pos - b.pos);
                const iLow = ring.indexOf(lowest);
                const i8 = ring.indexOf(at8);
                const clockwise = ((iLow + 1) % 3) === i8;
                const order = clockwise ? ring : [ring[0], ring[2], ring[1]];
                const fromPosOf = new Map(ring.map(u => [u.uid, u.pos]));
                const [A, B, C] = order;
                // 环序 A→B→C→A：两次对换 (A C) 再 (A B) 完成 3-循环
                if (!swapUnitPositions(A, C, data.log, { friendlyPull: true })) return;
                if (!swapUnitPositions(A, B, data.log, { friendlyPull: true })) return;
                const posCycle = [
                    { uid: A.uid, fromPos: fromPosOf.get(A.uid), toPos: fromPosOf.get(B.uid) },
                    { uid: B.uid, fromPos: fromPosOf.get(B.uid), toPos: fromPosOf.get(C.uid) },
                    { uid: C.uid, fromPos: fromPosOf.get(C.uid), toPos: fromPosOf.get(A.uid) }
                ];
                pushSkillAnnounce(data.log, lowest, '枯禅轮回',
                    `☸️ 枯禅轮回（${clockwise ? '顺时针' : '逆时针'}）：${A.name}→${posCycle[0].toPos}号位，${B.name}→${posCycle[1].toPos}号位，${C.name}→${posCycle[2].toPos}号位`,
                    {
                        floatText: '☸️', floatUid: lowest.uid, needsSeparator: true,
                        posCycle, camp: lowest.camp
                    });
                // 换位落地即回血（老板 2026-11-26 拍板）：不等他行动——本回合已行动过的人被换进 8 号位
                //   原本会永远错过回血；改为换入当场回 40%，仍受「每回合每人一次」闸约束。
                healKuchan8(lowest, data.log);
            }
        });

        // 8 号位回血唯一出口：换入 8 号位当场回 40% 最大生命（每回合每人一次，满血不刷行）
        function healKuchan8(u, log) {
            if (!u || !u.alive || u.state._kuchanHealed) return;
            const maxHp = getStat(u, 'maxHp');
            if (!(u.hp < maxHp)) return;
            u.state._kuchanHealed = true;
            const hpBefore = u.hp;
            applyStatChange(u, 'hp', Math.floor(maxHp * SAN_DU_KUCHAN_HEAL_RATE), self, '枯禅轮回回复');
            emitHpChange(u);
            const healed = u.hp - hpBefore;
            if (healed > 0) {
                pushSkillAnnounce(log, u, '枯禅轮回',
                    `🌿 ${u.name} 在谢逊身后入定，回复 ${Math.round(healed)} 点生命（${Math.round(hpBefore)} → ${Math.round(u.hp)}）`,
                    { floatText: '🌿', floatUid: u.uid, tone: 'heal' });
            }
        }
        // 8 号位枯禅回血闸：每回合开头重置（每回合每人最多回一次，防渡劫连击/多次换位刷血）
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],
            handler: () => { trio().forEach(u => { u.state._kuchanHealed = false; }); }
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.DEMON_XIEXUN, demonXiexunHandler);
