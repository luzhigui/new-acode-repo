#!/usr/bin/env node
// tests/regkeys-scope-370-case.mjs | V1.2.1 | 2026-12-16 夜间第 370 轮 · 2026-12-17 第210/212轮两次快照重录 · 第205轮七键清理后重录
// 咬什么：370 轮只补两处口径 —— 369 §3j 的「全仓」扫描面与访问形态（coverage-ledger V1.12.0，观察桶）。
//   由头：369 把 154 个登记键分了 A/B/C/D 四档，标称「全仓」但实际只扫 CONSUMER_DIRS 五目录
//   （core/modules/render/ui/infra），漏掉 player/（13 个 js）、fx/（20 个）、tools/（25 个）；
//   369 日志正文自己写着「player/512:224 由瞄准窗写回」，表里却把 _hlsAimHoldMs 写数记成 1 —— 正是缺口。
//   本轮：§3j 扫八目录（加 player/fx/tools），访问形态从仅点式补到 点式 / 方括号 / 解构 / in 四形。
//   真树：17 键新增命中（读 +22 / 写 +26 / 字面量 +11），四档总数与 7 键档位不变；
//         B 档唯一写数变化 _hlsAimHoldMs 写 1→2（modules/319:344 清 0 + player/512:224 写回）；
//         方括号 / 解构 / in 三种新形态在八目录真树 154 键全零命中。
//
// 牙（每条能独立变红）：
//   K370a player/ 文件里点式写 ⇒ B 仅写（旧五目录口径会落 D）★正向
//   K370b fx/ 文件里点式读 ⇒ A 有读 ★正向
//   K370c tools/ 文件里 Object.assign 字面量 ⇒ C 仅字面量 ★正向
//   K370d 方括号读 `state['_k']` ⇒ A 有读 ★正向
//   K370e 方括号写 `state["_k"] = 1` ⇒ B 仅写（写 1 读 0，不能算读）★反向
//   K370f 解构读 `const { _k } = state` ⇒ A 有读 ★正向
//   K370g `'_k' in state` ⇒ A 有读 ★正向
//   K370h 注释里的方括号/解构不算 ⇒ D 零出现 ★反向
//   K370i 混合行 `state._k = state['_k'] + 1` ⇒ 读 1 写 1（A）★正向
//   K370j..o 真树端到端：四档总数 · _hlsAimHoldMs 写 2 · 其余 6 键档位不变 · 复核行五数 · 逐键 7 项
//   K370p 不进 --enforce（观察桶不判红）
//   K370q 落地：两处版本一致 ≥ V1.12.0、新读数真接报告、留 370 说明、扫描面含 player/fx/tools

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';

export const VER = 'tests/regkeys-scope-370-case.mjs V1.2.1';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
if (_wtg.dirty) warnIfDirty(_wtg, { label: 'regkeys-scope-370-case', maxShow: 6 });

const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));

// ---------- 判据复刻（与 coverage-ledger.mjs §3j 第 370 版一字对应） ----------
const ESCAPE_RE = /[\^$.*+?()[\]{}|\\]/g;
const escapeIdent = (s) => s.replace(ESCAPE_RE, '\\$&');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/[^\n]*/g, '');
const classifyKeys = (files, key) => {
    const esc = escapeIdent(key);
    const dotRe = new RegExp(`\\.${esc}(?![A-Za-z0-9_$])`);
    const dotAssRe = new RegExp(`\\.${esc}\\s*=(?!=)`, 'g');
    const brRe = new RegExp(`\\[\\s*(['"\`])${esc}\\1\\s*\\]`);
    const brAssRe = new RegExp(`\\[\\s*(['"\`])${esc}\\1\\s*\\]\\s*=(?!=)`, 'g');
    const destrRe = new RegExp(`\\{[^{}]*?(?<![A-Za-z0-9_$])${esc}(?![A-Za-z0-9_$])[^{}]*?\\}\\s*=(?!=)`, 'g');
    const inRe = new RegExp(`(['"\`])${esc}\\1\\s+in\\b`);
    const litRe = new RegExp(`(?<![A-Za-z0-9_$])${esc}\\s*:`);
    let dotReads = 0; let dotWrites = 0; let brReads = 0; let brWrites = 0; let destrReads = 0; let inReads = 0; let litHits = 0;
    for (const f of files) {
        for (const ln of stripComments(f.code).split('\n')) {
            if (dotRe.test(ln)) {
                const rhs = ln.replace(dotAssRe, '.ASSIGNED');
                if (dotRe.test(rhs)) dotReads += 1; else dotWrites += 1;
            }
            if (brRe.test(ln)) {
                const rhs = ln.replace(brAssRe, '.ASSIGNED');
                if (brRe.test(rhs)) brReads += 1; else brWrites += 1;
            }
            if (inRe.test(ln)) inReads += 1;
            if (litRe.test(ln)) litHits += 1;
        }
        destrReads += (stripComments(f.code).match(destrRe) || []).length;
    }
    const reads = dotReads + brReads + destrReads + inReads;
    const writes = dotWrites + brWrites;
    const kind = reads > 0 ? 'A' : (writes > 0 ? 'B' : (litHits > 0 ? 'C' : 'D'));
    return { kind, reads, writes, litHits };
};

