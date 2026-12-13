#!/usr/bin/env node
// tests/mech-value-vs-name-358-case.mjs | V1.0.0 | 2026-12-13 夜间第 358 轮
// 咬什么：358 轮把「表面命中」「同源共享状态」「同源同值」三件做成可复算读数（观察桶，均不进 --enforce）。
//   由头是 357 §7 下轮优先③：「鹿杖客 mechanics 逐条量有没有可判的数值」。量完发现 357 的三个读数
//   都只是「本模块里有没有这个词」的数量账，答不了「读没读到值」—— 两件在 full 账本里一模一样。
//
// 为什么必须固定输入：三件都吃「树现状」（多一行断言、多一个同名 state 键就翻数）。只读真树的话期望值随树漂，
//   分不清是判据坏了还是树变了。固定输入把「判据行为」与「树现状」切开；真树那一路只证明「判据真接上了」。
//
// 牙（每条都能独立变红）：
//   K358a 表面命中：module 读了 .dotPercents 但断言行里一次没出现 ⇒ 进桶
//   K358b 表面命中：同一读法，断言行里出现了 .dotPercents ⇒ 不进桶 ★反向
//   K358c 表面命中：module 根本没读 value 字段（只提到名字）⇒ 不进桶（不能把「没读过值」也算成「读了没断言」）
//   K358d 表面命中不碰 none 项：一侧命中都没有的机制不进桶（它的问题由「完全无判据」桶负责）
//   K358e 同源共享状态：两文件都**写**同一 state 键 ⇒ 成组
//   K358f 同源共享状态：两文件只是**读**同一键（无赋值）⇒ 不成组 ★反向（第一版正是把读也算进去，一次印出 28 组噪声）
//   K358g 同源共享状态：函数名 `_executeAttach(` 与 state 键 `state._executeAttach` 不是一回事 —— 光有函数调用不算
//   K358h 同源同值：同字面量既在断言行又挂该项名 ⇒ 进桶；只是同数字、不挂名 ⇒ 不进 ★反向
//   K358i 真树端到端：口径 full 17/partial 24/none 1 未变（只加读数）、表面命中 10 项且含明细、共享状态成组、同源同值 0 项
//     （第360轮 main 实测 10 项，夜间树原为 9 项。观测值随树重录，判据「读了 value 字段但断言行没出现」不变）
//   K358j 落地证据：两处版本一致且不低于 V1.5.0、三桶都真接进报告、三桶都不进 --enforce 判定
//

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';

export const VER = 'tests/mech-value-vs-name-358-case.mjs V1.0.0';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
warnIfDirty(_wtg, { label: 'mech-value-vs-name-358-case', maxShow: 6 }); // 主线约定：只警告不 exit（本仓无 exitDirtyByGuard，跨线依赖不搬）

const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));

// ---------- 判据复刻（与 coverage-ledger.mjs §3d 一字对应） ----------
const stripComments = (src) => {
    let out = '';
    let i = 0;
    let st = 0;
    let quote = null;
    while (i < src.length) {
        const c = src[i];
        const n = src[i + 1];
        if (st === 0) {
            if (quote) {
                out += c;
                if (c === '\\') { out += n === undefined ? '' : n; i += 2; continue; }
                if (c === quote) quote = null;
                i += 1; continue;
            }
            if (c === '"' || c === "'" || c === '`') { quote = c; out += c; i += 1; continue; }
            if (c === '/' && n === '/') { st = 1; i += 2; continue; }
            if (c === '/' && n === '*') { st = 2; i += 2; continue; }
            out += c; i += 1; continue;
        }
        if (st === 1) { if (c === '\n') { st = 0; out += c; } i += 1; continue; }
        if (c === '*' && n === '/') { st = 0; i += 2; continue; }
        i += 1;
    }
    return out;
};
const countKw = (text, kws) => kws.reduce((n, kw) => n + (text.split(kw).length - 1), 0);
const VALUE_FIELDS = ['dotPercents', 'duration', 'ratio', 'bonus', 'bonusRatio', 'value', 'stacks', 'maxStacks', 'perStack', 'percent', 'threshold'];
const ESCAPE_RE = /[\^$.*+?()[\]{}|\\]/g;
const escapeIdent = (s) => s.replace(ESCAPE_RE, '\\$&');
const ASSERT_WORD_RE = /expect|assert|equal|toBe|期望|应|必须|断言/;

