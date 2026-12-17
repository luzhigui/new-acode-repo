#!/usr/bin/env node
// tests/consumers-scope-371-case.mjs | V1.2.0 | 2026-12-16 夜间第 371 轮 · 2026-12-17 第210轮快照重录 · 第205轮死键清理后重录（全仓零读 1→0）
// 咬什么：371 轮只补一处口径 —— 369 §3f 的消费点扫描面（coverage-ledger V1.12.1 §3f 补充面复核，观察桶）。
//   由头（370 §6 挂账第一条）：§3j 在 370 已把扫描面从五目录（core/modules/render/ui/infra）补到八目录
//   （+player/fx/tools），但 §3f 的 consumersOfKey / consumerFiles 仍只扫五目录（360 起原口径没动过）。
//   本轮沿用同一把尺 lineReadsKey，另扫 player/fx/tools 三目录做复核读数（只出名单、不改 L1/L2/L3 原判）。
//   真树：新增命中 0 键 ⇒ 360 无出口键 4 项（L1 0 / L2 2 / L3 2）与 368 W4 组（ext-core 1 / ext-module 1 /
//         write-only 1）的档位在八目录口径下不受影响，旧行文字一字未动。
//
// 牙（每条能独立变红）：
//   K371a player/ 文件里点式读 ⇒ 补充面命中 1 键 ★正向
//   K371b fx/ 文件里点式读 ⇒ 补充面命中 ★正向
//   K371c tools/ 文件里点式读 ⇒ 补充面命中 ★正向
//   K371d 五目录 core/ 里的读不算补充面（补充面只认三目录）★反向
//   K371e 赋值左值（state._k = 1）在 player/ 里不算读 ⇒ 不命中 ★反向
//   K371f 注释里的读点（// state._k）不算 ⇒ 不命中 ★反向
//   K371g 真树端到端：复核行读数 0 键、原 360 行 / 368 行原文逐字不变 ★反向
//   K371h 不进 --enforce（观察桶不判红）
//   K371i 落地：两处版本一致 ≥ V1.12.1、新读数真接报告、留了 371 说明、三目录常量含 player/fx/tools

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';

export const VER = 'tests/consumers-scope-371-case.mjs V1.2.0';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
if (_wtg.dirty) warnIfDirty(_wtg, { label: 'consumers-scope-371-case', maxShow: 6 });

const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));

// ---------- 判据复刻（与 coverage-ledger.mjs §3f 第 371 版一字对应） ----------
const ESCAPE_RE = /[\^$.*+?()[\]{}|\\]/g;
const escapeIdent = (s) => s.replace(ESCAPE_RE, '\\$&');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/[^\n]*/g, '');
const lineReadsKey = (ln, key) => {
    const esc = escapeIdent(key);
    const hit = new RegExp(`\\.${esc}(?![A-Za-z0-9_$])`);
    if (!hit.test(ln)) return false;
    const rhs = ln.replace(new RegExp(`\\.${esc}\\s*=(?!=)`, 'g'), '.ASSIGNED');
    return hit.test(rhs);
};
const EXTRA_DIRS = ['player', 'fx', 'tools'];
const extraHitsOf = (files, key) => {
    const out = [];
    for (const f of files) {
        if (!EXTRA_DIRS.some((d) => f.rel.startsWith(d + '/'))) continue;
        if (f.rel === 'core/218-state-keys.js') continue;
        const lines = stripComments(f.code).split('\n');
        const n = lines.filter((ln) => lineReadsKey(ln, key)).length;
        if (n) out.push({ rel: f.rel, n });
    }
    return out;
};

// ---------- K371a..K371f：固定输入 ----------
{
    const a = extraHitsOf([{ rel: 'player/512-battle-flow.js', code: 'if (hls.state._k) go();\n' }], '_k');
    check('K371a player/ 文件里点式读 ⇒ 补充面命中 1 键 ★正向', a.length === 1 && a[0].n === 1, JSON.stringify(a));

    const b = extraHitsOf([{ rel: 'fx/608-fx-manager.js', code: 'if (u.state._k) fx.go();\n' }], '_k');
    check('K371b fx/ 文件里点式读 ⇒ 补充面命中 ★正向', b.length === 1 && b[0].n === 1, JSON.stringify(b));

    const c = extraHitsOf([{ rel: 'tools/826-balance-alert.js', code: 'if (state._k) alert();\n' }], '_k');
    check('K371c tools/ 文件里点式读 ⇒ 补充面命中 ★正向', c.length === 1 && c[0].n === 1, JSON.stringify(c));

    const d = extraHitsOf([{ rel: 'core/214-battle-shared.js', code: 'if (st._k) go();\n' }], '_k');
    check('K371d 五目录 core/ 里的读不算补充面 ★反向', d.length === 0, JSON.stringify(d));

    const e = extraHitsOf([{ rel: 'player/512-battle-flow.js', code: 'hls.state._k = 1;\n' }], '_k');
    check('K371e 赋值左值（state._k = 1）在 player/ 里不算读 ⇒ 不命中 ★反向', e.length === 0, JSON.stringify(e));

    const f = extraHitsOf([{ rel: 'player/512-battle-flow.js', code: '// if (state._k) go();\nconst x = 1;\n' }], '_k');
    check('K371f 注释里的读点不算 ⇒ 不命中 ★反向', f.length === 0, JSON.stringify(f));
}

