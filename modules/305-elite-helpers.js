// modules/305-elite-helpers.js — 精英组件公共骨架（找人 / 缺参 / 血量广播 / 推 fact / 播报 / 职业加成 / 换职业）
// 预估字节数：约 17.6 KB（约 18000 字节）
// V2.3.0 | 2026-12-29 版本日志补登：对齐已抬升的 VER 2.3.0（本轮核心改动为架构迁移/拆分收口）
// V1.1.0 | 2026-12-26 阶段 2.3：findAlive/selfOrFindAlive 支持谓词 matcher，旧字符串字段名兼容过渡
// V2.2.0 | 2026-12-25 战报时刻快照补 shield（四池合计 getUnitShieldTotal）；pushInfo/pushSkillAnnounce/pushGroupTailAnnounce 返回条目；新增 patchEntryFrozenShield 供「先播报后刷盾」即时回填，护盾条当行刷新不再等下一步
import { getRoleBonus } from '../core/202-unit.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
import { registerAirborneStateProvider } from '../core/219-mechanic-registry.js';
import { getSkillParams } from '../core/201-config-5v5.js';
import { addMod, refreshMaxHp, emitHpChange, getStat, applyStatChange, previewHeal, recordHpAudit, getUnitShieldTotal } from '../core/214-battle-shared.js';
// 截脉/寒毒抑疗原因清单（core/217 导出）：回春术战报要写「回复 N（点穴截脉（回复-33%），原 M）」
import { healModReasons } from '../core/217-effect-handlers.js';
// pushFact 实作已下移 infra/102（V6.1.6）：core 层也要推 fact，放 modules 层底层够不到。
import { pushFact, fmtHp } from '../infra/102-core-utils.js';
// UNIT_EVENT_TYPES 随 emitHpChange 下移 core/214 一并移除（本文件不再直接发事件）
import { STATE_CHANGE_TYPES, FACT_TYPES, SIGNAL_TYPES, STACK_RULES } from '../infra/106-battle-enums.js';
import { eventBus } from '../infra/101-event-bus.js';
import { canStackWith } from '../core/203-battle-utils.js';
// 战报归组作用域（113 规范）：回合开始/收尾段第一条播报自动独立成段
import { consumeBreakFlag } from '../infra/113-report-scope.js';
import { emitStateChange } from '../infra/108-state-change.js';
// 血量/攻防广播入口的唯一实现在 core/214（V6.4.8 下移）：core 是最底层业务层，放这里 core 够不到。
//   本文件只做转口，保持 modules 以上层的既有 import 路径不变。
//   ★ 必须 import 建本地绑定后再 export：`export {x} from` 不建本地名，switchRoleOnly 内部调会 undefined。
export { emitHpChange, pushFact };

export const VER = 'modules/305-elite-helpers.js V2.4.0';
// V2.4.0 | 2027-01-02 第十九批：新增飞行/附身形态 effect 实例 flightState 读写口（getFlightState/setFlightState），并向 219 注册 airborneState 提供者

// 技能发动统一出口（2026-12-13 阶段 B）：机制「核心效果真正落地」时调一次，冷谦冷面寒铁据此咬人。
//   skillKey 用 content mechanics[].type 或技能键，冷谦日志要写清「咬的是哪个技能」。
//   不占位不兜底：unit 死了/为空直接不推，避免死亡单位触发二次结算。
export function emitSkillActivated(unit, skillKey, log, extra) {
    // 计数口径（2026-12-15 B-1 对账）：[推] 必须在 alive 守卫之后打，否则「施法者已死被丢」会被误读成漏咬。
    if (!unit || !unit.alive) {
        if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[吞] ${skillKey} ${unit && unit.name} alive=${unit && unit.alive}`);
        return;
    }
    if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[推] ${skillKey} ${unit && unit.name}`);
    eventBus.emit(SIGNAL_TYPES.SKILL_ACTIVATED, {
        unit,
        unitUid: unit.uid,
        unitName: unit.name,
        camp: unit.camp,
        skillKey,
        log,
        ...(extra || {})
    });
}

