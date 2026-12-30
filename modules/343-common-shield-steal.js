import { getStatePermShield, setStatePermShield } from '../core/218-state-keys.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
// V1.3.3 | 2026-12-30 P0 核心去角色化（第二批）：智取回血原因/清理改走 219 回血钩子，core/252 不点名 zhiQuNote
// V1.3.2 | 2026-12-30 P0 核心去角色化：智取 PASS 后缀改由 219 passFact 钩子补注，core/210 不点名 zhiQuNote
// V1.3.1 | 2026-12-29 智取后缀便签（原 _zhiQuNote）迁入效果实例 zhiQuNote.text
// V1.3.0 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V1.3.0，此前漏写日志行；本次仅补日志、逻辑零改）
// V1.2.12 | 2026-12-23 补版本日志行（VER 早已抬到 1.2.12，日志只到 1.2.11，ver-drift 断言②判 VER 领先）。本轮不改逻辑，具体改动以抬升时的提交为准。
// V1.2.11 | 2026-12-12 补版本日志行（VER 早已抬到 V1.2.11，日志只到 V1.2.10，ver-drift 断言②判 VER 领先）。本轮不改逻辑，具体改动以抬升时的提交为准。
// 预估字节数：约 12 KB（11959 字节）

import { applyStatChange, addMod, refreshMaxHp, recordHpAudit, setHealStealHook, setShieldStealHook } from '../core/214-battle-shared.js';
import { isEffectivelyAlive } from '../core/203-battle-utils.js';
import { pushSkillAnnounce, pushFact } from './305-elite-helpers.js';
import { FACT_TYPES } from '../infra/106-battle-enums.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { healModReasons } from '../core/217-effect-handlers.js';

