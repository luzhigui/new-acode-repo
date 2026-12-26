// modules/312-elite-sixsects-pangyuanqiao.js — 六大派精英「胖远桥」：莽撞 / 正义国字脸 / 年轻气盛
// 预估字节数：约 19.7 KB（20153 字节）
export const VER = 'modules/312-elite-sixsects-pangyuanqiao.js V6.29.21';
import { hasHeroFlag } from '../core/202-unit.js';
import { subscribeSignal } from '../infra/101-event-bus.js';
import { CONFIG, requireBuffField } from '../core/201-config-5v5.js';
import { getGameData } from '../core/201-config-5v5.js';
import { addMod, getStat, getBattleRng, resolvePushOrStun, previewHeal } from '../core/214-battle-shared.js';
import { fmtHp, fmtNum } from '../infra/102-core-utils.js';
import { canBeTargeted, teamOf } from '../core/203-battle-utils.js';
import { isCCImmune } from '../core/218-state-keys.js';
import { buildTargetCandidates } from '../core/207-target-strategies.js';
import { EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, FACT_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { BUFF_TYPES } from '../infra/106-battle-enums.js';
import { hasBuff } from '../core/203-battle-utils.js';   // hasBuff 真身在 203（204 只 import 不导出）
import { pushSkillAnnounce, pushGroupTailAnnounce, findAlive, requireSkillParams } from './305-elite-helpers.js';
// 胖远桥（六大派·武当·战士）：莽撞 / 正义国字脸 / 年轻气盛
// 新增；改版：嘲讽与打歪合并为「每次攻击前二选一」——
//   血越高越容易发动正义国字脸（全体敌人本回合后续只能打他，且自身防御永久+40、无上限叠加），
//   攻越高越容易发动年轻气盛（随机目标 ×2.0 + 击退，退无可退则眩晕）。
// 第三关与宋青书每局随机二选一（content 的 encounters.squadVariants["3"]）。
// 三个技能全在本组件闭环：击退/眩晕复用 core/214 的公共 fact；出手声明走 SKILL_ANNOUNCE（出手帧落行），其余日志走 group.data.entries。
export function createPangYuanQiaoComponent() {
    return {
        name: '胖远桥',
        register(eventBus, A, B, log) {
            // 专属海克斯「偷攻莽撞」（2026-12-07 老板拍板）：队伍挂 PANG_STEAL 时，每次被攻击（含溅射）
            //   反偷攻击者 stealAtk 点攻击力（最低 0）。抽公共函数防两条路径口径分叉。
            const stealAtkFrom = (atker, logRef, groupRef) => {
                if (!atker || !atker.alive || atker === pang) return;
                const pangSide = teamOf(pang, A, B);
                if (!pangSide || !pangSide._activeBuffs || !hasBuff(pangSide._activeBuffs, BUFF_TYPES.PANG_STEAL)) return;
                const stealAtk = requireBuffField('pangSteal', 'stealAtk');
                const stolen = -Math.min(stealAtk, Math.max(0, getStat(atker, 'atk')));
                if (stolen >= 0) return;   // 攻击者已是 0 攻：无从偷起
                addMod(atker, 'atk', { source: '偷攻莽撞', value: stolen, ttl: 'permanent', group: 'pangSteal', op: 'add' , kind: 'growth' });
                pushGroupTailAnnounce(groupRef, atker, '偷攻莽撞', `👊 偷攻莽撞：${pang.name} 反偷 ${atker.name} ${Math.abs(stolen)} 点攻击力`, undefined, logRef);
            };
            // 不写死阵营：core/210 固定传（A=明教 / B=六大派），这里按身份标记在两侧找，
            // 胖远桥将来换边也照样生效
            const pang = findAlive([A, B], u => !!u.isPangYuanQiao);
            if (!pang) return;

            const rage = requireSkillParams('胖远桥', 'rageOnHit');
            const face = requireSkillParams('胖远桥', 'righteousFace');
            const young = requireSkillParams('胖远桥', 'youngBlood');

            // 出手声明暂存：PANG_CLUMSY 掷完骰写入，AFTER_SELECT_TARGET（选敌完成·出手前）落日志后清空。
            //   存结构化结果（kind + 数值），目标名在落日志时用信号里的 data.target 现取，
            //   避免掷骰时声明的目标被后续选敌处理器（嘲讽强制/幻影等）改写后名字对不上。
            let pendingDecl = null;

            // 技能1 莽撞（被动）：每次被攻击后自身攻击 +atkPerHit，永久累计、无上限
            subscribeSignal(eventBus, SIGNAL_TYPES.HIT_CONFIRMED, L.HIT_CONFIRMED.PANG_RAGE, (data) => {
                if (data.target !== pang || !pang.alive) return;
                // 护罩挡下仍触发（dmg=0 但打中成立），见 19 号文档 §4.2
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                addMod(pang, 'atk', { source: '莽撞', value: rage.atkPerHit, ttl: 'permanent', group: 'rageOnHit', op: 'add' , kind: 'growth' });
                // 飘字：加攻量随本击 fact 走一格（此前只有金色战报行、头顶零飘字）。
                //   group.data === 本击 ATTACK fact 的 data（core/212 buildAttackGroup 同一对象），render/416 据此产
                //   STAT_CHANGE(atk) → render/420 发 ATK_BUFF_FLOAT → fx/601 在胖远桥头顶飘「⚔+N」。
                if (data.group && data.group.data) data.group.data.pangAtkGain = rage.atkPerHit;
                // 数值声明 fact：发实际 addMod 的带符号值，供体检对照器按 group='rageOnHit' 隔离比对
                if (data.log) {
                    data.log.push({
                        factType: FACT_TYPES.RAGE_ON_HIT,
                        data: { unitName: pang.name, atkDelta: rage.atkPerHit }
                    });
                }
                pushGroupTailAnnounce(data.group, pang, '莽撞', `💢 莽撞：胖远桥挨了打，攻击+${rage.atkPerHit}（当前 ${Math.floor(getStat(pang, 'atk'))}）`, undefined, data.log);
                stealAtkFrom(data.unit, data.log, data.group);   // 主路径：data.unit=攻击者（209:651 载荷）
            });

            // 技能1 补充：流星赶月/乘风突袭的溅射（二次伤害）同样算「挨打」，与主目标口径一致。
            //   AFTER_DAMAGE_APPLIED 只发主目标，溅射由 core/217 的 SPLASH handler 走 SPLASH_DAMAGED 窄信号。
            subscribeSignal(eventBus, SIGNAL_TYPES.SPLASH_DAMAGED, 50, (data) => {
                if (data.unit !== pang || !pang.alive) return;
                if (!data.dmg || data.dmg <= 0) return;
                addMod(pang, 'atk', { source: '莽撞', value: rage.atkPerHit, ttl: 'permanent', group: 'rageOnHit', op: 'add' , kind: 'growth' });
                // 数值声明 fact：与主路径同口径，供对照器按 group='rageOnHit' 比对
                if (data.log) {
                    data.log.push({
                        factType: FACT_TYPES.RAGE_ON_HIT,
                        data: { unitName: pang.name, atkDelta: rage.atkPerHit }
                    });
                }
                // 谁的日志归谁：溅射莽撞台词不再挂攻击者组内的溅射 fact 行尾，改独立播报行
                pushSkillAnnounce(data.log, pang, '莽撞', `💢 莽撞：胖远桥吃了溅射，攻击+${rage.atkPerHit}（当前 ${Math.floor(getStat(pang, 'atk'))}）`);
                stealAtkFrom(data.attacker, data.log, null);   // 溅射路径：data.attacker=攻击者（217:334 载荷）
                // 飘字通道不动：溅射 fact 仍在攻击者组 entries 里，render/416 扫到按 uid/加攻量飘「⚔+N」
                if (data.factData) {
                    data.factData.pangAtkUid = pang.uid;
                    data.factData.pangAtkGain = rage.atkPerHit;
                }
            });

            // 技能2/3 二选一（每次攻击前掷一次，必触发其一）：
            //   T = 0.10 + (atk - 30)/200      —— 打歪阈值，攻击越高 T 越大
            //   p_打歪 = clamp((1 - 血量比) / (1 - T), 0, 1)，p_嘲讽 = 1 - p_打歪
            //   满血 → 必嘲讽；血量 ≤ T → 必打歪
            subscribeSignal(eventBus, SIGNAL_TYPES.BEFORE_SELECT_TARGET, L.BEFORE_SELECT_TARGET.PANG_CLUMSY, (data) => {
                if (data.unit !== pang || !pang.alive) return;
                pang.state._clumsyHit = false;
                pang.state._tauntFired = false;
                pendingDecl = null;
                const cands = (data.validTargets || []).filter(t => t && t.alive && t !== pang);
                if (cands.length === 0) return;
                const rng = getBattleRng();
                const hpRatio = pang.maxHp > 0 ? pang.hp / pang.maxHp : 1;
                // 阈值公式系数走 CONFIG.PANG_CLUMSY_FORMULA（参数体系收敛批 2）
                const f = CONFIG.PANG_CLUMSY_FORMULA;
                const threshold = Math.min(f.cap, f.base + (getStat(pang, 'atk') - f.atkRef) / f.atkDiv);
                const clumsyProb = Math.min(1, Math.max(0, (1 - hpRatio) / (1 - threshold)));
                // 癫发作（modules/333 已随机选好目标，含己方队友）：骰子照常消耗（同种子 RNG 序不变），
                //   但「年轻气盛」的落点不再覆盖癫已选中的目标，否则会把癫挑中的队友又改回敌人。
                //   V6.29.9：旧版在掷骰后整段 return，把两个技能一起吞掉（胖远桥癫了等于没技能，
                //   实机只有破防/波动/计算）——现在只跳过「改落点」，技能本身（×倍率+击退 / 嘲讽+加防）照常生效。
                const clumsyRoll = rng.next();
                if (clumsyRoll < clumsyProb) {
                    // 年轻气盛（打歪）：随机挑一名敌人，×随机倍率（老板拍板：固定 2.0 改
                    //   dmgMultMin~dmgMultMax 波动、步长 dmgMultStep，本击定值存 _clumsyMult）并附带击退/眩晕
                    const steps = Math.round((young.dmgMultMax - young.dmgMultMin) / young.dmgMultStep) + 1;
                    pang.state._clumsyMult = Math.round((young.dmgMultMin + rng.nextInt(0, steps - 1) * young.dmgMultStep) * 10) / 10;
                    // 打歪落点池走 core/207 公共出口（含引擎过滤器）；被隐身剔空时不挑人，交下游声明层
                    //   癫发作时不改落点（保留 modules/333 随机选中的目标，含队友）
                    if (!pang.state._isCrazy) {
                        const pool = buildTargetCandidates(pang, [data.enemySide], { rng });
                        if (pool.length === 0) return;
                        data.declaration.targetResult = pool[rng.nextInt(0, pool.length - 1)];
                    }
                    pang.state._clumsyHit = true;
                    pendingDecl = { kind: 'clumsy', mult: pang.state._clumsyMult };
                    return;
                }
                // 正义国字脸（嘲讽）：全体敌人本回合后续只能打胖远桥（标记回合级，不消耗），
                //   同时自身防御永久 +defGain。
                // 修复：标记必须遍历全场存活敌人（data.enemySide），不能只遍历当前目标池 cands——
                //   core/212 V1.0.18 起近战候选池被「近战打前排=硬规则」裁成只剩前排，不在池里的
                //   后排敌人（如明教弟子3）会漏掉嘲讽标记，后续行动时无视嘲讽去打别人。
                //   癫时 modules/333 已含队友的目标在 cands，此处只标记敌方阵营，队友不受嘲讽。
                const allEnemies = (data.enemySide || []).filter(t => t && t.alive && t !== pang);
                for (const foe of allEnemies) {
                    if (foe.camp !== pang.camp) foe.state._tauntedByPang = true;
                }
                addMod(pang, 'def', { source: '正义国字脸', value: face.defGain, ttl: 'permanent', group: 'righteousFace', op: 'add' , kind: 'passive' });
                pang.state._tauntFired = true;
                pendingDecl = { kind: 'face' };
            });

            // 出手声明落日志：core/209 在选敌完成、命中/闪避判定之前广播本信号，
            //   因此被闪避反击时声明行仍在 DODGE 行之前（此前声明挂 AFTER_ATTACK/AFTER_DAMAGE_APPLIED，被闪时两条都不发）。
            //   走 SKILL_ANNOUNCE（契约五字段齐），只落战报行不飘字；演出仍由 pangTaunt/pangClumsy 标记在出手帧触发。
            subscribeSignal(eventBus, SIGNAL_TYPES.AFTER_SELECT_TARGET, L.AFTER_SELECT_TARGET.PANG_DECLARE, (data) => {
                if (data.unit !== pang) return;
                const decl = pendingDecl;
                pendingDecl = null;
                if (!decl || !data.log) return;
                const note = decl.kind === 'clumsy'
                    ? `😵 年轻气盛：胖远桥一拳打歪，招呼到 ${data.target ? data.target.name : '?'} 身上（伤害×${decl.mult}）`
                    : `😤 正义国字脸：胖远桥横眉一喝，敌人本回合只能打他（自身防御+${fmtNum(face.defGain)}，当前 ${fmtNum(getStat(pang, 'def'))}）`;
                // pangDefGain 随 SKILL_ANNOUNCE 事实走（在 AFTER_SELECT_TARGET 落，早于命中判定，命中/被闪都发），
                //   与 BEFORE_SELECT_TARGET 的 addMod 同触发点 ⇒ 账实一致；只挂 ATTACK 事实时被闪不发、会漏报。
                pushSkillAnnounce(data.log, pang, decl.kind === 'clumsy' ? '年轻气盛' : '正义国字脸', note, {
                    pangDefGain: decl.kind === 'face' ? face.defGain : 0,
                    // 国字脸是自己独立的一步（回合锁目标提示），必须与前后攻击组用分隔符隔开；
                    //   年轻气盛解释的是本击打歪，留在攻击组内。
                    needsSeparator: decl.kind === 'face',
                    voiceCue: decl.kind === 'clumsy'
                        ? { name: '胖远桥', event: 'young' }
                        : { name: '胖远桥', event: 'face' }
                });
            });

            // 出手蓄力改版：每次出手**命中后**自身回血 face.healPerAttack（放弃「上限永久成长」）。
            //   走通用 HEAL 通道：把 HEAL 声明推进 data.declarations（core/209 结算后落进本击 ATTACK 组 entries），
            //   render/416 攻击组回血白名单（ATTACK_GROUP_HEAL_FACTS 已含 FACT_TYPES.HEAL）→ makeHealAction afterText 飘字；
            //   战报绿字由 render/410 的通用 HEAL 渲染器（plusTrail）产出。被闪避的那次攻击不发本信号，故不回血。
            subscribeSignal(eventBus, SIGNAL_TYPES.HIT_CONFIRMED, 60, (data) => {
                if (data.unit !== pang || !pang.alive) return;
                // 护罩挡下仍触发（dmg=0 但打中成立），见 19 号文档 §4.2
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                // 声明量填原值（core/217 HEAL handler 落账时再走一次截脉/寒毒打折，填 preview 会二次打折）；
                //   preview 只用于飘字/审计的实际落地值
                const rawHeal = Math.min(face.healPerAttack, pang.maxHp - pang.hp);
                const healed = previewHeal(pang, rawHeal);
                if (healed <= 0) return;
                // 账本不在声明期记（这里只有 previewHeal 预演，同帧前序回血/伤害会让预演≠落地）：
                //   auditGroup/auditSource 只是归属载荷，真正记账在 core/217 结算期按实落量写同一 group
                if (!data.declarations) data.declarations = [];
                data.declarations.push({
                    type: EFFECT_TYPES.HEAL, value: rawHeal, source: pang,
                    factType: FACT_TYPES.HEAL,
                    auditGroup: 'pangHitHeal', auditSource: '蓄力回复',
                    // 展示名不用「蓄力回复」：这是每次攻击命中后自带回血，不是蓄力也不是额外技能。
                    //   healRaw = 技能标称值（20），结算期据此在战报写「原20、实回9（原因）」。
                    factData: { unitName: pang.name, heal: healed, healRaw: face.healPerAttack, hpBefore: fmtHp(pang.hp), hpAfter: fmtHp(pang.hp + healed), unitUid: pang.uid, maxHp: pang.maxHp, stacks: 1, icon: '💪', label: '攻击回血', mode: 'plusTrail', anchorVerb: '回复' }
                });
            });

            // 年轻气盛：该次伤害 ×本击掷定的随机倍率（DMG_MULTIPLIER 修饰器由 core/212 calcFinalDamage 消费）
            subscribeSignal(eventBus, SIGNAL_TYPES.BEFORE_DAMAGE_CALC, L.BEFORE_DAMAGE_CALC.PANG_YOUNG_MULT, (data) => {
                if (data.unit !== pang || !pang.state._clumsyHit) return;
                data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: pang.state._clumsyMult || young.dmgMultMin, source: pang, label: '年轻气盛' });
            });

            // 年轻气盛：命中后击退（退无可退则眩晕）——与乘风突袭共用 core/214 的判定
            subscribeSignal(eventBus, SIGNAL_TYPES.HIT_CONFIRMED, L.HIT_CONFIRMED.PANG_CLUMSY_LOG, (data) => {
                if (data.unit !== pang || !pang.state._clumsyHit) return;
                pang.state._clumsyHit = false;
                const tgt = data.target;
                if (!tgt || !tgt.alive) return;
                // 打歪的演出标记：本击 fact 带上，render/420 出手帧据此发 PANG_CLUMSY（生成步不发，避免抢画面）
                if (data.group && data.group.data) data.group.data.pangClumsy = true;
                // 战报行已在出手帧（AFTER_SELECT_TARGET）落过，这里只保留演出标记 + 击退/眩晕结算
                resolvePushOrStun(tgt, teamOf(tgt, A, B), data.log, '😤 年轻气盛');
            });

            // 正义国字脸的演出标记：与台词同帧写进本击 fact，render/420 出手帧据此发 PANG_TAUNT（战报行已前移到出手帧）
            subscribeSignal(eventBus, SIGNAL_TYPES.AFTER_ATTACK, L.AFTER_ATTACK.PANG_TAUNT, (data) => {
                if (data.unit !== pang || !pang.alive || !pang.state._tauntFired) return;
                pang.state._tauntFired = false;
                if (data.group && data.group.data) {
                    data.group.data.pangTaunt = true;
                    // 加防量随 fact 走一格（此前只有上面那行文字、无飘字），
                    //   render/416 据此产 STAT_CHANGE(def) → fx/601 飘「🛡+N」
                    data.group.data.pangDefGain = face.defGain;
                }
                // 战报行已在出手帧（AFTER_SELECT_TARGET）落过，这里只保留演出标记（pangTaunt/pangDefGain → 出手帧特效）
            });

            // 嘲讽的强制执行：被嘲讽者本回合每次选目标都改成胖远桥（标记回合级，回合开始统一清）
            subscribeSignal(eventBus, SIGNAL_TYPES.BEFORE_SELECT_TARGET, L.BEFORE_SELECT_TARGET.PANG_TAUNT_FORCE, (data) => {
                const u = data.unit;
                if (!u || !u.state) return;
                if (isCCImmune(u)) return;   // 霸体免疫嘲讽（寒离飒等）
                if (!u.state._tauntedByPang) return;
                // 自带选敌规则优先于嘲讽（2026-11-20 老板拍板）：韦一笑咬血最少 / 宋青书咬血最多由
                //   core/216 打 targetRuleApplied 标记；杨逍「优先未行动」走 core/207 池过滤，一并放行。
                if (data.declaration && data.declaration.targetRuleApplied) return;
                if (hasHeroFlag(u, 'isYangXiao')) return;
                if (!pang.alive || !canBeTargeted(pang)) return;
                data.declaration.targetResult = pang;
            });

            // 未命中 / 被闪避路径的复位点
            subscribeSignal(eventBus, SIGNAL_TYPES.AFTER_MISS, L.AFTER_MISS.PANG_CLEAR, (data) => {
                if (data.unit === pang) pang.state._clumsyHit = false;
            });
        }
    };
}