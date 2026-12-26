// modules/310-elite-sixsects-songqingshu.js — 宋青书（专属海克斯/舔狗组件；四项机制处理器已拆 modules/374-songqingshu-handlers.js）
// 预估字节数：约 5.7 KB（5800 字节）
// V6.30.0 | 2026-12-25 结构优化二十一：白骨爪连锁/苦练/新婚/性奋四个 handler 及辅助函数拆至 modules/374-songqingshu-handlers.js，本文件保留兼容再导出
export const VER = 'modules/310-elite-sixsects-songqingshu.js V6.30.0';
import { hasHeroFlag } from '../core/202-unit.js';
import { isXiaoZhaoBrotherUnit } from '../core/232-unit-kind.js';
import { CONFIG, getGameData, requireBuffField } from '../core/201-config-5v5.js';
import { applyStatChange, addMod, getStat, getBattleRng, refreshMaxHp, recordHpAudit, previewHeal } from '../core/214-battle-shared.js';
import { getBenefitTargets, resolveTargetRelation, canStackWith, teamOf } from '../core/203-battle-utils.js';
import { isImmuneTo, isActed } from '../core/218-state-keys.js';
import { processUnitAttack } from '../core/209-battle-attack.js';
import { EFFECT_TYPES, EXECUTION_LAYER as L, registerSettlementHook } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, FACT_TYPES, MECHANIC_TYPES, MECHANIC_META, STACK_RULES } from '../infra/106-battle-enums.js';
import { BUFF_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { hasBuff } from '../core/203-battle-utils.js';   // hasBuff 真身在 203（204 只 import 不导出）
import { fmtHp, fmtNum } from '../infra/102-core-utils.js';
import { findAlive, pushSkillAnnounce } from './305-elite-helpers.js';

// 舔狗转换唯一实现（2026-12-08）：把 team 里宋青书的「苦练成痴」原位替换成「舔狗」。
//   两条路共用：① ON_UNIT_SPAWNED 登场即转；② ON_ROUND_START 兜底扫。返回是否真的发生了转换。
function upgradeSongQingShuToLicker(team, log) {
    if (!team || !team._activeBuffs) return false;
    const song = findAlive(team, u => !!hasHeroFlag(u, 'isSongQingshu'));
    if (!song) return false;
    const buffs = team._activeBuffs;
    if (!hasBuff(buffs, BUFF_TYPES.SONG_TRAIN)) return false;   // 已转换 / 没苦练
    const zhou = findAlive(team, u => !!u.isZhouZhiruo);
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
                    const song = [...(data.A || []), ...(data.B || [])].find(u => u && hasHeroFlag(u, 'isSongQingshu') && u.alive);
                    if (!song) return;
                    song.state._songTrainCost = 0;   // 每轮先清掉上一轮未结算的代价
                    const herSide = teamOf(song, data.A, data.B);
                    if (!herSide || !herSide._activeBuffs || !hasBuff(herSide._activeBuffs, BUFF_TYPES.SONG_TRAIN)) return;
                    const pct = requireBuffField('songQingShuTrain', 'hpCostPct');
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
                    if (!song || !hasHeroFlag(song, 'isSongQingshu')) return;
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
                    const song = all.find(u => u && hasHeroFlag(u, 'isSongQingshu') && u.alive);
                    if (!song) return;
                    const side = teamOf(song, data.A, data.B);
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
                    if (!song || !hasHeroFlag(song, 'isSongQingshu') || !song.alive) return;
                    // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                    const side = teamOf(song, data.A, data.B);
                    if (!side || !side._activeBuffs || !hasBuff(side._activeBuffs, BUFF_TYPES.SONG_LICKER)) return;
                    const gain = requireBuffField('songLicker', 'atkPerHit');
                    addMod(song, 'atk', { source: '舔狗', value: gain, ttl: 'permanent', group: 'songLicker', op: 'add', kind: 'growth' });
                    pushSkillAnnounce(data.log, song, '舔狗',
                        `🐶 舔狗：${song.name} 命中后攻击力 +${fmtNum(gain)}（当前 ${fmtNum(Math.floor(getStat(song, 'atk')))}）`,
                        { floatText: '🐶', floatUid: song.uid });
                }
            });
            // 舔狗③：周芷若被攻击 → 宋青书立刻反击攻击者一次（不限每回合次数）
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
                    const song = all.find(u => u && hasHeroFlag(u, 'isSongQingshu') && u.alive);
                    if (!song || song === attacker || song.camp === attacker.camp) return;
                    const side = teamOf(song, data.A, data.B);
                    if (!side || !side._activeBuffs || !hasBuff(side._activeBuffs, BUFF_TYPES.SONG_LICKER)) return;
                    if (!data.extraRequests) data.extraRequests = [];
                    data.extraRequests.push({
                        unit: song, targetUid: attacker.uid, reason: 'lickerCounter',
                        actedMode: 'restore', actedSnapshot: isActed(song),
                        priority: 12,
                        infoText: `🐶 舔狗护主：${zhou.name} 被攻击，${song.name} 立刻反击 ${attacker.name}！`
                    });
                }
            });
        }
    };
}

export { chainClawHandler, kuLianHandler, xinHunHandler, xingFenHandler } from './374-songqingshu-handlers.js';
