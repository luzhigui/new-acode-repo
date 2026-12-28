#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './_lib/static-truth-slice.mjs';
import { ROUND_STATE_KEYS, BATTLE_STATE_KEYS } from '../core/218-state-keys.js';
export const VER = 'tests/elite-fsm-template-guard.mjs V1.0.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SNAPSHOT = path.join(HERE, '_registry', 'elite-phase-tables.json');
function skipString(src, i) {
    const q = src[i];
    i++;
    while (i < src.length) {
        const c = src[i];
        if (c === '\\') { i += 2; continue; }
        if (c === q) return i + 1;
        i++;
    }
    return i;
}
function matchBracket(src, openIdx) {
    const open = src[openIdx];
    const close = open === '{' ? '}' : open === '[' ? ']' : ')';
    let depth = 0;
    for (let i = openIdx; i < src.length; i++) {
        const c = src[i];
        if (c === "'" || c === '"' || c === '`') { i = skipString(src, i) - 1; continue; }
        if (c === open) depth++;
        else if (c === close) { depth--; if (depth === 0) return i; }
    }
    return -1;
}
function topLevelEntries(src, openIdx) {
    const close = matchBracket(src, openIdx);
    const entries = [];
    if (close < 0) return { close, entries };
    let i = openIdx + 1;
    while (i < close) {
        const c = src[i];
        if (c === "'" || c === '"' || c === '`') { i = skipString(src, i); continue; }
        if (c === '{' || c === '[' || c === '(') { const e = matchBracket(src, i); i = e < 0 ? i + 1 : e + 1; continue; }
        if (/\s/.test(c) || c === ',') { i++; continue; }
        const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i));
        if (!m) { i++; continue; }
        const key = m[0];
        let j = i + key.length;
        while (/\s/.test(src[j])) j++;
        if (src[j] !== ':') { i = j || i + 1; continue; }
        j++;
        while (/\s/.test(src[j])) j++;
        const valStart = j;
        const valEnd = valueEnd(src, valStart);
        entries.push({ key, valStart, valEnd, valText: src.slice(valStart, valEnd).trim() });
        i = valEnd;
    }
    return { close, entries };
}
function valueEnd(src, start) {
    let i = start;
    while (i < src.length) {
        const c = src[i];
        if (c === "'" || c === '"' || c === '`') { i = skipString(src, i); continue; }
        if (c === '{' || c === '[' || c === '(') { const e = matchBracket(src, i); i = e < 0 ? i + 1 : e + 1; continue; }
        if (c === ',' || c === '}') return i;
        i++;
    }
    return i;
}
function splitArgs(src, openIdx, closeIdx) {
    const out = [];
    let depth = 0, segStart = openIdx + 1;
    for (let i = openIdx + 1; i < closeIdx; i++) {
        const c = src[i];
        if (c === "'" || c === '"' || c === '`') { i = skipString(src, i) - 1; continue; }
        if (c === '(' || c === '[' || c === '{') depth++;
        else if (c === ')' || c === ']' || c === '}') depth--;
        else if (c === ',' && depth === 0) {
            out.push({ start: segStart, end: i, text: src.slice(segStart, i).trim() });
            segStart = i + 1;
        }
    }
    const tail = src.slice(segStart, closeIdx).trim();
    if (tail) out.push({ start: segStart, end: closeIdx, text: tail });
    return out;
}
function strLiterals(text) {
    const out = [];
    const re = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g;
    let m;
    while ((m = re.exec(text)) !== null) out.push(m[1] !== undefined ? m[1] : m[2]);
    return out;
}
function resolveObj(code, seg) {
    const t = seg.text.trim();
    if (t.startsWith('{')) {
        const i = code.indexOf('{', seg.start);
        return i < 0 ? null : { open: i, close: matchBracket(code, i) };
    }
    const id = t.match(/^([A-Za-z_$][\w$]*)$/);
    if (!id) return null;
    const re = new RegExp('(?:const|let|var)\\s+' + id[1] + '\\s*=\\s*\\{');
    const m = re.exec(code);
    if (!m) return null;
    const i = m.index + m[0].length - 1;
    return { open: i, close: matchBracket(code, i) };
}
export function extractFsms(rawCode) {
    const code = stripComments(rawCode);
    const tables = [];
    const re = /new\s+StateMachine\s*\(/g;
    let m;
    while ((m = re.exec(code)) !== null) {
        const open = m.index + m[0].length - 1;
        const close = matchBracket(code, open);
        if (close < 0) continue;
        const args = splitArgs(code, open, close);
        if (args.length < 3) continue;
        const st = resolveObj(code, args[0]);
        const tr = resolveObj(code, args[2]);
        if (!st || !tr) continue;
        const phases = topLevelEntries(code, st.open).entries.map(e => e.key);
        const transEntries = topLevelEntries(code, tr.open).entries;
        const transitions = {};
        for (const e of transEntries) {
            const arr = e.valText.startsWith('[') ? e.valText : e.valText;
            transitions[e.key] = strLiterals(arr);
        }
        let initText = args[1].text;
        const initId = initText.trim().match(/^([A-Za-z_$][\w$]*)$/);
        if (initId) {
            const eq = new RegExp('(?:const|let|var)\\s+' + initId[1] + '\\s*=\\s*([^;\\n]+)');
            const em = eq.exec(code);
            if (em) initText = em[1];
        }
        const initial = strLiterals(initText);
        const lits = { is: [], transition: [] };
        const lre = /(?<![A-Za-z0-9_$])[\w$]*fsm\.(is|transition)\s*\(\s*['"]([^'"]+)['"]/gi;
        let lm;
        while ((lm = lre.exec(code)) !== null) {
            lits[lm[1]].push(lm[2]);
        }
        tables.push({ phases, initial, transitions, lits });
    }
    return tables;
}
export function auditFsm(fsm) {
    const issues = [];
    const phaseSet = new Set(fsm.phases);
    if (!fsm.phases.length) { issues.push('未解析到任何相位（states 对象为空或解析器失位）'); return issues; }
    if (!fsm.initial.length) issues.push('初始态不是字符串字面量（无法判定可达性，请把 initial 写成 \'xxx\' 或三元字面量）');
    for (const [from, tos] of Object.entries(fsm.transitions)) {
        if (!phaseSet.has(from)) issues.push(`转移表源相位「${from}」不在 states 里`);
        for (const t of tos) if (!phaseSet.has(t)) issues.push(`转移目标「${t}」不在 states 里（transition 会被静默拒绝）`);
    }
    const reach = new Set(fsm.initial.filter(s => phaseSet.has(s)));
    const queue = [...reach];
    while (queue.length) {
        const cur = queue.shift();
        for (const nx of (fsm.transitions[cur] || [])) {
            if (phaseSet.has(nx) && !reach.has(nx)) { reach.add(nx); queue.push(nx); }
        }
    }
    for (const p of fsm.phases) {
        if (!reach.has(p)) {
            const usedByIs = fsm.lits.is.includes(p);
            issues.push(`相位「${p}」从初始态不可达（转移表里没有任何一条边指向它）` +
                (usedByIs ? ` —— 但 fsm.is('${p}') 被调用 ⇒ 该判定恒 false（静默死分支）` : '（写了也进不去）'));
        }
    }
    for (const s of fsm.lits.is) if (!phaseSet.has(s)) issues.push(`fsm.is('${s}') 不是已声明相位（恒 false）`);
    for (const s of fsm.lits.transition) if (!phaseSet.has(s)) issues.push(`fsm.transition('${s}') 不是已声明相位（调用即被拒）`);
    return issues;
}
function tableKeyOf(fsm) {
    const phases = [...fsm.phases].sort();
    const initial = [...fsm.initial].sort();
    const transitions = {};
    for (const k of Object.keys(fsm.transitions).sort()) transitions[k] = [...fsm.transitions[k]].sort();
    return { phases, initial, transitions };
}
function scanTree() {
    const dir = path.join(ROOT, 'modules');
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort();
    const tables = {};
    for (const f of files) {
        const code = fs.readFileSync(path.join(dir, f), 'utf8');
        const fsms = extractFsms(code);
        if (fsms.length) tables['modules/' + f] = fsms.map(tableKeyOf);
    }
    return tables;
}
function checkStateFields() {
    const keys = new Set([...ROUND_STATE_KEYS, ...BATTLE_STATE_KEYS]);
    const dir = path.join(ROOT, 'modules');
    const bad = [];
    let seen = 0;
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.js'))) {
        const code = stripComments(fs.readFileSync(path.join(dir, f), 'utf8'));
        for (const mm of code.matchAll(/\bstate\._([A-Za-z0-9_]+)/g)) {
            seen++;
            const k = '_' + mm[1];
            if (!keys.has(k)) bad.push(`modules/${f}: state.${k} 未在 core/218 的 ROUND/BATTLE schema 登记`);
        }
    }
    return { seen, bad: [...new Set(bad)] };
}
function selfTest() {
    const cases = [];
    const mk = (src) => extractFsms(src)[0];
    const good = mk(`
        const states = { a: { onEnter() {} }, b: { onEnter() {} } };
        const fsm = new StateMachine(states, 'a', { a: ['b'], b: [] });
        if (fsm.is('a')) fsm.transition('b');
    `);
    cases.push({ name: 'A 合法相位表 → 零问题', ok: good && auditFsm(good).length === 0, got: good ? auditFsm(good) : 'null' });
    const typo = mk(`
        const states = { a: {}, near: {} };
        const fsm = new StateMachine(states, 'a', { a: ['neer'], near: [] });
    `);
    const typoIss = typo ? auditFsm(typo) : ['null'];
    cases.push({ name: 'B 转移目标拼错 → 报「不在 states 里」', ok: typoIss.some(s => s.includes('转移目标「neer」不在 states 里')), got: typoIss });
    const isTypo = mk(`
        const states = { a: {}, b: {} };
        const fsm = new StateMachine(states, 'a', { a: ['b'], b: [] });
        const x = fsm.is('nope');
    `);
    const isIss = isTypo ? auditFsm(isTypo) : ['null'];
    cases.push({ name: 'C fsm.is 字面量拼错 → 报恒 false', ok: isIss.some(s => s.includes("fsm.is('nope')")), got: isIss });
    const unreach = mk(`
        const states = { a: {}, b: {}, dead: {} };
        const fsm = new StateMachine(states, 'a', { a: ['b'], b: [], dead: [] });
        if (fsm.is('dead')) return;
    `);
    const unreachIss = unreach ? auditFsm(unreach) : ['null'];
    cases.push({ name: 'D 不可达相位被 is() 引用 → 报恒 false 死分支', ok: unreachIss.some(s => s.includes('「dead」') && s.includes('恒 false')), got: unreachIss });
    const ternary = mk(`
        const states = { ranged: {}, near: {} };
        const fsm = new StateMachine(states, hasFront ? 'ranged' : 'near', { ranged: ['near'], near: [] });
    `);
    cases.push({ name: 'E 三元初始态候选可解析', ok: ternary && ternary.initial.length === 2 && auditFsm(ternary).length === 0, got: ternary ? ternary.initial : null });
    const keys = new Set(['_acted', '_shield']);
    const fake = 'const code = `state._acted = true; state._bogus = 1;`;';
    const hits = [...stripComments(fake).matchAll(/\bstate\._([A-Za-z0-9_]+)/g)].map(m => '_' + m[1]);
    const unreg = hits.filter(k => !keys.has(k));
    cases.push({ name: 'F 未登记字段可被抓出', ok: unreg.length === 1 && unreg[0] === '_bogus', got: unreg });
    let bad = 0;
    console.log('=== elite-fsm-template-guard 离线自证 ===');
    for (const c of cases) {
        if (!c.ok) bad++;
        console.log(`  ${c.ok ? '✅' : '❌'} ${c.name}${c.ok ? '' : '  实得：' + JSON.stringify(c.got)}`);
    }
    if (bad === 0) {
        console.log(`✅ RESULT: PASS —— 模板自证 ${cases.length}/${cases.length}`);
        process.exit(0);
    }
    console.log(`❌ RESULT: FAIL —— 模板自证 ${cases.length - bad}/${cases.length}，${bad} 条不成立`);
    process.exit(1);
}
function main() {
    const doExport = process.argv.includes('--export');
    const tables = scanTree();
    if (doExport) {
        const payload = {
            _note: 'B 类精英组件相位表登记快照（elite-fsm-template-guard.mjs --export 生成）。相位表改了必须重录并写进履历。',
            generated: new Date().toISOString().slice(0, 10),
            tables
        };
        fs.writeFileSync(SNAPSHOT, JSON.stringify(payload, null, 2) + '\n', 'utf8');
        console.log(`已导出相位表快照：${Object.keys(tables).length} 个文件 → tests/_registry/elite-phase-tables.json`);
        process.exit(0);
    }
    const issues = [];
    const dir = path.join(ROOT, 'modules');
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.js')).sort()) {
        const code = fs.readFileSync(path.join(dir, f), 'utf8');
        for (const fsm of extractFsms(code)) {
            for (const iss of auditFsm(fsm)) issues.push(`modules/${f}: ${iss}`);
        }
    }
    let snapOk = true;
    if (!fs.existsSync(SNAPSHOT)) {
        snapOk = false;
        issues.push('相位表快照缺失：tests/_registry/elite-phase-tables.json 不存在（先跑 --export 登记）');
    } else {
        const snap = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')).tables || {};
        const cur = JSON.stringify(tables);
        if (JSON.stringify(snap) !== cur) {
            snapOk = false;
            issues.push('相位表与登记快照不一致 —— 改了相位表必须 --export 重录并写进履历，不许静默改相位');
        }
    }
    const sf = checkStateFields();
    for (const b of sf.bad) issues.push(b);
    console.log('=== B 类精英相位表 / 状态字段 可校验模板守门 ===');
    console.log(`扫描 modules/：${fs.readdirSync(dir).filter(x => x.endsWith('.js')).length} 文件 · 含 StateMachine 的 ${Object.keys(tables).length} 个 · ` +
        `相位表条目 ${Object.values(tables).reduce((n, a) => n + a.length, 0)} 张 · state._ 字段引用 ${sf.seen} 处`);
    for (const [k, v] of Object.entries(tables)) {
        for (const t of v) console.log(`  · ${k}: [${t.phases.join(', ')}] 初始 [${t.initial.join(',')}]`);
    }
    if (issues.length === 0) {
        console.log(`✅ RESULT: PASS —— 相位表结构合法（转移目标全在表内·全相位可达·字面量全已声明）；快照一致；state._ 字段全部已登记（0 未登记）`);
        process.exit(0);
    }
    console.log('发现模板问题：');
    for (const i of issues) console.log('  ✗ ' + i);
    console.log(`❌ RESULT: FAIL —— 共 ${issues.length} 项（相位表结构/快照/未登记字段），明细见上`);
    process.exit(1);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    if (process.argv.includes('--selftest')) selfTest();
    else main();
}
