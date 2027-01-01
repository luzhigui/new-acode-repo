import { getStatePermShield, getStateShield } from '../core/218-state-keys.js';
// modules/374-songqingshu-handlers.js — 宋青书机制处理器（九阴白骨爪连锁/苦练/新婚/性奋；从 modules/310 拆出）
// 预估字节数：约 28.8 KB（28825 字节）
// V1.1.4 | 2027-01-01 #514 性奋回合开始授予/快乐回复仅原主 handler 执行：空智偷学安装的副本（decl.stolenBy）直接跳过，避免同回合双授予/双回复
// V1.1.3 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V1.1.2 | 2026-12-29 苦练 KU_LIAN targets 补 unitUid，供体检按 uid 对账（成昆现形改名后不再错位）
// V1.1.1 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.1.1（本轮核心改动为架构迁移/拆分收口）
// V1.0.2 | 2026-12-29 白骨爪寒毒挂毒前查毒素免疫：免疫目标当场拦毒记账（poisonBlockedByHook）+播「寒毒未附着」不写毒，不再先播「寒毒入体」
export const VER = 'modules/374-songqingshu-handlers.js V1.1.4';
import { hasHeroFlag } from '../core/202-unit.js';
import { subscribeSignal } from '../infra/101-event-bus.js';

import { isXiaoZhaoBrotherUnit } from '../core/232-unit-kind.js';
import { getGameData, requireBuffField } from '../core/201-config-5v5.js';
import { applyStatChange, addMod, getStat, getBattleRng, refreshMaxHp, recordHpAudit, previewHeal, poisonBlockedByHook } from '../core/214-battle-shared.js';
import { getBenefitTargets, resolveTargetRelation, canStackWith, teamOf } from '../core/203-battle-utils.js';
import { isImmuneTo, isPendingDeath } from '../core/218-state-keys.js';
import { processUnitAttack } from '../core/209-battle-attack.js';
import { EFFECT_TYPES } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, FACT_TYPES, MECHANIC_TYPES, MECHANIC_META, STACK_RULES } from '../infra/106-battle-enums.js';
import { BUFF_TYPES } from '../infra/106-battle-enums.js';
import { hasBuff } from '../core/203-battle-utils.js';
import { fmtHp, fmtNum } from '../infra/102-core-utils.js';
import { findAlive, pushSkillAnnounce } from './305-elite-helpers.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance, removeEffectInstance, getPoisonPayload, setPoisonPayload } from '../core/248-effect-instances.js';

// ========== 宋青书机制（从 modules/310-elite-sixsects-songqingshu.js 拆出，走 registerMechanicHandler 注册） ==========

// 苦练前置：场上无周芷若时，宋青书成为受益者
function checkKuLian(allyTeam) {
    const song = findAlive(allyTeam, u => !!hasHeroFlag(u, 'isSongQingshu'));
    if (!song) return null;
    const zhou = findAlive(allyTeam, u => !!u.isZhouZhiruo);
    if (zhou) return null;
    return song;
}

// 快乐回血：每层按 healPct 回一次，层数推进到下一档。
// levels 真值唯一来源：宋青书 mechanics 里 type=MECHANIC_TYPES.XIN_HUN 的 healLevels（批 1 已删 skills.params 死副本）。
function tickKuaiLeHeal(allUnits, log, declarations) {
    const xinHunMech = (getGameData()?.characters?.['宋青书']?.mechanics || []).find(m => m && m.type === MECHANIC_TYPES.XIN_HUN);
    const levels = xinHunMech?.healLevels;
    if (!levels) throw new Error('缺技能参数: 宋青书.mechanics.xinHun.healLevels');
    allUnits.forEach(unit => {
        const klInst = getEffectInstance(unit, 'kuaiLe');
        const klStacks = (klInst && Array.isArray(klInst.stacks)) ? klInst.stacks : [];
        if (klStacks.length === 0) return;
        if (!unit.alive) return;
        let totalHeal = 0;
        const newStack = [];
        klStacks.forEach(layer => {
            const healAmount = Math.floor(unit.maxHp * layer.healPct);
            totalHeal += healAmount;
            const currentIdx = levels.indexOf(layer.healPct);
            if (currentIdx >= 0 && currentIdx < levels.length - 1) newStack.push({ healPct: levels[currentIdx + 1] });
        });
        if (totalHeal > 0) {
            const hpBefore = Math.floor(unit.hp);
            // 飘字取实际落地值（截脉/寒毒打折后）
            const actualHeal = previewHeal(unit, totalHeal);
            const hpAfterPredicted = hpBefore + actualHeal;
            if (declarations) {
                declarations.push({ type: EFFECT_TYPES.ROUND_STAT_GRANT, field: 'hp', delta: totalHeal, target: unit, source: null, reason: '快乐回血' });
                // 审计账本：快乐回血自身 hp 贡献记进 unit._audit.hp，供体检按 group='kuaiLeHeal' 比对
                recordHpAudit(unit, 'kuaiLeHeal', actualHeal, '快乐回血'); // 账本记实际落地值（与 fact heal 同口径）
            } else {
                applyStatChange(unit, 'hp', totalHeal, null, '快乐回血');
            }
            log.push({ factType: FACT_TYPES.KUAI_LE_HEAL, data: { unitName: unit.name, unitUid: unit.uid, heal: actualHeal, hpBefore: fmtHp(hpBefore), hpAfter: fmtHp(hpAfterPredicted), layers: klStacks.length } });
        }
        if (newStack.length > 0) updateEffectInstance(unit, 'kuaiLe', { stacks: newStack });
        else removeEffectInstance(unit, 'kuaiLe');
    });
}

