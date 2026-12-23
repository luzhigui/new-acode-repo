// 干什么：一条命令核对规则文件的四处登记是否齐全 ——
//   tests/health-rules/*.js  ↔  9002health-monitor.js（import 装载）
//   ↔ 9005rule-recipes.js（RULE_META 登记）↔ 9004static-scan.js（SCAN_FILES）
//   ↔ tools/8007-ai-pack-config.js（打包清单，**只读核对**）
// 为什么要有它：历次复盘都靠 `tests/_tmp-check.mjs` 现写、跑完即删 —— 结论随探针一起消失，
//   下一次重新踩同样的坑（147~152 就曾整批漏登打包清单）。常驻化之后，漏登是**机器报的**不是人想起来的。
// 退出码二分（与基线同思路，别让"我无权修的事"把红线永远染红）：
//   ① tests/ 侧缺失（121/123/124）—— 体检侧自己能修，**硬失败 exit 1**；
//   ② tools/106 侧 —— **106 是「复制包清单」：打包给网页端 DeepSeek 看的文件子集，
//      按用户定调（2026-10-02）本就有意不全，新体检规则/runner 不要求往里登记，
//      重复登记也无害**。故 106 差异只输出一行中性说明，不算待办、不计硬失败、不要去补登。
// 运行：node tests/registration-check.mjs
// 预估字节数：约 36 KB
// V1.11.0 | 2026-12-23 看板 #359：新增新方法「登记解析格式不变性」对拍自检 selfCheckFormatInvariance —— 五处登记解析器的语义等价写法变体（单双引号/缩进/Tab/尾逗号/注释/跨行）必须同结果，字符串伪声明混入必须零影响；不改判据/阈值/基线。
// V1.10.0 | 2026-12-23 看板 #356：parseRuleMetaKeys 改在 masked 真对象结构上扫顶层属性键、回 clean 读键原文，支持任意缩进/单双引号/合法标识符裸键，忽略字符串/正则/注释伪键与嵌套键；补正反自证，不改判据/阈值/基线。
// V1.9.0 | 2026-12-23 看板 #354：parseRuleModuleRows 行字段（local/from/export）改在 masked 真对象区间内按 key 定位、回 clean 读单/双引号字面量，parseRuleExports 中文 name 亦核双引号/任意空白；补双引号正样本 + 字符串伪字段反例自证，与 #340 health-meta 口径对齐；不改判据/阈值/基线。
// V1.8.0 | 2026-12-22 看板 #350：121/123/124 及 parseRuleExports 改用 masked 真声明定位（正则/字符串/注释同偏移抹空）+ 括号配平切片，防字符串内伪 RULE_MODULES/allRules/RULE_META/SCAN_FILES/rule 导出；补字符串伪声明反例自证；不改判据/阈值/基线。
// V1.7.0 | 2026-12-22 看板 #335：121/124 解析（parseRuleModuleRows / parseAllRulesRefs / parseRuleMetaKeys）统一复用公共 stripComments 去块/行注释（不伤字符串），补块注释假冒登记正反自证；不改判据/阈值/基线。
// V1.6.0 | 2026-12-22 看板 #333：123 SCAN_FILES 改精确解析数组字符串集合（复用公共 stripComments 去块/行注释），补块注释样例/子串正反自证；不靠全文子串假绿。
// V1.5.0 | 2026-12-22 看板 #329：规则登记核对改为逐 ruleNNN 导出（121 RULE_MODULES+allRules / 124 RULE_META 键精确匹配），补多导出正反自证；静态守卫（*-guard.js）沿用 V1.4.1 口径只核 123、不要求 121/124。
export const VER = 'tests/registration-check.mjs V1.11.0';

import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { stripComments } from './_lib/static-truth-slice.mjs';

const read = (rel) => readFile(new URL(rel, import.meta.url), 'utf8');

// ============ V1.3.0：modules/26 拆分结构对账（纯函数，供牙齿探针注入反例）============
// 入参：entryCode = 308-elite-sixsects.js 源码（已剥行注释）；compSources = { '26elite-sixsects-xxx.js': 源码 }
// 返回：问题字符串数组（空 = 一致）。判据 (a)~(e) 见文件头 V1.3.0；判据是静态源码级、非运行时。
export function checkSixsectsStructure(entryCode, compSources) {
    const problems = [];
    const compNames = Object.keys(compSources);
    // 零触发守卫：解析面为 0 = 正则/扫描失配，硬红（防空跑假绿）
    if (!entryCode || !entryCode.trim()) { problems.push('零触发守卫：入口源码为空'); return problems; }
    if (compNames.length === 0) { problems.push('零触发守卫：组件文件数为 0（目录扫描失效？）'); return problems; }

    // 解析入口里对组件文件的 named import：远端名（as 前）+ 本地绑定名
    const imports = new Map(); // 组件文件名 -> [{ remote, local }]
    for (const im of entryCode.matchAll(/import\s*\{([^}]*)\}\s*from\s*'\.\/(3\d{2}-elite-sixsects-[^']+)'/g)) {
        const list = [];
        for (const part of im[1].split(',')) {
            const mm = part.trim().match(/^(\w+)(?:\s+as\s+(\w+))?$/);
            if (mm) list.push({ remote: mm[1], local: mm[2] || mm[1] });
        }
        if (!imports.has(im[2])) imports.set(im[2], []);
        imports.get(im[2]).push(...list);
    // 第38轮：side-effect import（只挂载、不取导出名的那种写法）也算挂上注册链——
    //   组件内部自行 registerMechanicHandler（如 342 三渡/炎魔狮王），不需要入口引用导出名。
    //   老正则只认 named import，会把这类合法组件误判「死文件」。
    //   ★ 2026-11-29：注释里不要写完整的 import 语句样例——123static-scan 的注释剥离在
    //   遇到不成对的引号时会失步，把注释里的样例当成真 import 去查，报「./3xx-elite-... 404」假红。
    for (const im of entryCode.matchAll(/import\s*'\.\/(3\d{2}-elite-sixsects-[^']+)'\s*;/g)) {
        if (!imports.has(im[1])) imports.set(im[1], []);
    }
    }
    if (imports.size === 0) problems.push('零触发守卫：入口未解析出任何组件 import（解析失配？）');

    // (a) 死文件：组件存在但入口没 import = 拆出去了却没挂上（机制静默失效）
    for (const f of compNames) {
        if (!imports.has(f)) problems.push(`(a) 死文件：${f} 存在但入口未 import（组件没挂上注册链）`);
    }
    // (b) 断裂：入口 import 的组件文件必须真实存在
    for (const f of imports.keys()) {
        if (!compSources[f]) problems.push(`(b) import 断裂：入口 import 的 ./${f} 不存在`);
    }

    // (c) 死导出 / (e) 漏导出：逐组件文件对账导出面 ↔ 入口引用面
    for (const [f, code] of Object.entries(compSources)) {
        const exported = new Set();
        for (const m of code.matchAll(/export\s+(?:async\s+)?(?:function|const|let|class)\s+(\w+)/g)) exported.add(m[1]);
        for (const m of code.matchAll(/export\s*\{([^}]*)\}/g)) {
            for (const p of m[1].split(',')) { const mm = p.trim().match(/^(\w+)/); if (mm) exported.add(mm[1]); }
        }
        if (exported.size === 0) { problems.push(`零触发守卫：${f} 未解析出任何导出（解析失配？）`); continue; }
        const remoteNames = new Set((imports.get(f) || []).map(x => x.remote));
        // 自注册组件（文件内自行调 registerMechanicHandler 等）不需要入口引用导出名——
        //   export 只是给外部/测试用，机制已由组件在模块求值时注册；老口径会误判死导出。
        const selfRegisters = /(?<![\w$.])register(?:MechanicHandler|Elite|LinkPartners)\s*\(/.test(code);
        for (const name of exported) {
            if (name === 'VER') continue; // 版本元数据不算组件逻辑
            if (selfRegisters) continue;  // 自注册组件：导出面不由入口引用决定
            if (!remoteNames.has(name)) problems.push(`(c) 死导出：${f} 的 export ${name} 未被入口引用（导出了没人用 = 逻辑没执行）`);
        }
        for (const { remote } of (imports.get(f) || [])) {
            if (!exported.has(remote)) problems.push(`(e) 漏导出：入口 import 的 ${remote} 在 ${f} 中无 export（浏览器加载即报错）`);
        }
    }

    // (d) 漏 import：入口正文引用注册 API 时必须在 import 绑定里（浏览器加载即 ReferenceError）
    const boundLocals = new Set();
    for (const im of entryCode.matchAll(/import\s*\{([^}]*)\}\s*from\s*'[^']+'/g)) {
        for (const part of im[1].split(',')) {
            const mm = part.trim().match(/^(\w+)(?:\s+as\s+(\w+))?$/);
            if (mm) boundLocals.add(mm[2] || mm[1]);
        }
    }
    const body = entryCode.replace(/import\s*\{[^}]*\}\s*from\s*'[^']+'\s*;?/g, '');
    for (const api of ['registerElite', 'registerMechanicHandler', 'registerLinkPartners']) {
        if (new RegExp('(?<![\\w$.])' + api + '\\s*\\(').test(body) && !boundLocals.has(api)) {
            problems.push(`(d) 漏 import：入口正文使用了 ${api}(...)，但 import 列表里没有它`);
        }
    }
    return problems;
}

