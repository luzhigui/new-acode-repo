// modules/340-common-mech-disciples.js — M97 机制弟子：拼命 / 木桩 / 防化
//   content/001 的 characters.<弟子名>.mechanics 顶层声明 → core/216 installFromGameData 按 type 查本文件注册的 handler。
// V1.1.0 | 2026-11-21 拼命改禁疗（统一读 CONFIG.HEAL_REDUCE_MULT=减疗33%）+ 每 5% 血一层攻；木桩 atk×200% 入防；防化拦毒回 5%
// V1.1.1 | 2026-11-22 木桩代受修真雷:旧钩子读恒null的targetResult从未生效,改registerTargetFilter(同列候选换桩)
// V1.2.0 | 2026-11-22 老板口径：防化拦毒回 10%；木桩 atk×200% 入防 + atk×500% 入生命上限；拼命每 5% 血 +8% 攻
// V1.2.1 | 2026-11-22 防化回血修真：原走 declarations 被 resolveRoundStatGrants 过滤（回血从未生效），改直改血+补 HEAL fact
// V1.2.2 | 2026-11-23 拦毒补给行改成 colonPlain：写明是谁回的血（原来 plusTrail 版式只有数值，全体一起回时分不清）
// V1.3.0 | 2026-11-29 老板拍板方案 A：防化弟子每回合开始清空敌方全部毒（玄冥/寒毒/蹦蹦毒/妒心奇毒），
//   每清掉一个中毒单位 → 明教全体各回 10% 最大生命（与己方拦毒同一套回奶口径）
// V1.3.1 | 2026-12-02 免毒光环：防化弟子挂标后，同回合新召唤的单位由 core/205 继承 _immunePoison，修「召唤物可被下毒」
// V1.3.2 | 2026-12-02 防化拦毒/解毒回奶 10% → 8%（老板削弱）；庄铮 keepHp 6→5 在 content 侧
// V1.3.3 | 2026-12-02 防化拦毒/解毒回奶 8% → 7%（老板二削）
// V1.3.4 | 2026-12-02 三弟子数值收口到 content basicStrike.params（不再代码写死）
// V1.3.5 | 2026-12-02 防化回奶 5%→4%（content 侧），注释去硬编码改读 params.healPct
// V1.3.6 | 2026-12-05 木桩代受可见化：选目标过滤器把被替换的同列队友名写入 _woodShareFor，core/212 据此出「挡在 X 身前」提示
// V1.3.7 | 2026-12-08 解毒转化补战报：clearEnemyPoison 收集被清毒的单位名，先播「解除 X、Y 的毒」再结算回血
// V1.3.8 | 2026-12-12 防化回奶战报补口径：HEAL fact 回写 healActual / healNominal / healMods，被截脉/寒毒打折时写明原因与原值
// V1.3.9 | 2026-12-14 老板复核解毒方向：改回「敌方 + 己方都解」——先解敌方（蹦蹦寒毒等），
//   再解己方（妒心奇毒等免疫拦不住的无解毒）；12-09 只清己方，导致敌方寒毒一直不清
export const VER = 'modules/340-common-mech-disciples.js V1.3.9';

import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { getStat, addMod, removeModsByGroup, setPoisonBlockedHook, refreshMaxHp, applyStatChange } from '../core/214-battle-shared.js';
import { canBeTargeted } from '../core/203-battle-utils.js';
import { registerTargetFilter } from '../core/207-target-strategies.js';
import { requireSkillParams, pushSkillAnnounce, pushFact } from './305-elite-helpers.js';
import { healModReasons } from '../core/217-effect-handlers.js';

const allOf = (data) => [...((data && data.A) || []), ...((data && data.B) || [])];
const findByName = (data, name) => allOf(data).find(u => u.name === name) || null;
const teamOf = (data, camp) => ((camp === CAMP_TYPES.ALLY ? (data && data.A) : (data && data.B)) || []);

