import { getStatePermShield, getStateShield, isStateLinkAttack, setStatePermShield, setStateShield } from '../core/218-state-keys.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
// modules/319-elite-mingjiao-hanlisa.js — 明教精英「寒离飒」：战士 · 弱精英 M107（与韦一笑同池）· 恒定 2 号位
// 预估字节数：约 26.0 KB（26591 字节）
// V3.2.4 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V3.2.3 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V3.2.2 | 2026-12-29 寒离飒承伤窗口桶（原 _hlsTaken）迁入效果实例 hlsTakenWindow.items
// V3.2.1 | 2026-12-29 版本日志补登：对齐已抬升的 VER 3.2.1（本轮核心改动为架构迁移/拆分收口）
// V3.1.1 | 2026-12-28 修同名复制体双监听：onInstall 认 self（ctx.holder），不再 findAlive 取第一只寒离飒；众志补员召出第二只时各绑各的实例
// V3.1.0 | 2026-12-28 技能卡化（registerAbilityCard 玄冥黑煞），行为不变
// V2.6.2 | 2026-12-25 寒离飒每次刷盾/护盾溢出后回填当条 _entryFrozen.shield，护盾条与播报同帧刷新（不再等下一步）
// V2.6.1 | 2026-12-25 修复寒离飒强化战报「获得 0 点护盾」与「30% 盾已刷新」旧文案：改用 content 真值 shieldPct/extraShieldPct 播报 25%+20% 两段护盾
// V2.6.0 | 2026-12-25 结构优化二十三：蓄意轰拳回合末结算（取格/真伤/崩飞/吸血/战报载荷）拆至 modules/376-hanlisa-burst.js
// V2.5.5 | 2026-12-24 补版本日志行（VER 早已抬到 2.5.5，日志只到 2.5.3，ver-drift 断言②判 VER 领先）。本轮不改逻辑，具体改动以抬升时的提交为准。
// V2.5.3 | 2026-12-19 必填假默认复扫：技能/机制参数改 requireField 必填 throw（默认值与 content 不一致的漂移项一并收口）
export const VER = 'modules/319-elite-mingjiao-hanlisa.js V3.2.5';
// V3.2.5 | 2027-01-02 第十八批：_hlsCharging 迁入效果实例 hlsCharging.phase，瞄准窗口需求改注册 219 钩子
import { subscribeSignal } from '../infra/101-event-bus.js';

