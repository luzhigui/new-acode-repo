#!/usr/bin/env node
// V1.1.1 | 2026-12-24 看板 #380：扫描目录清单收口——本地手写 7 目录数组改为 import tests/_lib/health-scan-dirs.mjs 唯一来源（目录集合/判定/退码不变）
// tests/doc-ref-guard.mjs — 主代码注释 + 说明文档里的「文件:行号」引用有效性只读守门
// 预估字节数：约 3.9 KB（3993 字节）
// V1.1.0 | 2026-12-23 扩扫 .md 说明文档（体检迭代日志为历史存档不扫，其余活文档均拦失效指针）
// 用法：node tests/doc-ref-guard.mjs（有失效指针退出码 1）
import fs from 'node:fs';
import { SCAN_DIRS as CODE_DIRS } from './_lib/health-scan-dirs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VER = 'tests/doc-ref-guard.mjs V1.1.1';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CODE_REF_RE = /((?:infra|core|modules|player|render|ui|fx)\/[A-Za-z0-9_.\-\u4e00-\u9fa5]+?\.js):(\d+)/g;
const DOC_REF_RE = /((?:infra|core|modules|player|render|ui|fx|tests|tools|content)\/[A-Za-z0-9_.\-\u4e00-\u9fa5]+?\.(?:js|mjs|json|html|css)):(\d+)/g;
// 体检迭代日志是历史存档：行号是当时写作时的现场记录，不作为活指针扫描（改它等于篡改历史）
const DOC_SKIP = new Set(['tests/体检迭代日志.md']);

const lineCountCache = new Map();
function lineCount(rel) {
    if (!lineCountCache.has(rel)) {
        const abs = path.join(ROOT, rel);
        lineCountCache.set(rel, fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8').split(/\r?\n/).length : -1);
    }
    return lineCountCache.get(rel);
}

function check(bad, sourceAt, refPath, lineNo, kind) {
    const max = lineCount(refPath);
    if (max < 0) {
        bad.push(`${sourceAt} -> ${refPath}:${lineNo}（文件不存在，${kind}）`);
        return;
    }
    if (lineNo < 1 || lineNo > max) bad.push(`${sourceAt} -> ${refPath}:${lineNo}（行号越界，最大 ${max}，${kind}）`);
}

function scanCode() {
    const bad = [];
    let total = 0;
    for (const d of CODE_DIRS) {
        const abs = path.join(ROOT, d);
        if (!fs.existsSync(abs)) continue;
        for (const f of fs.readdirSync(abs).filter(x => x.endsWith('.js')).sort()) {
            const rel = `${d}/${f}`;
            const lines = fs.readFileSync(path.join(abs, f), 'utf8').split(/\r?\n/);
            for (let i = 0; i < lines.length; i++) {
                const ln = lines[i];
                if (!/\/\/|\/\*|\*/.test(ln)) continue;
                CODE_REF_RE.lastIndex = 0;
                let m;
                while ((m = CODE_REF_RE.exec(ln)) !== null) {
                    total++;
                    check(bad, `${rel}:${i + 1}`, m[1], Number(m[2]), '代码注释');
                }
            }
        }
    }
    return { total, bad };
}

function collectDocs(dir, out = []) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (ent.name === 'node_modules' || ent.name === '.git') continue;
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) collectDocs(p, out);
        else if (ent.name.endsWith('.md')) out.push(p);
    }
    return out;
}

function scanDocs() {
    const bad = [];
    let total = 0;
    for (const abs of collectDocs(ROOT).sort()) {
        const rel = path.relative(ROOT, abs).replace(/\\/g, '/');
        if (DOC_SKIP.has(rel)) continue;
        const lines = fs.readFileSync(abs, 'utf8').split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
            DOC_REF_RE.lastIndex = 0;
            let m;
            while ((m = DOC_REF_RE.exec(lines[i])) !== null) {
                total++;
                check(bad, `${rel}:${i + 1}`, m[1], Number(m[2]), '说明文档');
            }
        }
    }
    return { total, bad };
}

const code = scanCode();
const docs = scanDocs();
const bad = [...code.bad, ...docs.bad];
console.log(`doc-ref-guard：扫描代码注释 ${code.total} 条 + 说明文档 ${docs.total} 条 文件:行号 引用，失效 ${bad.length} 条`);
if (bad.length) {
    for (const b of bad) console.error('  ' + b);
    process.exit(1);
}
console.log('RESULT: PASS');