// ============ V1.8.0：文件内真声明定位（masked：注释/字符串/正则同偏移抹空）============
function maskQuotedForParse(code) {
    const s = String(code || '');
    let out = '', i = 0;
    let prevSig = '', prevPrevSig = '', lastWord = '', inWord = false, wordDot = false;
    const regexPunct = '(,=:[!&|?{};+-*%^<>~';
    const regexKeywords = new Set(['return', 'throw', 'case', 'delete', 'void', 'typeof', 'new', 'in', 'of', 'instanceof', 'yield', 'await', 'else', 'do']);
    const regexAllowed = () => {
        if (!prevSig) return true;
        if (prevSig === '>' && prevPrevSig === '=') return true;
        if (lastWord && !wordDot && regexKeywords.has(lastWord)) return true;
        return regexPunct.includes(prevSig);
    };
    const reset = () => { prevSig = 'x'; prevPrevSig = ''; lastWord = ''; inWord = false; wordDot = false; };
    while (i < s.length) {
        const c = s[i], d = s[i + 1];
        if (c === '/' && d === '/') {
            out += '  '; i += 2;
            while (i < s.length && s[i] !== '\n') { out += ' '; i++; }
            continue;
        }
        if (c === '/' && d === '*') {
            out += '  '; i += 2;
            while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) {
                out += s[i] === '\n' ? '\n' : ' '; i++;
            }
            if (i < s.length) { out += '  '; i += 2; }
            continue;
        }
        if (c === '/' && regexAllowed()) {
            let j = i + 1, inClass = false, closed = -1;
            while (j < s.length) {
                const ch = s[j];
                if (ch === '\\') { j += 2; continue; }
                if (ch === '\n' || ch === '\r') break;
                if (ch === '[') inClass = true;
                else if (ch === ']') inClass = false;
                else if (ch === '/' && !inClass) { closed = j; break; }
                j++;
            }
            if (closed !== -1) {
                let k = closed + 1;
                while (k < s.length && /[A-Za-z]/.test(s[k])) k++;
                for (let t = i; t < k; t++) out += s[t] === '\n' ? '\n' : ' ';
                i = k;
                reset();
                continue;
            }
        }
        if (c === '"' || c === "'" || c === '`') {
            const q = c;
            out += ' '; i++;
            while (i < s.length) {
                const ch = s[i];
                if (ch === '\\') {
                    const e = s[i + 1] || '';
                    out += ' ' + (e === '\n' ? '\n' : ' ');
                    i += 2; continue;
                }
                if (ch === q) { out += ' '; i++; break; }
                out += ch === '\n' ? '\n' : ' ';
                i++;
            }
            reset();
            continue;
        }
        out += c;
        if (/\s/.test(c)) {
            inWord = false;
        } else if (/[A-Za-z0-9_$]/.test(c)) {
            if (!inWord) { wordDot = prevSig === '.'; lastWord = c; inWord = true; }
            else lastWord += c;
            prevPrevSig = prevSig; prevSig = c;
        } else {
            lastWord = ''; inWord = false; wordDot = false;
            prevPrevSig = prevSig; prevSig = c;
        }
        i++;
    }
    return out;
}

function lexForRegDecl(src) {
    const clean = stripComments(String(src || ''));
    return { clean, masked: maskQuotedForParse(clean) };
}

