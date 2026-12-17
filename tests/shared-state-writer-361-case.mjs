#!/usr/bin/env node
// tests/shared-state-writer-361-case.mjs | V1.2.0 | 2026-12-14 夜间第 361 轮 · 2026-12-17 第212轮快照重录 · 第205轮：死键清理后 34→32 组 / W2 14 / W4 2
// 咬什么：361 给 358 的「同源共享状态」27 组补两列可复算事实（coverage-ledger V1.8.0 §3g，观察桶）。
//   由头是 358 §7 下轮优先② 与 360 §7 下轮优先② 两次点名的旧账：「挑 2 至 3 组量读数互相污染」。
//   358 的措辞「两项机制的 module 文件写同一个 state 键 ⇒ 一个状态面撑两项机制」——前半句可复算，
//   后半句是推出来的：键写在谁的 state 上，358 没看。本轮补两列：
//     ① 谁写谁读（W1 单写多读 / W2 各写各读 / W3 单写同文件读 / W4 无写点）
//     ② 写点是不是同一个实例（S1 同一实例 / S2 各自实例 / S3 他者或绑本模块角色 / S0 判不了）
//
// 为什么必须固定输入：读数吃「树现状」（多一行读就翻档）。固定输入把「判据行为」与「树现状」切开；
//   真树那一路只证明「判据真接上了、名单与档位对得上」。
//
// 牙（每条都能独立变红）：
//   K361a 两个角色模块各写自己的 target.state（宋青书/杨逍 _jinMai 真实形态）⇒ W2 各写各读，不是「同一实例」★反向
//   K361b 一个文件写、另一文件只读 ⇒ W1 单写多读（这才是「一个状态面撑两项」）★正向
//   K361c 同一文件内同键两条不同接收者写入 ⇒ S1 同一实例（一份数据两个入口）★正向
//   K361d 两个文件都写 self.state ⇒ S2 各自实例，不是共享
//   K361e 写入接收者是 partner.state（本文件绑定的角色）⇒ S3，且注明「同文件读写该对象」而非共享
//   K361f Object.assign 形态（多行，键在新行）⇒ 接收者仍能解析，不落 S0 ★反向（第一版就漏在这里）
//   K361g 只有注释里提到键 ⇒ 不算写、不算读（注释不许替判据签字）
//   K361h 真树(main树重录)：32 组、W1 0 / W2 14 / W3 16 / W4 2，_xuanmingPoison 落 W3+S3，_butterflyHost 落 W3
//   K361i 不进 --enforce（观察桶不判红）
//   K361j 落地：两处版本一致 ≥ V1.8.0、新读数真接报告、留了 361 说明
//

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';

export const VER = 'tests/shared-state-writer-361-case.mjs V1.2.0';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
warnIfDirty(_wtg, { label: 'shared-state-writer-361-case', maxShow: 6 }); // 主线约定：只警告不 exit（本仓无 exitDirtyByGuard，跨线依赖不搬）

const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));

// ---------- 判据复刻（与 coverage-ledger.mjs §3g 一字对应） ----------
const ESCAPE_RE = /[\^$.*+?()[\]{}|\\]/g;
const escapeIdent = (s) => s.replace(ESCAPE_RE, '\\$&');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/[^\n]*/g, '');
const writeReceiversOf = (code, key) => {
    const esc = escapeIdent(key);
    const out = [];
    for (const ln of code.split('\n')) {
        const m2 = ln.match(new RegExp(`([A-Za-z_$][A-Za-z0-9_$.]*\\.[A-Za-z_$][A-Za-z0-9_$]*)\\.${esc}\\s*=(?!=)`));
        if (m2) out.push(m2[1].replace(/^this\./, ''));
        const m3 = ln.match(new RegExp(`Object\\.assign\\(\\s*([A-Za-z_$][A-Za-z0-9_$.]*\\.state)[^)]*\\b${esc}\\s*:`, 's'));
        if (m3) out.push(m3[1].replace(/^this\./, ''));
    }
    if (!out.length) {
        const m4 = code.match(new RegExp(`Object\\.assign\\(\\s*([A-Za-z_$][A-Za-z0-9_$.]*\\.state)[\\s\\S]{0,200}?\\b${esc}\\s*:`, 's'));
        if (m4) out.push(m4[1].replace(/^this\./, ''));
    }
    return [...new Set(out)];
};
const SELF_RECEIVERS = new Set(['self.state', 'unit.state', 'u.state', 'me.state', 'this.state']);
const isRoleModule = (module) => /^modules\/\d{3}-elite-/.test(module);

