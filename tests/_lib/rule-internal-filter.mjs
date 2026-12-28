const CTOR_RE = /([A-Za-z_$][\w$]*)\.push\(/;
function blockEndLine(lines, headLine) {
    let depth = 0, began = false;
    for (let i = headLine; i < lines.length; i++) {
        for (const ch of lines[i]) {
            if (ch === '{') { depth++; began = true; }
            else if (ch === '}') depth--;
        }
        if (began && depth <= 0) return i;
    }
    return -1;
}
export function enclosingFunctionStart(lines, ln) {
    let depth = 0;
    for (let i = ln - 1; i >= 0 && i >= ln - 400; i--) {
        const s = lines[i];
        for (let k = s.length - 1; k >= 0; k--) {
            if (s[k] === '}') depth++;
            else if (s[k] === '{') {
                if (depth > 0) { depth--; continue; }
                const isFnHead = /\bfunction\b/.test(s) || /=>\s*\{\s*\r?$/.test(s);
                if (isFnHead) {
                    const end = blockEndLine(lines, i);
                    if (end > i && /^\}\s*[;)]?\s*$/.test(lines[end].trim())) return i;
                }
            }
        }
    }
    return -1;
}
export function functionBodyAt(lines, ln) {
    const start = enclosingFunctionStart(lines, ln);
    if (start < 0) return '';
    let depth = 0, began = false, out = [];
    for (let i = start; i < lines.length; i++) {
        for (const ch of lines[i]) {
            if (ch === '{') { depth++; began = true; }
            else if (ch === '}') depth--;
        }
        if (began) out.push(lines[i]);
        if (began && depth <= 0) break;
    }
    return out.join('\n');
}
export function literalOfTemplate(tpl) {
    let out = '', i = 0, depth = 0;
    while (i < tpl.length) {
        if (tpl[i] === '$' && tpl[i + 1] === '{') {
            depth = 1; i += 2;
            while (i < tpl.length && depth > 0) {
                if (tpl[i] === '{') depth++;
                else if (tpl[i] === '}') depth--;
                i++;
            }
            continue;
        }
        out += tpl[i++];
    }
    return out;
}
export function templateSegments(tpl) {
    const segs = [];
    let cur = '', i = 0;
    while (i < tpl.length) {
        if (tpl[i] === '$' && tpl[i + 1] === '{') {
            segs.push(cur); cur = '';
            let depth = 1; i += 2;
            while (i < tpl.length && depth > 0) {
                if (tpl[i] === '{') depth++;
                else if (tpl[i] === '}') depth--;
                i++;
            }
            continue;
        }
        cur += tpl[i++];
    }
    segs.push(cur);
    return segs;
}
export function pushedStrings(body, arr) {
    const out = [];
    const re = new RegExp('\\b' + arr.replace(/\$/g, '\\$') + '\\.push\\(', 'g');
    let m;
    while ((m = re.exec(body)) !== null) {
        let i = m.index + m[0].length, buf = '', d = 1;
        while (i < body.length && d > 0) {
            const c = body[i];
            if (c === '(') d++;
            else if (c === ')') { d--; if (!d) break; }
            buf += c; i++;
        }
        if (buf) out.push(buf);
    }
    return out;
}
export function pushedArrays(body) {
    const arrs = new Set();
    let pm;
    const re = new RegExp(PUSH_RE_SRC, 'g');
    while ((pm = re.exec(body)) !== null) arrs.add(pm[1]);
    return [...arrs];
}
const PUSH_RE_SRC = '([A-Za-z_$][\\w$]*)\\.push\\(';
export function aliasMap(body, arrs) {
    const map = new Map();
    const re = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>\s*([^;]{0,160});/g;
    let m;
    while ((m = re.exec(body)) !== null) {
        for (const a of arrs) {
            if (new RegExp('\\b' + a.replace(/\$/g, '\\$') + '\\b').test(m[2])) map.set(m[1], a);
        }
    }
    return map;
}
export function loopVarMap(body, arrs) {
    const map = new Map();
    const forOf = /for\s*\(\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s+of\s+([A-Za-z_$][\w$.]*)\s*\)/g;
    let m;
    while ((m = forOf.exec(body)) !== null) {
        const root = m[2].split('.')[0];
        if (arrs.includes(root)) map.set(m[1], root);
    }
    const forEach = /([A-Za-z_$][\w$.]*)\.forEach\(\s*\(?\s*([A-Za-z_$][\w$]*)/g;
    while ((m = forEach.exec(body)) !== null) {
        const root = m[1].split('.')[0];
        if (arrs.includes(root)) map.set(m[2], root);
    }
    return map;
}
export function isInternalFilterKey(key, ruleSrc) {
    const lines = ruleSrc.split(/\r?\n/);
    for (let ln = 1; ln <= lines.length; ln++) {
        const cur = lines[ln - 1];
        if (!cur.includes(key)) continue;
        if (CTOR_RE.test(cur)) continue;
        const directRe = /\.\s*(?:filter|includes|indexOf|find|some|every)\s*\(/;
        const aliasCallRe = /(?:^|[^\w$.])([A-Za-z_$][\w$]*)\s*\(\s*['"`]/;
        const direct = directRe.test(cur);
        const aliasHit = cur.match(aliasCallRe);
        if (!direct && !aliasHit) continue;
        const body = functionBodyAt(lines, ln);
        if (!body) continue;
        const arrs = new Set();
        let pm;
        const pushRe = new RegExp(PUSH_RE_SRC, 'g');
        while ((pm = pushRe.exec(body)) !== null) arrs.add(pm[1]);
        if (!arrs.size) continue;
        const aliases = aliasMap(body, [...arrs]);
        for (const a of arrs) {
            const esc = a.replace(/\$/g, '\\$');
            let consumed = null;
            if (new RegExp('\\b' + esc + '\\s*\\.\\s*(?:filter|includes|indexOf|find|some|every)').test(cur)) consumed = a;
            if (!consumed && aliasHit && aliases.get(aliasHit[1]) === a) consumed = a;
            if (!consumed) continue;
            for (const s of pushedStrings(body, a)) {
                if (literalOfTemplate(s).includes(key)) {
                    return { arr: a, line: ln, alias: consumed !== a ? aliasHit[1] : undefined };
                }
            }
        }
    }
    return null;
}
const PARSE_LINE_RE = /\.(?:match|matchAll|replace|split|search)\s*\(|\.exec\s*\(/;
const ARR_SINK_RE = /for\s*\(\s*(?:const|let|var)\s+[A-Za-z_$][\w$]*\s+of\s+([A-Za-z_$][\w$.]*)|\.(?:map|filter|some|every|find)\s*\(/;
export function isInternalParseKey(key, ruleSrc) {
    const lines = ruleSrc.split(/\r?\n/);
    for (let ln = 1; ln <= lines.length; ln++) {
        const cur = lines[ln - 1];
        if (!cur.includes(key)) continue;
        const isReLine = /\/[^\/\n]*[\u4e00-\u9fa5][^\/\n]*\//.test(cur) || /\.exec\s*\(/.test(cur);
        if (!isReLine) continue;
        if (!PARSE_LINE_RE.test(cur)) continue;
        if (/(?:^|[^\w$])(?:corpus|CORPUS|allText|mainCode|sourceText|SRC_TEXT|rawText)\s*\.\s*(?:match|matchAll|replace|split|search)\s*\(/.test(cur)) continue;
        const body = functionBodyAt(lines, ln);
        if (!body) continue;
        const arrs = pushedArrays(body);
        if (!arrs.length) continue;
        const nearLines = [lines[ln - 2] || '', cur, lines[ln] || ''];
        const localFns = [...body.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/g)].map(x => x[1]);
        for (const a of arrs) {
            const esc = a.replace(/\$/g, '\\$');
            const wordRe = new RegExp('(?:^|[^\\w$.])' + esc + '(?:[^\\w$]|$)');
            const sunk = nearLines.some(nl => {
                if (!wordRe.test(nl)) return false;
                if (new RegExp('\\b' + esc + '\\s*\\.').test(nl)) return true;              // bad.filter(...)
                if (new RegExp('of\\s+' + esc + '\\b').test(nl)) return true;               // for (… of bad)
                if (/\.(map|forEach|filter|some|every|find|flatMap)\s*\(/.test(nl)) return true; // 上行是 map 头
                if (/\(/.test(nl) && new RegExp('\\(\\s*' + esc + '\\s*\\)').test(nl)) return true;
                return false;
            }) || localFns.some(fn => new RegExp('(?:^|[^\\w$.])' + fn + '\\s*\\(\\s*' + esc + '\\b').test(body));
            if (!sunk) continue;
            for (const s of pushedStrings(body, a)) {
                if (literalOfTemplate(s).includes(key)) {
                    return { arr: a, line: ln, how: /\.exec\s*\(/.test(cur) ? 're.exec(数组元素)' : '数组元素.match(正则)' };
                }
            }
        }
    }
    return null;
}
export function isInternalLoopVarKey(key, ruleSrc) {
    const lines = ruleSrc.split(/\r?\n/);
    for (let ln = 1; ln <= lines.length; ln++) {
        const cur = lines[ln - 1];
        if (!cur.includes(key)) continue;
        const useRe = /\b([A-Za-z_$][\w$]*)\s*(?:===|!==|==|!=)\s*['"`]/;
        const useStarts = /\.(?:startsWith|includes|indexOf)\s*\(\s*['"`]/;
        const varHit = cur.match(useStarts) ? cur.match(/([A-Za-z_$][\w$]*)\s*\.\s*(?:startsWith|includes|indexOf)\s*\(\s*['"`]/) : cur.match(useRe);
        if (!varHit) continue;
        const v = varHit[1];
        if (!v || ['msg', 'name', 'label', 'key'].includes(v)) continue;
        const body = functionBodyAt(lines, ln);
        if (!body) continue;
        const arrs = pushedArrays(body);
        if (!arrs.length) continue;
        const loopVars = loopVarMap(body, arrs);
        const arr = loopVars.get(v);
        if (!arr) continue;
        for (const s of pushedStrings(body, arr)) {
            if (literalOfTemplate(s).includes(key)) {
                return { arr, line: ln, how: `循环变量 ${v}（for of ${arr}）` };
            }
        }
    }
    return null;
}
export function isPushTemplateKey(key, ruleSrc) {
    const lines = ruleSrc.split(/\r?\n/);
    for (let ln = 1; ln <= lines.length; ln++) {
        const cur = lines[ln - 1];
        if (!cur.includes(key)) continue;
        if (/^\s*\/\//.test(cur)) continue;          // 注释行不是判据键（294 第 16 行的注释也会命中同一中文）
        const body = functionBodyAt(lines, ln);
        if (!body) continue;
        if (isInternalFilterKey(key, ruleSrc) || isInternalParseKey(key, ruleSrc) || isInternalLoopVarKey(key, ruleSrc)) continue;
        for (const site of localAssemblySites(body)) {
            if (!site.text.includes(key)) continue;
            const segs = exprSegments(site.text);
            for (let si = 0; si < segs.length; si++) {
                const seg = segs[si];
                if (!seg.includes(key)) continue;
                const idx = seg.indexOf(key);
                const before = seg.slice(0, idx);
                const after = seg.slice(idx + key.length);
                const cutLeft = si > 0 && /^[\s，、；：/（「]*$/.test(before);
                const cutRight = si < segs.length - 1 && /^[\s，、；：/）」！。]*$/.test(after);
                const startsAsContinuation = /^\s*[）)」】]|^\s*——/.test(seg);
                if (cutLeft || (cutRight && /[\u4e00-\u9fa5]/.test(before)) || startsAsContinuation) {
                    return { arr: site.arr || site.kind, line: ln, seg };
                }
            }
        }
    }
    return null;
}
export function localAssemblySites(body) {
    const out = [];
    for (const a of pushedArrays(body)) {
        for (const s of pushedStrings(body, a)) out.push({ kind: 'push:' + a, arr: a, text: s });
    }
    const declRe = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*/g;
    let m;
    while ((m = declRe.exec(body)) !== null) {
        let i = m.index + m[0].length, buf = '', d = 0;
        while (i < body.length) {
            const c = body[i];
            if ('([{'.includes(c)) d++;
            else if (')]}'.includes(c)) { if (d === 0) break; d--; }
            else if (c === ';' && d === 0) break;
            else if (c === '\n' && d === 0) { /* 允许跨行拼接，继续读到 ; 或空行后的非续行 */ }
            buf += c; i++;
        }
        if (/[\u4e00-\u9fa5]/.test(buf)) out.push({ kind: 'const:' + m[1], text: buf });
    }
    return out;
}
export function exprSegments(s) {
    const segs = [];
    let cur = '', i = 0;
    const flush = () => { if (cur.trim()) segs.push(cur); cur = ''; };
    while (i < s.length) {
        if (s[i] === '$' && s[i + 1] === '{') {
            flush();
            let depth = 1; i += 2;
            while (i < s.length && depth > 0) {
                if (s[i] === '{') depth++;
                else if (s[i] === '}') depth--;
                i++;
            }
            continue;
        }
        if (s[i] === "'" || s[i] === '"' || s[i] === '`') flush();
        else if (s[i] === '\n') flush();
        else cur += s[i];
        i++;
    }
    flush();
    return segs;
}
const EXTERNAL_MATCH_RE = /(?:^|[^\w$.])([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*\.\s*(?:filter|includes|indexOf|find|some|every|match|test|startsWith|endsWith)\s*\(/g;
export function hasExternalCorpusUse(key, ruleSrc) {
    const lines = String(ruleSrc || '').split(/\r?\n/);
    for (let ln = 1; ln <= lines.length; ln++) {
        const cur = lines[ln - 1];
        if (!cur.includes(key) || CTOR_RE.test(cur)) continue;
        const body = functionBodyAt(lines, ln);
        if (!body) continue;
        const local = new Set();
        const pushRe = new RegExp(PUSH_RE_SRC, 'g');
        let pm;
        while ((pm = pushRe.exec(body)) !== null) local.add(pm[1]);
        for (const m of body.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) local.add(m[1]);
        for (const m of body.matchAll(/\(\s*([A-Za-z_$][\w$]*)\s*\)\s*=>/g)) local.add(m[1]);
        for (const m of cur.matchAll(EXTERNAL_MATCH_RE)) {
            const root = m[1].split('.')[0];
            if (!local.has(root)) return true;
        }
    }
    return false;
}
export function detectInternalKey(key, ruleSrc) {
    if (hasExternalCorpusUse(key, ruleSrc)) return null;
    const l1 = isInternalFilterKey(key, ruleSrc);
    if (l1) return { layer: 'L1 前缀筛选', ...l1 };
    const l2 = isInternalParseKey(key, ruleSrc);
    if (l2) return { layer: 'L2 正则解析', ...l2 };
    const l3 = isInternalLoopVarKey(key, ruleSrc);
    if (l3) return { layer: 'L3 循环变量', ...l3 };
    const l4 = isPushTemplateKey(key, ruleSrc);
    if (l4) return { layer: 'L4 push 模板碎片', ...l4 };
    return null;
}