// 在 masked 上定位 `... = [` / `... = {` 真声明并按括号配平切片，回 clean 同偏移取回原内容。
function readDeclPair(clean, masked, declRe, openCh, closeCh) {
    const m = declRe.exec(masked);
    if (!m) return null;
    const open = masked.indexOf(openCh, m.index + m[0].length - 1);
    if (open < 0) return null;
    let depth = 0;
    for (let i = open; i < masked.length; i++) {
        if (masked[i] === openCh) depth++;
        else if (masked[i] === closeCh && --depth === 0) {
            return { cleanBlock: clean.slice(open + 1, i), maskedBlock: masked.slice(open + 1, i) };
        }
    }
    return null;
}
function readDeclBlock(clean, masked, declRe, openCh, closeCh) {
    const pair = readDeclPair(clean, masked, declRe, openCh, closeCh);
    return pair ? pair.cleanBlock : null;
}
// 在真对象区间内词法扫描 key（支持裸标识符与单/双引号键、任意空白），回读单/双引号字面量值；
// 字符串/模板串里的伪 `key: value` 被整段跳过，不会当真字段（#354，与 #340 health-meta 口径对齐）。
function findStrProp(clean, start, end, key, accept = () => true) {
    let i = start;
    while (i < end) {
        const c = clean[i];
        if (c === "'" || c === '"' || c === '`') {
            if (c === '`') {
                i++;
                while (i < end && clean[i] !== '`') { if (clean[i] === '\\') i++; i++; }
                i++; continue;
            }
            const lit = readQuotedAt(clean, i);
            if (!lit || lit.end > end) break;
            const colon = skipWsAt(clean, lit.end);
            if (clean[colon] === ':') {
                if (lit.value === key) {
                    const val = readQuotedAt(clean, skipWsAt(clean, colon + 1));
                    if (val && val.end <= end && accept(val.value)) return val.value;
                }
                i = colon + 1; continue;
            }
            i = lit.end; continue;
        }
        if (/[A-Za-z_$]/.test(c)) {
            let j = i + 1;
            while (j < end && /[\w$]/.test(clean[j])) j++;
            const colon = skipWsAt(clean, j);
            if (clean[colon] === ':') {
                if (clean.slice(i, j) === key) {
                    const val = readQuotedAt(clean, skipWsAt(clean, colon + 1));
                    if (val && val.end <= end && accept(val.value)) return val.value;
                }
                i = colon + 1; continue;
            }
            i = j; continue;
        }
        i++;
    }
    return null;
}
function readStrProp(clean, start, end, key) {
    return findStrProp(clean, start, end, key);
}

function skipWsAt(src, i) {
    while (i < src.length && /\s/.test(src[i])) i++;
    return i;
}

function readQuotedAt(src, i) {
    const q = src[i];
    if (q !== "'" && q !== '"') return null;
    let out = '', j = i + 1;
    while (j < src.length) {
        const c = src[j];
        if (c === '\\') { out += src[j + 1] || ''; j += 2; continue; }
        if (c === q) return { value: out, end: j + 1 };
        if (c === '\n') return null;
        out += c; j++;
    }
    return null;
}

function findChineseNameProp(clean, _masked, start, end) {
    return findStrProp(clean, start, end, 'name', v => /[\u4e00-\u9fff]/.test(v));
}

