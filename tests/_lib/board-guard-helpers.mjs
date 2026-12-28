export const VER = 'tests/_lib/board-guard-helpers.mjs V1.0.0';
export const TASK_ROW_RE = /^\|\s*(\d+)\s*\|/;
export function parseTaskRow(line) {
    if (!TASK_ROW_RE.test(line)) return null;
    const cells = line.split('|').map(c => c.trim()).filter((c, i) => i > 0 && i < line.split('|').length - 1);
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
