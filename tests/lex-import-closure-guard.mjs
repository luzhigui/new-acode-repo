#!/usr/bin/env node
// tests/lex-import-closure-guard.mjs | V1.0.0 | 2026-12-23 看板 #374
// 干什么：给「浏览器双用静态扫描链路」立防退守门——tests/9004static-scan.js 经 tests/9180static-entry.js 在 tests/9001test-runner.html 加载，
//   本件递归扫它的**静态 import / export-from 闭包**：谁往闭包里塞 node:* 内置模块、裸包名、缺失文件或非 .js/.mjs 依赖，就判红。
// 口径（#374）：
//   · 只认静态 import / export … from；用 tests/_lib/js-lex-core.js 的 C/S/R/M 逐字符归属，只信 C（真代码）——
//     注释里被注释掉的 import、字符串/模板串里的 "import x from 'node:fs'" 一律不算。
//   · 动态 import('node:fs') 是 9004 里 Node 分支的懒加载（浏览器不走），不在静态闭包口径内，不算违规。
//   · 相对依赖必须落在工作区根内、扩展名 .js/.mjs、文件真实存在；裸模块名（无 ./ ../ 前缀）浏览器无 importmap 解析不了 ⇒ 违规。
// 用法：node tests/lex-import-closure-guard.mjs（先跑内置正反自证，再扫真树；任一失败 EXIT=1）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { maskLexicalWithOwnerCore } from './_lib/js-lex-core.js';

export const VER = 'tests/lex-import-closure-guard.mjs V1.0.0';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const ENTRY = path.join(HERE, '9004static-scan.js');

const RE_IMPORT = /(?:^|\n)[ \t]*import\s+(?:[^;]*?\sfrom\s+)?['"]([^'"]+)['"]/g;
const RE_EXPORT_FROM = /(?:^|\n)[ \t]*export\s+(?:\*|\{[^;]*?\})\s*from\s*['"]([^'"]+)['"]/g;

// 抽取源码里的静态 import / re-export 说明符（去注释感知：只认 owners==='C' 的命中）。
export function extractStaticSpecifiers(src) {
    const s = String(src ?? '');
    const owners = maskLexicalWithOwnerCore(s).owners;
    const out = [];
    for (const re of [RE_IMPORT, RE_EXPORT_FROM]) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(s))) {
            let idx = m.index;
            while (idx < s.length && /\s/.test(s[idx])) idx++;
            if (owners[idx] !== 'C') continue;
            out.push({ spec: m[1], index: idx });
        }
    }
    return out;
}

// 递归扫静态 import 闭包（纯只读；read 可注入供自证造反例）。返回 { files:[相对根路径], violations:[{file,spec,msg}] }。
export function scanImportClosure(entryAbs, opts = {}) {
    const read = opts.read || ((p) => fs.readFileSync(p, 'utf8'));
    const rootDir = path.resolve(opts.rootDir || ROOT);
    const visited = new Set();
    const files = [];
    const violations = [];
    const queue = [{ abs: path.resolve(entryAbs), from: null, spec: null }];
    while (queue.length) {
        const item = queue.shift();
        const abs = item.abs;
        const rel = path.relative(rootDir, abs).split(path.sep).join('/');
        if (visited.has(abs)) continue;
        visited.add(abs);
        if (!(abs === rootDir || abs.startsWith(rootDir + path.sep))) {
            violations.push({ file: item.from || '(入口)', spec: item.spec || rel, msg: '依赖跳出工作区根：' + abs });
            continue;
        }
        let src;
        try { src = read(abs); } catch {
            violations.push({ file: item.from || '(入口)', spec: item.spec || rel, msg: '文件不存在/读不到：' + rel });
            continue;
        }
        files.push(rel);
        for (const { spec } of extractStaticSpecifiers(src)) {
            if (/^node:/.test(spec)) { violations.push({ file: rel, spec, msg: 'node:* 内置模块不可在浏览器加载' }); continue; }
            if (!spec.startsWith('./') && !spec.startsWith('../')) { violations.push({ file: rel, spec, msg: '裸模块名（浏览器无 importmap 解析不了）' }); continue; }
            const depAbs = path.resolve(path.dirname(abs), spec);
            if (!/\.m?js$/.test(depAbs)) violations.push({ file: rel, spec, msg: '非 .js/.mjs 依赖（浏览器 ESM 加载不支持）' });
            queue.push({ abs: depAbs, from: rel, spec });
        }
    }
    return { files, violations };
}

