// tests/health-rules/9173-state-key-tag-guard.js
// V1.1.1 | 2026-12-26 看板 #453：声明定位改复用公共词法内核 locateExportDeclBlock（按导出符号定位声明块，零手写 declRe；输出/判据零改）
// V1.1.0 | 2026-12-26 看板 #447：锚点行为化——字段清单改从 core/218 导出的 ROUND_STATE_SCHEMA / BATTLE_STATE_SCHEMA 读取，
//   声明文件按导出符号在七层主代码目录内定位（不再写死 218/233 路径与 4 空格盲扫）；新增 --selftest 活牙自证。
// V1.0.0 | 2026-11-30 新建：218 字段分类强制加标（[STATE]/[FLAG]/[COEF]/[AUX]）。
// 规则：ROUND_STATE_SCHEMA / BATTLE_STATE_SCHEMA 每个字段定义行尾，必须带 [STATE] / [FLAG] / [COEF] / [AUX] 之一
//   （语义见字段 schema 文件头分类说明）。漏标 = 新增字段没想清归属，报错提示「状态字段 XXX 未标注分类」。
// 放行：该行内写 `// tag-guard:allow`。
// 跑法：node tests/health-rules/9173-state-key-tag-guard.js   （违规退出码 1）；--selftest（自证 EXIT=0）
// 预估字节数：约 8.2 KB（8196 字节）
export const VER = 'tests/health-rules/9173-state-key-tag-guard.js V1.1.1';

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ROUND_STATE_SCHEMA, BATTLE_STATE_SCHEMA } from '../../core/218-state-keys.js';
import { SCAN_DIRS } from '../_lib/health-scan-dirs.mjs';
import { locateExportDeclBlock } from '../_lib/js-lex-core.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const SYMBOLS = ['ROUND_STATE_SCHEMA', 'BATTLE_STATE_SCHEMA'];
const TAGS = /\[(STATE|FLAG|COEF|AUX)\]/;
const DEF = /^\s{4}(_\w+):\s*\{\s*type:\s*STATE_FIELD_TYPES\./;

function walkJs(dir, out = []) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, ent.name);
        if (ent.isDirectory()) walkJs(abs, out);
        else if (ent.isFile() && ent.name.endsWith('.js')) out.push(abs);
    }
    return out;
}

// 按导出符号在七层主代码目录内定位 schema 声明文件（拆文件/改编号/挪行号不失效）。
export function locateSchemaDeclarations(root = ROOT) {
    const found = {};
    for (const dir of SCAN_DIRS) {
        const absDir = path.join(root, dir);
        if (!fs.existsSync(absDir)) continue;
        for (const abs of walkJs(absDir)) {
            const raw = fs.readFileSync(abs, 'utf8');
            for (const symbol of SYMBOLS) {
                if (found[symbol]) continue;
                const block = locateExportDeclBlock(raw, symbol);
                if (block) {
                    const rel = path.relative(root, abs).split(path.sep).join('/');
                    found[symbol] = { rel, raw, block: block.text };
                }
            }
        }
        if (SYMBOLS.every((s) => found[s])) break;
    }
    return found;
}

// 纯判定内核：schemas = [{ symbol, schema, rel, raw }]，返回 { bad, defCount, keyCount }。
export function auditStateKeyTags(schemas) {
    const bad = [];
    const seenViolations = new Set();
    const defCache = new Map();
    let defCount = 0;
    let keyCount = 0;
    for (const { symbol, schema, rel, raw } of schemas) {
        const keys = Object.keys(schema || {});
        keyCount += keys.length;
        if (keys.length === 0) {
            bad.push(`（自证失败）${symbol} 导出对象为空，无法校验状态字段分类`);
            continue;
        }
        let defs = defCache.get(rel);
        if (!defs) {
            defs = new Map();
            const lines = String(raw ?? '').split(/\r?\n/);
            lines.forEach((ln, i) => {
                const m = ln.match(DEF);
                if (!m) return;
                const key = m[1];
                if (!defs.has(key)) defs.set(key, i + 1);
                defCount++;
                if (!TAGS.test(ln) && !/tag-guard:allow/.test(ln)) {
                    const msg = `${rel}:${i + 1}  状态字段 ${key} 未标注分类`;
                    if (!seenViolations.has(msg)) {
                        seenViolations.add(msg);
                        bad.push(msg);
                    }
                }
            });
            defCache.set(rel, defs);
        }
        for (const key of keys) {
            if (!defs.has(key)) {
                bad.push(`（自证失败）${rel} 未解析到 ${symbol}.${key} 的字段定义行（符号与源码失配，判据腐烂）`);
            }
        }
    }
    // 自证：一条字段定义行都没扫到 ⇒ 判据已腐烂，不许静默通过
    if (defCount === 0) bad.push('（自证失败）未解析到任何状态字段定义行，判据腐烂');
    return { bad, defCount, keyCount };
}

