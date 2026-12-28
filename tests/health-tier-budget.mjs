// V1.2.0 | 2026-12-28 线C 收尾（#479）：「加一退一」机器守卫——读 HEALTH_TIERS.json · freeze（CHECKS / OBSERVES 登记总量封顶），
//   超编（或 gateSet 超 gateMax / 白名单项未挂 run-all）即 EXIT=1（非 gateSet，不拦 push，观测层显形）；未超编照旧 EXIT=0。
//   自证 8→10 条（⑨ 冻结超编咬住 / ⑩ 干净样本带 freeze 不误报）；判据/阈值/基线零改。
// tests/health-tier-budget.mjs | V1.1.0 | 2026-12-27 看板 #473：体检三层分层预算报表（只读）
// 依据：文件汇总20260730/主代码架构大方向指导（Agent执行版）-20261227.md · 问题①/线 C——
//   「硬门禁 ≤15 / 观测出报表不拦 / 一次性审计跑完归档」三层，加一格必须退一格。
// 口径（V1.1.0）：硬门禁不再由「CHECKS 数组长度」定义，改由 tests/_registry/HEALTH_TIERS.json 的 gateSet 白名单
//   唯一决定（run-all 按同一白名单计退码）；本报表只读比对「白名单 ↔ 实际登记」，不判红、不拦 push。
//   V1.1.0 修 #472 误报：重复登记按 script+args 判（同脚本不同参数是两条不同执行，不是重复）。
export const VER = 'tests/health-tier-budget.mjs V1.2.0';

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { locateRunAllSource } from './_lib/health-rule-helpers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const tiersPath = path.resolve(here, '_registry', 'HEALTH_TIERS.json');

// 登记项正则：{ name: '…', script: '…', args: [ … ](, hard: true)?(, forensic: true)?(, nodeArgs: […])? }
const ENTRY_RE = /\{\s*name:\s*'([^']*)',\s*script:\s*'([^']*)',\s*args:\s*\[([^\]]*)\]([^}]*?)\}/g;

export function parseEntries(raw) {
    const checks = [];
    const observes = [];
    const oidx = raw.indexOf('const OBSERVES = [');
    let m;
    ENTRY_RE.lastIndex = 0;
    while ((m = ENTRY_RE.exec(raw)) !== null) {
        const entry = {
            name: m[1],
            script: m[2].replace(/\\/g, '/'),
            args: m[3].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean),
            hard: /hard:\s*true/.test(m[4]),
            forensic: /forensic:\s*true/.test(m[4])
        };
        if (oidx >= 0 && m.index > oidx) observes.push(entry);
        else checks.push(entry);
    }
    return { checks, observes };
}

export function gateKey(script, args) {
    return String(script || '').replace(/\\/g, '/') + '|' + JSON.stringify(args || []);
}

