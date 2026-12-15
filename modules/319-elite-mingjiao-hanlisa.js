// modules/319-elite-mingjiao-hanlisa.js — 明教精英「寒离飒」：战士 · 弱精英 M107（与韦一笑同池）· 恒定 2 号位
//   ① 九阳神拳 / ② 寒冰神掌：每次普攻独立掷 50/50 —— 出九阳则回复自身最大生命 12%（同张无忌），
//      否则出寒冰神掌给被打目标挂寒毒（3 回合每层 4% 最大生命、叠层无上限，再命中刷新）；同一种可连续出，不锁
//   ③ 蓄意轰拳：凑齐「九阳 + 寒冰各至少出过一次」→ 本击后挂 30% 最大生命护盾并蓄力；下一回合跳过行动，
//      蓄力回合收尾（ON_ROUND_END·forced:true）轰出蓄意轰拳，基数 N = 最近两回合自身承受总伤害 ×100%：
//      玩家瞄准敌方一格按九位九形取格——目标格 N×1.1（tierDen.direct=0.9091，2026-11-21 老板拍板 1.2→1.1）、相邻格 N/3、更远格 N/4（全部真伤；2026-11-21 老板拍板 1/4、1/6 → 1/3、1/4）；
//      不瞄（V2.4.0 老板拍板，替换原随机前排兜底+行分档全屏）=按列穿深：每列最前排 N/3、列内第二人 N/4、其余敌人 N/5；
//      瞄 8 特例：8 吃 N/2 且被轰穿中列落 2 号位撞边眩晕，途经 2/5 被崩向两侧（一左一右）；轰完吸血 = 总伤害 10%。
//      瞄准由「瞄准窗口标记步」（core/11 回合收尾前 yield）的播放层黑幕写 _hlsAim，否则按列穿深 AoE；
//      寒离飒开局常驻 _ctrlImmune（击退/换位/闪避反击眩晕只掉血不动窝，守卫在 core/12+13）。
//      结算完复原普攻循环并清两个标记——蓄过一次必须再各出一次九阳/寒冰才能再蓄（实机指正「怎么老蓄力」）
// V2.4.1 | 2026-11-18 普通桶0.8转化+强化蓄力跳过行动(护盾累加保armorBonus)+删_hlsPowerShielded
// V2.4.2 | 2026-11-18 起蓄盾改30%+20%独立池(先普通后独立,爆发清零)/行动刷新30%/全轰按排两档+加攻击力(rowDen)
// V2.4.3 | 2026-11-18 轰拳基数+一下普攻攻击额度(普通/强化都加,2026-11-18拍板)
// V2.4.4 | 2026-11-18 攻击力笔改记进桶(蓄力行动时,全额)+撤基数加笔
// V2.4.5 | 2026-11-18 白骨爪伤入桶(CLAW_DAMAGE_APPLIED窄通道)+全轰每格半攻
// V2.4.6 | 2026-11-18 蓄力报幕带 needsSeparator，自成一组（不再粘在上一家攻击组尾部）
// V2.4.7 | 2026-11-19 独立池接偷盾(343对称)
// V2.4.8 | 2026-11-19 死亡即时剔除：寒冰不再给本击打死的目标（hp 归零·待死）上寒毒/飘字
// V2.4.9 | 2026-11-19 蓄意轰拳基数窗口 3→2 回合（slice 改读 recentRounds）、承伤转化 0.7→0.8、
//   基础蓄力护盾 25%→40%（content xuLi.params 真源）
// V2.4.14 | 2026-11-21 补版本日志行（VER 常量已抬，漏写本行致 ver-drift 判领先）。
// V2.4.10 | 2026-11-20 护盾回落 40%→25%、目标格 1.4N→1.2N（tierDen.direct 0.8333）、
//   全轰每格攻击力加成 50%→30%（新参数 rowAtkRatio，不再硬编码 hlsAtk/2）
// V2.4.11 | 2026-11-20 recentRounds 去掉 `|| 2` 字面量兜底，改 register 期显式校验（缺参数当场报错）
// V2.4.12 | 2026-11-21 全轰回调：护盾 25%→30%、每格攻击力加成 30%→40%、前排分母 4→3（N/3）
// V2.4.13 | 2026-11-21 承伤转化 0.8→1（全量入桶）、目标格 1.2N→1.1N（tierDen.direct 0.9091）
// V2.4.13 | 2026-11-21 承伤桶改HP_LOSS_APPLIED单监听(所有实扣伤害都进,强化真转化改实际伤害)
// V2.4.15 | 2026-11-29 补版本日志行（VER 常量已抬，漏写本行致 ver-drift 判领先）：c46e7a48 全屏轰预览按 alive 筛空致每格 −0，引擎去掉 N>0 闸改 cells.length 判空，40% 攻击力部分不再被吞。
// V2.4.16 | 2026-12-02 寒离飒蚊子腿加强：全屏攻击力加成拆前排/后排（rowAtkRatio 标量→{front:0.6,back:0.4}）、
//   瞄准目标格 1.1N→1.2N（tierDen.direct 0.8333）、血上限转化 8%→12%（maxHpConvertPct 0.12）。
// V2.4.17 | 2026-12-02 轰拳战报补「血上限 +N」；吸血为 0 时也明示（原来 vamp>0 才拼，满血封顶时整段消失）
// V2.4.18 | 2026-12-06 修「💡 智取 跑到上一家攻击组尾」：5 处刷盾都改为「先落动作播报、再 stealShieldHalf」，
//   智取副作用天然排在蓄力/强化/九阳/起手之后（只调顺序，不改数值与状态）。
// V2.4.19 | 2026-12-12 老板口径三调（数值全走 content xuLi.params）：低血追加拳概率 40%→50%（doublePunchProb 0.5）、
//   轰拳吸血 8%→10%（vampPct 0.1）、轰拳转化生命上限 12%→15%（maxHpConvertPct 0.15）。代码零改动。
// V2.4.20 | 2026-12-12 老板口径：不瞄·按排轰加强——第二排及以后分母 5→4（rowDen.back）、
//   攻击力行系数 前排 0.6→0.7 / 后排 0.4→0.5（rowAtkRatio）。数值全走 content xuLi.params，代码零改动。
export const VER = 'modules/319-elite-mingjiao-hanlisa.js V2.4.20';

