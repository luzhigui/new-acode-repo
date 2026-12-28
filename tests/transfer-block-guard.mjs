#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/transfer-block-guard.mjs V1.0.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const BOARD = 'tests/_registry/HEALTH_BOARD.md';
const BASELINE = 'tests/transfer-block-baseline.json';
const EMPTY_MARKS = ['要主代码配合', '需主代码', '只写转交块', '等授权落地', '待补转交块', '转交块待补'];
const DELIVERED_MARKS = ['转交块已交付', 'START 转交块', '完整代码', '已落地销项', '已按转交块落地'];
const SELF_REF = '守门';
export function extractTaskRows(text) {
    const out = [];
    for (const line of String(text || '').split(/\r?\n/)) {
        const m = line.match(/^\|\s*(\d+)\s*\|/);
        if (!m) continue;
        out.push({ id: Number(m[1]), text: line });
    }
    return out;
}
export function isEmptyPromise(row) {
    const t = String((row && row.text) || '');
    const cells = t.split('|').map(s => s.trim()).filter(Boolean);
    const title = cells[1] || '';
    if (title.includes(SELF_REF)) return false;
    if (!EMPTY_MARKS.some(k => t.includes(k))) return false;
    if (DELIVERED_MARKS.some(k => t.includes(k))) return false;
    return true;
}
export function findEmptyPromises(text) {
    return extractTaskRows(text).filter(isEmptyPromise).map(r => r.id);
}
function normalizeKey(s) {
    return String(s || '').replace(/[\s，,。.；;：:、|"'“”‘’\-—]/g, '').slice(0, 80);
}
function readJson(file) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}
function selftest() {
    const cases = [
        { name: 'A 空头话（只写转交块、无交付）', row: '| 9 | X | 发现主代码缺陷→只写转交块、等授权落地 | open | - | - |', want: true },
        { name: 'B 已交块（含「转交块已交付」）', row: '| 11 | X | 转交块已交付（第14轮），落地后复跑 Y | blocked | - | - |', want: false },
        { name: 'C 自指守门行（标题含守门）', row: '| 15 | 转交块交付守门 | 扫「只写转交块」等字样报警 | open | - | - |', want: false },
        { name: 'D 无关任务行', row: '| 6 | run-all 并行化实测 | 提速比与稳定性 | done | - | - |', want: false },
        { name: 'E 表头非任务行', row: '| # | 标题 | 验收标准 | 状态 |', want: null },
        { name: 'F 有标记但已落地销项', row: '| 2 | X | 需主代码修复，已落地销项（261ea965）| done | - | - |', want: false }
    ];
    let bad = 0;
    for (const c of cases) {
        const rows = extractTaskRows(c.row);
        if (c.want === null) {
            const ok = rows.length === 0;
            if (!ok) bad++;
            console.log((ok ? '  ✅ ' : '  ❌ ') + c.name + ' → 抽出任务行 ' + rows.length + '（期望 0）');
        } else {
            const got = rows.length === 1 ? isEmptyPromise(rows[0]) : false;
            const ok = got === c.want;
            if (!ok) bad++;
            console.log((ok ? '  ✅ ' : '  ❌ ') + c.name + ' → 空头话=' + got + '（期望 ' + c.want + '）');
        }
    }
    const sample = '| 1 | A | x | open | - | - |\n| 2 | B | y | done | - | - |\n| 3 | C | z | open | - | - |';
    const n = extractTaskRows(sample).length;
    const gOk = n === 3;
    if (!gOk) bad++;
    console.log((gOk ? '  ✅ ' : '  ❌ ') + 'G 抽取器抽到 3 行任务（防恒绿）');
    console.log(bad ? '结论：' + bad + ' 项自证失败' : '结论：7/7 自证通过（空头话识别 / 自指豁免 / 已交付豁免 / 抽取器规模）');
    return bad ? 1 : 0;
}
function main() {
    if (process.argv.includes('--selftest')) process.exit(selftest());
    const srcArg = process.argv.find(a => a.startsWith('--src='));
    const boardFile = srcArg ? srcArg.slice(6) : BOARD;
    const boardPath = path.isAbsolute(boardFile) ? boardFile : path.join(ROOT, boardFile);
    const update = process.argv.includes('--update-baseline');
    if (!fs.existsSync(boardPath)) {
        console.log('❌ 看板文件不存在：' + boardPath);
        process.exit(1);
    }
    const text = fs.readFileSync(boardPath, 'utf8');
    const rows = extractTaskRows(text);
    if (rows.length < 3) {
        console.log('❌ 抽取器失位：只抽到 ' + rows.length + ' 行任务（下限 3），守门结论不可信');
        process.exit(1);
    }
    const current = findEmptyPromises(text);
    const baselinePath = path.join(ROOT, BASELINE);
    const base = readJson(baselinePath);
    const baseIds = base && Array.isArray(base.emptyPromises) ? base.emptyPromises : null;
    console.log('=== 转交块交付守门 ===');
    console.log('· 看板：' + boardFile + '（任务行 ' + rows.length + '）');
    console.log('· 当前空头话任务：' + (current.length ? current.join('、') : '0 条'));
    console.log('· 基线：' + (baseIds ? baseIds.join('、') || '（空）' : '不存在'));
    if (update) {
        if (baseIds && current.length > baseIds.length) {
            console.log('❌ 基线只许收缩：当前 ' + current.length + ' 条 > 基线 ' + baseIds.length + ' 条，拒绝洗长');
            process.exit(1);
        }
        fs.writeFileSync(baselinePath, JSON.stringify({ emptyPromises: current, note: '冻结的空头话任务 id；只许收缩' }, null, 2) + '\n');
        console.log('✅ 基线已更新（' + current.length + ' 条，只许收缩）');
        process.exit(0);
    }
    const fails = [];
    if (!baseIds) {
        fails.push('基线缺失或损坏：' + BASELINE + '（抽取器/基线失位 ⇒ 守门恒绿，先修本件）');
    } else {
        const added = current.filter(id => !baseIds.includes(id));
        if (added.length) fails.push('新增空头话任务 ' + added.join('、') + '：声称要主代码配合却无转交块交付登记（见 SKILL.md §4.5）');
        const grew = current.length > baseIds.length;
        if (grew) fails.push('空头话集合变长（' + baseIds.length + '→' + current.length + '），基线被当调节阀');
    }
    if (fails.length) {
        for (const f of fails) console.log('❌ ' + f);
        console.log('结论：转交块交付守门失守 ' + fails.length + ' 项');
        process.exit(1);
    }
    console.log('✅ 转交块交付守门通过：无新增空头话、基线未变长、抽取器在位');
    process.exit(0);
}
main();
