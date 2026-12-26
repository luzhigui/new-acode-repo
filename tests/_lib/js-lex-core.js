// tests/_lib/js-lex-core.js | V1.0.0 | 2026-12-23 看板 #372/#367
// 干什么：给「靠正则扫 JS 源码做静态判据」的体检脚本提供**唯一一份**纯词法扫描内核（masked / clean / owners 三视图）。
// 为什么单拆：公共件 js-lex-mask.mjs 顶层 import node:fs / node:fs/promises / node:url / node:path（仅供 census / --why 读盘），
//   浏览器双用模块 tests/9004static-scan.js（经 tests/9180static-entry.js 在 9001test-runner.html 加载）不能 import 带 node:* 的 .mjs；
//   把纯函数内核放本件（.js、零 node 依赖、无 IO），Node 公共件与浏览器 9004 同源引用同一份实现（#367 收口，第 151 轮挂账口径不变）。
// 口径（与 js-lex-mask.mjs V1.4.0 一致，仅修假绿）：
//   masked：注释 / 字符串 / 模板（含 ${} 插值内全部）/ 正则字面量逐字符换空格，保留 \n 与 \r；普通代码原样（普通除法不误判）。
//   clean ：只把注释换空格（保 \n，\r 不保，与 9004 V1.9.5 stripComments 逐字一致）；字符串 / 模板 / 正则 / 代码原样。
//   owners：逐字符归属 C 真代码 / S 字符串·模板（含插值内）/ R 正则 / M 注释（与 maskLexicalWithOwner 逐字一致）。
//   三视图全部等长、保换行；模板串用显式上下文栈（template 帧 + 带 brace 深度 / inTemplateExpr 的 code 帧）：
//   嵌套反引号 `` `a ${ `b's` } c` `` 不再提前闭合外层，#371/#372 的假绿（吞后续真代码）与假红（内层文本漏进 masked）一并修掉；
//   ${} 内部 masked 仍按字符串段全掩、owners=S、clean 保原文，不改任何调用方判定面。
// 导出：CORE_VER / OWNER_LABEL / lexScanCore(src, { withOwner, withClean }) / maskLexicalCore / maskLexicalWithOwnerCore /
//   lexCleanCore / selfCheckCore（自证：node tests/_lib/js-lex-core.js）
// V1.0.1 | 2026-12-26 看板 #450：新增 scanTopLevelArrayBlock(source, declName) 符号锚定顶层数组块抽取（保长度词法掩码 + 括号配平，抗注释/字符串伪登记与行号空白变动），自证 39→44
// V1.0.2 | 2026-12-26 看板 #453：新增 locateExportDeclBlock(source, declName) 按导出符号定位声明块（对象/数组/函数/类，兼容 Object.freeze 包裹；行号无关、抗注释/字符串伪登记与嵌套块），自证 44→52
export const VER = 'tests/_lib/js-lex-core.js V1.0.2';
export const CORE_VER = VER;
export const OWNER_LABEL = { C: '真代码', S: '字符串/模板', R: '正则字面量', M: '注释' };

const REGEX_PUNCT = '(,=:[!&|?{};+-*%^<>~';
const REGEX_KEYWORDS = new Set([
    'return', 'throw', 'case', 'delete', 'void', 'typeof', 'new', 'in', 'of',
    'instanceof', 'yield', 'await', 'else', 'do',
]);

const keepNL = (ch) => (ch === '\n' || ch === '\r') ? ch : ' ';

