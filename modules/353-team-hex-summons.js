import { setStateBaseAtk, setStateBaseDef, setStateBaseMaxHp } from '../core/218-state-keys.js';
// modules/353-team-hex-summons.js — 团队海克斯召唤助手（carry 雄鹰/众志补员/张无忌护驾/成昆召唤谢逊），从 modules/351 拆出
// 预估字节数：约 16.0 KB（16412 字节）
// V1.2.1 | 2026-12-29 谢逊反噬倒计时/召唤物uid/血量快照（原3个 _xieXunBetray 字段）迁入效果实例 xieXunBetray
// V1.2.0 | 2026-12-27 线B：补员属性直写收口 withStatWrite。原 V1.1.0 裸 log.push 改走 pushFact
export const VER = 'modules/353-team-hex-summons.js V1.2.1';
import { hasHeroFlag } from '../core/202-unit.js';
import { isXiaoZhaoBrotherUnit } from '../core/232-unit-kind.js';

import { pushFact } from '../infra/102-core-utils.js';
import { FACT_TYPES, BUFF_TYPES, ROLE_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { CONFIG, getGameData, getBrotherHexEnhance, requireBuffField } from '../core/201-config-5v5.js';
import { applyHeroFlags } from '../core/202-unit.js';
import { hasBuff, hasBrotherPermanent } from '../core/203-battle-utils.js';
import { query, getBattleRng, withStatWrite } from '../core/214-battle-shared.js';
import { findFreePos, pickFreePos, spawnUnit } from '../core/205-battle-horse.js';
import { addEffectInstance } from '../core/248-effect-instances.js';

const C = CONFIG;

// carry 放开 5 号位门槛：5 号位无人时改召唤「雄鹰」顶位——整局仅 1 只（死了不补），
//   随回合开始进场，故 core/210 组件工厂循环能当回合挂上雄鹰技能；数值读 content buffs.carry.params.eagle。
export function spawnCarryEagle(team, log, camp) {
    if (!team || !team.length) return null;
    // carry 全场只能选一次后，雄鹰重召规则：carry 有效期内（buff 还在 remaining>0）每回合都检查，
    //   5 号位空且场上无雄鹰 → 补一只。雄鹰死了后下一回合能再召，直到 carry 过期。
    const buff = (team._activeBuffs || []).find(b => b.key === BUFF_TYPES.CARRY);
    if (!buff) return null;
    if (team.some(u => u.alive && u.pos === 5)) return null;
    if (team.some(u => u.isCarryEagle)) return null;
    const spec = C.BUFFS?.carry?.params?.eagle;
    if (!spec) return null;
    const eagle = spawnUnit(team, spec.name, spec.m, spec.role, 5, { atk: spec.atk, def: spec.def, maxHp: spec.maxHp }, camp);
    eagle.isCarryEagle = true;
    // 副将雄鹰由 carry buff 按位空补召，没有单一召唤者（整队口径），故不落 byName/byUid
    if (log) pushFact(log, FACT_TYPES.SUMMON_UNIT, { summonName: eagle.name, summonUid: eagle.uid, pos: eagle.pos });
    return eagle;
}

// 众志成城补员：首回合场上有几人补到 4（姐姐强化补到 6；已达目标人数则不补），之后每回合 +1，
//   直到 buff 到期（唯一上限是 9 格站位）。目标人数读 content unity.recruitTarget / hexEnhance.unity.recruitTarget。
//   首回合标记挂 buff 对象（跨回合同一对象，且只出现在持有它的阵营列表里，天然按阵营隔离）。
//   召唤细节（精英技能全开 + 属性下限钳制）收在 spawnOneUnityRecruit，团队补员与妹永久召唤共用。
//   必须在 core/210 组件工厂循环「之前」调用，召唤物当回合才能被注册面挂上技能。
export function spawnUnityRecruits(team, log, camp) {
    if (!team || !team.length) return;
    const buff = (team._activeBuffs || []).find(b => b.key === BUFF_TYPES.UNITY);
    if (!buff) return;
    const cfg = C.BUFFS.unity;
    if (!cfg) return;
    // 姊强化接线：小昭·姊在场且有团队众志 → 补员 M 值 / 首回合目标人数取 hexEnhance.unity
    const enh = query('xiaoHexEnhance', team, team._activeBuffs || [], BUFF_TYPES.UNITY);
    const m = (enh && enh.recruitM != null) ? enh.recruitM : cfg.recruitM;
    const target = (enh && enh.recruitTarget != null) ? enh.recruitTarget : requireBuffField('unity', 'recruitTarget');
    const aliveN = team.filter(u => u.alive).length;
    let toSpawn;
    if (!buff._spawnStarted) {
        buff._spawnStarted = true;
        if (aliveN >= target) return;          // 到手已达标：首回合不召，从第二回合起才 +1
        toSpawn = target - aliveN;             // 首回合补差额（普通版一次补到 4）
    } else {
        toSpawn = 1;                           // 第二回合起每回合 +1
    }
    if (toSpawn <= 0) return;
    for (let i = 0; i < toSpawn; i++) {
        if (!spawnOneUnityRecruit(team, log, m, '众志成城', camp)) break;   // 9 格全被活人占：放弃本次落位
    }
}

// 众志成城·单次补员（团队补员与妹永久召唤共用）：随机空位 + 池内随机 + 精英技能全开 + 属性下限钳制。
//   召唤走 core/205 spawnUnit（自动 isSummon；英雄旗由本函数 applyHeroFlags 补打 → 精英技能全开）；属性下限：攻 <1 补到 1、
//   防 <5 补到 5、生命上限 <25 补到 25。攻击力下限（老板定案 2026-11-09）：防战吃 -8 职业攻后，m=15 的补员
//   基础攻可能为负 → getStat 显示 0，任何百分比加成（背水/众志）乘 0 仍是 0；改成攻 <1 补到 1。
//   口径同 spawnHorse/spawnUnit(stats)：建人阶段直接写基础值并同步 state._base* / _init*（getStat 只认 _base*，
//   不回写则加成后仍读旧值）+ 满血 hp。
//   重名保护取消（定案「完全真技能」）：补员精英不降级白板，组件多实例化由 core/210 传 self 支撑。
export function spawnOneUnityRecruit(team, log, m, byName, camp) {
    if (!team || !team.length) return null;
    const cfg = C.BUFFS.unity;
    if (!cfg) return null;
    // 阵营以调用方显式传入为准；缺省才退回“第一个活人”的旧猜法
    const sideCamp = camp || team.find(u => u.alive)?.camp;
    const pool = (cfg.recruitPool && cfg.recruitPool[sideCamp === CAMP_TYPES.ENEMY ? 'enemy' : 'ally']) || [];
    if (!pool.length) return null;
    const rng = getBattleRng();
    const order = [];
    for (let p = 1; p <= 9; p++) order.push(p);
    for (let j = order.length - 1; j > 0; j--) { const k = rng.nextInt(0, j); [order[j], order[k]] = [order[k], order[j]]; }
    const landPos = findFreePos(team, order);
    if (landPos == null) return null;   // 9 格全被活人占：放弃本次落位
    const pick = pool[rng.nextInt(0, pool.length - 1)];
    const recruit = spawnUnit(team, pick.name, m, pick.role, landPos, null, sideCamp);
    // 英雄旗：spawnUnit 不打旗，补员只有自带 flag 的小昭能认出形态；胖远桥等靠 content flag 的精英
    //   没旗 → 组件 findAlive 找不到自己 → 召唤出来是个没技能的空壳（2026-12-03 老板抓）
    applyHeroFlags(recruit);
    // 形态旗：池条目带 flag（小昭·姊 isXiaoZhaoSister / 小昭·妹 isXiaoZhaoBrother）→ 落身份标记，
    //   组件工厂才认得出，不会召出一个无技能的空壳「小昭」
    if (pick.flag) recruit[pick.flag] = true;
    withStatWrite(recruit, () => {
        if (recruit.atk < 1) { recruit.atk = 1; setStateBaseAtk(recruit, 1); recruit.state._initAtk = 1; }
        if (recruit.def < 5) { recruit.def = 5; setStateBaseDef(recruit, 5); recruit.state._initDef = 5; }
        if (recruit.maxHp < 25) {
            recruit.maxHp = 25;
            recruit.hp = 25;
            setStateBaseMaxHp(recruit, 25);
            recruit.state._initMaxHp = 25;
        }
    });
    recruit.isUnityRecruit = true;
    // 众志补员由 buff 机制按名额补召（byName 传的是阵型/技能名，不是某个单位），故无 byUid
    if (log) pushFact(log, FACT_TYPES.SUMMON_UNIT, { summonName: recruit.name, summonUid: recruit.uid, pos: landPos, byName: byName || '众志成城', campLabel: sideCamp === CAMP_TYPES.ENEMY ? '六大派' : '明教' });
    return recruit;
}

// 妹永久众志：团队众志不在场时，早于组件工厂循环补召 1 人（技能全开）。
//   原逻辑挂在 323 的 ON_ROUND_START（prepareSoulDrain 阶段），晚于 installRoundMechanics 的工厂循环，
//   召出来的单位当回合是白板、下回合才挂上组件。挪到 prepareRoundSpawns 阶段（与团队版 spawnUnityRecruits 同时机）。
export function spawnBrotherPermanentUnityRecruit(team, log, camp) {
    if (!team || !team.length) return;
    if (hasBuff(team._activeBuffs || [], BUFF_TYPES.UNITY)) return;   // 团队版在场：走 spawnUnityRecruits
    const bro = team.find(u => isXiaoZhaoBrotherUnit(u) && u.alive);
    if (!bro) return;
    if (!hasBrotherPermanent(team, BUFF_TYPES.UNITY)) return;
    const unEnh = getBrotherHexEnhance('unity');
    if (!unEnh || unEnh.summonChance == null) throw new Error('002-hex-enhance.json 缺 brother.unity.summonChance');
    if (unEnh.recruitM == null || unEnh.recruitM <= 0) throw new Error('002-hex-enhance.json 缺 brother.unity.recruitM');
    if (getBattleRng().next() < unEnh.summonChance) {
        spawnOneUnityRecruit(team, log, unEnh.recruitM, '小昭·妹', camp);
    }
}

// 张无忌专属 · 快来护驾（2026-11-13 立，2026-11-17 迁入 core）
//   先算张无忌队当前空位 → 从明教带技能角色池筛「能落到锚点空位」的候选
//   → 随机抽 1 人 → 落位。
//   排除规则：① 已在队同名（不重复召唤）② 固定站位锚点不在空位里就排除
//   （寒离飒要 2 号位、小昭 4 号位、韦一笑 6 号位、金毛狮王谢逊 7 号位——来自 modules/330 建队锚点）
//   姐姐：默认向右飞（_flyDirection），不弹窗。
//   ⚠ 为什么从 modules/302 迁到 core/204：专属改走普通池后任何回合都可能选中，
//   召唤必须由引擎回合开头执行（core/210）。core 不允许反向 import modules（层方向铁律），
//   且 core/204 本就是 buff 机制的归属地（众志成城补员 spawnOneUnityRecruit 同在此文件）。
// ═══════════════════════════════════════════════════════════════
export function summonZhangRescue(team, log, camp) {
    if (!team || !team.length) return null;
    const occupied = new Set(team.filter(u => u.alive).map(u => u.pos));
    const freePositions = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(p => !occupied.has(p));
    if (freePositions.length === 0) return null;

    const usedNames = new Set(team.filter(u => u.alive).map(u => u.name));
    const gd = getGameData();
    // 固定站位锚点：直接读 content 的 tool.stdPos（唯一真源；小昭两形态在 forms 里），不再抄第二份
    const stdPosOf = (n, form) => {
        const ch = gd.characters && gd.characters[n];
        if (!ch) return null;
        if (form && ch.forms && ch.forms[form] && ch.forms[form].stdPos != null) return ch.forms[form].stdPos;
        return (ch.tool && ch.tool.stdPos != null) ? ch.tool.stdPos : null;
    };
    const ROLE_POOL = [ROLE_TYPES.WARRIOR, ROLE_TYPES.DEFENDER, ROLE_TYPES.RANGED, ROLE_TYPES.FLYER, ROLE_TYPES.JAVELIN, '蝴蝶'];
    const candidates = Object.keys(gd.characters || {}).filter(n => {
        const ch = gd.characters[n];
        if (!ch || !ch.tags.includes('明教') || !ch.skills) return false;
        if (usedNames.has(n)) return false;
        // 姐姐/妹的基础名都是「小昭」，content key 是「小昭」，读 forms.sister 的锚点
        const anchor = n === '小昭' ? stdPosOf(n, 'sister') : stdPosOf(n);
        if (anchor != null) return freePositions.includes(anchor);
        return true;
    });
    if (candidates.length === 0) return null;

    const rng = getBattleRng();
    const pickedName = candidates[rng.nextInt(0, candidates.length - 1)];
    const ch = gd.characters[pickedName];
    // content key 是「小昭」，实际建单位用「小昭·姊」
    const finalName = pickedName === '小昭' ? '小昭·姊' : pickedName;
    let landPos;
    const anchorPos = finalName === '小昭·姊' ? stdPosOf('小昭', 'sister')
        : finalName === '小昭·妹' ? stdPosOf('小昭', 'brother')
        : stdPosOf(finalName);
    if (anchorPos != null && freePositions.includes(anchorPos)) {
        landPos = anchorPos;
    } else {
        landPos = freePositions[rng.nextInt(0, freePositions.length - 1)];
    }
    const role = ch.role || ch.tags.find(t => ROLE_POOL.includes(t)) || ROLE_TYPES.WARRIOR;
    const unit = spawnUnit(team, finalName, ch.m, role, landPos, null, camp);
    if (finalName === '小昭·姊' && team._flyDirection == null) team._flyDirection = 'right';
    pushFact(log, FACT_TYPES.SUMMON_UNIT, {
        summonName: finalName, summonUid: unit.uid, pos: landPos,
        // 身份定位：快来护驾必找张无忌本人
        byName: '张无忌', byUid: (team.find(u => hasHeroFlag(u, 'isZhang')) || {}).uid || null
    });
    return unit;
}

// 引擎回合开头调用（core/210）：持有「快来护驾」且尚未召过 → 召一次。
//   必须早于组件工厂循环，召出来的单位当回合才能被注册面挂上精英技能（与众志成城同款时序）。
//   幂等：buff 对象上的 _rescueSpawned 跨回合有效（同一 buff 对象在 A/B 的 _activeBuffs 里）。
export function spawnZhangRescueIfNeeded(team, log = null, camp) {
    if (!team || !team.length) return null;
    const buff = (team._activeBuffs || []).find(b => b.key === BUFF_TYPES.ZHANG_RESCUE);
    if (!buff || buff._rescueSpawned) return null;
    // 身份定位：护驾机制绑定张无忌本人
    if (!team.some(u => u.alive && hasHeroFlag(u, 'isZhang'))) return null;
    buff._rescueSpawned = true;
    return summonZhangRescue(team, log, camp);
}

// ═══════════════════════════════════════════════════════════════
// 成昆专属 · 召唤谢逊（2026-12-04）
//   海克斯 heroRequirement:'isChengKun' → 只有成昆在场才进候选池。
//   回合开头（core/210 prepareRoundSpawns 阶段，早于组件工厂循环）随机三选一召唤到己方随机空位：
//     金毛狮王谢逊（modules/317 registerElite 按名字挂组件）/ 炎魔狮王 / 魔化谢逊
//     （后两者由 content.characters.mechanics 声明按名字挂 342 的 blazeLionKing / demonXiexun handler）。
//   召唤时在成昆 state 记 _xieXunBetrayRounds=5 + _xieXunBetraySummonUid，反噬倒计时见 registerChengKunSummon。
//   幂等：buff 对象上的 _xieXunSpawned 跨回合有效，一局只召一次。
// ═══════════════════════════════════════════════════════════════
const XIE_XUN_FORM_NAMES = ['金毛狮王谢逊', '炎魔狮王', '魔化谢逊'];
const ROLE_NAME_SET = new Set(Object.values(ROLE_TYPES));

export function spawnXieXunBetrayIfNeeded(team, log = null) {
    if (!team || !team.length) return null;
    const buff = (team._activeBuffs || []).find(b => b.key === BUFF_TYPES.CHENG_KUN_SUMMON);
    if (!buff || buff._xieXunSpawned) return null;
    // 身份定位：成昆召唤谢逊，必须找成昆本人
    const chengKun = team.find(u => u.alive && hasHeroFlag(u, 'isChengKun'));
    if (!chengKun) return null;
    const gd = getGameData();
    const rng = getBattleRng();
    let name = XIE_XUN_FORM_NAMES[rng.nextInt(0, XIE_XUN_FORM_NAMES.length - 1)];
    // 炎魔/魔化的 mechanics 声明在 content 里写死 camp:'enemy'，按名字读取无法按实例改；
    // 成昆若不在六大派侧，召这两个形态会是白板 → 兜底改召金毛狮王（按名字挂组件，camp 自适应）
    if (chengKun.camp !== CAMP_TYPES.ENEMY && name !== '金毛狮王谢逊') name = '金毛狮王谢逊';
    const ch = gd && gd.characters && gd.characters[name];
    if (!ch) return null;
    const landPos = pickFreePos(team, rng);
    if (landPos == null) return null;   // 9 格全被活人占：放弃本次落位（下回合再试）
    const role = ch.role || ch.tags.find(t => ROLE_NAME_SET.has(t)) || ROLE_TYPES.WARRIOR;
    // 炎魔狮王 / 魔化谢逊的 content.fixedStats 是锁定数值（与 modules/330 建队同口径），不吃职业加成
    const fixedStats = ch.fixedStats ? { ...ch.fixedStats, skipRoleBonus: true } : null;
    const summon = spawnUnit(team, name, ch.m, role, landPos, fixedStats, chengKun.camp);
    buff._xieXunSpawned = true;
    addEffectInstance(chengKun, 'xieXunBetray', { owner: '成昆', label: '谢逊反噬倒计时', rounds: 5, summonUid: summon.uid, hpSnapshot: chengKun.hp });
    if (log) pushFact(log, FACT_TYPES.SUMMON_UNIT, {
        summonName: summon.name, summonUid: summon.uid, pos: landPos,
        byName: '成昆', byUid: chengKun.uid
    });
    return summon;
}
