import { isStateLinkAttack } from '../core/218-state-keys.js';
// modules/307-elite-imperial.js — 元朝朝廷精英：成昆（幻影伪装）/ 鹿杖客·鹤笔翁（玄冥联动）
// 预估字节数：约 18.0 KB（18392 字节）
// V6.5.2 | 2026-12-29 幻影目标失效时同步 HP_CHANGE._effects
// V6.5.1 | 2026-12-29 成昆幻影目标（原 _phantomTarget）迁入 core/248 效果实例 phantomTarget，HP_CHANGE 同步 _effects
// V6.4.2 | 2026-12-29 幻影伪装补「被模仿者本人打成昆 ×1.1 伤害」：识破时进 BEFORE_DAMAGE_CALC 声明倍率（content revealDmgMul）
// V6.4.1 | 2026-12-28 修复毒爆/喂毒海克斯钩子裸挂模块顶层、第1回合 eventBus.clearAll() 后被清光整局失效：包入 installXuanmingHexHooks 经 registerRoundHook 每回合重挂
// V6.4.0 | 2026-12-28 成昆「幻影伪装」每次成功混乱一名敌方单位时，成昆回复 5 点能量（统一走 373 grantEnergy）
export const VER = 'modules/307-elite-imperial.js V6.5.2';
import { isHorseUnit } from '../core/232-unit-kind.js';