// 保长度词法扫描内核：返回 { masked, owners?, clean? }（等长、保 \n，\r 见上）。
// 状态机同 tests/9004static-scan.js V1.9.5 的 lexImportSource（#371 模板栈），并入 C/S/R/M 归属与 clean 视图。
export function lexScanCore(src, opts = {}) {
    const s = String(src ?? '');
    const withOwner = !!opts.withOwner;
    const withClean = !!opts.withClean;
    const mArr = [];
    const cArr = withClean ? [] : null;
    const owners = withOwner ? [] : null;
    const write = (ch, maskedCh, owner) => {
        mArr.push(maskedCh);
        if (cArr) cArr.push(ch);
        if (owners) owners.push(owner);
    };

    let prevSig = '', prevPrevSig = '', lastWord = '', inWord = false, wordDot = false;
    const regexAllowed = () => {
        if (!prevSig) return true;
        if (prevSig === '>' && prevPrevSig === '=') return true;
        if (lastWord && !wordDot && REGEX_KEYWORDS.has(lastWord)) return true;
        return REGEX_PUNCT.includes(prevSig);
    };
    const resetValue = () => { prevSig = 'x'; prevPrevSig = ''; lastWord = ''; inWord = false; wordDot = false; };
    const putChar = (c) => {
        if (/\s/.test(c)) { inWord = false; return; }
        if (/[A-Za-z0-9_$]/.test(c)) {
            if (!inWord) { wordDot = prevSig === '.'; lastWord = c; inWord = true; }
            else lastWord += c;
            prevPrevSig = prevSig; prevSig = c;
        } else {
            lastWord = ''; inWord = false; wordDot = false;
            prevPrevSig = prevSig; prevSig = c;
        }
    };

    // 上下文栈：code 帧（brace = 插值内嵌套花括号深度；inTemplateExpr = 该 code 帧属于模板 ${}，整段按字符串段归属 S、masked 全掩）
    //   与 template 帧（模板原文段）交替；遇嵌套反引号压 template，遇 ${ 压 inTemplateExpr code，遇匹配 } 弹回 template。
    const stack = [{ kind: 'code', brace: 0, inTemplateExpr: false }];
    let inExpr = false;
    const wp = (ch, maskedCh, owner) => {
        if (inExpr) { write(ch, keepNL(ch), 'S'); return; }
        write(ch, maskedCh, owner);
    };
    // 注释字符：clean 抹空格（保 \n，\r 不保，同 9004 V1.9.5）；masked 保 \r\n（公共口径）；${} 插值内 owner S、masked 全掩
    const wc = (ch) => {
        if (inExpr) { write(ch === '\n' ? '\n' : ' ', keepNL(ch), 'S'); return; }
        write(ch === '\n' ? '\n' : ' ', keepNL(ch), 'M');
    };
    let i = 0;
    while (i < s.length) {
        const top = stack[stack.length - 1];
        const c = s[i], next = i + 1 < s.length ? s[i + 1] : '';

        if (top.kind === 'template') {
            if (c === '\\') {
                write(c, ' ', 'S'); i++;
                if (i < s.length) { write(s[i], keepNL(s[i]), 'S'); i++; }
                continue;
            }
            if (c === '`') {
                write(c, ' ', 'S'); i++;
                stack.pop(); resetValue();
                continue;
            }
            if (c === '$' && next === '{') {
                write('$', ' ', 'S'); write('{', ' ', 'S'); i += 2;
                stack.push({ kind: 'code', brace: 0, inTemplateExpr: true });
                prevSig = '('; prevPrevSig = ''; lastWord = ''; inWord = false; wordDot = false;
                continue;
            }
            write(c, keepNL(c), 'S'); i++;
            continue;
        }

        inExpr = top.inTemplateExpr;

        if (c === '"' || c === "'") {
            const q = c;
            wp(c, ' ', 'S'); i++;
            while (i < s.length) {
                const d = s[i];
                if (d === '\\') {
                    wp(d, ' ', 'S'); i++;
                    if (i < s.length) { wp(s[i], keepNL(s[i]), 'S'); i++; }
                    continue;
                }
                wp(d, keepNL(d), 'S'); i++;
                if (d === q) break;
            }
            resetValue();
            continue;
        }
        if (c === '`') {
            wp('`', ' ', 'S'); i++;
            stack.push({ kind: 'template' });
            continue;
        }
        if (c === '/' && next === '/') {
            wc('/'); wc('/'); i += 2;
            while (i < s.length && s[i] !== '\n') { wc(s[i]); i++; }
            continue;
        }
        if (c === '/' && next === '*') {
            wc('/'); wc('*'); i += 2;
            while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) { wc(s[i]); i++; }
            if (i < s.length) { wc('*'); wc('/'); i += 2; }
            continue;
        }
        if (c === '/' && regexAllowed()) {
            let j = i + 1, inClass = false, closed = -1;
            while (j < s.length) {
                const ch = s[j];
                if (ch === '\\' && j + 1 < s.length) { j += 2; continue; }
                if (ch === '\n' || ch === '\r') break;
                if (ch === '[') inClass = true;
                else if (ch === ']') inClass = false;
                else if (ch === '/' && !inClass) { closed = j; break; }
                j++;
            }
            if (closed !== -1) {
                for (let k = i; k <= closed; k++) wp(s[k], keepNL(s[k]), 'R');
                let k = closed + 1;
                while (k < s.length && /[A-Za-z]/.test(s[k])) { wp(s[k], ' ', 'R'); k++; }
                i = k;
                resetValue();
                continue;
            }
        }
        if (c === '{') top.brace++;
        else if (c === '}') {
            if (top.inTemplateExpr && top.brace === 0) {
                wp('}', ' ', 'S'); i++;
                stack.pop(); resetValue();
                continue;
            }
            if (top.brace > 0) top.brace--;
        }
        wp(c, c, 'C');
        putChar(c);
        i++;
    }
    const out = { masked: mArr.join('') };
    if (owners) out.owners = owners;
    if (cArr) out.clean = cArr.join('');
    return out;
}