// ---------- 拼命弟子：禁疗（统一减疗 33%）+ 每损失 5% 生命永久 +8% 攻击 ----------
export const desperateHandler = {
    fields: {},
    install({ decl }) {
        const P = requireSkillParams(decl.stolenFrom || decl.name, 'basicStrike');
        const refresh = (data) => {
            if (!data) return;
            const self = findByName(data, decl.name);
            if (!self || !self.alive) return;
            self.state._healBan = true;                // core/214 统一打折块读 CONFIG.HEAL_REDUCE_MULT（减疗 33%）
            const maxHp = getStat(self, 'maxHp') || 1;
            const lostPct = Math.max(0, (maxHp - self.hp) / maxHp);
            const stacks = Math.floor(lostPct / P.stackPct + 1e-9);   // 每满 stackPct 一层
            if (stacks === (self.state._desperateStacks || 0)) return;
            self.state._desperateStacks = stacks;
            // addMod 同 group 不覆盖：先清旧乘率再按当前层数重挂，避免重复叠乘
            removeModsByGroup(self, 'desperate');
            if (stacks > 0) {
                addMod(self, 'atk', { value: P.atkPerStack * stacks, op: 'mul', group: 'desperate', source: '拼命' });
                if (data.log) {
                    pushFact(data.log, FACT_TYPES.DESPERATE_APPLY, {
                            unitUid: self.uid, unitName: self.name, camp: self.camp,
                            field: 'atk', op: 'mul', ratio: P.atkPerStack * stacks, group: 'desperate', reason: '拼命'
                    });
                }
            }
        };
        const meta = MECHANIC_META[MECHANIC_TYPES.DESPERATE];
        registerSettlementHook({ when: SIGNAL_TYPES[meta.signalKeys[0]], priority: meta.priority[0], handler: refresh });
        registerSettlementHook({ when: SIGNAL_TYPES[meta.signalKeys[1]], priority: meta.priority[1], handler: refresh });
    }
};

// ---------- 木桩弟子：攻击力的 200% 并入防御、500% 并入最大生命；同列队友被选中时，改由木桩承受这一击 ----------
//   2026-11-21 老板口径：不做「50% 分摊 + 二次防御结算」那套数学——直接把目标换成木桩，
//   伤害按木桩的高防正常结算，战报天然正确，也不需要事后补扣/补奶。
export const woodenDummyHandler = {
    fields: {},
    install({ A, B, decl }) {
        const myTeam = decl.camp === CAMP_TYPES.ALLY ? (A || []) : (B || []);
        const self0 = myTeam.find(u => u.name === decl.name);
        const P = requireSkillParams(decl.stolenFrom || decl.name, 'basicStrike');
        // 攻击归零：200% 并入基础防御、500% 并入基础生命上限（getStat 读 _baseAtk/_baseDef/_baseMaxHp）
        if (self0 && self0.state) {
            const atk = self0.state._baseAtk ?? getStat(self0, 'atk');
            self0.state._baseAtk = 0;
            self0.state._baseDef = (self0.state._baseDef ?? getStat(self0, 'def')) + atk * P.defConvert;
            self0.state._baseMaxHp = (self0.state._baseMaxHp ?? getStat(self0, 'maxHp')) + atk * P.hpConvert;
            refreshMaxHp(self0);
        }
        registerTargetFilter('woodenDummyShare', (unit, candidates) => {
            const team = (decl.camp === CAMP_TYPES.ALLY ? (A || []) : (B || []));
            const self = team.find(u => u.name === decl.name);
            if (!self || !self.alive || self.pos == null) return null;
            const pool = Array.isArray(candidates) ? candidates : [];
            // 木桩不在合法候选池（近战裁前排等）就不代受——不把后排塞进近战池破硬规则
            if (!pool.some(c => c && c.uid === self.uid)) return null;
            const sameCol = pool.filter(c => c && c !== self && c.pos != null && (c.pos - 1) % 3 === (self.pos - 1) % 3);
            if (sameCol.length === 0) return null;
            //   改走 core/207 过滤注册面：同列队友的候选位原地换成木桩，策略选中谁就打谁——选中同列=打木桩。
            //   被替换的队友名写进木桩 state，core/212 命中时据此出「挡在 X 身前」提示（命中后即清空）。
            const replaced = sameCol.filter(c => c && pool.includes(c));
            if (replaced.length > 0) {
                self.state._woodShareFor = replaced.map(c => c.name).join('、');
            }
            return pool.map(c => sameCol.includes(c) ? self : c);
        });
    }
};