// 往本击攻击组（ATTACK fact 的 data）里追加一行文本。
//   攻击组不存在（技能在组外触发）时静默跳过——行为与抽离前 5 份内联实现一致。
// B 方案（2026-11-12）：每行 entry 带「时刻攻防血快照」（攻击者 + 目标），
//   player/509 播到本行时立即同步 store，解「殷天正老当益壮加攻防，UI 直到组末才跳变」的视觉延迟。
export function pushInfo(data, text, extra) {
    if (data && data.group && data.group.data && data.group.data.entries) {
        const entry = { type: 'info', text };
        if (extra && extra.voiceCue) {
            try { Object.defineProperty(entry, 'voiceCue', { value: extra.voiceCue, enumerable: false }); } catch (e) {}
        }
        // 与 pushSkillAnnounce 同口径：未显式指定时按作用域自动判定（113 规范）
        if (consumeBreakFlag()) entry.needsSeparator = true;
        const snap = [];
        const trySnap = (u) => {
            if (!u || !u.uid) return;
            snap.push({
                uid: u.uid,
                atk: getStat(u, 'atk'), def: getStat(u, 'def'),
                maxHp: getStat(u, 'maxHp'), hp: u.hp, alive: u.alive,
                shield: getUnitShieldTotal(u)
            });
        };
        trySnap(data.unit);
        if (data.target && (!data.unit || data.target.uid !== data.unit.uid)) trySnap(data.target);
        if (snap.length > 0) entry._entryFrozen = snap;
        data.group.data.entries.push(entry);
        return entry;
    }
}

// 登记一套职业加成词条（atk/def/maxHp 各 +bonus），并同步 maxHp。
//   group 必须由调用方传：体检对照器按 group 隔离比对「声明 vs 账本」，统一成一个会破契约
//   （何太冲=heTaichongRed、唐文亮=twDash）。返回 bonus 供调用方发数值声明 fact。
export function applyRoleBonusMods(unit, role, label, group) {
    const bonus = getRoleBonus(role);
    addMod(unit, 'atk', { source: label, value: bonus.atk, ttl: 'permanent', group, op: 'add', kind: 'passive' });
    addMod(unit, 'def', { source: label, value: bonus.def, ttl: 'permanent', group, op: 'add' , kind: 'passive' });
    addMod(unit, 'maxHp', { source: label, value: bonus.maxHp, ttl: 'permanent', group, op: 'add' , kind: 'passive' });
    refreshMaxHp(unit, null, label);
    return bonus;
}

// 换职业 + 广播（HP_CHANGE 让 UI 重画攻防，ROLE_CHANGED 走 infra/108 状态变更通道）。
//   不含任何 addMod：加成本身走 applyRoleBonusMods，调用时序由各角色自己掌握
//   （何太冲 switchRole 内嵌加成，唐文亮 doDash 是「先加成、再打 fact、后换职业」两步）。
export function switchRoleOnly(unit, role, label, outLog) {
    unit.role = role;
    emitHpChange(unit, { role });
    emitStateChange(unit, STATE_CHANGE_TYPES.ROLE_CHANGED, { newRole: role }, outLog);
}

// ---------- 骨架：通用动作 ----------

// 找队伍里满足条件的活人。teams 可传单队（数组）或多队（[A, B]）。
//   matcher 推荐传谓词 u => !!u.isX / hasUnitFlag(u, ...)；仍兼容旧字符串字段名（过渡期）。
//   predicate 可选，叠加额外条件（如 !u.state._stunned）；不传即「活着 + 命中 matcher」。
//   传空队 / null 返回 null，不抛错（与原 .find 行为一致）。
export function findAlive(teams, matcher, predicate) {
    if (!teams) return null;
    const lists = Array.isArray(teams[0]) ? teams : [teams];
    const hitFn = typeof matcher === 'function' ? matcher : (u => !!(u && u[matcher]));
    for (const list of lists) {
        if (!list) continue;
        const hit = list.find(u => u && hitFn(u) && u.alive && (!predicate || predicate(u)));
        if (hit) return hit;
    }
    return null;
}