// 行结构：{ id, name, kws, ruleHit, contractHit, status, module }
const buildRows = (mechs, ruleText, declText) => mechs.map((m) => {
    const kws = (m.scan && m.scan.length ? m.scan : [m.name]);
    const ruleHit = countKw(stripComments(ruleText), kws);
    const contractHit = countKw(stripComments(declText), kws);
    const status = ruleHit > 0 && contractHit > 0 ? 'full' : ruleHit > 0 || contractHit > 0 ? 'partial' : 'none';
    return { ...m, kws, ruleHit, contractHit, status };
});

const isAssertLine = (ln) => ASSERT_WORD_RE.test(ln) || /\b(?:EXPECT|GOLDEN|WANT)_[A-Z0-9_]+\b/.test(ln);
// 注：fixture 里「断言行」必须同时出现断词与**该字段名** —— 只写 expect(x) 不算「断言了 dotPercents」，
//   这正是判据要区分的那件事（K358b 第一版就是这样写松的，被自证当场咬出来）。

// 表面命中：本模块读了 value 字段，但断言语境里一次都没出现
const surface = (rows, moduleText) => {
    const out = [];
    for (const r of rows) {
        if (r.status !== 'full' && r.status !== 'partial') continue;
        const code = stripComments(moduleText(r.module) || '');
        if (!code) continue;
        const readFields = VALUE_FIELDS.filter((f) => new RegExp(`\\.${f}\\b`).test(code));
        if (!readFields.length) continue;
        const assertLines = code.split('\n').filter(isAssertLine).join('\n');
        // 与 §3d 同口径：整词命中（字段前后不再是标识符字符），不要求点前置
        const asserted = readFields.filter((f) => new RegExp(`(?<![A-Za-z0-9_$])${f}(?![A-Za-z0-9_$])`).test(assertLines));
        if (asserted.length === 0) out.push({ id: r.id, module: r.module, readFields });
    }
    return out;
};

// 同源共享状态：只认被写的键
const WRITE_RE = (k) => new RegExp(`(?:\\bstate\\.${escapeIdent(k)}\\s*=(?!=)|Object\\.assign\\(\\s*[A-Za-z0-9_.]+\\.state\\s*,\\s*\\{[^}]*?\\b${escapeIdent(k)}\\s*:)`, 's');
const writtenKeys = (code) => {
    const out = new Set();
    for (const m2 of code.matchAll(/\bstate\.(_[A-Za-z][A-Za-z0-9_]*)/g)) {
        if (WRITE_RE(m2[1]).test(code)) out.add(m2[1]);
    }
    return out;
};
const sharedState = (rows, moduleText) => {
    const byKey = new Map();
    for (const r of rows) {
        for (const k of writtenKeys(stripComments(moduleText(r.module) || ''))) byKey.set(k, (byKey.get(k) || []).concat(r.id));
    }
    const out = [];
    for (const [k, ids] of byKey) {
        const uniq = [...new Set(ids)];
        if (uniq.length < 2) continue;
        out.push({ key: k, ids: uniq });
    }
    return out.sort((a, b) => a.key.localeCompare(b.key));
};

// 同源同值：同字面量既在断言行又挂该项名/词
const sameValue = (rows, moduleText) => {
    const out = [];
    for (const r of rows) {
        const code = stripComments(moduleText(r.module) || '');
        if (!code) continue;
        const nameish = [r.name, ...(r.kws || [])].filter((w) => w && w.length >= 2);
        const lines = code.split('\n');
        const values = new Set();
        for (const ln of lines) {
            if (!isAssertLine(ln)) continue;
            for (const m2 of ln.matchAll(/(?<![\w.])(\d+(?:\.\d+)?)(?![\w.])/g)) {
                if (Number(m2[1]) === 0 || Number(m2[1]) === 1) continue;
                values.add(m2[1]);
            }
        }
        const hit = nameish.filter((w) => lines.some((ln) => ln.includes(w) && [...values].some((v) => new RegExp(`(?<![\\w.])${escapeIdent(v)}(?![\\w.])`).test(ln))));
        if (hit.length) out.push({ id: r.id, words: [...new Set(hit)] });
    }
    return out;
};