const writeTierOf = (per) => {
    const writers = per.filter((p) => p.writes > 0);
    const readers = per.filter((p) => p.writes === 0 && p.reads > 0);
    const selfReaders = writers.filter((p) => p.reads > 0);
    if (writers.length >= 2) return 'W2';
    if (writers.length === 1) {
        if (readers.length) return 'W1';
        return selfReaders.length ? 'W3' : 'W4';
    }
    return 'W4';
};
const tierOf = (key, files) => {
    // files: [{ module, code }]
    const per = files.map((f) => {
        const code = stripComments(f.code);
        const lineHit = new RegExp(`\\.${escapeIdent(key)}(?![A-Za-z0-9_$])`);
        const lineAssign = new RegExp(`\\.${escapeIdent(key)}\\s*=(?!=)`);
        let reads = 0;
        for (const ln of code.split('\n')) {
            if (!lineHit.test(ln)) continue;
            if (!lineAssign.test(ln)) reads += 1;
        }
        return { module: f.module, writes: writeReceiversOf(code, key).length, reads };
    });
    const writers = per.filter((p) => p.writes > 0);
    if (!writers.length) return { w: writeTierOf(per), s: 'S0' };
    const allRecv = [...new Set(writers.flatMap((p) => writeReceiversOf(stripComments(files.find((f) => f.module === p.module).code), key)))];
    let s;
    const multiEntry = writers.find((p) => writeReceiversOf(stripComments(files.find((f) => f.module === p.module).code), key).length >= 2);
    if (allRecv.every((r) => SELF_RECEIVERS.has(r))) s = 'S2';
    else if (multiEntry) s = 'S1';
    else if (writers.every((p) => isRoleModule(p.module))) s = 'S3';
    else s = 'S0';
    return { w: writeTierOf(per), s };
};

