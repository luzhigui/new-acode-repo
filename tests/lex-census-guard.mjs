// tests/lex-census-guard.mjs | V1.0.0 | 2026-12-23
// #376：词法 census 归零守门（只读静态）。用 _lib/js-lex-mask.mjs 的 censusFromSources 扫 tests/ 下 *.mjs/*.js，
// 只要有人再手抄一份 stripComments / 手写词法状态机回流（census 命中 > 0）即判红（EXIT 1）。
// 自带正反自证：手写 stripComments 样本必红、手写状态机样本必红、公共件薄封装不误报、注释/字符串里的伪函数不误报。
// 用法：node tests/lex-census-guard.mjs（只读，不写盘，不改判据/阈值/基线/退码以外的任何东西）。

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { censusFromSources, VER as MASK_VER } from './_lib/js-lex-mask.mjs';

export const VER = 'tests/lex-census-guard.mjs V1.0.0';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SKIP_DIRS = new Set(['_out', 'baselines', 'node_modules']);

function collectSources(rootDir) {
    const sources = {};
    const visit = (dir) => {
        for (const ent of readdirSync(dir, { withFileTypes: true })) {
            const p = path.join(dir, ent.name);
            if (ent.isDirectory()) {
                if (SKIP_DIRS.has(ent.name)) continue;
                visit(p);
                continue;
            }
            if (!/\.(?:mjs|js)$/.test(ent.name)) continue;
            const rel = path.relative(rootDir, p).split(path.sep).join('/');
            sources[rel] = readFileSync(p, 'utf8');
        }
    };
    visit(path.join(rootDir, 'tests'));
    return sources;
}

// 正反自证样本（合成源码，不落盘）：每条都给期望命中数。
const SAMPLES = [
    {
        label: '手写 stripComments 样本必红',
        rel: 'sample/hand-strip.mjs',
        src: 'function stripComments(src) {\n  let out = "";\n  for (let i = 0; i < src.length; i++) { out += src[i]; }\n  return out;\n}\n',
        want: 1,
    },
    {
        label: '手写状态机(非 CENSUS 名·regexAllowed)必红',
        rel: 'sample/hand-state.mjs',
        src: 'function myLexMask(src) {\n  if (regexAllowed(src, 0)) return 1;\n  return 0;\n}\n',
        want: 1,
    },
    {
        label: '顶层裸 regexPunct 赋值必红',
        rel: 'sample/bare-regexpunct.mjs',
        src: 'regexPunct = [];\n',
        want: 1,
    },
    {
        label: '公共件薄封装不误报',
        rel: 'sample/thin-wrapper.mjs',
        src: 'export function stripComments(s) { return lexCleanCore(s); }\n',
        want: 0,
    },
    {
        label: '注释与字符串里的伪函数不误报',
        rel: 'sample/pseudo.mjs',
        src: '// function stripComments(s) { while (s.length) {} }\nconst note = "function maskComments(s){ for(;;){} }";\n',
        want: 0,
    },
    {
        label: '普通函数不误报',
        rel: 'sample/normal.mjs',
        src: 'export function sum(a, b) {\n  return a + b;\n}\n',
        want: 0,
    },
];

function runSelfTest() {
    const fails = [];
    for (const s of SAMPLES) {
        const hits = censusFromSources({ [s.rel]: s.src });
        if (hits.length !== s.want) fails.push(`${s.label}：期望 ${s.want} 命中，实得 ${hits.length}（${hits.map((h) => h.symbol).join(',') || '无'}）`);
    }
    return { total: SAMPLES.length, fails };
}

function main() {
    const self = runSelfTest();
    const sources = collectSources(ROOT);
    const fileCount = Object.keys(sources).length;
    const hits = censusFromSources(sources);

    console.log(`词法 census 归零守门（#376）`);
    console.log(`  扫描 tests/ 下 *.mjs/*.js：${fileCount} 个文件 → census 命中 ${hits.length} 处（要求 0）`);
    if (hits.length) {
        for (const h of hits.slice(0, 40)) console.log(`  ✗ ${h.file}:${h.line} ${h.symbol}`);
        if (hits.length > 40) console.log(`  …… 另有 ${hits.length - 40} 处`);
    }
    console.log(`  正反自证：${self.total - self.fails.length}/${self.total} 通过`);
    for (const f of self.fails) console.log(`  ✗ 自证失败：${f}`);

    const ok = hits.length === 0 && self.fails.length === 0;
    console.log(`VER: ${VER} | ${MASK_VER}`);
    console.log(ok
        ? `RESULT: PASS —— 词法 census 归零（0 处手写词法扫描点，${fileCount} 文件已扫），正反自证 ${self.total}/${self.total}`
        : `RESULT: FAIL —— census 命中 ${hits.length} 处 / 自证失败 ${self.fails.length} 项`);
    process.exit(ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();