// ---------- K370a..K370i：固定输入 ----------
{
    const F = (rel, code) => [{ rel, code }];

    const a = classifyKeys(F('player/512-battle-flow.js', 'hls.state._k = true;\n'), '_k');
    check('K370a player/ 文件里点式写 ⇒ B 仅写（写 1 读 0）★正向',
        a.kind === 'B' && a.reads === 0 && a.writes === 1, JSON.stringify(a));

    const b = classifyKeys(F('fx/608-fx-manager.js', 'if (u.state._k) fx.go();\n'), '_k');
    check('K370b fx/ 文件里点式读 ⇒ A 有读 ★正向',
        b.kind === 'A' && b.reads === 1 && b.writes === 0, JSON.stringify(b));

    const c = classifyKeys(F('tools/826-balance-alert.js', 'Object.assign(u.state, { _k: 1 });\n'), '_k');
    check('K370c tools/ 文件里 Object.assign 字面量 ⇒ C 仅字面量 ★正向',
        c.kind === 'C' && c.reads === 0 && c.writes === 0 && c.litHits === 1, JSON.stringify(c));

    const d = classifyKeys(F('core/210-battle-round.js', "if (u.state['_k']) go();\n"), '_k');
    check("K370d 方括号读 state['_k'] ⇒ A 有读 ★正向",
        d.kind === 'A' && d.reads === 1 && d.writes === 0, JSON.stringify(d));

    const e = classifyKeys(F('core/210-battle-round.js', 'u.state["_k"] = 1;\n'), '_k');
    check('K370e 方括号写 state["_k"] = 1 ⇒ B 仅写（读 0 写 1，不能算读）★反向',
        e.kind === 'B' && e.reads === 0 && e.writes === 1, JSON.stringify(e));

    const f = classifyKeys(F('modules/302-elite-skills.js', 'const { _k } = u.state;\n'), '_k');
    check('K370f 解构读 { _k } = state ⇒ A 有读 ★正向',
        f.kind === 'A' && f.reads === 1 && f.writes === 0, JSON.stringify(f));

    const g = classifyKeys(F('ui/720-hanlisa-aim.js', "if ('_k' in u.state) go();\n"), '_k');
    check("K370g '_k' in state ⇒ A 有读 ★正向",
        g.kind === 'A' && g.reads === 1 && g.writes === 0, JSON.stringify(g));

    const h = classifyKeys(F('core/210-battle-round.js', "// u.state['_k'] = 1; const { _k } = u.state; '_k' in u.state\nconst other = 1;\n"), '_k');
    check('K370h 注释里的方括号/解构/in 不算（剥注释后再数）⇒ 仍 D ★反向',
        h.kind === 'D' && h.reads === 0 && h.writes === 0 && h.litHits === 0, JSON.stringify(h));

    const i = classifyKeys(F('core/212-attack-resolve.js', "u.state._k = u.state['_k'] + 1;\n"), '_k');
    check('K370i 混合行 state._k = state[_k] + 1 ⇒ 读 1 写 1（A）★正向',
        i.kind === 'A' && i.reads === 1 && i.writes === 1, JSON.stringify(i));
}

