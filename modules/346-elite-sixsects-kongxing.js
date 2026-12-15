// modules/346-elite-sixsects-kongxing.js — 空性·以武会友
// 定位：M100 六大派普通兵（战士）。每次命中：目标永久 +4攻+4防+10血上限，空性自己永久 +4攻+4防+10血上限。双方都无上限。
//   目标成长 group 'kongXingFoe'、自身成长 group 'kongXingSelf'，分开记账方便体检对照。
// V2.0.0 | 2026-11-30 重做：原擒拿眩晕方案作废，改为以武会友
// V2.1.0 | 2026-11-30 目标加 5 血上限；自己+随机队友各 +4攻+4防+10血上限；队友全灭时自己那份 ×2（孤军·双倍）
// V2.1.1 | 2026-12-01 技能播报去掉 line:false 让日志有「以武会友」行；抬血自己发 HEAL fact（label=以武会友），
//   不再被 core/209 auditSilentHeals 兜底成「🩹 静默回复+N」
// V2.1.2 | 2026-12-01 三行合并元素：每条 HEAL 带 customText 一行写全（名字+攻防+血上限+血量变化），删末尾汇总行
// V2.1.3 | 2026-12-02 目标加成 2/2/5 → 4/4/10，与自身同档（老板拍板）
// V2.2.0 | 2026-12-02 数值收口到 content skills.kongXingClaw.params（不再代码写死常量）
// V2.2.1 | 2026-12-07 以武会友正文补“回复N”：此前正文只有 +血上限 与血量区间，飘字却显示实际回血 N，玩家对不上号（转交块 1）。
// V2.3.0 | 2026-12-07 空性专属海克斯「金刚怒目」：命中后对目标相邻格每个敌人额外造成空性当前攻击 50% 真实伤害
export const VER = 'modules/346-elite-sixsects-kongxing.js V2.3.1';

import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, FACT_TYPES, BUFF_TYPES, DAMAGE_TYPES } from '../infra/106-battle-enums.js';
import { addMod, refreshMaxHp, getBattleRng, getStat, applyStatChange, emitHpChange } from '../core/214-battle-shared.js';
import { fmtHp, getAdjacentPositions } from '../infra/102-core-utils.js';
import { CONFIG } from '../core/201-config-5v5-test.js';
import { requireSkillParams, pushSkillAnnounce, pushFact } from './305-elite-helpers.js';

const KONG_XING_SKILL = 'kongXingClaw';

// 抬上限带来的血量提升必须自己发 HEAL fact（label 用技能名）。
//   不发的话 core/209 的 auditSilentHeals 会把它补成「🩹 静默回复+N」，玩家看不出这波血来自以武会友
//   （2026-12-01 老板报：空性技能日志只剩静默回复）。
const pushMaxHpHeal = (log, unit, hpBefore, atkGain, defGain, hpGain) => {
    if (!log || !unit) return;
    const healed = Math.round(Math.max(0, unit.hp - hpBefore));
    if (healed <= 0) return;
    pushFact(log, FACT_TYPES.HEAL, {
            unitName: unit.name, unitUid: unit.uid,
            heal: healed, hpBefore, hpAfter: unit.hp,
            maxHp: getStat(unit, 'maxHp'), stacks: 1,
            icon: '🐉', label: '以武会友', mode: 'plusTrail', anchorVerb: '回复',
            // 格子上只飘技能 logo（🐉），不飘回血数字：这是成长（攻/防/血上限），不是单纯回血（2026-12-14 老板口径）
            floatText: '🐉',
            // 一行写全（名字 + 攻防 + 血上限 + 血量变化）：走 render/410 的 customText 口子，
            //   避免「三条只有血量的行 + 一条汇总行」四行冗余（2026-12-01 老板报）
            customText: `🐉 以武会友：${unit.name} +${atkGain}攻 +${defGain}防 +${hpGain}血上限，回复${healed}（${fmtHp(hpBefore)}→${fmtHp(unit.hp)}）`
    });
};

