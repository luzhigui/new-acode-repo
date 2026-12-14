// modules/344-common-mech-poison-monk.js — 空闻（业火轮回） / 班淑娴（妒心奇毒）
// 定位：M104 弱精英随机混入（modules/330 的 SIX_SECTS_WEAK_ELITE_POOLS），不进关卡固定池、不改 squadVariants。
// 玩家口径（网页端任务书 2026-11-28，2026-11-29 老板二次改版）：
//   空闻：任一角色阵亡 → 业火焚身，全场存活单位按「当前生命 10%」掉血（空闻自己同样吃伤害）；累计引爆 3 次后觉醒，
//         攻击 +50%（永久），此后每次攻击附带破防 30。
//         业火六重（6 次）立即永久 +10 防/+30 生命上限；九重（9 次）此后每次出手前 +10 防/+10 生命上限；
//         二十重（20 次）此后每次出手前 +10 攻/+20 防/+30 生命上限。
//         每次引爆额外给自己叠 1 层「妹妹精通」：数值直接读小昭 mastery，逐层 1→2→…→6，6 层封顶（不跳层）。
//   班淑娴：每回合开始锁敌方「攻击最高者」下毒（防御 -20%/层）与「防御最高者」下毒（攻击 -20%/层）；
//         毒持续 3 回合、可叠加，每层每回合扣 4% 最大生命；何太冲阵亡 → 自身攻击永久 +50%，全场敌人一起染毒。
// 与任务书的实现差异（都是引擎既有口径，不改变玩家可感知效果）：
//   ① 业火不走 declarations：ON_UNIT_DEATH 是纯通知广播，没有任何一方消费 declarations（原写法等于不生效）；
//      改为直接 applyStatChange + emitHpChange，格子血条/日志才同步（同 342 魔化谢逊真伤口径）。
//   ② 毒发补 emitHpChange：否则掉的是引擎血量、格子血条不刷新。
//   ③ 破防取 min(20, 当前防御)：防御已为 0 时不发空词条（同 core/203 战士破防口径）。
//   ④ 觉醒 / 丧夫狂怒 / 妹妹精通都按 mod.group 查重：install 每回合重跑，靠 state 标记会重复叠加（渡厄踩过的坑）。
// V1.1.1 | 2026-11-29 老板三改：① 空闻取消自身免疫、破防 30 → 20，妹妹精通逐层 1→6 不再 4 层跳 6；
//   ② 妒心奇毒持续 2 → 3 回合。
// V1.1.0 | 2026-11-29 老板改版：① 空闻业火自己免疫 + 每次引爆叠 1 层妹妹精通（读小昭 mastery，4 层后跳 6、封顶 6）；
//   ② 班淑娴改为「攻击最高 → 减其防御」「防御最高 → 减其攻击」双目标下毒，毒持续 2 回合且按层数叠加（毒发也按层数放大）。
// V1.0.1 | 2026-11-29 妒心奇毒补免疫判定：isImmuneTo(target,'poison')，普通下毒跳过免毒者顺延下一位，
//   丧夫狂怒全场染毒也跳过（防化弟子在场时明教不再被下毒）
// V1.0.0 | 2026-11-28 首次实装（M104 精英混入：空闻 / 班淑娴）
// V1.1.2 | 2026-11-30 业火表现优化（老板：手机上逐人飘字太卡）：删掉 12 条逐人 SKILL_ANNOUNCE/飘字，
//   只发一条带 burnUids/burnHits 的报幕 → render BURN_FIELD 画到独立浮层（火块 + 伤害数字）。
// V1.1.3 | 2026-11-30 空闻新增业火九重（≥9 次，出手前 +20 防）/ 二十重（≥20 次，出手前 +20 攻 +20 血上限）
// V1.1.4 | 2026-12-01 业火载荷加 burnHits（每人实际掉血），供 render 浮层飘伤害数字
// V1.1.5 | 2026-12-02 业火统计口径：同阵营（含空闻自己）只记承伤，不算空闻的输出伤害（source 置空）
// V1.2.0 | 2026-12-02 空闻/班淑娴数值收口到 content params（yeHuo/duJi），代码不再写死
// V1.3.0 | 2026-12-07 班淑娴专属海克斯「大度」：召唤 M97 峨眉弟子 + 弟子每次行动（攻击/休息，走 ON_UNIT_ACTED）给何太冲回 20% 最大生命
// V1.3.1 | 2026-12-07 修 P0：banShuXianPoisonHandler.install 漏解构 log，触发「大度」召唤时 ReferenceError: log is not defined（双海克斯下整场中止）
// V1.3.0 | 2026-12-07 班淑娴专属海克斯「大度」：召唤 M97 峨眉弟子 + 弟子每次行动（攻击/休息，走 ON_UNIT_ACTED）给何太冲回 20% 最大生命
// V1.4.0 | 2026-12-07 空闻专属海克斯「往生」：同阵营每阵亡 1 人，全体存活同门回复空闻最大生命 5%（空闻阵亡即失效）
// V1.5.1 | 2026-12-12 补版本日志行（VER 早已抬到 V1.5.1，日志只到 V1.5.0，ver-drift 断言②判 VER 领先）。本轮不改逻辑，具体改动以抬升时的提交为准。
// V1.5.0 | 2026-12-12 空闻三档成长重做：破防 20→30；新增六重（6 次，一次性 +10 防/+30 血上限）；九重改每次出手 +10 防/+10 血上限；二十重改每次出手 +10 攻/+20 防/+30 血上限。往生改版：删除阵亡回血，抽到后每回合开始必引爆一次业火并计入业火次数
export const VER = 'modules/344-common-mech-poison-monk.js V1.5.2';