import { getBattleRng, getStat, recordHpAudit, moveUnitPosition, emitEvent, previewHeal, applyStatChange, poisonBlockedByHook } from '../core/214-battle-shared.js';
import { isEffectivelyAlive } from '../core/203-battle-utils.js';
import { CONFIG } from '../core/201-config-5v5-test.js';
import { registerTargetFilter } from '../core/207-target-strategies.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { eventBus, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { resolveRoundStatGrants } from '../core/217-effect-handlers.js';
import { resolveDeaths } from '../core/211-battle-attack-steps.js';
import { stealShieldHalf } from './343-common-shield-steal.js';
import { SIGNAL_TYPES, FACT_TYPES, CAMP_TYPES, BUFF_TYPES, STATE_CHANGE_TYPES, UNIT_EVENT_TYPES } from '../infra/106-battle-enums.js';
import { pushInfo, pushSkillAnnounce, findAlive, requireSkillParams } from './305-elite-helpers.js';
import { fmtNum } from '../infra/102-core-utils.js';

export function createHanLiSaComponent() {
    return {
        name: '寒离飒',
        register(eventBus, A, B, log) {
            const hls = findAlive([A, B], 'isHanLiSa');
            if (!hls) return;

            // 控制位移免疫·开局常驻（老板口径：被闪避反击/击退/换位只掉血不动窝；守卫在 core/12+13）
            hls.state._ctrlImmune = true;
            // 免疫毒素（2026-11-15 老板拍板）：蹦蹦寒毒/玄冥毒/白骨爪链全部对我不生效——
            //   消费点全覆盖（216 施加/319+331+339 tick/叠层），此处只设开关
            hls.state._immunePoison = true;
            // 免疫斩杀：无法被战士斩杀或白骨爪斩杀直接带走，只能被磨死
            hls.state._immuneExecute = true;
            // 蓄意轰拳爆发序号（fx/93 引擎直发与回放桥重放按 seq 去重）
            let burstSeq = 0;

            const jy = requireSkillParams('寒离飒', 'jiuYangQuan');
            const hb = requireSkillParams('寒离飒', 'hanBingShenZhang');
            const xl = requireSkillParams('寒离飒', 'xuLi');
            // 双拳齐出的两个标量参数只认 content 真值（不做 `?? 字面量` 兜底）：缺了就当场报错。
            //   若只删兜底不校验，比较式会与 undefined 恒不成立 ⇒ 变成「任何血量都追加一拳」的静默错行为。
            if (xl.doublePunchHpPct == null || xl.doublePunchProb == null) {
                throw new Error('缺技能参数: 寒离飒.xuLi.doublePunchHpPct / doublePunchProb');
            }
            if (xl.bucketConvert == null) throw new Error('缺技能参数: 寒离飒.xuLi.bucketConvert');
            if (xl.recentRounds == null) throw new Error('缺技能参数: 寒离飒.xuLi.recentRounds');

            const announce = (ctx, note) => {
                if (!ctx || !Array.isArray(ctx.log)) return;
                // 蓄力是独立的一步（不攻击），必须自带分隔符自成一组，否则接在上一家攻击组屁股后面
                pushSkillAnnounce(ctx.log, hls, '蓄力', note, { needsSeparator: true });
            };
            // 头顶弹幕（「技能1/技能2 出手说明」）：复用灭绝反击/何太冲的
            //   SKILL_ANNOUNCE + floatText/floatUid 通道（render/38 → SKILL_FLOAT → fx/80 头顶放大上浮）；
            //   line:false → 不落战报行（战报行已由本击攻击组的 info 行承担）
            const announceFloat = (ctx, skillName, text) => {
                if (!ctx || !Array.isArray(ctx.log)) return;
                pushSkillAnnounce(ctx.log, hls, skillName, text, { line: false, floatText: text, floatUid: hls.uid });
            };
            const enemyOf = () => (hls.camp === CAMP_TYPES.ALLY ? B : A);

            // —— 专属海克斯「寒离飒强化」（buffs.hlsPower1）——
            //   与普通蓄力的差别：① 直接置相位 2（普通是 1 → 下回合行动前跳过；强化版他本回合照常行动）
            //   ② 额外 armorBonus 护盾 ③ 全场嘲讽本回合只打他 ④ 本回合承伤桶改记「攻击者攻击力」
            //   ⑤ 行动时再加 shieldPct×maxHp 护盾；回合末走既有 ON_ROUND_END(===2) 爆发分支，无需另写。
            //   一场只触发一次（_hlsPowerUsed 是整场字段，跨局由 resetBattleTransientState 归零）。
            const powerCfg = CONFIG.BUFFS[BUFF_TYPES.HLS_POWER_1] || {};
            eventBus.on(SIGNAL_TYPES.ON_ROUND_START, L.ROUND_START.XUANMING_POISON, (data) => {
                // 强化回合标记每回合先清：不依赖回合末清，防他本回合阵亡后标记残留
                hls.state._hlsTaunt = false;
                hls.state._hlsTrueAbsorb = false;
                if (!hls.alive || hls.state._hlsPowerUsed) return;
                if ((hls.state._hlsCharging || 0) !== 0) return;
                const myTeam = hls.camp === CAMP_TYPES.ALLY ? data.A : data.B;
                const activeBuffs = (myTeam && myTeam._activeBuffs) || [];
                if (!activeBuffs.some(b => b && b.key === BUFF_TYPES.HLS_POWER_1)) return;
                hls.state._hlsPowerUsed = true;
                hls.state._hlsCharging = 2;   // 相位 2 = 本回合蓄力且回合末爆发；不经过相位 1，所以不跳过行动
                hls.state._hlsTaunt = true;
                hls.state._hlsTrueAbsorb = true;
                // 动作播报优先：先落「强化起蓄」，再刷盾——否则 343 智取在刷盾瞬间 push，会排在动作播报前面
                pushSkillAnnounce(data.log, hls, '寒离飒强化',
                    `🌀 寒离飒强化：立刻起蓄，获得 ${fmtNum(powerCfg.armorBonus || 0)} 点护盾；嘲讽全场敌人本回合只攻击他（承伤按实际伤害全额计入轰拳）`,
                    { floatText: '🌀强化', floatUid: hls.uid });
                // 2026-11-18 老板拍板：起蓄盾与普通蓄力同口径（30% 重置语义）+ 20% 独立护盾池（先扣普通盾，爆发清零）
                hls.state._shield = stealShieldHalf(hls, hls.maxHp * (powerCfg.shieldPct || 0), A, B, { log: data.log });
                hls.state._shieldExtra = stealShieldHalf(hls, hls.maxHp * (powerCfg.extraShieldPct || 0), A, B, { log: data.log });   // 独立池同样过偷盾（343 规则对称，2026-11-19 补）
            });

            // 嘲讽：敌方攻击者的候选池强制收成寒离飒（core/10 每回合清过滤器，本组件 register 每回合重挂，id 幂等）
            registerTargetFilter('hanlisaPowerTaunt', (unit, candidates) => {
                if (!hls.alive || !hls.state._hlsTaunt) return null;
                if (!unit || unit.camp === hls.camp) return null;      // 只约束敌方攻击者
                const hit = (candidates || []).find(u => u && u.uid === hls.uid);
                return hit ? [hit] : null;                              // 他不可选中（极端情况）时不干预，照默认打
            });

            // —— 普攻命中后：九阳 / 寒毒 / 解锁蓄力 ——
            eventBus.on(SIGNAL_TYPES.HIT_CONFIRMED, L.HIT_CONFIRMED.HLS_JIUYANG, (data) => {
                if (data.unit !== hls) return;
                if (data.unit.state._isLinkAttack) return;      // 额外/被动出手不计
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                const target = data.target;
                if (!target) return;

                // ①/② 每次普攻独立掷一次 50/50：出九阳（回最大生命 healPct）或出寒冰（给被打目标挂寒毒）；
                //   与「本循环是否触发过」无关，同一种可以连出多次
                if (getBattleRng().next() < (jy.prob ?? 0.5)) {
                    hls.state._hlsJiuYangDone = true;   // 标记只为「凑齐解锁蓄力」，不锁技能
                    // 满血转护盾：rawOnly 拿打折后应发额度（不夹 maxHp 缺口），应发 − 实回 = 溢出，
                    //   进永久护盾 _permShield（与蓄力临时 _shield 分家，整场累积）
                    const rawNominal = Math.floor(hls.maxHp * (jy.healPct ?? 0.12));
                    const nominal = previewHeal(hls, rawNominal, true);
                    // 实回按 core/16 HEAL handler 口径（先夹 maxHp 缺口、再打折），保证文案/飘字 = 血条
                    const heal = previewHeal(hls, Math.min(rawNominal, Math.max(0, hls.maxHp - hls.hp)));
                    const shieldGain = Math.max(0, nominal - heal);
                    if (heal > 0) {
                        if (!data.declarations) data.declarations = [];
                        data.declarations.push({
                            // 声明量填原值：core/217 HEAL handler 落账时还会再走一次截脉/寒毒打折
                            type: EFFECT_TYPES.HEAL, value: rawNominal, source: hls,
                            factType: FACT_TYPES.HEAL,
                            // 账本不在声明期记（这里只有 previewHeal 预演，同帧前序回血会让预演≠落地）：
                            //   auditGroup/auditSource 只是归属载荷，真正记账在 core/217 结算期按实落量写
                            auditGroup: 'hlsJiuYangHeal', auditSource: '左拳·九阳治疗',
                            factData: { unitName: hls.name, heal, hpBefore: hls.hp, hpAfter: hls.hp + heal, unitUid: hls.uid, maxHp: hls.maxHp, stacks: 1, icon: '☀️', label: '左拳·九阳回复', mode: 'plusTrail', anchorVerb: '回复' }
                        });
                    }
                    // 动作播报优先：先落「左拳·九阳」，再抢溢出转盾——智取须排在九阳之后
                    const healText = heal > 0 ? `回复 ${fmtNum(heal)} 点生命` : '满血';
                    const shieldText = shieldGain > 0 ? `，${heal > 0 ? '溢出' : ''}转化为 ${fmtNum(shieldGain)} 点护盾` : '';
                    pushInfo(data, `<span class="gold">☀️ 寒离飒左拳·九阳：${healText}${shieldText}</span>`);
                    announceFloat(data, '左拳·九阳', `☀️ 左拳·九阳${heal > 0 ? ' +' + fmtNum(heal) : ''}${shieldGain > 0 ? ` 🛡+${fmtNum(shieldGain)}` : ''}`);
                    if (shieldGain > 0) {
                        hls.state._permShield = (hls.state._permShield || 0) + stealShieldHalf(hls, shieldGain, A, B, { log: data.log });
                    }
                // ② 右拳·寒冰：另 50% —— 给被打目标挂寒毒
                } else {
                    hls.state._hlsHanBingDone = true;   // 「已出寒冰」计数照记，只不挂毒
                    // 死亡即时剔除（2026-11-19 老板报）：这一击已把目标打进待死（hp 归零，alive 还没翻）
                    //   → 不再给尸体上寒毒、不再飘「寒气入体」。
                    if (isEffectivelyAlive(target)) {
                        // 免疫毒素（庄铮·断锤形态）：完全不上寒毒
                        if (target.state && target.state._immunePoison) {
                            poisonBlockedByHook(target, { stateKey: '_hlsHanDu', declarations: data.declarations, log: data.log });
                            pushInfo(data, `<span class="gold">❄️ 寒离飒右拳·寒冰：${target.name} 免疫寒气（断锤形态）</span>`);
                            announceFloat(data, '右拳·寒冰', '🚫 免疫寒气');
                        } else {
                            const prev = target.state._hlsHanDu;
                            const stacks = (prev && prev.remaining > 0 && prev.stacks > 0 ? prev.stacks : 0) + 1;
                            target.state._hlsHanDu = { remaining: hb.duration ?? 3, dotPercents: [...(hb.dotPercents || [0.04])], stacks };
                            const pctText = Math.round(((hb.dotPercents || [0.04])[0] || 0) * 100);
                            pushInfo(data, `<span class="gold">❄️ 寒离飒右拳·寒冰：${target.name} 寒气入体（${hb.duration ?? 3} 回合，每回合 ${pctText}%×${stacks} 层最大生命）</span>`);
                            announceFloat(data, '右拳·寒冰', '❄️ 右拳·寒冰');
                        }
                    }
                }

                // ③ 凑齐两种（九阳 + 寒冰各至少出过一次）→ 本击结束即起蓄力（普攻照打，蓄力从下一回合开始）
                if (hls.state._hlsJiuYangDone && hls.state._hlsHanBingDone && (hls.state._hlsCharging || 0) === 0) {
                    if (xl.shieldPct == null) throw new Error('缺技能参数: 寒离飒.xuLi.shieldPct');
                    const shield = hls.maxHp * xl.shieldPct;
                    // 护盾改成「重置为上限值」而非累加：起手 / 蓄力回合 / 被雄鹰恢复 三处都刷到
                    //   maxHp×shieldPct，不会叠成 60%/90%。
                    pushInfo(data, `<span class="gold">🌀 寒离飒起手蓄力：获得 ${fmtNum(shield)} 点护盾（下回合凝聚）</span>`);
                    Object.assign(hls.state, { _hlsCharging: 1, _shield: stealShieldHalf(hls, shield, A, B, { log: data.log }) });
                }
            });

            // —— 承伤桶单监听（2026-11-21 老板拍板：承伤期间所有实扣伤害都进桶——毒掉血/圣火令/反弹/溅射/白骨爪…）——
            // 全部伤害统一走 core/214 applyStatChange 咽喉广播实扣值（HP_LOSS_APPLIED），
            // 旧 AFTER_DAMAGE_APPLIED / CLAW_DAMAGE_APPLIED 两个入桶口同日撤除防双计。
            // 强化回合真转化 = 实际伤害全额（不再用攻击力代伤——有的角色伤害比攻击力高，代伤会少算）
            eventBus.on(SIGNAL_TYPES.HP_LOSS_APPLIED, 50, (data) => {
                if (data.target !== hls) return;
                if (!(data.dmg > 0)) return;
                const arr = hls.state._hlsTaken;
                if (Array.isArray(arr) && arr.length > 0) {
                    arr[arr.length - 1] += Math.floor(data.dmg * (hls.state._hlsTrueAbsorb ? 1 : xl.bucketConvert));
                }
            });

            // —— 护盾吸收播报（承伤累计已迁 HP_LOSS_APPLIED 单监听，2026-11-21 老板拍板）——
            eventBus.on(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, L.AFTER_DAMAGE_APPLIED.LEECH + 3, (data) => {
                if (data.target !== hls) return;
                // core/12 写在本击的 absorbed 量：谁的日志归谁——护盾吸收是寒离飒的承伤反应，
                //   不再插进攻击者的攻击组（pushInfo），改为紧跟本击攻击组之后的独立播报行
                if (hls.state._shieldAbsorbed > 0) {
                    const absVal = Math.round(hls.state._shieldAbsorbed);
                    pushSkillAnnounce(data.log, hls, '护盾吸收', `🛡️ 寒离飒护盾吸收 ${absVal} 点伤害（剩余 ${Math.floor(hls.state._shield || 0)}）`);
                }
            });

            // ——低血双拳：血量 < doublePunchHpPct 时 doublePunchProb 概率追加一拳 ——
            //   走 extraRequests（core/10 AFTER_ATTACK 口统一执行），第二拳是完整独立攻击：
            //   独立选敌（targetUid=null，第一下打死就换人）、独立命中/伤害、独立触发九阳/寒冰。
            //   reason 刻意不进 LINK_REASONS —— 否则会被置 _isLinkAttack，技能特效 handler 首行就 return。
            //   _hlsDoubleFired 回合级防连锁（第二拳的 AFTER_ATTACK 直接返回）。
            eventBus.on(SIGNAL_TYPES.AFTER_ATTACK, 12, (data) => {
                if (data.unit !== hls || !hls.alive) return;
                if (hls.state._isLinkAttack) return;
                if (hls.state._hlsDoubleFired) return;
                const hpPct = hls.maxHp > 0 ? hls.hp / hls.maxHp : 1;
                if (hpPct >= xl.doublePunchHpPct) return;
                if (getBattleRng().next() >= xl.doublePunchProb) return;
                hls.state._hlsDoubleFired = true;
                if (!data.extraRequests) data.extraRequests = [];
                data.extraRequests.push({
                    unit: hls,
                    targetUid: null,
                    reason: 'hanlisaDouble',
                    actedMode: 'restore',
                    actedSnapshot: hls.state._acted,
                    priority: 12
                });
                pushSkillAnnounce(data.log, hls, '双拳', `👊👊 寒离飒双拳齐出！（生命 ${Math.floor(hls.hp)}/${Math.floor(hls.maxHp)}）`, { floatText: '👊👊', floatUid: hls.uid });
            });

            // —— 蓄力回合：跳过行动（core/11 声明通道，产 PASS 行）——
            //   相位 1 → 本回合首次轮到：skip、转 3（已跳过，等回合末爆发）、护盾刷到上限。
            //   相位 3 → 已跳过又被雄鹰恢复行动力：仍 skip（不打人），攻击力原值累加进轰拳基数，护盾再刷。
            //   相位 2 属「寒离飒强化」路径（ON_ROUND_START 直接置 2、本回合照常攻击），这里不碰。
            eventBus.on(SIGNAL_TYPES.BEFORE_ACTION_SELECT, L.BEFORE_ACTION.BUTTERFLY_SKIP, (data) => {
                if (data.unit !== hls) return;
                const charging = hls.state._hlsCharging || 0;
                // 相位 2（强化蓄力）也跳过行动（2026-11-18 老板拍板：蓄力期间不该还能攻击），与普通蓄力同轨产 PASS
                if (charging !== 1 && charging !== 2 && charging !== 3) return;
                data.declaration.skip = true;
                // 2026-11-18 老板拍板：轮到行动（虽不出手）往承伤桶记一笔自己的攻击力——全额入桶，不吃 bucketConvert 折扣
                const addAtkEntry = () => {
                    const arr = hls.state._hlsTaken;
                    if (Array.isArray(arr) && arr.length > 0) arr[arr.length - 1] += Math.floor(getStat(hls, 'atk'));
                };
                if (xl.shieldPct == null) throw new Error('缺技能参数: 寒离飒.xuLi.shieldPct');
                if (charging === 2) {
                    // 动作播报优先：先落「强化蓄力中」，再刷盾——智取须排在蓄力播报之后
                    announce({ log: data.log }, `🌀 ${hls.name} 强化蓄力中（本回合不行动，攻击力记入轰拳基数，回合末爆发，30% 盾已刷新）`);
                    // 轮到行动刷新 30% 盾（与普通蓄力同「重置为上限」语义）；20% 独立池不刷新
                    hls.state._shield = stealShieldHalf(hls, hls.maxHp * (powerCfg.shieldPct || 0), A, B, { log: data.log });
                    addAtkEntry();
                    hls.state._hlsCharging = 3;
                    return;
                }
                if (charging === 1) {
                    hls.state._hlsCharging = 3;
                    addAtkEntry();
                    announce({ log: data.log }, `🌀 ${hls.name} 蓄力中（本回合不行动，攻击力记入轰拳基数，护盾刷新）`);
                } else {
                    const atkBonus = Math.floor(getStat(hls, 'atk'));
                    hls.state._hlsExtraBonus = (hls.state._hlsExtraBonus || 0) + atkBonus;
                    announce({ log: data.log }, `🌀 ${hls.name} 被恢复行动力，继续蓄力：攻击力 +${fmtNum(atkBonus)} 计入轰拳基数，护盾刷新`);
                }
                // 动作播报已落地，最后才刷盾（343 智取在刷盾时 push，天然排在本动作之后）
                hls.state._shield = stealShieldHalf(hls, hls.maxHp * xl.shieldPct, A, B, { log: data.log });
            });

            // —— 回合开始：寒毒 tick + 承伤桶滚动（蓄意轰拳结算已迁 ON_ROUND_END·forced:true，V2.1）——
            eventBus.on(SIGNAL_TYPES.ON_ROUND_START, L.ROUND_START.XUANMING_POISON + 1, (data) => {
                const allUnits = [...(data.A || []), ...(data.B || [])];

                // 低血双拳的回合级闸门在此清（每回合最多一次）
                hls.state._hlsDoubleFired = false;

                // 寒毒结算（本组件自管，不依赖鹿杖客是否在场）
                allUnits.forEach(u => {
                    if (!u.alive) return;
                    // 免疫毒素（庄铮·断锤形态/防化弟子）：毒抹掉（抑疗随之消失），回调防化记账
                    if (u.state && u.state._immunePoison) {
                        const it = u.state._hlsHanDu;
                        if (it && it.remaining > 0) {
                            u.state._hlsHanDu = null;
                            poisonBlockedByHook(u, { stateKey: '_hlsHanDu', declarations: data.declarations, log: data.log, A: data.A, B: data.B });
                        }
                        return;
                    }
                    const st = u.state._hlsHanDu;
                    if (!st || st.remaining <= 0) return;
                    st.remaining--;
                    // 不衰减 + 可叠加：固定首档 pct × stacks
                    const hdStacks = st.stacks || 1;
                    const dot = Math.floor(u.maxHp * (st.dotPercents[0] || 0) * hdStacks);
                    if (dot <= 0) return;
                    data.declarations.push({ type: EFFECT_TYPES.ROUND_STAT_GRANT, field: 'hp', delta: -dot, target: u, source: hls, reason: '寒毒' });
                    // 回填 dot 字段供数值对照器读（引擎数值零改动；recordHpAudit 仍用同一 dot 局部变量）
                    pushSkillAnnounce(data.log, u, '寒毒', `❄️ 寒毒发作：${u.name} 损失 ${dot} 点生命${hdStacks > 1 ? `（${hdStacks} 层）` : ''}`, { dot });
                    recordHpAudit(u, 'hlsHanDuDot', -dot, '寒毒');
                });

                // 承伤桶滚动：保留最近 3 桶，新桶承载本回合
                const arr = Array.isArray(hls.state._hlsTaken) ? hls.state._hlsTaken : [];
                arr.push(0);
                hls.state._hlsTaken = arr.slice(-3);
                hls.state._shieldAbsorbed = 0;
            });

            // —— 蓄意轰拳结算（回合收尾 ON_ROUND_END·forced:true；V2.1 老板口径：轰在蓄力回合末，
            //    战报行打印在「第N回合结束」线上方）——瞄准输入由「瞄准窗口标记步」（core/11 回合收尾前 yield）
            //    的播放层黑幕写入 _hlsAim*（与 generator 的 A/B 同引用直达此处）；未写=简单/全自动/快进/headless/PVP
            //    → 随机前排兜底（getBattleRng 保基线可复现）。
            eventBus.on(SIGNAL_TYPES.ON_ROUND_END, L.ROUND_END.HANLISA_BURST, (data) => {
                if (!data || !data.forced) return;   // 每单位行动后的 forced:false 广播不结算
                // 相位 2 = 强化路径（本回合照常行动）；相位 3 = 普通蓄力（已跳过行动）。两者都在回合末爆发。
                const phase = hls.state._hlsCharging || 0;
                if (phase !== 2 && phase !== 3) return;
                hls.state._hlsCharging = 0;           // 无论死活都清（防阵亡复活后带陈旧蓄力状态爆发）
                if (!hls.alive) return;
                    // 蓄过一次必须再各触发一次九阳/寒毒才能再蓄 —— 爆发结算即清标记，
                    //   否则两标记一直为 true，下一刀普攻立刻又满足起蓄条件（实机表现为「老蓄力」）
                    hls.state._hlsJiuYangDone = false;
                    hls.state._hlsHanBingDone = false;
                    hls.state._hlsExtraBonus = 0;   // 额外基数用完清零，下一轮蓄力重新累计
                    const decls = [];   // ROUND_END 无 declarations 通道，本地攒齐后统一走 core/16 应用器
                    if (hls.alive) {
                        const enemies = enemyOf();
                        const buckets = Array.isArray(hls.state._hlsTaken) ? hls.state._hlsTaken.slice(-xl.recentRounds) : [];
                        // N = 最近 recentRounds 回合承伤桶总和（含蓄力行动时记入的攻击力笔，见 BEFORE_ACTION_SKIP）
                        //   + 蓄力期被雄鹰恢复累加的额外基数（攻击力原值，真伤）。
                        const N = Math.floor(buckets.reduce((s, v) => s + (v || 0), 0) + (hls.state._hlsExtraBonus || 0));

                        // —— 瞄准位：player/42 回合末交互写入优先（华丽模式按住-拖-松手）；
                        //    V2.4.0（2026-11-17 老板拍板）：没写（简单/全自动/快进/AI/PVP）不再随机前排赌单点，
                        //    一律走下方按列穿深 AoE（确定性，无掷骰）——
                        let aim = 0;
                        if (hls.state._hlsAimChosen) {
                            aim = Math.min(9, Math.max(0, hls.state._hlsAim | 0));
                        }
                        hls.state._hlsAimChosen = false;
                        hls.state._hlsAim = 0;
                        hls.state._hlsAimHoldMs = 0; // 蓄力时长暂不影响伤害（口子留给未来 N1）

                        // —— 取格分档：九位九形（131 demo 老板定稿）+ 全屏兜底；档位=基数 N 的分母 ——
                        const tierOf = (a, p) => {
                            const r1 = Math.ceil(a / 3), c1 = a - (r1 - 1) * 3;
                            const r2 = Math.ceil(p / 3), c2 = p - (r2 - 1) * 3;
                            const d = Math.abs(r1 - r2) + Math.abs(c1 - c2);
                            return d <= 0 ? 'direct' : (d === 1 ? 'near' : 'far');
                        };
                        const shapes = xl.hitShapes;
                        if (!shapes) throw new Error('缺技能参数: 寒离飒.xuLi.hitShapes');
                        let cells;
                        if (aim >= 1 && aim <= 9 && Array.isArray(shapes[String(aim)])) {
                            if (!xl.tierDen) throw new Error('缺技能参数: 寒离飒.xuLi.tierDen');
                            if (xl.eightDen == null) throw new Error('缺技能参数: 寒离飒.xuLi.eightDen');
                            const den = xl.tierDen;
                            const eightDen = xl.eightDen;
                            cells = shapes[String(aim)].map(p => ({
                                pos: p,
                                tier: (aim === 8 && p !== 8) ? 'eight' : tierOf(aim, p),
                                den: (aim === 8 && p !== 8) ? eightDen : (den[tierOf(aim, p)] ?? 6)
                            }));
                        } else {
                            // V2.4.0 按列穿深（老板 2026-11-17 拍板）：每列最前排 N/3、列内第二人 N/4、其余所有敌人 N/5；
                            //   列 = {1,4,7}/{2,5,8}/{3,6,9}，前排 = pos 最小（同 getFronts 语义）；按位结算，不排浮空
                            // 2026-11-18 老板拍板：按排两档——第一排 N/3 + 攻击力，第二排及以后 N/4 + 攻击力（2026-12-12 后排分母 5→4）；
                            //   行 = floor((pos-1)/3)（1-3/4-6/7-9），第一排 = 存活敌人最靠前的行（空排自动跳过）
                            if (!xl.rowDen) throw new Error('缺技能参数: 寒离飒.xuLi.rowDen');
                            if (!xl.rowAtkRatio || xl.rowAtkRatio.front == null || xl.rowAtkRatio.back == null) throw new Error('缺技能参数: 寒离飒.xuLi.rowAtkRatio.front / .back');
                            const rd = xl.rowDen;
                            const hlsAtk = Math.floor(getStat(hls, 'atk'));
                            cells = [];
                            const frontRow = Math.min(...enemies.filter(e => e.alive).map(e => Math.floor((e.pos - 1) / 3)));
                            enemies.filter(e => e.alive).forEach(e => {
                                const isFront = Math.floor((e.pos - 1) / 3) === frontRow;
                                cells.push({ pos: e.pos, tier: isFront ? 'rowFront' : 'rowBack', den: isFront ? rd.front : rd.back, atkAdd: Math.floor(hlsAtk * (isFront ? xl.rowAtkRatio.front : xl.rowAtkRatio.back)) });   // 全轰每格加 攻击力×行系数（前排 0.7 / 后排 0.5，2026-12-12 老板拍板）
                            });
                        }

                        // —— 真伤声明（ROUND_STAT_GRANT：不吃防不吃闪避，与旧 2/5/8 真伤同通道）——
                        const lines = [], hits = [], bounces = [];
                        let flight = null, totalDealt = 0;
                        if (cells.length) {   // 不再要求 N>0：全屏档的「40% 攻击力」部分与承伤基数无关（2026-11-27 修全屏 −0）
                            cells.forEach(cell => {
                                const u = enemies.find(e => e.alive && e.pos === cell.pos);
                                if (!u) return;
                                const dmg = Math.floor(N / cell.den) + (cell.atkAdd || 0);
                                if (dmg <= 0) return;
                                decls.push({ type: EFFECT_TYPES.ROUND_STAT_GRANT, field: 'hp', delta: -dmg, target: u, source: hls, reason: '蓄意轰拳·真伤' });
                                // 第 106 轮补：轰拳真伤记账（纯记账，零游戏逻辑副作用）——该伤害经
                                //   applyStatChange 只落单位级 dmgDealt/dmgTaken、无按机制 group，数值网归不了因
                                //   （scan-groups 也因无 group 而看不见）。与同文件 hlsVamp/hlsHanDuDot 同范式，
                                //   供 stat-decl HLS_BURST_DMG 契约按 group 'hlsBurstDmg' 与 hlsBurst.hits 声明对账。
                                recordHpAudit(u, 'hlsBurstDmg', -dmg, '蓄意轰拳·真伤');
                                lines.push(`${u.name} −${dmg}（真伤）`);
                                hits.push({ uid: u.uid, pos: cell.pos, dmg, tier: cell.tier });
                                totalDealt += dmg;
                            });
                        }

                        // —— 瞄 8 特例：8 号被轰穿中列、落 2 号位（战场边缘）撞晕；途经 5/2 有人则崩向两侧（一左一右）——
                        if (aim === 8 && N > 0) {
                            const victim = enemies.find(e => e.alive && e.pos === 8);
                            if (victim) {
                                const SIDE_L = { 5: 4, 2: 1 }, SIDE_R = { 5: 6, 2: 3 };
                                const u5 = enemies.find(e => e.alive && e.pos === 5 && e !== victim);
                                const u2 = enemies.find(e => e.alive && e.pos === 2 && e !== victim);
                                let dir5 = null, dir2 = null;
                                if (u5 && u2) { // 两人都在：一左一右（老板 05:07 定稿）
                                    const r = getBattleRng().nextInt(0, 1);
                                    dir5 = r === 0 ? 'L' : 'R'; dir2 = r === 0 ? 'R' : 'L';
                                } else if (u5) { dir5 = getBattleRng().nextInt(0, 1) === 0 ? 'L' : 'R'; }
                                else if (u2) { dir2 = getBattleRng().nextInt(0, 1) === 0 ? 'L' : 'R'; }
                                // 崩飞落点：优先两侧（按一左一右方向），两侧皆满则环形顺延（拒马蛛规矩；2 号位留给 8 号落）
                                const bounceTo = (from, dir) => {
                                    const order = dir === 'R' ? [SIDE_R[from], SIDE_L[from]] : [SIDE_L[from], SIDE_R[from]];
                                    for (const p of order) if (p >= 1 && p <= 9 && !enemies.some(e => e.alive && e.pos === p)) return p;
                                    for (const p of [1, 3, 4, 6, 7, 9]) if (!enemies.some(e => e.alive && e.pos === p)) return p;
                                    return null; // 满员：原地不动
                                };
                                const doBounce = (u, from, dir) => {
                                    if (!u) return;
                                    const p = bounceTo(from, dir);
                                    if (p == null || p === from) return;
                                    moveUnitPosition(u, p, data.log);
                                    data.log.push({ factType: FACT_TYPES.WIND_ASSAULT_PUSH, data: { label: '蓄意轰拳·崩飞', target: { uid: u.uid, name: u.name }, behindUnit: null, oldPos: from, behindPos: p } });
                                    bounces.push({ uid: u.uid, from, to: p });
                                };
                                doBounce(u5, 5, dir5);
                                doBounce(u2, 2, dir2);
                                // 8 号本体：落 2 号位（撞战场边缘眩晕）；2 被占死不让位则退落最近空格，仍晕
                                let land = null;
                                if (!enemies.some(e => e.alive && e.pos === 2 && e !== victim)) land = 2;
                                else { for (const p of [5, 4, 6, 1, 3, 7, 9]) if (!enemies.some(e => e.alive && e.pos === p)) { land = p; break; } }
                                if (land != null && land !== 8) {
                                    moveUnitPosition(victim, land, data.log);
                                    data.log.push({ factType: FACT_TYPES.WIND_ASSAULT_PUSH, data: { label: '蓄意轰拳·轰飞', target: { uid: victim.uid, name: victim.name }, behindUnit: null, oldPos: 8, behindPos: land } });
                                    victim.state._stunned = true;
                                    emitEvent(victim, UNIT_EVENT_TYPES.HP_CHANGE, { hp: victim.hp, maxHp: victim.maxHp, alive: victim.alive, _stunned: true });
                                    emitStateChange(victim, STATE_CHANGE_TYPES.STUNNED, {}, data.log);
                                    data.log.push({ factType: FACT_TYPES.PUSH_STUN, data: { label: '蓄意轰拳', target: { uid: victim.uid, name: victim.name }, pos: land } });
                                    flight = { uid: victim.uid, from: 8, to: land };
                                }
                            }
                        }

                        // —— 吸血 = 总伤害 10%（真实吸血：不吃截脉/寒毒抑疗，绕开治疗打折；2026-11-17 老板拍板二改 30%→10%真实）——
                        let vamp = 0;
                        const vampPct = xl.vampPct;
                        if (vampPct == null) throw new Error('缺技能参数: 寒离飒.xuLi.vampPct');
                        if (totalDealt > 0 && vampPct > 0) {
                            // 封顶缺失生命；直接 applyStatChange 带 ignoreHealReduce，庄铮断锤免疗仍照挡（那是免疫不是抑疗）
                            const rawVamp = Math.min(Math.floor(totalDealt * vampPct), Math.max(0, hls.maxHp - hls.hp));
                            vamp = rawVamp;
                            if (vamp > 0) {
                                applyStatChange(hls, 'hp', rawVamp, hls, '蓄意轰拳·吸血', true, true, false, true);
                                recordHpAudit(hls, 'hlsVamp', vamp, '蓄意轰拳吸血'); // 账本记实际落地值（与 SKILL_ANNOUNCE hlsBurst.vamp 同口径）
                            }
                        }
                        // —— 血上限转化 = 总伤害 10%（永久成长；走 ROUND_STAT_GRANT maxHp 原生通道：addMod permanent + refreshMaxHp，涨上限连当前血一起涨）——
                        const maxHpConvertPct = xl.maxHpConvertPct;
                        if (maxHpConvertPct == null) throw new Error('缺技能参数: 寒离飒.xuLi.maxHpConvertPct');
                        const maxHpGain = (totalDealt > 0 && maxHpConvertPct > 0) ? Math.floor(totalDealt * maxHpConvertPct) : 0;
                        if (maxHpGain > 0) {
                            decls.push({ type: EFFECT_TYPES.ROUND_STAT_GRANT, field: 'maxHp', delta: maxHpGain, target: hls, source: hls, reason: '蓄意轰拳·血上限转化' });
                        }

                        // —— 战报 + 爆发视觉（载荷全可序列化：回放/从机经 SKILL_ANNOUNCE 桥重放，fx/93 按 seq 去重）——
                        const isFull = aim < 1 || aim > 9 || !Array.isArray(shapes[String(aim)]);
                        const aimLabel = isFull ? '【全屏】' : `【瞄准 ${aim} 号位】`;
                        const burstPayload = { seq: ++burstSeq, apexUid: hls.uid, aim, taken: N, hits, flight, bounces, vamp };
                        pushSkillAnnounce(data.log, hls, '蓄意轰拳', `💥 ${hls.name} 蓄意轰拳${aimLabel}${lines.length ? '：' + lines.join('、') : (N > 0 ? '（范围内无目标）' : '（能量不足，未能轰出）')}；轰拳吸血 ${vamp > 0 ? '+' + fmtNum(vamp) : '0（满血封顶）'}${maxHpGain > 0 ? `；血上限 +${fmtNum(maxHpGain)}` : ''}`, { hlsBurst: burstPayload });
                        // 结算应用：声明统一走 core/16 应用器；击杀落阵亡行（core/12 边裁）——都在 ROUND_END fact 之前。
                        // 爆发视觉不再引擎直发：SKILL_ANNOUNCE 载 hlsBurst 载荷由 render/38→39 舞台动作补发（单机/回放/从机同一通道，时序与战报行对齐）
                        resolveRoundStatGrants(decls);
                        resolveDeaths(data.A, data.B, data.log);
                        // 蓄力结束护盾消散
                        hls.state._shield = 0;
                        hls.state._shieldExtra = 0;   // 20% 独立池随爆发一并清零（2026-11-18 老板拍板）
                    }
            });
        }
    };
}