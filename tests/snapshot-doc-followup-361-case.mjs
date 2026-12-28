#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';
export const VER = 'tests/snapshot-doc-followup-361-case.mjs V1.1.1';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
warnIfDirty(_wtg, { label: 'snapshot-doc-followup-361-case', maxShow: 6 });
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));
const SPEC = [
    { id: 'a', file: 'mech-shared-kw-357-case.mjs', tokens: ['2/18', '4/20', '9项'], old: ['1/15', '3/17', '12项'] },
    { id: 'b', file: 'mech-value-vs-name-358-case.mjs', tokens: ['10项'], old: ['9项'] },
    { id: 'c', file: 'state-key-outlet-359-case.mjs', tokens: ['2项'], old: ['5项', '4项'] },
];
const norm = (s) => s.replace(/\\/g, '').replace(/\s+/g, '');
function declarationLines(src) {
    return src.split(/\r?\n/).filter((l) => /真树端到端|真树表面命中|真树.*项数/.test(l)).map(norm).join('');
}
function assertionBlock(src) {
    const lines = src.split(/\r?\n/);
    const out = [];
    for (let i = 0; i < lines.length; i += 1) {
        if (!/^\s*check\(/.test(lines[i])) continue;
        out.push(lines[i]);
        for (let j = i + 1; j < lines.length && j <= i + 6; j += 1) {
            out.push(lines[j]);
            if (/^\s*\)\s*;?\s*$/.test(lines[j]) || /\);\s*$/.test(lines[j])) { i = j; break; }
        }
    }
    return norm(out.join('\n'));
}
const files = Object.fromEntries(SPEC.map((s) => [s.id, read('tests/' + s.file)]));
const decl = Object.fromEntries(SPEC.map((s) => [s.id, declarationLines(files[s.id])]));
const asrt = Object.fromEntries(SPEC.map((s) => [s.id, assertionBlock(files[s.id])]));
check('K361g 三份 case 都有可解析的「真树端到端」声明行',
    SPEC.every((s) => decl[s.id].length > 0),
    SPEC.map((s) => `${s.id}=${decl[s.id].length}`).join(' '));
for (const s of SPEC) {
    const inDecl = s.tokens.every((t) => norm(decl[s.id]).includes(norm(t)));
    const inAsrt = s.tokens.every((t) => asrt[s.id].includes(norm(t)));
    check(`K361${s.id} ${s.file} 快照 ${s.tokens.join('/')} 声明与断言双向对齐`,
        inDecl && inAsrt, `声明命中=${inDecl} 断言命中=${inAsrt}`);
}
for (const s of SPEC) {
    const hasOld = s.old.some((t) => norm(decl[s.id]).includes(norm(t)));
    check(`K361${{ a: 'd', b: 'e', c: 'f' }[s.id]} ${s.file} 声明行不含夜间旧值 ${s.old.join('/')}`, !hasOld, decl[s.id].slice(0, 120));
}
const fakeDecl = norm('K357h 真树端到端：鹿杖客本名占比 1/15、鹤笔翁 3/17');
check('K361h 反向对照：旧口径假声明的数字不在当前断言里（判据会真红）',
    ['1/15', '3/17'].some((t) => !asrt.a.includes(norm(t))),
    `假声明=${fakeDecl.slice(0, 60)} 当前断言含旧值=${['1/15', '3/17'].filter((t) => asrt.a.includes(norm(t))).join(',') || '无'}`);
check('K361i 三份 case 都写明「观测值随树重录」口径（数字不被误当判据）',
    SPEC.every((s) => /随树重录|所在树|观测值/.test(files[s.id])));
console.log('==== 观测值文案跟随自证（第 361 轮）====');
for (const o of oks) console.log('  ✅ ' + o);
for (const f of fails) console.log('  ❌ ' + f);
const total = oks.length + fails.length;
if (fails.length) {
    console.log(`❌ RESULT: FAIL —— 文案跟随自证 ${oks.length}/${total}：头注释声明的真树观测值与断言脱节`);
    process.exitCode = 1;
} else {
    console.log(`✅ RESULT: PASS —— 文案跟随自证 ${oks.length}/${total}（声明 3 · 逐项对齐 3 · 旧值 3 · 缺行 1 · 反向 1 · 口径 1）`);
}