// 性奋状态授予：周芷若存活时，宋青书本回合获得额外攻击机会
function applyXingFenGrant(allyTeam, log) {
    const zhou = findAlive(allyTeam, u => !!u.isZhouZhiruo);
    const song = findAlive(allyTeam, u => !!hasHeroFlag(u, 'isSongQingshu'));
    if (!zhou || !song) return;
    Object.assign(song.state, { _xingFenActive: true });
    log.push({ factType: FACT_TYPES.XING_FEN_GRANT, data: { zhouName: zhou.name, songName: song.name } });
}

function canXingFenTrigger(attacker) {
    if (!hasHeroFlag(attacker, 'isSongQingshu')) return false;
    if (!attacker.state._xingFenActive) return false;
    if (!attacker.alive) return false;
    return true;
}

function consumeXingFen(attacker) {
    Object.assign(attacker.state, { _xingFenActive: false });
}

// 机制① 九阴白骨爪连锁
export const chainClawHandler = {
    // jealous / jealous2 为可选嫉妒态覆盖对象（张无忌在场 / 小昭姐妹在场时用），不进必需字段
    fields: {
        baseDmg: 'number', chainProcChance: 'number', chainProcMax: 'number',
        chainProcRampAt: 'number', songDeadBonus: 'number', chainProcDecay: 'number',
        lostHpRatio: 'number', maxHpRatio: 'number', executeThreshold: 'number',
        songMaxHpOnKill: 'number'
    },
    install({ eventBus, decl }) {
        const meta = MECHANIC_META[MECHANIC_TYPES.CHAIN_CLAW];
        subscribeSignal(eventBus, SIGNAL_TYPES[meta.signalKeys[0]], meta.priority, (data) => {
            const { unit, target, dmg, log, allySide, enemySide } = data;
            if (!unit || unit.name !== decl.name) return;
            if (!target || !target.alive) return;
            // 免疫白骨爪（庄铮·断锤形态）：2026-11-12 老板拍板改「爪子可造成 1 点」——链不再一刀断，
            //   每爪 1 点，5 点血的庄铮被连续 5 爪打死（_dmgCap=1 在 core/217 自动截每爪伤害到 1 点）。
            //   旧版演 0 伤害 + 链断，观感像「抓不穿 / 爪子对无敌无效」。
            const rng = getBattleRng();
            const zhangAlive = enemySide && enemySide.some(u => hasHeroFlag(u, 'isZhang') && u.alive);
            // 嫉妒档（2026-11-20）：1 = 张无忌在场（原嫉妒）；2 = 小昭·姊/妹在场（嫉妒2，数值暂同嫉妒1，后续再分化）
            const xiaoZhaoAlive = enemySide && enemySide.some(u => (hasHeroFlag(u, 'isXiaoZhaoSister') || isXiaoZhaoBrotherUnit(u)) && u.alive);
            // 掌门傀儡（2026-12-06 老板拍板）：周芷若队伍挂 ZHOU_PUPPET 海克斯时，白骨爪无条件按嫉妒档
            //   （不看张无忌/姊妹在不在——策反傀儡局里张无忌多半不在敌侧，默认档会白板）
            // 周芷若的队不能假定是宋青书那队：309 掌门傀儡策反会同时改 camp + 把她挪到对面 side 数组。
            //   故按关系函数判她此刻在哪队（attack 载荷里 allySide/enemySide 是出手者视角，不能按 camp 选边）。
            const zhouUnit = (data.allySide || []).find(u => u && u.alive && u.isZhouZhiruo)
                          || (data.enemySide || []).find(u => u && u.alive && u.isZhouZhiruo);
            const zhouSide = !zhouUnit ? null : (resolveTargetRelation(zhouUnit, data.allySide || []) === 'enemy' ? data.enemySide : data.allySide);
            const zhouPuppet = zhouSide && zhouSide._activeBuffs && hasBuff(zhouSide._activeBuffs, BUFF_TYPES.ZHOU_PUPPET);
            const jealousTier = zhouPuppet ? 1 : (zhangAlive ? 1 : (xiaoZhaoAlive ? 2 : 0));
            const s = jealousTier === 2 ? { ...decl, ...(decl.jealous2 || decl.jealous || {}) }
                : jealousTier === 1 ? { ...decl, ...(decl.jealous || {}) } : decl;
            const baseHit = s.baseDmg;
            // 首爪必发（老板拍板）：取消「每回合首次出手」的进入门槛，每次出手第一爪都必发，
            //   只有后续每爪才掷骰（见下方 while 循环）。
            // 连锁概率终版（老板拍板）：满血基准 chainProcChance(0.80)，按周芷若**自身**已损失血量
            //   线性升到 0 血时的 chainProcMax(1.00)——已损失比达到 chainProcRampAt(1.00) 到顶；
            //   场上无存活宋青书再 +songDeadBonus(0.10)，理论上可超 1.00（超过的部分等价「保底必连几爪」）；
            //   链条内每多连一爪概率 −chainProcDecay(0.01)，累减到 ≤0 必断（天然保证不会无限连）；
            //   chainProb 每次出手现算，故她下次出手自动回复原值。
            const selfLostRatio = unit.maxHp > 0 ? Math.max(0, (unit.maxHp - unit.hp) / unit.maxHp) : 0;
            const rampT = s.chainProcRampAt > 0 ? Math.min(selfLostRatio / s.chainProcRampAt, 1) : 1;
            const song = findAlive(allySide, u => !!hasHeroFlag(u, 'isSongQingshu'));
            let chainProb = s.chainProcChance + (s.chainProcMax - s.chainProcChance) * rampT;
            if (!song) chainProb += s.songDeadBonus;

            const hits = [];
            let executeInfo = null;
            let totalHeal = 0;
            let clawKilled = false;   // 白骨爪本次攻击是否击杀（含直接打死 / 斩杀）→ 击杀后给宋青书永久加生命上限
            let simulatedTargetHp = target.hp;
            let simulatedShield = getStateShield(target) || 0;
            let simulatedPermShield = getStatePermShield(target) || 0;
            let simulatedSongHp = song ? song.hp : 0;
            let depth = 0;

            while (simulatedTargetHp > 0 && !isPendingDeath(target) && depth < 100) {
                if (depth > 0 && rng.next() > chainProb - (depth - 1) * s.chainProcDecay) break;
                const lostHp = target.maxHp - simulatedTargetHp;
                const ratioDmg = Math.floor((lostHp * s.lostHpRatio + target.maxHp * s.maxHpRatio) * 10) / 10;
                const bonusDmg = Math.floor((baseHit + Math.max(0, ratioDmg)) * 10) / 10;
                let hpLoss = bonusDmg;
                if (simulatedShield > 0) {
                    const a = Math.min(simulatedShield, hpLoss);
                    simulatedShield -= a;
                    hpLoss -= a;
                }
                if (simulatedPermShield > 0) {
                    const a = Math.min(simulatedPermShield, hpLoss);
                    simulatedPermShield -= a;
                    hpLoss -= a;
                }
                // 2026-11-18 老板拍板：单次受伤上限（庄铮·断锤三式 _dmgCap）在模拟层同样要截断。
                //   不截的话首爪就把模拟血打穿 → 连锁在第 1 爪就断，而实际落地每爪只掉 1 点、能连 8 爪。
                //   顺序与 core/217 落地一致：先扣护盾，再按 cap 截断。
                const dmgCap = target.state._dmgCap || 0;
                if (dmgCap > 0 && hpLoss > dmgCap) hpLoss = dmgCap;
                simulatedTargetHp -= hpLoss;
                const isDeadByHit = simulatedTargetHp <= 0;
                const hpPctAfter = simulatedTargetHp / target.maxHp;
                const execThreshold = s.executeThreshold;
                // 免疫斩杀拦截
                const isExecute = !isDeadByHit && hpPctAfter <= execThreshold && simulatedTargetHp > 0 && !isImmuneTo(target, 'execute');
                // hpAfter 出口洗一位小数：连锁是「累减→重算」循环，simulatedTargetHp 浮点减法会攒尾巴（7.8000…001），
                //   不洗会渗进血条同步（player/509 HP_CHANGE）和下一爪的 lostHp 输入
                const hpAfterClean = Math.round(simulatedTargetHp * 10) / 10;
                hits.push({ dmg: bonusDmg, factType: FACT_TYPES.CLAW_HIT, data: { unitName: unit.name, targetName: target.name, dmg: bonusDmg, isExecute, jealous: jealousTier > 0, jealousTier, depth, hpAfter: hpAfterClean, targetUid: target.uid }, isClawHit: true, clawAttackerUid: unit.uid, clawTargetUid: target.uid, isExecute });
                if (song && song.alive) {
                    const healAmount = Math.min(bonusDmg, song.maxHp - simulatedSongHp);
                    totalHeal += healAmount;
                    simulatedSongHp += healAmount;
                }
                if (isDeadByHit) { clawKilled = true; break; }
                if (isExecute) {
                    clawKilled = true;
                    // 斩杀那一刀同样回血给宋青书（老板拍板）：斩杀伤害=目标残血（设计值，
                    //   core/217 落地时取扣减后同口径），按每爪同公式计入 totalHeal
                    if (song && song.alive) {
                        const execHeal = Math.min(Math.round(simulatedTargetHp), song.maxHp - simulatedSongHp);
                        if (execHeal > 0) { totalHeal += execHeal; simulatedSongHp += execHeal; }
                    }
                    executeInfo = { factType: FACT_TYPES.CLAW_EXECUTE, data: { unitName: unit.name, targetName: target.name, unitUid: unit.uid, targetUid: target.uid, voiceCue: unit.name === '周芷若' ? { name: '周芷若', event: 'execute' } : null }, isClawHit: true, clawAttackerUid: unit.uid, clawTargetUid: target.uid, isExecute: true };
                    break;
                }
                depth++;
            }

            if (hits.length > 0 && data && data.declarations) {
                data.declarations.push({ type: EFFECT_TYPES.CLAW_CHAIN, source: unit, target, hits, execute: executeInfo });
                // 白骨爪寒毒（2026-11-21 老板口径）：原「截脉减疗 66%」改为寒毒入体——每回合损失 4% 最大生命、持续 3 回合。
                //   毒桶独立（_baiGuHanDu）：由 modules/331 的 dotTick 公共原语结算，不需要寒离飒在场；
                //   每回合结算走 content 的 dotTick 声明，本处只负责挂毒与战报/飘字。
                // 2026-12-29：挂毒前先查毒素免疫（防化弟子/庄铮·断锤形态）——与玄冥神掌 core/216 同口径：
                //   免疫目标不写毒、当场 poisonBlockedByHook 记账（防化弟子下回合开始「拦毒补给」直接回血），并播「寒毒未附着」。
                if (target && target.alive) {
                    if (isImmuneTo(target, 'poison')) {
                        poisonBlockedByHook(target, { stateKey: '_baiGuHanDu', declarations: data.declarations, log: data.log, A: data.A, B: data.B });
                        pushSkillAnnounce(data.log, unit, '九阴白骨爪',
                            `❄️ 白骨爪寒毒未附着：${target.name} 免疫毒素`,
                            { floatText: '🛡️', floatUid: target.uid });
                    } else {
                        const prev = getPoisonPayload(target, '_baiGuHanDu');
                        const stacks = (prev && prev.remaining > 0 ? (prev.stacks || 1) : 0) + 1;
                        setPoisonPayload(target, '_baiGuHanDu', { remaining: 3, dotPercents: [0.04], stacks }, unit.name);
                        pushSkillAnnounce(data.log, unit, '九阴白骨爪',
                            `❄️ 白骨爪寒毒入体：${target.name} 每回合损失 4% 生命（3回合${stacks > 1 ? `，×${stacks}层` : ''}）`,
                            { floatText: '❄️', floatUid: target.uid });
                    }
                }
            }
            if (totalHeal > 0 && song && song.alive && data && data.declarations) {
                data.declarations.push({ type: EFFECT_TYPES.HEAL, value: totalHeal, source: song, factType: FACT_TYPES.CLAW_HEAL, factData: { totalHeal, unitUid: song.uid } });
                // 审计账本：爪击回血自身 hp 贡献记进 unit._audit.hp，供体检按 group='clawHeal' 比对
                recordHpAudit(song, 'clawHeal', totalHeal, '爪击回血');
            } else if (song && song.alive) {
                log.push({ factType: FACT_TYPES.CLAW_NO_HEAL, data: {} });
            }
            // 白骨爪击杀奖励：本次击杀（直接击杀或残血斩杀）→ 宋青书永久 +songMaxHpOnKill 生命上限
            if (clawKilled && song && song.alive && data && data.declarations) {
                const killMaxHp = s.songMaxHpOnKill;
                if (killMaxHp == null) throw new Error('缺技能参数: 周芷若.mechanics.chainClaw.songMaxHpOnKill');
                if (killMaxHp > 0) {
                    data.declarations.push({ type: EFFECT_TYPES.ROUND_STAT_GRANT, field: 'maxHp', delta: killMaxHp, target: song, source: unit, reason: '九阴白骨爪击杀' });
                    pushSkillAnnounce(data.log, song, '九阴白骨爪', `🩸 ${unit.name} 白骨爪击杀 ${target.name}，${song.name} 永久获得 ${fmtNum(killMaxHp)} 点生命上限`, { floatText: `❤️上限+${killMaxHp}`, floatUid: song.uid });
                }
            }
        });
    }
};