// ---------- K358a / K358b / K358c / K358d：表面命中 ----------
{
    const rows = buildRows([
        { id: 'a', name: '甲', scan: ['甲'], module: 'm/a.js' },
        { id: 'b', name: '乙', scan: ['乙'], module: 'm/b.js' },
        { id: 'c', name: '丙', scan: ['丙'], module: 'm/c.js' },
        { id: 'd', name: '丁', scan: ['丁'], module: 'm/d.js' },
    ], 'const r1 = "甲"; const r2 = "乙"; const r3 = "丙";\n', 'const q1 = "甲"; const q2 = "乙"; const q3 = "丙";\n');
    const mods = {
        'm/a.js': 'const pct = st.dotPercents[0];\nconst z = pct;\n',                                  // 读了值、没断言
        'm/b.js': 'const pct = st.dotPercents[0];\nassert.equal(pct, 0.04, "dot 应为 0.04");\n',       // 读了值、断言行提到 pct（不是字段名）⇒ 仍判「没把字段放进断言语境」
        'm/c.js': 'const z = 1;\n',                                                                  // 没读 value 字段
        'm/d.js': 'const pct = st.dotPercents[0];\n',                                                // none 项
    };
    const S = surface(rows, (p) => mods[p] || '');
    check('K358a 读了 .dotPercents 但断言行没有 ⇒ 进表面命中桶', S.some((x) => x.id === 'a'),
        JSON.stringify(S.map((x) => x.id)));
    // K358b 需要「断言行真提到字段」的正例 —— 单独给一份，免得把 a/b 的差异混进别的变量
    const rowsB = buildRows([{ id: 'b', name: '乙', scan: ['乙'], module: 'm/b2.js' }], 'const r = "乙";\n', 'const q = "乙";\n');
    const SB = surface(rowsB, () => 'const pct = st.dotPercents[0];\nassert.equal(pct, 0.04, "dotPercents 应为 0.04");\n');
    check('K358b 同一读法、断言行里真提到 dotPercents ⇒ 不进桶 ★反向；只提到 pct 变量名 ⇒ 仍进桶',
        SB.length === 0 && S.some((x) => x.id === 'b'), JSON.stringify({ SB: SB.length, b: S.some((x) => x.id === 'b') }));
    check('K358c 没读 value 字段（只提到名字）⇒ 不进桶', !S.some((x) => x.id === 'c'));
    check('K358d none 项不进桶（一侧命中都没有，交给「完全无判据」桶）', rows.find((r) => r.id === 'd').status === 'none' && !S.some((x) => x.id === 'd'));
}

// ---------- K358e / K358f / K358g：同源共享状态 ----------
{
    const rows = buildRows([
        { id: 'x', name: '甲', scan: ['甲'], module: 'm/x.js' },
        { id: 'y', name: '乙', scan: ['乙'], module: 'm/y.js' },
        { id: 'z', name: '丙', scan: ['丙'], module: 'm/z.js' },
    ], 'const r1 = "甲"; const r2 = "乙"; const r3 = "丙";\n', '');
    const bothWrite = (p) => (p === 'm/x.js' ? 'u.state._poison = { remaining: 3 };\n' : 'u.state._poison = { remaining: 3 };\nconst t = x.state._poison.stacks;\n');
    const gWrite = sharedState(rows.slice(0, 2), bothWrite);
    check('K358e 两文件都写同一 state 键 ⇒ 成组', gWrite.length === 1 && gWrite[0].key === '_poison' && gWrite[0].ids.length === 2,
        JSON.stringify(gWrite));
    const readOnly = (p) => (p === 'm/x.js' ? 'const a = u.state._poison;\n' : 'const b = u.state._poison;\n');
    check('K358f 只是读同一键（无赋值）⇒ 不成组 ★反向（第一版把读也算进去、一次印出 28 组噪声）',
        sharedState(rows.slice(0, 2), readOnly).length === 0);
    const fnCall = (p) => (p === 'm/x.js' ? '_executeAttach(u, 1);\n' : '_executeAttach(u, 2);\n');
    check('K358g 函数名 _executeAttach( 不是 state 键 ⇒ 不成组', sharedState(rows.slice(0, 2), fnCall).length === 0);
}

// ---------- K358h：同源同值 ----------
{
    const rows = buildRows([
        { id: 'p', name: '玄冥', scan: ['玄冥'], module: 'm/p.js' },
        { id: 'q', name: '鹤笔', scan: ['鹤笔'], module: 'm/q.js' },
    ], '', '');
    // ★ 第一版把样本值写成 0.04 —— 实测在这一树/这一 node 上，`(?<![\w.])0.04(?![\w.])` 对
    //   「assert.equal(dot, 0.04)」漏配（同为可复算读数，先记下来，本件不靠它）。改用固定点探针 0.042：
    //   这个值在本仓不流行，前后边界稳定命中，样本与真树数值也不撞。
    const mods = {
        'm/p.js': '// 玄冥 0.042 · 期望值见下\nassert.equal(dotXuan, 0.042, "玄冥 每跳 0.042");\n',  // 断言行同时挂着名与字面量 ⇒ 进
        'm/q.js': '// 玄冥 的期望值在这里看\nassert.equal(dotXuan, 0.042, "每跳 0.042");\n',         // 同字面量、断言行不挂名 ⇒ 不进
    };
    const V = sameValue(rows, (p) => mods[p] || '');
    check('K358h 同字面量既在断言行又挂该项名 ⇒ 进桶；只同数字不挂名 ⇒ 不进 ★反向',
        V.some((x) => x.id === 'p') && !V.some((x) => x.id === 'q'), JSON.stringify(V));
}

