// modules/310-elite-sixsects-songqingshu.js — 宋青书（技能卡：苦练成痴/舔狗专属海克斯；四项机制处理器在 modules/374）
// 预估字节数：约 5.8 KB（5900 字节）
// V7.0.2 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V7.0.1 | 2026-12-29 版本日志补登：对齐已抬升的 VER 7.0.1（本轮核心改动为架构迁移/拆分收口）
// V7.0.0 | 2026-12-27 线A：从 legacy registerElite 回合组件迁成 core/247 技能卡 songQingShu.kuLianChi（6 个触发器等价）
export const VER = 'modules/310-elite-sixsects-songqingshu.js V7.0.2';
import { hasHeroFlag } from '../core/202-unit.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
import { requireBuffField } from '../core/201-config-5v5.js';
import { applyStatChange, addMod, getStat } from '../core/214-battle-shared.js';
import { teamOf } from '../core/203-battle-utils.js';
import { isActed } from '../core/218-state-keys.js';
import { EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { hasBuff } from '../core/203-battle-utils.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { findAlive, pushSkillAnnounce } from './305-elite-helpers.js';
import { registerAbilityCard } from '../core/247-ability-context.js';

// 舔狗转换唯一实现（2026-12-08）：把 team 里宋青书的「苦练成痴」原位替换成「舔狗」。
function upgradeSongQingShuToLicker(team, log) {
    if (!team || !team._activeBuffs) return false;
    const song = findAlive(team, u => !!hasHeroFlag(u, 'isSongQingshu'));
    if (!song) return false;
    const buffs = team._activeBuffs;
    if (!hasBuff(buffs, BUFF_TYPES.SONG_TRAIN)) return false;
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

registerAbilityCard({
    id: 'songQingShu.kuLianChi',
    owner: '宋青书',
    label: '苦练成痴',
    triggers: [
        {
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: L.ROUND_START.SONG_TRAIN,
            key: 'songQingShuTrain',
            handler(ctx, data) {
                const song = [...(data.A || []), ...(data.B || [])].find(u => u && hasHeroFlag(u, 'isSongQingshu') && u.alive);
                if (!song) return;
                removeEffectInstance(song, 'songTrainCost');
                const herSide = teamOf(song, data.A, data.B);
                if (!herSide || !herSide._activeBuffs || !hasBuff(herSide._activeBuffs, BUFF_TYPES.SONG_TRAIN)) return;
                const pct = requireBuffField('songQingShuTrain', 'hpCostPct');
                const cost = Math.floor(getStat(song, 'maxHp') * pct);
                if (cost <= 0 || song.hp <= cost) return;
                addEffectInstance(song, 'songTrainCost', { owner: song.name, label: '苦练成痴待扣血', cost, rounds: 0 });
                const eaInst = getEffectInstance(song, 'extraAction');
                if (eaInst) updateEffectInstance(song, 'extraAction', { charges: (eaInst.charges || 0) + 1 });
                else addEffectInstance(song, 'extraAction', { owner: '宋青书', label: '苦练成痴', rounds: 0, charges: 1 });
                pushSkillAnnounce(data.log, song, '苦练成痴',
                    `📖 苦练成痴：${song.name} 本回合苦练，获得一次额外行动（届时耗损 ${fmtNum(cost)} 生命）`,
                    { floatText: '📖', floatUid: song.uid });
            }
        },
        {
            when: SIGNAL_TYPES.ON_EXTRA_ACTION,
            priority: 10,
            key: 'songTrainPayCost',
            handler(ctx, data) {
                const song = data && data.unit;
                if (!song || !hasHeroFlag(song, 'isSongQingshu')) return;
                const cost = (getEffectInstance(song, 'songTrainCost') || {}).cost || 0;
                if (cost <= 0 || !song.alive) return;
                removeEffectInstance(song, 'songTrainCost');
                const before = song.hp;
                applyStatChange(song, 'hp', -cost, null, '苦练成痴');
                pushSkillAnnounce(data.log, song, '苦练成痴',
                    `📖 苦练成痴：${song.name} 耗损 ${fmtNum(cost)} 生命（${fmtNum(before)} → ${fmtNum(song.hp)}），额外行动！`,
                    { floatText: '📖', floatUid: song.uid });
            }
        },
        {
            when: SIGNAL_TYPES.ON_UNIT_SPAWNED,
            priority: 10,
            key: 'songLickerSpawned',
            handler(ctx, data) {
                const u = data.unit;
                if (!u || !u.isZhouZhiruo) return;
                upgradeSongQingShuToLicker(data.team, data.log);
            }
        },
        {
            when: SIGNAL_TYPES.ON_ROUND_START,
            priority: L.ROUND_START.SONG_TRAIN - 1,
            key: 'songLickerConvert',
            handler(ctx, data) {
                const all = [...(data.A || []), ...(data.B || [])];
                const song = all.find(u => u && hasHeroFlag(u, 'isSongQingshu') && u.alive);
                if (!song) return;
                const side = teamOf(song, data.A, data.B);
                upgradeSongQingShuToLicker(side, data.log);
            }
        },
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.SONG_LICKER_ATK,
            key: 'songLickerAtk',
            handler(ctx, data) {
                const song = data.unit;
                if (!song || !hasHeroFlag(song, 'isSongQingshu') || !song.alive) return;
                const side = teamOf(song, data.A, data.B);
                if (!side || !side._activeBuffs || !hasBuff(side._activeBuffs, BUFF_TYPES.SONG_LICKER)) return;
                const gain = requireBuffField('songLicker', 'atkPerHit');
                addMod(song, 'atk', { source: '舔狗', value: gain, ttl: 'permanent', group: 'songLicker', op: 'add', kind: 'growth' });
                pushSkillAnnounce(data.log, song, '舔狗',
                    `🐶 舔狗：${song.name} 命中后攻击力 +${fmtNum(gain)}（当前 ${fmtNum(Math.floor(getStat(song, 'atk')))}）`,
                    { floatText: '🐶', floatUid: song.uid });
            }
        },
        {
            when: SIGNAL_TYPES.HIT_CONFIRMED,
            priority: L.HIT_CONFIRMED.SONG_LICKER_GUARD,
            key: 'songLickerGuard',
            handler(ctx, data) {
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
        }
    ]
});

export { chainClawHandler, kuLianHandler, xinHunHandler, xingFenHandler } from './374-songqingshu-handlers.js';