// ---------- K371g：真树端到端 ----------
{
    const run = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs')], { encoding: 'utf8', cwd: ROOT });
    const realOut = (run.stdout || '') + (run.stderr || '');
    check('K371g 真件跑通（退码 0）', run.status === 0, 'exit=' + run.status);
    const scopeLine = (realOut.match(/§3f 消费点补充面复核.*/) || [''])[0];
    check('K371g 复核行读数：新增命中 0 键（无）', /新增命中 0 键（无）/.test(scopeLine), scopeLine.slice(0, 260));
    const c360 = (realOut.match(/无出口键消费点分档.*/) || [''])[0];
    // 快照随 main 树重录（§6.9）：main 树 §3f 现为 5 项；杨逍·_jinMai 因状态查询收编由 L3 模块侧转 L2 引擎旁路（@core/207:128），L2 3→4、L3 2→1，判据口径不动。
    check('K371g 360 旧行 main 实测：5 项 · L1 真盲区 0 · L2 引擎旁路 4 · L3 模块侧 1',
        /：5 项 · L1 真盲区 0 · L2 引擎旁路 4 · L3 模块侧 1：/.test(c360), c360.slice(0, 220));
    const c368 = (realOut.match(/W4 组内零读 3 组逐组拆.*/) || [''])[0];
    // 快照随 main 树重录（§6.9）：第205轮删 5 个零读死键后 全仓零读 1→0，判据口径不动。
    check('K371g 368 旧行原文不变：全仓零读 0 · 组外有读 2（核心 1 / 组外模块 1 / 界面 0）',
        /全仓零读 0 · 组外有读 2（核心 1 \/ 组外模块 1 \/ 界面 0）/.test(c368), c368.slice(0, 220));
    const enf = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs'), '--enforce'], { encoding: 'utf8', cwd: ROOT });
    check('K371h 新复核行不进 --enforce 判定（观察桶不判红：既有缺口使 enforce 仍退 1）',
        enf.status === 1, 'status=' + enf.status);
}

// ---------- K371i：落地证据 ----------
{
    const cl = read('tests/coverage-ledger.mjs');
    const key = (m) => (Array.isArray(m) && m.length ? Number(m[1]) * 1e6 + Number(m[2]) * 1e3 + Number(m[3]) : -1);
    const hdr = cl.match(/^\/\/ tests\/coverage-ledger\.mjs — 体检覆盖总账 V(\d+)\.(\d+)\.(\d+)/m);
    const out = cl.match(/=== 体检覆盖总账 V(\d+)\.(\d+)\.(\d+) ===/);
    check('K371i 两处版本一致且不低于 V1.12.1（改判据必须抬版本）',
        hdr && out && key(hdr) === key(out) && key(hdr) >= 1012001, `hdr=${hdr ? hdr[0] : '?'} out=${out ? out[0] : '?'}`);
    check('K371i 新读数真接进报告（不是算了不印）',
        /line\(`  §3f 消费点补充面复核（第 371 轮新增/.test(cl));
    check('K371i 不进 --enforce 判定（观察桶不判红）', !/if \(ENFORCE && \([^)]*extraConsumerHits/.test(cl));
    check('K371i 文件里留了第 371 轮说明且补充面常量含 player/fx/tools',
        cl.includes('第 371 轮') && /CONSUMER_EXTRA_DIRS = \['player', 'fx', 'tools'\]/.test(cl));
}

// ---------- 输出 ----------
console.log('==== §3f 消费点补充面自证（第 371 轮）====');
for (const o of oks) console.log('  ✅ ' + o);
for (const f of fails) console.log('  ❌ ' + f);
const total = oks.length + fails.length;
if (fails.length) {
    console.log('❌ RESULT: FAIL —— 消费点补充面自证 ' + oks.length + '/' + total + '，'
        + fails.length + ' 条不成立：三目录口径没接上 / 原行被改 / 或渗进 --enforce 判红');
    process.exitCode = 1;
} else {
    console.log('✅ RESULT: PASS —— 消费点补充面自证 ' + oks.length + '/' + total
        + '（固定输入 6 · 真树 5 · 落地 4）');
}
