#!/usr/bin/env node
import { CONFIG, getSisterHexEnhance } from '../../core/201-config-5v5.js';
import { CAMP_TYPES, BUFF_TYPES } from '../../infra/106-battle-enums.js';
import { hasCarryTarget, filterAvailableBuffs } from '../../modules/329-buff-tools.js';
const SISTER_BONUS_KEYS = [BUFF_TYPES.HOT_BLOOD, BUFF_TYPES.WIND_ASSAULT, BUFF_TYPES.UNITY];
export function tickAndPickBuffs(activeBuffs, ally, enemy, round, seed, pickNew, withEnemy = true, forcePick = null) {
    var next = (activeBuffs || []).map(function (b) { return { ...b, remaining: b.remaining - 1 }; })
        .filter(function (b) { return b.remaining > 0; });
    if (!pickNew) return next;
    var turn = Math.floor(round / 3); // 第几次补选（round=1 预注入时为 0，其后 3/6/9… 递增）
    var sides = withEnemy
        ? [{ camp: CAMP_TYPES.ALLY, team: ally, off: 0 }, { camp: CAMP_TYPES.ENEMY, team: enemy, off: 1 }]
        : [{ camp: CAMP_TYPES.ALLY, team: ally, off: 0 }];
    for (var i = 0; i < sides.length; i++) {
        var s = sides[i];
        var mine = next.filter(function (b) { return (b.target || CAMP_TYPES.ALLY) === s.camp; });
        var existing = mine.map(function (b) { return b.key; });
        var alive = (s.team || []).filter(function (u) { return u && u.alive; });
        var avail = filterAvailableBuffs(
            mine,
            s.team,
            { usedKeys: existing, enemyTeam: (enemy || []).filter(function (u) { return u && u.alive; }) }
        ).filter(function (k) {
            return k !== BUFF_TYPES.CARRY || hasCarryTarget(s.team);
        }).sort();
        if (!avail.length) continue;
        var pick = (forcePick && s.camp === CAMP_TYPES.ALLY && avail.indexOf(forcePick) !== -1)
            ? forcePick
            : avail[(seed + turn + s.off) % avail.length];
        var def = CONFIG.BUFFS[pick] || {};
        var sisterAlive = (s.team || []).some(function (u) { return u && u.alive && u.isXiaoZhaoSister; });
        var duration = def.duration || CONFIG.BUFF_DURATION || 4;
        if (sisterAlive && SISTER_BONUS_KEYS.indexOf(pick) !== -1) {
            var enhKey = pick === BUFF_TYPES.HOT_BLOOD ? 'hotBlood'
                : (pick === BUFF_TYPES.WIND_ASSAULT ? 'windAssault' : 'unity');
            var sisterEnh = getSisterHexEnhance(enhKey);
            if (!sisterEnh || sisterEnh.extraDuration == null) {
                throw new Error(`002-hex-enhance.json 缺 sister.${enhKey}.extraDuration`);
            }
            duration += sisterEnh.extraDuration;
        }
        var nb = { key: pick, target: s.camp, remaining: duration, name: def.name || pick };
        if (def.permanent) nb.permanent = true;
        if (pick === BUFF_TYPES.HOLY_FLAME) {
            var c1 = ((seed + round + s.off) % 3) + 1, c2 = ((seed + round * 3 + s.off) % 3) + 1;
            nb.cols = (c1 === c2 ? [c1, (c1 % 3) + 1] : [c1, c2]).sort(function (a, b) { return a - b; });
            var r1 = ((seed * 2 + round + s.off) % 3) + 1, r2 = ((seed * 3 + round + s.off) % 3) + 1;
            nb.rows = (r1 === r2 ? [r1, (r1 % 3) + 1] : [r1, r2]).sort(function (a, b) { return a - b; });
        }
        next.push(nb);
        if (s.camp === CAMP_TYPES.ALLY) {
            var xzBrother = alive.find(function (u) { return u.isXiaoZhaoBrother; });
            if (xzBrother) {
                if (!xzBrother.state._permanentBuffs) Object.assign(xzBrother.state, { _permanentBuffs: [] });
                if (!xzBrother.state._permanentBuffs.some(function (b) { return b.key === nb.key; })) {
                    xzBrother.state._permanentBuffs.push({ ...nb, remaining: Infinity });
                }
            }
        }
    }
    return next;
}