import { registerSettlementHook, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, DAMAGE_TYPES, BUFF_TYPES, FACT_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { addMod, applyStatChange, getStat, emitHpChange, refreshMaxHp, removeModsByGroup, getBattleRng, previewHeal, recordHpAudit } from '../core/214-battle-shared.js';
import { spawnUnit, pickFreePos } from '../core/205-battle-horse.js';
import { isImmuneTo } from '../core/218-state-keys.js';   // 免疫唯一入口（防化弟子 _immunePoison 必须生效）
import { pushSkillAnnounce, requireSkillParams, pushFact } from './305-elite-helpers.js';
import { CONFIG, getGameData } from '../core/201-config-5v5-test.js';

// ── 数值唯一来源（改数值只改这里）──
// 数值统一由 content skills.yeHuo / duJi 的 params 在 install 时注入（不再代码写死）
let KONG_WEN_FIRE_RATE;
let KONG_WEN_AWAKEN_COUNT;
let KONG_WEN_AWAKEN_ATK;
let KONG_WEN_BREAK_DEF;
let DU_JI_LAYER_KEEP;
function duJiMul(layers) { return -(1 - Math.pow(DU_JI_LAYER_KEEP, layers)); }   // n 层合成单条 mul 词条
let DU_JI_DOT_RATE;
let DU_JI_ROUNDS;
let DU_JI_RAGE_ATK;
const DU_JI_KIND = { DEF: 'defDown', ATK: 'atkDown' };   // 攻击最高 → 减防御；防御最高 → 减攻击
const DA_DU_DISCIPLE = '峨眉弟子';   // 班淑娴·大度召唤模板（M97，面板读 content characters）

// 永久词条防重：按 addMod 的 group 查（不许用 state 标记，clone 会丢）
function hasModGroup(unit, stat, group) {
    return ((unit && unit._mods && unit._mods[stat]) || []).some(m => m && m.group === group);
}

// ── 空闻：业火轮回 ──
export const kongWenFireHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;
        const YE_HUO = requireSkillParams(decl.stolenFrom || decl.name, 'yeHuo');
        KONG_WEN_FIRE_RATE = YE_HUO.fireRate;
        KONG_WEN_AWAKEN_COUNT = YE_HUO.awakenCount;
        KONG_WEN_AWAKEN_ATK = YE_HUO.awakenAtk;
        KONG_WEN_BREAK_DEF = YE_HUO.breakDef;

        // 妹妹精通：参数与上限都直接读小昭（老板 2026-11-29：不许另立一套数值）
        const mastery = requireSkillParams('小昭', 'mastery');
        const MASTERY_CAP = CONFIG.ROLES.length + CONFIG.MASTERY_FULL_BONUS_LAYERS;   // 4 + 2 = 6（上限同妹妹）

        // 业火引爆唯一出口：「任一角色阵亡」与「往生每回合」共用；计数 / 成长 / 觉醒全在这里
        const igniteFire = (log) => {
                if (self.state._isYeHuoProcessing) return;   // 同帧防重入（业火自己打死人不再套娃）
                self.state._isYeHuoProcessing = true;
                try {
                    // 全场一起烧（空闻自己也吃业火，2026-11-29 老板取消免疫）
                    const allAlive = [...(A || []), ...(B || [])].filter(u => u && u.alive);
                    const parts = [];
                    const burnUids = [];
                    const burnHits = [];   // 每人实际掉血（浮层飘数字用；护盾吸收后按真实差值给）
                    // 同阵营（含空闻自己）被烧：只记承伤，不算空闻的输出伤害（2026-12-02 老板）
                    //   core/214 recordCombatStat：target.dmgTaken 与 source 无关照样记；
                    //   source.dmgDealt 只在 source 非空时记 —— 这里把 source 置空，掉血数值不变。
                    const selfSideUids = new Set((selfTeam || []).map(x => x && x.uid));
                    for (const u of allAlive) {
                        const dmg = Math.floor(u.hp * KONG_WEN_FIRE_RATE);
                        if (dmg <= 0) continue;
                        const before = Math.round(u.hp);
                        applyStatChange(u, 'hp', -dmg, selfSideUids.has(u.uid) ? null : self, '业火焚身');
                        emitHpChange(u);
                        const lost = Math.max(0, before - Math.round(u.hp));
                        burnUids.push(u.uid);
                        if (lost > 0) burnHits.push({ uid: u.uid, dmg: lost });
                        parts.push(`${u.name}（${before} → ${Math.round(u.hp)}）`);
                    }
                    self.state._yeHuoCount = (self.state._yeHuoCount || 0) + 1;
                    const kwCnt = self.state._yeHuoCount;

                    // 全场一起着火：一条报幕带 burnUids + burnHits，render 侧画到独立浮层（不吃格子重绘、不受倍速抹除）
                    // 播报顺序（2026-12-12 老板口径）：先报「第 N 次引爆」，再报六重/九重/二十重成长。
                    pushSkillAnnounce(log, self, '业火轮回',
                        `🔥 业火引爆！全场损失当前生命 10%（第 ${self.state._yeHuoCount} 次）${parts.length ? '：' + parts.join('、') : ''}`,
                        { floatText: '🔥', floatUid: self.uid, needsSeparator: true, burnField: true, burnUids, burnHits });

                    // 六重（6 次）：一次性永久 +防/+血上限（2026-12-12 老板新增）
                    if (kwCnt >= 6 && !self.state._kwLv6) {
                        self.state._kwLv6 = true;
                        addMod(self, 'def', { source: '业火六重', value: YE_HUO.kw6Def, ttl: 'permanent', group: 'kwLv6', op: 'add' });
                        addMod(self, 'maxHp', { source: '业火六重', value: YE_HUO.kw6Hp, ttl: 'permanent', group: 'kwLv6', op: 'add' });
                        refreshMaxHp(self, null, '业火六重');
                        emitHpChange(self);
                        if (log) pushSkillAnnounce(log, self, '业火·六重', `🔥 空闻业火六重：永久 +${YE_HUO.kw6Def} 防、+${YE_HUO.kw6Hp} 生命上限`, { floatText: '🔥', floatUid: self.uid, needsSeparator: true });
                    }
                    // 9 次：解锁「每次出手前 +防/+血上限」
                    if (kwCnt >= 9 && !self.state._kwLv9) {
                        self.state._kwLv9 = true;
                        if (log) pushSkillAnnounce(log, self, '业火·九重', `🔥 空闻业火九重，此后每次出手前 +${YE_HUO.kw9Def} 防 +${YE_HUO.kw9Hp} 生命上限`, { floatText: '🔥', floatUid: self.uid });
                    }
                    // 20 次：解锁「每次出手前 +攻/+防/+血上限」
                    if (kwCnt >= 20 && !self.state._kwLv20) {
                        self.state._kwLv20 = true;
                        if (log) pushSkillAnnounce(log, self, '业火·二十重', `🔥 空闻业火二十重，此后每次出手前 +${YE_HUO.kw20Atk} 攻 +${YE_HUO.kw20Def} 防 +${YE_HUO.kw20Hp} 生命上限`, { floatText: '🔥', floatUid: self.uid });
                    }

                    // 妹妹精通：每次引爆老老实实 +1 层，1→2→…→6，6 层封顶（不跳层）
                    const cnt = (self.state._yeHuoMasteryCount || 0) + 1;
                    self.state._yeHuoMasteryCount = cnt;
                    const targetLayers = Math.min(MASTERY_CAP, cnt);
                    const gained = targetLayers - (self.state._yeHuoMasteryLayers || 0);
                    if (gained > 0) {
                        self.state._yeHuoMasteryLayers = targetLayers;
                        addMod(self, 'atk', { source: '妹妹精通', value: gained * mastery.atkPer, ttl: 'permanent', op: 'add', group: 'yeHuoMastery' });
                        addMod(self, 'def', { source: '妹妹精通', value: gained * mastery.defPer, ttl: 'permanent', op: 'add', group: 'yeHuoMastery' });
                        addMod(self, 'maxHp', { source: '妹妹精通', value: gained * mastery.hpPer, ttl: 'permanent', op: 'add', group: 'yeHuoMastery' });
                        refreshMaxHp(self, null, '妹妹精通');
                        emitHpChange(self);
                        pushSkillAnnounce(log, self, '妹妹精通',
                            `🕷 空闻习得妹妹的精通（${targetLayers} 层）：攻/防/血上限 +${gained * mastery.atkPer} / +${gained * mastery.defPer} / +${gained * mastery.hpPer}`,
                            { line: false, floatText: '🕷', floatUid: self.uid });
                    }

                    // 觉醒：攻击 +50%（按 group 查重，只挂一次）
                    if (self.state._yeHuoCount >= KONG_WEN_AWAKEN_COUNT && !self.state._isKongWenAwakened) {
                        self.state._isKongWenAwakened = true;
                        if (!hasModGroup(self, 'atk', 'yeHuoAwake')) {
                            addMod(self, 'atk', {
                                source: '金刚降魔', value: KONG_WEN_AWAKEN_ATK,
                                ttl: 'permanent', op: 'mul', group: 'yeHuoAwake'
                            });
                        }
                        pushSkillAnnounce(log, self, '金刚降魔',
                            '😡 空闻不再慈悲：攻击力 +50%，此后每次攻击附带破防！',
                            { floatText: '😡', floatUid: self.uid, needsSeparator: true });
                    }
                } finally {
                    self.state._isYeHuoProcessing = false;
                }
        };

        // 任一角色阵亡 → 业火焚身
        const meta = MECHANIC_META[MECHANIC_TYPES.KONG_WEN_FIRE];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],
            handler: (data) => {
                if (!self.alive) return;
                if (!data || !data.deadUnits || data.deadUnits.length === 0) return;
                igniteFire(data.log);
            }
        });

        // ── 往生（空闻专属海克斯，2026-12-07；2026-12-12 改版）──
        //   抽到后每回合开始必定引爆一次业火（计入业火总次数 → 推进六/九/二十重与妹妹精通）；
        //   空闻阵亡则光环失效。原「同门阵亡回血」已按老板口径删除。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],
            handler: (data) => {
                if (!self.alive) return;                       // 空闻阵亡 → 光环灭
                // 2026-12-14 老板口径：往生由整局改为持续 4 回合（原 permanent 太猛），到期后剩余回合归零即失效
                if (!(selfTeam._activeBuffs || []).some(b => b && b.key === BUFF_TYPES.KONG_WEN_PASSING && b.remaining > 0)) return;
                self.state._wangShengCount = (self.state._wangShengCount || 0) + 1;
                // 图标用 ⚰️（Unicode 4.1，老字体也有字形）：🪦 是 Unicode 13 新增，实机缺字形只显示方块（2026-12-14 老板报）
                if (data.log) pushSkillAnnounce(data.log, self, '往生', `⚰️ 往生：回合开始，业火自行引爆（往生第 ${self.state._wangShengCount} 次）`, { floatText: '⚰️', floatUid: self.uid, needsSeparator: true });
                igniteFire(data.log);
            }
        });

        // 觉醒后：每次攻击附带破防（走统一裁定入口，不直改属性）
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[2]],
            priority: meta.priority[2],
            handler: (data) => {
                if (!self.alive || !self.state._isKongWenAwakened) return;
                if (!data || data.unit !== self || !data.target) return;
                const defNow = Math.floor(getStat(data.target, 'def'));
                const reduce = Math.min(KONG_WEN_BREAK_DEF, defNow);
                if (reduce <= 0) return;   // 防御已归零：不发空词条
                if (!data.declarations) data.declarations = [];
                data.declarations.push({
                    type: EFFECT_TYPES.BREAK_DEF, value: reduce, source: self, target: data.target,
                    factData: { attackerName: self.name, targetName: data.target.name, reduce }
                });
            }
        });

        // 业火九重 / 二十重：每次出手前叠 buff（BEFORE_ATTACK 对每个出手者都会发，必须按 data.unit 过滤）
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[3]],
            priority: meta.priority[3],
            handler: (data) => {
                if (!data || data.unit !== self) return;
                if (!self.alive) return;
                if (self.state._kwLv9) {
                    addMod(self, 'def', { source: '业火九重', value: YE_HUO.kw9Def, ttl: 'permanent', group: 'kwLv9', op: 'add' });
                    addMod(self, 'maxHp', { source: '业火九重', value: YE_HUO.kw9Hp, ttl: 'permanent', group: 'kwLv9', op: 'add' });
                    refreshMaxHp(self, null, '业火九重');
                }
                if (self.state._kwLv20) {
                    addMod(self, 'atk', { source: '业火二十重', value: YE_HUO.kw20Atk, ttl: 'permanent', group: 'kwLv20', op: 'add' });
                    addMod(self, 'def', { source: '业火二十重', value: YE_HUO.kw20Def, ttl: 'permanent', group: 'kwLv20', op: 'add' });
                    addMod(self, 'maxHp', { source: '业火二十重', value: YE_HUO.kw20Hp, ttl: 'permanent', group: 'kwLv20', op: 'add' });
                    refreshMaxHp(self, null, '业火二十重');
                }
            }
        });
    }
};

