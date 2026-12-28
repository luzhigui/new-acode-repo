// tests/_lib/board-guard-helpers.mjs — 看板守卫公共件（second-source-scan ⑦ 铁证收编：
//   parseTaskRow/firstOccurrenceState/countOpen 在 board-open-seed-guard 与 board-state-count-guard
//   逐字重复/仅差注释，抽唯一来源；调用方改为 import，逻辑零动。2026-12-26）
// V1.0.0 | 2026-12-26 看板守卫公共件收编（parseTaskRow/firstOccurrenceState/countOpen 唯一来源；逻辑零动）
export const VER = 'tests/_lib/board-guard-helpers.mjs V1.0.0';
export const TASK_ROW_RE = /^\|\s*(\d+)\s*\|/;

export function parseTaskRow(line) {
    if (!TASK_ROW_RE.test(line)) return null;
    const cells = line.split('|').map(c => c.trim()).filter((c, i) => i > 0 && i < line.split('|').length - 1);
    // cells[0]=#, cells[1]=标题, cells[2]=验收标准, cells[3]=状态, cells[4]=owner, cells[5]=更新时间
    if (cells.length < 4) return null;
    const num = Number(cells[0]);
    if (!Number.isFinite(num)) return null;
    const state = cells[3];
    if (!/^(open|doing|done|blocked)$/.test(state)) return null;
    return { num, state };
}

export function firstOccurrenceState(boardText) {
    const map = new Map();
    for (const line of boardText.split('\n')) {
        const t = parseTaskRow(line);
        if (!t) continue;
        if (!map.has(t.num)) map.set(t.num, t.state);
    }
    return map;
}

export function countOpen(boardText) {
    const states = firstOccurrenceState(boardText);
    let n = 0;
    for (const st of states.values()) if (st === 'open') n++;
    return n;
}