// ---------- 防化弟子：全场毒素无效化 + 敌方毒素转化为己方治疗 ----------
//   方案 A（2026-11-29 老板拍板）：每回合开始把【己方身上来自敌方的】毒清空（敌施我受），每清掉一个中毒单位，
//   明教全体各回 params.healPct 最大生命（与「己方拦毒」同一套回奶口径，日志标「解毒转化」）。
const POISON_STATE_FIELDS = ['_xuanmingPoison', '_hlsHanDu', '_bengHanDu', '_duJiPoison'];
export const antiPoisonHandler = {
    fields: {},
    install({ decl }) {
        const P = requireSkillParams(decl.stolenFrom || decl.name, 'basicStrike');
        // 明教全体各回 params.healPct 最大生命（含日志行）。己方拦毒 / 敌方解毒 共用这一份。
        const healOwnTeam = (ctx, self, label, mult) => {
            self.state._antiPoisonPulse = Date.now();          // render/403 挂 🧪 1 秒
            // 2026-12-01：被奶的每人也闪 🧪（原来只有防化弟子自己闪，用户报「没有图标显示」）
            teamOf(ctx, decl.camp).forEach(u => {
                if (!u.alive) return;
                const maxHp = getStat(u, 'maxHp') || 1;
                const heal = Math.max(1, Math.round(maxHp * P.healPct * (mult || 1)));
                const hpBefore = u.hp;
                applyStatChange(u, 'hp', heal, self, '防化转化');
                // 2026-12-01 老板口径：被奶者不挂 🧪 logo（logo 只有防化弟子自己有），改由 509 飘「回血+N」字
                const healed = Math.round(Math.max(0, u.hp - hpBefore));
                if (healed > 0 && ctx.log) {
                    // 名义 heal 会被截脉/寒毒打折（或被满血夹取）：回写 healNominal / healMods，
                    //   战报才写「回复 N（点穴截脉（回复-33%），原 M）」（2026-12-12 老板报）
                    const mods = healModReasons(u);
                    pushFact(ctx.log, FACT_TYPES.HEAL, {
                        unitUid: u.uid, unitName: u.name, healUnitUid: u.uid,
                            heal: healed, hpBefore, hpAfter: u.hp,
                            healActual: healed, healNominal: heal,
                            ...(mods.length > 0 ? { healMods: mods } : {}),
                            label, icon: '🧪', anchorVerb: '回复',
                            // 全体同时回血，行里必须写清是谁回的血（plusTrail 版式没有名字，2026-11-23 老板点名）
                            mode: 'colonPlain'
                    });
                }
            });
        };

        // 本阵营全体免疫毒（含自己）：331 dotTick / 319 寒毒 / 339 蹦蹦毒 四个消费点都认 _immunePoison
        const markImmune = (data) => {
            if (!data) return;
            const self = findByName(data, decl.name);
            if (!self || !self.alive) return;
            const team = teamOf(data, decl.camp);
            team.forEach(u => { if (u.alive) u.state._immunePoison = true; });
            // 光环标记：供 core/205 spawnUnit/spawnHorse 给「挂标之后才召唤」的单位补标。
            //   否则同回合内新召唤的幼狮/蹦蹦没有被 forEach 扫到，会被班淑娴下毒（2026-12-02 修）。
            if (Array.isArray(team)) team._poisonImmuneAura = true;
        };
        // 先于毒结算（priority 比玄冥毒小 1）：本回合开始前就把免疫挂上，毒一次都不掉
        const metaAntiPoison = MECHANIC_META[MECHANIC_TYPES.ANTI_POISON];
        registerSettlementHook({ when: SIGNAL_TYPES[metaAntiPoison.signalKeys[0]], priority: metaAntiPoison.priority[0], handler: markImmune });
        registerSettlementHook({ when: SIGNAL_TYPES[metaAntiPoison.signalKeys[1]], priority: metaAntiPoison.priority[1], handler: markImmune });

        // 方案 A（2026-12-14 老板复核）：每回合开始两边都解——先解敌方（蹦蹦寒毒等敌身毒），
        //   再解己方（妒心奇毒等敌施我受、免疫拦不住的无解毒）；清到毒就给明教全体回一次血。
        //   12-09 曾改成只清己方，理由是「己方没有毒源给对面下毒」——不成立：蹦蹦寒毒会给对手挂毒。
        const clearPoisonOf = (list) => {
            const names = [];
            for (const u of (list || [])) {
                if (!u || !u.alive || !u.state) continue;
                let touched = false;
                for (const f of POISON_STATE_FIELDS) {
                    if (u.state[f]) { u.state[f] = null; touched = true; }
                }
                if (touched) names.push(u.name);
            }
            return names;
        };
        const clearEnemyPoison = (data) => {
            if (!data) return;
            const self = findByName(data, decl.name);
            if (!self || !self.alive) return;
            const enemySide = (decl.camp === CAMP_TYPES.ALLY ? data.B : data.A) || [];
            const ownSide = (decl.camp === CAMP_TYPES.ALLY ? data.A : data.B) || [];
            // 顺序：敌方在前、己方在后，战报就是「先解对面、再解自己」
            const clearedNames = [...clearPoisonOf(enemySide), ...clearPoisonOf(ownSide)];
            if (clearedNames.length > 0) {
                pushSkillAnnounce(data.log, self, '解毒转化', `🧪 防化弟子·解毒转化：解除 ${clearedNames.join('、')} 的毒`);
                healOwnTeam(data, self, '防化弟子·解毒转化');
            }
        };
        registerSettlementHook({ when: SIGNAL_TYPES[metaAntiPoison.signalKeys[2]], priority: metaAntiPoison.priority[2], handler: clearEnemyPoison });

        // 拦毒补给统一结算（2026-12-01）：回合开始把上一回合拦下的毒次数兑成全体回奶
        const cashoutBlocked = (data) => {
            if (!data) return;
            const self = findByName(data, decl.name);
            if (!self || !self.alive) return;
            const credits = self.state._antiPoisonCredits || 0;
            self.state._antiPoisonCredits = 0;
            if (credits > 0) healOwnTeam(data, self, '防化弟子·拦毒补给（上回合拦毒 ' + credits + ' 次）', credits);
        };
        registerSettlementHook({ when: SIGNAL_TYPES[metaAntiPoison.signalKeys[3]], priority: metaAntiPoison.priority[3], handler: cashoutBlocked });

        // 毒被拦下（毒已抹掉、抑疗随之消失）→ 每拦一次，明教全体各回 params.healPct 最大生命
        //   直改血 + 自己补 FACT_TYPES.HEAL：ON_ROUND_START 的 declarations 只解析 ROUND_STAT_GRANT
        //   （core/217 resolveRoundStatGrants 会把 HEAL 声明过滤掉），走声明等于回血不生效、日志飘字全无。
        // 2026-12-01 老板口径：拦毒回奶统一改到回合开始结算——拦毒瞬间只记次数，
        //   回合开始按次数一次性回奶（总量不变：每次拦毒 = 全体各回 params.healPct 最大生命）
        setPoisonBlockedHook((victim, ctx) => {
            if (!ctx || !ctx.A || !ctx.B) return;
            const self = allOf(ctx).find(u => u.name === decl.name);
            if (!self || !self.alive) return;
            self.state._antiPoisonCredits = (self.state._antiPoisonCredits || 0) + 1;
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.WOODEN_DUMMY, woodenDummyHandler);
registerMechanicHandler(MECHANIC_TYPES.DESPERATE, desperateHandler);
registerMechanicHandler(MECHANIC_TYPES.ANTI_POISON, antiPoisonHandler);