import { registerRoundHook } from '../core/208-registry-elite.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { registerSettlementHook, EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { emitEvent, getBattleRng, applyStatChange, getStat, emitHpChange } from '../core/214-battle-shared.js';
import { canBeTargeted, teamOf, enemyTeamOf } from '../core/203-battle-utils.js';
import { buildTargetCandidates } from '../core/207-target-strategies.js';
import { watchUnit, unwatchUnit } from '../core/220-unit-watch.js';
import { isImmuneTo, isUntargetable, isActed } from '../core/218-state-keys.js';
import { SIGNAL_TYPES, FACT_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, UNIT_EVENT_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { pushSkillAnnounce } from './305-elite-helpers.js';
import { getGameData, requireBuffField } from '../core/201-config-5v5.js';
import { grantEnergy } from './373-energy-ult.js';
import { getPoisonPayload, setPoisonPayload, getEffectInstance, addEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';

const PHANTOM_CONFUSE_ENERGY = 5;   // 幻影伪装成功混乱一名敌方单位 → 成昆回 5 能量

// 成昆 / 鹿杖客 / 鹤笔翁 2026-12-27 线A：旧组件均为空壳，机制由 content mechanics 声明驱动，不再走 registerElite。

// —— 毒爆 / 喂毒海克斯钩子：必须经 registerRoundHook 每回合重挂 ——
//   引擎 core/227 installRoundMechanics 每回合开头 eventBus.clearAll()，裸挂模块顶层会被第 1 回合清光导致整局失效。
function installXuanmingHexHooks() {
// —— 毒爆（鹿杖客专属海克斯）：命中带玄冥毒目标 → 引爆全部层，真实伤害后清空 ——
//   走 applyStatChange 直扣而非 BONUS_DMG：BONUS_DMG 的 label 含「毒」会被 _immunePoison 拦，
//   而能叠上毒层的目标本就不免疫（216 上毒前已拦），此处直扣不存在矛盾。
registerSettlementHook({
    when: SIGNAL_TYPES.HIT_CONFIRMED,
    priority: L.HIT_CONFIRMED.LION_VOW_BURST,
    key: 'luZhangKePoisonBurst',
    handler: (data) => {
        const unit = data.unit, target = data.target;
        // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
        if (!unit || !unit.isLuZhangKe || !unit.alive) return;
        if (!target || !target.alive || target.camp === unit.camp) return;
        const team = teamOf(unit, data.A, data.B);
        if (!team || !(team._activeBuffs || []).some(b => b.key === BUFF_TYPES.LU_POISON_BURST)) return;
        const p = getPoisonPayload(target, '_xuanmingPoison');
        if (!p || !(p.remaining > 0) || !(p.stacks > 0)) return;
        const stacks = p.stacks;
        const burst = Math.floor(stacks * getStat(target, 'maxHp') * 0.04 * 2);
        if (burst <= 0) return;
        applyStatChange(target, 'hp', -burst, unit, '毒爆·引爆', true, true);
        setPoisonPayload(target, '_xuanmingPoison', null);
        pushSkillAnnounce(data.log, unit, '毒爆', `💥 毒爆：引爆 ${stacks} 层，造成 ${burst} 点真实伤害`, { floatText: `💥-${burst}`, floatUid: target.uid, voiceCue: { name: '鹿杖客', event: 'burst' } });
    }
});

// —— 喂毒（鹤笔翁专属海克斯）：命中额外叠 1 层玄冥毒 ——
//   优先级低于毒爆：同一击若两者都响应，先叠后爆（毒爆能吃到这一层）。
registerSettlementHook({
    when: SIGNAL_TYPES.HIT_CONFIRMED,
    priority: L.HIT_CONFIRMED.LION_VOW_FEED,
    key: 'heBiWengFeedPoison',
    handler: (data) => {
        const unit = data.unit, target = data.target;
        // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
        if (!unit || !unit.isHeBiWeng || !unit.alive) return;
        if (!target || !target.alive || target.camp === unit.camp) return;
        if (isImmuneTo(target, 'poison')) return;   // 免疫毒不叠（与 216 上毒口径一致）
        const team = teamOf(unit, data.A, data.B);
        if (!team || !(team._activeBuffs || []).some(b => b.key === BUFF_TYPES.HE_FEED_POISON)) return;
        const prev = getPoisonPayload(target, '_xuanmingPoison');
        // 时长/毒率从本 buff 自己的配置读（不耦合鹿杖客玄冥毒），2026-12-07 解耦
        const poisonDuration = requireBuffField('heBiWengFeedPoison', 'poisonDuration');
        const poisonDotPercents = requireBuffField('heBiWengFeedPoison', 'poisonDotPercents');
        const stacks = (prev && prev.remaining > 0 && prev.stacks > 0 ? prev.stacks : 0) + 1;
        setPoisonPayload(target, '_xuanmingPoison', { remaining: poisonDuration, dotPercents: (prev && prev.dotPercents) || poisonDotPercents, stacks }, unit.name);
        pushSkillAnnounce(data.log, unit, '喂毒', `🐍 喂毒：${target.name} 玄冥毒 +1 层（当前 ${stacks} 层）`, { floatText: '🐍', floatUid: target.uid, voiceCue: { name: '鹤笔翁', event: 'hit' } });
    }
});
}
registerRoundHook(installXuanmingHexHooks);

// —— 玄冥联动（linkAttack）：攻击命中后带动搭档补一击 ——
// 声明挂在攻击者名下（partnerNames 指向搭档），搭档固定；「跟随者声明跟所有人」的相反方向见 followAttack。
export const linkAttackHandler = {
    fields: { partnerNames: 'stringArray' },
    install({ decl }) {
        const meta = MECHANIC_META[MECHANIC_TYPES.LINK_ATTACK];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority,
            // 带身份键：鹿杖客 / 鹤笔翁各有一条 linkAttack 声明，闭包源码同形 + 同优先级，
            //   只比 toString() 会把第 2 条（鹤笔翁那条）当重复丢弃 → 「鹤笔翁出手带动鹿杖客」永不触发
            key: 'linkAttack:' + decl.name,
            handler: (data) => { submitLinkAttack(data, decl); }
        });
    }
};

