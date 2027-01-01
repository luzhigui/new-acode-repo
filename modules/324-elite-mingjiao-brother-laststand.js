import { getStatePermanentBuffs, isStateLinkAttack, setStatePermanentBuffs } from '../core/218-state-keys.js';
// modules/324-elite-mingjiao-brother-laststand.js — 小昭·妹永久背水一战（专属组件）
// 预估字节数：约 10.8 KB（11030 字节）
import { isActed, isPendingDeath } from '../core/218-state-keys.js';
export const VER = 'modules/324-elite-mingjiao-brother-laststand.js V1.4.11';
// V1.4.11 | 2027-01-01 第十六批：飞天剩余次数/精通列表改读 spiderRemaining / xiaoSpiderLedger 效果实例
// V1.4.10 | 2027-01-01 P0 第三批：背水后团队海克斯豁免改由本模块向 219 注册
// V1.4.9 | 2026-12-30 第十五批：测试锁角色旗/账本迁入 core/248 效果实例并同步测试读数
// V1.4.8 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.4.7 | 2026-12-29 妹背水成长次数（原 _brotherLastStandGrowN）迁入效果实例 brotherLastStandGrow.n
// V1.4.6 | 2026-12-29 妹背水已触发锁（原 _brotherLastStandTriggered）迁入效果实例 brotherLastStandUsed
import { hasHeroFlag } from '../core/202-unit.js';
import { isXiaoZhaoBrotherUnit } from '../core/232-unit-kind.js';

