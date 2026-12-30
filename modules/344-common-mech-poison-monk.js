// modules/344-common-mech-poison-monk.js — 空闻（业火轮回） / 班淑娴（妒心奇毒）
// 预估字节数：约 27 KB（27767 字节）
// V1.6.3 | 2026-12-30 P0 核心去角色化：注册妒心奇毒冻结徽章提供器
// V1.6.2 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V1.6.1 | 2026-12-29 空闻业火次数/往生次数/重数里程碑/觉醒标记/精通账本迁入效果实例 kongWenLedger
// V1.6.0 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.6.0（本轮核心改动为架构迁移/拆分收口）
// V1.5.8 | 2026-12-27 空闻业火取消同帧防重入（允许套娃：业火只烧当前生命 10%，本身烧不死人）
// V1.5.7 | 2026-12-24 补版本日志行（VER 早已抬到 1.5.7，日志只到 1.5.6，ver-drift 断言②判 VER 领先）。本轮不改逻辑，具体改动以抬升时的提交为准。
export const VER = 'modules/344-common-mech-poison-monk.js V1.6.3';
// V1.5.6 | 2026-12-23 妒心奇毒播报的每层折扣改为读 DU_JI_LAYER_KEEP 动态拼（配合 content duJi.layerKeep 0.85→0.90，不再写死 ×85%）