function submitLinkAttack(data, decl) {
    const { unit, target, dmg, allySide, log } = data;
    if (!unit || isStateLinkAttack(unit) || dmg <= 0 || !target || !target.alive) return;
    if (unit.name !== decl.name) return;
    const partnerNames = decl.partnerNames || [];
    for (const partnerName of partnerNames) {
        // 同名多实例：搭档有几只存活就各自补一击
        const partners = allySide.filter(u => u && u.name === partnerName && u.alive);
        for (const partner of partners) {
            log.push({ factType: FACT_TYPES.XUAN_MING_LINK_ATTACK, data: { partnerName: partner.name, unitName: unit.name, voiceCue: unit.name === '鹤笔翁' ? { name: '鹤笔翁', event: 'hit' } : null } });
            if (!data.extraRequests) data.extraRequests = [];
            // 混乱改目标（女装/幻影伪装/蛛舞迷心）把这一击拐去打自家人时，搭档补击要按同一口径带 friendlyFallback：
            //   女装「不忍下手」→ 'sameSide' 继续打队友；幻影伪装/蛛舞迷心模仿体没了 → 'enemy' 回到正常选敌。
            //   不带的话 core/209 锁定只在敌方阵营找 → 找不到就误报「锁定目标已阵亡」白跳（2026-12-23 修）。
            const phantom = (data.group && data.group.data && data.group.data.phantomFact) || data.phantomFact || null;
            const confusionSource = (phantom && phantom.data) ? phantom.data.sourceSkill : null;
            const friendlyConfused = !!(unit && target && target.camp === unit.camp);
            const friendlyFallback = friendlyConfused
                ? ((confusionSource === '幻影伪装' || confusionSource === '蛛舞迷心') ? 'enemy' : 'sameSide')
                : undefined;
            data.extraRequests.push({ unit: partner, targetUid: target.uid, friendlyFallback, reason: 'xuanmingLink', actedMode: 'restore', actedSnapshot: isActed(partner), priority: 40 });
        }
    }
}

// —— 幻影伪装（phantomDisguise）：攻击后模仿一名敌方存活单位；
// 被模仿者变得不可选（死/飞天/附身）→ 模仿立即失效 ——
// 成昆模仿观察 token：chengkunUid → watcher token
const _phantomWatchTokens = new Map();

// 给模仿者登记「模仿对象不可选即失效」的观察
function registerPhantomWatcher(chengkun, target, allySide) {
    const oldToken = _phantomWatchTokens.get(chengkun.uid);
    if (oldToken) unwatchUnit(oldToken);
    const targetUid = target.uid;
    const token = watchUnit(chengkun,
        () => {
            const t = allySide.find(u => u.uid === targetUid);
            return t ? canBeTargeted(t) : false;
        },
        (stillTargetable) => {
            if (!stillTargetable && getPhantomUid(chengkun) === targetUid) {
                setPhantomUid(chengkun, null);
                emitHpChange(chengkun, { _effects: chengkun.state._effects });
            }
        }
    );
    _phantomWatchTokens.set(chengkun.uid, token);
}

const getPhantomUid = (u) => { const inst = getEffectInstance(u, 'phantomTarget'); return inst && inst.targetUid !== undefined ? inst.targetUid : null; };
const setPhantomUid = (u, uid) => {
    if (!u || !u.state) return;
    if (uid === null || uid === undefined) { removeEffectInstance(u, 'phantomTarget'); return; }
    addEffectInstance(u, 'phantomTarget', { owner: u.name, label: '幻影伪装', targetUid: uid, rounds: 0 });
};