export function maskLexicalCore(src) {
    return lexScanCore(src).masked;
}

export function maskLexicalWithOwnerCore(src) {
    const r = lexScanCore(src, { withOwner: true });
    return { mask: r.masked, owners: r.owners };
}

export function lexCleanCore(src) {
    return lexScanCore(src, { withClean: true }).clean;
}

// #450：按导出/声明符号名定位顶层数组声明块（行号/空白/注释无关，括号配平、抗伪登记）。
// 返回数组体源码（剥注释、保字符串/正则，与旧 stripComments 取样面一致）；找不到或括号不闭合返回 null。
export function scanTopLevelArrayBlock(source, declName) {
    const raw = String(source || '');
    const clean = lexCleanCore(raw);
    const masked = maskLexicalCore(raw);
    const name = String(declName || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (!name) return null;
    const re = new RegExp('\\b(?:export\\s+)?const\\s+' + name + '\\s*=\\s*\\[', 'g');
    let m;
    while ((m = re.exec(masked))) {
        let depth = 0;
        for (const ch of masked.slice(0, m.index)) {
            if (ch === '{') depth++; else if (ch === '}') depth--;
        }
        if (depth !== 0) continue;
        const open = masked.indexOf('[', m.index + m[0].length - 1);
        let d = 0, close = -1;
        for (let i = open; i < masked.length; i++) {
            if (masked[i] === '[') d++;
            else if (masked[i] === ']') { d--; if (d === 0) { close = i; break; } }
        }
        if (close < 0) return null;
        return clean.slice(open + 1, close);
    }
    return null;
}

// #453：按导出符号定位声明块（行号/空白/注释无关，抗注释或字符串里的伪 export 与嵌套块）。
// 支持 export const/let/var NAME = ... { ... } / [ ... ]（含 Object.freeze(...) 包裹）、export function/class NAME ... { ... }。
// 返回 { start, end, kind: 'object'|'array', text: 含首尾括号, inner: 括号内原文 }；找不到/括号不闭合返回 null。
export function locateExportDeclBlock(source, declName) {
    const raw = String(source ?? '');
    const name = String(declName || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (!name) return null;
    const { clean, masked } = lexScanCore(raw, { withClean: true });
    const re = new RegExp('\\bexport\\s+(?:(?:const|let|var)\\s+' + name + '\\s*=|(?:(?:async\\s+)?function|class)\\s+' + name + '\\b)', 'g');
    let m;
    while ((m = re.exec(masked))) {
        let depth = 0;
        for (let k = 0; k < m.index; k++) {
            if (masked[k] === '{') depth++;
            else if (masked[k] === '}') depth--;
        }
        if (depth !== 0) continue;
        const isVar = /^(?:export\s+)?(?:const|let|var)\b/.test(m[0]);
        let open = -1;
        for (let k = m.index + m[0].length; k < masked.length; k++) {
            const ch = masked[k];
            if (ch === ';') break;
            if (ch === '{' || ch === '[') { open = k; break; }
            if (!isVar && ch === '=') break;
        }
        if (open < 0) return null;
        const openCh = masked[open], closeCh = openCh === '{' ? '}' : ']';
        let d = 0, close = -1;
        for (let k = open; k < masked.length; k++) {
            if (masked[k] === openCh) d++;
            else if (masked[k] === closeCh) { d--; if (d === 0) { close = k; break; } }
        }
        if (close < 0) return null;
        return {
            start: open,
            end: close + 1,
            kind: openCh === '{' ? 'object' : 'array',
            text: clean.slice(open, close + 1),
            inner: clean.slice(open + 1, close),
        };
    }
    return null;
}

// 内核自证：与 js-lex-mask / 9004 同款口径 + 嵌套模板正反自证（node tests/_lib/js-lex-core.js 直接可跑）。
export function selfCheckCore() {
    const fails = [];
    let total = 0;
    const eq = (label, got, want) => {
        total++;
        if (got !== want) fails.push(`${label}: 期望 ${JSON.stringify(want)}，实得 ${JSON.stringify(got)}`);
    };
    const M = (s) => maskLexicalCore(s);
    const C = (s) => lexCleanCore(s);
    // ① 基础口径（注释/字符串/模板/正则/普通除法/换行/等长）
    const src = "const a = 1 / 2; // 行注释\nconst u = 'http://example.com';\n/* 块\n注释 */\nconst r = /a\\/\\/b/gi; const s = /}/; const c = /['\"]/;\n";
    const m = M(src);
    eq('① 等长', m.length, src.length);
    eq('② 换行保留', m.split('\n').length, src.split('\n').length);
    eq('③ 普通除法保留', m.includes('1 / 2'), true);
    eq('④ 行注释抹空', m.includes('行注释'), false);
    eq('⑤ 块注释抹空', m.includes('块'), false);
    eq('⑥ 字符串抹空', m.includes('example.com'), false);
    eq('⑦ 正则抹空', m.includes('a\\/\\/b'), false);
    eq('⑧ 真代码保留', m.includes('const a = 1 / 2;'), true);
    eq('⑨ return 后正则识别', M('return /re/g; const k = 1;').includes('const k = 1;'), true);
    eq('⑩ 除法不误判', M('const y = b?.c / d; const k = 1;').includes('const y = b?.c / d;'), true);
    // ⑪ clean 视图（只剥注释、保串/正则）
    const cs = C("const s = 'a/*not*/b'; // tail\nconst r = /x\\/\\/y/; /* c */ const k = 1;");
    eq('⑪ clean 保字符串内注释符', cs.includes("'a/*not*/b'"), true);
    eq('⑫ clean 剥行注释', cs.includes('tail'), false);
    eq('⑬ clean 剥块注释', cs.includes('/* c */'), false);
    eq('⑭ clean 保正则', cs.includes('/x\\/\\/y/'), true);
    eq('⑮ clean 等长', cs.length, "const s = 'a/*not*/b'; // tail\nconst r = /x\\/\\/y/; /* c */ const k = 1;".length);
    // ⑯ 归属（C/S/R/M）
    const os = "const a = 1; // M\nconst s = 'S';\nconst t = `T`;\nconst r = /R/;\nconst X = Y;\n";
    const ow = maskLexicalWithOwnerCore(os);
    eq('⑯ 归属等长', ow.owners.length, os.length);
    eq('⑰ 归属蒙版与 masked 一致', ow.mask, M(os));
    const at = (tok) => os.indexOf(tok);
    eq('⑱ 代码归属 C', ow.owners[at('X')], 'C');
    eq('⑲ 字符串归属 S', ow.owners[os.indexOf('S')], 'S');
    eq('⑳ 模板归属 S', ow.owners[os.indexOf('T')], 'S');
    eq('㉑ 正则归属 R', ow.owners[os.indexOf('R')], 'R');
    eq('㉒ 注释归属 M', ow.owners[os.indexOf('M')], 'M');
    // ㉓ 嵌套模板（#371/#372 假绿 + 假红）
    const nested = 'const a = `outer ${ `it\'s ${x}` } tail`;\nconst X = FACT_TYPES.Y;\nconst Z = BUFF_TYPES.STUN;\n';
    const nm = M(nested);
    eq('㉓ 嵌套模板等长', nm.length, nested.length);
    eq('㉔ 嵌套模板后真代码保留', nm.includes('FACT_TYPES.Y') && nm.includes('BUFF_TYPES.STUN'), true);
    eq('㉕ 嵌套模板内层文本不漏进 masked', nm.includes("it's"), false);
    eq('㉖ 嵌套模板外层文本抹空', nm.includes('outer') || nm.includes('tail'), false);
    eq('㉗ 嵌套模板 clean 原样保真', C(nested) === nested, true);
    eq('㉘ 嵌套模板 owners 全 S', (() => { const o = maskLexicalWithOwnerCore(nested).owners; const st = nested.indexOf('`'); const en = nested.indexOf(';', st); return o.slice(st, en).every(x => x === 'S'); })(), true);
    eq('㉙ 嵌套模板后代码 owners=C', maskLexicalWithOwnerCore(nested).owners[nested.indexOf('FACT_TYPES.Y')], 'C');
    // ㉚ 插值内撇号/注释/花括号不提前关插值
    const expr = "const b = `a ${ f('}') + { k: 1 }.k /* } */ + `in ${g}` } z`; const KEEP = 1;\n";
    const em = M(expr);
    eq('㉚ 插值内字符串/花括号/注释/嵌套模板不破栈', em.includes('const KEEP = 1;'), true);
    eq('㉛ 插值样本等长', em.length, expr.length);
    // ㉜ 未闭合模板/字符串/注释等长兜底
    eq('㉜ 未闭合模板等长', M('const a = `oops ${ b').length, 'const a = `oops ${ b'.length);
    eq('㉝ 未闭合字符串等长', M("const a = 'oops").length, "const a = 'oops".length);
    eq('㉞ 未闭合块注释等长', M('/* oops').length, '/* oops'.length);
    eq('㉟ 末尾孤立反斜杠等长', M('const a = `tail\\').length, 'const a = `tail\\'.length);
    // ㊱ 块注释后正则（不 reset，沿用 9004 语义）
    eq('㊱ 块注释后正则识别', M('const x = /* c */ /a\\/b/; const K = 1;').includes('const K = 1;'), true);
    // ㊲ \r\n 换行保真（masked 保 \r\n）
    const crlf = 'const a = 1; // c\r\nconst T = `x\r\ny`; const K = 2;\r\n';
    eq('㊲ CRLF masked 等长', M(crlf).length, crlf.length);
    eq('㊳ CRLF 换行数一致', M(crlf).split('\n').length, crlf.split('\n').length);
    eq('㊴ CRLF 后代码保留', M(crlf).includes('const K = 2;'), true);
    // ㊵–㊴ #450：符号锚定顶层数组块抽取（行号/空白无关 + 伪登记反例）
    const arr = "/* const RULE_MODULES = [{ fake: 1 }]; */\nconst s = 'const RULE_MODULES = [{ fake: 2 }];';\n\nexport const RULE_MODULES = [\n  { local: 'rule1', from: './a.js' },\n  { local: 'rule2', from: './b.js' },\n];\n";
    const blk = scanTopLevelArrayBlock(arr, 'RULE_MODULES');
    eq('㊵ 符号锚定跳过注释/字符串伪登记', !!blk && blk.includes("rule1") && blk.includes("rule2") && !blk.includes('fake'), true);
    eq('㊶ 数组体保真不含声明头/闭合', !!blk && !blk.includes('RULE_MODULES') && !blk.trim().endsWith(']'), true);
    eq('㊷ 缺符号返回 null', scanTopLevelArrayBlock(arr, 'NOT_THERE'), null);
    eq('㊸ 花括号内层声明不算顶层', scanTopLevelArrayBlock('function f() { const SCAN_FILES = ["a.js"]; }', 'SCAN_FILES'), null);
    eq('㊹ 括号未闭合返回 null', scanTopLevelArrayBlock('const SCAN_FILES = ["a.js";', 'SCAN_FILES'), null);
    // #453：按导出符号定位声明块（存在/不存在/注释伪登记/字符串模板伪登记/括号不闭合/函数块）
    const declObj = "/* export const DEMO = { fake: 1 }; */\nconst s = 'export const DEMO = { fake: 2 };';\n\nexport const DEMO = Object.freeze({\n    a: 1,\n});\n";
    const ob = locateExportDeclBlock(declObj, 'DEMO');
    eq('#453 对象声明块（跳过注释/字符串伪 export + 解包 freeze）', !!ob && ob.kind === 'object' && /a:\s*1/.test(ob.inner) && !ob.inner.includes('fake'), true);
    eq('#453 声明块起止可回切原文', !!ob && declObj.slice(ob.start, ob.end).startsWith('{') && declObj.slice(ob.start, ob.end).endsWith('}'), true);
    const ab = locateExportDeclBlock("export const LIST = [\n  { id: 1 },\n  [2],\n];\n", 'LIST');
    eq('#453 数组声明块', !!ab && ab.kind === 'array' && /id:\s*1/.test(ab.inner) && !ab.inner.endsWith(']'), true);
    eq('#453 缺符号返回 null', locateExportDeclBlock(declObj, 'NOT_THERE'), null);
    const cb = locateExportDeclBlock("// export const DEMO = { a: 1 };\n/* export const DEMO = { b: 2 }; */\nexport const DEMO = { ok: 1 };\n", 'DEMO');
    eq('#453 注释伪登记不抢', !!cb && /ok:\s*1/.test(cb.inner), true);
    const sb = locateExportDeclBlock("const a = 'export const DEMO = { fake: 1 };';\nconst t = `export const DEMO = { fake: 2 };`;\nexport const DEMO = { ok: 1 };\n", 'DEMO');
    eq('#453 字符串/模板伪登记不抢', !!sb && /ok:\s*1/.test(sb.inner) && !sb.inner.includes('fake'), true);
    eq('#453 末尾括号不闭合返回 null', locateExportDeclBlock('export const DEMO = { a: 1;', 'DEMO'), null);
    const fb = locateExportDeclBlock("export function run() {\n  return { ok: 1 };\n}\n", 'run');
    eq('#453 函数声明块', !!fb && fb.kind === 'object' && /return \{ ok: 1 \}/.test(fb.text), true);
    fails.total = total;
    return fails;
}

const isMain = typeof process !== 'undefined' && process.argv[1] && /js-lex-core\.js$/.test(process.argv[1]);
if (isMain) {
    const fails = selfCheckCore();
    if (fails.length) {
        console.error(`[js-lex-core] 自证失败 ${fails.length} 项：`);
        for (const f of fails) console.error('  ✗ ' + f);
        process.exit(1);
    }
    console.log(`词法内核自证: ${fails.total}/${fails.total} PASS（${CORE_VER}）`);
}
// skipWs：跳过空白（second-source-scan ⑦ 铁证收编，9004static-scan 与 health-meta-reconcile 逐字重复抽唯一来源）
export function skipWs(src, i) {
    while (i < src.length && /\s/.test(src[i])) i++;
    return i;
}
