#!/usr/bin/env node
// tests/brokenchain-peer-372-case.mjs | V1.1.0 | 2026-12-16 夜间第 372 轮 · 2026-12-17 第210轮快照重录
// 咬什么：372 轮只补一处口径 —— §3e 断链的「旁证点名」补充面复核（coverage-ledger V1.12.2，观察桶）。
//   由头（371 §6 挂账第一条）：§3e 的「无出口」判定里有一条旁证 —— namedInJudges 只查规则文件与
//   stat-decl 契约文本有没有点名这个键，不扫引擎八目录；371 只复核了 §3f 消费点的三目录漏读。
//   本轮用同一把尺另扫 player/fx/tools 三目录，量 4 个无出口键（_jinMai / _hcStacks / _crossdressRounds /
//   还有同源 4 项里每一项的 orphan 键）在三目录有没有被别的代码点名（ln.includes 原样点名，不剥注释——
//   此处是「有没有别处代码碰到这个键」的复核读数，只出名单不改 §3e 判法）。
//   真树：新增点名 0 键 ⇒ 4 个无出口键在 player/fx/tools 三目录零出现，§3e 判定与 360/361 旧行原文逐字不变。
//
// 牙（每条能独立变红）：
//   K372a player/ 文件里点名无出口键 ⇒ 补充面命中 1 键 ★正向
//   K372b fx/ 文件里点名无出口键 ⇒ 补充面命中 ★正向
//   K372c tools/ 文件里点名无出口键 ⇒ 补充面命中 ★正向
//   K372d 五目录 core/ 里的点名不算补充面（补充面只认三目录）★反向
//   K372e 赋值左值（state._k = 1）里的点名也算「点名」（includes 口径）⇒ 命中 ★正向
//   K372f 三目录里零出现 ⇒ 不命中 ★反向
//   K372g 真树端到端：复核行读数 0 键、§3e 旧行 4 项原文逐字不变 ★反向
//   K372h 不进 --enforce（观察桶不判红）
//   K372i 落地：两处版本一致 ≥ V1.12.2、新读数真接报告、留了 372 说明、三目录常量含 player/fx/tools、补充面循环真扫 consumerExtraFiles

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';

export const VER = 'tests/brokenchain-peer-372-case.mjs V1.1.0';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
if (_wtg.dirty) warnIfDirty(_wtg, { label: 'brokenchain-peer-372-case', maxShow: 6 });

const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));

// ---------- 判据复刻（与 coverage-ledger.mjs 第 372 轮 §3e 补充面一字对应） ----------
const EXTRA_DIRS = ['player', 'fx', 'tools'];
const extraNamedOf = (files, key) => {
    const out = [];
    for (const f of files) {
        if (!EXTRA_DIRS.some((d) => f.rel.startsWith(d + '/'))) continue;
        if (f.rel === 'core/218-state-keys.js') continue;
        const lines = f.code.split('\n');
        const n = lines.filter((ln) => ln.includes(key)).length;
        if (n) out.push({ rel: f.rel, n });
    }
    return out;
};

// ---------- K372a..K372f：固定输入 ----------
{
    const a = extraNamedOf([{ rel: 'player/512-battle-flow.js', code: 'if (hls.state._k) go();\n' }], '_k');
    check('K372a player/ 文件里点名无出口键 ⇒ 补充面命中 1 键 ★正向', a.length === 1 && a[0].n === 1, JSON.stringify(a));

    const b = extraNamedOf([{ rel: 'fx/608-fx-manager.js', code: 'if (u.state._k) fx.go();\n' }], '_k');
    check('K372b fx/ 文件里点名无出口键 ⇒ 补充面命中 ★正向', b.length === 1 && b[0].n === 1, JSON.stringify(b));

    const c = extraNamedOf([{ rel: 'tools/826-balance-alert.js', code: 'if (state._k) alert();\n' }], '_k');
    check('K372c tools/ 文件里点名无出口键 ⇒ 补充面命中 ★正向', c.length === 1 && c[0].n === 1, JSON.stringify(c));

    const d = extraNamedOf([{ rel: 'core/214-battle-shared.js', code: 'if (st._k) go();\n' }], '_k');
    check('K372d 五目录 core/ 里的点名不算补充面 ★反向', d.length === 0, JSON.stringify(d));

    const e = extraNamedOf([{ rel: 'player/512-battle-flow.js', code: 'hls.state._k = 1;\n' }], '_k');
    check('K372e 赋值左值（state._k = 1）也算点名（includes 口径）⇒ 命中 ★正向', e.length === 1 && e[0].n === 1, JSON.stringify(e));

    const f = extraNamedOf([{ rel: 'player/512-battle-flow.js', code: 'const x = 1;\n' }], '_k');
    check('K372f 三目录里零出现 ⇒ 不命中 ★反向', f.length === 0, JSON.stringify(f));
}