// ---------- K361a..K361g：固定输入 ----------
{
    // K361a：真形态复刻 —— 宋青书 310:189-190 与杨逍 327:65 各写自己的 target.state
    const a = tierOf('_jinMai', [
        { module: 'modules/310-elite-sixsects-songqingshu.js', code: 'if (target && target.alive && !target.state._jinMai) {\n  target.state._jinMai = { rounds: 2, ratio: 0.5 };\n}\n' },
        { module: 'modules/327-elite-mingjiao-yangxiao.js', code: "target.state._jinMai = { rounds: jie.rounds, ratio: 1 - jie.healReduceRatio };\nif (st._jinMai && st._jinMai.rounds > 0) st._jinMai = { ...st._jinMai };\n" },
    ]);
    check('K361a 两个角色模块各写自己的 target.state ⇒ W2 各写各读，且不是 S1 同一实例 ★反向',
        a.w === 'W2' && a.s !== 'S1', JSON.stringify(a));

    // K361b：一个写、另一只读 —— 这才是「一个状态面撑两项」
    const b = tierOf('_butterflyHost', [
        { module: 'modules/322-elite-mingjiao-xiaozhao-sister.js', code: "Object.assign(sister.state, { _butterflyHost: host.uid, _flyMode: 'butterfly' });\n" },
        { module: 'modules/326-elite-mingjiao-xiexun.js', code: 'const host = sister.state._butterflyHost;\n' },
    ]);
    check('K361b 一个文件写、另一文件只读 ⇒ W1 单写多读 ★正向', b.w === 'W1', JSON.stringify(b));

    // K361c：同一文件内同键两条不同接收者 ⇒ 一份数据两个入口
    const c = tierOf('_phantomTarget', [
        { module: 'modules/307-elite-imperial.js', code: 'unit.state._phantomTarget = 1;\nchengkun.state._phantomTarget = 2;\nif (unit.state._phantomTarget) {}\n' },
        { module: 'modules/326-elite-mingjiao-xiexun.js', code: 'if (unit.state._phantomTarget) {}\n' },
    ]);
    check('K361c 同一文件内同键两条不同接收者写入 ⇒ S1 同一实例 ★正向', c.s === 'S1', JSON.stringify(c));

    // K361d：两个文件都写 self.state ⇒ 各自实例
    const d = tierOf('_ctrlImmune', [
        { module: 'modules/319-elite-mingjiao-hanlisa.js', code: 'self.state._ctrlImmune = true;\n' },
        { module: 'modules/337-elite-mingjiao-zhuangzheng.js', code: 'self.state._ctrlImmune = true;\n' },
    ]);
    check('K361d 两个文件都写 self.state ⇒ W2 / S2 各自实例（同名不同数据）',
        d.w === 'W2' && d.s === 'S2', JSON.stringify(d));

    // K361e：写在绑定的伙伴身上
    const e = tierOf('_linkTriggered', [
        { module: 'modules/307-elite-imperial.js', code: "Object.assign(partner.state, { _linkTriggered: true });\n" },
        { module: 'modules/326-elite-mingjiao-xiexun.js', code: "if (partner.state._linkTriggered) {}\n" },
    ]);
    check('K361e 写 partner.state（本文件绑定的角色）⇒ W1 / S3，不当成「两项机制共享」',
        e.w === 'W1' && e.s === 'S3', JSON.stringify(e));

    // K361f：多行 Object.assign，键在新行 —— 第一版就漏在这里，整批落 S0
    const f = tierOf('_butterflyHost', [
        {
            module: 'modules/322-elite-mingjiao-xiaozhao-sister.js',
            code: 'Object.assign(sister.state, {\n  _butterflyHost: host.uid,\n  _flyMode: \'butterfly\',\n});\n',
        },
        { module: 'modules/326-elite-mingjiao-xiexun.js', code: 'const h = sister.state._butterflyHost;\n' },
    ]);
    check('K361f 多行 Object.assign 形态（键在新行）⇒ 接收者仍能解析，不落 S0 ★反向', f.s !== 'S0', JSON.stringify(f));

    // K361g：只在注释里提到 —— 不算写、不算读
    const g = tierOf('_jinMai', [
        { module: 'modules/310-elite-sixsects-songqingshu.js', code: '// target.state._jinMai = { rounds: 2 };\n/* _jinMai */\n' },
        { module: 'modules/327-elite-mingjiao-yangxiao.js', code: '// if (st._jinMai) {}\n' },
    ]);
    check('K361g 只有注释里提到键 ⇒ 无写点（注释不许替判据签字）★反向', g.w === 'W4', JSON.stringify(g));
}

