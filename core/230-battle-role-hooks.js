import { getStatePermanentBuffs } from './218-state-keys.js';
import { getAttachmentHostUid } from './219-mechanic-registry.js';
// core/230-battle-role-hooks.js — 角色结算钩子注册（战士破防 / 远程成长 / 斩杀 / 坚盾 / 连击），从 core/203 拆出
// 预估字节数：约 17.8 KB（17836 字节）
// V1.0.0 | 2026-12-24 从 core/203-battle-utils.js 拆出，203 保留通用判据与查询出口
// V1.0.2 | 2026-12-25 斩杀有效血量改四池合计 getUnitShieldTotal（补强化 20% 独立池 _shieldExtra）
// V1.0.1 | 2026-12-25 #413：补登版本日志行（VER 已升，日志行漏写；逻辑零动）
// V1.0.4 | 2026-12-27 幻影伪装/蛛舞迷心误伤队友且模仿体已死/不可选时，本次概率连击作废（不补刀队友也不换目标）
// V1.0.5 | 2027-01-01 看板 #523：概率连击永久 buff 匹配限本侧 allyTeam（双方同持时妹被 A/B 两 handler 各掷一次=双倍概率+双横幅）；DOUBLE_STRIKE fact 补 unitUid
export const VER = 'core/230-battle-role-hooks.js V1.0.6';
// V1.0.6 | 2027-01-02 第十八批：连击转移附身宿主判断改读 219 附身宿主提供者

import { readAttackSettlement } from './225-damage-settlement.js';
import { CONFIG, getGameData } from './201-config-5v5.js';
import { getVoiceCue } from './202-unit.js';
import { addMod, query, getBattleRng, getStat, getUnitShieldTotal } from './214-battle-shared.js';
import { EXECUTION_LAYER as L, EFFECT_TYPES, registerSettlementHook } from '../infra/101-event-bus.js';
import { STATE_TAGS, hasStateTag } from './218-state-keys.js';
import { FACT_TYPES, BUFF_TYPES, ROLE_TYPES, SIGNAL_TYPES } from '../infra/106-battle-enums.js';
import { hasCombatSchool, hasBuff, isEffectivelyAlive, canBeTargeted } from './203-battle-utils.js';
import { isPhantomMimicHitGone } from './228-battle-attack-helpers.js';

const C = CONFIG;

// 战士破防：只提交声明，由 core/217 的裁定器统一 addMod（见 V6.1.3：本处原有一次直改，与裁定重复导致双扣）
function submitWarriorBreakDefenseDeclaration(data) {
    const { unit, target, declarations } = data;
    if (!declarations) return;
    if (!hasCombatSchool(unit, ROLE_TYPES.WARRIOR) || getStat(target, 'def') <= 0) return;
    // 参数三源收敛：分档表移入 CONFIG.WARRIOR_BREAK_DEF_TIERS（原先内联魔法数字）
    const targetDef = getStat(target, 'def');
    const tier = (C.WARRIOR_BREAK_DEF_TIERS || []).find(t => t.defMax !== null && targetDef <= t.defMax);
    let defReduced, breakChance;
    if (tier) {
        defReduced = tier.reduce;
        // 两档 chance 口径统一「1 = 100%」，比较前都 ×100 回百分点域：
        //   分档档 → tier.chance * 100（如 0.5 → 50）
        //   兜底档 → 防御 × (WARRIOR_BREAK_CHANCE_PER_DEF * 100)（如 30 × 2 = 60）
        breakChance = tier.chance === null ? targetDef * (C.WARRIOR_BREAK_CHANCE_PER_DEF * 100) : tier.chance * 100;
    } else {
        // 防御 > 表内最高档（80）：一直延伸，每再多 10 点防御 100% 破防量 +1
        // 缺配置当场抛错：内置延伸表=隐性第二真源，改配置却悄悄不生效
        const ext = C.WARRIOR_BREAK_DEF_EXTEND;
        if (!ext) throw new Error('[core/203] 缺 CONFIG.WARRIOR_BREAK_DEF_EXTEND（core/201-config-5v5.js 的 WARRIOR_BREAK_DEF_EXTEND 常量）：防御延伸破防表唯一真源，禁止内置表兜底');
        defReduced = ext.baseReduce + Math.ceil((targetDef - ext.fromDef) / ext.stepDef) * ext.stepReduce;
        breakChance = 100;
    }
    if (getBattleRng().nextInt(1, 100) > breakChance) return;
    // 破防口径：取整后再夹到当前防御（不取整会发出 2.5 这类小数破防，面板按整数记 → 对账差）；
    //   取整后归零则该次不声明（0 破防只挂空事实）。
    defReduced = Math.min(defReduced, Math.floor(getStat(target, 'def')));
    if (defReduced <= 0) return;
    declarations.push({ type: EFFECT_TYPES.BREAK_DEF, value: defReduced, source: unit, target: target, factData: { attackerName: unit.name, targetName: target.name, reduce: defReduced } });
}

