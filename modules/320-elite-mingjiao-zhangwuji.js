import { getStateBaseAtk, getStateBaseDef, getStateBaseMaxHp, getStatePermShield, getStateShield, setStatePermShield, setStateShield } from '../core/218-state-keys.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
// modules/320-elite-mingjiao-zhangwuji.js — 明教精英「张无忌」：组件工厂 + 近身切换私有 checkZhangSwitch
// 预估字节数：约 30.7 KB（约 31410 字节）
// V2.1.3 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V2.1.2 | 2026-12-29 版本日志补登：对齐已抬升的 VER 2.1.2（本轮核心改动为架构迁移/拆分收口）
// V2.1.0 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V2.1.0，此前漏写日志行；本次仅补日志、逻辑零改）
// V2.1.1 | 2026-12-28 补回迁移技能卡时丢失的专属奥义「奥义·九阳大成」registerEnergyUlt 注册（修复 energy-ult-case 张无忌用例基线红）
// V1.6.6 | 2026-12-23 武学奇才：取消 _isLinkAttack 挡追加出手，连击追加命中也可再抽奇才
// V1.7.0 | 2026-12-25 圣火令掉落修饰（holyTokenLuck 倍率/首杀必掉/圣火令门控 + 武学奇才必掉）改由本模块经 core/208 registerTokenDropModifier 注册
// V1.7.1 | 2026-12-25 融会贯通 ZHANG_TAUNT 挂结构化 voiceCue，语音不再靠 taunt 文案 includes 匹配
// V1.7.2 | 2026-12-25 武学奇才·额外九阳回血 12%→16%（与九阳神功本体/奥义统一）
import { isPendingDeath } from '../core/218-state-keys.js';
export const VER = 'modules/320-elite-mingjiao-zhangwuji.js V2.1.3';
import { hasHeroFlag } from '../core/202-unit.js';
import { subscribeSignal } from '../infra/101-event-bus.js';
import { createUnitFsm } from '../core/202-unit.js';