// ============ V1.5.0：逐 ruleNNN 导出核对 121/124（纯函数，主流程与正反自证共用）============
// 旧版 ruleName(code) 只抓文件里第一个 name:，多导出文件第 2 条规则漏登 121/RULE_META 仍判绿（#329 根因）。
// 规则文件里每个顶层 ruleNNN 导出及其中文 name（只认含非 ASCII 中文字面的字面 name）。
export function parseRuleExports(code) {
    const { clean, masked } = lexForRegDecl(code);
    const out = [];
    const re = /\bexport\s+(?:const|let|var)\s+(rule\d+)\s*=\s*\{/g;
    let m;
    while ((m = re.exec(masked))) {
        const open = m.index + m[0].length - 1;
        let depth = 0, close = -1;
        for (let i = open; i < masked.length; i++) {
            if (masked[i] === '{') depth++;
            else if (masked[i] === '}' && --depth === 0) { close = i; break; }
        }
        if (close < 0) continue;
        out.push({ export: m[1], name: findChineseNameProp(clean, masked, open + 1, close) });
        re.lastIndex = close + 1;
    }
    return out;
}

export function parseRuleModuleRows(src) {
    const { clean, masked } = lexForRegDecl(src);
    const pair = readDeclPair(clean, masked, /const\s+RULE_MODULES\s*=/, '[', ']');
    const found = pair !== null;
    const rows = [];
    if (pair !== null) {
        const { cleanBlock, maskedBlock } = pair;
        // 在 masked 上定位对象花括号：字符串里的 `{}` 已被抹空，不会抢真行；回 clean 同偏移读字段值（单/双引号均可）
        for (const mm of maskedBlock.matchAll(/\{[^{}]*\}/g)) {
            const s = mm.index, e = s + mm[0].length;
            const local = readStrProp(cleanBlock, s, e, 'local');
            const fromRaw = readStrProp(cleanBlock, s, e, 'from');
            const exp = readStrProp(cleanBlock, s, e, 'export');
            const from = fromRaw && fromRaw.startsWith('./health-rules/')
                ? fromRaw.slice('./health-rules/'.length) : null;
            if (local && from && exp) rows.push({ local, from, export: exp });
        }
    }
    return { found, rows };
}

export function parseAllRulesRefs(src) {
    const { clean, masked } = lexForRegDecl(src);
    const block = readDeclBlock(clean, masked, /const\s+allRules\s*=/, '[', ']');
    if (block === null) return [];
    const withoutB = block.replace(/B\(\s*'[\w$]+'\s*\)/g, ' ');
    const idents = [...withoutB.matchAll(/\b(rule\d+|deathRights184|multiAttack188)\b/g)].map(x => x[0]);
    const viaB = [...block.matchAll(/B\(\s*'([\w$]+)'\s*\)/g)].map(x => x[1]);
    return idents.concat(viaB);
}

export function parseScanFilesPaths(src) {
    const { clean, masked } = lexForRegDecl(src);
    const block = readDeclBlock(clean, masked, /export\s+const\s+SCAN_FILES\s*=/, '[', ']');
    const paths = new Set();
    if (block === null) return paths;
    for (const mm of block.matchAll(/['"]([^'"]+)['"]/g)) paths.add(mm[1]);
    return paths;
}

export function selfCheckScanFilesParse() {
    const good = "export const SCAN_FILES = [\n    './health-rules/9001-a.js',\n    \"./health-rules/9002-b.js\"\n];";
    const ok = parseScanFilesPaths(good);
    if (!ok.has('./health-rules/9001-a.js') || !ok.has('./health-rules/9002-b.js') || ok.size !== 2) {
        throw new Error('SCAN_FILES 正样本解析异常: ' + JSON.stringify([...ok]));
    }
    const blockSample = "/* export const SCAN_FILES = ['./health-rules/9003-fake.js']; */\n"
        + "export const SCAN_FILES = ['./health-rules/9001-a.js'];";
    const r1 = parseScanFilesPaths(blockSample);
    if (r1.has('./health-rules/9003-fake.js') || r1.size !== 1 || !r1.has('./health-rules/9001-a.js')) {
        throw new Error('SCAN_FILES 块注释反例未拒: ' + JSON.stringify([...r1]));
    }
    const subSample = "// './health-rules/9004-line-comment.js'\n"
        + "export const SCAN_FILES = ['./health-rules/9001-a.js.bak'];\n";
    const r2 = parseScanFilesPaths(subSample);
    if (r2.has('./health-rules/9001-a.js') || r2.has('./health-rules/9004-line-comment.js') || !r2.has('./health-rules/9001-a.js.bak')) {
        throw new Error('SCAN_FILES 子串/行注释反例未拒: ' + JSON.stringify([...r2]));
    }
    const pseudoSample = "const note = \"export const SCAN_FILES = ['./health-rules/9197-fake.js'];\";\n"
        + "const tpl = `export const SCAN_FILES = ['./health-rules/9198-fake.js'];`;\n"
        + "export const SCAN_FILES = ['./health-rules/9001-a.js'];\n";
    const r3 = parseScanFilesPaths(pseudoSample);
    if (r3.size !== 1 || !r3.has('./health-rules/9001-a.js') || r3.has('./health-rules/9197-fake.js') || r3.has('./health-rules/9198-fake.js')) {
        throw new Error('SCAN_FILES 字符串伪声明反例未拒: ' + JSON.stringify([...r3]));
    }
    console.log('SCAN_FILES 精确解析自证: 1 正样本 PASS，块注释/行注释/子串/字符串伪声明 4 类反例全拒');
    return true;
}

// 在 masked 真代码结构上扫顶层对象属性键，回 clean 读键原文（单/双引号或合法标识符裸键）；
// 任意缩进/换行/尾逗号，字符串/正则/模板/注释里的伪键与嵌套键一律不收（#356）。
function extractTopLevelObjectKeys(clean, masked, start = 0, end = masked.length) {
    const keys = new Set();
    let depth = 0, expectKey = true;
    for (let i = start; i < end; i++) {
        const c = masked[i];
        if (c === '{' || c === '[' || c === '(') { depth++; continue; }
        if (c === '}' || c === ']' || c === ')') {
            if (depth === 0) break;
            depth--; continue;
        }
        if (c === ',' && depth === 0) { expectKey = true; continue; }
        if (c !== ':' || depth !== 0 || !expectKey) continue;
        let j = i - 1;
        while (j >= start && /\s/.test(clean[j])) j--;
        let key = null;
        const q = clean[j];
        if (q === "'" || q === '"' || q === '`') {
            let k = j - 1;
            while (k >= start) {
                if (clean[k] === q) {
                    let bs = 0, t = k - 1;
                    while (t >= start && clean[t] === '\\') { bs++; t--; }
                    if (bs % 2 === 0) break;
                }
                k--;
            }
            if (k >= start) {
                if (q === '`') key = clean.slice(k + 1, j);
                else {
                    const lit = readQuotedAt(clean, k);
                    if (lit && lit.end - 1 === j) key = lit.value;
                }
            }
        } else if (/[\w$]/.test(q || '')) {
            let k = j;
            while (k >= start && /[\w$]/.test(clean[k])) k--;
            if (/[A-Za-z_$]/.test(clean[k + 1] || '')) key = clean.slice(k + 1, j + 1);
        }
        if (key !== null) keys.add(key);
        expectKey = false;
    }
    return keys;
}

export function parseRuleMetaKeys(src) {
    const { clean, masked } = lexForRegDecl(src);
    const pair = readDeclPair(clean, masked, /export\s+const\s+RULE_META\s*=/, '{', '}');
    if (pair === null) return new Set();
    return extractTopLevelObjectKeys(pair.cleanBlock, pair.maskedBlock);
}

// V1.7.0 #335 正反自证：块注释/行注释里的假登记样例不得被 121/124 解析器当成真登记；字符串里的注释符必须原样保留。
export function selfCheckRuleCommentParse() {
    const fakeFrom = './' + 'health-rules/9197-fake.js';
    const good = [
        "const RULE_MODULES = [",
        "    { local: 'rule900', from: '" + fakeFrom + "', export: 'rule900' },",
        "];",
        "const allRules = [B('rule900')];",
        "export const RULE_META = {",
        "    '示例规则(回归)': { tag: 'x' },",
        "    '含/*非注释*/(回归)': { tag: 'x' },",
        "};",
    ].join('\n');
    const goodRows = parseRuleModuleRows(good);
    const goodRefs = parseAllRulesRefs(good);
    const goodKeys = parseRuleMetaKeys(good);
    if (!goodRows.found || goodRows.rows.length !== 1 || goodRows.rows[0].local !== 'rule900'
        || goodRows.rows[0].from !== '9197-fake.js' || goodRows.rows[0].export !== 'rule900') {
        throw new Error('规则登记解析正样本 RULE_MODULES 异常: ' + JSON.stringify(goodRows));
    }
    if (goodRefs.length !== 1 || goodRefs[0] !== 'rule900') {
        throw new Error('规则登记解析正样本 allRules 异常: ' + JSON.stringify(goodRefs));
    }
    if (goodKeys.size !== 2 || !goodKeys.has('示例规则(回归)') || !goodKeys.has('含/*非注释*/(回归)')) {
        throw new Error('规则登记解析正样本 RULE_META/字符串保留异常: ' + JSON.stringify([...goodKeys]));
    }
    const trap = [
        "/*",
        "const RULE_MODULES = [",
        "    { local: 'ruleFake', from: '" + fakeFrom + "', export: 'ruleFake' },",
        "];",
        "const allRules = [B('ruleFake')];",
        "export const RULE_META = {",
        "    '假规则(回归)': { tag: 'x' },",
        "};",
        "*/",
        "// const RULE_MODULES = [{ local: 'ruleLine', from: '" + fakeFrom + "', export: 'ruleLine' }];",
        "// const allRules = [B('ruleLine')];",
        "const RULE_MODULES = [",
        "    { local: 'rule900', from: '" + fakeFrom + "', export: 'rule900' },",
        "];",
        "const allRules = [B('rule900')];",
        "export const RULE_META = {",
        "    '示例规则(回归)': { tag: 'x' },",
        "};",
    ].join('\n');
    const trapRows = parseRuleModuleRows(trap);
    const trapRefs = parseAllRulesRefs(trap);
    const trapKeys = parseRuleMetaKeys(trap);
    if (trapRows.rows.length !== 1 || trapRows.rows[0].local !== 'rule900'
        || trapRows.rows.some(r => r.local === 'ruleFake' || r.local === 'ruleLine')) {
        throw new Error('块/行注释假冒 RULE_MODULES 反例未拒: ' + JSON.stringify(trapRows));
    }
    if (trapRefs.length !== 1 || trapRefs[0] !== 'rule900'
        || trapRefs.includes('ruleFake') || trapRefs.includes('ruleLine')) {
        throw new Error('块/行注释假冒 allRules 反例未拒: ' + JSON.stringify(trapRefs));
    }
    if (trapKeys.size !== 1 || !trapKeys.has('示例规则(回归)') || trapKeys.has('假规则(回归)')) {
        throw new Error('块注释假冒 RULE_META 反例未拒: ' + JSON.stringify([...trapKeys]));
    }
    const pseudoTrap = [
        "const note = `const RULE_MODULES = [",
        "    { local: 'ruleFake', from: '" + fakeFrom + "', export: 'ruleFake' },",
        "];",
        "const allRules = [B('ruleFake')];",
        "export const RULE_META = {",
        "    '假规则(回归)': { tag: 'x' },",
        "};`;",
        "const RULE_MODULES = [",
        "    { local: 'rule900', from: '" + fakeFrom + "', export: 'rule900' },",
        "];",
        "const allRules = [B('rule900')];",
        "export const RULE_META = {",
        "    '示例规则(回归)': { tag: 'x' },",
        "};",
    ].join('\n');
    const pseudoRows = parseRuleModuleRows(pseudoTrap);
    const pseudoRefs = parseAllRulesRefs(pseudoTrap);
    const pseudoKeys = parseRuleMetaKeys(pseudoTrap);
    if (!pseudoRows.found || pseudoRows.rows.length !== 1 || pseudoRows.rows[0].local !== 'rule900'
        || pseudoRows.rows.some(r => r.local === 'ruleFake')) {
        throw new Error('字符串伪 RULE_MODULES 反例未拒: ' + JSON.stringify(pseudoRows));
    }
    if (pseudoRefs.length !== 1 || pseudoRefs[0] !== 'rule900' || pseudoRefs.includes('ruleFake')) {
        throw new Error('字符串伪 allRules 反例未拒: ' + JSON.stringify(pseudoRefs));
    }
    if (pseudoKeys.size !== 1 || !pseudoKeys.has('示例规则(回归)') || pseudoKeys.has('假规则(回归)')) {
        throw new Error('字符串伪 RULE_META 反例未拒: ' + JSON.stringify([...pseudoKeys]));
    }
    console.log('规则登记解析自证: 1 正样本 PASS（字符串内注释符保留），块/行注释/字符串伪声明 6 类反例全拒');
    return true;
}

export function checkRuleExportReconcile({ ruleFiles, ruleCodes, monitorSrc, recipesSrc }) {
    const { rows } = parseRuleModuleRows(monitorSrc);
    const used = new Set(parseAllRulesRefs(monitorSrc));
    const metaKeys = parseRuleMetaKeys(recipesSrc);
    const miss121 = [], missArray = [], miss124 = [], noName = [], noExports = [];
    let exportCount = 0;
    for (const f of ruleFiles) {
        if (/-guard\.js$/.test(f)) continue;
        const exps = parseRuleExports(ruleCodes[f] || '');
        if (!exps.length) { noExports.push(f); continue; }
        for (const ex of exps) {
            exportCount++;
            const matches = rows.filter(r => r.from === f && r.export === ex.export);
            if (!matches.length) {
                miss121.push(`${f}#${ex.export}（121 RULE_MODULES 未登记该导出）`);
            } else if (!matches.some(r => used.has(r.local))) {
                missArray.push(`${f}#${ex.export}（121 allRules 未引用 local ${matches.map(r => r.local).join('/')}）`);
            }
            if (!ex.name) noName.push(`${f}#${ex.export}（对象内取不到中文 name）`);
            else if (!metaKeys.has(ex.name)) miss124.push(`${f}#${ex.export}（规则名「${ex.name}」未在 124 登记）`);
        }
    }
    return { miss121, missArray, miss124, noName, noExports, exportCount };
}

// 正反自证：多导出文件的第 2 条规则在 121 表 / allRules / 124 任一处缺失都必须报红。
export function selfCheckRuleExportReconcile() {
    const demoCode = "export const rule900 = {\n    group: 'x', name: '示例规则一(回归)', test() { return 'skip'; }\n};\n"
        + "export const rule901 = {\n    group: 'x', name: '示例规则二(回归)', test() { return 'skip'; }\n};";
    const demoFrom = './' + 'health-rules/9198-demo.js';
    const base = {
        ruleFiles: ['9198-demo.js'],
        ruleCodes: { '9198-demo.js': demoCode },
        monitorSrc: "const RULE_MODULES = [\n"
            + "    { local: 'rule900', from: '" + demoFrom + "', export: 'rule900' },\n"
            + "    { local: 'rule901', from: '" + demoFrom + "', export: 'rule901' },\n"
            + "];\nconst allRules = [B('rule900'), B('rule901')];",
        recipesSrc: "export const RULE_META = {\n    '示例规则一(回归)': { tag: 'x' },\n    '示例规则二(回归)': { tag: 'x' },\n};",
    };
    const ok = checkRuleExportReconcile(base);
    const okBad = ok.miss121.length || ok.missArray.length || ok.miss124.length || ok.noName.length || ok.noExports.length;
    if (okBad || ok.exportCount !== 2) throw new Error('逐导出正样本异常: ' + JSON.stringify(ok));
    const pseudoCode = "const note = `export const rule999 = {\n    name: '伪规则(回归)',\n};`;\n" + demoCode;
    const pseudoExps = parseRuleExports(pseudoCode);
    if (pseudoExps.length !== 2 || pseudoExps.some(x => x.export === 'rule999' || x.name === '伪规则(回归)')
        || pseudoExps[0].name !== '示例规则一(回归)' || pseudoExps[1].name !== '示例规则二(回归)') {
        throw new Error('字符串伪 rule 导出未拒或真导出解析异常: ' + JSON.stringify(pseudoExps));
    }
    const bad = [
        ['漏 121 次级导出', { monitorSrc: base.monitorSrc.replace(/[^\n]*export: 'rule901'[^\n]*\n/, '') }, 'miss121', 'rule901'],
        ['121 次级导出未进 allRules', { monitorSrc: base.monitorSrc.replace(", B('rule901')", '') }, 'missArray', 'rule901'],
        ['漏 124 次级导出规则名', { recipesSrc: "export const RULE_META = {\n    '示例规则一(回归)': { tag: 'x' },\n    '占位(回归)': { tag: 'x' },\n};" }, 'miss124', '示例规则二(回归)'],
    ];
    for (const [label, patch, kind, token] of bad) {
        const r = checkRuleExportReconcile({ ...base, ...patch });
        if (!r[kind].some(x => x.includes(token))) throw new Error(`逐导出反例未红（${label}）: ` + JSON.stringify(r));
    }
    console.log(`逐导出规则自证: 1 正样本 PASS（多导出 2 规则），${bad.length} 反例全红`);
    return true;
}

// #354 自证：121 表行字段与规则 name 支持单/双引号与任意空白，字符串内伪字段/伪 name 一律不误收。
export function selfCheckRuleDoubleQuotes() {
    const from = './' + 'health-rules/9198-demo.js';
    const dq = 'const RULE_MODULES = [\n'
        + '  { "local": "rule900",\t"from": "' + from + '",\n    "export" : "rule900" },\n'
        + "  { local: 'rule901', from: '" + from + "', export: 'rule901' }\n];";
    const r = parseRuleModuleRows(dq);
    if (!r.found || r.rows.length !== 2) throw new Error('双引号/Tab 正样本解析异常: ' + JSON.stringify(r));
    if (r.rows[0].local !== 'rule900' || r.rows[0].from !== '9198-demo.js' || r.rows[0].export !== 'rule900'
        || r.rows[1].local !== 'rule901') {
        throw new Error('双引号行字段取值异常: ' + JSON.stringify(r.rows));
    }
    const ruleCode = 'export const rule900 = {\n\t"group": "x",\n  "name" : "示例规则一(回归)",\n};\n'
        + "export const rule901 = { group: 'x', name: '示例规则二(回归)' };";
    const exps = parseRuleExports(ruleCode);
    if (exps.length !== 2 || exps[0].name !== '示例规则一(回归)' || exps[1].name !== '示例规则二(回归)') {
        throw new Error('双引号规则 name 正样本异常: ' + JSON.stringify(exps));
    }
    // 字符串伪字段：模块表里的字符串与规则文件里的模板字符串都不算真登记
    const pseudoRows = 'const RULE_MODULES = [\n'
        + '  "{\\"local\\": \\"rule999\\", \\"from\\": \\"' + from + '\\", \\"export\\": \\"rule999\\"}",\n'
        + '  { local: "rule900", from: "' + from + '", export: "rule900" }\n];';
    const pr = parseRuleModuleRows(pseudoRows);
    if (pr.rows.length !== 1 || pr.rows[0].local !== 'rule900') {
        throw new Error('字符串伪行字段未拒: ' + JSON.stringify(pr.rows));
    }
    const pseudoName = 'const note = `export const rule999 = { "name": "伪规则(回归)" };`;\n' + ruleCode;
    const pexps = parseRuleExports(pseudoName);
    if (pexps.length !== 2 || pexps.some(x => x.export === 'rule999' || x.name === '伪规则(回归)')) {
        throw new Error('字符串伪 name 未拒: ' + JSON.stringify(pexps));
    }
    console.log('双引号字段自证: 2 正样本（双引号/Tab/任意空白 + 混合引号）PASS，2 反例（字符串伪行字段/伪 name）全拒');
    return true;
}

// #356 自证：RULE_META 顶层键支持任意缩进/单双引号/合法标识符裸键；字符串/正则/注释伪键与嵌套键全拒。
export function selfCheckRuleMetaKeys() {
    const good = [
        'export const RULE_META = {',
        "\t'示例规则一(回归)': { tag: 'x', nested: { fakeKey: 1 } },",
        '  "示例规则二(回归)": { tag: "y" },',
        '        ruleKeyBare: { tag: \'z\' },',
        "",
        '    `模板里的伪键: 1`: { tag: 0 },',
        '};',
    ].join('\n');
    const ok = parseRuleMetaKeys(good);
    if (ok.size !== 4 || !ok.has('示例规则一(回归)') || !ok.has('示例规则二(回归)')
        || !ok.has('ruleKeyBare') || !ok.has('模板里的伪键: 1')
        || ok.has('fakeKey') || ok.has('tag')) {
        throw new Error('RULE_META 顶层键正样本解析异常: ' + JSON.stringify([...ok]));
    }
    const bad = [
        '/* export const RULE_META = { "块注释伪键(回归)": { tag: 1 } }; */',
        'const note = "export const RULE_META = { 字符串伪键(回归): { tag: 1 } };";',
        'const re = /["\']伪键(回归)["\']\\s*:/;',
        'export const RULE_META = {',
        "    '真规则(回归)': { tag: 'x', note: '前缀 伪字段(回归): 1' },",
        '    // 行注释伪键(回归): { tag: 1 },',
        '    123: { tag: 1 },',
        '};',
    ].join('\n');
    const r = parseRuleMetaKeys(bad);
    if (r.size !== 1 || !r.has('真规则(回归)')) {
        throw new Error('RULE_META 伪键/嵌套键/坏键反例未拒: ' + JSON.stringify([...r]));
    }
    console.log('RULE_META 顶层键自证: 1 正样本（2/4 空格/Tab/单双引号/裸键/尾逗号）PASS，块注释/字符串/正则/行注释/嵌套键/坏键 6 类反例全拒');
    return true;
}

// #359 新方法：登记解析「格式不变性」对拍 —— 不改判据，只钉死「语义等价的 JS 写法必须解析出同一结果」。
// 逐点补引号/缩进/裸键连修多轮；这道对拍让今后任何合法写法变体（及混入的字符串伪声明）都逃不过回归。
export function selfCheckFormatInvariance() {
    const from = './' + 'health-rules/9198-demo.js';
    const groups = [
        {
            label: '121 RULE_MODULES',
            parse: (s) => JSON.stringify(parseRuleModuleRows(s).rows),
            variants: [
                `const RULE_MODULES = [\n    { local: 'rule900', from: '${from}', export: 'rule900' },\n    { local: 'rule901', from: '${from}', export: 'rule901' },\n];`,
                `const RULE_MODULES = [\n  { "local": "rule900",\t"from": "${from}",\n    "export" : "rule900" },\n  { 'local': 'rule901', 'from': '${from}', 'export': 'rule901' },\n];`,
                `const RULE_MODULES = [\n\t// 真登记行\n\t{ local: 'rule900', from: '${from}', export: 'rule900' },\n\t/* 真登记行 */ { local: 'rule901', from: '${from}', export: 'rule901' },\n];`,
                `const RULE_MODULES = [ { local : "rule900" , from : '${from}' , export : "rule900" }, { local:'rule901', from:"${from}", export:'rule901' } ]`,
            ],
            pseudo: `const note = "const RULE_MODULES = [{ local: 'rule999', from: '${from}', export: 'rule999' }];";\n`,
        },
        {
            label: '121 allRules',
            parse: (s) => JSON.stringify(parseAllRulesRefs(s)),
            variants: [
                "const allRules = [B('rule900'), B('rule901')];",
                'const allRules = [\n  B("rule900"),\n  B( \'rule901\' ),\n];',
                "const allRules = [\n\tB('rule900'), // 真引用\n\t/* 真引用 */ B('rule901'),\n];",
                "const allRules = [B('rule900'), B('rule901'),]",
            ],
            pseudo: "const note = `const allRules = [B('rule999')];`;\n",
        },
        {
            label: '124 RULE_META',
            parse: (s) => JSON.stringify([...parseRuleMetaKeys(s)].sort()),
            variants: [
                "export const RULE_META = {\n    '示例规则一(回归)': { tag: 'x' },\n    '示例规则二(回归)': { tag: 'y' },\n};",
                'export const RULE_META = {\n  "示例规则一(回归)": { tag: "x" },\n  "示例规则二(回归)": { tag: "y" },\n};',
                "export const RULE_META = {\n\t'示例规则一(回归)': { tag: 'x' }, // 尾注\n\t/* 真键 */ \"示例规则二(回归)\" : { tag: 'y' },\n};",
                "export const RULE_META = { '示例规则一(回归)': { tag: 1 }, \"示例规则二(回归)\": { tag: 2 } }",
            ],
            pseudo: "const note = 'export const RULE_META = { 伪规则(回归): { tag: 1 } };';\n",
        },
        {
            label: '123 SCAN_FILES',
            parse: (s) => JSON.stringify([...parseScanFilesPaths(s)].sort()),
            variants: [
                "export const SCAN_FILES = [\n    './health-rules/9001-a.js',\n    './health-rules/9002-b.js',\n];",
                'export const SCAN_FILES = [\n  "./health-rules/9001-a.js",\n  "./health-rules/9002-b.js",\n];',
                "export const SCAN_FILES = [\n\t'./health-rules/9001-a.js', // 真路径\n\t/* 真路径 */ './health-rules/9002-b.js',\n];",
                "export const SCAN_FILES = ['./health-rules/9001-a.js', \"./health-rules/9002-b.js\",]",
            ],
            pseudo: "const note = \"export const SCAN_FILES = ['./health-rules/9199-fake.js'];\";\n",
        },
        {
            label: '规则文件 name 导出',
            parse: (s) => JSON.stringify(parseRuleExports(s)),
            variants: [
                "export const rule900 = {\n    group: 'x', name: '示例规则一(回归)', test() { return 'skip'; }\n};\nexport const rule901 = {\n    group: 'x', name: '示例规则二(回归)', test() { return 'skip'; }\n};",
                'export const rule900 = {\n  "group": "x",\n  "name" : "示例规则一(回归)",\n  test() { return "skip"; }\n};\nexport const rule901 = {\n  "group": "x",\n  "name" : "示例规则二(回归)",\n  test() { return "skip"; }\n};',
                "export const rule900 = { group: 'x', /* 真名 */ name: '示例规则一(回归)' };\nexport const rule901 = { group: 'x', name: '示例规则二(回归)' };",
            ],
            pseudo: 'const note = `export const rule999 = { "name": "伪规则(回归)" };`;\n',
        },
    ];
    let assertions = 0;
    for (const g of groups) {
        const want = g.parse(g.variants[0]);
        if (want === '[]' || want === '{}') throw new Error(`格式不变性基准空跑（${g.label}）`);
        for (let i = 1; i < g.variants.length; i++) {
            assertions++;
            const got = g.parse(g.variants[i]);
            if (got !== want) throw new Error(`格式不变性失败（${g.label} 变体 ${i}）：期望 ${want}，实得 ${got}`);
        }
        assertions++;
        const withPseudo = g.parse(g.pseudo + g.variants[1]);
        if (withPseudo !== want) throw new Error(`格式不变性伪声明污染（${g.label}）：期望 ${want}，实得 ${withPseudo}`);
    }
    console.log(`登记解析格式不变性对拍: ${groups.length} 组 / ${assertions} 路 PASS（语义等价写法同结果，字符串伪声明零影响）`);
    return true;
}

async function main() {
    selfCheckRuleExportReconcile();
    selfCheckRuleDoubleQuotes();
    selfCheckRuleMetaKeys();
    selfCheckFormatInvariance();
    selfCheckRuleCommentParse();
    selfCheckScanFilesParse();
    const all = await readdir(new URL('./health-rules/', import.meta.url));
    const ruleFiles = all.filter(f => f.endsWith('.js')).sort();
    const ruleCodes = {};
    for (const f of ruleFiles) ruleCodes[f] = await read('./health-rules/' + f);

    // ⚠ 必须先剥行注释再匹配：负向测试实测 —— 把 import 整行注释掉后，旧版依旧认为"已登记"
    //   （注释里的 './health-rules/xxx.js' 与 import 正则都能被匹配到），等于检查器对注释视而不见。
    //   与第 24 轮修 123static-scan「不剥注释致误报」同源，只是这里方向相反：它是误报，这里是假绿。
    const stripLineComments = (s) => s.replace(/^\s*\/\/.*$/gm, m => ' '.repeat(m.length));
    const t121 = stripLineComments(await read('./9002health-monitor.js'));
    const t123 = stripLineComments(await read('./9004static-scan.js'));
    const t124 = stripLineComments(await read('./9005rule-recipes.js'));
    // 只读：tools/ 按官方协议不改，这里仅核对
    const t106 = await read('../tools/8007-ai-pack-config.js');

    const scanPaths = parseScanFilesPaths(t123);
    const exportRecon = checkRuleExportReconcile({ ruleFiles, ruleCodes, monitorSrc: t121, recipesSrc: t124 });
    const miss121 = exportRecon.miss121, missArray = exportRecon.missArray, miss124 = exportRecon.miss124;
    const noName = exportRecon.noName, noExports = exportRecon.noExports;
    const miss123 = [], miss106 = [];
    // 静态守卫（*-guard.js）：独立 Node 脚本，导出 scanXxx() 由 CI/手动跑，不是回放规则（无 test()、无中文 name）。
    //   只要求 123 SCAN_FILES 登记（语法/import 覆盖），不要求 121/124 回放登记。
    const isStaticGuard = (f) => /-guard\.js$/.test(f);
    for (const f of ruleFiles) {
        if (!scanPaths.has('./health-rules/' + f)) miss123.push(f);
        if (isStaticGuard(f)) continue;
        if (!t106.includes('health-rules/' + f)) miss106.push(f);
    }

    // 打包清单里的重复项（tools/106 现确有 121/122 各登记两次）
    const entries = [...t106.matchAll(/'([^']*tests\/[^']+)'/g)].map(m => m[1]);
    const seen = new Set(), dup106 = [];
    for (const e of entries) {
        if (seen.has(e)) dup106.push(e);
        seen.add(e);
    }
    // runner / 基线类文件是否被打包清单收进去（同样只报不改）
    const runners = [
        'tests/9001test-runner.html', 'tests/9021-baseline.js', 'tests/baselines/baseline-v1.json',
        'tests/rules-replay.mjs', 'tests/smoke-headless.mjs', 'tests/registration-check.mjs',
        'tests/coverage-report.mjs'
    ];
    const missRunner = runners.filter(r => !t106.includes(r));

    // ============ 第 50 轮新增：121 内部「import ↔ allRules 数组」一致性 ============
    // 只 import 不进数组 = 浏览器侧该规则从不执行；只进数组不 import = 直接 ReferenceError。
    // 两者都不会被旧版检查发现，故各自单列为一类硬失败。
    // 解析 121 规则 import 的**本地绑定名**（allRules 引用的就是本地名）。
    // 必须支持别名 `import { rule156 as rule103 }`：旧正则要求 `(rule\d+)\s*}` 紧邻花括号，
    // 别名项隔着 ` as ` 整条漏匹配 ⇒ rule103 被误判「数组引用未 import」假红（V1.2.0，2026-10-08）。
    const imported = [];
    for (const im of t121.matchAll(/import\s*\{([^}]*)\}\s*from\s*'\.\/health-rules\//g)) {
        for (const part of im[1].split(',')) {
            const mm = part.match(/(rule\d+)(?:\s+as\s+(rule\d+))?/);
            if (mm) imported.push(mm[2] || mm[1]); // 有别名取本地绑定名，否则取原名
        }
    }
    // V1.4.0（第 196 轮）：121 的规则装载改为 `const RULE_MODULES = [{ local, from, export }]` 表驱动
    //   动态 import，静态 import 已全部移除。若只认静态 import，这里会把 123 条全判成「数组引用未 import」，
    //   属于**守门人跟不上被守对象的合法重构**（守卫变噪音），也会掩盖真正的漏登记。
    //   新口径三处对齐：① 表条目 = import（local 名）；② 数组 = B('local')；③ 两边互为补集。
    //   注意：表里登记了但数组没写 = 浏览器侧从不执行；数组写了但表里没有 = B() 会抛「缺登记」。
    const tableLocals = parseRuleModuleRows(t121).rows.map(r => r.local);
    const importedUnion = [...new Set(imported.concat(tableLocals))];
    // 兼容两种写法：直接标识符（旧）与 B('rule70')（第 196 轮起）。
    // ⚠ parseAllRulesRefs 不去重：重复登记必须能被 dupArray 抓到（第一版这里用了 Set，把「同一规则写两遍」这条守卫
    //   改瞎了，反向自证当场发现）。去重只用于集合比较，见下方 inArrayUniq。
    const inArray = parseAllRulesRefs(t121);
    const inArrayUniq = [...new Set(inArray)];
    // 表驱动时 B('x') 每处都会出现一次，去重后再判重复登记；重复的本质是同一规则在数组里写两遍
    const dangling = importedUnion.filter(r => !inArrayUniq.includes(r));   // import 了但不执行
    const orphan = inArrayUniq.filter(r => !importedUnion.includes(r));     // 执行了但没 import（会崩）
    const dupArray = inArray.filter((r, i) => inArray.indexOf(r) !== i);

    // ============ V1.3.0：modules/26 拆分结构对账（源码级静态，非运行时）============
    const modDir = new URL('../modules/', import.meta.url);
    const modFiles = (await readdir(modDir)).filter(f => /^3\d{2}-elite-sixsects-.+\.js$/.test(f)).sort();
    const compSources = {};
    for (const f of modFiles) compSources[f] = stripLineComments(await readFile(new URL(f, modDir), 'utf8'));
    // 第38轮：入口同时取 308（六大派 named import）+ 301（统一装配 side-effect import）两份源码合并对账——
    //   单看 308 会把挂在 301 的 342 误判死文件；单看 301 又会把 308 里 named 引用的组件误判死导出。
    const entry26 = stripLineComments(await read('../modules/308-elite-sixsects.js')) + '\n' + stripLineComments(await read('../modules/301-reg-mechanics.js'));
    const sixProblems = checkSixsectsStructure(entry26, compSources);

    const hard = [];
    if (miss121.length) hard.push(['9002health-monitor.js RULE_MODULES 未登记规则导出', miss121]);
    if (missArray.length) hard.push(['121 RULE_MODULES 已登记但 allRules 未引用', missArray]);
    if (dangling.length) hard.push(['121 内 import 了但未进 allRules 数组（浏览器侧从不执行）', dangling]);
    if (orphan.length) hard.push(['allRules 数组引用了未 import 的规则（运行时必报未定义）', orphan]);
    if (dupArray.length) hard.push(['allRules 数组内同一规则被登记多次', [...new Set(dupArray)]]);
    if (miss123.length) hard.push(['9004static-scan.js SCAN_FILES 未登记', miss123]);
    if (miss124.length) hard.push(['9005rule-recipes.js RULE_META 未登记', miss124]);
    if (noName.length) hard.push(['规则文件取不到中文 name（无法核 124）', noName]);
    if (noExports.length) hard.push(['规则文件未解析出 ruleNNN 导出（解析失配？）', noExports]);
    if (sixProblems.length) hard.push(['modules/301 拆分结构对账失败（死文件/断裂/死导出/漏 import/漏导出）', sixProblems]);

    console.log(`登记一致性：health-rules ${ruleFiles.length} 个文件 / 规则导出 ${exportRecon.exportCount} 条 · 打包清单含 tests 条目 ${entries.length} 条 · modules/301 入口 + ${modFiles.length} 个组件文件`);
    if (hard.length) {
        console.log(`\n[硬失败] tests/ 侧登记缺失（体检侧自修，共 ${hard.length} 类）：`);
        for (const [why, list] of hard) {
            console.log('  ✗ ' + why + '（' + list.length + '）');
            for (const x of list) console.log('      - ' + x);
        }
    } else {
        console.log(`✅ 121 / 123 / 124 三处登记齐全（逐 ruleNNN 导出核对 ${exportRecon.exportCount} 条 + 121 内 import↔allRules 数组一致：${inArray.length} 条规则进执行数组）· modules/301 拆分结构一致（入口 + ${modFiles.length} 组件，死文件/断裂/死导出/漏 import/漏导出 均无）`);
    }

    // 106 是给网页端 DeepSeek 的复制包清单，有意不全（见头部 V1.1.1 说明）：
    // 新规则/runner 未纳入、或个别条目重复，均为预期内，不核对、不报待办、不要补登。
    const diff106 = miss106.length + missRunner.length + new Set(dup106).size;
    if (diff106 > 0) {
        console.log(`ℹ tools/806 复制包清单与 tests/ 现有 ${diff106} 处差异（新规则/runner 未纳入或重复）——复制包有意不全，属预期内，不核对`);
    }
    if (hard.length) process.exit(1);
}

// CLI 入口守卫：被牙齿探针 import 时只取 checkSixsectsStructure 纯函数，不跑 main（V1.3.0，与 contract-consistency 同口径）
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch(e => { console.error('[registration-check] 失败：', e); process.exit(1); });
}
