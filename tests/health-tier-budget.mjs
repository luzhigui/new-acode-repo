// tests/health-tier-budget.mjs | V1.0.0 | 2026-12-27 看板 #470：体检三层分层预算报表（只读）
// 依据：文件汇总20260730/主代码架构大方向指导（Agent执行版）-20261227.md · 问题①/线 C——
//   「硬门禁 ≤15 / 观测出报表不拦 / 一次性审计跑完归档」三层，加一格必须退一格。
// 口径：读取 run-all 的 CHECKS/OBSERVES 登记表 + tests/_registry/HEALTH_TIERS.json 归属表，
//   只出报表、不判红、不拦 push、不改任何既有判据/阈值/基线/退码口径；迁移动作另标「待确认」。
export const VER = 'tests/health-tier-budget.mjs V1.0.0';

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { locateRunAllSource } from './_lib/health-rule-helpers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const tiersPath = path.resolve(here, '_registry', 'HEALTH_TIERS.json');

// 登记项正则：{ name: '…', script: '…', args: [ … ](, hard: true)?(, forensic: true)? }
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

export function evaluate({ lists, tiers, exists = existsSync, root = repoRoot }) {
    const gateMax = Number(tiers && tiers.gateMax) || 15;
    const targets = ((tiers && tiers.gateTarget) || []).map(t => ({ ...t, script: String(t.script || '').replace(/\\/g, '/') }));
    const checkScripts = lists.checks.map(e => e.script);
    const observeScripts = lists.observes.map(e => e.script);
    const all = [...checkScripts, ...observeScripts];

    const targetInChecks = targets.filter(t => checkScripts.includes(t.script));
    const targetInObserves = targets.filter(t => observeScripts.includes(t.script));
    const targetNotRegistered = targets.filter(t => !checkScripts.includes(t.script) && !observeScripts.includes(t.script));
    const checksNotInTarget = lists.checks.filter(e => !targets.some(t => t.script === e.script));
    const oversize = Math.max(0, lists.checks.length - gateMax);

    const seen = new Map();
    for (const s of all) seen.set(s, (seen.get(s) || 0) + 1);
    const duplicates = [...seen.entries()].filter(([, n]) => n > 1).map(([s]) => s);
    const missingFiles = [];
    for (const s of seen.keys()) {
        if (s.startsWith('npm:') || s.startsWith('node_modules/')) continue;
        if (!exists(path.join(root, s))) missingFiles.push(s);
    }
    const targetMissing = targets.filter(t => t.kind !== 'npm' && !exists(path.join(root, t.script))).map(t => t.script);
    const forensic = lists.observes.filter(e => e.forensic);

    return {
        gateMax, targets, targetInChecks, targetInObserves, targetNotRegistered,
        checksNotInTarget, oversize, missingFiles, duplicates, targetMissing, forensic,
        checksCount: lists.checks.length, observesCount: lists.observes.length,
        observesHard: lists.observes.filter(e => e.hard).length
    };
}

function listScripts(items, n = 12) {
    const arr = items.map(t => t.script ? t.script + '（' + t.label + '）' : t);
    if (!arr.length) return '（无）';
    if (arr.length <= n) return arr.join('、');
    return arr.slice(0, n).join('、') + ' … 等 ' + arr.length + ' 项';
}