export function evaluate({ lists, tiers, exists = existsSync, root = repoRoot }) {
    const gateMax = Number(tiers && tiers.gateMax) || 15;
    const gates = ((tiers && tiers.gateSet) || []).map(t => ({
        ...t,
        script: String(t.script || '').replace(/\\/g, '/'),
        args: Array.isArray(t.args) ? t.args : []
    }));
    const gateKeys = new Set(gates.map(g => gateKey(g.script, g.args)));
    const isGate = e => gateKeys.has(gateKey(e.script, e.args));

    const gatesInChecks = gates.filter(g => lists.checks.some(e => gateKey(e.script, e.args) === gateKey(g.script, g.args)));
    const gatesInObserves = gates.filter(g => lists.observes.some(e => gateKey(e.script, e.args) === gateKey(g.script, g.args)));
    const gateRegistered = gates.filter(g =>
        lists.checks.some(e => gateKey(e.script, e.args) === gateKey(g.script, g.args)) ||
        lists.observes.some(e => gateKey(e.script, e.args) === gateKey(g.script, g.args)));
    const gatesNotRegistered = gates.filter(g => !gateRegistered.includes(g));
    const nonGateChecks = lists.checks.filter(e => !isGate(e));
    const oversize = Math.max(0, gateRegistered.length - gateMax);

    const seen = new Map();
    for (const e of [...lists.checks, ...lists.observes]) {
        const k = gateKey(e.script, e.args);
        seen.set(k, (seen.get(k) || 0) + 1);
    }
    const duplicates = [...seen.entries()].filter(([, n]) => n > 1).map(([k]) => k);
    const missingFiles = [];
    for (const e of [...lists.checks, ...lists.observes]) {
        if (e.script.startsWith('npm:') || e.script.startsWith('node_modules/')) continue;
        if (!exists(path.join(root, e.script))) missingFiles.push(e.script + (e.args.length ? ' ' + e.args.join(' ') : ''));
    }
    const gateMissing = gates.filter(g => g.kind !== 'npm' && !exists(path.join(root, g.script))).map(g => g.script);
    const forensic = lists.observes.filter(e => e.forensic);
    const deferred = (tiers && tiers.deferred) || [];
    // V1.2.0：「加一退一」机器守卫——登记总量封顶（HEALTH_TIERS.json · freeze）；未配 freeze 视为不封顶（兼容旧表/自证）。
    const fz = (tiers && tiers.freeze) || {};
    const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? Infinity : Number(v));
    const checksMax = num(fz.checksMax);
    const observesMax = num(fz.observesMax);
    const checksOver = Math.max(0, lists.checks.length - checksMax);
    const observesOver = Math.max(0, lists.observes.length - observesMax);
    const freezeOver = checksOver + observesOver;

    return {
        gateMax, gates, gatesInChecks, gatesInObserves, gatesNotRegistered, nonGateChecks,
        oversize, missingFiles, duplicates, gateMissing, forensic, deferred,
        checksMax, observesMax, checksOver, observesOver, freezeOver,
        gateRegisteredCount: gateRegistered.length,
        checksCount: lists.checks.length, observesCount: lists.observes.length,
        observesHard: lists.observes.filter(e => e.hard).length
    };
}

function listItems(items, n = 12) {
    const arr = items.map(t => {
        if (typeof t === 'string') return t;
        const a = Array.isArray(t.args) && t.args.length ? ' ' + t.args.join(' ') : '';
        return t.script + a + (t.label ? '（' + t.label + '）' : '');
    });
    if (!arr.length) return '（无）';
    if (arr.length <= n) return arr.join('、');
    return arr.slice(0, n).join('、') + ' … 等 ' + arr.length + ' 项';
}

