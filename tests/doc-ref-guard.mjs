#!/usr/bin/env node
// tests/doc-ref-guard.mjs — 主代码注释里的「文件:行号」引用有效性只读守门
// 预估字节数：约 2.3 KB（2326 字节）
// V1.0.0 | 2026-12-23 新增：注释中的 path.js:line 若指向不存在文件或越界行号即判红，防止拆分/搬迁后指针失效
// 用法：node tests/doc-ref-guard.mjs（有失效指针退出码 1）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VER = 'tests/doc-ref-guard.mjs V1.0.0';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['infra', 'core', 'modules', 'player', 'render', 'ui', 'fx'];
const REF_RE = /((?:infra|core|modules|player|render|ui|fx)\/[A-Za-z0-9_.\-\u4e00-\u9fa5]+?\.js):(\d+)/g;

function scan() {
    const bad = [];
    let total = 0;
    for (const d of DIRS) {
        const abs = path.join(ROOT, d);
        if (!fs.existsSync(abs)) continue;
        for (const f of fs.readdirSync(abs).filter(x => x.endsWith('.js')).sort()) {
            const rel = `${d}/${f}`;
            const lines = fs.readFileSync(path.join(abs, f), 'utf8').split(/\r?\n/);
            for (let i = 0; i < lines.length; i++) {
                const ln = lines[i];
                if (!/\/\/|\/\*|\*/.test(ln)) continue;
                REF_RE.lastIndex = 0;
                let m;
                while ((m = REF_RE.exec(ln)) !== null) {
                    total++;
                    const target = path.join(ROOT, m[1]);
                    const lineNo = Number(m[2]);
                    if (!fs.existsSync(target)) {
                        bad.push(`${rel}:${i + 1} -> ${m[1]}:${lineNo}（文件不存在）`);
                        continue;
                    }
                    const max = fs.readFileSync(target, 'utf8').split(/\r?\n/).length;
                    if (lineNo < 1 || lineNo > max) bad.push(`${rel}:${i + 1} -> ${m[1]}:${lineNo}（行号越界，最大 ${max}）`);
                }
            }
        }
    }
    return { total, bad };
}

const { total, bad } = scan();
console.log(`doc-ref-guard：扫描 ${total} 条 文件:行号 引用，失效 ${bad.length} 条`);
if (bad.length) {
    for (const b of bad) console.error('  ' + b);
    process.exit(1);
}
console.log('RESULT: PASS');