export const phantomDisguiseHandler = {
    fields: { healRatio: 'number', baseChance: 'number', per10pctLost: 'number', revealDmgMul: 'number' },
    install({ A, B, decl }) {
        // 每回合重新登记已有模仿的观察（clearAllWatchers 已在上游清空，且 A/B 每回合是新克隆）
        // 同名多实例：每只已伪装的成昆都重新登记观察（敌我双方都认，兼容众志成城召出的己方成昆）
        for (const chengkun of [...(A || []), ...(B || [])].filter(u => u && u.name === decl.name && u.alive && getPhantomUid(u))) {
            const enemySide = enemyTeamOf(chengkun, A, B);   // 2026-12-24 去角色化收口：改统一入口（魅惑/背叛/换边场景敌侧随关系解析）
            const target = enemySide.find(u => u.uid === getPhantomUid(chengkun));
            if (target) {
                registerPhantomWatcher(chengkun, target, enemySide);
            } else {
                // 被模仿者已消失（上回合死亡/被移除），模仿立即作废
                setPhantomUid(chengkun, null);
            }
        }
        const meta = MECHANIC_META[MECHANIC_TYPES.PHANTOM_DISGUISE];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],
            handler: (data) => { submitPhantomDisguiseOnHit(data, decl); }
        });
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],
            handler: (data) => { submitPhantomDisguiseTarget(data, decl); }
        });
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[2]],
            priority: meta.priority[2],
            handler: (data) => { submitPhantomClearBeforeAttack(data, decl); }
        });
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[3]],
            priority: meta.priority[3],
            handler: (data) => { submitPhantomRerollAfterAttack(data, decl); }
        });
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[4]],
            priority: meta.priority[4],
            handler: (data) => { submitPhantomRerollAfterAttack(data, decl); }
        });
        // 被模仿者本人识破幻影、攻击正在模仿他的成昆 → 本次伤害 ×revealDmgMul（2026-12-29 老板口径 1.1）
        registerSettlementHook({
            when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
            priority: L.BEFORE_DAMAGE_CALC.PHANTOM_REVEAL_MULT,
            key: 'phantomRevealBonus',
            handler: (data) => {
                const { unit, target, declarations } = data || {};
                if (!unit || !target || !declarations) return;
                if (!unit.alive || !target.alive) return;
                if (target.name !== decl.name) return;
                if (!target.state || getPhantomUid(target) !== unit.uid) return;
                const mul = decl.revealDmgMul;
                if (!(mul > 1)) return;
                declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: mul, source: unit, label: '识破幻影' });
            }
        });
    }
};

function submitPhantomDisguiseOnHit(data, decl) {
    const unit = data.unit;
    // requires='hit'（§5 规则二）：命中即触发，不看伤害值——护罩把伤害挡成 0 时
    //   AFTER_DAMAGE_APPLIED 照发（格挡不跳过伤害事件），此时伪装仍应生效。
    //   2026-12-15：原 `data.dmg <= 0` 是用伤害值反推命中，属真不一致，已改。
    if (!unit || !unit.alive) return;
    if (unit.name !== decl.name) return;
    const lostHp = unit.maxHp - unit.hp;
    if (lostHp > 0) {
        const aliveCount = data.enemySide.filter(u => u.alive).length;
        const heal = Math.floor(lostHp * decl.healRatio * aliveCount);
        if (!data.declarations) data.declarations = [];
        // 账本不在声明期记：这里 heal 是 floor 预演值，同帧前序回血/伤害会让预演≠落地 ⇒ 账本与 fact.heal 分叉。
        //   auditGroup/auditSource 只是归属载荷，真正记账在 core/217 HEAL 结算期按实落量写同一 group
        data.declarations.push({ type: EFFECT_TYPES.HEAL, value: heal, source: unit, factType: FACT_TYPES.PHANTOM_DISGUISE_HEAL, auditGroup: 'phantomDisguiseHeal', auditSource: '成昆幻影伪装治疗', factData: { unitName: unit.name, heal, unitUid: unit.uid } });
    }
    emitEvent(unit, UNIT_EVENT_TYPES.HP_CHANGE, { hp: unit.hp, maxHp: unit.maxHp, alive: unit.alive, atk: unit.atk, def: unit.def, _effects: unit.state._effects });
}

