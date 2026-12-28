export const VER = 'tests/board-state-count-guard.mjs V1.1.0';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const board = path.resolve(here, '_registry', 'HEALTH_BOARD.md');
import { TASK_ROW_RE, parseTaskRow, firstOccurrenceState, countOpen } from './_lib/board-guard-helpers.mjs';
export function judgeBoard(text) {
    const states = firstOccurrenceState(text);
    const openNums = [...states.entries()].filter(([, s]) => s === 'open').map(([n]) => n).sort((a, b) => a - b);
    return { rows: states.size, openCount: openNums.length, openNums, broken: states.size === 0 };
}
export function runSelfTest() {
    const fails = [];
    const ok = (cond, desc) => { if (!cond) fails.push(desc); };
    const good = '| # | 标题 | 验收标准 | 状态 | owner | 更新时间 |\n' +
        '|---|------|----------|------|-------|----------|\n' +
        '| 1 | 任务A | desc | open | AI | 2026-11-18 |\n' +
        '| 2 | 任务B | desc | doing | AI | 2026-11-18 |\n' +
        '| 3 | 任务C | desc | done | AI | 2026-11-18 |\n';
    ok(countOpen(good) === 1, '① 3 个任务 1 个 open => 计数 1');
    const cross = '| 4 | 跨行标题 | desc | open | AI | 2026-11-18 |\n' +
        '状态: open 说明: 跨行续行（不应被再次计数） |\n' +
        '| 5 | 任务E | desc | open | AI | 2026-11-18 |\n' +
        '| 6 | 任务F | desc | open | AI | 2026-11-18 |\n';
    ok(countOpen(cross) === 3, '② 跨行续行行不影响，#4 只算首次出现行 => open 计数 3（#4,#5,#6）');
    const exactly3 = '| 7 | 任务G | desc | open | AI | 2026-11-18 |\n' +
        '| 8 | 任务H | desc | open | AI | 2026-11-18 |\n' +
        '| 9 | 任务I | desc | open | AI | 2026-11-18 |\n';
    ok(judgeBoard(exactly3).openCount === 3 && !judgeBoard(exactly3).broken, '③ 3 个 open => 计数 3、可解析');
    const only2 = '| 10 | 任务J | desc | open | AI | 2026-11-18 |\n' +
        '| 11 | 任务K | desc | open | AI | 2026-11-18 |\n';
    ok(judgeBoard(only2).openCount === 2 && !judgeBoard(only2).broken, '④ 只有 2 个 open => 计数 2、不再判红（下限已取消）');
    const allDone = '| 12 | 任务L | desc | done | AI | 2026-11-18 |\n' +
        '| 13 | 任务M | desc | blocked | AI | 2026-11-18 |\n';
    ok(judgeBoard(allDone).openCount === 0 && !judgeBoard(allDone).broken, '⑤ 全 done/blocked => 计数 0、可解析');
    ok(judgeBoard('').broken === true, '⑥ 空文本 => 不可解析（此时才红）');
    ok(judgeBoard(good).rows === 3, '⑦ 3 行任务 => rows 3');
    if (fails.length) {
        console.error('❌ 看板解析自证失败：\n  ' + fails.join('\n  '));
        return { total: 7, fails };
    }
    console.log('✅ 看板解析自证 7/7（首次出现行口径 / 跨行不误判 / open 不设下限 / 空文本才红 / 行数）');
    return { total: 7, fails };
}
async function main() {
    if (process.argv.includes('--selftest')) {
        const { total, fails } = runSelfTest();
        process.exit(fails.length ? 1 : 0);
    }
    const text = readFileSync(board, 'utf8');
    const j = judgeBoard(text);
    if (j.broken) {
        console.error('❌ 看板解析守门：一条任务行都没解析出来（看板表头/表格可能坏了），请先修看板');
        process.exit(1);
    }
    console.log('✅ 看板解析守门：rows=' + j.rows + ' · open=' + j.openCount + '（不设下限）。open 编号：' + (j.openNums.join(', ') || '（无）'));
    process.exit(0);
}
const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirect) {
    main().catch(e => { console.error(e); process.exit(1); });
}