// 内置正反自证（13 路合成夹具 + 2 路真树），全绿才放行真树守门。
export function selfCheck() {
    const fails = [];
    let total = 0;
    const eq = (label, got, want) => { total++; if (got !== want) fails.push(`${label}: 期望 ${JSON.stringify(want)}，实得 ${JSON.stringify(got)}`); };
    const root = path.resolve('/guard-fixture');
    const P = (rel) => path.join(root, ...rel.split('/'));
    const mk = (map) => ({ rootDir: root, read: (p) => { const k = path.resolve(p); if (Object.prototype.hasOwnProperty.call(map, k)) return map[k]; throw new Error('ENOENT ' + k); } });
    const entry = P('tests/9004static-scan.js');

    // ① 干净闭包：entry → a.js → _lib/b.js，0 违规且收全 3 文件
    const clean = scanImportClosure(entry, mk({
        [P('tests/9004static-scan.js')]: "import { x } from './a.js';\n",
        [P('tests/a.js')]: "import { b } from './_lib/b.js';\nconst y = 1;\n",
        [P('tests/_lib/b.js')]: 'export const b = 2;\n',
    }));
    eq('① 干净闭包 0 违规', clean.violations.length, 0);
    eq('② 干净闭包收全 3 文件', clean.files.length, 3);

    // ③ 静态 import node:* 必红
    const v3 = scanImportClosure(entry, mk({ [P('tests/9004static-scan.js')]: "import fs from 'node:fs';\n" }));
    eq('③ 静态 node:* 判红', v3.violations.length === 1 && v3.violations[0].spec === 'node:fs' && v3.violations[0].msg.includes('node:*'), true);

    // ④ 裸包名
    const v4 = scanImportClosure(entry, mk({ [P('tests/9004static-scan.js')]: "import x from 'lodash';\n" }));
    eq('④ 裸包名判红', v4.violations.length === 1 && v4.violations[0].msg.includes('裸模块名'), true);

    // ⑤ 缺失依赖
    const v5 = scanImportClosure(entry, mk({ [P('tests/9004static-scan.js')]: "import { x } from './missing.js';\n" }));
    eq('⑤ 缺失依赖判红(点名来源文件)', v5.violations.length === 1 && v5.violations[0].file === 'tests/9004static-scan.js' && v5.violations[0].msg.includes('不存在'), true);

    // ⑥ 注释里的伪 import 不算
    const v6 = scanImportClosure(entry, mk({ [P('tests/9004static-scan.js')]: "// import fs from 'node:fs';\n/* import x from 'node:x'; */\nconst a = 1;\n" }));
    eq('⑥ 行/块注释伪 import 不误报', v6.violations.length, 0);

    // ⑦ 字符串/模板串里的伪 import 不算
    const v7 = scanImportClosure(entry, mk({ [P('tests/9004static-scan.js')]: "const s = \"import fs from 'node:fs'\";\nconst t = `\nimport x from 'node:x';\n`;\n" }));
    eq('⑦ 字符串/模板串内伪 import 不误报', v7.violations.length, 0);

    // ⑧ 多行 import { ... } 识别
    const v8 = scanImportClosure(entry, mk({
        [P('tests/9004static-scan.js')]: "import {\n  a,\n  b,\n} from './m.js';\n",
        [P('tests/m.js')]: 'export const a = 1; export const b = 2;\n',
    }));
    eq('⑧ 多行 import 识别为依赖', v8.files.includes('tests/m.js'), true);

    // ⑨ 动态 import('node:url') 不算静态闭包违规
    const v9 = scanImportClosure(entry, mk({ [P('tests/9004static-scan.js')]: "const u = await import('node:url');\n" }));
    eq('⑨ 动态 import(node:*) 不误报', v9.violations.length, 0);

    // ⑩ 循环依赖不死循环
    const v10 = scanImportClosure(entry, mk({
        [P('tests/9004static-scan.js')]: "import './a.js';\n",
        [P('tests/a.js')]: "import './9004static-scan.js';\n",
    }));
    eq('⑩ 循环依赖可终止且 2 文件', v10.files.length === 2 && v10.violations.length === 0, true);

    // ⑪ export … from 重导出计入闭包
    const v11 = scanImportClosure(entry, mk({
        [P('tests/9004static-scan.js')]: "export { y } from './e.js';\n",
        [P('tests/e.js')]: 'export const y = 1;\n',
    }));
    eq('⑪ re-export 计入闭包', v11.files.includes('tests/e.js'), true);

    // ⑫ 非 .js/.mjs 依赖判红
    const v12 = scanImportClosure(entry, mk({
        [P('tests/9004static-scan.js')]: "import d from './data.json';\n",
        [P('tests/data.json')]: '{}\n',
    }));
    eq('⑫ .json 依赖判红', v12.violations.some(v => v.msg.includes('非 .js/.mjs')), true);

    // ⑬ 跳出工作区根的相对依赖判红
    const v13 = scanImportClosure(entry, mk({
        [P('tests/9004static-scan.js')]: "import x from '../../outside.js';\n",
        [path.resolve(root, '../outside.js')]: 'export const x = 1;\n',
    }));
    eq('⑬ 跳出工作区根判红', v13.violations.some(v => v.msg.includes('跳出工作区根')), true);

    // ⑭⑮ 真树入口闭包：0 违规且含 js-lex-core.js
    const real = scanImportClosure(ENTRY);
    eq('⑭ 真树 9004 静态闭包 0 违规', real.violations.length, 0);
    eq('⑮ 真树闭包含 js-lex-core.js', real.files.includes('tests/_lib/js-lex-core.js'), true);
    fails.total = total;
    return fails;
}

const isMain = process.argv[1] && import.meta.url === new URL(`file:///${path.resolve(process.argv[1]).replace(/\\/g, '/')}`).href;
if (isMain) {
    const fails = selfCheck();
    if (fails.length) {
        console.error(`[lex-import-closure-guard] 自证失败 ${fails.length} 项：`);
        for (const f of fails) console.error('  ✗ ' + f);
        process.exit(1);
    }
    console.log(`自证: ${fails.total}/${fails.total} PASS（${VER}）`);
    const r = scanImportClosure(ENTRY);
    console.log(`静态 import 闭包：入口 tests/9004static-scan.js → ${r.files.length} 文件（${r.files.join('、')}）`);
    if (r.violations.length) {
        console.error(`❌ 失败：${r.violations.length} 条违规`);
        for (const v of r.violations) console.error(`  ✗ ${v.file} → ${v.spec}：${v.msg}`);
        process.exit(1);
    }
    console.log('✅ 通过：浏览器双用静态 import 闭包零 node:* / 零裸包名 / 零缺失 / 零非 JS 依赖');
}