// 机制② 苦练：全队永久属性加成，宋青书双倍；周芷若缺席时享有优先出手
export const kuLianHandler = {
    fields: { atkBonus: 'number', defBonus: 'number', hpBonus: 'number' },
    install({ eventBus, decl }) {
        const s = { atkBonus: decl.atkBonus, defBonus: decl.defBonus, hpBonus: decl.hpBonus };
        const meta = MECHANIC_META[MECHANIC_TYPES.KU_LIAN];
        subscribeSignal(eventBus, SIGNAL_TYPES[meta.signalKeys[0]], meta.priority[0], (data) => {
            const B = data.B;
            const kuLianSong = checkKuLian(B);
            if (!kuLianSong) return;
            Object.assign(kuLianSong.state, { _kuLianActive: true });
            // 苦练受益池收编 getBenefitTargets 裁判：原写法只排死人和拒马，
            // 垂死、天上蝶蛛、附身中的都能白吃加成——与乾坤衍生/振奋/生生不息溢出同口径
            const targets = getBenefitTargets(B);
            const kuLianTargets = [];
            for (const u of targets) {
                const mult = u.uid === kuLianSong.uid ? 3 : 1;   // 宋青书三倍（2026-11-15 老板拍板，原双倍）
                // 实际增量提到变量：既给 addMod 也给下方 targets 名单，保证「声明 == 实际」逐人一致
                const atkDelta = s.atkBonus * mult;
                const defDelta = s.defBonus * mult;
                const maxHpDelta = s.hpBonus * mult;
                addMod(u, 'atk', { source: '苦练', value: atkDelta, ttl: 'permanent', group: 'kuLian', op: 'add', kind: 'growth' });
                addMod(u, 'def', { source: '苦练', value: defDelta, ttl: 'permanent', group: 'kuLian', op: 'add' , kind: 'growth' });
                addMod(u, 'maxHp', { source: '苦练', value: maxHpDelta, ttl: 'permanent', group: 'kuLian', op: 'add' , kind: 'growth' });
                refreshMaxHp(u, null, '苦练');
                kuLianTargets.push({ unitUid: u.uid, unitName: u.name, atkDelta, defDelta, maxHpDelta });
            }
            data.log.push({ factType: FACT_TYPES.KU_LIAN_PRIORITY, data: { unitName: kuLianSong.name, voiceCue: kuLianSong.name === '宋青书' ? { name: '宋青书', event: 'strike' } : null } });
            // 数值声明 fact：原字段（unitName/atkBonus/defBonus/hpBonus）保留给渲染不动画面；
            // 新增 targets 名单——每人实际已乘 mult 的增量，供体检对照器按 group='kuLian' 逐人比对。
            // 坑点：原来只发未乘 mult 的原始值，本人那一份（×2）会被对照器判成翻倍，故必须走 targets。
            data.log.push({ factType: FACT_TYPES.KU_LIAN, data: { unitName: kuLianSong.name, atkBonus: s.atkBonus, defBonus: s.defBonus, hpBonus: s.hpBonus, targets: kuLianTargets } });
        });
        subscribeSignal(eventBus, SIGNAL_TYPES[meta.signalKeys[1]], meta.priority[1], (data) => {
            if (!hasHeroFlag(data.unit, 'isSongQingshu') || !data.unit.alive) return;
            const zhou = data.allySide && findAlive(data.allySide, u => !!u.isZhouZhiruo);
            if (!zhou) data.declaration.priority = 1;
        });
    }
};

