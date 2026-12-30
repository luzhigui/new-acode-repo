// modules/312-elite-sixsects-pangyuanqiao.js — 六大派精英「胖远桥」：莽撞 / 正义国字脸 / 年轻气盛
// 预估字节数：约 15.0 KB（15322 字节）
// V8.0.1 | 2026-12-30 合并：胖远桥失手标记迁效果实例 pangClumsyStrike（V7.0.3）与嘲讽迁统一层 targetFilters（V8.0.0）并存
// V7.0.3 | 2026-12-29 胖远桥失手标记与倍率（原 _clumsyHit/_clumsyMult）合并迁入效果实例 pangClumsyStrike（实例存在即失手）
// V7.0.2 | 2026-12-29 胖元桥癫联动改判读 crazyState 效果实例
// V7.0.1 | 2026-12-27 体检 #476：莽撞·挨打加攻的公告调用修实参——原把 `data.group` 当 log 传给 pushSkillAnnounce
//   （形参错位，group 对象没有 push ⇒ EventBus 监听器抛 TypeError 并吞掉后续 stealAtkFrom 偷攻），改为
//   pushGroupTailAnnounce(data.group, pang, … , undefined, data.log)：公告按「结果类」进本组组尾、偷攻恢复执行；
//   数值/触发条件/优先级零改。
// V7.0.0 | 2026-12-26 主梁 1：从 legacy registerElite 回合组件迁成 core/247 技能卡 pangYuanQiao.mangZhuang
//   （10 个触发器的 when/priority/handler 与旧 subscribeSignal 逐条等价；数值/公告/写入窗口零改动；
//    per-round pendingDecl 改存模块级 WeakMap<inst, decl>，不新增 state 字段）。
export const VER = 'modules/312-elite-sixsects-pangyuanqiao.js V8.0.1';
import { hasHeroFlag } from '../core/202-unit.js';
import { CONFIG, requireBuffField } from '../core/201-config-5v5.js';
import { addMod, getStat, getBattleRng, resolvePushOrStun, previewHeal } from '../core/214-battle-shared.js';
import { fmtHp, fmtNum } from '../infra/102-core-utils.js';
import { canBeTargeted, teamOf, hasBuff } from '../core/203-battle-utils.js';
import { isCCImmune } from '../core/218-state-keys.js';
import { buildTargetCandidates } from '../core/207-target-strategies.js';
import { EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, FACT_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { pushSkillAnnounce, pushGroupTailAnnounce, requireSkillParams } from './305-elite-helpers.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
import { hasEffectInstance, getEffectInstance, addEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';

// 胖远桥（六大派·武当·战士）：莽撞 / 正义国字脸 / 年轻气盛
// 三个技能全在本技能卡闭环：击退/眩晕复用 core/214 的公共 fact；出手声明走 SKILL_ANNOUNCE（出手帧落行），
//   其余日志走 group.data.entries。
const _pendingDecl = new WeakMap();   // inst → { kind:'clumsy', mult } | { kind:'face' } | null

// 专属海克斯「偷攻莽撞」：队伍挂 PANG_STEAL 时，每次被攻击（含溅射）反偷攻击者 stealAtk 点攻击力（最低 0）。
function stealAtkFrom(pang, A, B, atker, logRef, groupRef) {
    if (!atker || !atker.alive || atker === pang) return;
    const pangSide = teamOf(pang, A, B);
    if (!pangSide || !pangSide._activeBuffs || !hasBuff(pangSide._activeBuffs, BUFF_TYPES.PANG_STEAL)) return;
    const stealAtk = requireBuffField('pangSteal', 'stealAtk');
    const stolen = -Math.min(stealAtk, Math.max(0, getStat(atker, 'atk')));
    if (stolen >= 0) return;   // 攻击者已是 0 攻：无从偷起
    addMod(atker, 'atk', { source: '偷攻莽撞', value: stolen, ttl: 'permanent', group: 'pangSteal', op: 'add', kind: 'growth' });
    pushGroupTailAnnounce(groupRef, atker, '偷攻莽撞', `👊 偷攻莽撞：${pang.name} 反偷 ${atker.name} ${Math.abs(stolen)} 点攻击力`, undefined, logRef);
}

registerAbilityCard({
    id: 'pangYuanQiao.mangZhuang',
    owner: '胖远桥',
    label: '莽撞',
    triggers: [
        // 技能1 莽撞（被动）：每次被攻击后自身攻击 +atkPerHit，永久累计、无上限
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.PANG_RAGE,
            handler(ctx, data) {
                const pang = ctx.holder, A = ctx.A, B = ctx.B;
                if (data.target !== pang || !pang.alive) return;
                const rage = requireSkillParams('胖远桥', 'rageOnHit');
                addMod(pang, 'atk', { source: '莽撞', value: rage.atkPerHit, ttl: 'permanent', group: 'rageOnHit', op: 'add', kind: 'growth' });
                if (data.group && data.group.data) data.group.data.pangAtkGain = rage.atkPerHit;
                if (data.log) {
                    data.log.push({ factType: FACT_TYPES.RAGE_ON_HIT, data: { unitName: pang.name, atkDelta: rage.atkPerHit } });
                }
                pushGroupTailAnnounce(data.group, pang, '莽撞', `💢 莽撞：胖远桥挨了打，攻击+${rage.atkPerHit}（当前 ${Math.floor(getStat(pang, 'atk'))}）`, undefined, data.log);
                stealAtkFrom(pang, A, B, data.unit, data.log, data.group);
            }
        },
        // 技能1 补充：溅射（二次伤害）同样算「挨打」
        {
            when: SIGNAL_TYPES.SPLASH_DAMAGED,
            priority: 50,
            handler(ctx, data) {
                const pang = ctx.holder, A = ctx.A, B = ctx.B;
                if (data.unit !== pang || !pang.alive) return;
                if (!data.dmg || data.dmg <= 0) return;
                const rage = requireSkillParams('胖远桥', 'rageOnHit');
                addMod(pang, 'atk', { source: '莽撞', value: rage.atkPerHit, ttl: 'permanent', group: 'rageOnHit', op: 'add', kind: 'growth' });
                if (data.log) {
                    data.log.push({ factType: FACT_TYPES.RAGE_ON_HIT, data: { unitName: pang.name, atkDelta: rage.atkPerHit } });
                }
                pushSkillAnnounce(data.log, pang, '莽撞', `💢 莽撞：胖远桥吃了溅射，攻击+${rage.atkPerHit}（当前 ${Math.floor(getStat(pang, 'atk'))}）`);
                stealAtkFrom(pang, A, B, data.attacker, data.log, null);
                if (data.factData) {
                    data.factData.pangAtkUid = pang.uid;
                    data.factData.pangAtkGain = rage.atkPerHit;
                }
            }
        },
        // 技能2/3 二选一（每次攻击前掷一次，必触发其一）
        {
            when: SIGNAL_TYPES.BEFORE_SELECT_TARGET,
            priority: L.BEFORE_SELECT_TARGET.PANG_CLUMSY,
            handler(ctx, data) {
                const pang = ctx.holder;
                if (data.unit !== pang || !pang.alive) return;
                const face = requireSkillParams('胖远桥', 'righteousFace');
                const young = requireSkillParams('胖远桥', 'youngBlood');
                removeEffectInstance(pang, 'pangClumsyStrike');
                pang.state._tauntFired = false;
                _pendingDecl.set(ctx.inst, null);
                const cands = (data.validTargets || []).filter(t => t && t.alive && t !== pang);
                if (cands.length === 0) return;
                const rng = getBattleRng();
                const hpRatio = pang.maxHp > 0 ? pang.hp / pang.maxHp : 1;
                const f = CONFIG.PANG_CLUMSY_FORMULA;
                const threshold = Math.min(f.cap, f.base + (getStat(pang, 'atk') - f.atkRef) / f.atkDiv);
                const clumsyProb = Math.min(1, Math.max(0, (1 - hpRatio) / (1 - threshold)));
                const clumsyRoll = rng.next();
                if (clumsyRoll < clumsyProb) {
                    const steps = Math.round((young.dmgMultMax - young.dmgMultMin) / young.dmgMultStep) + 1;
                    const clumsyMultVal = Math.round((young.dmgMultMin + rng.nextInt(0, steps - 1) * young.dmgMultStep) * 10) / 10;
                    if (!hasEffectInstance(pang, 'crazyState')) {
                        const pool = buildTargetCandidates(pang, [data.enemySide], { rng });
                        if (pool.length === 0) return;
                        data.declaration.targetResult = pool[rng.nextInt(0, pool.length - 1)];
                    }
                    addEffectInstance(pang, 'pangClumsyStrike', { owner: pang.name, label: '年轻气盛失手', mult: clumsyMultVal, rounds: 0 });
                    _pendingDecl.set(ctx.inst, { kind: 'clumsy', mult: clumsyMultVal });
                    return;
                }
                const allEnemies = (data.enemySide || []).filter(t => t && t.alive && t !== pang);
                for (const foe of allEnemies) {
                    if (foe.camp !== pang.camp) foe.state._tauntedByPang = true;
                }
                addMod(pang, 'def', { source: '正义国字脸', value: face.defGain, ttl: 'permanent', group: 'righteousFace', op: 'add', kind: 'passive' });
                pang.state._tauntFired = true;
                _pendingDecl.set(ctx.inst, { kind: 'face' });
            }
        },
        // 出手声明落日志（选敌完成、命中/闪避判定之前）
        {
            when: SIGNAL_TYPES.AFTER_SELECT_TARGET,
            priority: L.AFTER_SELECT_TARGET.PANG_DECLARE,
            handler(ctx, data) {
                const pang = ctx.holder;
                if (data.unit !== pang) return;
                const face = requireSkillParams('胖远桥', 'righteousFace');
                const decl = _pendingDecl.get(ctx.inst);
                _pendingDecl.set(ctx.inst, null);
                if (!decl || !data.log) return;
                const note = decl.kind === 'clumsy'
                    ? `😵 年轻气盛：胖远桥一拳打歪，招呼到 ${data.target ? data.target.name : '?'} 身上（伤害×${decl.mult}）`
                    : `😤 正义国字脸：胖远桥横眉一喝，敌人本回合只能打他（自身防御+${fmtNum(face.defGain)}，当前 ${fmtNum(getStat(pang, 'def'))}）`;
                pushSkillAnnounce(data.log, pang, decl.kind === 'clumsy' ? '年轻气盛' : '正义国字脸', note, {
                    pangDefGain: decl.kind === 'face' ? face.defGain : 0,
                    needsSeparator: decl.kind === 'face',
                    voiceCue: decl.kind === 'clumsy'
                        ? { name: '胖远桥', event: 'young' }
                        : { name: '胖远桥', event: 'face' }
                });
            }
        },
        // 出手回血：每次出手命中后自身回血 face.healPerAttack
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: 60,
            handler(ctx, data) {
                const pang = ctx.holder;
                if (data.unit !== pang || !pang.alive) return;
                const face = requireSkillParams('胖远桥', 'righteousFace');
                const rawHeal = Math.min(face.healPerAttack, pang.maxHp - pang.hp);
                const healed = previewHeal(pang, rawHeal);
                if (healed <= 0) return;
                if (!data.declarations) data.declarations = [];
                data.declarations.push({
                    type: EFFECT_TYPES.HEAL, value: rawHeal, source: pang,
                    factType: FACT_TYPES.HEAL,
                    auditGroup: 'pangHitHeal', auditSource: '蓄力回复',
                    factData: { unitName: pang.name, heal: healed, healRaw: face.healPerAttack, hpBefore: fmtHp(pang.hp), hpAfter: fmtHp(pang.hp + healed), unitUid: pang.uid, maxHp: pang.maxHp, stacks: 1, icon: '💪', label: '攻击回血', mode: 'plusTrail', anchorVerb: '回复' }
                });
            }
        },
        // 年轻气盛：该次伤害 ×本击掷定的随机倍率
        {
            when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
            priority: L.BEFORE_DAMAGE_CALC.PANG_YOUNG_MULT,
            handler(ctx, data) {
                const pang = ctx.holder;
                if (data.unit !== pang || !hasEffectInstance(pang, 'pangClumsyStrike')) return;
                const young = requireSkillParams('胖远桥', 'youngBlood');
                data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: (getEffectInstance(pang, 'pangClumsyStrike') || {}).mult || young.dmgMultMin, source: pang, label: '年轻气盛' });
            }
        },
        // 年轻气盛：命中后击退（退无可退则眩晕）
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.PANG_CLUMSY_LOG,
            handler(ctx, data) {
                const pang = ctx.holder, A = ctx.A, B = ctx.B;
                if (data.unit !== pang || !hasEffectInstance(pang, 'pangClumsyStrike')) return;
                removeEffectInstance(pang, 'pangClumsyStrike');
                const tgt = data.target;
                if (!tgt || !tgt.alive) return;
                if (data.group && data.group.data) data.group.data.pangClumsy = true;
                resolvePushOrStun(tgt, teamOf(tgt, A, B), data.log, '😤 年轻气盛');
            }
        },
        // 正义国字脸的演出标记
        {
            when: SIGNAL_TYPES.AFTER_ATTACK,
            priority: L.AFTER_ATTACK.PANG_TAUNT,
            handler(ctx, data) {
                const pang = ctx.holder;
                if (data.unit !== pang || !pang.alive || !pang.state._tauntFired) return;
                const face = requireSkillParams('胖远桥', 'righteousFace');
                pang.state._tauntFired = false;
                if (data.group && data.group.data) {
                    data.group.data.pangTaunt = true;
                    data.group.data.pangDefGain = face.defGain;
                }
            }
        },
        // 嘲讽的强制执行 V8.0.0（2026-12-30 迁统一层）：从 BEFORE_SELECT_TARGET 钩子（写 targetResult）
        //   迁成声明式 targetFilters 候选池过滤器——与寒离飒强化嘲讽同层同执行（core/247 装卡统一注册 →
        //   core/257 统一执行）。行为变更：候选池收窄先于声明钩子 ⇒ 嘲讽压制 targetRule（宋青书等自带
        //   选敌规则的单位也会被拉来打胖远桥），两套嘲讽口径自此一致（老板拍板）。
        //   豁免规则原样搬运：霸体免疫 / 杨逍豁免 / 胖远桥阵亡或不可选中时放行默认选敌。
        //   施加与复位（_tauntedByPang 的挂/清）仍在下方 triggers 里，只换执行层。
        // 未命中 / 被闪避路径的复位点
        {
            when: SIGNAL_TYPES.AFTER_MISS,
            priority: L.AFTER_MISS.PANG_CLEAR,
            handler(ctx, data) {
                const pang = ctx.holder;
                if (data.unit === pang) removeEffectInstance(pang, 'pangClumsyStrike');
            }
        }
    ],
    targetFilters: [
        {
            id: 'pangTauntForce',
            fn(ctx, unit, candidates) {
                const pang = ctx.holder;
                if (!unit || !unit.state) return null;
                if (isCCImmune(unit)) return null;   // 霸体免疫嘲讽
                if (!unit.state._tauntedByPang) return null;
                if (hasHeroFlag(unit, 'isYangXiao')) return null;
                if (!pang.alive || !canBeTargeted(pang)) return null;
                const hit = (candidates || []).find(c => c && c.uid === pang.uid);
                return hit ? [hit] : null;           // 池里没他（极端情况）不干预，照默认打
            }
        }
    ]
});