// ---------- K361h：真树端到端 ----------
let realOut = '';
{
    const run = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs')], { encoding: 'utf8', cwd: ROOT });
    realOut = (run.stdout || '') + (run.stderr || '');
    check('K361h 真件跑通（退码 0）', run.status === 0, 'exit=' + run.status);
    check('K361h 口径逐字未动（只加读数的反证）：full 17 / partial 24 / none 1',
        /口径：full 17 \/ partial 24 \/ none 1（共 42 项）/.test(realOut),
        (realOut.match(/口径：full.*/) || ['(无)'])[0].slice(0, 60));
    check('K361h 358 原行仍在、仍是 32 组（main树重录；键名账不破）',
        /同源共享状态（第 358 轮新增[^\n]*：32 组/.test(realOut),
        (realOut.match(/同源共享状态（第 358[^\n]*/) || ['(无)'])[0].slice(0, 100));
    // 快照随 main 树重录（§6.9）：杨逍·_jinMai 与彭莹玉·_crossdressRounds 经状态查询收编转 L2 ⇒ L2 3→4、L3 2→1，判据口径不动。
    check('K361h 360 原行仍在、仍是 L1 0 / L2 4 / L3 1（main树重录；上一轮口径不破）',
        /无出口键消费点分档[^\n]*L1 真盲区 0[^\n]*L2 引擎旁路 4[^\n]*L3 模块侧 1/.test(realOut));
    const wLine = (realOut.match(/同源共享状态·写读角色.*/) || [''])[0];
    check('K361h 真树 W1 0 / W2 14 / W3 16 / W4 2（main树重录）',
        /单写多读 0/.test(wLine) && /各写各读 14/.test(wLine) && /单写同文件读 16/.test(wLine) && /无写点 2/.test(wLine),
        wLine.slice(0, 120));
    check('K361h _xuanmingPoison 落 W3 单写同文件读（不是「一个状态面撑两项」；main树无 _jinMai 组）',
        /_xuanmingPoison\[W3单写同文件读/.test(wLine),
        (wLine.match(/_jinMai\[[^\]]*\]/) || ['(无)'])[0]);
    check('K361h _butterflyHost 落 W3 单写同文件读（一个写、别家不读）',
        /_butterflyHost\[W3单写同文件读/.test(wLine),
        (wLine.match(/_butterflyHost\[[^\]]*\]/) || ['(无)'])[0]);
    const sLine = (realOut.match(/同源共享状态·实例分档.*/) || [''])[0];
    check('K361h _xuanmingPoison 实例分档落 S3（施加于对手，两个角色模块各挂一份；main树重录）',
        /_xuanmingPoison\[S3第三方承载·施加于对手/.test(sLine),
        (sLine.match(/_jinMai\[[^\]]*\]/) || ['(无)'])[0]);
    check('K361h 实例分档「判不了」≤ 4 组（不许整批落 S0 当假盲区）',
        Number((sLine.match(/S0 判不了 (\d+)/) || [])[1] || 99) <= 4,
        (sLine.match(/S0 判不了 \d+/) || ['(无)'])[0]);
    const enf = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs'), '--enforce'], { encoding: 'utf8', cwd: ROOT });
    check('K361i 新两列不进 --enforce 判定（观察桶不判红：既有缺口使 enforce 仍退 1，但与本桶无关）',
        enf.status === 1 && /判定：不服从/.test(enf.stdout || ''));
}

// ---------- K361j：落地证据 ----------
{
    const cl = read('tests/coverage-ledger.mjs');
    const key = (m) => (Array.isArray(m) && m.length ? Number(m[1]) * 1e6 + Number(m[2]) * 1e3 + Number(m[3]) : -1);
    const hdr = cl.match(/^\/\/ tests\/coverage-ledger\.mjs — 体检覆盖总账 V(\d+)\.(\d+)\.(\d+)/m);
    const out = cl.match(/=== 体检覆盖总账 V(\d+)\.(\d+)\.(\d+) ===/);
    check('K361j 两处版本一致且不低于 V1.8.0（改判据必须抬版本）',
        hdr && out && key(hdr) === key(out) && key(hdr) >= 1008000, `hdr=${hdr ? hdr[0] : '?'} out=${out ? out[0] : '?'}`);
    check('K361j 两列读数真接进报告（不是算了不印）',
        /line\(`  同源共享状态·写读角色/.test(cl) && /line\(`  同源共享状态·实例分档/.test(cl));
    check('K361j 不进 --enforce 判定（观察桶不判红）', !/if \(ENFORCE && \([^)]*wtOf/.test(cl));
    check('K361j 文件里留了第 361 轮说明（含「键写在谁的 state 上，358 没看」那一段）',
        cl.includes('第 361 轮') && cl.includes('键写在**谁的** state 上'));
}

// ---------- 输出 ----------
console.log('==== 同源共享状态·写读角色与实例分档自证（第 361 轮）====');
for (const o of oks) console.log('  ✅ ' + o);
for (const f of fails) console.log('  ❌ ' + f);
const total = oks.length + fails.length;
if (fails.length) {
    console.log('❌ RESULT: FAIL —— 同源共享状态分档自证 ' + oks.length + '/' + total + '，'
        + fails.length + ' 条不成立：判据被写松 / 写反 / 或渗进 --enforce 判红');
    process.exitCode = 1;
} else {
    console.log('✅ RESULT: PASS —— 同源共享状态分档自证 ' + oks.length + '/' + total
        + '（固定输入 7 · 真树 10 · 落地 4）');
}