// 机制③ 新婚：宋青书攻击后扣周芷若血、叠快乐层、自身永久减上限（性奋代价）
export const xinHunHandler = {
    fields: { hpDeduct: 'number', healLevels: 'numberArray' },
    install({ eventBus, decl }) {
        const meta = MECHANIC_META[MECHANIC_TYPES.XIN_HUN];
        subscribeSignal(eventBus, SIGNAL_TYPES[meta.signalKeys[0]], meta.priority, (data) => {
            const { unit, allySide, log } = data;
            if (!unit || unit.name !== decl.name || !unit.alive) return;
            const zhou = findAlive(allySide, u => !!u.isZhouZhiruo);
            if (!zhou) return;
            // 舔狗形态（2026-12-08）：性奋代价改递增（见下方 maxHp 分支）
            const ownSide = teamOf(unit, data.A, data.B);
            const licker = !!(ownSide && ownSide._activeBuffs && hasBuff(ownSide._activeBuffs, BUFF_TYPES.SONG_LICKER));
            const hpDeduct = decl.hpDeduct;
            const healLevels = decl.healLevels;
            applyStatChange(zhou, 'hp', -hpDeduct, unit, '新婚扣血', false);
            const klInst = getEffectInstance(zhou, 'kuaiLe');
            const klPrev = (klInst && Array.isArray(klInst.stacks)) ? klInst.stacks : [];
            const kuaiLeDecision = canStackWith(STACK_RULES.STACK, klPrev);
            const klStacks = [...klPrev, { healPct: healLevels[0] }];
            if (klInst) updateEffectInstance(zhou, 'kuaiLe', { stacks: klStacks });
            else addEffectInstance(zhou, 'kuaiLe', { owner: '周芷若', label: '快乐', rounds: 0, stacks: klStacks });
            if (zhou.hp <= 0) { if (!zhou.state._deathTime) zhou.state._deathTime = Date.now(); }
            log.push({ factType: FACT_TYPES.XIN_HUN, data: { attackerName: unit.name, targetName: zhou.name, hpDeduct, healPct: healLevels[0], stackCount: kuaiLeDecision.stacks, zhouUid: zhou.uid, zhouHpAfter: zhou.hp } });
            if (isPendingDeath(zhou)) log.push({ factType: FACT_TYPES.XIN_HUN_DEATH, data: { unitName: zhou.name, uidD: zhou.uid } });
            const xfCount = ((getEffectInstance(unit, 'xingFenPenalty') || {}).count || 0) + 1;
            if (getEffectInstance(unit, 'xingFenPenalty')) updateEffectInstance(unit, 'xingFenPenalty', { count: xfCount });
            else addEffectInstance(unit, 'xingFenPenalty', { owner: unit.name, label: '性奋代价累计', count: xfCount, rounds: 0 });
            // 舔狗（2026-12-08）：性奋的生命上限代价反转为递增（第 1 次 +1、第 2 次 +2…，无上限）
            if (licker) {
                const gain = ((getEffectInstance(unit, 'xingFenPenalty') || {}).count || 0);
                const oldMaxHp = unit.maxHp;
                addMod(unit, 'maxHp', { source: '舔狗·性奋反转', value: gain, ttl: 'permanent', group: 'xingFenCost', op: 'add', kind: 'mechanic' });
                refreshMaxHp(unit, null, '舔狗·性奋反转');
                pushSkillAnnounce(log, unit, '舔狗',
                    `🐶 舔狗：性奋代价反转，生命上限 +${fmtNum(gain)}（${fmtNum(Math.floor(oldMaxHp))} → ${fmtNum(Math.floor(unit.maxHp))}）`,
                    { floatText: '🐶', floatUid: unit.uid });
                return;
            }
            // 首攻免扣（老板拍板）：本次减上限 = 累计攻击次数 − 1（第 1 次不扣、第 2 次 -1、第 3 次 -2…）
            const penalty = ((getEffectInstance(unit, 'xingFenPenalty') || {}).count || 0) - 1;
            if (penalty > 0 && unit.maxHp > 1) {
                const oldMaxHp = unit.maxHp;
                addMod(unit, 'maxHp', { source: '性奋代价', value: -penalty, ttl: 'permanent', group: 'xingFenCost', op: 'add' , kind: 'mechanic' });
                refreshMaxHp(unit, null, '性奋代价');
                log.push({ factType: FACT_TYPES.XING_FEN_COST, data: { unitName: unit.name, oldMaxHp, newMaxHp: Math.floor(unit.maxHp), penalty } });
            }
        });
    }
};