// ── 班淑娴：妒心奇毒 ──
export const banShuXianPoisonHandler = {
    fields: {},
    install({ A, B, log, decl }) {
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        const enemyTeam = decl.camp === CAMP_TYPES.ALLY ? B : A;
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;
        const DU_JI = requireSkillParams(decl.stolenFrom || decl.name, 'duJi');
        DU_JI_LAYER_KEEP = DU_JI.layerKeep;
        DU_JI_DOT_RATE = DU_JI.dotRate;
        DU_JI_ROUNDS = DU_JI.rounds;
        DU_JI_RAGE_ATK = DU_JI.rageAtk;

        // _duJiPoison 形如 { defDown: {layers, rounds}, atkDown: {layers, rounds} }
        const readDuJi = (u) => {
            const raw = u && u.state && u.state._duJiPoison;
            return raw && typeof raw === 'object' ? raw : {};
        };

        // 按当前层数重挂限时词条：ttl:'round' 回合末会被引擎清掉，毒要跨回合，所以漫游时重挂
        const syncMods = (target) => {
            if (!target || !target.alive) return;
            removeModsByGroup(target, 'duJiDefDown');
            removeModsByGroup(target, 'duJiAtkDown');
            const st = readDuJi(target);
            const defSlot = st[DU_JI_KIND.DEF];
            const atkSlot = st[DU_JI_KIND.ATK];
            if (defSlot && defSlot.rounds > 0 && defSlot.layers > 0) {
                addMod(target, 'def', {
                    source: '妒心奇毒', value: duJiMul(defSlot.layers), ttl: 'round', op: 'mul', group: 'duJiDefDown'
                });
            }
            if (atkSlot && atkSlot.rounds > 0 && atkSlot.layers > 0) {
                addMod(target, 'atk', {
                    source: '妒心奇毒', value: duJiMul(atkSlot.layers), ttl: 'round', op: 'mul', group: 'duJiAtkDown'
                });
            }
        };

        const poison = (target, kind, data) => {
            if (!target || !target.alive) return;
            const cur = readDuJi(target);
            const slot = cur[kind] || { layers: 0, rounds: 0 };
            const layers = slot.layers + 1;
            // OBJECT 字段浅拷贝：按项目惯例整对象换新，别就地改
            target.state._duJiPoison = { ...cur, [kind]: { layers, rounds: DU_JI_ROUNDS } };
            syncMods(target);
            const statName = kind === DU_JI_KIND.DEF ? '防御' : '攻击';
            pushSkillAnnounce(data && data.log, self, '妒心奇毒',
                `🦠 班淑娴嫉妒最强者，给 ${target.name} 下了无解奇毒！（${statName}每层×85% 叠乘，${layers} 层当前剩 ${Math.round(Math.pow(DU_JI_LAYER_KEEP, layers) * 100)}%，持续 ${DU_JI_ROUNDS} 回合）`,
                { floatText: '🦠', floatUid: target.uid, needsSeparator: true });
        };

        // 每回合开始：攻击最高者 → 减其防御；防御最高者 → 减其攻击
        const metaPoison = MECHANIC_META[MECHANIC_TYPES.BAN_SHU_XIAN_POISON];
        registerSettlementHook({
            when: SIGNAL_TYPES[metaPoison.signalKeys[0]],
            priority: metaPoison.priority[0],
            handler: (data) => {
                if (!self.alive) return;
                const alive = (enemyTeam || []).filter(u => u && u.alive);
                if (alive.length === 0) return;
                // 2026-12-09 老板口径：妒心毒照常施放，免毒光环不挡施毒（毒落到人身上、回合开始由防化弟子解毒回奶）——
                //   原实现挑人阶段过滤免疫者，防化在场时毒永远上不去，解毒循环从未运转
                const pickTop = (stat) => [...alive]
                    .sort((a, b) => getStat(b, stat) - getStat(a, stat))[0];
                const atkTop = pickTop('atk');
                if (atkTop) poison(atkTop, DU_JI_KIND.DEF, data);
                const defTop = pickTop('def');
                if (defTop) poison(defTop, DU_JI_KIND.ATK, data);
                // 存量毒跨回合续挂词条（新下的已在 poison 内同步）
                alive.forEach(syncMods);
            }
        });

        // 毒发：回合收尾结算（ROUND_SETTLED 每回合只发一次；ON_ROUND_END 是每次出手都发，不能用）
        registerSettlementHook({
            when: SIGNAL_TYPES[metaPoison.signalKeys[1]],
            priority: metaPoison.priority[1],
            handler: (data) => {
                (enemyTeam || []).forEach((u) => {
                    if (!u || !u.alive) return;
                    const cur = readDuJi(u);
                    let layers = 0;
                    const next = { ...cur };
                    for (const kind of Object.values(DU_JI_KIND)) {
                        const slot = cur[kind];
                        if (!slot || slot.rounds <= 0) continue;
                        layers += slot.layers;
                        next[kind] = { ...slot, rounds: slot.rounds - 1 };
                    }
                    if (layers <= 0) return;
                    // 到期的毒层清掉；都没了就整块置空
                    const rest = Object.values(DU_JI_KIND).filter(k => next[k] && next[k].rounds > 0);
                    if (rest.length === 0) u.state._duJiPoison = null;
                    else u.state._duJiPoison = next;

                    const dmg = Math.floor(u.maxHp * DU_JI_DOT_RATE * layers);
                    if (dmg > 0) {
                        const before = Math.round(u.hp);
                        applyStatChange(u, 'hp', -dmg, self, '妒心奇毒发作', true, true, false, false, DAMAGE_TYPES.DOT);
                        emitHpChange(u);
                        pushSkillAnnounce(data && data.log, self, '妒心奇毒',
                            `🦠 ${u.name} 受到奇毒侵蚀（${layers} 层），损失 ${dmg} 点生命（${before} → ${Math.round(u.hp)}）`,
                            { floatText: `🦠-${dmg}`, floatUid: u.uid });
                    }
                });
            }
        });

        // 夫妻联动：何太冲阵亡 → 狂怒 + 全场染毒
        registerSettlementHook({
            when: SIGNAL_TYPES[metaPoison.signalKeys[2]],
            priority: metaPoison.priority[2],
            handler: (data) => {
                if (!self.alive) return;
                const dead = (data && data.deadUnits) || [];
                if (!dead.some(u => u && u.name === '何太冲')) return;
                if (!hasModGroup(self, 'atk', 'kuFuRage')) {
                    addMod(self, 'atk', {
                        source: '丧夫狂怒', value: DU_JI_RAGE_ATK, ttl: 'permanent', op: 'mul', group: 'kuFuRage'
                    });
                }
                (enemyTeam || []).forEach(u => { if (u && u.alive && !isImmuneTo(u, 'poison')) poison(u, DU_JI_KIND.DEF, data); });
                pushSkillAnnounce(data && data.log, self, '丧夫狂怒',
                    '💢 何太冲死了！班淑娴陷入狂怒：攻击 +50%，全场染毒！',
                    { floatText: '💢', floatUid: self.uid, needsSeparator: true });
            }
        });

        // ── 大度（班淑娴专属海克斯，2026-12-07）──
        //   ① 选到后第一个回合开始：随机空位召唤 1 名 M97 峨眉弟子（buff 自身挂 _daDuSummoned 防重复，弟子阵亡不补召）
        //   ② 持续期间该弟子每次「攻击或休息」→ 何太冲回复 20% 最大生命。
        //      休息信号：core/210 的 PASS 分支与攻击分支都发 ON_UNIT_ACTED（带 unit/A/B/log），无需给 core/210 加广播。
        const daDuBuff = (selfTeam._activeBuffs || []).find(b => b && b.key === BUFF_TYPES.BAN_SHU_XIAN_GRACE);
        if (daDuBuff && !daDuBuff._daDuSummoned) {
            const pos = pickFreePos(selfTeam, getBattleRng());
            if (pos != null) {
                const tpl = getGameData().characters?.[DA_DU_DISCIPLE];
                if (!tpl || typeof tpl.m !== 'number') {
                    throw new Error(`缺角色面板: characters.${DA_DU_DISCIPLE}（班淑娴·大度召唤依赖）`);
                }
                const role = (tpl.tags || []).find(x => Object.values(ROLE_TYPES).includes(x)) || ROLE_TYPES.WARRIOR;
                const disciple = spawnUnit(selfTeam, DA_DU_DISCIPLE, tpl.m, role, pos, null, self.camp);
                disciple.state._daDuOwnerUid = self.uid;
                daDuBuff._daDuSummoned = true;
                if (log) {
                    pushFact(log, FACT_TYPES.SUMMON_UNIT, { summonName: DA_DU_DISCIPLE, summonUid: disciple.uid, pos, byName: self.name, byUid: self.uid });
                    pushSkillAnnounce(log, self, '大度', `🌿 大度：${self.name} 召唤了 ${DA_DU_DISCIPLE}（${pos} 号位）`, { floatText: '🌿', floatUid: self.uid });
                }
            }
        }

        registerSettlementHook({
            when: SIGNAL_TYPES[metaPoison.signalKeys[3]],
            priority: metaPoison.priority[3],
            handler: (data) => {
                const unit = data && data.unit;
                if (!unit || !unit.alive) return;
                if (unit.state._daDuOwnerUid !== self.uid) return;
                if (!(selfTeam._activeBuffs || []).some(b => b && b.key === BUFF_TYPES.BAN_SHU_XIAN_GRACE)) return;
                const he = (selfTeam || []).find(u => u && u.alive && u.isHeTaichong);
                if (!he) return;   // 何太冲阵亡：没目标，回血停（海克斯本身不失效）
                const cfg = CONFIG.BUFFS[BUFF_TYPES.BAN_SHU_XIAN_GRACE] || {};
                const pct = cfg.healPct;
                if (!(pct > 0)) throw new Error('content 缺 buffs.banShuXianGrace.healPct（班淑娴·大度）');
                const amount = Math.max(1, Math.round(he.maxHp * pct));
                const actual = previewHeal(he, amount);
                if (actual <= 0) return;
                const before = Math.floor(he.hp);
                applyStatChange(he, 'hp', amount, self, '大度');
                recordHpAudit(he, 'daDuHeal', actual, '大度');
                emitHpChange(he);
                if (data.log) pushSkillAnnounce(data.log, self, '大度', `🌿 大度：${unit.name} 出手，${he.name} 回复 ${actual} 点生命（${before} → ${Math.round(he.hp)}）`, { floatText: `🌿+${actual}`, floatUid: he.uid });
            }
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.KONG_WEN_FIRE, kongWenFireHandler);
registerMechanicHandler(MECHANIC_TYPES.BAN_SHU_XIAN_POISON, banShuXianPoisonHandler);