import { getBattleRng, getStat, recordHpAudit, previewHeal, poisonBlockedByHook } from '../core/214-battle-shared.js';
import { isEffectivelyAlive, teamOf } from '../core/203-battle-utils.js';
import { isImmuneTo, isActed } from '../core/218-state-keys.js';
import { requireBuffField } from '../core/201-config-5v5.js';
import { registerTargetFilter } from '../core/207-target-strategies.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { eventBus, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { resolveRoundStatGrants } from '../core/217-effect-handlers.js';
import { resolveDeaths } from '../core/211-battle-attack-steps.js';
import { stealShieldHalf } from './343-common-shield-steal.js';
import { SIGNAL_TYPES, FACT_TYPES, CAMP_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { pushInfo, pushSkillAnnounce, patchEntryFrozenShield, selfOrFindAlive, requireSkillParams, requireField } from './305-elite-helpers.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { resolveHanLiSaBurst } from './376-hanlisa-burst.js';
import { getPoisonPayload, setPoisonPayload, getEffectInstance, addEffectInstance, hasEffectInstance, updateEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
import { registerRoundInterludeWindowHook } from '../core/219-mechanic-registry.js';
import { getExtraShieldPool, setExtraShieldPool } from '../core/229-battle-shield-ops.js';
// 寒离飒强化/拳谱账本（原 state._hlsTaunt / _hlsTrueAbsorb / _hlsJiuYangDone / _hlsHanBingDone）
const _hlsLedgerOf = (u) => getEffectInstance(u, 'hlsLedger') || {};
const _setHlsLedger = (u, patch) => {
    if (getEffectInstance(u, 'hlsLedger')) updateEffectInstance(u, 'hlsLedger', patch);
    else addEffectInstance(u, 'hlsLedger', Object.assign({ owner: u.name, label: '寒离飒拳谱账本', taunt: false, trueAbsorb: false, jiuYangDone: false, hanBingDone: false, rounds: 0 }, patch));
};
const _getHlsCharging = (u) => {
    const inst = getEffectInstance(u, 'hlsCharging');
    return (inst && inst.phase) || 0;
};
const _setHlsCharging = (u, phase) => {
    const next = phase || 0;
    if (!next) {
        removeEffectInstance(u, 'hlsCharging');
        return 0;
    }
    if (getEffectInstance(u, 'hlsCharging')) updateEffectInstance(u, 'hlsCharging', { phase: next });
    else addEffectInstance(u, 'hlsCharging', { owner: u.name, label: '蓄意轰拳蓄力', phase: next, rounds: 0 });
    return next;
};
registerRoundInterludeWindowHook('hanlisaAimWindow', (units) => (
    (units || []).some(u => u && u.alive && _getHlsCharging(u) >= 2) ? { hanlisaAimWindow: true } : null
));

registerAbilityCard({
    id: 'hanLiSa.xuanMingHeiSha',
    owner: '寒离飒',
    label: '玄冥黑煞',
    onInstall(ctx) {
        const { A, B, log } = ctx;
        const self = ctx.holder;

            // 多实例化：认 self=本只寒离飒；仅 self 缺失/阵亡才回退全场找第一只。
            //   众志成城补员可召出同名第二只寒离飒，若仍 findAlive 取第一只，两张卡会各挂一套监听给同一只，九阳/寒冰双触发。
            const hls = selfOrFindAlive(self, [A, B], u => !!u.isHanLiSa);
            if (!hls) return;

            // 控制位移免疫·开局常驻（老板口径：被闪避反击/击退/换位只掉血不动窝；守卫在 core/212+214）
            hls.state._ctrlImmune = true;
            // 免疫毒素（2026-11-15 老板拍板）：蹦蹦寒毒/玄冥毒/白骨爪链全部对我不生效——
            //   消费点全覆盖（216 施加/319+331+339 tick/叠层），此处只设开关
            hls.state._immunePoison = true;
            // 免疫斩杀：无法被战士斩杀或白骨爪斩杀直接带走，只能被磨死
            hls.state._immuneExecute = true;
            // 蓄意轰拳爆发序号（fx/615 引擎直发与回放桥重放按 seq 去重）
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
                if (!ctx || !Array.isArray(ctx.log)) return null;
                // 蓄力是独立的一步（不攻击），必须自带分隔符自成一组，否则接在上一家攻击组屁股后面
                return pushSkillAnnounce(ctx.log, hls, '蓄力', note, { needsSeparator: true, voiceCue: { name: '寒离飒', event: 'charge' } });
            };
            // 头顶弹幕（「技能1/技能2 出手说明」）：复用灭绝反击/何太冲的
            //   SKILL_ANNOUNCE + floatText/floatUid 通道（render/419 → SKILL_FLOAT → fx/601 头顶放大上浮）；
            //   line:false → 不落战报行（战报行已由本击攻击组的 info 行承担）
            const announceFloat = (ctx, skillName, text) => {
                if (!ctx || !Array.isArray(ctx.log)) return;
                pushSkillAnnounce(ctx.log, hls, skillName, text, { line: false, floatText: text, floatUid: hls.uid });
            };

            // —— 专属海克斯「寒离飒强化」（buffs.hlsPower1）——
            //   ① 回合开始直接置相位 2（不再等普攻凑双拳）；轮到他行动时 phase 2 同样跳过行动并刷新普通护盾
            //   ② 回合开始获得 shieldPct×maxHp 普通护盾 + extraShieldPct×maxHp 独立护盾池（25% + 20%），独立池不刷新
            //   ③ 全场嘲讽本回合只打他；回合末走既有 ON_ROUND_END(===2) 爆发分支，盾一并清零
            //   ④ 本回合承伤桶按实际掉血全额计（HP_LOSS_APPLIED，不吃 bucketConvert）
            //   一场只触发一次（_hlsPowerUsed 是整场字段，跨局由 resetBattleTransientState 归零）。
            ctx.on(SIGNAL_TYPES.ON_ROUND_START, L.ROUND_START.XUANMING_POISON, (data) => {
                // 强化回合标记每回合先清：不依赖回合末清，防他本回合阵亡后标记残留
                if (getEffectInstance(hls, 'hlsLedger')) updateEffectInstance(hls, 'hlsLedger', { taunt: false, trueAbsorb: false });
                if (!hls.alive || hasEffectInstance(hls, 'hlsPowerUsed')) return;
                if ((_getHlsCharging(hls) || 0) !== 0) return;
                const myTeam = teamOf(hls, data.A, data.B);
                const activeBuffs = (myTeam && myTeam._activeBuffs) || [];
                if (!activeBuffs.some(b => b && b.key === BUFF_TYPES.HLS_POWER_1)) return;
                addEffectInstance(hls, 'hlsPowerUsed', { owner: hls.name, label: '寒离飒强化已触发', rounds: 0 });
                _setHlsCharging(hls, 2);   // 相位 2 = 强化蓄力且回合末爆发；轮到行动同样跳过并刷新普通盾
                _setHlsLedger(hls, { taunt: true, trueAbsorb: true });
                // 2026-11-18 老板拍板：起蓄盾 25% 最大生命（重置语义）+ 20% 独立护盾池（先扣普通盾，爆发清零）
                const powerShieldPct = requireBuffField('hlsPower1', 'shieldPct');
                const powerExtraPct = requireBuffField('hlsPower1', 'extraShieldPct');
                const powerShield = hls.maxHp * powerShieldPct;
                const powerExtraShield = hls.maxHp * powerExtraPct;
                // 动作播报优先：先落「强化起蓄」，再刷盾——否则 343 智取在刷盾瞬间 push，会排在动作播报前面
                const powerEntry = pushSkillAnnounce(data.log, hls, '寒离飒强化',
                    `🌀 寒离飒强化：立刻起蓄，获得 ${fmtNum(powerShield)} 点护盾（${Math.round(powerShieldPct * 100)}%）与 ${fmtNum(powerExtraShield)} 点独立护盾（${Math.round(powerExtraPct * 100)}%）；嘲讽全场敌人本回合只攻击他（实际掉血全额计入轰拳）`,
                    { floatText: '🌀强化', floatUid: hls.uid });
                setStateShield(hls, stealShieldHalf(hls, powerShield, A, B, { log: data.log }));
                setExtraShieldPool(hls, stealShieldHalf(hls, powerExtraShield, A, B, { log: data.log }));   // 独立池同样过偷盾（343 规则对称，2026-11-19 补）
                patchEntryFrozenShield(powerEntry, hls);
            });

            // 嘲讽：敌方攻击者的候选池强制收成寒离飒（core/209 每回合清过滤器，本组件 register 每回合重挂，id 幂等）
            registerTargetFilter('hanlisaPowerTaunt', (unit, candidates) => {
                if (!hls.alive || !_hlsLedgerOf(hls).taunt) return null;
                if (!unit || unit.camp === hls.camp) return null;      // 只约束敌方攻击者
                const hit = (candidates || []).find(u => u && u.uid === hls.uid);
                return hit ? [hit] : null;                              // 他不可选中（极端情况）时不干预，照默认打
            });

            // —— 普攻命中后：九阳 / 寒毒 / 解锁蓄力 ——
            ctx.on(SIGNAL_TYPES.HIT_CONFIRMED, L.HIT_CONFIRMED.HLS_JIUYANG, (data) => {
                if (data.unit !== hls) return;
                if (isStateLinkAttack(data.unit)) return;      // 额外/被动出手不计
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                const target = data.target;
                if (!target) return;

                // ①/② 每次普攻独立掷一次 50/50：出九阳（回最大生命 healPct）或出寒冰（给被打目标挂寒毒）；
                //   与「本循环是否触发过」无关，同一种可以连出多次
                if (getBattleRng().next() < requireField(jy, 'prob', '寒离飒.jiuYangQuan')) {
                    _setHlsLedger(hls, { jiuYangDone: true });   // 标记只为「凑齐解锁蓄力」，不锁技能
                    // 满血转护盾：rawOnly 拿打折后应发额度（不夹 maxHp 缺口），应发 − 实回 = 溢出，
                    //   进永久护盾 _permShield（与蓄力临时 _shield 分家，整场累积）
                    const rawNominal = Math.floor(hls.maxHp * requireField(jy, 'healPct', '寒离飒.jiuYangQuan'));
                    const nominal = previewHeal(hls, rawNominal, true);
                    // 实回按 core/217 HEAL handler 口径（先夹 maxHp 缺口、再打折），保证文案/飘字 = 血条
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
                    const jiuYangEntry = pushInfo(data, `<span class="gold">☀️ 寒离飒左拳·九阳：${healText}${shieldText}</span>`);
                    announceFloat(data, '左拳·九阳', `☀️ 左拳·九阳${heal > 0 ? ' +' + fmtNum(heal) : ''}${shieldGain > 0 ? ` 🛡+${fmtNum(shieldGain)}` : ''}`);
                    if (shieldGain > 0) {
                        setStatePermShield(hls, (getStatePermShield(hls) || 0) + stealShieldHalf(hls, shieldGain, A, B, { log: data.log }));
                        patchEntryFrozenShield(jiuYangEntry, hls);
                    }
                // ② 右拳·寒冰：另 50% —— 给被打目标挂寒毒
                } else {
                    _setHlsLedger(hls, { hanBingDone: true });   // 「已出寒冰」计数照记，只不挂毒
                    // 死亡即时剔除（2026-11-19 老板报）：这一击已把目标打进待死（hp 归零，alive 还没翻）
                    //   → 不再给尸体上寒毒、不再飘「寒气入体」。
                    if (isEffectivelyAlive(target)) {
                        // 免疫毒素（庄铮·断锤形态）：完全不上寒毒
                        if (isImmuneTo(target, 'poison')) {
                            poisonBlockedByHook(target, { stateKey: '_hlsHanDu', declarations: data.declarations, log: data.log });
                            pushInfo(data, `<span class="gold">❄️ 寒离飒右拳·寒冰：${target.name} 免疫寒气（断锤形态）</span>`);
                            announceFloat(data, '右拳·寒冰', '🚫 免疫寒气');
                        } else {
                            const prev = getPoisonPayload(target, '_hlsHanDu');
                            const stacks = (prev && prev.remaining > 0 && prev.stacks > 0 ? prev.stacks : 0) + 1;
                            const hbDuration = requireField(hb, 'duration', '寒离飒.hanBingShenZhang');
                            const hbDots = requireField(hb, 'dotPercents', '寒离飒.hanBingShenZhang');
                            setPoisonPayload(target, '_hlsHanDu', { remaining: hbDuration, dotPercents: [...hbDots], stacks }, hls.name);
                            const pctText = Math.round((hbDots[0] || 0) * 100);
                            pushInfo(data, `<span class="gold">❄️ 寒离飒右拳·寒冰：${target.name} 寒气入体（${hbDuration} 回合，每回合 ${pctText}%×${stacks} 层最大生命）</span>`);
                            announceFloat(data, '右拳·寒冰', '❄️ 右拳·寒冰');
                        }
                    }
                }

                // ③ 凑齐两种（九阳 + 寒冰各至少出过一次）→ 本击结束即起蓄力（普攻照打，蓄力从下一回合开始）
                const hlsL = _hlsLedgerOf(hls);
                if (hlsL.jiuYangDone && hlsL.hanBingDone && (_getHlsCharging(hls) || 0) === 0) {
                    if (xl.shieldPct == null) throw new Error('缺技能参数: 寒离飒.xuLi.shieldPct');
                    const shield = hls.maxHp * xl.shieldPct;
                    // 护盾改成「重置为上限值」而非累加：起手 / 蓄力回合 / 被雄鹰恢复 三处都刷到
                    //   maxHp×shieldPct，不会叠成 60%/90%。
                    const chargeEntry = pushInfo(data, `<span class="gold">🌀 寒离飒起手蓄力：获得 ${fmtNum(shield)} 点护盾（下回合凝聚）</span>`);
                    Object.assign(hls.state, { _shield: stealShieldHalf(hls, shield, A, B, { log: data.log }) });
                    _setHlsCharging(hls, 1);
                    patchEntryFrozenShield(chargeEntry, hls);
                }
            });

            // —— 承伤桶单监听（2026-11-21 老板拍板：承伤期间所有实扣伤害都进桶——毒掉血/圣火令/反弹/溅射/白骨爪…）——
            // 全部伤害统一走 core/214 applyStatChange 咽喉广播实扣值（HP_LOSS_APPLIED），
            // 旧 AFTER_DAMAGE_APPLIED / CLAW_DAMAGE_APPLIED 两个入桶口同日撤除防双计。
            // 强化回合真转化 = 实际伤害全额（不再用攻击力代伤——有的角色伤害比攻击力高，代伤会少算）
            ctx.on(SIGNAL_TYPES.HP_LOSS_APPLIED, 50, (data) => {
                if (data.target !== hls) return;
                if (!(data.dmg > 0)) return;
                const arr = (getEffectInstance(hls, 'hlsTakenWindow') || {}).items;
                if (Array.isArray(arr) && arr.length > 0) {
                    arr[arr.length - 1] += Math.floor(data.dmg * (_hlsLedgerOf(hls).trueAbsorb ? 1 : xl.bucketConvert));
                }
            });

            // —— 护盾吸收播报（承伤累计已迁 HP_LOSS_APPLIED 单监听，2026-11-21 老板拍板）——
            ctx.on(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, L.AFTER_DAMAGE_APPLIED.LEECH + 3, (data) => {
                if (data.target !== hls) return;
                // core/212 写在本击的 absorbed 量：谁的日志归谁——护盾吸收是寒离飒的承伤反应，
                //   不再插进攻击者的攻击组（pushInfo），改为紧跟本击攻击组之后的独立播报行
                if (hls.state._shieldAbsorbed > 0) {
                    const absVal = Math.round(hls.state._shieldAbsorbed);
                    pushSkillAnnounce(data.log, hls, '护盾吸收', `🛡️ 寒离飒护盾吸收 ${absVal} 点伤害（剩余 ${Math.floor(getStateShield(hls) || 0)}）`);
                }
            });

            // ——低血双拳：血量 < doublePunchHpPct 时 doublePunchProb 概率追加一拳 ——
            //   走 extraRequests（core/209 AFTER_ATTACK 口统一执行），第二拳是完整独立攻击：
            //   独立选敌（targetUid=null，第一下打死就换人）、独立命中/伤害、独立触发九阳/寒冰。
            //   reason 刻意不进 LINK_REASONS —— 否则会被置 _isLinkAttack，技能特效 handler 首行就 return。
            //   用 _linkReason=='hanlisaDouble' 防第二拳递归再触发（同一回合可多次触发，不设每回合次数上限）。
            ctx.on(SIGNAL_TYPES.AFTER_ATTACK, 12, (data) => {
                if (data.unit !== hls || !hls.alive) return;
                if (isStateLinkAttack(hls)) return;
                if (hls.state._linkReason === 'hanlisaDouble') return;
                const hpPct = hls.maxHp > 0 ? hls.hp / hls.maxHp : 1;
                if (hpPct >= xl.doublePunchHpPct) return;
                if (getBattleRng().next() >= xl.doublePunchProb) return;
                if (!data.extraRequests) data.extraRequests = [];
                data.extraRequests.push({
                    unit: hls,
                    targetUid: null,
                    reason: 'hanlisaDouble',
                    actedMode: 'restore',
                    actedSnapshot: isActed(hls),
                    priority: 12
                });
                pushSkillAnnounce(data.log, hls, '双拳', `👊👊 寒离飒双拳齐出！（生命 ${Math.floor(hls.hp)}/${Math.floor(hls.maxHp)}）`, { floatText: '👊👊', floatUid: hls.uid });
            });

            // —— 蓄力回合：跳过行动（core/210 声明通道，产 PASS 行）——
            //   相位 1 → 本回合首次轮到：skip、转 3（已跳过，等回合末爆发）、护盾刷到上限。
            //   相位 3 → 已跳过又被雄鹰恢复行动力：仍 skip（不打人），攻击力原值累加进轰拳基数，护盾再刷。
            //   相位 2 属「寒离飒强化」路径（ON_ROUND_START 直接置 2，轮到行动同样跳过并刷新 25% 盾），由下方分支处理。
            ctx.on(SIGNAL_TYPES.BEFORE_ACTION_SELECT, L.BEFORE_ACTION.BUTTERFLY_SKIP, (data) => {
                if (data.unit !== hls) return;
                const charging = _getHlsCharging(hls) || 0;
                // 相位 2（强化蓄力）也跳过行动（2026-11-18 老板拍板：蓄力期间不该还能攻击），与普通蓄力同轨产 PASS
                if (charging !== 1 && charging !== 2 && charging !== 3) return;
                data.declaration.skip = true;
                // 2026-11-18 老板拍板：轮到行动（虽不出手）往承伤桶记一笔自己的攻击力——全额入桶，不吃 bucketConvert 折扣
                const addAtkEntry = () => {
                    const arr = (getEffectInstance(hls, 'hlsTakenWindow') || {}).items;
                    if (Array.isArray(arr) && arr.length > 0) arr[arr.length - 1] += Math.floor(getStat(hls, 'atk'));
                };
                if (xl.shieldPct == null) throw new Error('缺技能参数: 寒离飒.xuLi.shieldPct');
                if (charging === 2) {
                    const powerShieldPct = requireBuffField('hlsPower1', 'shieldPct');
                    const powerShield = hls.maxHp * powerShieldPct;
                    // 动作播报优先：先落「强化蓄力中」，再刷盾——智取须排在蓄力播报之后
                    const chargeEntry = announce({ log: data.log }, `🌀 ${hls.name} 强化蓄力中（本回合不行动，攻击力记入轰拳基数，回合末爆发，护盾刷新为 ${fmtNum(powerShield)} 点）`);
                    // 轮到行动刷新 25% 盾（与普通蓄力同「重置为上限」语义）；20% 独立池不刷新
                    setStateShield(hls, stealShieldHalf(hls, powerShield, A, B, { log: data.log }));
                    patchEntryFrozenShield(chargeEntry, hls);
                    addAtkEntry();
                    _setHlsCharging(hls, 3);
                    return;
                }
                let chargeEntry = null;
                if (charging === 1) {
                    _setHlsCharging(hls, 3);
                    addAtkEntry();
                    chargeEntry = announce({ log: data.log }, `🌀 ${hls.name} 蓄力中（本回合不行动，攻击力记入轰拳基数，护盾刷新）`);
                } else {
                    const atkBonus = Math.floor(getStat(hls, 'atk'));
                    { const hb = getEffectInstance(hls, 'hlsChargeBonus'); addEffectInstance(hls, 'hlsChargeBonus', { owner: hls.name, label: '寒冰额外基数', amount: ((hb && hb.amount) || 0) + atkBonus, rounds: 0 }); }
                    chargeEntry = announce({ log: data.log }, `🌀 ${hls.name} 被恢复行动力，继续蓄力：攻击力 +${fmtNum(atkBonus)} 计入轰拳基数，护盾刷新`);
                }
                // 动作播报已落地，最后才刷盾（343 智取在刷盾时 push，天然排在本动作之后）；刷完回填快照让护盾条同帧刷新
                setStateShield(hls, stealShieldHalf(hls, hls.maxHp * xl.shieldPct, A, B, { log: data.log }));
                patchEntryFrozenShield(chargeEntry, hls);
            });

            // —— 回合开始：寒毒 tick + 承伤桶滚动（蓄意轰拳结算已迁 ON_ROUND_END·forced:true，V2.1）——
            ctx.on(SIGNAL_TYPES.ON_ROUND_START, L.ROUND_START.XUANMING_POISON + 1, (data) => {
                const allUnits = [...(data.A || []), ...(data.B || [])];

                // 低血双拳不再设每回合次数上限（同一回合每次攻击均可触发）

                // 寒毒结算（本组件自管，不依赖鹿杖客是否在场）
                allUnits.forEach(u => {
                    if (!u.alive) return;
                    // 免疫毒素（庄铮·断锤形态/防化弟子）：毒抹掉（抑疗随之消失），回调防化记账
                    if (isImmuneTo(u, 'poison')) {
                        const it = getPoisonPayload(u, '_hlsHanDu');
                        if (it && it.remaining > 0) {
                            setPoisonPayload(u, '_hlsHanDu', null);
                            poisonBlockedByHook(u, { stateKey: '_hlsHanDu', declarations: data.declarations, log: data.log, A: data.A, B: data.B });
                        }
                        return;
                    }
                    const st = getPoisonPayload(u, '_hlsHanDu');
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
                const prevTw = getEffectInstance(hls, 'hlsTakenWindow');
                const arr = prevTw && Array.isArray(prevTw.items) ? prevTw.items.slice() : [];
                arr.push(0);
                addEffectInstance(hls, 'hlsTakenWindow', { owner: hls.name, label: '承伤窗口', items: arr.slice(-3), rounds: 0 });
                hls.state._shieldAbsorbed = 0;
            });

            // —— 蓄意轰拳结算：结算体已拆至 modules/376-hanlisa-burst.js（ON_ROUND_END·forced:true）——
            ctx.on(SIGNAL_TYPES.ON_ROUND_END, L.ROUND_END.HANLISA_BURST, (data) => {
                resolveHanLiSaBurst({ hls, xl, A, B, data, nextSeq: () => ++burstSeq });
            });
    }
});
