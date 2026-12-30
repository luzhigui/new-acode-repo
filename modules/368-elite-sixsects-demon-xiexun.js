import { getStateShield, setStateBaseAtk, setStateShield } from '../core/218-state-keys.js';
// modules/368-elite-sixsects-demon-xiexun.js — 魔化谢逊 handler，从 modules/342 拆出
// 预估字节数：约 18.2 KB（约 18700 字节）
// V1.4.2 | 2026-12-30 第十四批：小昭妹阵亡计数/热血计数/魔化谢逊禁休旗迁入 core/248 效果实例
// V1.4.1 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V1.4.0 | 2026-12-30 加回能速度（老板拍板「炎魔和魔化加一下回能速度」）：被攻击反轰额外回能从 5 提到 10
// V1.3.0 | 2026-12-29 奥义·魔化狂潮加 drainOk：满能补放 drain 里用全场队伍兜底释放（此前不认 drain，首次大招拖到 14.6 回合）
// V1.2.0 | 2026-12-28 魔化谢逊改身份职业「魔王」；新增专属奥义「奥义·魔化狂潮」（满能额外一发魔化齐射并续蓄）；
//          被攻击触发的反轰额外回复 5 点能量（回合开局/收尾固定轰不计）
// V1.1.0 | 2026-12-25 阶段 1.1：构造期 atk=0 改走 withStatWrite，不再手工开关 _allowStatWrite
// V1.0.0 | 2026-12-24 从 modules/342-elite-sixsects-san-du.js 拆出
import { setStunnedFlag } from '../core/218-state-keys.js';
export const VER = 'modules/368-elite-sixsects-demon-xiexun.js V1.4.2';

import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { isSummonUnit, markSummon } from '../core/232-unit-kind.js';
import { registerSettlementHook } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, FACT_TYPES, SKILL_CUE_KINDS, BUFF_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { addMod, applyStatChange, emitHpChange, getBattleRng, getStat, swapUnitPositions, refreshMaxHp, withStatWrite } from '../core/214-battle-shared.js';
import { CONFIG, requireBuffField, getGameData } from '../core/201-config-5v5.js';
import { computeBuffStats } from '../core/204-buff-system.js';
import { computeDodgeChance } from '../core/213-battle-attack-edge.js';
import { pushSkillAnnounce, applyRoleBonusMods, requireSkillParams } from './305-elite-helpers.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';
import { teamOf, teamOfDecl } from '../core/203-battle-utils.js';
import { syncSanDuFortifyConsts, sanDuNameSet, SAN_DU_KUCHAN_HEAL_RATE, DEMON_BURST_DMG, DEMON_SHOTS_PER_VOLLEY, DEMON_SHIELD_PCT } from './366-sixsects-san-du-shared.js';
import { registerEnergyUlt, grantEnergy } from './373-energy-ult.js';
import { hasEffectInstance, addEffectInstance, removeEffectInstance, getEffectInstance } from '../core/248-effect-instances.js';

const DEMON_COUNTER_ENERGY = 10;   // 被攻击触发反轰时额外回复能量（老板 2026-12-28 拍板 5 点；2026-12-30 拍板加回能速度 5→10）

function readDemonParams(decl) {
    let P = {};
    try {
        const gd = getGameData();
        const ch = gd && gd.characters && gd.characters['魔化谢逊'];
        const mech = ch && Array.isArray(ch.mechanics)
            ? ch.mechanics.find(m => m && m.type === MECHANIC_TYPES.DEMON_XIEXUN)
            : null;
        if (mech && mech.params) P = { ...mech.params };
    } catch (e) { /* 数据未就绪时回退内置常量 */ }
    if (decl && decl.params) P = { ...P, ...decl.params };
    return {
        burstDmg: P.burstDmg != null ? P.burstDmg : DEMON_BURST_DMG,
        shieldPct: P.shieldPct != null ? P.shieldPct : DEMON_SHIELD_PCT,
        shots: P.shotsPerVolley != null ? P.shotsPerVolley : DEMON_SHOTS_PER_VOLLEY
    };
}

