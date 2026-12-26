// modules/360-battle-init-helpers.js — 建队辅助：站位锚点读取、明教站位落位、职业解析/杂兵补名，从 modules/330 拆出
// 预估字节数：约 6 KB
// V1.0.0 | 2026-12-23 从 modules/330-battle-init.js 拆出建队辅助函数（RNG 消耗顺序与原地逐字一致）
export const VER = 'modules/360-battle-init-helpers.js V1.0.0';
import { hasHeroFlag } from '../core/202-unit.js';
import { isXiaoZhaoBrotherUnit } from '../core/232-unit-kind.js';

import { CONFIG, getGameData } from '../core/201-config-5v5.js';
import { ROLE_TYPES } from '../infra/106-battle-enums.js';

// 站位锚点单一来源：content characters 的 tool.stdPos（小昭两形态在 forms.*.stdPos）。
export function getStdPosByFlag(flag) {
    const chars = getGameData()?.characters || {};
    for (const cfg of Object.values(chars)) {
        if (!cfg) continue;
        if (cfg.flag === flag) return cfg.tool?.stdPos ?? null;
        if (cfg.forms) {
            for (const f of Object.values(cfg.forms)) if (f && f.flag === flag) return f.stdPos ?? null;
        }
    }
    return null;
}

export function resolveAllyRole(ch, _rand, C = CONFIG) {
    return ch?.role || (ch?.tags?.find(t => C.ROLES.includes(t) || t === ROLE_TYPES.JAVELIN)) || C.ROLES[_rand(0, 3)];
}

export function resolveEnemyRole(name, _rand, _rng, C = CONFIG) {
    let role = C.ROLES[_rand(0, 3)];
    const chNamed = getGameData()?.characters?.[name];
    let tagRole = chNamed?.role || (chNamed?.tags?.find(t => C.ROLES.includes(t) || t === ROLE_TYPES.JAVELIN));
    if (name === '何太冲') tagRole = _rng.next() < 0.5 ? ROLE_TYPES.WARRIOR : ROLE_TYPES.RANGED;
    if (tagRole) role = tagRole;
    return role;
}

export function makeFallbackName(used, _rand, C = CONFIG) {
    const sects = C.FALLBACK_DISCIPLE_NAMES || [];
    const base = sects[_rand(0, sects.length - 1)];
    const existingCount = used.filter(n => n.startsWith(base)).length;
    return base + (existingCount > 0 ? String(existingCount + 1) : '');
}

// 明教站位落位：固定锚点（张/韦/小昭/谢逊/寒离飒）+ 随机补位 + 锁 3 位。
export function placeMingTeam(allyTeam, _rng) {
    const _rand = (min, max) => _rng.nextInt(min, max);
    const takenPos = new Set();
    let zhang = allyTeam.find(u => hasHeroFlag(u, 'isZhang'));
    let wei = allyTeam.find(u => hasHeroFlag(u, 'isWei'));
    let xz = allyTeam.find(u => hasHeroFlag(u, 'isXiaoZhaoSister') || isXiaoZhaoBrotherUnit(u));
    if (zhang) { zhang.pos = getStdPosByFlag('isZhang'); takenPos.add(zhang.pos); }
    if (wei) { wei.pos = getStdPosByFlag('isWei'); takenPos.add(wei.pos); }
    if (xz) { xz.pos = getStdPosByFlag(hasHeroFlag(xz, 'isXiaoZhaoSister') ? 'isXiaoZhaoSister' : 'isXiaoZhaoBrother'); takenPos.add(xz.pos); }
    let xie = allyTeam.find(u => u.isXieXun);
    if (xie) { xie.pos = getStdPosByFlag('isXieXun'); takenPos.add(xie.pos); }
    let hls = allyTeam.find(u => u.isHanLiSa);
    const hlsStdPos = getStdPosByFlag('isHanLiSa');
    if (hls && !takenPos.has(hlsStdPos)) { hls.pos = hlsStdPos; takenPos.add(hlsStdPos); }
    let others = allyTeam.filter(u => !hasHeroFlag(u, 'isZhang') && !hasHeroFlag(u, 'isWei') && !hasHeroFlag(u, 'isXiaoZhaoSister') && !isXiaoZhaoBrotherUnit(u) && !u.isXieXun && !u.isHanLiSa);
    if (others.length > 0 && zhang && !takenPos.has(2)) { others[0].pos = 2; takenPos.add(2); others.shift(); }
    let emptySlots = [1,2,3,4,5,6,7,8,9].filter(p => !takenPos.has(p));
    for (let i = emptySlots.length - 1; i > 0; i--) {
        const j = _rng.nextInt(0, i);
        [emptySlots[i], emptySlots[j]] = [emptySlots[j], emptySlots[i]];
    }
    for (let u of others) {
        if (emptySlots.length > 0) { u.pos = emptySlots.shift(); takenPos.add(u.pos); }
        else { u.pos = 5; }
    }
    let toLock = [hls, zhang, wei, xz, xie].filter(Boolean).slice(0, 3);
    while (toLock.length < 3) { let pool = allyTeam.filter(u => !toLock.includes(u)); if (pool.length === 0) break; let pick = pool[_rand(0, pool.length - 1)]; toLock.push(pick); }
    toLock.forEach(u => { u.fixed = true; });
}