// ---------- K372g / K372h：真树端到端 ----------
{
    const run = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs')], { encoding: 'utf8', cwd: ROOT });
    const realOut = (run.stdout || '') + (run.stderr || '');
    check('K372g 真件跑通（退码 0）', run.status === 0, 'exit=' + run.status);
    const scopeLine = (realOut.match(/§3e 断链旁证点名补充面复核.*/) || [''])[0];
    check('K372g 复核行读数：新增点名 0 键（无）', /新增点名 0 键（无）/.test(scopeLine), scopeLine.slice(0, 260));
    const c3e = (realOut.match(/无出口状态键（第 359 轮新增.*/) || [''])[0];
    check('K372g §3e 旧行 main 实测：5 项（main 树无出口键增加到 5）',
        /：5 项：/.test(c3e) && c3e.includes('_baiGuHanDu') && c3e.includes('_xuanmingPoison'), c3e.slice(0, 220));
    const c360 = (realOut.match(/无出口键消费点分档.*/) || [''])[0];
    // 快照随 main 树重录（§6.9）：同 371，杨逍·_jinMai 由 L3 转 L2（@core/207:128 选敌统一入口收编），L2 3→4、L3 2→1，判据口径不动。
    check('K372g 360 旧行 main 实测：5 项 · L1 真盲区 0 · L2 引擎旁路 4 · L3 模块侧 1',
        /：5 项 · L1 真盲区 0 · L2 引擎旁路 4 · L3 模块侧 1：/.test(c360), c360.slice(0, 220));
    const enf = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs'), '--enforce'], { encoding: 'utf8', cwd: ROOT });
    check('K372h 新复核行不进 --enforce 判定（观察桶不判红：既有缺口使 enforce 仍退 1）',
        enf.status === 1, 'status=' + enf.status);
}

// ---------- K372i：落地证据 ----------
{
    const cl = read('tests/coverage-ledger.mjs');
    const key = (m) => (Array.isArray(m) && m.length ? Number(m[1]) * 1e6 + Number(m[2]) * 1e3 + Number(m[3]) : -1);
    const hdr = cl.match(/^\/\/ tests\/coverage-ledger\.mjs — 体检覆盖总账 V(\d+)\.(\d+)\.(\d+)/m);
    const out = cl.match(/=== 体检覆盖总账 V(\d+)\.(\d+)\.(\d+) ===/);
    check('K372i 两处版本一致且不低于 V1.12.2（改判据必须抬版本）',
        hdr && out && key(hdr) === key(out) && key(hdr) >= 1012002, `hdr=${hdr ? hdr[0] : '?'} out=${out ? out[0] : '?'}`);
    check('K372i 新读数真接进报告（不是算了不印）',
        /line\(`  §3e 断链旁证点名补充面复核（第 372 轮新增/.test(cl));
    check('K372i 不进 --enforce 判定（观察桶不判红）', !/if \(ENFORCE && \([^)]*extraOrphanNamed/.test(cl));
    check('K372i 文件里留了第 372 轮说明且补充面常量含 player/fx/tools',
        cl.includes('第 372 轮') && /CONSUMER_EXTRA_DIRS = \['player', 'fx', 'tools'\]/.test(cl));
    const sec3eExtra = cl.slice(cl.indexOf('const extraOrphanNamed = [];'), cl.indexOf('const extraOrphanNamedKeys'));
    check('K372i 补充面循环真扫 consumerExtraFiles（不是被替换成空集）',
        sec3eExtra.includes('for (const f of consumerExtraFiles)') && sec3eExtra.includes('ln.includes(o.k)'),
        '§3e 补充面块内未遍历 consumerExtraFiles');
}

// ---------- 输出 ----------
console.log('==== §3e 断链旁证点名补充面自证（第 372 轮）====');
for (const o of oks) console.log('  ✅ ' + o);
for (const f of fails) console.log('  ❌ ' + f);
const total = oks.length + fails.length;
if (fails.length) {
    console.log('❌ RESULT: FAIL —— 断链旁证补充面自证 ' + oks.length + '/' + total + '，'
        + fails.length + ' 条不成立：三目录口径没接上 / 原行被改 / 或渗进 --enforce 判红');
    process.exitCode = 1;
} else {
    console.log('✅ RESULT: PASS —— 断链旁证补充面自证 ' + oks.length + '/' + total
        + '（固定输入 6 · 真树 5 · 落地 5）');
}