function demonTargetPool(self, data, fallbackA, fallbackB) {
    if (!self || !self.alive) return [];
    const aSide = ((data && data.A) || fallbackA) || [];
    const bSide = ((data && data.B) || fallbackB) || [];
    return [...aSide, ...bSide].filter(u => u && u.alive && !isSummonUnit(u) && u.uid !== self.uid);
}

// 魔化真伤统一出口（V2.2.1 起可被闪避；自家人改为回血）——普通循环与能量奥义「魔化狂潮」共用
function demonStrike(self, p, data, fallbackA, fallbackB, title) {
    if (!self || !self.alive) return false;
    const aSide = ((data && data.A) || fallbackA) || [];
    const bSide = ((data && data.B) || fallbackB) || [];
    const pool = demonTargetPool(self, data, fallbackA, fallbackB);
    if (pool.length === 0) return false;
    const skillTitle = title || '魔化';
    const victim = pool[getBattleRng().nextInt(0, pool.length - 1)];
    // 自家人：改判回血，不回血判闪避
    if (victim.camp === self.camp) {
        const hpBefore = victim.hp;
        applyStatChange(victim, 'hp', p.burstDmg, self, '魔化·枯禅回血');
        emitHpChange(victim);
        const healed = Math.max(0, Math.round(victim.hp - hpBefore));
        pushSkillAnnounce(data && data.log, self, skillTitle,
            `💚 魔化谢逊反手一掌拍醒 ${victim.name}，回复 ${healed} 点生命`,
            {
                floatText: '💚', floatUid: victim.uid, tone: 'heal', needsSeparator: true,
                // 老板 2026-11-24 口径：回血不要火球，要「圣光/十字架」那种治疗演出
                cue: {
                    kind: SKILL_CUE_KINDS.DEMON_HEAL,
                    target: { uid: victim.uid, camp: victim.camp, pos: victim.pos }
                }
            });
        return true;
    }
    const vSide = victim.camp === CAMP_TYPES.ALLY ? aSide : bSide;
    const dodgeStats = computeBuffStats(victim, (vSide && vSide._activeBuffs) || [], vSide);
    const dodgeRate = computeDodgeChance(victim, self, dodgeStats);
    if (dodgeRate > 0 && getBattleRng().nextInt(1, 100) <= Math.round(dodgeRate * 100)) {
        pushSkillAnnounce(data && data.log, self, skillTitle,
            `💀 魔化谢逊扑向 ${victim.name}，被其身法闪开！`,
            { floatText: '闪避！', floatUid: victim.uid, needsSeparator: true });
        return true;
    }
    const hpBefore = victim.hp;
    applyStatChange(victim, 'hp', -p.burstDmg, self, '魔化·枯禅真伤', true, false);
    // 真伤不走攻击链，没有扣血广播 → 格子血条不刷新（老板 2026-11-26 报「轰了但血条像没变」）
    emitHpChange(victim);
    const lost = Math.max(0, Math.round(hpBefore - victim.hp));
    pushSkillAnnounce(data && data.log, self, skillTitle,
        `💀 魔化谢逊发狂，对 ${victim.name} 造成 ${lost} 点真实伤害（${Math.round(hpBefore)} → ${Math.max(0, Math.round(victim.hp))}）！`,
        {
            floatText: `💀-${lost}`, floatUid: victim.uid, needsSeparator: true, voiceCue: { name: '魔化谢逊', event: 'blast' },
            // 老板 2026-11-24 报「谢逊打伤害没有炎爆那种演出」：复用炎爆三段（凝球→飞行→爆开）
            cue: {
                kind: SKILL_CUE_KINDS.DEMON_BURST,
                slow: true,   // 老板 2026-11-25：开轰动画慢一点，看得清
                self: { uid: self.uid, camp: self.camp, pos: self.pos },
                target: { uid: victim.uid, camp: victim.camp, pos: victim.pos }
            }
        });
    return true;
}