// 性奋额外攻击的出手体（命中后 / 本击被免疫后共用）：重新选敌打第二下
function xingFenExtraAttack(data, decl) {
    const { unit, allySide, enemySide, log } = data;
    if (!unit || unit.name !== decl.name || !hasHeroFlag(unit, 'isSongQingshu') || !unit.alive || unit.state._xingFenExtraAttacking) return;
    if (!canXingFenTrigger(unit)) return;
    consumeXingFen(unit);
    log.push({ factType: FACT_TYPES.XING_FEN_EXTRA_ATTACK, data: { unitName: unit.name, voiceCue: unit.name === '宋青书' ? { name: '宋青书', event: 'combo' } : null } });
    unit.state._xingFenExtraAttacking = true;
    processUnitAttack(unit, allySide, enemySide, log, data.A, data.B, data.state, null, null);
    unit.state._xingFenExtraAttacking = false;
}

// 机制④ 性奋：回合开始授予；命中后额外攻击；本击被免疫（妹妹飞天）同样算一次出手；未命中重试
export const xingFenHandler = {
    install({ eventBus, decl }) {
        const meta = MECHANIC_META[MECHANIC_TYPES.XING_FEN];
        subscribeSignal(eventBus, SIGNAL_TYPES[meta.signalKeys[0]], meta.priority[0], (data) => {
            // 空智偷学性奋会再装一份 handler（decl.stolenBy 标记）；该副本若也执行会与宋青书本体同回合双授予/双回复
            if (decl.stolenBy) return;
            applyXingFenGrant(data.B, data.log);
            tickKuaiLeHeal(data.A.concat(data.B), data.log, data.declarations);
        });
        subscribeSignal(eventBus, SIGNAL_TYPES[meta.signalKeys[1]], meta.priority[1], (data) => xingFenExtraAttack(data, decl));
        // 本击被免疫（AFTER_ATTACK_IMMUNE）也算一次出手：免疫分支不广播 AFTER_ATTACK，
        //   走专用信号让性奋额外攻击照发并重新选敌——第一下打妹妹飞天 → 第二下改打别人
        subscribeSignal(eventBus, SIGNAL_TYPES[meta.signalKeys[2]], meta.priority[2], (data) => xingFenExtraAttack(data, decl));
        subscribeSignal(eventBus, SIGNAL_TYPES[meta.signalKeys[3]], meta.priority[3], (data) => {
            const { unit, target } = data;
            if (!unit || unit.name !== decl.name || !hasHeroFlag(unit, 'isSongQingshu') || !unit.alive) return;
            if (!canXingFenTrigger(unit)) return;
            consumeXingFen(unit);
            // 改走 extraRequests：AFTER_MISS 期间同步 processUnitAttack 会让整段「重试攻击组」排到 MISS 之前；
            //   交给 core/209 在 MISS fact + 声明类 fact 落账之后统一执行，顺序才对。
            const sink = Array.isArray(data.deferredFacts) ? data.deferredFacts : (data.log || []);
            sink.push({ factType: FACT_TYPES.XING_FEN_RETRY, data: { unitName: unit.name } });
            // 目标：原目标还活着就再打同一个
            const tgtUid = (target && target.alive && !isPendingDeath(target)) ? target.uid : null;
            if (!data.extraRequests) data.extraRequests = [];
            data.extraRequests.push({
                unit,
                targetUid: tgtUid,
                reason: 'xingFenRetry',
                actedMode: 'allow',
                priority: 50
            });
        });
    }
};