export function registerWarriorBreakDefense(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
        priority: L.BEFORE_DAMAGE_CALC.WARRIOR_BREAK,
        handler: (data) => {
            submitWarriorBreakDefenseDeclaration(data);
        }
    });
}

// 远程成长：每次攻击后攻击 +2，走永久词条
function submitRangedGrowthDeclaration(data) {
    const { unit, target, group } = data;
    const dmg = readAttackSettlement(data, '203 远程成长').dmg;
    // 蝴蝶（小昭·姊）沿用远程成长：只改身份职业，不改打人方式
    if ((!hasCombatSchool(unit, ROLE_TYPES.RANGED) && unit.role !== ROLE_TYPES.BUTTERFLY) || dmg <= 0) return;
    const growth = C.RANGED_GROWTH_ATK;
    addMod(unit, 'atk', { source: '远程成长', value: growth, ttl: 'permanent', group: 'rangedGrowth', op: 'add', kind: 'growth' });
    if (group && group.data && group.data.entries) {
        group.data.entries.push({ factType: FACT_TYPES.RANGED_GROWTH, data: { unitName: unit.name, growth, newAtk: Math.floor(getStat(unit, 'atk')) } });
    }
}

export function registerRangedGrowth(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.RANGED_GROWTH,
        handler: (data) => {
            submitRangedGrowthDeclaration(data);
        }
    });
}

// 斩杀无效判定（与「血量判死」同口径）：目标当前状态能否被一次性斩杀。
//   ① _immuneExecute（寒离飒）：明面免疫斩杀；
//   ② _dmgCap（庄铮·断锤三式）：血量判死会先把本击截到上限，hp 仍高于上限时任何一击都打不死；
//      斩杀是一次性归零，绕过上限 = 越过血量判死（实机：庄铮 3→2 后被战士斩杀直接带走）。
//   返回 null = 可斩杀；否则返回原因（用于播报）。
export function getExecuteBlockReason(unit) {
    if (!unit || !unit.state) return null;
    if (hasStateTag(unit, STATE_TAGS.IMMUNE_EXECUTE)) return 'immuneExecute';
    if (unit.state._dmgCap > 0 && unit.hp > unit.state._dmgCap) return 'dmgCap';
    return null;
}

