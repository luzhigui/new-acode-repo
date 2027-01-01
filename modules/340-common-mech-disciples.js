import { getStateBaseAtk, getStateBaseDef, getStateBaseMaxHp, setStateBaseAtk, setStateBaseDef, setStateBaseMaxHp } from '../core/218-state-keys.js';
// modules/340-common-mech-disciples.js — M97 机制弟子：拼命 / 木桩 / 防化
// 预估字节数：约 14.2 KB（14575 字节）
// V1.6.5 | 2027-01-01 P0 第三批：拼命弟子禁疗旗改由本模块向 219 注册
// V1.6.4 | 2026-12-30 第十五批：测试锁角色旗/账本迁入 core/248 效果实例并同步测试读数
// V1.6.3 | 2026-12-30 第十三批：角色私旗/关系账本迁入 core/248 效果实例
// V1.6.2 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.6.1 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V1.6.0 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.6.0（本轮核心改动为架构迁移/拆分收口）
// V1.4.4 | 2026-12-29 防化弟子「解毒转化」清毒名单补 _baiGuHanDu（白骨爪寒毒）：回合开始可清白骨爪寒毒并回血
export const VER = 'modules/340-common-mech-disciples.js V1.6.5';

import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler, registerHealReduceFlagProvider } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { getStat, addMod, removeModsByGroup, setPoisonBlockedHook, refreshMaxHp, applyStatChange } from '../core/214-battle-shared.js';
import { canBeTargeted, resolveTargetRelation, teamOfDecl } from '../core/203-battle-utils.js';
import { removeEffectInstance, getPoisonPayload, setPoisonPayload, getEffectInstance, updateEffectInstance, addEffectInstance } from '../core/248-effect-instances.js';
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
            // 同名多实例：每只存活拼命弟子各自禁疗、各自按已损生命叠攻击
            for (const self of allOf(data).filter(u => u.name === decl.name && u.alive)) {
                if (!getEffectInstance(self, 'healBan')) addEffectInstance(self, 'healBan', { owner: self.name, label: '拼命弟子禁疗', rounds: 0 }); // core/214 统一打折块读 CONFIG.HEAL_REDUCE_MULT（减疗 33%）
                const maxHp = getStat(self, 'maxHp') || 1;
                const lostPct = Math.max(0, (maxHp - self.hp) / maxHp);
                const stacks = Math.floor(lostPct / P.stackPct + 1e-9);   // 每满 stackPct 一层
                if (stacks === ((getEffectInstance(self, 'desperateStacks') || {}).stacks || 0)) continue;
                const dStackInst = getEffectInstance(self, 'desperateStacks');
                if (dStackInst) updateEffectInstance(self, 'desperateStacks', { stacks });
                else addEffectInstance(self, 'desperateStacks', { owner: self.name, label: '拼命叠层', stacks, rounds: 0 });
                // addMod 同 group 不覆盖：先清旧乘率再按当前层数重挂，避免重复叠乘
                removeModsByGroup(self, 'desperate');
                if (stacks > 0) {
                    addMod(self, 'atk', { value: P.atkPerStack * stacks, ttl: 'permanent', op: 'mul', group: 'desperate', source: '拼命', kind: 'growth' });
                    if (data.log) {
                        pushFact(data.log, FACT_TYPES.DESPERATE_APPLY, {
                                unitUid: self.uid, unitName: self.name, camp: self.camp,
                                field: 'atk', op: 'mul', ratio: P.atkPerStack * stacks, group: 'desperate', reason: '拼命'
                        });
                    }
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
        const myTeam = (teamOfDecl(decl, A, B) || []);
        const selves0 = myTeam.filter(u => u.name === decl.name);
        const self0 = selves0.find(u => u.alive) || selves0[0];
        const P = requireSkillParams(decl.stolenFrom || decl.name, 'basicStrike');
        // 攻击归零：200% 并入基础防御、500% 并入基础生命上限（getStat 读 _baseAtk/_baseDef/_baseMaxHp）
        // 同名多实例：每只木桩弟子都要转面板，否则第二只还是原攻/原防
        for (const dummy of selves0) {
            if (!dummy || !dummy.state) continue;
            if (getEffectInstance(dummy, 'woodenDummyConverted')) continue;
            addEffectInstance(dummy, 'woodenDummyConverted', { owner: dummy.name, label: '木桩面板已转换', rounds: 0 });
            const atk = getStateBaseAtk(dummy) ?? getStat(dummy, 'atk');
            setStateBaseAtk(dummy, 0);
            setStateBaseDef(dummy, (getStateBaseDef(dummy) ?? getStat(dummy, 'def')) + atk * P.defConvert);
            setStateBaseMaxHp(dummy, (getStateBaseMaxHp(dummy) ?? getStat(dummy, 'maxHp')) + atk * P.hpConvert);
            refreshMaxHp(dummy);
        }
        registerTargetFilter('woodenDummyShare', (unit, candidates) => {
            const team = ((teamOfDecl(decl, A, B) || []));
            const pool = Array.isArray(candidates) ? candidates : [];
            // 多只木桩：优先选在合法候选池里、且与候选同列的存活木桩代受
            const dummies = team.filter(u => u && u.name === decl.name && u.alive && u.pos != null && pool.some(c => c && c.uid === u.uid));
            const self = dummies.find(d => pool.some(c => c && c !== d && team.some(t => t && t.uid === c.uid) && c.pos != null && (c.pos - 1) % 3 === (d.pos - 1) % 3));
            if (!self) return null;
            // 只筛与木桩同队的同列队友：旧版直接按列号筛 pool，遇到合并池（癫的不分敌友池）会把敌方单位也算进来替换掉并记进 _woodShareFor
            const sameCol = pool.filter(c => c && c !== self && team.some(t => t && t.uid === c.uid) && c.pos != null && (c.pos - 1) % 3 === (self.pos - 1) % 3);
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
const POISON_STATE_FIELDS = ['_xuanmingPoison', '_hlsHanDu', '_bengHanDu', '_baiGuHanDu'];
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
        const findAliveSelf = (data) => allOf(data).find(u => u && u.alive && u.name === decl.name) || null;
        const markImmune = (data) => {
            if (!data) return;
            const self = findAliveSelf(data);
            if (!self) return;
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
                    if (getPoisonPayload(u, f)) { setPoisonPayload(u, f, null); touched = true; }
                }
                if (removeEffectInstance(u, 'duJiPoison')) touched = true;
                if (touched) names.push(u.name);
            }
            return names;
        };
        const clearEnemyPoison = (data) => {
            if (!data) return;
            const self = findAliveSelf(data);
            if (!self) return;
            const selfOnB = resolveTargetRelation(self, data.A || []) === 'enemy';
            const enemySide = (selfOnB ? data.A : data.B) || [];
            const ownSide = (selfOnB ? data.B : data.A) || [];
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
            const self = findAliveSelf(data);
            if (!self) return;
            const creditsInst = getEffectInstance(self, 'antiPoisonCredits');
            const credits = (creditsInst || {}).count || 0;
            if (creditsInst) updateEffectInstance(self, 'antiPoisonCredits', { count: 0 });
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
            const self = allOf(ctx).find(u => u && u.alive && u.name === decl.name);
            if (!self) return;
            const apInst = getEffectInstance(self, 'antiPoisonCredits');
            if (apInst) updateEffectInstance(self, 'antiPoisonCredits', { count: (apInst.count || 0) + 1 });
            else addEffectInstance(self, 'antiPoisonCredits', { owner: self.name, label: '防化弟子本回合拦毒计数', count: 1, rounds: 0 });
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.DESPERATE, desperateHandler);
registerMechanicHandler(MECHANIC_TYPES.ANTI_POISON, antiPoisonHandler);

// P0 第三批：拼命弟子禁疗走统一减疗旗（core/237 不点名具体效果实例）
registerHealReduceFlagProvider('desperateDiscipleHealBan', (u) => !!getEffectInstance(u, 'healBan'));
