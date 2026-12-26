// modules/378-xiaozhao-qiankun-derived.js — 小昭·姊「乾坤衍生」两路声明（常规战前 + 白骨爪逐爪），从 modules/322 拆出
// 预估字节数：约 7.6 KB（7780 字节）
export const VER = 'modules/378-xiaozhao-qiankun-derived.js V1.0.0';
import { hasHeroFlag } from '../core/202-unit.js';
import { getBenefitTargets } from '../core/203-battle-utils.js';
import { applyStatChange, refreshMaxHp, getBattleRng, addMod, getStat, recordHpAudit, previewHeal } from '../core/214-battle-shared.js';
import { EFFECT_TYPES } from '../infra/101-event-bus.js';
import { FACT_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { findAlive, requireSkillParams, emitHpChange } from './305-elite-helpers.js';
import { isControlled } from '../core/218-state-keys.js';

// 乾坤衍生减伤：dmg × 目标def / defToReduce%，保留一位小数。
export function calcQianKunReduce(dmg, defStat, s) {
    const raw = dmg * defStat / (s.defToReduce * 100);
    return Math.round(raw * 10) / 10;
}

export function submitXiaoZhaoQianKunDerivedDeclaration(A, data) {
    const abl = globalThis.MING_ABLATION || {};
    if (abl.noQianKun) return;   // 831 消融实验室：乾坤衍生总闸（三子集全关，831）
                const xiaoZhao = findAlive(A, u => !!hasHeroFlag(u, 'isXiaoZhaoSister'), u => !isControlled(u));
                if (!xiaoZhao) return;
                const zhang = findAlive(A, u => !!hasHeroFlag(u, 'isZhang'));
                if (zhang) return;
                const target = data.target;
                if (!target || target.camp !== CAMP_TYPES.ALLY) return;
                const atkStat = data.unit ? getStat(data.unit, 'atk') : 0;
                const defStat = getStat(target, 'def');
                const dmg = data.unit ? atkStat * (atkStat / (atkStat + defStat)) : 0;
                const s = requireSkillParams('小昭', 'qianKunDerived');
                let reduce = null;
                if (!abl.noQianKunReduce) {
                    reduce = calcQianKunReduce(dmg, defStat, s);
                    if (!data.declarations) data.declarations = [];
                    data.declarations.push({
                        type: EFFECT_TYPES.DMG_REDUCTION,
                        value: reduce,
                        source: xiaoZhao,
                        logText: null
                    });
                }
                // 姐姐附身中不再吃乾坤衍生：附身=趴在宿主头顶的蝶形态（_flyMode='butterfly'），
                //   不是地面作战单位，治疗/加攻候选池排除她；未附身（地面正常站位）时仍可被选中（老板拍板）
                // 受益池收编 getBenefitTargets（03 裁判）：此前只排蝶/蛛，垂死、妹蛛 _spiderFlying、
                //   FSM 附身、标记不可选都没排——与打人门禁同口径后这些一律不进池
                const aliveAllies = getBenefitTargets(A);
                if (aliveAllies.length > 0) {
                    const rng = getBattleRng();
                    const healTarget = aliveAllies[rng.nextInt(0, aliveAllies.length - 1)];
                    // 实际落地值（截脉/寒毒打折后）只用于飘字/审计；
                    //   落账仍传原值——applyStatChange 内部会打折，传 preview 会二次打折
                    const atkTarget = aliveAllies[rng.nextInt(0, aliveAllies.length - 1)];
                    let heal = null, atkGain = null;
                    if (!abl.noQianKunHeal) {
                        const healRaw = Math.max(1, Math.floor(getStat(healTarget, 'def') * s.defToHeal));   // V1.0.6 乘法口径：defToHeal 即回血比例
                        heal = previewHeal(healTarget, healRaw);
                        applyStatChange(healTarget, 'hp', healRaw, xiaoZhao, '乾坤衍生治疗');
                        // 审计账本：记进 unit._audit.hp，零行为副作用
                        recordHpAudit(healTarget, 'qianKunHeal', heal, '乾坤衍生治疗'); // 账本记实际落地值（与 fact heal 同口径；白骨爪路径已同口径）
                    }
                    if (!abl.noQianKunAtk) {
                        atkGain = Math.max(1, Math.floor(getStat(atkTarget, 'def') * s.defToAtk));     // V1.0.6 乘法口径：defToAtk 即加攻比例
                        // 属性只算不存：加攻改走 addMod 词条（原 applyStatChange 写 unit.atk 对 getStat 无效，
                        //   真正生效的是紧随的 state._baseAtk += —— 直改基数、绕过词条系统）
                        addMod(atkTarget, 'atk', { source: '乾坤衍生', value: atkGain, ttl: 'permanent', group: 'qianKunDerived', op: 'add', kind: 'passive' });
                        // 体检 T-MAIN-1124 #2：加词条同点补 STAT_CHANGE_APPLY 声明（group 用实际词条组名），
                        //   否则账本有 atk 词条、声明侧为 0（声明与账本不同源）。ttl 永久、op add，与 addMod 入参同值。
                        if (data.log) {
                            data.log.push({ factType: FACT_TYPES.STAT_CHANGE_APPLY, data: { unitName: atkTarget.name, unitUid: atkTarget.uid, camp: atkTarget.camp, field: 'atk', delta: atkGain, group: 'qianKunDerived' } });
                        }
                        emitHpChange(atkTarget);
                    }
                    // 记账随 beforeDamageCalc 事件 data 携带，由 12 calcFinalDamage 收入 dmgCalc 返回，不落 unit
                    if (!data._derivedEntries) data._derivedEntries = [];
                    data._derivedEntries.push({
                        factType: FACT_TYPES.QIAN_KUN_DERIVED,
                        data: {
                            targetName: target.name,
                            reduce,
                            healTargetName: healTarget.name,
                            heal,
                            atkTargetName: atkTarget.name,
                            atkGain,
                            healTargetUid: healTarget.uid,
                            atkTargetUid: atkTarget.uid
                        }
                    });
                }
            }

export function submitClawQianKunDerived(A, data) {
    const abl = globalThis.MING_ABLATION || {};
    if (abl.noQianKun) return;   // 831 消融实验室：乾坤衍生总闸（白骨爪通道）
                const xiaoZhao = findAlive(A, u => !!hasHeroFlag(u, 'isXiaoZhaoSister'), u => !isControlled(u));
                if (!xiaoZhao) return;
                const zhang = findAlive(A, u => !!hasHeroFlag(u, 'isZhang'));
                if (zhang) return;
                const target = data.target;
                if (!target || target.camp !== CAMP_TYPES.ALLY) return;
                const s = requireSkillParams('小昭', 'qianKunDerived');
                // 减伤半：基数=本爪实际伤害（老板拍板——不再拿攻击者普攻名义伤害算，
                //   否则 0.6 的爪吃 2 点减伤直接归零）。爪小 → 套公式不足 1 → 保底取 1（最低限值），
                //   实际效果：小爪被吃光、斩杀刀减 1 无关痛痒，乾坤衍生的肉在治疗+加攻上。斩杀照杀不减。
                //   V1.0.9：noQianKunReduce 时减伤整段跳过（不写回 payload.reduce，白骨爪照扣全额）
                let reduce = 0;
                if (!abl.noQianKunReduce && !data.noReduce) {
                    const defStat = getStat(target, 'def');
                    reduce = calcQianKunReduce(data.dmg, defStat, s);
                    data.reduce = reduce;
                }
                const aliveAllies = getBenefitTargets(A);
                if (aliveAllies.length === 0) return;
                const rng = getBattleRng();
                const healTarget = aliveAllies[rng.nextInt(0, aliveAllies.length - 1)];
                const atkTarget = aliveAllies[rng.nextInt(0, aliveAllies.length - 1)];
                // 掷骰照常消耗（序列保序），只跳过生效
                let heal = null, atkGain = null;
                if (!abl.noQianKunHeal) {
                    const healRaw = Math.max(1, Math.floor(getStat(healTarget, 'def') * s.defToHeal));   // V1.0.6 乘法口径：defToHeal 即回血比例
                    heal = previewHeal(healTarget, healRaw);
                    applyStatChange(healTarget, 'hp', healRaw, xiaoZhao, '乾坤衍生治疗');
                    recordHpAudit(healTarget, 'qianKunHeal', heal, '乾坤衍生治疗');
                }
                if (!abl.noQianKunAtk) {
                    atkGain = Math.max(1, Math.floor(getStat(atkTarget, 'def') * s.defToAtk));     // V1.0.6 乘法口径：defToAtk 即加攻比例
                    addMod(atkTarget, 'atk', { source: '乾坤衍生', value: atkGain, ttl: 'permanent', group: 'qianKunDerived', op: 'add' , kind: 'passive' });
                    // 白骨爪路线补 STAT_CHANGE_APPLY 声明（与常规通道 L126-130 同口径）：
                    //   走 derivedEntries（payload 无 log 字段，不能 data.log.push）；
                    //   由 core/209 把本条随爪击条目落进攻击组 entries，规则238 从 facts 读得到。
                    //   derivedEntries 初始化在本块之后，此处先就地兜底初始化再 push。
                    (data.derivedEntries || (data.derivedEntries = [])).push({ factType: FACT_TYPES.STAT_CHANGE_APPLY, data: {
                        unitName: atkTarget.name, unitUid: atkTarget.uid, camp: atkTarget.camp,
                        field: 'atk', delta: atkGain, group: 'qianKunDerived'
                    } });
                    emitHpChange(atkTarget);
                }
                if (!data.derivedEntries) data.derivedEntries = [];
                const entryData = {
                    targetName: target.name,
                    healTargetName: healTarget.name,
                    heal,
                    atkTargetName: atkTarget.name,
                    atkGain,
                    healTargetUid: healTarget.uid,
                    atkTargetUid: atkTarget.uid
                };
                if (reduce > 0) entryData.reduce = reduce;
                data.derivedEntries.push({ factType: FACT_TYPES.QIAN_KUN_DERIVED, data: entryData });
            }