// 战士斩杀：目标血量低于阈值时直接击杀（不涉及属性词条）
function submitWarriorExecuteDeclaration(data) {
    const { unit, target, allySide, declarations } = data;
    if (!hasCombatSchool(unit, ROLE_TYPES.WARRIOR) || !unit.alive) return;
    if (!target || !target.alive || target.hp <= 0) return;
    
    const unitBuffs = (allySide && allySide._activeBuffs) || [];
    const hasBloodthirst = hasBuff(unitBuffs, BUFF_TYPES.BLOODTHIRST);
    const threshold = hasBloodthirst ? C.EXEC_THRESHOLD_BLOODTHIRST : C.EXEC_THRESHOLD;
    // 斩杀判定后置（修正版）：把张无忌融会贯通的额外伤害先算进有效血量再判阈值。
    //   监听器按 priority 升序执行：本监听 45（infra/101），融会 JIUYANG=40 先跑、BONUS_DMG 已在数组里；
    //   结算（core/217 resolveAfterDamageEffects）按声明入数组顺序执行：BONUS_DMG 先扣血、EXECUTE 再清零，
    //   落地顺序天然 =「普攻 → 融会 → 斩杀」。上版把升序误当降序（20 vs 40），判定实际在融会之前，已修。
    const ronghuiDecl = Array.isArray(declarations)
        ? declarations.find(d => d && d.type === EFFECT_TYPES.BONUS_DMG && d.target === target)
        : null;
    // 护盾算进有效血量：只比 hp 会让 17 血 + 43 盾的单位被一刀处决，盾完全白给。
    //   四池都算：蓄力 _shield + 强化独立池 _shieldExtra + 九阳永久 _permShield + 胡青牛限时
    const shieldHp = getUnitShieldTotal(target);
    const effHp = target.hp + shieldHp - (ronghuiDecl ? ronghuiDecl.value : 0);
    if (effHp <= target.maxHp * threshold) {
        // 免疫斩杀拦截（只在真正进入斩杀线时才报，避免满血也弹免疫斩杀）
        const blockReason = getExecuteBlockReason(target);
        if (blockReason) {
            if (data.log) {
                const note = blockReason === 'dmgCap'
                    ? `🛡️ ${target.name} 断锤不倒，斩杀无效！`
                    : `🛡️ ${target.name} 无视了斩杀！`;
                data.log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: { unitName: target.name, unitUid: target.uid, camp: target.camp, skillName: '免疫斩杀', note, line: false, floatText: '🛡️免疫斩杀', floatUid: target.uid } });
            }
            return;
        }
        if (!declarations) return;
        declarations.push({
            type: EFFECT_TYPES.EXECUTE,
            target: target,
            source: unit,
            threshold: threshold,
            factType: FACT_TYPES.WARRIOR_EXECUTE,
            factData: { unitName: unit.name, targetName: target.name, unitUid: unit.uid, targetUid: target.uid, voiceCue: getVoiceCue(unit, 'execute') }
        });
    }
}

export function registerWarriorExecute(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.WARRIOR_EXECUTE,
        handler: (data) => {
            submitWarriorExecuteDeclaration(data);
        }
    });
}

export function registerFortifyShield(eventBus) {
    // chanceRatio = 触发概率（口径 1 = 100%，来自 roles.防战.fortify）；比较前 ×100 回到百分点域
    function tryFortify(unit, chanceRatio, group, log, label) {
        if (!isEffectivelyAlive(unit) || unit.role !== ROLE_TYPES.DEFENDER) return;   // 2026-11-29：死亡待结算（pendingDeath）不该再吃坚盾（拒马尸叠防案例）
        const fortifyThisRound = unit.state._fortifyThisRound || 0;
        const increment = unit.state._fortifyIncrement || C.FORTIFY_INCREMENT;
        const cap = unit.state._fortifyCap || C.FORTIFY_CAP;
        if (fortifyThisRound + increment > cap) return;
        if (getBattleRng().nextInt(1, 100) > chanceRatio * 100) return;
        Object.assign(unit.state, { _fortifyStacks: unit.state._fortifyStacks + increment, _fortifyThisRound: fortifyThisRound + increment });
        addMod(unit, 'def', { source: '坚盾', value: increment, ttl: 'permanent', group: 'fortify', op: 'add' , kind: 'passive' });
        const entry = { factType: FACT_TYPES.FORTIFY_SHIELD, data: { unitName: unit.name, unitUid: unit.uid, label, increment, current: fortifyThisRound + increment, cap } };
        if (group && group.data && group.data.entries) {
            group.data.entries.push(entry);
        } else if (log) {
            log.push(entry);
        }
    }

    const fortifyCfg = getGameData().roles[ROLE_TYPES.DEFENDER].fortify;

    function submitFortifyShieldDefend(data) {
        const { target, group } = data;
        const dmg = readAttackSettlement(data, '203 坚盾').dmg;
        if (dmg <= 0) return;
        tryFortify(target, fortifyCfg.defendChance, group, null, '坚盾');
    }

    function submitFortifyShieldAttack(data) {
        const { unit, group, log } = data;
        tryFortify(unit, fortifyCfg.attackChance, group, log, '攻盾');
    }

    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.SHIELD_DEFEND,
        handler: (data) => { submitFortifyShieldDefend(data); }
    });

    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_ATTACK,
        priority: L.AFTER_ATTACK.SHIELD_ATTACK,
        handler: (data) => { submitFortifyShieldAttack(data); }
    });
}