// 出手者本人优先；本人不在/已阵亡才按标记找。
//   与原手写 `(self && self.alive) ? self : ...` 完全等价。
export function selfOrFindAlive(self, teams, matcher, predicate) {
    if (self && self.alive) return self;
    return findAlive(teams, matcher, predicate);
}

// 读技能参数并强制存在：缺键直接炸。
//   全项目「配置缺键显式抛错、不回落」的唯一入口；错误文案与原手写逐字一致。
export function requireSkillParams(characterName, skillKey) {
    const params = getSkillParams(characterName, skillKey);
    if (params == null) throw new Error(`缺技能参数: ${characterName}.${skillKey}`);
    return params;
}

// 取二级键并强制存在（如 params.atkHalfRatio / params.minReduce）。
//   context 传「角色.技能」，报错文案与 requireSkillParams 同格式。
export function requireField(obj, field, context) {
    const v = (obj == null) ? null : obj[field];
    if (v == null) throw new Error(`缺技能参数: ${context}.${field}`);
    return v;
}

// 推一条 fact。log 为空静默跳过。
//   ★ 实作已下移 infra/102（V6.1.6）并在文件头转口；此处不再保留本地副本。

// 广播单位数值变化（UI 重画攻防血）：固定 5 字段，extra 追加或覆盖。
//   ★ 实作已下移 core/214（V6.4.8）并在文件头上方转口；此处不再保留本地副本。

// 往 log 里推一条技能播报（SKILL_ANNOUNCE）。基础 5 字段固定，额外字段（floatText/floatUid/
//   line:false/grants/swap/dot/eggAtkDelta/eggDefDelta/pangDefGain…）走 extra 展开；
//   extra 里的同名字段会覆盖基础值（例：hetaichong 箭靶标记的 camp 需覆盖为施法者阵营）。
//   log 为空时静默跳过（与各原调用点的 if (log) 保护一致）。
// 技能名 → 稳定 label：体检规则不靠中文文案匹配（文案随时可改），一律认这个英文短标识。
//   333-339 新精英此前只有 skillName 中文，规则只能扒 note 文本；新增技能在此登记一行即可。
const SKILL_LABELS = {
    '癫': 'crazy',
    '吸星大法': 'absorb',
    '妙手回春': 'healAlly',
    '现原形': 'yuanZhen',
    '断锤三式': 'zhuangZheng',
    '双面观音': 'pengYingYu'
};

export function pushSkillAnnounce(log, unit, skillName, note, extra) {
    if (!log || !unit) return null;
    const extraCopy = extra ? { ...extra } : null;
    const voiceCue = extraCopy && extraCopy.voiceCue;
    if (extraCopy) delete extraCopy.voiceCue;
    const item = {
        factType: FACT_TYPES.SKILL_ANNOUNCE,
        data: {
            unitName: unit.name,
            unitUid: unit.uid,
            camp: unit.camp,
            skillName,
            label: SKILL_LABELS[skillName] || skillName,
            note,
            ...(extraCopy || {}),
            // 未显式指定时按作用域自动判定：回合开始/收尾段的第一条独立成段，单位出手中的播报粘住（113 规范）
            needsSeparator: (extraCopy && 'needsSeparator' in extraCopy) ? extraCopy.needsSeparator : (consumeBreakFlag() || undefined)
        }
    };
    // 结构化语音提示挂非枚举属性：不改变战报 JSON / 快照，只给 305 voiceOnFact 精准读取
    if (voiceCue) {
        try { Object.defineProperty(item, 'voiceCue', { value: voiceCue, enumerable: false }); } catch (e) {}
    }
    // B 方案：公告也挂时刻快照（有些机制只走 pushSkillAnnounce 不走 pushInfo，如鹰王威压飘字）。
    //   line:false 的公告不落行，fact 走 null 分支跳过播放，_entryFrozen 也不会被消费，无害。
    if (unit.uid) {
        item._entryFrozen = [{
            uid: unit.uid,
            atk: getStat(unit, 'atk'), def: getStat(unit, 'def'),
            maxHp: getStat(unit, 'maxHp'), hp: unit.hp, alive: unit.alive,
            shield: getUnitShieldTotal(unit)
        }];
    }
    log.push(item);
    return item;
}

