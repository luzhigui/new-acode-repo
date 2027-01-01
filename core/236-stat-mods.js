// core/236-stat-mods.js — 属性词条系统（addMod/getStat/statMulFactor/清理/hp 审计/直写放行），从 core/214 拆出
// 预估字节数：约 7.0 KB（约 7150 字节）
// V1.2.0 | 2026-12-25 阶段 1.1：新增 withStatWrite，收口战斗期属性直写时手工开关 _allowStatWrite
// V1.1.0 | 2026-12-25 3be5e55c 技能交互骨架：接入 core/247-ability-context.js 的 noteEffect / getCurrentAbilityFrame
// V1.0.0 | 2026-12-24 从 core/214-battle-shared.js 拆出；属性只算不存，getStat 现算口径不变
export const VER = 'core/236-stat-mods.js V1.2.1';
// V1.2.1 | 2027-01-01 第十七批：断锤三式锁血上限改走 219 maxHp 基数锁提供者，不再读 state._maxHpLock

import { noteEffect, getCurrentAbilityFrame } from './247-ability-context.js';
import { getMaxHpBaseLockProviders } from './219-mechanic-registry.js';

// 战斗期属性合法直写唯一入口：临时打开 stat-guard 放行开关（core/227），try/finally 保证还原。
// 仅用于构造/换底/状态迁移等引擎内部同步点，技能侧仍须走 addMod / applyStatChange。
export function withStatWrite(unit, fn) {
    if (!unit) return fn();
    const was = unit._allowStatWrite;
    unit._allowStatWrite = true;
    try {
        return fn();
    } finally {
        unit._allowStatWrite = was;
    }
}

// ========== 属性词条系统 ==========
// 属性只算不存：所有加成登记为词条，getStat 现算。
// 词条结构：{ source, value, ttl, group, op }
//   ttl: 'permanent' | 'round' | 'attached'
//   op:  'add'（默认）| 'mul'（百分比，存 0.3 表示 +30%）
// 计算规则：所有 add 求和，所有 mul 连乘后统一乘：(base + addSum) × Π(1+value)，乘区下限 5%（2026-12-09 方案 A）
export function addMod(unit, stat, mod) {
    if (!unit) return;
    if (!unit._mods) unit._mods = { atk: [], def: [], maxHp: [] };
    if (!unit._mods[stat]) unit._mods[stat] = [];
    // 技能卡账本（2026-12-25，core/247）：出招单开着时自动记一笔「加了属性词条」；
    //   偷学/被授予技能（stolen 出招单）期间落的词条打 fromAbility 戳，下回合回收按戳精确清——不再按中文 source 白名单。
    const frame = getCurrentAbilityFrame();
    if (mod && mod.fromAbility == null && frame && frame.stolen && frame.instId) {
        mod.fromAbility = frame.instId;
    }
    unit._mods[stat].push(mod);
    noteEffect('stat', { targetUid: unit.uid, targetName: unit.name, stat, source: mod && mod.source });
}

// hp 审计账本：体检对照器要核对「声明 heal/dot vs 实际落账」，此前这些纯记账条目
//   混在 _mods['hp'] 里（全库无 getStat('hp') 调用点，故零行为副作用），但污染了词条容器——
//   一旦将来 hp 上词条系统，这些审计账会变成真实加成。现物理隔离到 unit._audit.hp：
//   条目形状与 _mods 同构（{source,value,ttl:'permanent',group,op:'add'}），对照器按 group 累加的算法不变。
//   注意：clone() 必须浅拷该数组（共享元素引用），对照器的逐步按引用差集依赖这一点。
export function recordHpAudit(unit, group, value, source) {
    if (!unit || !group) return;
    if (!unit._audit) unit._audit = { hp: [] };
    if (!unit._audit.hp) unit._audit.hp = [];
    // hpAfter：落地当刻血量（2026-12-14）。静默回血审计用它认领「回血事件比回血行晚一组落地」的那笔账——
    //   否则本组会把上一组已播报过的回血再补一条「🩹 静默回复」（张无忌热血+九阳被峨眉守望反击组重复补账）。
    unit._audit.hp.push({
        source: source || '审计', value, ttl: 'permanent', group, op: 'add',
        hpAfter: unit.hp, _healClaimed: false
    });
}