function enterDemonCharge(self, data, silent) {
    addEffectInstance(self, 'demonCharged', { owner: self.name, label: '魔化蓄力', rounds: 0 });
    // 回合收尾补轰后的续蓄静默（老板 2026-11-29：收尾那下别再刷「蓄力待发」）；奥义续蓄同样静默
    if (silent) return;
    pushSkillAnnounce(data && data.log, self, '蓄力',
        '🔥 魔化谢逊魔气凝聚，蓄力待发…',
        { floatText: '🔥', floatUid: self.uid, needsSeparator: true });
}

// 魔化齐射：普通循环（开局/被攻击/回合收尾）与专属奥义共用同一出口，保持选目标/闪避/演出/战报一致
function fireDemonVolley(self, p, data, force, silentCharge, fallbackA, fallbackB, title) {
    if (!self || !self.alive) return false;
    if (!force && !hasEffectInstance(self, 'demonCharged')) return false;
    removeEffectInstance(self, 'demonCharged');
    let fired = false;
    for (let i = 0; i < p.shots; i++) {
        if (demonStrike(self, p, data, fallbackA, fallbackB, title)) fired = true;
    }
    // 每释放一次（轰人/给队友回血都算）叠 p.shieldPct 比例的最大生命护盾（content params.shieldPct）
    const shield = Math.floor(getStat(self, 'maxHp') * p.shieldPct);
    if (shield > 0) {
        setStateShield(self, (getStateShield(self) || 0) + shield);
        pushSkillAnnounce(data && data.log, self, title || '魔化',
            `🛡️ 魔化谢逊魔气护体，获得 ${shield} 点护盾（当前 ${Math.round(getStateShield(self))}）`,
            { floatText: '🛡️', floatUid: self.uid });
    }
    enterDemonCharge(self, data, silentCharge);   // 轰完立刻重新蓄力
    return fired;
}

