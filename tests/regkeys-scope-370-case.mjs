#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { runLedger } from './lib/coverage-ledger-run.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';
export const VER = 'tests/regkeys-scope-370-case.mjs V1.3.1';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
if (_wtg.dirty) warnIfDirty(_wtg, { label: 'regkeys-scope-370-case', maxShow: 6 });
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));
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
{
    const run = runLedger();
    const realOut = (run.stdout || '') + (run.stderr || '');
    check('K370j 真件跑通（退码 0）', run.status === 0, 'exit=' + run.status);
    const line = (realOut.match(/登记表 227 键读\/写分档.*/) || [''])[0];
    check('K370j 补扫描面后四档总数不变：A 有读 197 · B 仅写 8 · C 仅字面量 0 · D 零出现 22',
        /A 有读 197 · B 仅写 8 · C 仅字面量 0 · D 零出现 22/.test(line), line.slice(0, 240));
    check('K370k _hlsAimHoldMs 落 B 仅写、写数纠正为 2（读 0 / 写 2 / 字面量 0）',
        /_hlsAimHoldMs\[B仅写·读 0 \/ 写 2 \/ 字面量 0\]/.test(line),
        (line.match(/_hlsAimHoldMs\[[^\]]*\]/) || ['(无)'])[0]);
    check('K370l 原三 B 键已删（_spiderTriggeredThisRound/_dodgeChance/_lastRole 不在分档表）',
        !/_spiderTriggeredThisRound\[/.test(line)
        && !/_dodgeChance\[/.test(line)
        && !/_lastRole\[/.test(line),
        line.slice(0, 300));
    check('K370m 原 C 两键已删 + main 树 D 档实测：C 仅字面量 0 · D 零出现 22',
        !/_butterflyHpTransfer\[/.test(line)
        && !/_linkedPartnerUid\[/.test(line)
        && /C 仅字面量 0/.test(line)
        && /D 零出现 22/.test(line),
        line.slice(0, 300));
    const scopeLine = (realOut.match(/登记表扫描面与访问形态复核.*/) || [''])[0];
    check('K370n 复核行五数：新增命中 19 键（读 +24 / 写 +28 / 字面量 +11）· 档位变化 0 键',
        /新增命中 19 键（读 \+24 \/ 写 \+28 \/ 字面量 \+11）/.test(scopeLine)
        && /档位变化 0 键/.test(scopeLine),
        scopeLine.slice(0, 260));
    check('K370n 复核行形态与 B 档写数：方括号 0 / 解构 0 / in 0；B 档写数变化 _hlsAimHoldMs 写 1→2',
        /新形态命中 方括号 0 \/ 解构 0 \/ in 0/.test(scopeLine)
        && /B 档写数变化：_hlsAimHoldMs 写 1→2/.test(scopeLine),
        scopeLine.slice(0, 320));
    check('K370o 逐键分档共 30 项（main 树 8B+0C+22D，一一对应）',
        (line.match(/\[(?:B仅写|C仅字面量|D零出现)/g) || []).length === 30, line.slice(0, 300));
    const enf = runLedger({ enforce: true });
    check('K370p 新列不进 --enforce 判定（观察桶不判红：既有缺口使 enforce 仍退 1）',
        enf.status === 1, 'status=' + enf.status);
}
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