export function registerDoubleStrike(eventBus, doubleStrikeUnitUids, allyTeam, activeBuffs) {
    if (!Array.isArray(doubleStrikeUnitUids) || doubleStrikeUnitUids.length === 0) {
        if (globalThis.__DBG_DOUBLE_STRIKE) console.log('[dbg] registerDoubleStrike 空数组，未注册', doubleStrikeUnitUids);
        return;
    }
    if (globalThis.__DBG_DOUBLE_STRIKE) console.log('[dbg] registerDoubleStrike 注册', doubleStrikeUnitUids, '我方人数', allyTeam && allyTeam.length);
    function submitDoubleStrikeDeclaration(data) {
        const { unit, target, log } = data;
        if (globalThis.__DBG_DOUBLE_STRIKE) {
            console.log('[dbg] 双击 handler 触发', unit && unit.name, 'uid=', unit && unit.uid,
                'matched=', doubleStrikeUnitUids.includes(unit && unit.uid),
                'alive=', unit && unit.alive);
        }
        // 连击转移：若轮盘选中的两人中有姊，而她已经蝶变附身，则连击归宿主（此时宿主、姊、另一人共3人触发）。
        let matched = doubleStrikeUnitUids.includes(unit.uid);
        // 永久连击（团队版/妹永久）不走轮盘，uid 数组里没有他，但 core/210 的绕遮挡判据
        //   已按 _permanentBuffs 认他作「连击持有者」→ 格子挂 ⚡、能绕遮挡，却在这里静默 matched=false，
        //   表现为「有 ⚡ 但既不成功也不失败」。这里补认永久 buff，与绕遮挡口径对齐。
        //   #523：只认本注册侧 allyTeam 内的单位——原先不判阵营，双方同持概率连击时
        //   A/B 两个 handler 都会命中同一名永久持有者（小昭·妹）→ 同一次出手掷两次骰+双条 fact。
        const inMyTeam = Array.isArray(allyTeam) && allyTeam.some(u => u && u.uid === unit.uid);
        if (!matched && inMyTeam && unit.state && Array.isArray(getStatePermanentBuffs(unit))
            && getStatePermanentBuffs(unit).some(b => b && b.key === BUFF_TYPES.DOUBLE_STRIKE)) {
            matched = true;
        }
        if (!matched) {
            const sis = allyTeam.find(u => doubleStrikeUnitUids.includes(u.uid) && u.state && getAttachmentHostUid(u) === unit.uid);
            if (sis) matched = true;
        }
        if (!matched || !unit.alive) return;
        if (unit.state._linkReason === 'doubleStrike') return;   // 连击追加的那一手不再递归触发连击（不限每回合次数）
        const xiaoDoubleEnhance = query('xiaoHexEnhance', allyTeam, activeBuffs, BUFF_TYPES.DOUBLE_STRIKE);
        // 002 才是真源：旧版这里写死 1.0，配置里的 chance 从未被读过（死键）。缺键显式抛错，不回落。
        if (xiaoDoubleEnhance && xiaoDoubleEnhance.chance == null) {
            throw new Error('002-hex-enhance.json 缺 sister.doubleStrike.chance');
        }
        const missChainChance = xiaoDoubleEnhance ? xiaoDoubleEnhance.chance : C.BUFFS.doubleStrike.prob;
        // AFTER_MISS 期间有 deferredFacts（暂存，待 MISS fact 落账后再出，顺序才对）；
        //   AFTER_ATTACK 期间没有该字段，直接进 log（原行为）
        const sink = Array.isArray(data.deferredFacts) ? data.deferredFacts : log;
        if (getBattleRng().next() < missChainChance) {
            // 幻影伪装/蛛舞迷心：本击是迷惑误伤队友，且模仿体已被打死/打飞（不可再选）
            //   → 幻象破除、攻击者清醒，本次连击作废：不补刀原队友、也不改打另一个队友/敌人。
            //   在落 fact 之前拦停，避免出现「⚡概率连击！」却没有第二击的空报幕。
            if (isPhantomMimicHitGone(data.group, unit, target)) return;
            // 补 unitName：原成功分支不带单位，而渲染出的 banner 也没有单位字段，
            //   体检 146 只能靠「banner 之后第一条 attack-group 的攻击者」反推触发者 ——
            //   母狮随动链、其他单位自己的回合插在 banner 之后时必然误报（seed=10 stage=2 实测）。
            //   失败分支本就带 unitName，这里补齐对称，判据即可直接读单位、不再推断。
            sink.push({ factType: FACT_TYPES.DOUBLE_STRIKE, data: { success: true, unitName: unit.name, unitUid: unit.uid, voiceCue: getVoiceCue(unit, 'combo') } });
            if (!data.extraRequests) data.extraRequests = [];
            // 混乱改目标（女装/幻影伪装/蛛舞迷心）把这一击拐去打攻击方自己的队友：
            //   被模仿者还活着时第二下仍锁定这个队友（需 friendlyFallback 才找得到队友）；
            //   幻影伪装/蛛舞迷心若模仿体已被上一击打死/打飞，已在上面直接取消连击。
            //   双面观音（女装）原队友打不了了仍走 'sameSide' 继续挑队友。
            const phantom = (data.group && data.group.data && data.group.data.phantomFact)
                || data.phantomFact || null;
            const confusionSource = (phantom && phantom.data) ? phantom.data.sourceSkill : null;
            const friendlyConfused = !!(unit && target && target.camp === unit.camp);
            // 声明了选敌规则的单位（宋青书 highestHpPct / 韦一笑 lowestHp）：连击也按各自规则重新挑，
            //   不锁上一击目标（2026-12-29 老板报：宋青书连击也应该打血最多的——第一击挑完连击时血量
            //   已变，锁原目标会违背其声明规则；重走选敌链经 257 BEFORE_SELECT_TARGET 自动生效）。
            // 普通单位（无声明）照旧锁定原目标=追打语义不变。
            const unitHasTargetRule = (() => {
                try {
                    const c = getGameData().characters[unit.name];
                    const mech = (c && c.mechanics) || [];
                    for (const m of mech) { if (m && m.targetRule) return true; }
                } catch (e) { /* 读不到声明=无规则 */ }
                return false;
            })();
            data.extraRequests.push({
                unit,
                // 补 _pendingDeath：原目标同击致死后 alive 仍是 true（死亡结算才清），
                //   只判 alive 会把"待死"的 uid 锁给第二次攻击 → 消费端按严判据找不到人 → 白跳一次。
                //   V6.5.9 再补可选性：蜘蛛飞天/蝶变附身/装袋中同样不可锁（与主路径 canBeTargeted 同口径），
                //   否则锁定.uid 传下去虽被 core/209 拦下伤害，战报仍宣称「造成N伤害」/「锁定目标已阵亡」。
                //   判 null 后走正常选目标流程（概率连击改打别人）。
                targetUid: unitHasTargetRule ? null
                    : ((target && canBeTargeted(target)) ? target.uid : null),
                friendlyFallback: friendlyConfused
                    ? ((confusionSource === '幻影伪装' || confusionSource === '蛛舞迷心') ? 'enemy' : 'sameSide')
                    : undefined,
                reason: 'doubleStrike',
                actedMode: 'allow',
                priority: 10,
                // 定案：拥有概率连击者（团队版/妹永久）连击一律无视遮挡，不再唯一限姊强化
                ignoreBlock: true
            });
        } else {
            sink.push({ factType: FACT_TYPES.DOUBLE_STRIKE, data: { success: false, unitName: unit.name, unitUid: unit.uid } });
        }
    }
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_ATTACK,
        priority: L.AFTER_ATTACK.DOUBLE_STRIKE,
        handler: (data) => { submitDoubleStrikeDeclaration(data); }
    });
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_MISS,
        priority: L.AFTER_MISS.PERMANENT_DOUBLE_RETRY,
        handler: (data) => { submitDoubleStrikeDeclaration(data); }
    });
}