import { registerSettlementHook, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { registerMechanicHandler, registerFrozenBadgeProvider } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, DAMAGE_TYPES, BUFF_TYPES, FACT_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { addMod, applyStatChange, getStat, emitHpChange, refreshMaxHp, removeModsByGroup, getBattleRng, previewHeal, recordHpAudit } from '../core/214-battle-shared.js';
import { spawnUnit, pickFreePos } from '../core/205-battle-horse.js';
import { isImmuneTo } from '../core/218-state-keys.js';   // 免疫唯一入口（防化弟子 _immunePoison 必须生效）
import { pushSkillAnnounce, requireSkillParams, pushFact } from './305-elite-helpers.js';
import { CONFIG, getGameData } from '../core/201-config-5v5.js';
import { teamOfDecl, enemyTeamOfDecl } from '../core/203-battle-utils.js';
import { getEffectInstance, addEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';

const kwLedgerOf = (u) => getEffectInstance(u, 'kongWenLedger') || {};
const setKwLedger = (u, patch) => { addEffectInstance(u, 'kongWenLedger', Object.assign({ owner: u.name, label: '空闻业火账本', rounds: 0 }, patch)); };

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
        const selfTeam = teamOfDecl(decl, A, B);
        const selves = (selfTeam || []).filter(u => u && u.alive && u.name === decl.name);
        if (selves.length === 0) return;
        // 同名多实例：每只空闻各自业火计数/引爆/往生
        for (const self of selves) {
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
                // V1.5.8（2026-12-27 老板拍板）：取消同帧防重入，允许套娃——业火只烧当前生命 10%，本身烧不死人，
                //   若其他效果在业火结算中导致阵亡，按正常"任一角色阵亡→引爆"再触发一次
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
                    const kwCnt = (kwLedgerOf(self).yeHuoCount || 0) + 1;
                    setKwLedger(self, { yeHuoCount: kwCnt });

                    // 全场一起着火：一条报幕带 burnUids + burnHits，render 侧画到独立浮层（不吃格子重绘、不受倍速抹除）
                    // 播报顺序（2026-12-12 老板口径）：先报「第 N 次引爆」，再报六重/九重/二十重成长。
                    pushSkillAnnounce(log, self, '业火轮回',
                        `🔥 业火引爆！全场损失当前生命 10%（第 ${kwCnt} 次）${parts.length ? '：' + parts.join('、') : ''}`,
                        { floatText: '🔥', floatUid: self.uid, needsSeparator: true, burnField: true, burnUids, burnHits, voiceCue: { name: '空闻', event: 'yehuo' } });

                    // 六重（6 次）：一次性永久 +防/+血上限（2026-12-12 老板新增）
                    if (kwCnt >= 6 && !kwLedgerOf(self).lv6) {
                        setKwLedger(self, { lv6: true });
                        addMod(self, 'def', { source: '业火六重', value: YE_HUO.kw6Def, ttl: 'permanent', group: 'kwLv6', op: 'add', kind: 'mechanic' });
                        addMod(self, 'maxHp', { source: '业火六重', value: YE_HUO.kw6Hp, ttl: 'permanent', group: 'kwLv6', op: 'add' , kind: 'mechanic' });
                        refreshMaxHp(self, null, '业火六重');
                        emitHpChange(self);
                        if (log) pushSkillAnnounce(log, self, '业火·六重', `🔥 空闻业火六重：永久 +${YE_HUO.kw6Def} 防、+${YE_HUO.kw6Hp} 生命上限`, { floatText: '🔥', floatUid: self.uid, needsSeparator: true });
                    }
                    // 9 次：解锁「每次出手前 +防/+血上限」
                    if (kwCnt >= 9 && !kwLedgerOf(self).lv9) {
                        setKwLedger(self, { lv9: true });
                        if (log) pushSkillAnnounce(log, self, '业火·九重', `🔥 空闻业火九重，此后每次出手前 +${YE_HUO.kw9Def} 防 +${YE_HUO.kw9Hp} 生命上限`, { floatText: '🔥', floatUid: self.uid, voiceCue: { name: '空闻', event: 'awaken' } });
                    }
                    // 20 次：解锁「每次出手前 +攻/+防/+血上限」
                    if (kwCnt >= 20 && !kwLedgerOf(self).lv20) {
                        setKwLedger(self, { lv20: true });
                        if (log) pushSkillAnnounce(log, self, '业火·二十重', `🔥 空闻业火二十重，此后每次出手前 +${YE_HUO.kw20Atk} 攻 +${YE_HUO.kw20Def} 防 +${YE_HUO.kw20Hp} 生命上限`, { floatText: '🔥', floatUid: self.uid, voiceCue: { name: '空闻', event: 'awaken' } });
                    }

                    // 妹妹精通：每次引爆老老实实 +1 层，1→2→…→6，6 层封顶（不跳层）
                    const cnt = (kwLedgerOf(self).masteryCount || 0) + 1;
                    setKwLedger(self, { masteryCount: cnt });
                    const targetLayers = Math.min(MASTERY_CAP, cnt);
                    const gained = targetLayers - (kwLedgerOf(self).masteryLayers || 0);
                    if (gained > 0) {
                        setKwLedger(self, { masteryLayers: targetLayers });
                        addMod(self, 'atk', { source: '妹妹精通', value: gained * mastery.atkPer, ttl: 'permanent', op: 'add', group: 'yeHuoMastery' , kind: 'growth' });
                        addMod(self, 'def', { source: '妹妹精通', value: gained * mastery.defPer, ttl: 'permanent', op: 'add', group: 'yeHuoMastery' , kind: 'growth' });
                        addMod(self, 'maxHp', { source: '妹妹精通', value: gained * mastery.hpPer, ttl: 'permanent', op: 'add', group: 'yeHuoMastery' , kind: 'growth' });
                        refreshMaxHp(self, null, '妹妹精通');
                        emitHpChange(self);
                        pushSkillAnnounce(log, self, '妹妹精通',
                            `🕷 空闻习得妹妹的精通（${targetLayers} 层）：攻/防/血上限 +${gained * mastery.atkPer} / +${gained * mastery.defPer} / +${gained * mastery.hpPer}`,
                            { line: false, floatText: '🕷', floatUid: self.uid });
                    }

                    // 觉醒：攻击 +50%（按 group 查重，只挂一次）
                    if (kwCnt >= KONG_WEN_AWAKEN_COUNT && !kwLedgerOf(self).awakened) {
                        setKwLedger(self, { awakened: true });
                        if (!hasModGroup(self, 'atk', 'yeHuoAwake')) {
                            addMod(self, 'atk', {
                                source: '金刚降魔', value: KONG_WEN_AWAKEN_ATK,
                                ttl: 'permanent', op: 'mul', group: 'yeHuoAwake'
                            , kind: 'growth' });
                        }
                        pushSkillAnnounce(log, self, '金刚降魔',
                            '😡 空闻不再慈悲：攻击力 +50%，此后每次攻击附带破防！',
                            { floatText: '😡', floatUid: self.uid, needsSeparator: true });
                    }
                } finally {
                    self.state._isYeHuoProcessing = false;   // 保留状态键兼容 schema；不再作为重入闸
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
                const wsCnt = (kwLedgerOf(self).wangShengCount || 0) + 1; setKwLedger(self, { wangShengCount: wsCnt });
                // 图标用 ⚰️（Unicode 4.1，老字体也有字形）：🪦 是 Unicode 13 新增，实机缺字形只显示方块（2026-12-14 老板报）
                if (data.log) pushSkillAnnounce(data.log, self, '往生', `⚰️ 往生：回合开始，业火自行引爆（往生第 ${wsCnt} 次）`, { floatText: '⚰️', floatUid: self.uid, needsSeparator: true });
                igniteFire(data.log);
            }
        });

        // 觉醒后：每次攻击附带破防（走统一裁定入口，不直改属性）
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[2]],
            priority: meta.priority[2],
            handler: (data) => {
                if (!self.alive || !kwLedgerOf(self).awakened) return;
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
                if (kwLedgerOf(self).lv9) {
                    addMod(self, 'def', { source: '业火九重', value: YE_HUO.kw9Def, ttl: 'permanent', group: 'kwLv9', op: 'add' , kind: 'mechanic' });
                    addMod(self, 'maxHp', { source: '业火九重', value: YE_HUO.kw9Hp, ttl: 'permanent', group: 'kwLv9', op: 'add' , kind: 'mechanic' });
                    refreshMaxHp(self, null, '业火九重');
                }
                if (kwLedgerOf(self).lv20) {
                    addMod(self, 'atk', { source: '业火二十重', value: YE_HUO.kw20Atk, ttl: 'permanent', group: 'kwLv20', op: 'add' , kind: 'mechanic' });
                    addMod(self, 'def', { source: '业火二十重', value: YE_HUO.kw20Def, ttl: 'permanent', group: 'kwLv20', op: 'add' , kind: 'mechanic' });
                    addMod(self, 'maxHp', { source: '业火二十重', value: YE_HUO.kw20Hp, ttl: 'permanent', group: 'kwLv20', op: 'add' , kind: 'mechanic' });
                    refreshMaxHp(self, null, '业火二十重');
                }
            }
        });
        }
    }
};