export function runSelfTest() {
    const fails = [];
    const ok = (cond, desc) => { if (!cond) fails.push(desc); };
    const line = (name, script, extra = '') => "    { name: '" + name + "', script: '" + script + "', args: []" + extra + ' }';
    const raw = (checkLines, observeLines) =>
        'const CHECKS = [\n' + checkLines.join('\n') + '\n];\n' +
        'const OBSERVES = [\n' + observeLines.join('\n') + '\n];\n';

    // ① 解析：CHECKS/OBSERVES 归属 + forensic 标记
    {
        const lists = parseEntries(raw([line('A', 'tests/a.mjs'), line('B', 'tests/b.mjs')],
            [line('C', 'tests/c.mjs', ', hard: true'), line('D', 'tests/d.mjs', ', forensic: true')]));
        ok(lists.checks.length === 2 && lists.observes.length === 2, '① 解析 CHECKS=2 / OBSERVES=2');
        ok(lists.observes[0].hard === true && lists.observes[1].forensic === true, '① hard/forensic 标记解析');
    }

    // ② 超编：CHECKS 17 > gateMax 15
    {
        const list = Array.from({ length: 17 }, (_, i) => line('C' + i, 'tests/c' + i + '.mjs'));
        const r = evaluate({ lists: parseEntries(raw(list, [])), tiers: { gateMax: 15, gateTarget: [] }, exists: () => true });
        ok(r.oversize === 2, '② 17 项硬门禁 / 上限 15 → 超编 2');
    }

    // ③ CHECKS 不在目标（待迁观测层）
    {
        const list = Array.from({ length: 5 }, (_, i) => line('C' + i, 'tests/c' + i + '.mjs'));
        const r = evaluate({ lists: parseEntries(raw(list, [])), tiers: { gateMax: 15, gateTarget: [{ label: 'g', script: 'tests/c0.mjs' }] }, exists: () => true });
        ok(r.checksNotInTarget.length === 4 && r.targetInChecks.length === 1, '③ 目标 1 项命中、待迁 4 项');
    }

    // ④ 目标项未挂 run-all
    {
        const r = evaluate({ lists: parseEntries(raw([line('A', 'tests/a.mjs')], [])), tiers: { gateMax: 15, gateTarget: [{ label: 'g', script: 'tests/g.mjs' }, { label: 'h', script: 'tests/a.mjs' }] }, exists: () => true });
        ok(r.targetNotRegistered.length === 1 && r.targetNotRegistered[0].script === 'tests/g.mjs', '④ 未挂登 1 项');
    }

    // ⑤ 一次性审计候选 = forensic
    {
        const r = evaluate({ lists: parseEntries(raw([], [line('D', 'tests/d.mjs', ', forensic: true'), line('E', 'tests/e.mjs')])), tiers: { gateMax: 15, gateTarget: [] }, exists: () => true });
        ok(r.forensic.length === 1, '⑤ forensic 只认标了的那条');
    }

    // ⑥ 登记脚本文件缺失
    {
        const r = evaluate({ lists: parseEntries(raw([line('A', 'tests/a.mjs')], [line('B', 'tests/missing.mjs')])), tiers: { gateMax: 15, gateTarget: [] }, exists: p => !p.endsWith('missing.mjs') });
        ok(r.missingFiles.length === 1 && r.missingFiles[0] === 'tests/missing.mjs', '⑥ 文件缺失 1 项');
    }

    // ⑦ 重复登记（同一脚本既在 CHECKS 又在 OBSERVES）
    {
        const r = evaluate({ lists: parseEntries(raw([line('A', 'tests/a.mjs')], [line('A2', 'tests/a.mjs')])), tiers: { gateMax: 15, gateTarget: [] }, exists: () => true });
        ok(r.duplicates.length === 1 && r.duplicates[0] === 'tests/a.mjs', '⑦ 重复登记 1 项');
    }

    // ⑧ 干净样本：无超编 / 无待迁 / 无缺失 / 无重复
    {
        const r = evaluate({
            lists: parseEntries(raw([line('A', 'tests/a.mjs'), line('B', 'tests/b.mjs')], [])),
            tiers: { gateMax: 15, gateTarget: [{ label: 'a', script: 'tests/a.mjs' }, { label: 'b', script: 'tests/b.mjs' }] },
            exists: () => true
        });
        ok(r.oversize === 0 && r.checksNotInTarget.length === 0 && r.targetNotRegistered.length === 0 && r.missingFiles.length === 0 && r.duplicates.length === 0, '⑧ 干净样本全 0');
    }

    if (fails.length) {
        console.error('❌ 分层预算自证失败：\n  ' + fails.join('\n  '));
        return { total: 8, fails };
    }
    console.log('✅ 分层预算自证 8/8（解析/超编/待迁/未挂/审计候选/缺文件/重复/干净样本）');
    return { total: 8, fails };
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

    console.log('================ 体检三层分层预算（只读报表） =================');
    console.log('· 归属表：' + tiersPath.replace(repoRoot + path.sep, '') + ' V' + tiers.version + '（' + tiers.status + '）· 依据：' + tiers.authority);
    console.log('· 硬门禁 CHECKS：' + r.checksCount + ' 项 / 目标 ≤' + r.gateMax + ' → ' + (r.oversize ? '超 ' + r.oversize + ' 项' : '未超编'));
    console.log('· 目标项已进硬门禁：' + r.targetInChecks.length + '/' + r.targets.length + ' → ' + listScripts(r.targetInChecks));
    console.log('· 目标项只在观测层：' + r.targetInObserves.length + ' → ' + listScripts(r.targetInObserves));
    console.log('· 目标项未挂 run-all：' + r.targetNotRegistered.length + ' → ' + listScripts(r.targetNotRegistered));
    console.log('· CHECKS 不在目标（待迁观测层）：' + r.checksNotInTarget.length + ' → ' + listScripts(r.checksNotInTarget));
    console.log('· 观测层 OBSERVES：' + r.observesCount + ' 项（hard:true ' + r.observesHard + '）');
    console.log('· 一次性审计候选（forensic:true）：' + r.forensic.length + ' → ' + listScripts(r.forensic));
    console.log('· 登记脚本文件缺失：' + r.missingFiles.length + ' → ' + listScripts(r.missingFiles));
    console.log('· 重复登记：' + r.duplicates.length + ' → ' + listScripts(r.duplicates));
    console.log('结论：分层归属 ' + r.targets.length + ' 个目标（≤' + r.gateMax + '）+ 观测 ' + r.observesCount + ' + 审计候选 ' + r.forensic.length + '；硬门禁迁移会改退码口径 → 标「待确认」由用户拍板；只读报表不拦 push EXIT=0');
    process.exit(0);
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirect) {
    main();
}
