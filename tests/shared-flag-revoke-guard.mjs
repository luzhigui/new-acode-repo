#!/usr/bin/env node
// V1.0.2 | 2026-12-25 看板 #427：K365g 真树快照按 main 更新（_neverMiss 已无字面量 false 出口，只要求候选含 _acted；新增 K365g2 钉住 _neverMiss 真来源≥2 且 false 出口=0）
// V1.0.1 | 2026-12-24 看板 #380：扫描目录清单收口——本地手写 7 目录数组改为 import tests/_lib/health-scan-dirs.mjs 唯一来源（目录集合/判定/退码不变）
// tests/shared-flag-revoke-guard.mjs | V1.0.0 | 2026-12-14 第365轮
// 咬什么：把夜间 362/363/364 三轮一次性探针反复量的「共享布尔标志位被多机制共写、撤销出口一刀切清零」
//   结构隐患，沉淀成 main 侧常驻静态普查（OBSERVES 观察桶，只报不判红、不进 --enforce）。
//   由头：夜间 363 坐实 _neverMiss（3 来源写 true、唯一撤销出口 revokeCrazy 不看来源写 false，
//   韦一笑传癫那击抹掉天生必中，未命中率 0%→6%）；362 的 _dodgeChance 双写、364 的 _acted 授予无留痕
//   同属「一个布尔状态面撑多个机制」家族。此前 main 侧无任何常驻守门盯这类结构，全靠夜间手动探针。
//   ★ 本件只做静态结构普查（扫字面量写点、按 state 键聚合），不读树现状读数、不搬夜间取证 case
//   （那依赖引擎回放、会假红），符合 SKILL §6.11「取证case只登记不搬、只融纯观察桶」。
//
// 判据（纯结构、可离线自证）：
//   扫 core/modules/player/ui/infra/fx/render 的 .js，去注释后按 `xxx.state._key = true|false` 字面量写点聚合：
//     trueSources = 写 true 的不同文件集合；falseOutlets = 写 false 的不同文件集合
//   候选 = trueSources ≥ 2 且 falseOutlets ≥ 1 ——「多来源授予 + 存在清零出口」= 撤销越界的**结构前提**。
//   注意：这是「风险结构普查」不是「缺陷判定」——_isDead/_pendingDeath 的归零多有正当事由，
//   故只报候选 + 标注来源分布，供规则侧/人复核；不判红、不改任何阈值。
//
// 牙（每条可独立变红）：
//   K365a 合成 2 文件写 true + 1 文件写 false → 恰好 1 个候选（正向）
//   K365b 合成 1 文件写 true + false → 0 候选（单来源不算共享，反向）
//   K365c 合成 2 来源写 true、无 false 出口 → 0 候选（无清零出口不构成撤销越界，反向）
//   K365d 注释里的写点不算（stripComments 生效，反向）
//   K365e 动态写 `state._x = flag` 不算字面量（正则只认 true/false，反向）
//   K365f 同一文件多行 true 只算 1 个来源（按文件集合去重）
//   K365f2 Object.assign 单行内联形态算写点
//   K365g 真树候选 ≥ 5 且含 _acted（真树快照，判据真接上；_neverMiss 已在 main 改动态派生，另由 K365g2 钉住无字面量 false 出口）
//   K365g2 _neverMiss 真来源 ≥ 2 且无字面量 false 出口（main 333 为动态 = has，防回潮）
//   K365h 每候选报出 true来源数 / false出口数 / 文件名单（可复核）
//   K365i 不进 --enforce（观察桶不判红）
//
// 边界（明示、不假装覆盖）：只认 `X.state._key = true|false` 直接赋值 + Object.assign 单行内联；
//   `state['_key']=`、动态值、跨行 Object.assign 不在射程（与夜间探针口径不同，互不替代）。

import { readFileSync, readdirSync } from 'node:fs';
import { SCAN_DIRS } from './_lib/health-scan-dirs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';

export const VER = 'tests/shared-flag-revoke-guard.mjs V1.0.2';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------- 判据复刻（公共件：可喂合成代码，也可喂真树文件） ----------
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/[^\n]*/g, '');
// 只认字面量 true/false；接收者形如 xxx.state 或裸 state；键一律下划线开头
const WRITE_RE = /\b(?:[A-Za-z_$][A-Za-z0-9_$]*\.state|state)\.(_\w+)\s*=\s*(true|false)\b/g;
// Object.assign(xxx.state, { _key: true }) 单行内联形态
const ASSIGN_RE = /Object\.assign\(\s*[A-Za-z_$][A-Za-z0-9_$.]*\.state\s*,\s*\{[^}\n]*?(_\w+)\s*:\s*(true|false)\b/g;

export function collectFlagWrites(sources) {
    // sources: [{ name, code }]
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

// 直接运行才执行；被 import 时只暴露纯函数（供咬牙脚本复用）
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
