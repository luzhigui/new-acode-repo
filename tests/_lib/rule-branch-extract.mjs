#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './static-truth-slice.mjs';
export const VER = 'tests/_lib/rule-branch-extract.mjs V1.3.0';
const here = path.dirname(fileURLToPath(import.meta.url));
export const RULE_DIR = path.join(here, '..', 'health-rules');
export const MIN_FP_LEN = 4;
export function stripCommentsKeepStrings(src) {
    return stripComments(src);
}
function staticPrefixOf(v) {
    let s = String(v);
    const d = s.indexOf('${');       // 模板插值处截断，只取静态前缀
    if (d !== -1) s = s.slice(0, d);
    s = s.trim();
    return s.length >= MIN_FP_LEN ? s : null;
}
function joinShapePrefixes(src, msgExpr, varName) {
    const esc = varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pushRe = new RegExp(esc + '\\s*\\.\\s*push\\s*\\(', 'g');
    const out = [];
    let m;
    while ((m = pushRe.exec(src)) !== null) {
        let i = m.index + m[0].length;
        let depth = 0, arg = '', inStr = null;
        for (; i < src.length; i++) {
            const ch = src[i];
            if (inStr) {
                arg += ch;
                if (ch === '\\') { arg += src[i + 1] || ''; i++; continue; }
                if (ch === inStr) inStr = null;
                continue;
            }
            if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; arg += ch; continue; }
            if (ch === '(' || ch === '[' || ch === '{') { depth++; arg += ch; continue; }
            if (ch === ')' || ch === ']' || ch === '}') { if (depth === 0) break; depth--; arg += ch; continue; }
            if (ch === ',' && depth === 0) break;
            if (ch === ';' && depth === 0) break;   // 实参没闭合就断了 ⇒ 不认
            arg += ch;
        }
        const lits = [...arg.matchAll(/(['"`])((?:\\.|(?!\1)[\s\S])*)\1/g)];
        for (const l of lits) {
            const p = staticPrefixOf(l[2]);
            if (p) { out.push(p); break; }
        }
    }
    return [...new Set(out)];
}
function prefixesOfMsgSeg(src, seg, mi) {
    const expr = seg.slice(mi + lenOfMsgColon(seg, mi));
    const m = expr.slice(0, 404).match(/(['"`])((?:\\.|(?!\1).)*)\1/);
    if (m) {
        const p = staticPrefixOf(m[2]);
        if (p) return { fps: [p], shape: 'literal' };
        const inl = inlineConstPrefix(src, m[2]);
        if (inl) return { fps: [inl], shape: 'literal' };
    }
    const jm = expr.match(/([A-Za-z_$][\w$]*)\s*(\.\s*slice\s*\([^)]*\)\s*)?\.\s*join\s*\(/);
    if (jm) {
        const multi = joinShapePrefixes(src, seg, jm[1]);
        if (multi.length) return { fps: multi, shape: 'join' };
        return { fps: [], shape: 'none' };   // 认得出 join 但回溯不到可用前缀 ⇒ 如实无指纹，不猜
    }
    return { fps: [], shape: 'none' };
}
function lenOfMsgColon(seg, mi) {
    const t = seg.slice(mi, mi + 12);
    const mm = /^msg\s*:/.exec(t);
    return mm ? mm[0].length : 4;
}
function inlineConstPrefix(src, tplBody) {
    const head = tplBody.match(/^\$\{\s*([A-Za-z_$][\w$]*)\s*\}/);
    if (!head) return null;
    const name = head[1];
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('(?:const|let|var)\\s+' + esc + '\\s*=\\s*([\'"`])((?:\\\\.|(?!\\1)[\\s\\S])*)\\1');
    const mm = re.exec(src);
    if (!mm) return null;
    return staticPrefixOf(mm[2]);
}
const MSG_COLON_RE = /(?<![\w$.])msg\s*:/;
export function cutMsgStatement(lines, li) {
    let seg = lines[li];
    for (let k = 0; k <= 6 && li + k < lines.length; k++) {
        if (k > 0) seg += '\n' + lines[li + k];
        const mm0 = MSG_COLON_RE.exec(seg);
        if (!mm0) continue;
        const ms = mm0.index;
        const mlen = lenOfMsgColon(seg, ms);
        const after = seg.slice(ms + mlen);
        const jm = after.match(/[A-Za-z_$][\w$]*\s*(\.\s*slice\s*\([^)]*\)\s*)?\.\s*join\s*\(/);
        if (jm) {
            const open = ms + mlen + jm.index + jm[0].length - 1;   // join( 左括号的下标
            let depth = 0, inStr = null, end = -1;
            for (let i = open; i < seg.length; i++) {
                const ch = seg[i];
                if (inStr) { if (ch === '\\') { i++; continue; } if (ch === inStr) inStr = null; continue; }
                if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
                if (ch === '(') { depth++; continue; }
                if (ch === ')') { depth--; if (depth === 0) { end = i + 1; break; } }
            }
            if (end !== -1) return seg.slice(0, end).replace(/\r$/, '');
            continue;   // join 实参还没闭合，再看下一行
        }
        const term = seg.indexOf(';', ms);
        if (term !== -1) { seg = seg.slice(0, term); break; }
    }
    return seg;
}
export function extractBranches(src, file) {
    const cleaned = stripCommentsKeepStrings(src);
    const lines = cleaned.split('\n');
    const out = [];
    let curRule = null;
    for (let li = 0; li < lines.length; li++) {
        const L = lines[li];
        const nm = L.match(/name:\s*(['"])(.*?)\1/);
        if (nm) curRule = nm[2];
        if (!/fail:\s*true/.test(L)) continue;
        const seg = cutMsgStatement(lines, li);
        const mi = /(?<![\w$.])msg\s*:/.exec(seg);
        const miIdx = mi ? mi.index : -1;
        let fps = [];
        let shape = 'none';
        if (miIdx !== -1) {
            const r = prefixesOfMsgSeg(cleaned, seg, miIdx);
            fps = r.fps;
            shape = r.shape;
        }
        out.push({ file, rule: curRule, fp: fps[0] || null, fps, fpShape: shape });
    }
    return out;
}
export function scanAllBranches(dir = RULE_DIR) {
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort();
    const branches = [];
    for (const f of files) branches.push(...extractBranches(fs.readFileSync(path.join(dir, f), 'utf8'), f));
    return { files, branches };
}
export function keyOf(b) { return b.file + '|' + b.rule; }
export function bittenKeyOf(b) { return b.file + '|' + b.rule + '|' + b.fp; }
export function findBranchByMsg(cands, msg) {
    for (const b of cands) {
        const ps = b.fps && b.fps.length ? b.fps : (b.fp ? [b.fp] : []);
        for (const p of ps) if (msg.startsWith(p)) return b;
    }
    return null;
}
