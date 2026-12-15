// modules/310-elite-sixsects-songqingshu.js — 宋青书（叛逆突袭 / 苦练 / 新婚 / 性奋 / 白骨爪连锁）
// 白骨爪连锁概率：基础 0.80，按周芷若自身已损血比线性升到 1.00，无存活宋青书再 +0.10（可超 1.00，等价「保底必连几爪」）；
//   链条内每多连一爪概率 −0.01，累减到 ≤0 必断——这是「不会无限连」的唯一保证，不要改成固定概率。
// V6.29.2 | 2026-12-09 苦练成痴代价延后到第二击前结算（与 core/210 V6.5.2 配套）
// V6.29.3 | 2026-12-15 白骨爪「掌门傀儡」取边修正：zhouSide 直接用 data.allySide（周芷若与宋青书同队），
//   原按 unit.camp 三元选 side 是拿攻击方视角别名当绝对阵营，六大派出手时查到对面队 → 傀儡档读不到
// V6.29.4 | 2026-12-15 同处再修：309 掌门傀儡策反会改 camp + 把周芷若挪到对面 side 数组，
//   「同队」假设不成立 → 改成按数组归属判她此刻在哪队（找不到则不判傀儡档）
// V6.29.1 | 2026-12-09 舔狗形态登场即转（ON_UNIT_SPAWNED 统一信号）
// V6.28.5 | 2026-11-20 周芷若嫉妒2：敌方有 小昭·姊/妹 存活时走 mechanics.jealous2（数值暂同嫉妒1）；
//   张无忌优先（两者同时在场仍走嫉妒1）。战报 【嫉妒】/【嫉妒2】 分档
// V6.29.0 | 2026-12-08 新增舔狗形态：周芷若中途登场时苦练成痴原位替换成 songLicker（永久）；
//   性奋生命上限代价反转为递增、命中永久+3攻、周芷若被攻击时护主反击（每回合 1 次）
// V6.29.1 | 2026-12-08 舔狗转换改「登场即转」：ON_UNIT_SPAWNED（spawnUnit / 圣火复活统一信号）为主路，
//   ON_ROUND_START 仅作兜底；转换逻辑抽成 upgradeSongQingShuToLicker 唯一实现
export const VER = 'modules/310-elite-sixsects-songqingshu.js V6.29.4';
import { CONFIG, getGameData } from '../core/201-config-5v5-test.js';
import { applyStatChange, addMod, getStat, getBattleRng, refreshMaxHp, recordHpAudit, previewHeal } from '../core/214-battle-shared.js';
import { getBenefitTargets } from '../core/203-battle-utils.js';
import { processUnitAttack } from '../core/209-battle-attack.js';
import { EFFECT_TYPES, EXECUTION_LAYER as L, registerSettlementHook } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, FACT_TYPES, MECHANIC_TYPES, MECHANIC_META } from '../infra/106-battle-enums.js';
import { BUFF_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { hasBuff } from '../core/203-battle-utils.js';   // hasBuff 真身在 203（204 只 import 不导出）
import { fmtHp, fmtNum } from '../infra/102-core-utils.js';
import { findAlive, pushSkillAnnounce } from './305-elite-helpers.js';

// 舔狗转换唯一实现（2026-12-08）：把 team 里宋青书的「苦练成痴」原位替换成「舔狗」。
//   两条路共用：① ON_UNIT_SPAWNED 登场即转；② ON_ROUND_START 兜底扫。返回是否真的发生了转换。
function upgradeSongQingShuToLicker(team, log) {
    if (!team || !team._activeBuffs) return false;
    const song = findAlive(team, 'isSongQingshu');
    if (!song) return false;
    const buffs = team._activeBuffs;
    if (!hasBuff(buffs, BUFF_TYPES.SONG_TRAIN)) return false;   // 已转换 / 没苦练
    const zhou = findAlive(team, 'isZhouZhiruo');
    if (!zhou) return false;
    const idx = buffs.findIndex(b => b && b.key === BUFF_TYPES.SONG_TRAIN);
    if (idx < 0) return false;
    buffs[idx] = { ...buffs[idx], key: BUFF_TYPES.SONG_LICKER };
    pushSkillAnnounce(log, song, '舔狗，舔到最后应有尽有',
        `🐶 舔狗，舔到最后应有尽有：${song.name} 见${zhou.name}登场，苦练成痴化作舔狗！`,
        { floatText: '🐶', floatUid: song.uid, needsSeparator: true });
    return true;
}

// 宋青书
export function createSongQingshuComponent() {
    return {
        name: '宋青书',
        register(eventBus, A, B, log) {
            // 专属海克斯「苦练成痴」（2026-12-07 老板拍板）：每回合开始扣 8% 最大生命，换本回合一次完整额外行动。
            //   key 去重：组件 register 每回合重跑，eventBus.on 按函数引用判重会叠加，key 只挂一次。
            //   队伍/buff 全从 data.A/data.B 取——A/B 每回合新克隆，闭包持 register 时的旧引用会判废。
            registerSettlementHook({
                when: SIGNAL_TYPES.ON_ROUND_START,
                priority: L.ROUND_START.SONG_TRAIN,
                key: 'songQingShuTrain',
                handler: (data) => {
                    const song = [...(data.A || []), ...(data.B || [])].find(u => u && u.isSongQingshu && u.alive);
                    if (!song) return;
                    song.state._songTrainCost = 0;   // 每轮先清掉上一轮未结算的代价
                    const herSide = song.camp === CAMP_TYPES.ALLY ? data.A : data.B;
                    if (!herSide || !herSide._activeBuffs || !hasBuff(herSide._activeBuffs, BUFF_TYPES.SONG_TRAIN)) return;
                    const buffDef = (getGameData().buffs || {}).songQingShuTrain || {};
                    const pct = buffDef.hpCostPct != null ? buffDef.hpCostPct : 0.08;
                    const cost = Math.floor(getStat(song, 'maxHp') * pct);
                    if (cost <= 0 || song.hp <= cost) return;   // 血量不足 8% 上限：不把自己练死
                    // 2026-12-09 老板拍板：开局只给名额、不扣血；扣血与播报延后到真正消耗额度、第二击之前。
                    song.state._songTrainCost = cost;
                    song.state._extraActions = (song.state._extraActions || 0) + 1;   // core/210 行动循环消费（无阵营分支，六大派 NPC 同效）
                    pushSkillAnnounce(data.log, song, '苦练成痴',
                        `📖 苦练成痴：${song.name} 本回合苦练，获得一次额外行动（届时耗损 ${fmtNum(cost)} 生命）`,
                        { floatText: '📖', floatUid: song.uid });
                }
            });
            // 苦练代价结算（2026-12-09 老板拍板）：真正消耗额外行动、第二击开始前才扣血并播报。
            //   core/210 消耗额度时发 ON_EXTRA_ACTION（带当步 log）；只认宋青书本人，杨逍令牌等额外行动不误扣。
            registerSettlementHook({
                when: SIGNAL_TYPES.ON_EXTRA_ACTION,
                priority: 10,
                key: 'songTrainPayCost',
                handler: (data) => {
                    const song = data && data.unit;
                    if (!song || !song.isSongQingshu) return;
                    const cost = song.state._songTrainCost || 0;
                    if (cost <= 0 || !song.alive) return;
                    song.state._songTrainCost = 0;
                    const before = song.hp;
                    applyStatChange(song, 'hp', -cost, null, '苦练成痴');
                    pushSkillAnnounce(data.log, song, '苦练成痴',
                        `📖 苦练成痴：${song.name} 耗损 ${fmtNum(cost)} 生命（${fmtNum(before)} → ${fmtNum(song.hp)}），额外行动！`,
                        { floatText: '📖', floatUid: song.uid });
                }
            });
            // ── 舔狗（2026-12-08 老板拍板）──
            // 主路：周芷若以任何方式登场（spawnUnit 召唤 / 圣火不熄复活）→ 立刻转换，零延迟。
            //   信号由 core/205 spawnUnit 与 core/204 复活出口统一广播，以后新增召唤入口自动覆盖。
            registerSettlementHook({
                when: SIGNAL_TYPES.ON_UNIT_SPAWNED,
                priority: 10,
                key: 'songLickerSpawned',
                handler: (data) => {
                    const u = data.unit;
                    if (!u || !u.isZhouZhiruo) return;
                    upgradeSongQingShuToLicker(data.team, log);
                }
            });
            // 兜底：回合开始扫一次，覆盖非 spawnUnit / 非圣火复活的意外登场（正常路径不会走到）。
            //   优先级排在苦练成痴扣血之前：转换成功后本轮不再扣血、不再给额外行动。
            registerSettlementHook({
                when: SIGNAL_TYPES.ON_ROUND_START,
                priority: L.ROUND_START.SONG_TRAIN - 1,
                key: 'songLickerConvert',
                handler: (data) => {
                    const all = [...(data.A || []), ...(data.B || [])];
                    const song = all.find(u => u && u.isSongQingshu && u.alive);
                    if (!song) return;
                    song.state._lickerCounterFired = false;   // 护主每回合 1 次：回合开始复位
                    const side = song.camp === CAMP_TYPES.ALLY ? data.A : data.B;
                    upgradeSongQingShuToLicker(side, data.log);
                }
            });
            // 舔狗②：每次命中永久 +3 攻击力（无上限）
            registerSettlementHook({
                when: SIGNAL_TYPES.HIT_CONFIRMED,
                priority: L.HIT_CONFIRMED.SONG_LICKER_ATK,
                key: 'songLickerAtk',
                handler: (data) => {
                    const song = data.unit;
                    if (!song || !song.isSongQingshu || !song.alive) return;
                    // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                    const side = song.camp === CAMP_TYPES.ALLY ? data.A : data.B;
                    if (!side || !side._activeBuffs || !hasBuff(side._activeBuffs, BUFF_TYPES.SONG_LICKER)) return;
                    const gain = (getGameData().buffs || {}).songLicker?.atkPerHit ?? 3;
                    addMod(song, 'atk', { source: '舔狗', value: gain, ttl: 'permanent', group: 'songLicker', op: 'add' });
                    pushSkillAnnounce(data.log, song, '舔狗',
                        `🐶 舔狗：${song.name} 命中后攻击力 +${fmtNum(gain)}（当前 ${fmtNum(Math.floor(getStat(song, 'atk')))}）`,
                        { floatText: '🐶', floatUid: song.uid });
                }
            });
            // 舔狗③：周芷若被攻击 → 宋青书立刻反击攻击者一次（每回合最多 1 次）
            registerSettlementHook({
                when: SIGNAL_TYPES.HIT_CONFIRMED,
                priority: L.HIT_CONFIRMED.SONG_LICKER_GUARD,
                key: 'songLickerGuard',
                handler: (data) => {
                    const zhou = data.target;
                    const attacker = data.unit;
                    if (!zhou || !zhou.isZhouZhiruo || !zhou.alive) return;
                    if (!attacker || !attacker.alive) return;
                    const all = [...(data.A || []), ...(data.B || [])];
                    const song = all.find(u => u && u.isSongQingshu && u.alive);
                    if (!song || song === attacker || song.camp === attacker.camp) return;
                    const side = song.camp === CAMP_TYPES.ALLY ? data.A : data.B;
                    if (!side || !side._activeBuffs || !hasBuff(side._activeBuffs, BUFF_TYPES.SONG_LICKER)) return;
                    if (song.state._lickerCounterFired) return;
                    song.state._lickerCounterFired = true;
                    if (!data.extraRequests) data.extraRequests = [];
                    data.extraRequests.push({
                        unit: song, targetUid: attacker.uid, reason: 'lickerCounter',
                        actedMode: 'restore', actedSnapshot: song.state._acted,
                        priority: 12,
                        infoText: `🐶 舔狗护主：${zhou.name} 被攻击，${song.name} 立刻反击 ${attacker.name}！`
                    });
                }
            });
        }
    };
}
// ========== 宋青书机制（从 core/15 搬出，走 registerMechanicHandler 注册） ==========

// 苦练前置：场上无周芷若时，宋青书成为受益者
function checkKuLian(allyTeam) {
    const song = findAlive(allyTeam, 'isSongQingshu');
    if (!song) return null;
    const zhou = findAlive(allyTeam, 'isZhouZhiruo');
    if (zhou) return null;
    return song;
}

// 快乐回血：每层按 healPct 回一次，层数推进到下一档。
// levels 真值唯一来源：宋青书 mechanics 里 type=MECHANIC_TYPES.XIN_HUN 的 healLevels（批 1 已删 skills.params 死副本）。
function tickKuaiLeHeal(allUnits, log, declarations) {
    const xinHunMech = (getGameData()?.characters?.['宋青书']?.mechanics || []).find(m => m && m.type === MECHANIC_TYPES.XIN_HUN);
    const levels = xinHunMech?.healLevels;
    if (!levels) throw new Error('缺技能参数: 宋青书.mechanics.xinHun.healLevels');
    allUnits.forEach(unit => {
        if (!unit.state._kuaiLeStack || unit.state._kuaiLeStack.length === 0) return;
        if (!unit.alive) return;
        let totalHeal = 0;
        const newStack = [];
        unit.state._kuaiLeStack.forEach(layer => {
            const healAmount = Math.floor(unit.maxHp * layer.healPct);
            totalHeal += healAmount;
            const currentIdx = levels.indexOf(layer.healPct);
            if (currentIdx >= 0 && currentIdx < levels.length - 1) newStack.push({ healPct: levels[currentIdx + 1] });
        });
        if (totalHeal > 0) {
            const hpBefore = Math.floor(unit.hp);
            // 飘字取实际落地值（截脉/寒毒打折后）
            const actualHeal = previewHeal(unit, totalHeal);
            const hpAfterPredicted = hpBefore + actualHeal;
            if (declarations) {
                declarations.push({ type: EFFECT_TYPES.ROUND_STAT_GRANT, field: 'hp', delta: totalHeal, target: unit, source: null, reason: '快乐回血' });
                // 审计账本：快乐回血自身 hp 贡献记进 unit._audit.hp，供体检按 group='kuaiLeHeal' 比对
                recordHpAudit(unit, 'kuaiLeHeal', actualHeal, '快乐回血'); // 账本记实际落地值（与 fact heal 同口径）
            } else {
                applyStatChange(unit, 'hp', totalHeal, null, '快乐回血');
            }
            log.push({ factType: FACT_TYPES.KUAI_LE_HEAL, data: { unitName: unit.name, unitUid: unit.uid, heal: actualHeal, hpBefore: fmtHp(hpBefore), hpAfter: fmtHp(hpAfterPredicted), layers: unit.state._kuaiLeStack.length } });
        }
        Object.assign(unit.state, { _kuaiLeStack: newStack });
    });
}

// 性奋状态授予：周芷若存活时，宋青书本回合获得额外攻击机会
function applyXingFenGrant(allyTeam, log) {
    const zhou = findAlive(allyTeam, 'isZhouZhiruo');
    const song = findAlive(allyTeam, 'isSongQingshu');
    if (!zhou || !song) return;
    Object.assign(song.state, { _xingFenActive: true });
    log.push({ factType: FACT_TYPES.XING_FEN_GRANT, data: { zhouName: zhou.name, songName: song.name } });
}

function canXingFenTrigger(attacker) {
    if (!attacker.isSongQingshu) return false;
    if (!attacker.state._xingFenActive) return false;
    if (!attacker.alive) return false;
    return true;
}

function consumeXingFen(attacker) {
    Object.assign(attacker.state, { _xingFenActive: false });
}

// 机制① 九阴白骨爪连锁
export const chainClawHandler = {
    // jealous / jealous2 为可选嫉妒态覆盖对象（张无忌在场 / 小昭姐妹在场时用），不进必需字段
    fields: {
        baseDmg: 'number', chainProcChance: 'number', chainProcMax: 'number',
        chainProcRampAt: 'number', songDeadBonus: 'number', chainProcDecay: 'number',
        lostHpRatio: 'number', maxHpRatio: 'number', executeThreshold: 'number'
    },
    install({ eventBus, decl }) {
        const meta = MECHANIC_META[MECHANIC_TYPES.CHAIN_CLAW];
        eventBus.on(SIGNAL_TYPES[meta.signalKeys[0]], meta.priority, (data) => {
            const { unit, target, dmg, log, allySide, enemySide } = data;
            if (!unit || unit.name !== decl.name) return;
            if (!target || !target.alive) return;
            // 免疫白骨爪（庄铮·断锤形态）：2026-11-12 老板拍板改「爪子可造成 1 点」——链不再一刀断，
            //   每爪 1 点，5 点血的庄铮被连续 5 爪打死（_dmgCap=1 在 core/217 自动截每爪伤害到 1 点）。
            //   旧版演 0 伤害 + 链断，观感像「抓不穿 / 爪子对无敌无效」。
            const rng = getBattleRng();
            const zhangAlive = enemySide && enemySide.some(u => u.isZhang && u.alive);
            // 嫉妒档（2026-11-20）：1 = 张无忌在场（原嫉妒）；2 = 小昭·姊/妹在场（嫉妒2，数值暂同嫉妒1，后续再分化）
            const xiaoZhaoAlive = enemySide && enemySide.some(u => (u.isXiaoZhaoSister || u.isXiaoZhaoBrother) && u.alive);
            // 掌门傀儡（2026-12-06 老板拍板）：周芷若队伍挂 ZHOU_PUPPET 海克斯时，白骨爪无条件按嫉妒档
            //   （不看张无忌/姊妹在不在——策反傀儡局里张无忌多半不在敌侧，默认档会白板）
            // 周芷若的队不能假定是宋青书那队：309 掌门傀儡策反会同时改 camp + 把她挪到对面 side 数组。
            //   故按数组归属判她此刻在哪队（attack 载荷里 allySide/enemySide 是出手者视角，不能按 camp 选边）。
            const zhouUnit = (data.allySide || []).find(u => u && u.alive && u.isZhouZhiruo)
                          || (data.enemySide || []).find(u => u && u.alive && u.isZhouZhiruo);
            const zhouSide = !zhouUnit ? null : ((data.allySide || []).includes(zhouUnit) ? data.allySide : data.enemySide);
            const zhouPuppet = zhouSide && zhouSide._activeBuffs && hasBuff(zhouSide._activeBuffs, BUFF_TYPES.ZHOU_PUPPET);
            const jealousTier = zhouPuppet ? 1 : (zhangAlive ? 1 : (xiaoZhaoAlive ? 2 : 0));
            const s = jealousTier === 2 ? { ...decl, ...(decl.jealous2 || decl.jealous || {}) }
                : jealousTier === 1 ? { ...decl, ...(decl.jealous || {}) } : decl;
            const baseHit = s.baseDmg;
            // 首爪必发（老板拍板）：取消「每回合首次出手」的进入门槛，每次出手第一爪都必发，
            //   只有后续每爪才掷骰（见下方 while 循环）。
            // 连锁概率终版（老板拍板）：满血基准 chainProcChance(0.80)，按周芷若**自身**已损失血量
            //   线性升到 0 血时的 chainProcMax(1.00)——已损失比达到 chainProcRampAt(1.00) 到顶；
            //   场上无存活宋青书再 +songDeadBonus(0.10)，理论上可超 1.00（超过的部分等价「保底必连几爪」）；
            //   链条内每多连一爪概率 −chainProcDecay(0.01)，累减到 ≤0 必断（天然保证不会无限连）；
            //   chainProb 每次出手现算，故她下次出手自动回复原值。
            const selfLostRatio = unit.maxHp > 0 ? Math.max(0, (unit.maxHp - unit.hp) / unit.maxHp) : 0;
            const rampT = s.chainProcRampAt > 0 ? Math.min(selfLostRatio / s.chainProcRampAt, 1) : 1;
            const song = findAlive(allySide, 'isSongQingshu');
            let chainProb = s.chainProcChance + (s.chainProcMax - s.chainProcChance) * rampT;
            if (!song) chainProb += s.songDeadBonus;

            const hits = [];
            let executeInfo = null;
            let totalHeal = 0;
            let simulatedTargetHp = target.hp;
            let simulatedShield = target.state._shield || 0;
            let simulatedPermShield = target.state._permShield || 0;
            let simulatedSongHp = song ? song.hp : 0;
            let depth = 0;

            while (simulatedTargetHp > 0 && !target.state._pendingDeath && depth < 100) {
                if (depth > 0 && rng.next() > chainProb - (depth - 1) * s.chainProcDecay) break;
                const lostHp = target.maxHp - simulatedTargetHp;
                const ratioDmg = Math.floor((lostHp * s.lostHpRatio + target.maxHp * s.maxHpRatio) * 10) / 10;
                const bonusDmg = Math.floor((baseHit + Math.max(0, ratioDmg)) * 10) / 10;
                let hpLoss = bonusDmg;
                if (simulatedShield > 0) {
                    const a = Math.min(simulatedShield, hpLoss);
                    simulatedShield -= a;
                    hpLoss -= a;
                }
                if (simulatedPermShield > 0) {
                    const a = Math.min(simulatedPermShield, hpLoss);
                    simulatedPermShield -= a;
                    hpLoss -= a;
                }
                // 2026-11-18 老板拍板：单次受伤上限（庄铮·断锤三式 _dmgCap）在模拟层同样要截断。
                //   不截的话首爪就把模拟血打穿 → 连锁在第 1 爪就断，而实际落地每爪只掉 1 点、能连 8 爪。
                //   顺序与 core/217 落地一致：先扣护盾，再按 cap 截断。
                const dmgCap = target.state._dmgCap || 0;
                if (dmgCap > 0 && hpLoss > dmgCap) hpLoss = dmgCap;
                simulatedTargetHp -= hpLoss;
                const isDeadByHit = simulatedTargetHp <= 0;
                const hpPctAfter = simulatedTargetHp / target.maxHp;
                const execThreshold = s.executeThreshold;
                // 免疫斩杀拦截
                const isExecute = !isDeadByHit && hpPctAfter <= execThreshold && simulatedTargetHp > 0 && !target.state._immuneExecute;
                // hpAfter 出口洗一位小数：连锁是「累减→重算」循环，simulatedTargetHp 浮点减法会攒尾巴（7.8000…001），
                //   不洗会渗进血条同步（player/46 HP_CHANGE）和下一爪的 lostHp 输入
                const hpAfterClean = Math.round(simulatedTargetHp * 10) / 10;
                hits.push({ dmg: bonusDmg, factType: FACT_TYPES.CLAW_HIT, data: { unitName: unit.name, targetName: target.name, dmg: bonusDmg, isExecute, jealous: jealousTier > 0, jealousTier, depth, hpAfter: hpAfterClean, targetUid: target.uid }, isClawHit: true, clawAttackerUid: unit.uid, clawTargetUid: target.uid, isExecute });
                if (song && song.alive) {
                    const healAmount = Math.min(bonusDmg, song.maxHp - simulatedSongHp);
                    totalHeal += healAmount;
                    simulatedSongHp += healAmount;
                }
                if (isDeadByHit) break;
                if (isExecute) {
                    // 斩杀那一刀同样回血给宋青书（老板拍板）：斩杀伤害=目标残血（设计值，
                    //   core/16 落地时取扣减后同口径），按每爪同公式计入 totalHeal
                    if (song && song.alive) {
                        const execHeal = Math.min(Math.round(simulatedTargetHp), song.maxHp - simulatedSongHp);
                        if (execHeal > 0) { totalHeal += execHeal; simulatedSongHp += execHeal; }
                    }
                    executeInfo = { factType: FACT_TYPES.CLAW_EXECUTE, data: { unitName: unit.name, targetName: target.name, unitUid: unit.uid, targetUid: target.uid }, isClawHit: true, clawAttackerUid: unit.uid, clawTargetUid: target.uid, isExecute: true };
                    break;
                }
                depth++;
            }

            if (hits.length > 0 && data && data.declarations) {
                data.declarations.push({ type: EFFECT_TYPES.CLAW_CHAIN, source: unit, target, hits, execute: executeInfo });
                // 白骨爪寒毒（2026-11-21 老板口径）：原「截脉减疗 66%」改为寒毒入体——每回合损失 4% 最大生命、持续 3 回合。
                //   毒桶独立（_baiGuHanDu）：由 modules/331 的 dotTick 公共原语结算，不需要寒离飒在场；
                //   每回合结算走 content 的 dotTick 声明，本处只负责挂毒与战报/飘字。
                if (target && target.alive) {
                    const prev = target.state._baiGuHanDu;
                    const stacks = (prev && prev.remaining > 0 ? (prev.stacks || 1) : 0) + 1;
                    target.state._baiGuHanDu = { remaining: 3, dotPercents: [0.04], stacks };
                    pushSkillAnnounce(data.log, unit, '九阴白骨爪',
                        `❄️ 白骨爪寒毒入体：${target.name} 每回合损失 4% 生命（3回合${stacks > 1 ? `，×${stacks}层` : ''}）`,
                        { floatText: '❄️', floatUid: target.uid });
                }
            }
            if (totalHeal > 0 && song && song.alive && data && data.declarations) {
                data.declarations.push({ type: EFFECT_TYPES.HEAL, value: totalHeal, source: song, factType: FACT_TYPES.CLAW_HEAL, factData: { totalHeal, unitUid: song.uid } });
                // 审计账本：爪击回血自身 hp 贡献记进 unit._audit.hp，供体检按 group='clawHeal' 比对
                recordHpAudit(song, 'clawHeal', totalHeal, '爪击回血');
            } else if (song && song.alive) {
                log.push({ factType: FACT_TYPES.CLAW_NO_HEAL, data: {} });
            }
        });
    }
};

// 机制② 苦练：全队永久属性加成，宋青书双倍；周芷若缺席时享有优先出手
export const kuLianHandler = {
    fields: { atkBonus: 'number', defBonus: 'number', hpBonus: 'number' },
    install({ eventBus, decl }) {
        const s = { atkBonus: decl.atkBonus, defBonus: decl.defBonus, hpBonus: decl.hpBonus };
        const meta = MECHANIC_META[MECHANIC_TYPES.KU_LIAN];
        eventBus.on(SIGNAL_TYPES[meta.signalKeys[0]], meta.priority[0], (data) => {
            const B = data.B;
            const kuLianSong = checkKuLian(B);
            if (!kuLianSong) return;
            Object.assign(kuLianSong.state, { _kuLianActive: true });
            // 苦练受益池收编 getBenefitTargets 裁判：原写法只排死人和拒马，
            // 垂死、天上蝶蛛、附身中的都能白吃加成——与乾坤衍生/振奋/生生不息溢出同口径
            const targets = getBenefitTargets(B);
            const kuLianTargets = [];
            for (const u of targets) {
                const mult = u.uid === kuLianSong.uid ? 3 : 1;   // 宋青书三倍（2026-11-15 老板拍板，原双倍）
                // 实际增量提到变量：既给 addMod 也给下方 targets 名单，保证「声明 == 实际」逐人一致
                const atkDelta = s.atkBonus * mult;
                const defDelta = s.defBonus * mult;
                const maxHpDelta = s.hpBonus * mult;
                addMod(u, 'atk', { source: '苦练', value: atkDelta, ttl: 'permanent', group: 'kuLian', op: 'add' });
                addMod(u, 'def', { source: '苦练', value: defDelta, ttl: 'permanent', group: 'kuLian', op: 'add' });
                addMod(u, 'maxHp', { source: '苦练', value: maxHpDelta, ttl: 'permanent', group: 'kuLian', op: 'add' });
                refreshMaxHp(u, null, '苦练');
                kuLianTargets.push({ unitName: u.name, atkDelta, defDelta, maxHpDelta });
            }
            data.log.push({ factType: FACT_TYPES.KU_LIAN_PRIORITY, data: { unitName: kuLianSong.name } });
            // 数值声明 fact：原字段（unitName/atkBonus/defBonus/hpBonus）保留给渲染不动画面；
            // 新增 targets 名单——每人实际已乘 mult 的增量，供体检对照器按 group='kuLian' 逐人比对。
            // 坑点：原来只发未乘 mult 的原始值，本人那一份（×2）会被对照器判成翻倍，故必须走 targets。
            data.log.push({ factType: FACT_TYPES.KU_LIAN, data: { unitName: kuLianSong.name, atkBonus: s.atkBonus, defBonus: s.defBonus, hpBonus: s.hpBonus, targets: kuLianTargets } });
        });
        eventBus.on(SIGNAL_TYPES[meta.signalKeys[1]], meta.priority[1], (data) => {
            if (!data.unit.isSongQingshu || !data.unit.alive) return;
            const zhou = data.allySide && findAlive(data.allySide, 'isZhouZhiruo');
            if (!zhou) data.declaration.priority = 1;
        });
    }
};

// 机制③ 新婚：宋青书攻击后扣周芷若血、叠快乐层、自身永久减上限（性奋代价）
export const xinHunHandler = {
    fields: { hpDeduct: 'number', healLevels: 'numberArray' },
    install({ eventBus, decl }) {
        const meta = MECHANIC_META[MECHANIC_TYPES.XIN_HUN];
        eventBus.on(SIGNAL_TYPES[meta.signalKeys[0]], meta.priority, (data) => {
            const { unit, allySide, log } = data;
            if (!unit || unit.name !== decl.name || !unit.alive) return;
            const zhou = findAlive(allySide, 'isZhouZhiruo');
            if (!zhou) return;
            // 舔狗形态（2026-12-08）：性奋代价改递增（见下方 maxHp 分支）
            const ownSide = unit.camp === CAMP_TYPES.ALLY ? data.A : data.B;
            const licker = !!(ownSide && ownSide._activeBuffs && hasBuff(ownSide._activeBuffs, BUFF_TYPES.SONG_LICKER));
            const hpDeduct = decl.hpDeduct;
            const healLevels = decl.healLevels;
            applyStatChange(zhou, 'hp', -hpDeduct, unit, '新婚扣血', false);
            zhou.state._kuaiLeStack.push({ healPct: healLevels[0] });
            if (zhou.hp <= 0) { if (!zhou.state._deathTime) zhou.state._deathTime = Date.now(); }
            log.push({ factType: FACT_TYPES.XIN_HUN, data: { attackerName: unit.name, targetName: zhou.name, hpDeduct, healPct: healLevels[0], stackCount: zhou.state._kuaiLeStack.length, zhouUid: zhou.uid, zhouHpAfter: zhou.hp } });
            if (zhou.state._pendingDeath) log.push({ factType: FACT_TYPES.XIN_HUN_DEATH, data: { unitName: zhou.name, uidD: zhou.uid } });
            Object.assign(unit.state, { _xingFenPenaltyCount: (unit.state._xingFenPenaltyCount || 0) + 1 });
            // 舔狗（2026-12-08）：性奋的生命上限代价反转为递增（第 1 次 +1、第 2 次 +2…，无上限）
            if (licker) {
                const gain = unit.state._xingFenPenaltyCount;
                const oldMaxHp = unit.maxHp;
                addMod(unit, 'maxHp', { source: '舔狗·性奋反转', value: gain, ttl: 'permanent', group: 'xingFenCost', op: 'add' });
                refreshMaxHp(unit, null, '舔狗·性奋反转');
                pushSkillAnnounce(log, unit, '舔狗',
                    `🐶 舔狗：性奋代价反转，生命上限 +${fmtNum(gain)}（${fmtNum(Math.floor(oldMaxHp))} → ${fmtNum(Math.floor(unit.maxHp))}）`,
                    { floatText: '🐶', floatUid: unit.uid });
                return;
            }
            // 首攻免扣（老板拍板）：本次减上限 = 累计攻击次数 − 1（第 1 次不扣、第 2 次 -1、第 3 次 -2…）
            const penalty = unit.state._xingFenPenaltyCount - 1;
            if (penalty > 0 && unit.maxHp > 1) {
                const oldMaxHp = unit.maxHp;
                addMod(unit, 'maxHp', { source: '性奋代价', value: -penalty, ttl: 'permanent', group: 'xingFenCost', op: 'add' });
                refreshMaxHp(unit, null, '性奋代价');
                log.push({ factType: FACT_TYPES.XING_FEN_COST, data: { unitName: unit.name, oldMaxHp, newMaxHp: Math.floor(unit.maxHp), penalty } });
            }
        });
    }
};

// 性奋额外攻击的出手体（命中后 / 本击被免疫后共用）：重新选敌打第二下
function xingFenExtraAttack(data, decl) {
    const { unit, allySide, enemySide, log } = data;
    if (!unit || unit.name !== decl.name || !unit.isSongQingshu || !unit.alive || unit.state._xingFenExtraAttacking) return;
    if (!canXingFenTrigger(unit)) return;
    consumeXingFen(unit);
    log.push({ factType: FACT_TYPES.XING_FEN_EXTRA_ATTACK, data: { unitName: unit.name } });
    unit.state._xingFenExtraAttacking = true;
    processUnitAttack(unit, allySide, enemySide, log, data.A, data.B, data.state, null, null);
    unit.state._xingFenExtraAttacking = false;
}

// 机制④ 性奋：回合开始授予；命中后额外攻击；本击被免疫（妹妹飞天）同样算一次出手；未命中重试
export const xingFenHandler = {
    install({ eventBus, decl }) {
        const meta = MECHANIC_META[MECHANIC_TYPES.XING_FEN];
        eventBus.on(SIGNAL_TYPES[meta.signalKeys[0]], meta.priority[0], (data) => {
            applyXingFenGrant(data.B, data.log);
            tickKuaiLeHeal(data.A.concat(data.B), data.log, data.declarations);
        });
        eventBus.on(SIGNAL_TYPES[meta.signalKeys[1]], meta.priority[1], (data) => xingFenExtraAttack(data, decl));
        // 本击被免疫（AFTER_ATTACK_IMMUNE）也算一次出手：免疫分支不广播 AFTER_ATTACK，
        //   走专用信号让性奋额外攻击照发并重新选敌——第一下打妹妹飞天 → 第二下改打别人
        eventBus.on(SIGNAL_TYPES[meta.signalKeys[2]], meta.priority[2], (data) => xingFenExtraAttack(data, decl));
        eventBus.on(SIGNAL_TYPES[meta.signalKeys[3]], meta.priority[3], (data) => {
            const { unit, target } = data;
            if (!unit || unit.name !== decl.name || !unit.isSongQingshu || !unit.alive) return;
            if (!canXingFenTrigger(unit)) return;
            consumeXingFen(unit);
            // 改走 extraRequests：AFTER_MISS 期间同步 processUnitAttack 会让整段「重试攻击组」排到 MISS 之前；
            //   交给 core/10 在 MISS fact + 声明类 fact 落账之后统一执行，顺序才对。
            const sink = Array.isArray(data.deferredFacts) ? data.deferredFacts : (data.log || []);
            sink.push({ factType: FACT_TYPES.XING_FEN_RETRY, data: { unitName: unit.name } });
            // 目标：原目标还活着就再打同一个
            const tgtUid = (target && target.alive && !target.state._pendingDeath) ? target.uid : null;
            if (!data.extraRequests) data.extraRequests = [];
            data.extraRequests.push({
                unit,
                targetUid: tgtUid,
                reason: 'xingFenRetry',
                actedMode: 'allow',
                priority: 50
            });
        });
    }
};