export function scanStateKeyTags(root = ROOT, schemaMap = { ROUND_STATE_SCHEMA, BATTLE_STATE_SCHEMA }) {
    const found = locateSchemaDeclarations(root);
    const schemas = [];
    const missing = [];
    for (const symbol of SYMBOLS) {
        const src = found[symbol];
        if (!src) {
            missing.push(`（自证失败）七层主代码目录内未找到导出符号 ${symbol} 的声明文件`);
            continue;
        }
        schemas.push({ symbol, schema: schemaMap[symbol], rel: src.rel, raw: src.raw });
    }
    const { bad } = auditStateKeyTags(schemas);
    return [...missing, ...bad];
}

export function runSelftest() {
    const src = [
        'export const ROUND_STATE_SCHEMA = Object.freeze({',
        '    _acted: { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]',
        '    _extra: { type: STATE_FIELD_TYPES.NUMBER, default: 0 },   // tag-guard:allow',
        '});',
    ].join('\n');
    const schema = { _acted: {}, _extra: {} };
    const teeth = [];
    teeth.push(['正例：带标签+allow 放行', () => {
        const r = auditStateKeyTags([{ symbol: 'ROUND_STATE_SCHEMA', schema, rel: 'fixture.js', raw: src }]);
        return r.bad.length === 0 && r.defCount === 2;
    }]);
    teeth.push(['漏标：缺分类标签必红', () => {
        const raw = src.replace('// [FLAG]', '// 说明');
        const r = auditStateKeyTags([{ symbol: 'ROUND_STATE_SCHEMA', schema, rel: 'fixture.js', raw }]);
        return r.bad.length === 1 && /_acted/.test(r.bad[0]) && /未标注分类/.test(r.bad[0]);
    }]);
    teeth.push(['注释伪定义不误报', () => {
        const raw = src + '\n//    _ghost: { type: STATE_FIELD_TYPES.BOOLEAN, default: false },';
        const r = auditStateKeyTags([{ symbol: 'ROUND_STATE_SCHEMA', schema, rel: 'fixture.js', raw }]);
        return r.bad.length === 0 && r.defCount === 2;
    }]);
    teeth.push(['符号失配：schema 键找不到定义行必红', () => {
        const r = auditStateKeyTags([{ symbol: 'ROUND_STATE_SCHEMA', schema: { ...schema, _missing: {} }, rel: 'fixture.js', raw: src }]);
        return r.bad.length === 1 && /未解析到 ROUND_STATE_SCHEMA\._missing/.test(r.bad[0]);
    }]);
    teeth.push(['空 schema 自证失败', () => {
        const r = auditStateKeyTags([{ symbol: 'ROUND_STATE_SCHEMA', schema: {}, rel: 'fixture.js', raw: src }]);
        return r.bad.length >= 1 && r.bad.some((b) => /ROUND_STATE_SCHEMA 导出对象为空/.test(b));
    }]);
    let pass = 0;
    for (const [name, fn] of teeth) {
        const ok = (() => { try { return !!fn(); } catch (e) { return false; } })();
        console.log((ok ? '✅ ' : '❌ ') + name);
        if (ok) pass++;
    }
    console.log(`── 自测结论：${pass}/${teeth.length} ${pass === teeth.length ? 'PASS' : 'FAIL'} ──`);
    return pass === teeth.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    if (process.argv.includes('--selftest')) {
        process.exit(runSelftest() ? 0 : 1);
    }
    const bad = scanStateKeyTags();
    if (bad.length) {
        console.error(`[930-state-key-tag-guard] ${bad.length} 个字段/锚点异常：`);
        for (const b of bad) console.error('  ' + b);
        process.exit(1);
    }
    console.log('[930-state-key-tag-guard] 通过（导出 schema 字段全部标注分类）');
}