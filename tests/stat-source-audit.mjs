// tests/stat-source-audit.mjs — 属性修饰来源审计（2026-12-16 战斗能力框架 L1「实体与属性」）
//
// 判两件事（纯静态，只读 core/ 与 modules/ 源码，不碰主代码运行时）：
//   ① addMod 契约完整：每次 addMod(unit, stat, mod) 的 mod 必须带齐 source / value / ttl / op / group / kind
//      （允许对象简写，如 { source, value, ttl: 'round', op: 'add', group }）；kind 必须在 infra/106
//      MOD_SOURCE_KINDS 内（growth / buff / passive / mechanic）。
//   ② 禁止裸改战斗属性：core/ modules/ 里不得直接给 .atk / .def / .maxHp 赋值（!== 不算），
//      白名单收细到「函数/符号粒度」（#418）：只放行初始化 / 快照 / 马匹模板 / 刷新上限 / recruit 下限等
//      既有函数；白名单文件内其它函数新增裸改照旧报红。
//
// 用法：node tests/stat-source-audit.mjs [--selftest]
// 退出码：0 = 两条全过；1 = 有违规（逐条列文件:行）
//
// V1.3.0 | 2026-12-25 看板 #418：白名单从整文件放行收细到函数/符号粒度（7 文件/11 许可函数）+ 5 条合成咬牙
// V1.2.0 | 2026-12-25 #413：补登版本日志行（VER 已升，日志行漏写；逻辑零动）
// V1.1.0 | 2026-12-16 属性修饰来源审计（addMod 契约/禁裸改属性）
export const VER = 'tests/stat-source-audit.mjs V1.3.0';

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readEnumsSource } from './_lib/enums-source.mjs';
import { maskLexical } from './_lib/js-lex-mask.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['core', 'modules'];
const MOD_KEYS = ['source', 'value', 'ttl', 'op', 'group', 'kind'];
const enumSrc = readEnumsSource(ROOT);   // V1.18.0：106 拆为聚合出口，实体在 114/115/116
const kindBody = (enumSrc.match(/export const MOD_SOURCE_KINDS\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\)/) || [])[1] || '';
const allowedKinds = new Set([...kindBody.matchAll(/:\s*'([^']+)'/g)].map(x => x[1]));
const BARE_RE = /\.(atk|def|maxHp)\s*=(?!=)/;
const NON_METHOD = new Set(['if','for','while','switch','catch','return','with','else','do','function','class','const','let','var']);

// 裸改属性基线白名单：rel → 允许的顶层函数/类方法/对象方法符号名（#418 从整文件收细）
// 已移除 4 个 0 裸改的陈旧整文件放行项：core/204、core/214、modules/330、modules/342。
const BARE_ASSIGN_ALLOW = new Map([
    ['core/202-unit.js', new Set(['Unit.constructor', 'Unit.init', 'Unit.initXiaoZhao'])],
    ['core/205-battle-horse.js', new Set(['spawnHorse', 'spawnUnit'])],
    ['core/210-battle-round.js', new Set(['createRoundStepper'])],
    ['core/237-battle-state-ops.js', new Set(['refreshMaxHp', 'rebasePanel'])],
    ['modules/353-team-hex-summons.js', new Set(['spawnOneUnityRecruit'])],
    ['modules/359-battle-init-finalize.js', new Set(['finalizeBattleTeams'])],
    ['modules/368-elite-sixsects-demon-xiexun.js', new Set(['demonXiexunHandler.install'])],
]);

function listJs(dir) {
    const abs = join(ROOT, dir);
    return readdirSync(abs).filter(f => f.endsWith('.js')).map(f => `${dir}/${f}`);
}

function hasKey(call, key) {
    if (new RegExp('\\b' + key + '\\s*:').test(call)) return true;
    // 对象简写：{ source, value: 1, ... } 或 { ... , group }
    return new RegExp('[{,]\\s*' + key + '\\s*(?=[,}])').test(call);
}

// 纯函数：在保长度词法掩码上逐行算「当前所在顶层函数/方法符号名」，供函数粒度白名单使用。
// 掩码已抹空注释/字符串/模板/正则，括号配平不受字面量干扰（公共件 tests/_lib/js-lex-mask.mjs）。
export function symbolAtLines(masked) {
    const lines = String(masked || '').split('\n');
    const out = [];
    const stack = [];          // { name, openDepth }
    let depth = 0;
    let ownerPrefix = '';      // class / 顶层对象名
    let ownerOpenDepth = -1;
    for (const code of lines) {
        while (stack.length && depth <= stack[stack.length - 1].openDepth) stack.pop();
        if (ownerOpenDepth >= 0 && depth <= ownerOpenDepth) { ownerPrefix = ''; ownerOpenDepth = -1; }
        let nm = null;
        let m = code.match(/\b(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/);
        if (m) nm = m[1];
        if (!nm && /^\s*(?:async\s+)?constructor\s*\(/.test(code)) nm = 'constructor';
        if (!nm) {
            m = code.match(/^\s*(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/);
            if (m && !NON_METHOD.has(m[1])) nm = m[1];
        }
        if (!nm) {
            m = code.match(/^\s*(?:const|let|var)?\s*([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>\s*\{/);
            if (m) nm = m[1];
        }
        if (nm) {
            const full = ownerPrefix && !nm.startsWith(ownerPrefix + '.') ? ownerPrefix + '.' + nm : nm;
            stack.push({ name: full, openDepth: depth });
        } else if (depth === 0) {
            m = code.match(/\b(?:export\s+)?class\s+([A-Za-z_$][\w$]*)/)
                || code.match(/\b(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*\{/);
            if (m) { ownerPrefix = m[1]; ownerOpenDepth = 0; }
        }
        out.push(stack.length ? stack[stack.length - 1].name : '(top)');
        depth += (code.match(/\{/g) || []).length - (code.match(/\}/g) || []).length;
        if (depth < 0) depth = 0;
    }
    return out;
}

export function auditSource(rel, src) {
    const problems = [];
    const kindDist = new Map();
    let addModTotal = 0;
    let bareTotal = 0;
    // ① addMod 契约：按平衡括号提取每次调用（跳过注释里的字样：要求前面不是 / 或 *）
    let idx = 0;
    while ((idx = src.indexOf('addMod(', idx)) >= 0) {
        const lineStart = src.lastIndexOf('\n', idx) + 1;
        const linePrefix = src.slice(lineStart, idx);
        if (/^\s*(\/\/|\*)/.test(linePrefix) || /function\s+$/.test(src.slice(Math.max(0, idx - 20), idx))) { idx += 7; continue; }
        let i = idx + 7, depth = 1;
        while (i < src.length && depth > 0) {
            if (src[i] === '(') depth++;
            else if (src[i] === ')') depth--;
            i++;
        }
        const call = src.slice(idx, i);
        addModTotal++;
        const lacks = MOD_KEYS.filter(k => !hasKey(call, k));
        const km = call.match(/\bkind\s*:\s*'([^']+)'/);
        if (lacks.length > 0) {
            const lineNo = src.slice(0, idx).split('\n').length;
            problems.push(`addMod 缺字段 ${lacks.join('/')} @ ${rel}:${lineNo} :: ${call.replace(/\s+/g, ' ').slice(0, 110)}`);
        } else if (!km || !allowedKinds.has(km[1])) {
            const lineNo = src.slice(0, idx).split('\n').length;
            problems.push(`addMod kind 非法 ${km ? `'${km[1]}'` : '非字面量'}（允许 ${[...allowedKinds].join('/')}） @ ${rel}:${lineNo}`);
        } else {
            kindDist.set(km[1], (kindDist.get(km[1]) || 0) + 1);
        }
        idx = i;
    }
    // ② 裸改战斗属性（排除 == / === / != / !== / <= / >=）：白名单按「函数/符号粒度」放行
    const masked = maskLexical(src);
    const symbols = symbolAtLines(masked);
    const allowedSyms = BARE_ASSIGN_ALLOW.get(rel);
    const lines = src.split('\n');
    for (let n = 0; n < lines.length; n++) {
        const text = lines[n];
        const trim = text.trim();
        if (trim.startsWith('//') || trim.startsWith('*')) continue;
        if (!BARE_RE.test(masked.split('\n')[n])) continue;
        if (allowedSyms && allowedSyms.has(symbols[n])) continue;
        bareTotal++;
        problems.push(`裸改属性 @ ${rel}:${n + 1} [${symbols[n]}] :: ${trim.slice(0, 110)}`);
    }
    return { problems, addModTotal, bareTotal, kindDist };
}

export function selfCheck() {
    const cases = [];
    const add = (label, ok, detail) => cases.push({ label, ok: !!ok, detail: detail || '' });
    const allowedRel = 'core/237-battle-state-ops.js';
    const allowedSrc = readFileSync(join(ROOT, allowedRel), 'utf8');
    const base = auditSource(allowedRel, allowedSrc);
    add('① 白名单文件既有许可函数裸改全放行', base.problems.length === 0, base.problems.slice(0, 3).join(' | '));
    const syms = symbolAtLines(maskLexical(allowedSrc));
    add('② 函数符号归属定位 refreshMaxHp', syms.some(s => s === 'refreshMaxHp'), '');

    // #418 核心咬牙：白名单文件内非许可函数注入裸改必须报红（旧整文件放行会静默放过）
    const rogue = allowedSrc + '\nexport function rogueBareWriteFor418(u) { u.atk = 1; }\n';
    const rogueRes = auditSource(allowedRel, rogue);
    add('③ 咬牙：白名单文件非许可函数裸改必红', rogueRes.problems.some(p => p.includes('rogueBareWriteFor418') && p.includes('裸改属性')), rogueRes.problems.join(' | '));

    // 非白名单文件裸改必红；注释/字符串里 .atk = 不误报
    const plain = auditSource('core/999-synthetic.js', 'export function f(u) { u.atk = 1; }\n');
    add('④ 非白名单文件裸改必红', plain.problems.length === 1 && plain.problems[0].includes('裸改属性'), plain.problems.join(' | '));
    const textOnly = auditSource('core/999-synthetic.js', "// u.atk = 1;\nconst s = 'u.def = 2';\n");
    add('⑤ 注释/字符串字面量不误报', textOnly.problems.length === 0, textOnly.problems.join(' | '));

    const bad = cases.filter(c => !c.ok);
    for (const c of cases) console.log(`${c.ok ? '✅' : '❌'} ${c.label}${c.detail ? '：' + c.detail : ''}`);
    if (bad.length) {
        console.error(`❌ stat-source-audit --selftest：${bad.length}/${cases.length} 失败`);
        process.exit(1);
    }
    console.log(`✅ stat-source-audit --selftest：${cases.length}/${cases.length} PASS（${VER}）`);
}

if (process.argv.includes('--selftest')) selfCheck();
else {
    const problems = [];
    const kindDist = new Map();
    let addModTotal = 0;
    let bareTotal = 0;
    for (const rel of DIRS.flatMap(listJs)) {
        const r = auditSource(rel, readFileSync(join(ROOT, rel), 'utf8'));
        problems.push(...r.problems);
        addModTotal += r.addModTotal;
        bareTotal += r.bareTotal;
        for (const [k, v] of r.kindDist) kindDist.set(k, (kindDist.get(k) || 0) + v);
    }
    if (problems.length > 0) {
        console.log(`❌ 属性来源审计失败 ${problems.length} 处（addMod 缺字段 / 裸改属性）：`);
        for (const p of problems) console.log(`   - ${p}`);
        console.log(`RESULT=FAIL stat-source（问题 ${problems.length}）`);
        process.exit(1);
    }
    const kindStr = [...kindDist.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' / ');
    console.log(`✅ 属性来源审计通过：addMod 契约 ${addModTotal} 次全部带齐 ${MOD_KEYS.join('/')}；kind 分档：${kindStr}；裸改属性新增 0 处（白名单 ${BARE_ASSIGN_ALLOW.size} 文件 / ${[...BARE_ASSIGN_ALLOW.values()].reduce((a, s) => a + s.size, 0)} 个许可函数）`);
    process.exit(0);
}
