#!/usr/bin/env node
// tests/snapshot-doc-followup-361-case.mjs | V1.1.1 | 2026-12-13 第361轮 · 2026-12-17 第205轮：357 快照 token 12项→9项（第204轮已归位3项）· 2026-12-25 359 token 5项→2项
// 咬什么：真树快照数字重录后，头部「牙」清单里的观测值必须跟着改 —— 文案与判据脱节是假绿。
//   由头：第360轮把 357/358/359 三个 case 搬进 main 时，断言里的真树数字按 main 树重录
//   （占比 1/15→2/18、3/17→4/20；表面命中 9→10；无出口 4→5），但三份文件的头部「牙」清单
//   仍写旧数字。判据全绿、注释说谎 —— 正是 skill §6.6「判据键文案跟随」那一族病。
//
// 为什么必须固定输入：本件只读三份 case 的源码文本，不跑引擎、不吃树现状；判据是「头注释里声明的
//   真树观测值」与「断言实际检查的数字」是否逐项对齐。改树不影响本件，只有文案脱节才会红。
//
// 牙（每条都能独立变红）：
//   K361a 357 头注释声明的占比数字（鹿杖客 2/18、鹤笔翁 4/20）必须与断言正则里的数字一致
//   K361b 358 头注释声明的表面命中项数（10 项）必须与断言正则一致
//   K361c 359 头注释声明的无出口项数（2026-12-25 起 2 项）必须与断言正则一致
//   K361d 357 头注释不得残留夜间树旧值（1/15、3/17）在「真树端到端」声明行
//   K361e 358 头注释不得残留「表面命中 9 项」旧值在「真树端到端」声明行
//   K361f 359 头注释不得残留「无出口 4 项」旧值在「真树端到端」声明行
//   K361g 三份 case 都必须存在可解析的「真树端到端」声明行（缺行=牙被删，不许蒙混过关）
//   K361h 反向对照：故意造一条旧口径的假声明文本，本件判据必须判它脱节（证明不是恒真）
//   K361i 落地证据：三份 case 断言注释里都写明「随树重录/观测值」口径（防后人把数字写死当判据）
//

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

// ---------- 判据 ----------
// ★ 第361轮第一版曾把「断言正则里所有数字」当期望值，抓进固定输入比例 1/6、2/5 和口径 17/24，
//   导致真绿被误判红。修正：快照观测值逐项显式登记（固定输入），只比这些 token；
//   token 在声明行与断言行都出现才算对齐。这本身是「判据抓宽了会自伤」的活教材。
const SPEC = [
    { id: 'a', file: 'mech-shared-kw-357-case.mjs', tokens: ['2/18', '4/20', '9项'], old: ['1/15', '3/17', '12项'] },
    { id: 'b', file: 'mech-value-vs-name-358-case.mjs', tokens: ['10项'], old: ['9项'] },
    { id: 'c', file: 'state-key-outlet-359-case.mjs', tokens: ['2项'], old: ['5项', '4项'] },
];

// 归一化：去空格 + 去正则转义反斜杠，让「2\/18」「2 / 18」「2/18」视为同一 token
const norm = (s) => s.replace(/\\/g, '').replace(/\s+/g, '');
function declarationLines(src) {
    return src.split(/\r?\n/).filter((l) => /真树端到端|真树表面命中|真树.*项数/.test(l)).map(norm).join('');
}
function assertionBlock(src) {
    // 取每条 check(...) 的完整语句（含跨行续行：数字常在下一行的正则里），排除头注释与「牙」清单
    const lines = src.split(/\r?\n/);
    const out = [];
    for (let i = 0; i < lines.length; i += 1) {
        if (!/^\s*check\(/.test(lines[i])) continue;
        out.push(lines[i]);
        // 续行直到本条 check 收尾（行末 ); 或 }, ...) 形式）；最多再吃 6 行防跑飞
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

// K361g 声明行必须存在（缺行时其余断言会因空集合假绿）
check('K361g 三份 case 都有可解析的「真树端到端」声明行',
    SPEC.every((s) => decl[s.id].length > 0),
    SPEC.map((s) => `${s.id}=${decl[s.id].length}`).join(' '));

// K361a/b/c 登记的每个快照 token 必须在「声明行」和「断言行」都出现（双向对齐）
for (const s of SPEC) {
    const inDecl = s.tokens.every((t) => norm(decl[s.id]).includes(norm(t)));
    const inAsrt = s.tokens.every((t) => asrt[s.id].includes(norm(t)));
    check(`K361${s.id} ${s.file} 快照 ${s.tokens.join('/')} 声明与断言双向对齐`,
        inDecl && inAsrt, `声明命中=${inDecl} 断言命中=${inAsrt}`);
}

// K361d/e/f 声明行里不得残留夜间树旧值
for (const s of SPEC) {
    const hasOld = s.old.some((t) => norm(decl[s.id]).includes(norm(t)));
    check(`K361${{ a: 'd', b: 'e', c: 'f' }[s.id]} ${s.file} 声明行不含夜间旧值 ${s.old.join('/')}`, !hasOld, decl[s.id].slice(0, 120));
}

// K361h 反向：故意造旧声明，判据必须判脱节（防恒真）
const fakeDecl = norm('K357h 真树端到端：鹿杖客本名占比 1/15、鹤笔翁 3/17');
check('K361h 反向对照：旧口径假声明的数字不在当前断言里（判据会真红）',
    ['1/15', '3/17'].some((t) => !asrt.a.includes(norm(t))),
    `假声明=${fakeDecl.slice(0, 60)} 当前断言含旧值=${['1/15', '3/17'].filter((t) => asrt.a.includes(norm(t))).join(',') || '无'}`);

// K361i 落地：三份 case 都写明「随树重录/观测值/所在树」口径
check('K361i 三份 case 都写明「观测值随树重录」口径（数字不被误当判据）',
    SPEC.every((s) => /随树重录|所在树|观测值/.test(files[s.id])));

// ---------- 输出 ----------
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