export const kongXingClawHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;
        const P = requireSkillParams(decl.stolenFrom || decl.name, KONG_XING_SKILL);

        const meta = MECHANIC_META[MECHANIC_TYPES.KONG_XING_CLAW];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],
            handler: (data) => {
                if (!self.alive) return;
                if (data.unit !== self) return;
                const target = data.target;
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                if (!target || !target.alive) return;

                // 目标：+4攻 +4防 +10血上限（2026-12-02 老板拍板与自身同档）
                addMod(target, 'atk', { source: '以武会友', value: P.foeAtk, ttl: 'permanent', group: 'kongXingFoe', op: 'add' });
                addMod(target, 'def', { source: '以武会友', value: P.foeDef, ttl: 'permanent', group: 'kongXingFoe', op: 'add' });
                addMod(target, 'maxHp', { source: '以武会友', value: P.foeHp, ttl: 'permanent', group: 'kongXingFoe', op: 'add' });
                const foeHpBefore = target.hp;
                refreshMaxHp(target, null, '以武会友');
                pushMaxHpHeal(data.log, target, foeHpBefore, P.foeAtk, P.foeDef, P.foeHp);

                // 自己 + 随机一名存活队友：+4攻 +4防 +10血上限
                // 队友全死光（只剩自己）→ 自己那份翻倍：+8攻 +8防 +20血上限
                const myTeam = (selfTeam || []).filter(u => u && u.alive);
                const others = myTeam.filter(u => u.uid !== self.uid);
                const selfMul = others.length === 0 ? 2 : 1;
                const blessTargets = [self];
                if (others.length > 0) {
                    blessTargets.push(others[getBattleRng().nextInt(0, others.length - 1)]);
                }
                for (const t of blessTargets) {
                    const mul = (t.uid === self.uid) ? selfMul : 1;
                    addMod(t, 'atk', { source: '以武会友', value: P.selfAtk * mul, ttl: 'permanent', group: 'kongXingSelf', op: 'add' });
                    addMod(t, 'def', { source: '以武会友', value: P.selfDef * mul, ttl: 'permanent', group: 'kongXingSelf', op: 'add' });
                    addMod(t, 'maxHp', { source: '以武会友', value: P.selfHp * mul, ttl: 'permanent', group: 'kongXingSelf', op: 'add' });
                    const hpBefore = t.hp;
                    refreshMaxHp(t, null, '以武会友');
                    pushMaxHpHeal(data.log, t, hpBefore, P.selfAtk * mul, P.selfDef * mul, P.selfHp * mul);
                }

                // 汇总行已删（2026-12-01）：三条 HEAL 各自 customText 已写全名字/攻防/血量，不再重复一条
            }
        });

        // ── 金刚怒目（空性专属海克斯，2026-12-07）──
        //   命中后对「目标相邻格」的每个敌人额外造成 空性当前攻击 × splashRatio 真实伤害。
        //   优先级 29（以武会友 27 之后、SHIELD_DEFEND 30 之前）；相邻格统一走 infra/102 getAdjacentPositions。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],
            handler: (data) => {
                if (!self.alive) return;
                if (data.unit !== self) return;
                const target = data.target;
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                if (!target) return;
                if (!((selfTeam._activeBuffs || []).some(b => b && b.key === BUFF_TYPES.KONG_XING_FURY))) return;
                const cfg = CONFIG.BUFFS[BUFF_TYPES.KONG_XING_FURY] || {};
                const ratio = cfg.splashRatio;
                if (!(ratio > 0)) throw new Error('content 缺 buffs.kongXingFury.splashRatio（空性·金刚怒目）');
                const dmg = Math.floor(getStat(self, 'atk') * ratio);
                if (dmg <= 0) return;
                const adj = getAdjacentPositions(target.pos);
                const foeTeam = decl.camp === CAMP_TYPES.ALLY ? B : A;
                const hitNames = [];
                for (const u of foeTeam) {
                    if (!u || !u.alive || !adj.includes(u.pos)) continue;
                    applyStatChange(u, 'hp', -dmg, self, '金刚怒目', true, true, false, false, DAMAGE_TYPES.TRUE);
                    emitHpChange(u);
                    hitNames.push(u.name);
                }
                if (hitNames.length > 0 && data.log) {
                    pushSkillAnnounce(data.log, self, '金刚怒目', `👁️ 金刚怒目：波及 ${hitNames.join('、')}，各 ${dmg} 点真实伤害`, { floatText: '👁️', floatUid: self.uid });
                }
            }
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.KONG_XING_CLAW, kongXingClawHandler);