// ── 魔化谢逊：被金刚伏魔圈锁死（第6关倒三角·枯禅轮回阵核心，V2.2.0） ──
// 锁 5 号位不动（攻 0，输出全走收尾真伤）；真伤按任务书口径可闪避（与炎爆一致），自家人改回血。
export const demonXiexunHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selves = (teamOfDecl(decl, A, B) || []).filter(u => u && u.alive && u.name === decl.name);
        if (selves.length === 0) return;
        // 同名多实例：三渡轮转钩子只装一份，每只魔化谢逊各自装开轰/蓄力钩子
        let trioRotateHookInstalled = false;
        for (const self of selves) {
        // 数值唯一来源：content characters['魔化谢逊'].mechanics[0].params（decl.params 可覆盖）
        const params = readDemonParams(decl);
        self.state._ctrlImmune = true;   // 免疫控制（同炎魔）
        withStatWrite(self, () => { self.atk = 0; }); // 不普攻：攻 0（含基础值），输出全走收尾真伤
        setStateBaseAtk(self, 0);
        if (!getEffectInstance(self, 'noRestMark')) addEffectInstance(self, 'noRestMark', { owner: self.name, label: '不显示休息标记', rounds: 0 });   // 格子不显示 😴 休息标记（老板 2026-11-24 报「谢逊职业 logo 是个晕」）
        const meta = MECHANIC_META[MECHANIC_TYPES.DEMON_XIEXUN];
        const fireVolley = (data, force, silentCharge) => fireDemonVolley(self, params, data, force, silentCharge, A, B);
        const enterCharge = (data, silent) => enterDemonCharge(self, data, silent);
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
                setStunnedFlag(self, true);
                removeEffectInstance(self, 'demonOpened');
                // 老板 2026-11-26：开局这一发不再挂在 ROUND_START——拒马/幼狮等召唤也发生在 ROUND_START，
                //   同一步里渲染会直接显示扣完血的结果（拒马 30 → 2，中间的 30 看不到）。
                //   改为本回合「第一个单位行动前」开轰（下方 BEFORE_ACTION_SELECT），此时召唤物已按初始血量渲染过。
            }
        });

        // 开局轰（比 ROUND_START 晚一步）：本回合第一个单位行动前轰一发 28，轰完续蓄；每回合只一次。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],
            handler: (data) => {
                if (!self.alive) return;
                if (hasEffectInstance(self, 'demonOpened')) return;
                addEffectInstance(self, 'demonOpened', { owner: self.name, label: '魔化开局轰已触发', rounds: 0 });
                fireVolley(data, true);
            }
        });

        // 被攻击：蓄力中就开轰（没蓄力就先蓄，正常流程下开局已蓄满，此分支只在极端时序出现）
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[2]],
            priority: meta.priority[2],
            handler: (data) => {
                if (!self.alive || !data || data.target !== self) return;
                const settlement = readAttackSettlement(data, '342 魔化谢逊');
                if (!(settlement.dmg > 0)) return;
                if (hasEffectInstance(self, 'demonCharged')) {
                    fireVolley(data);
                    // 被攻击触发的反轰额外回 5 能量（老板 2026-12-28 拍板；开局/收尾固定轰不计）
                    grantEnergy(self, DEMON_COUNTER_ENERGY, data);
                } else {
                    enterCharge(data);
                }
            }
        });
        // 回合收尾：蓄力中就开轰（轰完续蓄，下一回合开局即处于蓄力）
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[4]],
            priority: meta.priority[4],
            handler: (data) => { if (self.alive) fireVolley(data, true, true); }
        });

        // 枯禅轮回（老板 2026-11-26 口径）：三渡**每被攻击一次**就判定一次——
        //   把当前血量比例最低的那位换到 8 号位（本身已在 8 号位则不动、不播报）。
        //   不再用 70%/40% 血量阈值，也不再额外 1/3 对调；回血走「换入 8 号位当场回血（不限每回合次数）」。
        //   ！三渡免疫控制，swapUnitPositions 必须 friendlyPull:true 放行 core/214 的免控拦截（自家阵法轮转=友方拉）。
        if (!trioRotateHookInstalled) {
        trioRotateHookInstalled = true;
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[3]],
            priority: meta.priority[3],
            handler: (data) => {
                if (!data || !data.target) return;
                const settlement = readAttackSettlement(data, '342 枯禅轮回');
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
                //   原本会永远错过回血；改为换入当场回 40%（不限每回合次数）。
                healKuchan8(lowest, data.log);
            }
        });
        }
        // 8 号位回血唯一出口：换入 8 号位当场回 20% 最大生命（不限每回合次数，满血不刷行）
        function healKuchan8(u, log) {
            if (!u || !u.alive) return;
            const maxHp = getStat(u, 'maxHp');
            if (!(u.hp < maxHp)) return;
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
        }
    }
};

// 专属能量奥义（2026-12-28 老板拍板）：满 100 能量额外轰一发魔化齐射（与普通魔化一致：
// 随机全场非召唤单位，打敌人 18 真伤可闪、打自己人回 18 血、叠 6% 最大生命护盾），轰完立刻续蓄，
// 不影响原有开局/收尾/挨打反轰循环。
registerEnergyUlt({
    key: 'demonXiexun',
    name: '奥义·魔化狂潮',
    priority: 10,
    needsCtx: true,
    drainOk: true,
    match: (u) => !!(u && u.name === '魔化谢逊'),
    cast: (unit, ctx, api) => {
        if (!unit || !unit.alive) return false;
        const fallbackA = ctx && ctx.A;
        const fallbackB = ctx && ctx.B;
        const pool = demonTargetPool(unit, ctx, fallbackA, fallbackB);
        if (pool.length === 0) return false;
        const p = readDemonParams(null);
        api.announce('🌊 魔化狂潮：额外轰出一发魔化齐射，并立刻续蓄');
        if (!fireDemonVolley(unit, p, ctx, true, true, fallbackA, fallbackB, '魔化狂潮')) return false;
        addEffectInstance(unit, 'demonCharged', { owner: unit.name, label: '魔化蓄力', rounds: 0 });   // 轰完立刻续蓄（同普通循环）
        return true;
    }
});