// ---------- K370j..K370p：真树端到端 ----------
{
    const run = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs')], { encoding: 'utf8', cwd: ROOT });
    const realOut = (run.stdout || '') + (run.stderr || '');
    check('K370j 真件跑通（退码 0）', run.status === 0, 'exit=' + run.status);
    const line = (realOut.match(/登记表 154 键读\/写分档.*/) || [''])[0];
    // 快照随 main 树重录（§6.9）：#210 重录后并行会话又收编（_bagged/_ctrlImmune 等落 B），A 215→212、B 8→11，总数 225 不变、判据口径不动。
    // 快照随 main 树重录（§6.9）：第205轮 369 七键清理落地——5 键删（B 少 3：_spiderTriggeredThisRound/_dodgeChance/_lastRole；C 少 2：_butterflyHpTransfer/_linkedPartnerUid），B 11→8、C 2→0，总 225→220，判据口径不动。
    check('K370j 补扫描面后四档总数不变：A 有读 212 · B 仅写 8 · C 仅字面量 0 · D 零出现 0',
        /A 有读 212 · B 仅写 8 · C 仅字面量 0 · D 零出现 0/.test(line), line.slice(0, 240));
    check('K370k _hlsAimHoldMs 落 B 仅写、写数纠正为 2（读 0 / 写 2 / 字面量 0）',
        /_hlsAimHoldMs\[B仅写·读 0 \/ 写 2 \/ 字面量 0\]/.test(line),
        (line.match(/_hlsAimHoldMs\[[^\]]*\]/) || ['(无)'])[0]);
    // 快照随 main 树重录（§6.9）：第205轮 369 七键清理落地——三 B 键已删，不再出现在分档表。
    check('K370l 原三 B 键已删（_spiderTriggeredThisRound/_dodgeChance/_lastRole 不在分档表）',
        !/_spiderTriggeredThisRound\[/.test(line)
        && !/_dodgeChance\[/.test(line)
        && !/_lastRole\[/.test(line),
        line.slice(0, 300));
    // 快照随 main 树重录（§6.9）：main 树 D 档已清零（_bloodthirstStriked 不再零出现），C 两键仍在。
    // 快照随 main 树重录（§6.9）：第205轮 七键清理落地——C 两键（_butterflyHpTransfer/_linkedPartnerUid）已删，C 档清零。
    check('K370m 原 C 两键已删 + main 树 D 档清零：C 仅字面量 0 · D 零出现 0',
        !/_butterflyHpTransfer\[/.test(line)
        && !/_linkedPartnerUid\[/.test(line)
        && /C 仅字面量 0/.test(line)
        && /D 零出现 0/.test(line),
        line.slice(0, 300));
    const scopeLine = (realOut.match(/登记表扫描面与访问形态复核.*/) || [''])[0];
    check('K370n 复核行五数：新增命中 18 键（读 +23 / 写 +28 / 字面量 +11）· 档位变化 0 键',
        /新增命中 18 键（读 \+23 \/ 写 \+28 \/ 字面量 \+11）/.test(scopeLine)
        && /档位变化 0 键/.test(scopeLine),
        scopeLine.slice(0, 260));
    check('K370n 复核行形态与 B 档写数：方括号 0 / 解构 0 / in 0；B 档写数变化 _hlsAimHoldMs 写 1→2',
        /新形态命中 方括号 0 \/ 解构 0 \/ in 0/.test(scopeLine)
        && /B 档写数变化：_hlsAimHoldMs 写 1→2/.test(scopeLine),
        scopeLine.slice(0, 320));
    // 快照随 main 树重录（§6.9）：并行会话再收编（_bagged/_ctrlImmune/_untargetable 落 B）⇒ 8B+2C → 11B+2C 共 13 项，D 仍清零、判据口径不动。
    // 快照随 main 树重录（§6.9）：第205轮 七键清理落地（删 3B+2C）⇒ 11B+2C → 8B+0C 共 8 项。
    check('K370o 逐键分档共 8 项（main 树 8B+0C、D 清零，一一对应）',
        (line.match(/\[(?:B仅写|C仅字面量|D零出现)/g) || []).length === 8, line.slice(0, 300));
    const enf = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs'), '--enforce'], { encoding: 'utf8', cwd: ROOT });
    check('K370p 新列不进 --enforce 判定（观察桶不判红：既有缺口使 enforce 仍退 1）',
        enf.status === 1, 'status=' + enf.status);
}

// ---------- K370q：落地证据 ----------
{
    const cl = read('tests/coverage-ledger.mjs');
    const key = (m) => (Array.isArray(m) && m.length ? Number(m[1]) * 1e6 + Number(m[2]) * 1e3 + Number(m[3]) : -1);
    const hdr = cl.match(/^\/\/ tests\/coverage-ledger\.mjs — 体检覆盖总账 V(\d+)\.(\d+)\.(\d+)/m);
    const out = cl.match(/=== 体检覆盖总账 V(\d+)\.(\d+)\.(\d+) ===/);
    check('K370q 两处版本一致且不低于 V1.12.0（改判据必须抬版本）',
        hdr && out && key(hdr) === key(out) && key(hdr) >= 1012000, `hdr=${hdr ? hdr[0] : '?'} out=${out ? out[0] : '?'}`);
    check('K370q 新读数真接进报告（不是算了不印）',
        /line\(`  登记表扫描面与访问形态复核（第 370 轮新增/.test(cl));
    check('K370q 不进 --enforce 判定（观察桶不判红）', !/if \(ENFORCE && \([^)]*regKeyItems/.test(cl));
    check('K370q 文件里留了第 370 轮说明且扫描面含 player/fx/tools',
        cl.includes('第 370 轮') && /REGKEY_SCAN_DIRS = \[\.\.\.CONSUMER_DIRS, 'player', 'fx', 'tools'\]/.test(cl)
        && cl.includes('方括号 / 解构 / in'));
}

// ---------- 输出 ----------
console.log('==== 登记表扫描面与访问形态自证（第 370 轮）====');
for (const o of oks) console.log('  ✅ ' + o);
for (const f of fails) console.log('  ❌ ' + f);
const total = oks.length + fails.length;
if (fails.length) {
    console.log('❌ RESULT: FAIL —— 扫描面/访问形态自证 ' + oks.length + '/' + total + '，'
        + fails.length + ' 条不成立：扫描面退回旧版 / 形态判错 / 或渗进 --enforce 判红');
    process.exitCode = 1;
} else {
    console.log('✅ RESULT: PASS —— 扫描面/访问形态自证 ' + oks.length + '/' + total
        + '（固定输入 9 · 真树 10 · 落地 4）');
}
