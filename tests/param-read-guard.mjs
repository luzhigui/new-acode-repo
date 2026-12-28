export const VER = 'tests/param-read-guard.mjs V1.6.0';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ENGINE_READ, ENGINE_READ_DYNAMIC, ENGINE_READ_NONE, ENGINE_READ_ORPHAN, ENGINE_READ_MANUAL } from '../tools/8025-param-lab-glossary.js';
import { auditAnchorSites, selfCheck as truthSelfCheck } from './_lib/static-truth-slice.mjs';
const ROOTS = ['../core/', '../modules/', '../render/'];
const CALL_ANCHOR = [
    { id: 'getSkillParams(', re: /(?<![\w$.])getSkillParams\s*\(/g },
    { id: 'requireSkillParams(', re: /(?<![\w$.])requireSkillParams\s*\(/g }
];
function maskLiterals(code) {
    const chars = code.split('');
    const literals = [];
    const n = code.length;
    let i = 0;
    const blank = (k) => { if (code[k] !== '\n') chars[k] = ' '; };
    while (i < n) {
        const c = code[i], d = code[i + 1];
        if (c === '/' && d === '/') { while (i < n && code[i] !== '\n') { blank(i); i++; } continue; }
        if (c === '/' && d === '*') {
            blank(i); blank(i + 1); i += 2;
            while (i < n && !(code[i] === '*' && code[i + 1] === '/')) { blank(i); i++; }
            if (i < n) { blank(i); blank(i + 1); i += 2; }
            continue;
        }
        if (c === '"' || c === "'") {
            const q = c, start = i;
            blank(i); i++;
            let value = '';
            while (i < n) {
                const ch = code[i];
                if (ch === '\\') { blank(i); i++; if (i < n) { blank(i); i++; } continue; }
                if (ch === q) { blank(i); i++; break; }
                value += ch; blank(i); i++;
            }
            literals.push({ start, end: i, value });
            continue;
        }
        if (c === '`') {
            const start = i;
            blank(i); i++;
            let value = '';
            while (i < n) {
                const ch = code[i];
                if (ch === '\\') { blank(i); i++; if (i < n) { blank(i); i++; } continue; }
                if (ch === '`') { blank(i); i++; break; }
                if (ch === '$' && code[i + 1] === '{') {
                    blank(i); blank(i + 1); i += 2;
                    let depth = 1;
                    while (i < n && depth > 0) {
                        const cc = code[i];
                        if (cc === '{') depth++;
                        else if (cc === '}') { depth--; if (depth === 0) { blank(i); i++; break; } }
                        i++;
                    }
                    continue;
                }
                value += ch; blank(i); i++;
            }
            literals.push({ start, end: i, value });
            continue;
        }
        i++;
    }
    return { masked: chars.join(''), literals };
}
function propAt(s, idx) {
    let j = idx;
    while (j < s.length && /\s/.test(s[j])) j++;
    if (s[j] === '?' && s[j + 1] === '.') j += 2;
    else if (s[j] === '.') j += 1;
    else return null;
    const m = /^[A-Za-z_$][\w$]*/.exec(s.slice(j));
    if (!m) return null;
    return { prop: m[0], next: j + m[0].length };
}
function enclosingBlock(s, idx) {
    let depth = 0, start = -1;
    for (let i = idx - 1; i >= 0; i--) {
        if (s[i] === '}') depth++;
        else if (s[i] === '{') { if (depth === 0) { start = i; break; } depth--; }
    }
    depth = 0;
    let end = s.length;
    for (let i = idx; i < s.length; i++) {
        if (s[i] === '{') depth++;
        else if (s[i] === '}') { depth--; if (depth < 0) { end = i; break; } }
    }
    return { start, end };
}
function assignNameBefore(s, callStart) {
    let j = callStart - 1;
    while (j >= 0 && /\s/.test(s[j])) j--;
    if (s[j] !== '=' || s[j - 1] === '=' || s[j - 1] === '!' || s[j - 1] === '<' || s[j - 1] === '>') return null;
    j--;
    while (j >= 0 && /\s/.test(s[j])) j--;
    const end = j + 1;
    while (j >= 0 && /[\w$]/.test(s[j])) j--;
    const name = s.slice(j + 1, end);
    if (!/^[A-Za-z_$][\w$]*$/.test(name)) return null;
    let k = j;
    while (k >= 0 && /\s/.test(s[k])) k--;
    const kwEnd = k + 1;
    while (k >= 0 && /[a-z]/.test(s[k])) k--;
    const kw = s.slice(k + 1, kwEnd);
    return /^(const|let|var)$/.test(kw) ? name : null;
}
function parseArgs(s, openParen) {
    const args = [];
    let depth = 1, i = openParen + 1, segStart = i;
    while (i < s.length) {
        const c = s[i];
        if (c === '(' || c === '[' || c === '{') depth++;
        else if (c === ')' || c === ']' || c === '}') { depth--; if (depth === 0) { args.push({ start: segStart, end: i }); return { args, close: i }; } }
        else if (c === ',' && depth === 1) { args.push({ start: segStart, end: i }); segStart = i + 1; }
        i++;
    }
    return { args, close: -1 };
}
function helperTargetsOfVar(masked, varName) {
    const out = [];
    const callRe = new RegExp('(?<![\\w$.])([A-Za-z_$][\\w$]*)\\s*\\(', 'g');
    let m;
    while ((m = callRe.exec(masked)) !== null) {
        const helper = m[1];
        if (helper === 'if' || helper === 'for' || helper === 'while' || helper === 'switch' || helper === 'catch') continue;
        const openParen = m.index + m[0].length - 1;
        const { args } = parseArgs(masked, openParen);
        const defRe = new RegExp('(?<![\\w$.])function\\s+' + helper + '\\s*\\(([^)]*)\\)', 'g');
        const dm = defRe.exec(masked);
        if (!dm) continue;                       // 非本文件具名 function 定义 ⇒ 跳过
        const formals = dm[1].split(',').map(x => x.trim())
            .map(x => x.replace(/=.*$/, '').trim());
        for (let i = 0; i < args.length && i < formals.length; i++) {
            const seg = masked.slice(args[i].start, args[i].end).trim();
            if (seg !== varName) continue;
            if (!/^[A-Za-z_$][\w$]*$/.test(formals[i])) continue;
            out.push({ helper, formal: formals[i] });
        }
    }
    return out;
}
function fieldReadOfFormal(masked, helper, formal) {
    const defRe = new RegExp('(?<![\\w$.])function\\s+' + helper + '\\s*\\(([^)]*)\\)', 'g');
    const dm = defRe.exec(masked);
    if (!dm) return new Set();
    let i = dm.index + dm[0].length;
    while (i < masked.length && /\s/.test(masked[i])) i++;
    if (masked[i] !== '{') return new Set();
    let depth = 0, end = -1;
    for (let j = i; j < masked.length; j++) {
        if (masked[j] === '{') depth++;
        else if (masked[j] === '}') { depth--; if (depth === 0) { end = j; break; } }
    }
    if (end < 0) return new Set();
    const body = masked.slice(i + 1, end);
    const out = new Set();
    const useRe = new RegExp('(?<![\\w$.])' + formal + '(?![\\w$])', 'g');
    let u;
    while ((u = useRe.exec(body)) !== null) {
        let j = u.index + formal.length;
        const pv = propAt(body, j);
        if (pv) out.add(pv.prop);
    }
    return out;
}
function extractFromFile(rel, code, acc) {
    const { masked, literals } = maskLiterals(code);
    const callRe = /(?<![\w$.])(?:getSkillParams|requireSkillParams)\s*\(/g;
    let m;
    while ((m = callRe.exec(masked)) !== null) {
        const callStart = m.index;
        const openParen = callStart + m[0].length - 1;
        const { args, close } = parseArgs(masked, openParen);
        if (close < 0) continue;
        const strs = args.map(a => {
            const seg = masked.slice(a.start, a.end).trim();
            if (seg !== '') return null;
            const hit = literals.find(l => l.start >= a.start && l.end <= a.end);
            return hit ? hit.value : null;
        });
        if (args.length !== 2 || strs.some(v => v === null)) continue;
        const key = strs[1];
        const callEnd = close + 1;
        const entry = acc.get(key) || { fields: new Set(), dynamic: false, noneOnly: false, sites: [] };
        entry.sites.push(rel);
        const chain = propAt(masked, callEnd);
        if (chain) {
            entry.fields.add(chain.prop);
        } else {
            const name = assignNameBefore(masked, callStart);
            if (name) {
                const { end } = enclosingBlock(masked, callStart);
                const block = masked.slice(callEnd, end);
                const useRe = new RegExp('(?<![\\w$.])' + name + '(?![\\w$])', 'g');
                let u;
                while ((u = useRe.exec(block)) !== null) {
                    const abs = callEnd + u.index + name.length;
                    let j = abs; while (j < masked.length && /\s/.test(masked[j])) j++;
                    if (masked[j] === '[') { entry.dynamic = true; continue; }
                    const p = propAt(masked, abs);
                    if (p) entry.fields.add(p.prop);
                }
                for (const tgt of helperTargetsOfVar(masked, name)) {
                    for (const f of fieldReadOfFormal(masked, tgt.helper, tgt.formal)) entry.fields.add(f);
                }
            } else {
                entry.noneOnly = true;
            }
        }
        acc.set(key, entry);
    }
}
async function collectFiles(dirUrl) {
    const out = [];
    let entries;
    try { entries = await readdir(dirUrl, { withFileTypes: true }); } catch (e) { return out; }
    for (const e of entries) {
        const child = new URL(e.name + (e.isDirectory() ? '/' : ''), dirUrl);
        if (e.isDirectory()) out.push(...await collectFiles(child));
        else if (e.name.endsWith('.js')) out.push(child);
    }
    return out;
}
async function checkDescTruthDrift() {
    const fs = await import('node:fs');
    globalThis.fetch = async (url) => {
        const p = fileURLToPath(new URL(url));
        return { ok: true, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
    };
    const { loadGameData, loadHexEnhanceData } = await import('../core/201-config-5v5.js');
    await loadGameData();
    await loadHexEnhanceData();
    const { checkDescTruth } = await import('./health-rules/9037-desc-truth-drift.js');
    return checkDescTruth();
}
function selfTest() {
    const cases = [];
    const extract = (name, code) => { const acc = new Map(); extractFromFile(name, code, acc); return acc; };
    const a = extract('fixtureA.js',
        'const x = requireSkillParams("某人","某技");\nfunction f(){\n  return x.atk + x.def;\n}\n');
    const ea = a.get('某技');
    cases.push({ name: 'A 新写法赋值→取字段', ok: !!ea && ea.fields.has('atk') && ea.fields.has('def'), got: ea ? [...ea.fields] : [] });
    const b = extract('fixtureB.js', 'const r = getSkillParams("某人","老技").ratio;\n');
    const eb = b.get('老技');
    cases.push({ name: 'B 老写法链式', ok: !!eb && eb.fields.has('ratio'), got: eb ? [...eb.fields] : [] });
    const c = extract('fixtureC.js', 'if (!requireSkillParams("某人","检技")) return;\n');
    const ec = c.get('检技');
    cases.push({ name: 'C 裸调用=仅存在性校验', ok: !!ec && ec.noneOnly === true && ec.fields.size === 0, got: ec ? [...ec.fields] : [] });
    const d = extract('fixtureD.js', 'export function requireSkillParams(characterName, skillKey) {\n  return 1;\n}\n');
    cases.push({ name: 'D 包装函数定义行不认', ok: d.size === 0, got: [...d.keys()] });
    const e = extract('fixtureE.js', '// requireSkillParams("某人","注释技")\n/* getSkillParams("某人","块注技") */\n');
    cases.push({ name: 'E 注释里的不认', ok: e.size === 0, got: [...e.keys()] });
    const f = extract('fixtureF.js', 'const s = "requireSkillParams(\\"某人\\",\\"串技\\")";\n');
    cases.push({ name: 'F 字符串里的不认', ok: f.size === 0, got: [...f.keys()] });
    const g = extract('fixtureG.js',
        'function tier(state, hpAfter, fp) {\ return hpAfter <= fp.hpThresholds[1] + fp.eggDef; }\n' +
        'function run() { const p = requireSkillParams("小昭","spiderFly"); return tier(state, 3, p); }\n');
    const eg = g.get('spiderFly');
    cases.push({ name: 'G 传参helper读形参字段(hpThresholds/eggDef)', ok: !!eg && eg.fields.has('hpThresholds') && eg.fields.has('eggDef'), got: eg ? [...eg.fields] : [] });
    const h = extract('fixtureH.js',
        'function calc(dmg, s) { return dmg / (s.defToReduce * 100); }\n' +
        'function go() { const q = requireSkillParams("小昭","qianKunDerived"); return calc(5, q); }\n');
    const eh = h.get('qianKunDerived');
    cases.push({ name: 'H 传参helper(defToReduce)真读', ok: !!eh && eh.fields.has('defToReduce'), got: eh ? [...eh.fields] : [] });
    const i = extract('fixtureI.js',
        'function tier2(other, hpAfter, fp) { return other.foo + hpAfter.bar + fp.hpThresholds; }\n' +
        'function run2() { const p = requireSkillParams("小昭","spiderFly"); const q = getOther(); return tier2(q, 3, p); }\n');
    const ei = i.get('spiderFly');
    cases.push({ name: 'I 别的变量占other位→其foo/bar不误归，技能键p只认fp位hpThresholds', ok: !!ei && !ei.fields.has('foo') && !ei.fields.has('bar') && ei.fields.has('hpThresholds'), got: ei ? [...ei.fields] : [] });
    let bad = 0;
    console.log('=== param-read-guard 抽取器自证（离线夹具 9 条）===');
    for (const c of cases) {
        if (!c.ok) bad++;
        console.log(`  ${c.ok ? '✅' : '❌'} ${c.name}${c.ok ? '' : '  实得：' + JSON.stringify(c.got)}`);
    }
    if (bad === 0) {
        console.log(`✅ RESULT: PASS —— 抽取器自证 ${cases.length}/${cases.length}（7 正 2 负：A/B/C/G/H/I 抽取 + D/E/F 不认）`);
        process.exit(0);
    }
    console.log(`❌ RESULT: FAIL —— 抽取器自证 ${cases.length - bad}/${cases.length}，${bad} 条不成立`);
    process.exit(1);
}
async function main() {
    const acc = new Map();
    let fileCount = 0;
    const scanned = [];
    let phantomLine = 0, phantomTail = 0, naiveCount = 0;
    for (const root of ROOTS) {
        const dirUrl = new URL(root, import.meta.url);
        for (const url of await collectFiles(dirUrl)) {
            const code = await readFile(url, 'utf8');
            const rel = fileURLToPath(url).split(/[\\/]new-acode-repo[\\/]/).pop();
            fileCount++;
            if (/(?:getSkillParams|requireSkillParams)\s*\(/.test(code.replace(/\/\/.*$/gm, ''))) naiveCount++;
            const a = auditAnchorSites({ src: code, anchors: CALL_ANCHOR });
            for (const row of a.rows) { phantomLine += row.phantomLine; phantomTail += row.phantomTail; }
            if (a.rows.reduce((n, r) => n + r.strip, 0) > 0) scanned.push(rel);
            extractFromFile(rel, code, acc);
        }
    }
    const orphanKeys = new Set(Object.keys(ENGINE_READ_ORPHAN));
    const tableKeys = new Set([...Object.keys(ENGINE_READ), ...ENGINE_READ_DYNAMIC, ...ENGINE_READ_NONE, ...orphanKeys]);
    const problems = [];
    for (const k of tableKeys) {
        if (acc.has(k)) continue;
        if (orphanKeys.has(k)) problems.push({ kind: 'orphan-stale', key: k, fields: ENGINE_READ_ORPHAN[k] });
        else problems.push({ kind: 'stale-key', key: k });
    }
    for (const k of tableKeys) {
        if (!acc.has(k)) continue;
        const s = acc.get(k);
        if (ENGINE_READ_DYNAMIC.has(k)) continue;              // 动态整包：不逐字段
        if (ENGINE_READ_NONE.has(k)) {
            if (s.fields.size > 0) problems.push({ kind: 'should-be-engine', key: k, fields: [...s.fields] });
            continue;
        }
        if (orphanKeys.has(k)) {
            const of = ENGINE_READ_ORPHAN[k];
            for (const t of of) {
                if (![...s.fields].some(f => f === t || f.startsWith(t + '.'))) problems.push({ kind: 'orphan-stale', key: k, field: t });
            }
            for (const f of s.fields) {
                if (!of.some(t => f === t || f.startsWith(t + '.'))) problems.push({ kind: 'missing-field', key: k, field: f });
            }
            continue;
        }
        const tf = ENGINE_READ[k] || [];
        const manual = ENGINE_READ_MANUAL[k] || [];
        const eff = new Set([...s.fields, ...manual]);
        for (const t of tf) {
            if (![...eff].some(f => f === t || f.startsWith(t + '.'))) problems.push({ kind: 'stale-field', key: k, field: t });
        }
        for (const f of s.fields) {
            if (manual.some(m => f === m || f.startsWith(m + '.'))) continue;
            if (!tf.some(t => f === t || f.startsWith(t + '.'))) problems.push({ kind: 'missing-field', key: k, field: f });
        }
    }
    for (const [k, s] of acc) {
        if (tableKeys.has(k)) continue;
        if (s.fields.size > 0) problems.push({ kind: 'missing-key', key: k, fields: [...s.fields] });
        else if (s.dynamic) problems.push({ kind: 'dynamic-unregistered', key: k });
        else problems.push({ kind: 'none-unregistered', key: k });
    }
    console.log('=== skills.params 引擎真读字段 · 漂移守卫 ===');
    console.log(`扫描 core/ modules/ render/：${fileCount} 文件；命中 getSkillParams 的文件 ${scanned.length} 个（真值口径 strip 视图）；技能键 ${acc.size} 个`);
    console.log(`取样面口径审计（第 146 轮新增）：旧行注释野路口径同为 ${naiveCount} 个 —— 两套口径今日同数；` +
        `\n   只活在注释里的伪写法：整行注释 ${phantomLine} 处 / 行尾注释 ${phantomTail} 处` +
        `\n   ★ 这是运气不是担保：旧口径不认块注释、且会被字符串里的 // 截断整行 —— 哪天出现即说明报告与抽取脱节`);
    for (const bad of truthSelfCheck()) console.log('  ✗ 静态真值口径公共件自证：' + bad);
    console.log(`登记表：ENGINE_READ ${Object.keys(ENGINE_READ).length} 键 · DYNAMIC ${ENGINE_READ_DYNAMIC.size} 键 · NONE ${ENGINE_READ_NONE.size} 键 · 孤儿登记 ${orphanKeys.size} 项 · 人工补充 ${Object.keys(ENGINE_READ_MANUAL).length} 键`);
    const descProblems = await checkDescTruthDrift();
    if (problems.length === 0 && descProblems.length === 0) {
        console.log('\n✅ 表与源码双向一致（引擎读取无漂移）');
        console.log('✅ 技能说明数字与引擎真值一致（DESC_TRUTH 全部命中）');
        process.exit(0);
    }
    if (problems.length === 0) {
        console.log('\n✅ 表与源码双向一致（引擎读取无漂移）');
    } else {
        const label = {
            'stale-key': '表陈旧（源码已不读该技能键）',
            'stale-field': '表陈旧（源码已不读该字段）',
            'missing-field': '表遗漏（源码读了，表未登记）',
            'missing-key': '表遗漏（整键未登记）',
            'should-be-engine': '分类错误（表列为仅校验，源码实读字段）',
            'dynamic-unregistered': '表遗漏（源码整包动态读，未列入 DYNAMIC）',
            'none-unregistered': '表遗漏（源码仅存在性校验，未列入 NONE）',
            'orphan-stale': '孤儿登记已失效（源码已无该读取点，请从 ENGINE_READ_ORPHAN 删掉）'
        };
        console.log('\n发现漂移：');
        for (const p of problems) {
            const extra = p.field ? ` 字段「${p.field}」` : (p.fields ? ` 字段 ${p.fields.join('、')}` : '');
            console.log(`  ✗ [${label[p.kind]}] ${p.key}${extra}`);
        }
        console.log(`\n✗ 共 ${problems.length} 项漂移 —— ENGINE_READ 表已过时，请同步 tools/8025-param-lab-glossary.js`);
    }
    if (descProblems.length) {
        console.log('\n技能说明数字 vs 引擎真值 漂移：');
        for (const d of descProblems) console.log(`  ✗ ${d}`);
        console.log(`\n✗ 共 ${descProblems.length} 项 —— 请同步 content/001-game-data.json 与 core/201-config-5v5.js 的 DESC_TRUTH`);
    }
    process.exit(1);
}
if (process.argv.includes('--selftest')) selfTest();
else main().catch(e => { console.error('[param-read-guard] 异常：', e); process.exit(1); });