import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { CONFIG, getSkillParams, requireBuffField } from '../core/201-config-5v5.js';
import { getRoleBonus } from '../core/202-unit.js';
import { addMod, getStat, getBattleRng, refreshMaxHp, applyStatChange, emitEvent } from '../core/214-battle-shared.js';
import { registerSettlementHook, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { registerRoundHook } from '../core/208-registry-elite.js';
import { masterAllRoles } from './302-elite-skills.js';
import { getSpiderRemaining, getXiaoSpiderLedger } from './380-xiaozhao-brother-helpers.js';
import { SIGNAL_TYPES, FACT_TYPES, BUFF_TYPES, ROLE_TYPES, UNIT_EVENT_TYPES, STATE_CHANGE_TYPES } from '../infra/106-battle-enums.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { pushSkillAnnounce, pushInfo, findAlive, emitHpChange } from './305-elite-helpers.js';
import { hasEffectInstance, addEffectInstance, getEffectInstance } from '../core/248-effect-instances.js';
import { registerTeamHexExcludedProvider } from '../core/219-mechanic-registry.js';

function findBrother(A) {
    return findAlive(A || [], u => !!hasHeroFlag(u, 'isXiaoZhaoBrother'));
}

function triggerBrotherLastStand(brother, A, B, log) {
    if (hasEffectInstance(brother, 'brotherLastStandUsed')) return;
    addEffectInstance(brother, 'brotherLastStandUsed', { owner: brother.name, label: '绝地反击已触发', triggered: true, rounds: 0 });
    emitHpChange(brother, { _effects: brother.state._effects });

    const cfg = CONFIG.BUFFS.lastStand;
    addMod(brother, 'atk', { source: '背水一战·妹', value: cfg.atkBonus, ttl: 'permanent', group: 'brotherLastStand', op: 'mul', kind: 'passive' });
    addMod(brother, 'def', { source: '背水一战·妹', value: -requireBuffField('lastStand', 'defPenalty'), ttl: 'permanent', group: 'brotherLastStand', op: 'mul' , kind: 'passive' });
    addEffectInstance(brother, 'lastStand', { owner: brother.name, label: '背水一战', triggered: false, takenMul: requireBuffField('lastStand', 'takenDmgMul'), leechRatio: 0, rounds: 0 });
    addEffectInstance(brother, 'brotherLastStandLeech', { owner: brother.name, label: '背水·吸血 80%', ratio: 0.8, rounds: 0 });

    brother.role = ROLE_TYPES.WARRIOR;
    const warriorBonus = getRoleBonus(ROLE_TYPES.WARRIOR);
    addMod(brother, 'atk', { source: '背水·精通转战士', value: warriorBonus.atk, ttl: 'permanent', group: 'brotherLastStandWarrior', op: 'add' , kind: 'passive' });
    addMod(brother, 'def', { source: '背水·精通转战士', value: warriorBonus.def, ttl: 'permanent', group: 'brotherLastStandWarrior', op: 'add' , kind: 'passive' });
    addMod(brother, 'maxHp', { source: '背水·精通转战士', value: warriorBonus.maxHp, ttl: 'permanent', group: 'brotherLastStandWarrior', op: 'add' , kind: 'passive' });
    refreshMaxHp(brother, null, '背水·精通转战士');
    emitHpChange(brother, { role: ROLE_TYPES.WARRIOR });
    emitStateChange(brother, STATE_CHANGE_TYPES.ROLE_CHANGED, { newRole: ROLE_TYPES.WARRIOR }, log);

    addEffectInstance(brother, 'noFlyNoEgg', { owner: brother.name, label: '背水后禁飞天禁变卵', rounds: 0 });

    // 突袭改版（2026-11-10 老板拍板）：
    //   ①未精通职业全部立即白拿首穿精通加成、精通层数封顶
    //   ②账本里已继承的永久海克斯逐张折算成突袭次数，随后全部丢弃只留背水；此后永不继承（302 addPermanentBuff 门控）
    const masteredLayers = masterAllRoles(brother, log);
    const book = getStatePermanentBuffs(brother) || [];
    const inheritedCount = book.filter(b => b.key !== BUFF_TYPES.LAST_STAND).length;
    if (inheritedCount > 0) setStatePermanentBuffs(brother, book.filter(b => b.key === BUFF_TYPES.LAST_STAND));

    // 蛛袭次数 = 剩余飞天次数 + 已继承永久海克斯数（剩几次就随机打几次，可重复同一目标）
    const spiderRemain = getSpiderRemaining(brother, 0);
    const strikeCount = spiderRemain + inheritedCount;
    if (strikeCount > 0) {
        const params = getSkillParams('小昭', 'spiderStrike');
        if (!params) throw new Error('缺技能参数: 小昭.spiderStrike');
        const extraDmgMap = params.extraDmgMap;
        const masteryCount = getXiaoSpiderLedger(brother).masteredRoles.length;
        const extraDmg = extraDmgMap[Math.min(masteryCount, Object.keys(extraDmgMap).length - 1)] || 0;
        const rng = getBattleRng();
        for (let i = 0; i < strikeCount; i++) {
            const enemies = (B || []).filter(u => u.alive);
            if (enemies.length === 0) break;
            const target = enemies[rng.nextInt(0, enemies.length - 1)];
            const atk = getStat(brother, 'atk');
            const def = getStat(target, 'def');
            const penetrationDmg = Math.floor(atk * (atk / (atk + def)) * 0.5);
            const totalDmg = penetrationDmg + extraDmg;
            applyStatChange(target, 'hp', -totalDmg, brother, '蛛袭（背水触发）');
            if (log) {
                log.push({
                    factType: FACT_TYPES.SPIDER_STRIKE,
                    data: {
                        unitName: brother.name,
                        targetName: target.name,
                        penetrationDmg,
                        extraDmg,
                        totalDmg,
                        isDead: target.hp <= 0,
                        unitUid: brother.uid,
                        targetUid: target.uid
                    }
                });
            }
        }
    }

    if (log) {
        pushSkillAnnounce(log, brother, '背水一战·妹',
            `🩸 妹背水触发·突袭：精通转战士+精通拉满(+${masteredLayers}层)+蛛袭×${strikeCount}（飞天${spiderRemain}+永久海克斯折算${inheritedCount}）+ 攻+${Math.round(cfg.atkBonus * 100)}%/防-${Math.round(requireBuffField('lastStand', 'defPenalty') * 100)}%/承伤+${Math.round((requireBuffField('lastStand', 'takenDmgMul') - 1) * 100)}%/吸血80%/禁飞天禁变卵${inheritedCount > 0 ? '，已丢弃继承永久海克斯' : ''}`,
            { floatText: '🩸背水！', floatUid: brother.uid });
    }
}

// 触发门与三钩：V1.2.1 重大修复——core/210 每回合 eventBus.clearAll() 清光顶层注册（302:319 同款教训），
//   V1.1.0 顶层 registerSettlementHook = 第一回合 installRoundMechanics 后三钩全灭，
//   妹背水自上线起从未真正触发过（老板 bug 模式实测实锤）。改 registerRoundHook 每回合重挂。
// 触发口径对齐 323 全家：团队背水在场 OR 妹账本有背水，任一即触发（每局一次）。
function onRoundStartGate(data) {
    const A = data.A, B = data.B, log = data.log;
    if (!A || !B) return;
    const brother = findBrother(A);
    if (!brother || hasEffectInstance(brother, 'brotherLastStandUsed')) return;
    const teamHas = (A._activeBuffs || []).some(b => b.key === BUFF_TYPES.LAST_STAND);
    const bookHas = (getStatePermanentBuffs(brother) || []).some(b => b.key === BUFF_TYPES.LAST_STAND);
    if (!teamHas && !bookHas) return;
    triggerBrotherLastStand(brother, A, B, log);
}

function onRoundStartGrow(data) {
    const A = data.A;
    if (!A) return;
    const brother = findBrother(A);
    if (!brother || !hasEffectInstance(brother, 'brotherLastStandUsed')) return;
    const warriorBonus = getRoleBonus(ROLE_TYPES.WARRIOR);
    addMod(brother, 'atk', { source: '背水·战士成长', value: warriorBonus.atk, ttl: 'permanent', group: 'brotherLastStandWarriorGrow', op: 'add' , kind: 'growth' });
    addMod(brother, 'def', { source: '背水·战士成长', value: warriorBonus.def, ttl: 'permanent', group: 'brotherLastStandWarriorGrow', op: 'add' , kind: 'growth' });
    addMod(brother, 'maxHp', { source: '背水·战士成长', value: warriorBonus.maxHp, ttl: 'permanent', group: 'brotherLastStandWarriorGrow', op: 'add' , kind: 'growth' });
    refreshMaxHp(brother, null, '背水·战士成长');
    // 系统提示 + 头顶 ⚔️ logo 飘字（2026-11-10 老板要求：苦练的力量飘刀剑）：每次成长都可见，带累计次数
    const growN = (((getEffectInstance(brother, 'brotherLastStandGrow') || {}).n) || 0) + 1;
    addEffectInstance(brother, 'brotherLastStandGrow', { owner: brother.name, label: '背水成长次数', n: growN, rounds: 0 });
    if (data.log) {
        pushSkillAnnounce(data.log, brother, '背水·战士成长',
            `⚔️ 妹背水·战士成长第${growN}次：攻+${warriorBonus.atk} 防+${warriorBonus.def} 血上限+${warriorBonus.maxHp}`,
            { floatText: '⚔️', floatUid: brother.uid });
    }
}

// V1.4.0 互斥掷骰（老板拍板 2026-11-11 方案A）：每次攻击结算后掷硬币——
//   50% 连击一刀（走 core/209 额外出手通道，同反击/随动管；reason brotherLastStrike 在 LINK_REASONS 内，
//   执行期引擎自动置 _isLinkAttack，本钩子开头即挡 → 连击那一刀绝不再掷=不会连锁）；
//   50% 吸血 80%（原档位不变）。门：_brotherLastStandLeech 只有背水触发才设值。
function onDamageLeech(data) {
    const unit = data.unit;
    if (!unit || !isXiaoZhaoBrotherUnit(unit)) return;
    const leechRatio = (getEffectInstance(unit, 'brotherLastStandLeech') || {}).ratio;
    // 阶段三（2026-12-21）：数值改读统一结算事实 payload.settlement（core/209 挂载）；阶段四统一经 core/225 入口
    const settlement = readAttackSettlement(data, '324 onDamageLeech');
    const dmg = settlement.dmg;
    if (!leechRatio || !dmg || dmg <= 0) return;
    // 连击那一刀不再掷（引擎连招守卫：LINK 类额外出手执行期置位、结束即清）
    if (isStateLinkAttack(unit)) return;
    if (getBattleRng().nextInt(1, 100) <= 50) {
        if (!data.extraRequests) data.extraRequests = [];
        data.extraRequests.push({
            unit,
            // 同 323 双击口径：原目标死了/待死/是队友（惑心误伤等）→ null 走正常选敌重挑
            targetUid: (data.target && data.target.alive && !isPendingDeath(data.target) && data.target.camp !== unit.camp) ? data.target.uid : null,
            reason: 'brotherLastStrike',
            actedMode: 'restore',
            actedSnapshot: isActed(unit),
            priority: 30
        });
        pushInfo(data, `<span class="gold">⚡ 妹背水连击！${unit.name} 追加一刀</span>`);
        return;
    }
    const rawLeech = Math.floor(dmg * leechRatio);
    if (rawLeech <= 0) return;
    if (!data.declarations) data.declarations = [];
    // 声明必须带 factType/factData（对照 204 嗜血同款）：否则 209 落账成无文本 info 行=战报里看不见回血
    data.declarations.push({ type: EFFECT_TYPES.LEECH, value: rawLeech, source: unit, factType: FACT_TYPES.BLOOD_THIRST_LEECH, auditGroup: 'bloodthirstLeech', auditSource: '背水·吸血', factData: { unitName: unit.name, leechVal: rawLeech, isBrother: true, unitUid: unit.uid } });
}

function installBrotherLastStandHooks() {
    registerSettlementHook({ when: SIGNAL_TYPES.ON_ROUND_START, priority: 10, handler: onRoundStartGate });
    registerSettlementHook({ when: SIGNAL_TYPES.ON_ROUND_START, priority: 55, handler: onRoundStartGrow });
    registerSettlementHook({ when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, priority: L.AFTER_DAMAGE_APPLIED.LEECH, handler: onDamageLeech });
}
registerRoundHook(installBrotherLastStandHooks);

// P0 第三批：妹背水后不吃团队海克斯的豁免判定由本模块向 219 注册，core/246 不点名具体效果实例
registerTeamHexExcludedProvider('brotherLastStandHexExclusion', (u) => hasEffectInstance(u, 'brotherLastStandUsed'));