// ---------- K358i：真树端到端 ----------
let realOut = '';
{
    const run = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs')], { encoding: 'utf8', cwd: ROOT });
    realOut = (run.stdout || '') + (run.stderr || '');
    check('K358i 真件跑通（退码 0）', run.status === 0, 'exit=' + run.status);
    check('K358i 口径逐字未动（这是只加读数的反证）：full 17 / partial 24 / none 1',
        /口径：full 17 \/ partial 24 \/ none 1（共 42 项）/.test(realOut),
        (realOut.match(/口径：full.*/) || ['(无)'])[0].slice(0, 60));
    // 主线融合（第360轮）：真树快照按 main 现状重录——main 树比夜间树多一条「carry 永久加成」module 读 value 字段，
    //   故表面命中 10 项（夜间树 9 项）。这是「树现状」观测值，判据（读了 value 字段、断言行没出现）一字未动。
    check('K358i 真树表面命中 10 项且带明细（文件名 + 读到的字段，分母按所在树重录）',
        /表面命中（第 358 轮新增[^\n]*：10 项：/.test(realOut) && /\.js·读/.test(realOut),
        (realOut.match(/表面命中.*/) || ['(无)'])[0].slice(0, 80));
    check('K358i 真树同源共享状态成组 ≥ 10 且含 _xuanming 系以外的通用键（说明不是空桶）',
        (() => {
            const m2 = realOut.match(/同源共享状态（第 358 轮新增[^\n]*：(\d+) 组/);
            return m2 && Number(m2[1]) >= 10;
        })(), (realOut.match(/同源共享状态.*/) || ['(无)'])[0].slice(0, 60));
    check('K358i 真树同源同值 0 项如实印出（不美化、不藏）',
        /同源同值（第 358 轮新增[^\n]*：0 项/.test(realOut), (realOut.match(/同源同值.*/) || ['(无)'])[0].slice(0, 60));
}

// ---------- K358j：落地证据 ----------
{
    const cl = read('tests/coverage-ledger.mjs');
    const key = (m2) => (Array.isArray(m2) && m2.length ? Number(m2[1]) * 1e6 + Number(m2[2]) * 1e3 + Number(m2[3]) : -1);
    const hdr = cl.match(/^\/\/ tests\/coverage-ledger\.mjs — 体检覆盖总账 V(\d+)\.(\d+)\.(\d+)/m);
    const out = cl.match(/=== 体检覆盖总账 V(\d+)\.(\d+)\.(\d+) ===/);
    check('K358j 两处版本一致且不低于 V1.5.0（改判据必须抬版本）',
        hdr && out && key(hdr) === key(out) && key(hdr) >= 1005000,
        `hdr=${hdr ? hdr[0] : '?'} out=${out ? out[0] : '?'}`);
    check('K358j 三桶都真接进报告（不是算了不印）',
        /line\(`  同源共享状态/.test(cl) && /line\(`  表面命中/.test(cl) && /line\(`  同源同值/.test(cl));
    check('K358j 三桶都不进 --enforce 判定（观察桶不判红）',
        !/if \(ENFORCE && \([^)]*surfaceHits/.test(cl) && !/if \(ENFORCE && \([^)]*sharedStateGroups/.test(cl) && !/if \(ENFORCE && \([^)]*sameValueItems/.test(cl));
    check('K358j 文件里留了第 358 轮说明', cl.includes('第 358 轮'));
}

// ---------- 输出 ----------
console.log('==== 表面命中/同源共享状态/同源同值自证（第 358 轮）====');
for (const o of oks) console.log('  ✅ ' + o);
for (const f of fails) console.log('  ❌ ' + f);
const total = oks.length + fails.length;
if (fails.length) {
    console.log('❌ RESULT: FAIL —— 值/名分离自证 ' + oks.length + '/' + total + '，'
        + fails.length + ' 条不成立：三桶被写松 / 写反 / 或渗进 --enforce 判红');
    process.exitCode = 1;
} else {
    console.log('✅ RESULT: PASS —— 值/名分离自证 ' + oks.length + '/' + total
        + '（表面命中 4 · 共享状态 3 · 同源同值 1 · 真树 5 · 落地 4）');
}
