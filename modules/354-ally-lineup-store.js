// modules/354-ally-lineup-store.js — 我方阵容存档存取（localStorage 多档列表 + 旧 v1 单档迁移读取），从 modules/330 拆出
// 预估字节数：约 3.9 KB（4024 字节）
// V1.0.0 | 2026-12-23 从 modules/330-battle-init.js 拆出，只负责阵容列表 CRUD 与读取
export const VER = 'modules/354-ally-lineup-store.js V1.0.0';
import { hasHeroFlag } from '../core/202-unit.js';
import { isHorseUnit, isXiaoZhaoBrotherUnit, isSummonUnit } from '../core/232-unit-kind.js';

// ── 我方阵容存档（localStorage）：只存单位名单 + 站位，不存属性/海克斯 ──────────────
// 2026-11-20：单档升级为多档集合（可命名、列表查看、随时切换启用），旧 v1 单档保留迁移读取。
const ALLY_LINEUP_KEY = 'ming_ally_lineup_v1';
const ALLY_LINEUP_LIST_KEY = 'ming_ally_lineups_v2';

function readLineupList() {
    try {
        const raw = localStorage.getItem(ALLY_LINEUP_LIST_KEY);
        const d = raw ? JSON.parse(raw) : null;
        if (d && d.ver === 2 && Array.isArray(d.items)) return d;
    } catch (e) { /* 损坏则当空 */ }
    return { ver: 2, activeId: null, items: [] };
}

function writeLineupList(d) {
    try { localStorage.setItem(ALLY_LINEUP_LIST_KEY, JSON.stringify(d)); return true; } catch (e) { return false; }
}

function unitsFromTeam(allyTeam) {
    return (allyTeam || [])
        .filter(u => u && !isHorseUnit(u) && !isSummonUnit(u))
        .map(u => ({
            name: u.name,
            m: u.m,
            role: u.role,
            pos: typeof u.pos === 'number' ? u.pos : null,
            sister: !!hasHeroFlag(u, 'isXiaoZhaoSister'),
            brother: !!isXiaoZhaoBrotherUnit(u)
        }));
}

// 列表（弹窗用）：{ ver, activeId, items:[{id,name,at,units}] }
export function listAllyLineups() { return readLineupList(); }

// 存档 ID 序号（V7.15.2）：战斗代码禁用 Math.random（rng-discipline ②），改用时间戳 + 模块级自增，
//   同一毫秒内连存也不会撞号；跨会话由时间戳前缀区分。
let _lineupIdSeq = 0;

// 保存当前阵容为新的一档并立即启用；明教+六大派两边都存（2026-11-20 老板拍板）；返回人数（0 = 无有效阵容）
export function saveAllyLineup(allyTeam, name, enemyTeam, stage) {
    const units = unitsFromTeam(allyTeam);
    if (!units.length) return 0;
    const enemyUnits = unitsFromTeam(enemyTeam);
    const d = readLineupList();
    let id;
    do {
        id = 'L' + Date.now().toString(36) + (++_lineupIdSeq).toString(36);
    } while (d.items.some(it => it.id === id));
    d.items.unshift({ id, name: (name || '').trim() || `阵容 ${d.items.length + 1}`, at: Date.now(), stage: (typeof stage === 'number' ? stage : null), units, enemyUnits });
    d.activeId = id;
    writeLineupList(d);
    return units.length;
}

export function useAllyLineup(id) {
    const d = readLineupList();
    if (!d.items.some(it => it.id === id)) return false;
    d.activeId = id;
    return writeLineupList(d);
}

export function deleteAllyLineup(id) {
    const d = readLineupList();
    d.items = d.items.filter(it => it.id !== id);
    if (d.activeId === id) d.activeId = d.items[0] ? d.items[0].id : null;
    return writeLineupList(d);
}

// 清除启用（列表保留）：下局回到随机阵容
export function clearAllyLineup() {
    try { localStorage.removeItem(ALLY_LINEUP_KEY); } catch (e) { /* 忽略 */ }
    const d = readLineupList();
    d.activeId = null;
    return writeLineupList(d);
}

export function readAllyLineup() {
    const d = readLineupList();
    if (d.items.length) {
        const it = d.activeId ? d.items.find(x => x.id === d.activeId) : null;
        return it ? { ver: 1, units: it.units, enemyUnits: Array.isArray(it.enemyUnits) ? it.enemyUnits : [] } : null;
    }
    // 老数据迁移：只有集合为空时才回落到旧单档
    try {
        const raw = localStorage.getItem(ALLY_LINEUP_KEY);
        if (!raw) return null;
        const data = JSON.parse(raw);
        if (!data || data.ver !== 1 || !Array.isArray(data.units)) return null;
        return data;
    } catch (e) { return null; }
}