import { registerEnergyUlt } from './373-energy-ult.js';
import { isHorseUnit, isLionCubUnit } from '../core/232-unit-kind.js';
import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { CONFIG, getSkillParams } from '../core/201-config-5v5.js';
import { isSkillAblated } from '../infra/102-core-utils.js';
import { getZhangNearTaunt } from '../core/203-battle-utils.js';
import { getRoleBonus, baseHeroName } from '../core/202-unit.js';
import { emitEvent, applyStatChange, refreshMaxHp, addMod, getStat, removeModsByGroup, emitHpChange, getBattleRng } from '../core/214-battle-shared.js';
import { eventBus, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { FACT_TYPES, UNIT_EVENT_TYPES, CAMP_TYPES, ROLE_TYPES, SIGNAL_TYPES, STATE_CHANGE_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { hasBuff, teamOf, isBrotherHerselfWithPermanent } from '../core/203-battle-utils.js';
import { fmtNum, pushFact } from '../infra/102-core-utils.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { watchUnit } from '../core/220-unit-watch.js';
import { registerTokenDropModifier } from '../core/208-registry-elite.js';
import { getExtraShieldPool, setExtraShieldPool } from '../core/229-battle-shield-ops.js';
import { getEffectInstance, updateEffectInstance, addEffectInstance } from '../core/248-effect-instances.js';
// 张无忌形态/融会贯通账本（原 state._zhangSwitched / _zhangTauntDone）
const _zwLedgerOf = (u) => getEffectInstance(u, 'zhangWuJiLedger') || {};
const _setZwLedger = (u, patch) => {
    if (getEffectInstance(u, 'zhangWuJiLedger')) updateEffectInstance(u, 'zhangWuJiLedger', patch);
    else addEffectInstance(u, 'zhangWuJiLedger', Object.assign({ owner: u.name, label: '张无忌形态账本', switched: false, nearTauntDone: false, rounds: 0 }, patch));
};

// 圣火令掉落修饰：holyTokenLuck（气运倍率/首杀必掉/圣火令门控）与武学奇才必掉均由本模块提供，
// core/212 只按 core/208 钩子契约汇总倍数/必掉/首杀标记，不再在 core 里点名角色与 buff。
registerTokenDropModifier(({ unit, stage, baseRate, A, B }) => {
    let luck = getSkillParams(baseHeroName(unit.name), 'holyTokenLuck');
    if (luck && luck.requiresHolyFlame &&
        !isBrotherHerselfWithPermanent(unit, BUFF_TYPES.HOLY_FLAME)) luck = null;
    const activeBuffs = (teamOf(unit, A, B)._activeBuffs) || [];
    const guaranteed = activeBuffs.some(b => b.key === BUFF_TYPES.ZHANG_PRODIGY);
    if (!luck && !guaranteed) return null;
    return {
        multiplier: luck && luck.multiplier ? luck.multiplier : 1,
        guaranteed,
        firstKillKey: luck && luck.firstKillToken ? '_firstTokenDone' : null
    };
});
// 融会贯通真伤公式（唯一出口，2026-11-19 改差值口径）：
//   extra = |目标攻 − 目标防| × CONFIG.ZHANG_RONGHUI_RATIO。
//   取差值不取和：攻防被拉平（张三丰「太极归一」）时差值 = 0，太极化去乾坤。
//   两处调用（武学奇才·被打反伤 / 主动攻击·融会）必须共用本函数——一处改了一处没改就是两个口径。
function calcRonghuiExtra(u) {
    if (!u || !u.alive) return 0;
    return Math.floor(Math.abs(getStat(u, 'atk') - getStat(u, 'def')) * CONFIG.ZHANG_RONGHUI_RATIO);
}
// 张无忌光环（2026-11-19 老板拍板）：按他当前站位给四邻加成——
//   正前 +8 防、左右 +20 血（生命上限）、正后 +6 攻；数值真源在 content 张无忌.skills.zhangAura.params。
//   走 round 词条：每回合开局按最新站位重算，回合末自然失效；他阵亡后不再施加，零残留。
function getZhangAuraParams() {
    const p = getSkillParams('张无忌', 'zhangAura');
    if (!p || p.frontDef == null || p.sideMaxHp == null || p.backAtk == null) {
        throw new Error('缺技能参数: 张无忌.zhangAura');
    }
    return p;
}
function applyZhangAura(zhang, A) {
    if (!zhang || !zhang.alive) return;
    if (isSkillAblated(zhang, 'zhangAura')) return;   // 831 消融：关『四邻光环』
    const AURA = getZhangAuraParams();
    const row = Math.floor((zhang.pos - 1) / 3);
    for (const c of A) {
        if (!c || c.uid === zhang.uid || isHorseUnit(c) || isLionCubUnit(c)) continue;
        // 先清同组旧词条再按当前位置重算：重复调用（注册 + 每回合开局）不会叠层
        removeModsByGroup(c, 'zhangAura');
        refreshMaxHp(c, null, '张无忌光环重算');
        const sameRow = Math.floor((c.pos - 1) / 3) === row;
        let stat = null, value = 0;
        if (c.pos === zhang.pos - 3) { stat = 'def'; value = AURA.frontDef; }          // 正前
        else if (c.pos === zhang.pos + 3) { stat = 'atk'; value = AURA.backAtk; }        // 正后
        else if (sameRow && Math.abs(c.pos - zhang.pos) === 1) { stat = 'maxHp'; value = AURA.sideMaxHp; } // 左右
        if (!stat) continue;
        addMod(c, stat, { source: '张无忌光环', value, ttl: 'round', group: 'zhangAura', op: 'add', kind: 'passive' });
        if (stat === 'maxHp') refreshMaxHp(c, null, '张无忌光环');
    }
}

function checkZhangSwitch(zhang, A, log) {
    // 多实例化（老板拍板「完全真技能」）：由调用方传自己的单位实例，不再全场 find 第一个——
    //   双张无忌时 find 会误切「非触发者」（A 未满足切换条件也被切、触发者反而只转了形态没加攻防）
    if (!zhang || !zhang.alive || _zwLedgerOf(zhang).switched) return;
    if (isSkillAblated(zhang, 'nearSwitch')) return;   // 831 消融：关『近战切换』
    // 口径同 27 组件 watcher：他成为所在列最靠前的存活单位才切（同列无 pos 更小的存活非马队友）
    const hasFrontAlly = A.some(c => c.alive && !isHorseUnit(c) && !isLionCubUnit(c) && c.uid !== zhang.uid
        && (c.pos - 1) % 3 === (zhang.pos - 1) % 3 && c.pos < zhang.pos);
    if (!hasFrontAlly) {
        zhang.rangedForm = false;
        // 加成倍率走内容表（相对战士职业加成），缺失即抛错
        const mul = getSkillParams('张无忌', 'nearSwitch');
        if (!mul) throw new Error('缺技能参数: 张无忌.nearSwitch');
        const warriorBonus = getRoleBonus(ROLE_TYPES.WARRIOR);
        const atkGain = warriorBonus.atk * mul.atkMul;
        const defGain = warriorBonus.def * mul.defMul;
        const maxHpGain = warriorBonus.maxHp * mul.maxHpMul;
        addMod(zhang, 'atk', { source: '近战切换', value: atkGain, ttl: 'permanent', group: 'zhangSwitch', op: 'add' , kind: 'mechanic' });
        addMod(zhang, 'def', { source: '近战切换', value: defGain, ttl: 'permanent', group: 'zhangSwitch', op: 'add' , kind: 'mechanic' });
        addMod(zhang, 'maxHp', { source: '近战切换', value: maxHpGain, ttl: 'permanent', group: 'zhangSwitch', op: 'add' , kind: 'mechanic' });
        refreshMaxHp(zhang, null, '乾坤大挪移变身');
        zhang.role = ROLE_TYPES.WARRIOR;
        zhang.state._resting = false; _setZwLedger(zhang, { switched: true });
        emitEvent(zhang, UNIT_EVENT_TYPES.ZHANG_SWITCH, {
            atk: getStat(zhang, 'atk'),
            def: getStat(zhang, 'def'),
            maxHp: getStat(zhang, 'maxHp'),
            hp: zhang.hp,
            role: zhang.role,
            rangedForm: false,
            _baseAtk: getStateBaseAtk(zhang),
            _baseDef: getStateBaseDef(zhang),
            _baseMaxHp: getStateBaseMaxHp(zhang)
        });
        emitStateChange(zhang, STATE_CHANGE_TYPES.TRANSFORMED, { newRole: ROLE_TYPES.WARRIOR }, log);
        log.push({
            factType: FACT_TYPES.ZHANG_SWITCH,
            data: {
                zhang: { uid: zhang.uid, name: zhang.name, pos: zhang.pos },
                atkGain,
                defGain,
                maxHpGain
            }
        });
    }
}

function _zwjBuildFsm(zhang, A, log) {
            let fsm;
            // 切近战口径：他成为「所在列最靠前的存活单位」才切——同列存在任何 pos 更小的存活非马队友就仍是远程。
            //   中排(4-6)时等价于旧的「1/2/3 同列最前排」判定；被击退/换位到后排(7-9)时，4/5/6 的中排队友也算前方有人。
            const hasFrontAlly = A.some(c => c.alive && !isHorseUnit(c) && !isLionCubUnit(c) && c.uid !== zhang.uid
                && (c.pos - 1) % 3 === (zhang.pos - 1) % 3 && c.pos < zhang.pos);
            const states = {
                ranged: {
                    onEnter() { zhang.rangedForm = true; zhang.role = ROLE_TYPES.RANGED; _setZwLedger(zhang, { switched: false }); },
                    onExit() {}
                },
                switching: {
                    onEnter(data) {
                        // 必须用触发时刻的 log（data.log）：闭包 log 是回合开始已消费的旧数组，
                        // push 进去会随 makeStep 快照丢失（切换行/台词/弹幕全丢）
                        checkZhangSwitch(zhang, A, (data && data.log) || log);
                        if (fsm) fsm.transition('near');
                    },
                    onExit() {}
                },
                near: {
                    onEnter() {
                        zhang.rangedForm = false;
                        // 修「众志召唤的张无忌卡在假近战态」：_buildFsm 构建时若同列前方无人，
                        //   initial 直接判 'near'，而 StateMachine 构造只设 current、不执行 onEnter ——
                        //   switching.onEnter（唯一调 checkZhangSwitch 处）被绕过，role 仍「远程」、
                        //   近战 ×3 加成没加、_zhangSwitched 未置位；且 watcher 首行 !fsm.is('ranged') 直接
                        //   return false，永不重判。此处补一次；已切者 _zhangSwitched=true 会挡住，幂等。
                        checkZhangSwitch(zhang, A, log);
                    },
                    onExit() {}
                },
                ronghui: {
                    onEnter() {
                        zhang.ronghui = true;
                        const zt = getZhangNearTaunt(3);
                        if (zt) log.push({ factType: FACT_TYPES.ZHANG_TAUNT, data: { unitName: zhang.name, taunt: zt, voiceCue: { name: '张无忌', event: 'ronghui' } } });
                    },
                    onExit() {}
                }
            };
            const initial = (zhang._fsm && zhang._fsm.current) ? zhang._fsm.current : (hasFrontAlly ? 'ranged' : 'near');
            fsm = createUnitFsm(zhang, states, initial, {
                ranged: ['switching'],
                switching: ['near'],
                near: ['ronghui'],
                ronghui: []
            });
            return fsm;
        }
function _zwjSubmitZhangJiuYangDeclaration(unit, target, dmgCalc, group, A, log, data) {
            if (unit.camp !== CAMP_TYPES.ALLY || !hasHeroFlag(unit, 'isZhang') || !unit.alive) return;
            const fsm = unit._fsm;
            // ronghui 是 near 的融会贯通激活态：FSM 转入后仍需继续触发（第3次起每次攻击都有效）
            if (fsm && (fsm.is('near') || fsm.is('ronghui'))) {
                if (unit.nearAtkCount === 0 && !_zwLedgerOf(unit).nearTauntDone) { const firstTaunt = getZhangNearTaunt(1); if (firstTaunt) { group.data.entries.push({ factType: FACT_TYPES.ZHANG_TAUNT, data: { unitName: unit.name, taunt: firstTaunt } }); _setZwLedger(unit, { nearTauntDone: true }); } }
                unit.nearAtkCount++;
                if (unit.nearAtkCount === 2) { const secondTaunt = getZhangNearTaunt(2); if (secondTaunt) group.data.entries.push({ factType: FACT_TYPES.ZHANG_TAUNT, data: { unitName: unit.name, taunt: secondTaunt } }); }
                if (unit.nearAtkCount >= CONFIG.ZHANG_NEAR_ATK_LIMIT) {
                    if (!fsm.is('ronghui')) fsm.transition('ronghui');
                    // 口径：目标「攻击 − 防御」之差的绝对值 × 系数（2026-11-19 老板拍板改差值，攻防拉平即归零）
                    const extra = calcRonghuiExtra(target);
                    if (data && data.declarations) {
                        data.declarations.push({
                            type: EFFECT_TYPES.BONUS_DMG,
                            value: extra,
                            target: target,
                            logText: null
                        });
                    } else {
                        applyStatChange(target, 'hp', -extra, unit, '融会贯通');
                    }
                    // 补 targetUid / targetAlive：render/416 扫 entries 时据此在目标头上补一条额外伤害飘字
                    // （这笔 BONUS_DMG 在主攻击结算之后单独扣血，不进主攻击 dmg，此前完全没有飘字）；
                    // targetAlive 与 core/217 裁定器的应用条件（decl.target.alive）一致——已死目标不扣这笔，也就不飘字
                    group.data.entries.push({ factType: FACT_TYPES.RONG_HUI_BONUS, data: { unitName: unit.name, extra, targetUid: target.uid, targetAlive: target.alive, targetAtk: Math.floor(getStat(target, 'atk')), targetDef: Math.floor(getStat(target, 'def')) } });
                }
            }
        }

registerAbilityCard({
    id: 'zhangWuJi.zhangJiaoZhu',
    owner: '张无忌',
    label: '明教教主',
    onInstall(ctx) {
        const { A, B, log } = ctx;
        const self = ctx.holder;

            // 多实例化（老板拍板「完全真技能」）：组件认 self=本实例单位；self 阵亡回退全场 find
            const zhang = (self && self.alive) ? self : A.find(u => hasHeroFlag(u, 'isZhang') && u.alive);
            if (!zhang) return;
            // 光环只在 ON_ROUND_START 挂一次（2026-12-23 修）：此前 register 里也调了一次，
            //   每回合跑到两次「先删旧再加」→ 每次加 maxHp 都触发 refreshMaxHp 按差值补血，
            //   相邻队友被连补两管（庄铮断锤锁血期 9.2/24 一回合变 44/44 满血）。
            //   光环是 round 词条，core/210 每回合开局统一清掉，ON_ROUND_START 按最新站位重挂即可。
            ctx.on(SIGNAL_TYPES.ON_ROUND_START, L.ROUND_START.ZHANG_AURA, () => applyZhangAura(zhang, A));
            // 张无忌专属 · 破障（2026-11-29 老板口径）：他的攻击（近战/远程都走同一伤害链）命中前
            //   先清空目标的全部护盾池——普通盾 _shield / 独立池 _shieldExtra / 九阳永久盾 _permShield。
            //   挂在 BEFORE_DAMAGE_CALC（盾吸收发生在之后的 applyDamage），所以这一击按满伤落到血上。
            ctx.on(SIGNAL_TYPES.BEFORE_DAMAGE_CALC, L.BEFORE_DAMAGE_CALC.ZHANG_PO_ZHANG, (data) => {
                if (!data || !data.unit || data.unit.uid !== zhang.uid) return;
                if (isSkillAblated(zhang, 'poZhang')) return;   // 831 消融：关『破障』
                const target = data.target;
                if (!target || !target.alive) return;
                const shield = (getStateShield(target) || 0) + getExtraShieldPool(target) + (getStatePermShield(target) || 0);
                if (shield <= 0) return;
                setStateShield(target, 0);
                setExtraShieldPool(target, 0);
                setStatePermShield(target, 0);
                emitHpChange(target, {
                    hp: target.hp, maxHp: target.maxHp, alive: target.alive,
                    atk: getStat(target, 'atk'), def: getStat(target, 'def')
                });
                pushFact(data.log, FACT_TYPES.SKILL_ANNOUNCE, {
                    unitName: zhang.name, unitUid: zhang.uid, camp: zhang.camp,
                    skillName: '破障', note: `🧱 破障：${zhang.name} 击碎 ${target.name} 的护盾（${fmtNum(shield)}）`,
                    line: false, floatText: '🧱', floatUid: target.uid
                }, { voiceCue: { name: '张无忌', event: 'pozhang' } });
            });
            const fsm = _zwjBuildFsm(zhang, A, log);
            zhang._fsm = fsm;
            // 深夜复验（探针三场景实锤）：StateMachine 构造只设 current、不执行初始 onEnter，
            //   V1.2.0 把补调放 near.onEnter 里在「初始即 near」场景永不触发（进 near 只能从 switching 来，
            //   switching 只能从 ranged 来，watcher 又只认 ranged）——众志召到前排的张无忌仍卡假近战态。
            //   正解：register 里直接补一次判定（_zhangSwitched 守卫幂等，重复注册/已切换均 no-op）。
            if (fsm.is('near')) checkZhangSwitch(zhang, A, log);
            const submitZhangJiuYangDeclaration = _zwjSubmitZhangJiuYangDeclaration;
            ctx.on(SIGNAL_TYPES.HIT_CONFIRMED, L.HIT_CONFIRMED.ZWJ_JIUYANG, (data) => {
                if (data.unit.uid !== zhang.uid) return;
                // 阶段三（2026-12-21）：数值改读统一结算事实 payload.settlement（core/209）；阶段四统一经 core/225 入口
                const settlement = readAttackSettlement(data, '320 九阳回血');
                submitZhangJiuYangDeclaration(data.unit, data.target, { dmg: settlement.dmg }, data.group, A, data.log, data);
            });
            // 前排切换判定：交给裁判。任何单位状态变化都会触发重判，条件翻转的瞬间切换。
            // 不再订阅死亡/换位/回合开始三个独立信号——那些漏发就 bug，且回合开始兜底违背实时切换语义。
            watchUnit(zhang, () => {
                // 条件：存活 + 尚未切换 + 处于远程形态 + 他已是同列最前排（同列无 pos 更小的存活队友）
                if (!zhang.alive || _zwLedgerOf(zhang).switched || !fsm.is('ranged')) return false;
                const hasFrontAlly = A.some(c => c.alive && !isHorseUnit(c) && !isLionCubUnit(c) && c.uid !== zhang.uid
                    && (c.pos - 1) % 3 === (zhang.pos - 1) % 3 && c.pos < zhang.pos);
                return !hasFrontAlly;
            }, (shouldSwitch, trigger) => {
                if (shouldSwitch && fsm.is('ranged')) {
                    fsm.transition('switching', { log: trigger && trigger.log });
                }
            });

            // ═══════════════════════════════════════════════════════════
            // 张无忌专属 · 武学奇才（2026-12-03 改版）：从「被打触发」改成「攻击命中后随机取一项」。
            //   每次命中后从动态池必取 1 项：
            //     · 融会渐悟（nearAtkCount < 3 时在池）：层数 +1；形态切换仍由 submitZhangJiuYangDeclaration
            //       走 near→ronghui，本监听器不碰 fsm（ranged 态没有 →ronghui 的合法边，硬转会炸）
            //     · 战士加成（恒在池）：攻+3/防+3/血+30，无上限
            //     · 80% 连击（恒在池）：中则追加一次攻击；追加攻击命中同样可再抽奇才（2026-12-23 老板拍板：
            //       「追加也抽一下，这样比较有意思」；连击→连击按 80%×池占比自然收敛，不设次数上限）
            //     · 额外九阳回血（恒在池）：回 16% 最大生命，溢出转九阳护盾
            //   融会层攒满后：「融会渐悟」退出随机池，且每击自动追加融会伤害——
            //     远程由本监听器补（原路径不跑），近战由 submitZhangJiuYangDeclaration 每击打，不重复。
            //   持续 4 回合由 buff remaining 控制，buff 不在场不触发。
            // ═══════════════════════════════════════════════════════════
            ctx.on(SIGNAL_TYPES.HIT_CONFIRMED, L.HIT_CONFIRMED.ZWJ_JIUYANG_RANGED, (data) => {
                if (data.unit !== zhang || !zhang.alive) return;
                if (!hasBuff(A._activeBuffs, BUFF_TYPES.ZHANG_PRODIGY)) return;
                // 2026-12-23：不再按 _isLinkAttack 挡追加出手，武学奇才连击的追加命中也可再抽一次奇才
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                const target = data.target;
                if (!target || !target.alive) return;

                // 攒满后远程形态每击自动追加融会伤害。
                //   近战形态由原路径 submitZhangJiuYangDeclaration 每击打，本监听器不重复（rangedForm=false 时跳过）。
                //   远程形态原路径不走（FSM 非 near/ronghui），由本监听器补。
                if (zhang.rangedForm && (zhang.nearAtkCount || 0) >= CONFIG.ZHANG_NEAR_ATK_LIMIT) {
                    const extra = calcRonghuiExtra(target);
                    if (extra > 0) {
                        if (data.declarations) {
                            data.declarations.push({ type: EFFECT_TYPES.BONUS_DMG, value: extra, target, logText: null });
                        } else {
                            applyStatChange(target, 'hp', -extra, zhang, '融会贯通·武学奇才');
                        }
                        pushFact(data.log, FACT_TYPES.SKILL_ANNOUNCE, {
                            unitName: zhang.name, unitUid: zhang.uid, camp: zhang.camp,
                            skillName: '武学奇才',
                            note: `⚡ 武学奇才：融会贯通追加 ${fmtNum(extra)} 点`,
                            line: true, floatText: `⚡-${extra}`, floatUid: target.uid
                        });
                    }
                }

                // 动态池：没满 4 项（含融会渐悟），满了 3 项（融会渐悟退出，融会伤害已常驻）
                const pool = (zhang.nearAtkCount || 0) < CONFIG.ZHANG_NEAR_ATK_LIMIT
                    ? ['ronghuiStack', 'warriorBonus', 'doubleStrike', 'jiuyangHeal']
                    : ['warriorBonus', 'doubleStrike', 'jiuyangHeal'];
                const pick = pool[getBattleRng().nextInt(0, pool.length - 1)];

                if (pick === 'ronghuiStack') {
                    // 近战双算保留（用户口径 2026-12-03）：近战原路径每击 +1，本监听器抽到也 +1
                    zhang.nearAtkCount = (zhang.nearAtkCount || 0) + 1;
                    pushFact(data.log, FACT_TYPES.SKILL_ANNOUNCE, {
                        unitName: zhang.name, unitUid: zhang.uid, camp: zhang.camp,
                        skillName: '武学奇才',
                        note: `⚡ 武学奇才：融会渐悟 ${zhang.nearAtkCount}/${CONFIG.ZHANG_NEAR_ATK_LIMIT}`,
                        line: true, floatText: `⚡${zhang.nearAtkCount}`, floatUid: zhang.uid
                    });
                } else if (pick === 'warriorBonus') {
                    const warriorBonus = getRoleBonus(ROLE_TYPES.WARRIOR);
                    addMod(zhang, 'atk', { source: '武学奇才', value: warriorBonus.atk, ttl: 'permanent', group: 'zhangProdigy', op: 'add' , kind: 'passive' });
                    addMod(zhang, 'def', { source: '武学奇才', value: warriorBonus.def, ttl: 'permanent', group: 'zhangProdigy', op: 'add' , kind: 'passive' });
                    addMod(zhang, 'maxHp', { source: '武学奇才', value: warriorBonus.maxHp, ttl: 'permanent', group: 'zhangProdigy', op: 'add' , kind: 'passive' });
                    refreshMaxHp(zhang, null, '武学奇才');
                    pushFact(data.log, FACT_TYPES.SKILL_ANNOUNCE, {
                        unitName: zhang.name, unitUid: zhang.uid, camp: zhang.camp,
                        skillName: '武学奇才',
                        note: `⚔ 武学奇才：战士加成 +1 层（攻+${warriorBonus.atk}/防+${warriorBonus.def}/血+${warriorBonus.maxHp}）`,
                        line: true, floatText: '⚔', floatUid: zhang.uid
                    });
                } else if (pick === 'doubleStrike') {
                    if (getBattleRng().next() < 0.8) {
                        if (!data.extraRequests) data.extraRequests = [];
                        data.extraRequests.push({
                            unit: zhang,
                            // 目标已阵亡/待死/是队友 → null，交给 core/209 正常重新选敌；
                            //   否则首击斩杀对面后仍锁旧 uid，会被判「锁定目标已阵亡，跳过行动」白丢连击（2026-12-23 修）
                            targetUid: (target && target.alive && !isPendingDeath(target) && target.camp !== zhang.camp) ? target.uid : null,
                            reason: 'zhangProdigyStrike',
                            priority: 50
                        });
                        pushFact(data.log, FACT_TYPES.SKILL_ANNOUNCE, {
                            unitName: zhang.name, unitUid: zhang.uid, camp: zhang.camp,
                            skillName: '武学奇才',
                            note: `⚡ 武学奇才：连击触发！`,
                            line: true, floatText: '⚡连击', floatUid: zhang.uid
                        });
                    } else {
                        // 未中也必须留痕：奇才每次命中必取 1 项，静默会让玩家以为奇才没触发
                        pushFact(data.log, FACT_TYPES.SKILL_ANNOUNCE, {
                            unitName: zhang.name, unitUid: zhang.uid, camp: zhang.camp,
                            skillName: '武学奇才',
                            note: `⚡ 武学奇才：连击未中（本次无追加）`,
                            line: true, floatText: '⚡未中', floatUid: zhang.uid
                        });
                    }
                } else if (pick === 'jiuyangHeal') {
                    // 额外九阳改走声明（2026-12-03 老板定序：吸血 → 正常九阳 → 额外九阳）：
                    //   旧版当场 applyStatChange 会抢在九阳声明结算前把血回满，导致正常九阳/嗜血全变 +0、
                    //   溢出只剩 1 点转盾。改为 push 声明后，结算顺序自动排在九阳之后，溢出由 core/217 按实回算。
                    if (!data.declarations) data.declarations = [];
                    const rawHeal = Math.floor(getStat(zhang, 'maxHp') * 0.16);
                    data.declarations.push({
                        type: EFFECT_TYPES.HEAL, value: rawHeal, source: zhang,
                        factType: FACT_TYPES.HEAL, auditGroup: 'zhangProdigyJiuyang', auditSource: '武学奇才·额外九阳',
                        overflowToShield: true, overflowValue: rawHeal, overflowLabel: '武学奇才', overflowIcon: '☀',
                        factData: { unitName: zhang.name, unitUid: zhang.uid, heal: 0, maxHp: zhang.maxHp, stacks: 1, icon: '☀', label: '武学奇才·额外九阳回血', mode: 'plusTrail', anchorVerb: '回复' }
                    });
                }
            });
        },
        submitZhangJiuYangDeclaration(unit, target, dmgCalc, group, A, log, data) {
            if (unit.camp !== CAMP_TYPES.ALLY || !hasHeroFlag(unit, 'isZhang') || !unit.alive) return;
            const fsm = unit._fsm;
            // ronghui 是 near 的融会贯通激活态：FSM 转入后仍需继续触发（第3次起每次攻击都有效）
            if (fsm && (fsm.is('near') || fsm.is('ronghui'))) {
                if (unit.nearAtkCount === 0 && !_zwLedgerOf(unit).nearTauntDone) { const firstTaunt = getZhangNearTaunt(1); if (firstTaunt) { group.data.entries.push({ factType: FACT_TYPES.ZHANG_TAUNT, data: { unitName: unit.name, taunt: firstTaunt } }); _setZwLedger(unit, { nearTauntDone: true }); } }
                unit.nearAtkCount++;
                if (unit.nearAtkCount === 2) { const secondTaunt = getZhangNearTaunt(2); if (secondTaunt) group.data.entries.push({ factType: FACT_TYPES.ZHANG_TAUNT, data: { unitName: unit.name, taunt: secondTaunt } }); }
                if (unit.nearAtkCount >= CONFIG.ZHANG_NEAR_ATK_LIMIT) {
                    if (!fsm.is('ronghui')) fsm.transition('ronghui');
                    // 口径：目标「攻击 − 防御」之差的绝对值 × 系数（2026-11-19 老板拍板改差值，攻防拉平即归零）
                    const extra = calcRonghuiExtra(target);
                    if (data && data.declarations) {
                        data.declarations.push({
                            type: EFFECT_TYPES.BONUS_DMG,
                            value: extra,
                            target: target,
                            logText: null
                        });
                    } else {
                        applyStatChange(target, 'hp', -extra, unit, '融会贯通');
                    }
                    // 补 targetUid / targetAlive：render/416 扫 entries 时据此在目标头上补一条额外伤害飘字
                    // （这笔 BONUS_DMG 在主攻击结算之后单独扣血，不进主攻击 dmg，此前完全没有飘字）；
                    // targetAlive 与 core/217 裁定器的应用条件（decl.target.alive）一致——已死目标不扣这笔，也就不飘字
                    group.data.entries.push({ factType: FACT_TYPES.RONG_HUI_BONUS, data: { unitName: unit.name, extra, targetUid: target.uid, targetAlive: target.alive, targetAtk: Math.floor(getStat(target, 'atk')), targetDef: Math.floor(getStat(target, 'def')) } });
                }
            }
    }
});
// 能量奥义·九阳大成（2026-12-25 V2.0.0 自 modules/373 迁回本模块，经 registerEnergyUlt 自注册）
// V2.1.1 恢复：91017c09 技能卡迁移误删本段，导致张无忌满能无专属奥义可放
registerEnergyUlt({
    key: 'zhang', name: '奥义·九阳大成', priority: 10,
    match: (u) => !!(u && hasHeroFlag(u, 'isZhang')),
    cast: (unit, ctx, api) => {
        const p = api.EU().zhang;
        api.addMod(unit, 'atk', { source: '奥义·九阳大成', value: p.atk, ttl: 'permanent', group: 'energyUltZhang', op: 'add', kind: 'growth' });
        api.addMod(unit, 'def', { source: '奥义·九阳大成', value: p.def, ttl: 'permanent', group: 'energyUltZhang', op: 'add', kind: 'growth' });
        api.addMod(unit, 'maxHp', { source: '奥义·九阳大成', value: p.maxHp, ttl: 'permanent', group: 'energyUltZhang', op: 'add', kind: 'growth' });
        api.refreshMaxHp(unit, null, '奥义·九阳大成');
        const maxHpNow = api.getStat(unit, 'maxHp');
        const healRaw = Math.max(1, Math.round(maxHpNow * p.healPct));
        api.applyStatChange(unit, 'hp', healRaw, unit, '奥义·九阳大成');
        api.emitHpChange(unit);
        api.announce(`☀ 战士加成 +1 层（攻+${p.atk} 防+${p.def} 血+${p.maxHp}）+ 九阳回血 ${Math.round(p.healPct * 100)}%（+${healRaw}）`);
        return true;
    }
});