// 把「结果类」技能播报追加到本次动作的攻击组末尾。
//   背景：render/407 把攻击组 entries 里的 SKILL_ANNOUNCE 当「报幕」提到组首（leadEntries），
//   只适合「出手开场白」；而「挨打加攻 / 箭靶标记 / 峨眉守望」是本次结算的结果，必须排在伤害行之后。
//   所以这里给条目打 tailEntry 标记，render/407 见到它就不再提到组首，保持 entries 原顺序（组尾）。
//   为什么是 push 不是 unshift：报幕才进组首，结果类必须进组尾。
//   拿不到组（如智取拦截的是别人的动作、无 data.group）→ 退回普通 pushSkillAnnounce，保持旧行为。
export function pushGroupTailAnnounce(group, unit, skillName, note, extra = {}, log = null) {
    if (group && group.data && Array.isArray(group.data.entries)) {
        const extraCopy = extra ? { ...extra } : null;
        const voiceCue = extraCopy && extraCopy.voiceCue;
        if (extraCopy) delete extraCopy.voiceCue;
        const item = {
            factType: FACT_TYPES.SKILL_ANNOUNCE,
            data: {
                unitName: unit.name,
                unitUid: unit.uid,
                camp: unit.camp,
                skillName,
                label: SKILL_LABELS[skillName] || skillName,
                note,
                ...(extraCopy || {}),
                needsSeparator: false
            },
            tailEntry: true
        };
        if (voiceCue) {
            try { Object.defineProperty(item, 'voiceCue', { value: voiceCue, enumerable: false }); } catch (e) {}
        }
        // 与 pushSkillAnnounce 同口径：挂时刻快照，UI 播到本行即时同步攻防血盾
        if (unit.uid) {
            item._entryFrozen = [{
                uid: unit.uid,
                atk: getStat(unit, 'atk'), def: getStat(unit, 'def'),
                maxHp: getStat(unit, 'maxHp'), hp: unit.hp, alive: unit.alive,
                shield: getUnitShieldTotal(unit)
            }];
        }
        group.data.entries.push(item);
        return item;
    }
    return pushSkillAnnounce(log, unit, skillName, note, extra);
}

// 先播报、后刷盾的路径（寒离飒蓄力/强化/九阳溢出）用：盾落账后把该条快照的 shield 回填为最新四池合计，
//   播放层播到这一行时顺手把 _frozen.shield 刷进 store，护盾条与战报同帧更新（不再等下一步 syncStoreFromStep）。
export function patchEntryFrozenShield(entry, unit) {
    if (!entry || !unit || !unit.uid || !Array.isArray(entry._entryFrozen)) return;
    const total = getUnitShieldTotal(unit);
    for (const f of entry._entryFrozen) {
        if (f && f.uid === unit.uid) f.shield = total;
    }
}

// ---------- 回春术（唐文亮 / 崆峒弟子共用一套，禁止各写一份） ----------
// 叠层：存于 core/248 效果实例 huiChun.stacks（每层 remaining 起始 = rounds），不立即回血。
//   回血统一由 tickHuiChun 在「行动完那一刻」（ON_UNIT_ACTED）结算。
export function addHuiChunStack(unit, rounds, outLog) {
    const inst = getEffectInstance(unit, 'huiChun');
    const prev = (inst && Array.isArray(inst.stacks)) ? inst.stacks : [];
    const stackDecision = canStackWith(STACK_RULES.STACK, prev);
    if (!stackDecision.apply) return;
    const stacks = [...prev, rounds].filter(r => r > 0);
    if (inst) updateEffectInstance(unit, 'huiChun', { stacks, rounds: 0 });
    else addEffectInstance(unit, 'huiChun', { owner: '唐文亮', label: '回春术', rounds: 0, stacks });
    if (outLog) pushSkillAnnounce(outLog, unit, '回春术',
        `🌿 ${unit.name} 回春术 +1 层（${stacks.length} 层）`,
        { floatText: '🌿', floatUid: unit.uid });
}

