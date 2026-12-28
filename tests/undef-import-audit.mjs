import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { maskLexicalCore } from './_lib/js-lex-core.js';
export const VER = 'tests/undef-import-audit.mjs V2.2.0';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['core', 'modules', 'render', 'ui', 'fx', 'infra', 'player', 'tests/_lib', 'tests/lib'];
const IDENT = /^[A-Za-z_$][\w$]*$/;
const KEYWORDS = new Set(['break','case','catch','class','const','continue','debugger','default','delete','do','else','export','extends','finally','for','function','if','import','in','instanceof','let','new','return','super','switch','this','throw','try','typeof','var','void','while','with','yield','async','await','from','as','of','static','get','set','true','false','null','undefined','NaN','Infinity','arguments']);
const BUILTINS = new Set(['document','window','console','JSON','Math','Object','Array','Set','Map','WeakMap','WeakSet','Promise','String','Number','Boolean','Date','Error','TypeError','RangeError','SyntaxError','isNaN','parseInt','parseFloat','setTimeout','clearTimeout','setInterval','clearInterval','requestAnimationFrame','cancelAnimationFrame','performance','crypto','structuredClone','URL','URLSearchParams','fetch','globalThis','self','localStorage','sessionStorage','navigator','AudioContext','webkitAudioContext','CSS','location','Blob','Event','CustomEvent','HTMLElement','HTMLCanvasElement','HTMLDivElement','Image','FileReader','File','FormData','DOMParser','Node','getComputedStyle','matchMedia','history','postMessage','queueMicrotask','Uint8Array','Uint16Array','Uint32Array','Int8Array','Int16Array','Int32Array','Float32Array','Float64Array','ArrayBuffer','DataView','AbortController','AbortSignal','Intl','encodeURIComponent','decodeURIComponent','alert','confirm','prompt','screen','innerWidth','innerHeight','devicePixelRatio','name','styles','requestIdleCallback','cancelIdleCallback','OffscreenCanvas','Path2D','ImageData','DOMMatrix','ResizeObserver','MutationObserver','PointerEvent','MouseEvent','KeyboardEvent','TouchEvent','WheelEvent','DragEvent','SVGElement','CanvasRenderingContext2D','MediaQueryList','BroadcastChannel','TextDecoder','TextEncoder','atob','btoa','Audio','WebSocket','Worker','EventTarget','MessageChannel','MessagePort','IntersectionObserver','DOMRect']);
function walk(rel, out) {
    const dp = path.join(ROOT, rel);
    if (!fs.existsSync(dp)) return;
    for (const ent of fs.readdirSync(dp, { withFileTypes: true })) {
        const childRel = path.join(rel, ent.name).replace(/\\/g, '/');
        if (ent.isDirectory()) walk(childRel, out);
        else if (ent.name.endsWith('.js') || ent.name.endsWith('.mjs')) out.push(childRel);
    }
}
function collectLocals(masked) {
    const loc = new Set();
    const add = (nm) => {
        nm = String(nm || '').trim().replace(/^\.\.\./, '').split('=')[0].split(':').pop().trim();
        if (IDENT.test(nm)) loc.add(nm);
    };
    const addPattern = (re, pick) => {
        for (const m of masked.matchAll(re)) { const nm = pick(m); if (nm) add(nm); }
    };
    addPattern(/import\s*\{([^}]*)\}\s*from/g, m => {
        for (const item of m[1].split(',')) {
            const parts = item.trim().split(/\s+as\s+/);
            add(parts[0]); add(parts[parts.length - 1]);
        }
        return '';
    });
    addPattern(/import\s+\*\s+as\s+([A-Za-z_$][\w$]*)/g, m => m[1]);
    addPattern(/import\s+([A-Za-z_$][\w$]*)\s*(?:,|\s+from)/g, m => m[1]);
    addPattern(/\b(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g, m => m[1]);
    addPattern(/export\s*\{([^}]*)\}/g, m => {
        for (const item of m[1].split(',')) {
            const parts = item.trim().split(/\s+as\s+/);
            add(parts[0]); add(parts[parts.length - 1]);
        }
        return '';
    });
    addPattern(/\(([^()]{0,600})\)\s*(?:=>|\{)/g, m => {
        for (let nm of m[1].replace(/[{}[\]]/g, '').split(',')) add(nm.split(':').pop());
        return '';
    });
    addPattern(/\b([A-Za-z_$][\w$]*)\s*=>/g, m => m[1]);
    addPattern(/catch\s*\(([^)]*)\)/g, m => { for (const nm of m[1].split(',')) add(nm); return ''; });
    addPattern(/([A-Za-z_$][\w$]*)\s*\([^()]{0,600}\)\s*\{/g, m => m[1]);
    addPattern(/\b(?:get|set)\s+([A-Za-z_$][\w$]*)/g, m => m[1]);
    addPattern(/(?:const|let|var)\s*\{([^}]+)\}\s*=/g, m => { for (const nm of m[1].split(',')) add(nm); return ''; });
    addPattern(/(?:const|let|var)\s*\[([^\]]+)\]\s*=/g, m => { for (const nm of m[1].split(',')) add(nm.replace(/^\[|\]$/g, '')); return ''; });
    addPattern(/for\s*\(\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g, m => m[1]);
    addPattern(/([A-Za-z_$][\w$]*)\s*:\s*(?:function|\([^)]*\)\s*=>)/g, m => m[1]);
    return loc;
}
function collectExports(masked, file, exportsMap) {
    const put = (nm) => { if (IDENT.test(nm)) (exportsMap.get(nm) || exportsMap.set(nm, new Set()).get(nm)).add(file); };
    for (const m of masked.matchAll(/export\s*\{([^}]*)\}/g)) {
        for (const item of m[1].split(',')) {
            const parts = item.trim().split(/\s+as\s+/);
            put((parts[parts.length - 1] || '').trim());
        }
    }
    for (const m of masked.matchAll(/export\s+(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g)) put(m[1]);
}
function auditSources(records) {
    const exportsMap = new Map();     // 导出名 -> Set(定义文件)
    const localDeclMap = new Map();   // 模块级 `_` 私有声明名 -> Set(定义文件)
    const prepared = [];
    for (const { file, raw } of records) {
        const masked = maskLexicalCore(raw);
        prepared.push({ file, masked });
        collectExports(masked, file, exportsMap);
        for (const m of masked.matchAll(/^(?:export\s+)?(?:const|let|var|function|class)\s+(_[A-Za-z0-9_$]+)/gm)) {
            (localDeclMap.get(m[1]) || localDeclMap.set(m[1], new Set()).get(m[1])).add(file);
        }
    }
    const reds = [];
    for (const { file, masked } of prepared) {
        const loc = collectLocals(masked);
        const lines = masked.split('\n');
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const re = /[A-Za-z_$][\w$]*/g;
            let m;
            while ((m = re.exec(line))) {
                const nm = m[0];
                if (nm.length < 2 || KEYWORDS.has(nm) || BUILTINS.has(nm) || loc.has(nm)) continue;
                const idx = m.index;
                if (idx > 0 && (line[idx - 1] === '.' || line[idx - 1] === '$')) continue;
                let defFiles = exportsMap.get(nm);
                let kind = 'export';
                if (!defFiles) { defFiles = localDeclMap.get(nm); kind = 'local'; }
                if (!defFiles || defFiles.has(file)) continue;
                const before = line.slice(0, idx);
                const after = line.slice(idx + nm.length);
                if (/\bas\s+$/.test(before)) continue;              // export { a as nm } / import 别名
                if (/^\s*:/.test(after)) continue;                  // 对象键 / 解构属性名（旧版口径）
                if (/\b(?:get|set)\s+$/.test(before)) continue;     // getter/setter 定义名
                reds.push(`${file}:L${i + 1} [${kind}:${nm}] ${line.trim().slice(0, 110)}`);
            }
        }
    }
    return { reds, fileCount: prepared.length, exportCount: exportsMap.size, localCount: localDeclMap.size };
}
function collectRepoFiles() {
    const files = [];
    for (const d of DIRS) walk(d, files);
    return files;
}
function loadRepoRecords() {
    return collectRepoFiles().map(file => ({ file, raw: fs.readFileSync(path.join(ROOT, file), 'utf8') }));
}
function selfcheck() {
    const cases = [];
    const expectRed = (name, records, needle) => {
        const { reds } = auditSources(records);
        const ok = reds.some(r => r.includes(needle));
        cases.push({ name, ok, detail: ok ? '' : `期望命中 ${needle}，实得 ${reds.length} 条：${reds.slice(0, 3).join(' | ')}` });
    };
    const expectGreen = (name, records) => {
        const { reds } = auditSources(records);
        cases.push({ name, ok: reds.length === 0, detail: reds.length ? reds.slice(0, 3).join(' | ') : '' });
    };
    expectRed('跨模块导出漏 import 命中', [
        { file: 'a.js', raw: 'export function helperFn() { return 1; }\n' },
        { file: 'b.js', raw: 'console.log(helperFn());\n' }
    ], '[export:helperFn]');
    expectRed('模块级 _ 局部量跨文件裸引用命中', [
        { file: 'a.js', raw: 'let _token = 0;\n' },
        { file: 'b.js', raw: '_token++;\n' }
    ], '[local:_token]');
    expectGreen('正常 import / 属性访问 / 对象键不误报', [
        { file: 'a.js', raw: 'export function helperFn() { return 1; }\n' },
        { file: 'b.js', raw: "import { helperFn } from './a.js';\nconst o = { helperFn: 2 };\nconsole.log(helperFn(), o.helperFn);\n" }
    ]);
    expectRed('.mjs 文件跨模块导出漏 import 命中', [
        { file: 'a.mjs', raw: 'export function mjsHelper() { return 1; }\\n' },
        { file: 'b.mjs', raw: 'console.log(mjsHelper());\\n' }
    ], '[export:mjsHelper]');
    expectGreen('本文件已声明 / 注释字符串提及不误报', [
        { file: 'a.js', raw: 'export const tokenX = 1;\n' },
        { file: 'b.js', raw: "// tokenX\nconst tokenX = 2;\nconst s = 'tokenX';\nconsole.log(tokenX, s);\n" }
    ]);
    expectRed('try/catch 吞漏 import 仍静态命中', [
        { file: 'core/201.js', raw: 'export function getSisterHexEnhance() { return null; }\n' },
        { file: 'tests/_lib/h.mjs', raw: 'export function sisterCfg(key) { try { return getSisterHexEnhance(key); } catch (e) { return null; } }\n' }
    ], '[export:getSisterHexEnhance]');
    const bad = cases.filter(c => !c.ok);
    for (const c of cases) console.log(`${c.ok ? '✅' : '❌'} ${c.name}${c.detail ? '：' + c.detail : ''}`);
    if (bad.length) {
        console.error(`❌ undef-import-audit --selfcheck：${bad.length}/${cases.length} 失败`);
        process.exit(1);
    }
    console.log(`✅ undef-import-audit --selfcheck：${cases.length}/${cases.length} PASS（${VER}）`);
}
if (process.argv.includes('--list-files')) {
    for (const f of collectRepoFiles()) console.log(f);
} else if (process.argv.includes('--selfcheck')) {
    selfcheck();
} else {
    const t0 = Date.now();
    const result = auditSources(loadRepoRecords());
    const ms = Date.now() - t0;
    if (result.reds.length) {
        console.error(`❌ undef-import-audit：${result.reds.length} 处疑似漏 import`);
        for (const r of result.reds.slice(0, 30)) console.error('  ' + r);
        process.exit(1);
    } else {
        console.log('✅ undef-import-audit：全仓 0 处漏 import');
        console.log(`   扫描 ${result.fileCount} 文件 · 导出名 ${result.exportCount} · 模块级 _ 私有量 ${result.localCount} · ${ms}ms`);
    }
}
