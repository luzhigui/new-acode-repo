import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/mechanics-install-selftest.mjs V1.0.2';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SELF = 'tests/mechanics-install-selftest.mjs';
const HELPER = 'tests/_lib/install-mechanics.mjs';
const BUNDLE = 'tests/health-rules/_mech-handler-bundle.mjs';
const PROD = 'modules/301-reg-mechanics.js';
const DIRECT_301_ALLOWED = new Set([HELPER, BUNDLE]);
const PENDING = new Map([
]);
const read = p => fs.readFileSync(path.isAbsolute(p) ? p : path.join(root, p), 'utf8');
function walk(dir, out = []) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name === '.mut' || e.name === 'node_modules') continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p, out);
        else if (/\.(js|mjs)$/.test(e.name) && !/^(_tmp-|_verify)/.test(e.name)) out.push(p);
    }
    return out;
}
function prodModules(src) {
    const set = new Set();
    for (const m of src.matchAll(/^\s*import\s+['"]\.\/([^'"]+\.js)['"]/gm)) set.add(m[1]);
    return set;
}
function findDirectInstall(src, installed) {
    const rows = [];
    const hasDynamicTable = /import\s*\(\s*(?:`[^`]*\$\{|[A-Za-z_$][\w$]*\s*\))/.test(src);
    src.split(/\r?\n/).forEach((line, i) => {
        const t = line.trim();
        if (t.startsWith('*') || t.startsWith('/*')) return;
        const code = line.replace(/\/\/.*$/, '').trim();
        if (!code || /\bread(?:FileSync)?\s*\(/.test(code)) return;
        for (const m of code.matchAll(/['"]([^'"]*modules\/([^'"/]+\.js))['"]/g)) {
            if (installed.has(m[2])) {
                rows.push({ line: i + 1, spec: m[1], isImport: /\bimport\b/.test(code) });
            }
        }
    });
    const tableish = hasDynamicTable && rows.length >= 2; // B 形态：表驱动 + 真有动态 import 落地
    return rows.filter(r => r.isImport || tableish);
}
const fails = [];
const bad = msg => fails.push(msg);
let installed = new Set();
try {
    installed = prodModules(read(PROD));
    if (!installed.size) bad('生产总入口 ' + PROD + ' 解析出 0 个机制模块：清单被清空或写法变了，守门已失效');
} catch (e) {
    bad('读不到生产总入口 ' + PROD + '：' + e.message);
}
for (const [rel, label] of [[HELPER, 'node 宿主绑定入口'], [BUNDLE, '浏览器规则绑定入口']]) {
    try {
        const src = read(rel);
        if (!/import\s+['"][^'"]*(?:301-reg-mechanics\.js|install-mechanics\.mjs)['"]/.test(src)) {
            bad(label + ' ' + rel + ' 已不再绑定生产总入口 301（也不指向 helper）');
        }
    } catch (e) {
        bad(label + ' ' + rel + ' 缺失：' + e.message);
    }
}
const seenPending = new Set();
let helperHosts = 0;
for (const abs of walk(path.join(root, 'tests'))) {
    const rel = path.relative(root, abs).split(path.sep).join('/');
    if (rel === SELF) continue; // 自指免扫：正文含路径常量与正则字面量
    const src = read(abs);
    if (!DIRECT_301_ALLOWED.has(rel)
        && /import\s*(?:\(\s*)?['"][^'"]*301-reg-mechanics\.js['"]/.test(src)) {
        bad('绕过统一入口：' + rel + ' 直接 import 了 301 ⇒ 改成 await import(\'./_lib/install-mechanics.mjs\')');
    }
    if (/import\s*(?:\(\s*)?['"][^'"]*_lib\/install-mechanics\.mjs['"]/.test(src)) helperHosts++;
    const hits = findDirectInstall(src, installed);
    if (!hits.length) continue;
    if (PENDING.has(rel)) { seenPending.add(rel); continue; }
    for (const h of hits) {
        bad('手抄装配：' + rel + ':' + h.line + ' → ' + h.spec
            + ' ⇒ 改成 await import(\'./_lib/install-mechanics.mjs\')；301 增机制时手抄必漏');
    }
}
for (const rel of PENDING.keys()) {
    if (!seenPending.has(rel)) bad('待迁移清单腐烂：' + rel + ' 已无手抄装配，请把 PENDING 里这条删掉');
}
try {
    await import('./_lib/install-mechanics.mjs');
    const { MECHANIC_TYPES } = await import('../infra/106-battle-enums.js');
    const { getMechanicHandler } = await import('../core/219-mechanic-registry.js');
    const missing = Object.values(MECHANIC_TYPES).filter(t => typeof t === 'string' && !getMechanicHandler(t));
    if (missing.length) {
        bad('装配后机制 handler 缺失：' + missing.join(', ')
            + ' ⇒ ' + PROD + ' 漏 import 了注册这些 handler 的模块（宿主开局会整片静默崩）');
    }
} catch (e) {
    bad('真装配探针异常：' + (e && e.message) + ' ⇒ 装配链自身加载不了，不是 content 数据问题');
}
const installedSample = new Set(['307-elite-imperial.js', '334-common-absorb.js']);
const pos = findDirectInstall([
    "await import('../modules/307-elite-imperial.js');",
    "await import('../modules/334-common-absorb.js');"
].join('\n'), installedSample);
if (pos.length !== 2) bad('负路径自证失败：A 形态手抄两行应抓到 2 处，实得 ' + pos.length);
const posTable = findDirectInstall([
    "const toLoad = {",
    "    emp: 'modules/307-elite-imperial.js',",
    "    custom: 'modules/334-common-absorb.js' // 副作用 import 说明",
    "};",
    "for (const [k, rel] of Object.entries(toLoad)) { mods[k] = await import(`../${rel}`); }"
].join('\n'), installedSample);
if (posTable.length !== 2) bad('负路径自证失败：B 形态字符串表应抓到 2 处，实得 ' + posTable.length);
const negMutationTable = findDirectInstall([
    "const MUTATIONS = [",
    "  { id: 'A17', file: 'modules/307-elite-imperial.js', from: 'a', to: 'b' },",
    "  { id: 'A21', file: 'modules/334-common-absorb.js', from: 'a', to: 'b' },",
    "  { id: 'A30', file: 'modules/302-elite-skills.js', from: 'a', to: 'b' },",
    "];"
].join('\n'), installedSample);
if (negMutationTable.length) bad('负路径自证失败：变异表 file 字段是数据不是装配，不该被判手抄，实得 ' + JSON.stringify(negMutationTable));
const negPlainTable = findDirectInstall([
    "const MAP = {",
    "  a: 'modules/307-elite-imperial.js',",
    "  b: 'modules/334-common-absorb.js',",
    "};"
].join('\n'), installedSample);
if (negPlainTable.length) bad('负路径自证失败：无动态 import 的普通数据表不该被判手抄，实得 ' + JSON.stringify(negPlainTable));
const neg = findDirectInstall([
    "// await import('../modules/307-elite-imperial.js');",
    "await import('./_lib/install-mechanics.mjs');",
    "import '../../modules/301-reg-mechanics.js';",
    "const s = await read('../modules/307-elite-imperial.js');"
].join('\n'), new Set(['307-elite-imperial.js']));
if (neg.length) bad('负路径自证失败：注释/helper/总入口/读源码不该被判手抄，实得 ' + JSON.stringify(neg));
if (fails.length) {
    console.log('❌ 机制装配收口守门：' + fails.length + ' 项不一致');
    for (const f of fails) console.log('  - ' + f);
    console.log('RESULT: FAIL');
    process.exit(1);
}
console.log('✅ 机制装配收口守门：' + installed.size + ' 个生产机制模块统一由 ' + PROD + ' 装载');
console.log('  已收口宿主 ' + helperHosts + ' 个 · 无手抄装配 · 装配后 handler 齐全 · 待迁移 '
    + ([...PENDING.keys()].join(', ') || '无'));
console.log('RESULT: PASS');