// 幻影伪装：攻击后模仿对方单位。受击不重刷（闪避反击时保持暴露），只在自身攻击结算后重刷
function rollPhantomDisguise(unit, enemySide) {
    const rng = getBattleRng();
    // 候选池走 core/207 公共出口（canBeTargeted + 引擎过滤器）；「不模仿马」是本技能的业务条件
    const enemyAlive = buildTargetCandidates(unit, [enemySide], { rng, accept: u => !isHorseUnit(u) });
    if (enemyAlive.length > 0) {
        const target = enemyAlive[rng.nextInt(0, enemyAlive.length - 1)];
        setPhantomUid(unit, target.uid);
        // 登记观察：被模仿者变得不可选（死/飞天/附身）→ 模仿立即失效
        registerPhantomWatcher(unit, target, enemySide);
        emitEvent(unit, UNIT_EVENT_TYPES.HP_CHANGE, { hp: unit.hp, maxHp: unit.maxHp, alive: unit.alive, atk: unit.atk, def: unit.def, _effects: unit.state._effects });
    }
}

// 开始攻击前卸下伪装（伪装不跨攻击生效）
function submitPhantomClearBeforeAttack(data, decl) {
    if (data.unit.name !== decl.name || !data.unit.alive) return;
    setPhantomUid(data.unit, null);
}

// 攻击结算后重新伪装：命中/未命中都算攻击过；闪避走 ON_DODGE 不在此列
function submitPhantomRerollAfterAttack(data, decl) {
    if (data.unit.name !== decl.name || !data.unit.alive || !data.enemySide) return;
    rollPhantomDisguise(data.unit, data.enemySide);
}

function submitPhantomDisguiseTarget(data, decl) {
    if (data.unit.camp !== CAMP_TYPES.ALLY) return;
    const { unit, enemySide, declaration, allySide } = data;
    const phantoms = enemySide.filter(u => u.name === decl.name && u.alive && getPhantomUid(u));
    if (phantoms.length === 0) return;
    // 同名多实例：若被模仿者正正是当前目标，由对应那只成昆现形；否则各只成昆各自魅惑判定
    const matched = phantoms.find(u => getPhantomUid(u) === unit.uid);
    if (matched) {
        declaration.targetResult = matched;
        declaration.phantomFact = { factType: FACT_TYPES.PHANTOM_REVEAL, data: { unitName: unit.name, deceiver: matched.name, deceiverUid: matched.uid } };
        return;
    }
    for (const chengkun of phantoms) {
        const lostHpPct = (chengkun.maxHp - chengkun.hp) / chengkun.maxHp;
        const confuseChance = decl.baseChance + decl.per10pctLost * (lostHpPct * 10);
        if (getBattleRng().next() >= confuseChance) continue;
        const phantomTarget = allySide.find(u => u.alive && !isHorseUnit(u) && !isUntargetable(u) && u.uid === getPhantomUid(chengkun) && u.uid !== unit.uid);
        if (phantomTarget) {
            declaration.targetResult = phantomTarget;
            if (unit.state) unit.state._charmedBy = chengkun.uid;   // 魅惑施加者：被模仿者混乱，关系按施加者算
            declaration.phantomFact = { factType: FACT_TYPES.PHANTOM_CONFUSE, data: { unitName: unit.name, deceiver: chengkun.name, targetName: phantomTarget.name, sourceSkill: '幻影伪装', voiceCue: chengkun.name === '成昆' ? { name: '成昆', event: 'confuse' } : null } };
            // 幻影伪装成功混乱敌人 → 成昆回 5 能量（只认成昆自己的幻影伪装；同一次攻击结算只触发一次）
            grantEnergy(chengkun, PHANTOM_CONFUSE_ENERGY, data);
            return;
        }
    }
}

// 搭档连线注册（core/210 特判收口）：玄冥二老配对知识住在英雄家
// core/15 迁移：两个机制改走 core/18 注册表（原先靠 core/15 本地安装器例外承接）
registerMechanicHandler(MECHANIC_TYPES.LINK_ATTACK, linkAttackHandler);
registerMechanicHandler(MECHANIC_TYPES.PHANTOM_DISGUISE, phantomDisguiseHandler);