export function runSelfTest() {
    const fails = [];
    const ok = (cond, desc) => { if (!cond) fails.push(desc); };
    const line = (name, script, extra = '') => "    { name: '" + name + "', script: '" + script + "', args: []" + extra + ' }';
    const lineArgs = (name, script, args, extra = '') => "    { name: '" + name + "', script: '" + script + "', args: [" + args.map(a => "'" + a + "'").join(', ') + ']' + extra + ' }';
    const raw = (checkLines, observeLines) =>
        'const CHECKS = [\n' + checkLines.join('\n') + '\n];\n' +
        'const OBSERVES = [\n' + observeLines.join('\n') + '\n];\n';
    const gate = (script, args = [], label = 'g') => ({ label, script, args });

    // ① 解析：CHECKS/OBSERVES 归属 + forensic 标记
    {
        const lists = parseEntries(raw([line('A', 'tests/a.mjs'), line('B', 'tests/b.mjs')],
            [line('C', 'tests/c.mjs', ', hard: true'), line('D', 'tests/d.mjs', ', forensic: true')]));
        ok(lists.checks.length === 2 && lists.observes.length === 2, '① 解析 CHECKS=2 / OBSERVES=2');
        ok(lists.observes[0].hard === true && lists.observes[1].forensic === true, '① hard/forensic 标记解析');
    }

    // ② 超编：白名单 17 项全登记 > gateMax 15
    {
        const gates = Array.from({ length: 17 }, (_, i) => gate('tests/c' + i + '.mjs'));
        const list = Array.from({ length: 17 }, (_, i) => line('C' + i, 'tests/c' + i + '.mjs'));
        const r = evaluate({ lists: parseEntries(raw(list, [])), tiers: { gateMax: 15, gateSet: gates }, exists: () => true });
        ok(r.oversize === 2 && r.gateRegisteredCount === 17, '② 白名单 17 项 / 上限 15 → 超编 2');
    }

    // ③ CHECKS 里非门禁项 = 观测（不拦）
    {
        const list = Array.from({ length: 5 }, (_, i) => line('C' + i, 'tests/c' + i + '.mjs'));
        const r = evaluate({ lists: parseEntries(raw(list, [])), tiers: { gateMax: 15, gateSet: [gate('tests/c0.mjs')] }, exists: () => true });
        ok(r.nonGateChecks.length === 4 && r.gatesInChecks.length === 1, '③ 门禁 1 项命中、非门禁 4 项');
    }

    // ④ 白名单项未挂 run-all
    {
        const r = evaluate({ lists: parseEntries(raw([line('A', 'tests/a.mjs')], [])), tiers: { gateMax: 15, gateSet: [gate('tests/g.mjs'), gate('tests/a.mjs')] }, exists: () => true });
        ok(r.gatesNotRegistered.length === 1 && r.gatesNotRegistered[0].script === 'tests/g.mjs', '④ 未挂登 1 项');
    }

    // ⑤ 一次性审计候选 = forensic
    {
        const r = evaluate({ lists: parseEntries(raw([], [line('D', 'tests/d.mjs', ', forensic: true'), line('E', 'tests/e.mjs')])), tiers: { gateMax: 15, gateSet: [] }, exists: () => true });
        ok(r.forensic.length === 1, '⑤ forensic 只认标了的那条');
    }

    // ⑥ 登记脚本文件缺失
    {
        const r = evaluate({ lists: parseEntries(raw([line('A', 'tests/a.mjs')], [line('B', 'tests/missing.mjs')])), tiers: { gateMax: 15, gateSet: [] }, exists: p => !p.endsWith('missing.mjs') });
        ok(r.missingFiles.length === 1 && r.missingFiles[0] === 'tests/missing.mjs', '⑥ 文件缺失 1 项');
    }

    // ⑦ 重复登记按 script+args 判：同脚本同参重复=1 项；同脚本不同参不算重复（#472 误报修正）
    {
        const r = evaluate({ lists: parseEntries(raw([line('A', 'tests/a.mjs')], [line('A2', 'tests/a.mjs'), lineArgs('A3', 'tests/a.mjs', ['--keys'])])), tiers: { gateMax: 15, gateSet: [] }, exists: () => true });
        ok(r.duplicates.length === 1 && r.duplicates[0] === gateKey('tests/a.mjs', []), '⑦ 同参重复 1 项、异参不算');
    }

    // ⑧ 干净样本：白名单齐、无超编 / 无未挂 / 无缺失 / 无重复
    {
        const r = evaluate({
            lists: parseEntries(raw([line('A', 'tests/a.mjs'), line('B', 'tests/b.mjs')], [])),
            tiers: { gateMax: 15, gateSet: [gate('tests/a.mjs'), gate('tests/b.mjs')] },
            exists: () => true
        });
        ok(r.oversize === 0 && r.nonGateChecks.length === 0 && r.gatesNotRegistered.length === 0 && r.missingFiles.length === 0 && r.duplicates.length === 0, '⑧ 干净样本全 0');
    }

    // ⑨ 加一退一：freeze 封顶超编咬住（CHECKS 3>2、OBSERVES 2>1 → freezeOver=2）
    {
        const r = evaluate({
            lists: parseEntries(raw([line('A', 'tests/a.mjs'), line('B', 'tests/b.mjs'), line('C', 'tests/c.mjs')],
                [line('D', 'tests/d.mjs'), line('E', 'tests/e.mjs')])),
            tiers: { gateMax: 15, gateSet: [], freeze: { checksMax: 2, observesMax: 1 } },
            exists: () => true
        });
        ok(r.freezeOver === 2 && r.checksOver === 1 && r.observesOver === 1, '⑨ freeze 封顶超编 CHECKS 3/2 + OBSERVES 2/1 → 超 2');
    }

    // ⑩ 未超编（带 freeze）不误报：恰好等于封顶线 → freezeOver=0
    {
        const r = evaluate({
            lists: parseEntries(raw([line('A', 'tests/a.mjs'), line('B', 'tests/b.mjs')], [line('D', 'tests/d.mjs')])),
            tiers: { gateMax: 15, gateSet: [gate('tests/a.mjs')], freeze: { checksMax: 2, observesMax: 1 } },
            exists: () => true
        });
        ok(r.freezeOver === 0 && r.oversize === 0, '⑩ 恰好等于封顶线（CHECKS 2/2 · OBSERVES 1/1）不误报');
    }

    if (fails.length) {
        console.error('❌ 分层预算自证失败：\n  ' + fails.join('\n  '));
        return { total: 10, fails };
    }
    console.log('✅ 分层预算自证 10/10（解析/超编/非门禁/未挂/审计候选/缺文件/重复/干净样本/冻结超编/封顶线不误报）');
    return { total: 10, fails };
}