export function removeModsByTTL(unit, ttl) {
    if (!unit || !unit._mods) return;
    for (const stat of Object.keys(unit._mods)) {
        unit._mods[stat] = unit._mods[stat].filter(m => m.ttl !== ttl);
    }
}

export function removeModsByGroup(unit, group) {
    if (!unit || !unit._mods) return;
    for (const stat of Object.keys(unit._mods)) {
        unit._mods[stat] = unit._mods[stat].filter(m => m.group !== group);
    }
}

// 乘区下限（2026-12-09 方案 A）：多套 mul 削弱连乘后不得低于此值，防止属性跌到 0/负数
const MUL_FACTOR_FLOOR = 0.05;

export function getStat(unit, stat) {
    if (!unit) return 0;
    const baseKey = '_base' + stat.charAt(0).toUpperCase() + stat.slice(1);
    const base = unit.state?.[baseKey] ?? unit[stat] ?? 0;
    const mods = (unit._mods && unit._mods[stat]) || [];
    let addSum = 0;
    let mulFactor = 1;
    for (const m of mods) {
        // mul 词条改为连乘：多套乘法削弱/加成并存时按真实乘法复合（2026-12-09 老板拍板方案 A）。
        //   原实现是求和（mulSum += value），摄魂 -43% 与妒心奇毒 -62% 会相加成 -105%，属性跌成负数。
        if (m.op === 'mul') mulFactor *= (1 + m.value);
        else addSum += m.value;
    }
    // 乘区下限：整体乘数不低于 5%，防止多套削弱叠穿到 0/负数。
    if (mulFactor < MUL_FACTOR_FLOOR) mulFactor = MUL_FACTOR_FLOOR;
    // 引擎内部一律实数：不在此处截到 0.1 格（旧实现 floor 会吃掉吸取/加成的小数尾巴）。
    //   显示层统一取整见 infra/102 fmtNum；显示结果不回写数据。
    const result = (base + addSum) * mulFactor;
    // 基数上限锁（庄铮·断锤三式，2026-11-13 老板拍板修正）：
    //   原实现是绝对值锁（直接 return lock），把所有词条加成吞掉——carry / 蝶变附身 / 众志补员的
    //   maxHp 加成全部失效，附身飞回也不会回落。改成「基数锁」：锁定期间 base 强制等于锁值、
    //   maxHp = (lock + addSum) × mulFactor（mul 已改为连乘）。
    //   这样 carry 能吃到、carry 结束后回合末清临时词条 → 自然回到锁值；附身飞回同理。
    //   下限 Math.max(1, ...) 保护：极端情况下负词条把结果推成 0 时庄铮不会立刻死（1 血也能撑几击）。
    if (stat === 'maxHp') {
        let lock = null;
        for (const fn of getMaxHpBaseLockProviders()) {
            try {
                const v = fn(unit);
                if (typeof v === 'number' && v > 0) { lock = v; break; }
            } catch (e) { /* 机制侧异常不打断属性计算 */ }
        }
        if (typeof lock === 'number' && lock > 0) {
            // 保命下限（2026-11-20）：锁血期 maxHp 不得低于锁值。负向 maxHp 词条（冲刺激活时的减法、
            //   减上限 debuff）会把 (lock+addSum) 压到 2.9，导致「保留 6 点生命」实际只剩 2.9。
            return Math.max(lock, 1, (lock + addSum) * mulFactor);
        }
    }
    return Math.max(0, result);
}

// 乘区因子（mul 连乘积）：与 getStat 的 (base + addSum) x mulFactor 严格同源。
//   用途：凡「实际增减量必须等于声明值」的机制（吸星按面板百分比吸取/扣减），
//   add 层落 1 点会被乘区放大成 mulFactor 倍 => 受害者实损 != 施术者所得，差额凭空消失。
//   正确姿势：add 词条写 声明值 / statMulFactor(u, stat)，落地后逐人逐属性 before/after 实测。
export function statMulFactor(unit, stat) {
    if (!unit) return 1;
    const mods = (unit._mods && unit._mods[stat]) || [];
    let mulFactor = 1;
    for (const m of mods) if (m.op === 'mul') mulFactor *= (1 + m.value);
    // 与 getStat 同源：同样套用乘区下限（2026-12-09 方案 A）
    if (mulFactor < MUL_FACTOR_FLOOR) mulFactor = MUL_FACTOR_FLOOR;
    // 乘区被削到非正时按下限兜底，避免除零/负值反号
    return mulFactor;
}