// V1.2.10 | 2026-12-12 智取回血战报补口径：HEAL fact 回写 healActual / healNominal / healMods，被截脉/寒毒打折时写明原因与原值
export const VER = 'modules/343-common-shield-steal.js V1.3.3';
import { isHorseUnit } from '../core/232-unit-kind.js';
import { addEffectInstance, getEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
import { registerPassFactAugmentHook, registerHealFactWriteHook, registerHealModReasonProvider } from '../core/219-mechanic-registry.js';

const STEALER_NAME = '张松溪';

// 有效存活统一走 core/203 单点判据：alive 要等死亡结算才翻 false，hp 已归零 / 已挂待死标记的单位
//   不能再吃护盾、回血或当抢血目标（2026-11-19 老板报「殷梨亭血量归零了，智取还给他分了护盾」）。
const isValid = isEffectivelyAlive;

function findStealer(A, B) {
    return [...(A || []), ...(B || [])].find(u => isValid(u) && u.name === STEALER_NAME) || null;
}

// 张松溪同阵营中「血量百分比最低」的存活队友（不含张松溪、不含战马）；无队友返回 null
function pickNeediestMate(thief, sideUnits) {
    const mates = (sideUnits || []).filter(u => isValid(u) && u !== thief && !isHorseUnit(u));
    if (mates.length === 0) return null;
    return mates.reduce((low, u) => (u.hp / u.maxHp < low.hp / low.maxHp ? u : low), mates[0]);
}

function announceZhiQu(log, thief, detail) {
    if (!Array.isArray(log)) return;
    // 连续智取合并灯泡（2026-11-19 老板拍板）：同一步内已报过「智取」→ 本条只落战报行，不再飞第二个 💡。
    //   判据从尾部往前找：先遇到张松溪的智取公告 → 合并；先遇到攻击事实 → 不是连击，正常飞。
    let merged = false;
    for (let i = log.length - 1; i >= 0; i--) {
        const f = log[i];
        if (!f || !f.data) continue;
        if (f.data.attacker && f.data.attacker.uid) break;               // 中间隔了攻击 → 不算连续
        if (f.factType === FACT_TYPES.SKILL_ANNOUNCE && f.data.unitUid === thief.uid && f.data.skillName === '智取') {
            merged = true;
            break;
        }
    }
    pushSkillAnnounce(log, thief, '智取', `💡 智取：${detail}`, merged ? {} : { floatText: '💡', floatUid: thief.uid });
}

// A/B 全集里张松溪所在阵营的存活成员列表
function sideOf(thief, A, B) {
    return [...(A || []), ...(B || [])].filter(u => isValid(u) && u.camp === thief.camp);
}

// 抢来的回血也走回血飘字（2026-11-20）：受益者吃血后推一条 HEAL fact（💚 智取），
//   与目标那侧的「飞行再生/休息回复」动效同源，避免血条无声上涨。
//   老板澄清：要的是回血数值飘字，不是技能灯泡——icon 用 💚，fx 走 heal 数值。
function pushZhiQuHeal(log, unit, hpBefore, heal, nominal) {
    if (!Array.isArray(log) || !(heal > 0)) return;
    // heal 是实落值；nominal 是过抑疗前分到的份额。被截脉/寒毒打折时补原因与原值，
    //   战报才会写「回复 N（点穴截脉（回复-33%），原 M）」（2026-12-12 老板报）
    const mods = healModReasons(unit);
    pushFact(log, FACT_TYPES.HEAL, {
            unitName: unit.name, unitUid: unit.uid,
            heal, maxHp: unit.maxHp, stacks: 1,
            hpBefore, hpAfter: unit.hp,
            healActual: heal, healNominal: typeof nominal === 'number' ? nominal : heal,
            ...(mods.length > 0 ? { healMods: mods } : {}),
            icon: '💚', label: '智取'
    });
}

/**
 * 护盾抢夺：unit 本要获得 amount 的护盾。
 * 实得 amount - 2×share；share 各归张松溪与 needy（各自 _permShield += share）。
 * @returns {number} 实际留给 unit 的护盾值
 */
export function stealShieldHalf(unit, amount, A, B, ctx) {
    if (!isValid(unit) || !(amount > 0)) return amount;
    const thief = findStealer(A, B);
    if (!thief || thief.camp === unit.camp) return amount;
    const share = Math.floor(amount * 0.2);   // 抢夺比例 0.4：两份各 0.2，敌方实得 0.6（2026-11-21 用户拍板下调）
    if (share <= 0) return amount;
    setStatePermShield(thief, (getStatePermShield(thief) || 0) + share);
    const mate = pickNeediestMate(thief, sideOf(thief, A, B));
    let detail;
    if (mate) {
        setStatePermShield(mate, (getStatePermShield(mate) || 0) + share);
        detail = `抢取 ${unit.name} 的护盾 ${fmtNum(amount)}（自得 ${share}，分给 ${mate.name} ${share}）`;
    } else {
        setStatePermShield(thief, (getStatePermShield(thief) || 0) + share);
        detail = `抢取 ${unit.name} 的护盾 ${fmtNum(amount)}（无队友，${share * 2} 全并入自身）`;
    }
    announceZhiQu(ctx && ctx.log, thief, detail);
    return amount - share * 2;
}

/**
 * 回血抢夺：target 本要回复 nominal 点生命（已过抑疗、未夹上限）。
 * 实落 nominal - stolen；抢走 2×share 进池，分配（2026-11-19 用户拍板）：
 *   队友（血量百分比最低者）优先吃 → 张松溪吃剩余 → 都吃不下（满血）时溢出的一半永久转为张松溪生命上限。
 * 份额吃满血夹取；溢出转上限走 addMod('maxHp') permanent。
 * @returns {{kept:number, stolen:number}} kept=实落值；stolen=抢走总额
 */
export function stealHealHalf(target, nominal, A, B, ctx) {
    if (!isValid(target) || !(nominal > 0)) return { kept: nominal, stolen: 0 };
    const thief = findStealer(A, B);
    if (!thief || thief.camp === target.camp) return { kept: nominal, stolen: 0 };
    const share = Math.floor(nominal * 0.2);   // 抢夺比例 0.4：两份各 0.2（2026-11-21 用户拍板下调）
    if (share <= 0) return { kept: nominal, stolen: 0 };
    const mate = pickNeediestMate(thief, sideOf(thief, A, B));
    // 分配（2026-11-20 老板拍板）：抢来的两半各归一个人——张松溪固定先拿自己那一半，
    //   不再「队友吃满才轮到张松溪」（旧顺序会把回血全喂给没满血的队友，张松溪一点不剩）。
    const eaten = { mate: 0, thief: 0, maxHpUp: 0 };
    let actualMate = 0, actualThief = 0;   // 实际落地值（减疗/上限夹取后），日志与账本都用它
    let toThief = share;
    if (mate) {
        eaten.mate = Math.min(share, Math.max(0, Math.floor(mate.maxHp - mate.hp)));
        if (eaten.mate > 0) {
            const before = mate.hp;
            applyStatChange(mate, 'hp', eaten.mate, thief, '智取抢血', true, true);   // 产出者=张松溪：抢来的血算张松溪的治疗产出（214 治疗记账口径）
            actualMate = Math.max(0, Math.round(mate.hp - before));
            recordHpAudit(mate, 'zhiQuHeal', actualMate, '智取抢血');
            pushZhiQuHeal(ctx && ctx.log, mate, before, actualMate, eaten.mate);
        }
        toThief += share - eaten.mate;   // 队友满血吃不完的，转给张松溪
    } else {
        toThief += share;                // 无队友：两半都归张松溪
    }
    eaten.thief = Math.min(toThief, Math.max(0, Math.floor(thief.maxHp - thief.hp)));
    if (eaten.thief > 0) {
        const before = thief.hp;
        applyStatChange(thief, 'hp', eaten.thief, thief, '智取抢血', true, true);
        actualThief = Math.max(0, Math.round(thief.hp - before));
        recordHpAudit(thief, 'zhiQuHeal', actualThief, '智取抢血');
        pushZhiQuHeal(ctx && ctx.log, thief, before, actualThief, eaten.thief);
    }
    const pool = toThief - eaten.thief;
    if (pool > 0) {
        eaten.maxHpUp = pool;   // 溢出 100% 转生命上限（2026-11-19 用户拍板，原为一半）
        if (eaten.maxHpUp > 0) {
            addMod(thief, 'maxHp', { source: '智取', value: eaten.maxHpUp, ttl: 'permanent', group: 'zhiQu', op: 'add' , kind: 'mechanic' });
            refreshMaxHp(thief, null, '智取溢出转上限');
        }
    }
    const stolen = share * 2;
    const parts = [];
    if (mate && actualMate > 0) parts.push(`${mate.name} 回血 ${fmtNum(actualMate)}`);
    if (actualThief > 0) parts.push(`张松溪 回血 ${fmtNum(actualThief)}`);
    if (eaten.maxHpUp > 0) parts.push(`溢出 ${fmtNum(pool)} 转生命上限 +${fmtNum(eaten.maxHpUp)}`);
    // 战报行自动带「智取（…，原 N）」后缀：healModReasons 读该临时字段（core/217 消费后清除）
    //   归因按实际分配写：各人抢到多少就写多少，不再把总额全挂在张松溪头上（老板 2026-12-03 报）
    const noteParts = [];
    if (actualThief > 0) noteParts.push(`张松溪抢 ${fmtNum(actualThief)}`);
    if (mate && actualMate > 0) noteParts.push(`${mate.name}抢 ${fmtNum(actualMate)}`);
    addEffectInstance(target, 'zhiQuNote', { owner: thief.name, label: '智取后缀', text: `智取（${noteParts.join('，') || `张松溪抢 ${fmtNum(stolen)}`}）`, rounds: 0 });
    announceZhiQu(ctx && ctx.log, thief, `抢取 ${target.name} 的回血 ${fmtNum(stolen)}（${parts.join('；') || '无人可吃'}）`);
    return { kept: nominal - stolen, stolen };
}

// 2026-12-28 线A-5：张松溪「智取」真技能卡（onInstall 注册直回血/护盾前置钩子；setter 覆盖式，重复安装幂等）
registerAbilityCard({
    id: 'zhangSongXi.zhiQu',
    owner: '张松溪',
    label: '智取',
    onInstall() {
        setHealStealHook((unit, amount, A, B, log) => stealHealHalf(unit, amount, A, B, { log }).kept);
        setShieldStealHook((unit, amount, A, B, log) => stealShieldHalf(unit, amount, A, B, { log }));
    }
});

registerPassFactAugmentHook('zhiQuPassNote', ({ unit, passFact, restWant }) => {
    const zq = unit ? getEffectInstance(unit, 'zhiQuNote') : null;
    if (!zq) return;
    if (zq.text) {
        passFact.zhiQuNote = zq.text;
        passFact.healNominal = restWant;
    }
    removeEffectInstance(unit, 'zhiQuNote');
});

registerHealModReasonProvider('zhiQuReason', (unit) => {
    const inst = unit ? getEffectInstance(unit, 'zhiQuNote') : null;
    return (inst && inst.text) ? inst.text : null;
});
registerHealFactWriteHook('zhiQuClearAfterHealFact', ({ unit }) => {
    removeEffectInstance(unit, 'zhiQuNote');
});