function main() {
    if (process.argv.includes('--selftest')) {
        const { fails } = runSelfTest();
        process.exit(fails.length ? 1 : 0);
    }
    const raw = locateRunAllSource();
    if (!raw) {
        console.error('❌ 分层预算报表：未按登记表结构定位到 run-all（tests/ 顶层），无法报表（只读，EXIT=1）');
        process.exit(1);
    }
    const lists = parseEntries(raw);
    const tiers = JSON.parse(readFileSync(tiersPath, 'utf8'));
    const r = evaluate({ lists, tiers });

    console.log('================ 体检三层分层预算（只读报表 + 加一退一守卫） =================');
    console.log('· 归属表：' + tiersPath.replace(repoRoot + path.sep, '') + ' V' + tiers.version + '（' + tiers.status + '）· 依据：' + tiers.authority);
    console.log('· 硬门禁（gateSet）：' + r.gateRegisteredCount + ' 项 / 上限 ≤' + r.gateMax + ' → ' + (r.oversize ? '超 ' + r.oversize + ' 项' : '达标'));
    const fmtCap = v => (Number.isFinite(v) ? String(v) : '未封顶');
    console.log('· 总量冻结（加一退一）：CHECKS ' + r.checksCount + '/' + fmtCap(r.checksMax) + ' · OBSERVES ' + r.observesCount + '/' + fmtCap(r.observesMax) + ' → ' + (r.freezeOver ? '超编 ' + r.freezeOver + ' 项（加一格必须同时退役一格）' : '未超编'));
    console.log('· 门禁落在 CHECKS：' + r.gatesInChecks.length + ' / 落在 OBSERVES：' + r.gatesInObserves.length + '（白名单决定退码，不看列表位置）');
    console.log('· 白名单项未挂 run-all：' + r.gatesNotRegistered.length + ' → ' + listItems(r.gatesNotRegistered));
    console.log('· CHECKS 里非门禁（只显形不拦）：' + r.nonGateChecks.length + ' → ' + listItems(r.nonGateChecks));
    console.log('· 观测层 OBSERVES：' + r.observesCount + ' 项（hard:true ' + r.observesHard + '）');
    console.log('· 一次性审计候选（forensic:true）：' + r.forensic.length + ' → ' + listItems(r.forensic));
    console.log('· 暂缓接门禁（deferred）：' + r.deferred.length + ' → ' + listItems(r.deferred));
    console.log('· 登记脚本文件缺失：' + r.missingFiles.length + ' → ' + listItems(r.missingFiles));
    console.log('· 重复登记（script+args）：' + r.duplicates.length + ' → ' + listItems(r.duplicates));
    const guardBad = r.oversize + r.freezeOver + r.gatesNotRegistered.length;
    if (guardBad) {
        console.log('· ❌ 加一退一守卫失守：门禁超编 ' + r.oversize + ' / 总量超编 ' + r.freezeOver + ' / 白名单未挂 ' + r.gatesNotRegistered.length + '（新增一格必须同时退役一格，或替换 gateSet 内某项）');
    }
    console.log('结论：硬门禁 ' + r.gateRegisteredCount + '/' + r.gateMax + ' + 非门禁 CHECKS ' + r.nonGateChecks.length + ' + 观测 ' + r.observesCount + ' + 审计候选 ' + r.forensic.length + '；' + (guardBad ? '❌ 加一退一守卫 EXIT=1（非 gateSet，不拦 push，观测层显形）' : '只读报表不拦 push EXIT=0'));
    process.exit(guardBad ? 1 : 0);
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirect) {
    main();
}