// 结算：逐层按「回血前」的已损血比回一次，每层 remaining-1，归零移除。
export function tickHuiChun(unit, hc, outLog) {
    if (!unit || !unit.alive) return;
    const inst = getEffectInstance(unit, 'huiChun');
    const stacks = (inst && Array.isArray(inst.stacks)) ? inst.stacks : [];
    if (stacks.length === 0) return;
    let vhp = unit.hp;
    let total = 0;
    const next = [];
    for (const remain of stacks) {
        const ratio = vhp < unit.maxHp * hc.lowHpThreshold ? hc.lostHpPctLow : hc.lostHpPct;
        const healed = Math.floor((unit.maxHp - vhp) * ratio);
        if (healed > 0) { total += healed; vhp = Math.min(unit.maxHp, vhp + healed); }
        if (remain - 1 > 0) next.push(remain - 1);
    }
    if (next.length > 0) updateEffectInstance(unit, 'huiChun', { stacks: next, rounds: 0 });
    else removeEffectInstance(unit, 'huiChun');
    if (total <= 0) return;
    const hpBefore = Math.floor(unit.hp);
    const actualTotal = previewHeal(unit, total);
    applyStatChange(unit, 'hp', total, null, '回春术');
    recordHpAudit(unit, 'huiChun', actualTotal, '回春术');
    if (outLog) {
        // 回春术名义 heal 落地前会被截脉/寒毒打折，实落 actualTotal 可能更小：
        //   回写 healActual / healNominal / healMods，战报才会写「回复 N（点穴截脉（回复-33%），原 M）」（2026-12-12 老板报）
        const mods = healModReasons(unit);
        outLog.push({ factType: FACT_TYPES.HEAL, data: {
            unitName: unit.name, unitUid: unit.uid, heal: actualTotal, maxHp: unit.maxHp, stacks: stacks.length,
            hpBefore: fmtHp(hpBefore), hpAfter: fmtHp(hpBefore + actualTotal),
            healActual: actualTotal, healNominal: total,
            ...(mods.length > 0 ? { healMods: mods } : {}),
            icon: '🌿', label: '回春术', mode: 'plusTrail'
        } });
    }
}
// 飞行/附身形态唯一读写口：落 core/248 效果实例 flightState（旧 state._flyMode / _spiderFlying 退役）
export function getFlightState(unit) {
    const inst = getEffectInstance(unit, 'flightState');
    return { mode: (inst && inst.mode) || null, spiderFlying: !!(inst && inst.spiderFlying) };
}
export function setFlightState(unit, patch) {
    if (!unit || !unit.state) return getFlightState(unit);
    const cur = getEffectInstance(unit, 'flightState');
    const next = { mode: (cur && cur.mode) || null, spiderFlying: !!(cur && cur.spiderFlying) };
    if (patch && Object.prototype.hasOwnProperty.call(patch, 'mode')) next.mode = patch.mode || null;
    if (patch && Object.prototype.hasOwnProperty.call(patch, 'spiderFlying')) next.spiderFlying = !!patch.spiderFlying;
    if (!next.mode && !next.spiderFlying) {
        if (cur) removeEffectInstance(unit, 'flightState');
        return next;
    }
    if (cur) updateEffectInstance(unit, 'flightState', { mode: next.mode, spiderFlying: next.spiderFlying });
    else addEffectInstance(unit, 'flightState', { owner: unit.name, label: '飞行/附身形态', mode: next.mode, spiderFlying: next.spiderFlying, rounds: 0 });
    return next;
}
registerAirborneStateProvider('flightState', (unit) => getFlightState(unit));
