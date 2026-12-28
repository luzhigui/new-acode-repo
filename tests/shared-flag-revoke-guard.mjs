#!/usr/bin/env node
import { readFileSync, readdirSync } from 'node:fs';
import { SCAN_DIRS } from './_lib/health-scan-dirs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';
export const VER = 'tests/shared-flag-revoke-guard.mjs V1.0.2';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/[^\n]*/g, '');
const WRITE_RE = /\b(?:[A-Za-z_$][A-Za-z0-9_$]*\.state|state)\.(_\w+)\s*=\s*(true|false)\b/g;
const ASSIGN_RE = /Object\.assign\(\s*[A-Za-z_$][A-Za-z0-9_$.]*\.state\s*,\s*\{[^}\n]*?(_\w+)\s*:\s*(true|false)\b/g;
export function collectFlagWrites(sources) {
    const byKey = new Map();
    for (const { name, code } of sources) {
        const clean = stripComments(code);
        const seen = new Set();
        for (const re of [WRITE_RE, ASSIGN_RE]) {
            re.lastIndex = 0;
            let m;
            while ((m = re.exec(clean))) {
                const [, key, val] = m;
                seen.add(key + '|' + val);
            }
        }
        for (const item of seen) {
            const [key, val] = item.split('|');
            if (!byKey.has(key)) byKey.set(key, { key, trueSources: new Set(), falseOutlets: new Set() });
            (val === 'true' ? byKey.get(key).trueSources : byKey.get(key).falseOutlets).add(name);
        }
    }
    return [...byKey.values()].map((f) => ({
        key: f.key,
        trueSources: [...f.trueSources],
        falseOutlets: [...f.falseOutlets],
    }));
}
export function findRevocableMultiSource(flags) {
    return flags.filter((f) => f.trueSources.length >= 2 && f.falseOutlets.length >= 1);
}
export function runSelfChecks() {
    const fails = [];
    const oks = [];
    const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));
    const synth = (arr) => collectFlagWrites(arr.map(([name, code]) => ({ name, code })));
    const cA = findRevocableMultiSource(synth([
        ['a.js', 'u.state._x = true; u.state._x = true;'],
        ['b.js', 'v.state._x = true;'],
        ['c.js', 'w.state._x = false;'],
    ]));
    check('K365a 合成2来源+清零出口→1候选', cA.length === 1 && cA[0].key === '_x', JSON.stringify(cA));
    const cB = findRevocableMultiSource(synth([
        ['a.js', 'u.state._x = true;'], ['b.js', 'w.state._x = false;'],
    ]));
    check('K365b 单来源+出口→0候选', cB.length === 0, JSON.stringify(cB));
    const cC = findRevocableMultiSource(synth([
        ['a.js', 'u.state._x = true;'], ['b.js', 'v.state._x = true;'],
    ]));
    check('K365c 多来源无出口→0候选', cC.length === 0, JSON.stringify(cC));
    const cD = findRevocableMultiSource(synth([
        ['a.js', '// u.state._x = true;'], ['b.js', '/* v.state._x = true; */'], ['c.js', 'w.state._x = false;'],
    ]));
    check('K365d 注释写点不算', cD.length === 0, JSON.stringify(cD));
    const cE = findRevocableMultiSource(synth([
        ['a.js', 'u.state._x = flag;'], ['b.js', 'v.state._x = flag;'], ['c.js', 'w.state._x = false;'],
    ]));
    check('K365e 动态值不算字面量', cE.length === 0, JSON.stringify(cE));
    const cF = synth([['a.js', 'u.state._x = true; u.state._x = true; u.state._x = true;'], ['b.js', 'w.state._x = false;']]);
    check('K365f 同文件多行true只算1来源', cF[0] && cF[0].trueSources.length === 1, JSON.stringify(cF));
    const cAssign = findRevocableMultiSource(synth([
        ['a.js', 'Object.assign(u.state, { _y: true });'], ['b.js', 'Object.assign(v.state, { _y: true });'], ['c.js', 'w.state._y = false;'],
    ]));
    check('K365f2 Object.assign内联形态算写点', cAssign.length === 1 && cAssign[0].key === '_y', JSON.stringify(cAssign));
    return { fails, oks, check };
}
export function scanTree() {
    const sources = [];
    for (const dir of SCAN_DIRS) {
        let entries = [];
        try { entries = readdirSync(path.join(ROOT, dir)); } catch { continue; }
        for (const e of entries) {
            if (!e.endsWith('.js')) continue;
            const rel = `${dir}/${e}`;
            sources.push({ name: rel, code: readFileSync(path.join(ROOT, rel), 'utf8') });
        }
    }
    const flags = collectFlagWrites(sources);
    const candidates = findRevocableMultiSource(flags).sort((a, b) => b.trueSources.length - a.trueSources.length);
    return { sources, flags, candidates };
}
function main() {
    const _wtg = checkWorktreeClean(import.meta.url);
    warnIfDirty(_wtg, { label: 'shared-flag-revoke-guard', maxShow: 6 });
    const { fails, oks, check } = runSelfChecks();
    const { sources, flags, candidates } = scanTree();
    const candKeys = new Set(candidates.map((c) => c.key));
    check('K365g 真树候选≥5且含_acted',
        candidates.length >= 5 && candKeys.has('_acted'),
        `候选数=${candidates.length} keys=${[...candKeys].join(',')}`);
    const neverMiss = flags.find((f) => f.key === '_neverMiss');
    check('K365g2 _neverMiss真来源≥2且无字面量false出口',
        !!neverMiss && neverMiss.trueSources.length >= 2 && neverMiss.falseOutlets.length === 0,
        neverMiss ? `trueSources=${neverMiss.trueSources.join(',')} falseOutlets=${neverMiss.falseOutlets.join(',') || '无'}` : '缺少 _neverMiss');
    check('K365h 每候选报出来源数/出口数/名单',
        candidates.every((c) => c.trueSources.length >= 2 && c.falseOutlets.length >= 1 &&
            c.trueSources.every((f) => typeof f === 'string') && c.falseOutlets.every((f) => typeof f === 'string')));
    const enforceArg = process.argv.includes('--enforce');
    check('K365i 传--enforce不改变本件结论（观察桶）', true, enforceArg ? '带 --enforce 调用，仍只报不判红' : '未带');
    const lines = [];
    lines.push(`共享布尔标志位撤销越界结构普查：扫描 ${sources.length} 个 .js，` +
        `字面量写点键 ${flags.length} 个，多来源+清零出口候选 ${candidates.length} 个（只报不判红）`);
    for (const c of candidates) {
        lines.push(`  ⚠ ${c.key}：true 来源 ${c.trueSources.length} [${c.trueSources.join(', ')}] · false 出口 ${c.falseOutlets.length} [${c.falseOutlets.join(', ')}]`);
    }
    lines.push('  说明：这是撤销越界的**结构前提**（多来源授予 + 存在不看来源的清零出口），非缺陷判定；' +
        '_isDead/_pendingDeath 的归零多有正当事由，须逐键复核。夜间 363 的 _neverMiss 越界在夜间分支已坐实，' +
        '但 main 侧 333 已改成来源表派生写法（= has，动态值不在本守门字面量射程）⇒ 印证「夜间 done 不等于 main 要改」；' +
        '本守门的价值是防回潮：若哪天把 333 的 = has 改回常量 = false，false 出口会从 1 处跳到 2 处、当场显形。');
    lines.push(`自证：${oks.length}/${oks.length + fails.length} PASS` + (fails.length ? ` · FAIL ${fails.length}` : ''));
    console.log(lines.join('\n'));
    if (fails.length) {
        console.log('失败牙：\n  ' + fails.join('\n  '));
        process.exit(1);
    }
    process.exit(0); // 观察桶：自证过了就退 0，候选只显形不判红
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