// ── 班淑娴：妒心奇毒 ──
export const banShuXianPoisonHandler = {
    fields: {},
    install({ A, B, log, decl }) {
        const selfTeam = teamOfDecl(decl, A, B);
        const enemyTeam = enemyTeamOfDecl(decl, A, B);
        const selves = (selfTeam || []).filter(u => u && u.alive && u.name === decl.name);
        if (selves.length === 0) return;
        // 同名多实例：每只班淑娴各自下毒/续毒/大度
        for (const self of selves) {
        const DU_JI = requireSkillParams(decl.stolenFrom || decl.name, 'duJi');
        DU_JI_LAYER_KEEP = DU_JI.layerKeep;
        DU_JI_DOT_RATE = DU_JI.dotRate;
        DU_JI_ROUNDS = DU_JI.rounds;
        DU_JI_RAGE_ATK = DU_JI.rageAtk;

        // core/248 效果实例 duJiPoison 形如 { defDown: {layers, rounds}, atkDown: {layers, rounds} }
        const readDuJi = (u) => {
            const raw = u ? getEffectInstance(u, 'duJiPoison') : null;
            return raw || {};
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
                , kind: 'mechanic' });
            }
            if (atkSlot && atkSlot.rounds > 0 && atkSlot.layers > 0) {
                addMod(target, 'atk', {
                    source: '妒心奇毒', value: duJiMul(atkSlot.layers), ttl: 'round', op: 'mul', group: 'duJiAtkDown'
                , kind: 'mechanic' });
            }
        };

        const poison = (target, kind, data) => {
            if (!target || !target.alive) return;
            const cur = readDuJi(target);
            const slot = cur[kind] || { layers: 0, rounds: 0 };
            const layers = slot.layers + 1;
            addEffectInstance(target, 'duJiPoison', { owner: self.name, label: '妒心奇毒', rounds: 0, defDown: cur.defDown || null, atkDown: cur.atkDown || null, [kind]: { layers, rounds: DU_JI_ROUNDS } });
            syncMods(target);
            const statName = kind === DU_JI_KIND.DEF ? '防御' : '攻击';
            pushSkillAnnounce(data && data.log, self, '妒心奇毒',
                `🦠 班淑娴嫉妒最强者，给 ${target.name} 下了无解奇毒！（${statName}每层×${Math.round(DU_JI_LAYER_KEEP * 100)}% 叠乘，${layers} 层当前剩 ${Math.round(Math.pow(DU_JI_LAYER_KEEP, layers) * 100)}%，持续 ${DU_JI_ROUNDS} 回合）`,
                { floatText: '🦠', floatUid: target.uid, needsSeparator: true, voiceCue: { name: '班淑娴', event: 'poison' } });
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
                    const next = { defDown: null, atkDown: null };
                    for (const kind of Object.values(DU_JI_KIND)) {
                        const slot = cur[kind];
                        if (!slot || slot.rounds <= 0) continue;
                        layers += slot.layers;
                        if (slot.rounds - 1 > 0) next[kind] = { ...slot, rounds: slot.rounds - 1 };
                    }
                    if (layers <= 0) return;
                    // 到期的毒层清掉；都没了就移除效果实例
                    const rest = Object.values(DU_JI_KIND).filter(k => next[k] && next[k].rounds > 0);
                    if (rest.length === 0) removeEffectInstance(u, 'duJiPoison');
                    else addEffectInstance(u, 'duJiPoison', next);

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
                    , kind: 'growth' });
                }
                (enemyTeam || []).forEach(u => { if (u && u.alive && !isImmuneTo(u, 'poison')) poison(u, DU_JI_KIND.DEF, data); });
                pushSkillAnnounce(data && data.log, self, '丧夫狂怒',
                    '💢 何太冲死了！班淑娴陷入狂怒：攻击 +50%，全场染毒！',
                    { floatText: '💢', floatUid: self.uid, needsSeparator: true, voiceCue: { name: '班淑娴', event: 'rage' } });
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
                const role = tpl.tags.find(x => Object.values(ROLE_TYPES).includes(x)) || ROLE_TYPES.WARRIOR;
                const disciple = spawnUnit(selfTeam, DA_DU_DISCIPLE, tpl.m, role, pos, null, self.camp);
                addEffectInstance(disciple, 'daDuOwner', { owner: disciple.name, label: '大度召唤归属', ownerUid: self.uid, rounds: 0 });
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
                if ((getEffectInstance(unit, 'daDuOwner') || {}).ownerUid !== self.uid) return;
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
    }
};

registerMechanicHandler(MECHANIC_TYPES.KONG_WEN_FIRE, kongWenFireHandler);
registerMechanicHandler(MECHANIC_TYPES.BAN_SHU_XIAN_POISON, banShuXianPoisonHandler);

registerFrozenBadgeProvider('duJiPoisonBadge', (u) => {
    const dj = getEffectInstance(u, 'duJiPoison');
    return { duJiActive: !!(dj && ((dj.defDown && dj.defDown.rounds > 0) || (dj.atkDown && dj.atkDown.rounds > 0))) };
});
