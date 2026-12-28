import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VER as TRUTH_VER, selfCheck as truthSelfCheck, stripCommentsMapped } from './_lib/static-truth-slice.mjs';
export const VER = 'tests/run-all-integrity-selftest.mjs V1.1.1';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const RUN_ALL = 'tests/run-all.mjs';
const NIGHTLY_LOG = 'tests/体检迭代日志.md';
const INVARIANTS = [
    { id: 'readStatus', re: /typeof r\.status === 'number'/, scope: 'observe', why: 'OBSERVES 段不再读退出码 ⇒ 退回「失败也统一 🔎」的假绿' },
    { id: 'collectFail', re: /observeFails\.push\(/, scope: 'observe', why: '失败项不再收进汇总 ⇒ 末尾不点名、看不清是哪项红' },
    { id: 'markExit', re: /❌ exit=/, scope: 'observe', why: '失败项不再打 ❌ exit=N ⇒ 单行输出里看不出失败' },
    { id: 'summary', re: /observeFails\.length/, scope: 'observe', why: '末尾汇总分支被删 ⇒ 失败项不集中显形' },
    { id: 'hardMark', re: /建议升 CHECKS/, scope: 'observe', why: '确定型守门不再被额外标注 ⇒ 真 bug 被混进待研判噪声' },
    { id: 'exitByFailed', re: /process\.exit\(gateFailed \? 1 : 0\)/, scope: 'all', why: '整体退码口径被改 ⇒ 越过了「拦不拦」的拍板边界（#473 线C 三层分层：退码面＝gateSet 白名单，按 gateFailed 计；V1.1.1 锚点回源）' },
    { id: 'hardDecl', re: /hard:\s*true/, scope: 'all', why: 'hard: true 条目声明消失 ⇒ 确定型守门这一属性没人声明，显形退化' }
];
function observeSegment(code) {
    const i = code.indexOf('if (OBSERVES.length)');
    const j = code.indexOf('process.exit(', i < 0 ? 0 : i);
    if (i < 0 || j < 0) return { text: '', start: 0 };
    return { text: code.slice(i, j), start: i };
}
function listSegment(code, name) {
    const re = new RegExp('const\\s+' + name + '\\s*=\\s*\\[([\\s\\S]*?)\\];');
    const hit = re.exec(code);
    if (!hit) return null;
    return { text: hit[1], start: hit.index + hit[0].indexOf('[') + 1 };
}
function parseEntries(seg) {
    const out = [];
    const re = /\{\s*name:\s*'([^']+)'\s*,\s*script:\s*'([^']+)'\s*,?\s*([^{}]*)\}/g;
    for (const m of seg.text.matchAll(re)) {
        const rest = m[3] || '';
        const a = /args:\s*\[([^\]]*)\]/.exec(rest);
        out.push({
            name: m[1],
            script: m[2],
            args: a ? a[1].replace(/\s+/g, '') : '',
            hard: /hard:\s*true/.test(rest),
            line: 0,
            at: seg.start + m.index
        });
    }
    return out;
}
export function auditRunAllIntegrity(src, exists) {
    const res = { fails: [], missing: [], hits: [], broken: [], scripts: [],
        counts: {}, duplicates: [], nameClashes: [], hardSplits: [] };
    if (typeof src !== 'string' || !src.length) {
        res.fails.push('run-all.mjs 源码为空 ⇒ 本件没有真的取到东西（不许把「取不到」当成「没问题」）');
        return res;
    }
    const m = stripCommentsMapped(src);
    const code = m.code || '';
    if (!code.trim()) {
        res.fails.push('剥注释后真代码为空 ⇒ 抽取器失位，结论不可信');
        return res;
    }
    const lineOf = (idx) => {
        const o = m.owner && m.owner[idx];
        return typeof o === 'number' ? src.slice(0, o).split('\n').length : 0;
    };
    const seg = observeSegment(code);
    for (const inv of INVARIANTS) {
        const scoped = inv.scope === 'all' ? code : seg.text;
        const base = inv.scope === 'all' ? 0 : seg.start;
        const hit = scoped.match(inv.re);
        if (hit) res.hits.push({ id: inv.id, line: lineOf(base + hit.index) });
        else res.missing.push({ id: inv.id, why: inv.why });
    }
    if (!seg.text) res.fails.push('取不到 OBSERVES 执行段（if (OBSERVES.length) … process.exit）⇒ 段内不变量与边界检查一并空转');
    else if (/\bfailed\s*\+\+|\bfailed\s*\+=/.test(seg.text)) {
        res.fails.push('OBSERVES 执行段里出现 failed 自增 ⇒ 观察项被计入退码，越过「拦不拦」的拍板边界');
    }
    for (const mm of code.matchAll(/script:\s*'([^']+)'/g)) res.scripts.push(mm[1]);
    if (!res.scripts.length) {
        res.fails.push('一条 script: 都没抠出来 ⇒ 清单抽取器失位（或清单被清空），断链检查空转');
    }
    for (const p of res.scripts) if (!exists(p)) res.broken.push(p);
    for (const L of [
        { name: 'CHECKS', seg: listSegment(code, 'CHECKS') },
        { name: 'OBSERVES', seg: listSegment(code, 'OBSERVES') }
    ]) {
        if (!L.seg || !L.seg.text.trim()) {
            res.fails.push('取不到 ' + L.name + ' 清单声明段 ⇒ 清单自洽检查空转（不许把「抽不到」当「没问题」）');
            continue;
        }
        const entries = parseEntries(L.seg);
        if (!entries.length) {
            res.fails.push(L.name + ' 段一条清单项都没抠出来 ⇒ 条目抽取器失位，清单自洽检查空转');
            continue;
        }
        res.counts[L.name] = entries.length;
        for (const e of entries) e.line = lineOf(e.at);
        const byKey = new Map();
        for (const e of entries) {
            const k = e.name + '|' + e.script + '|' + e.args;
            if (!byKey.has(k)) byKey.set(k, []);
            byKey.get(k).push(e);
        }
        for (const [k, v] of byKey) {
            if (v.length > 1) res.duplicates.push({ list: L.name, key: k, lines: v.map(e => e.line) });
        }
        const byName = new Map();
        for (const e of entries) {
            if (!byName.has(e.name)) byName.set(e.name, []);
            byName.get(e.name).push(e);
        }
        for (const [n, v] of byName) {
            if (new Set(v.map(e => e.script + '|' + e.args)).size > 1) {
                res.nameClashes.push({ list: L.name, name: n, lines: v.map(e => e.line) });
            }
            if (new Set(v.map(e => e.hard)).size > 1) {
                res.hardSplits.push({ list: L.name, name: n, lines: v.map(e => e.line) });
            }
        }
    }
    return res;
}
export function selfCheck() {
    const fails = [];
    const L = (s) => s;
    const head = [
        L("const CHECKS = [{ name: '合成项', script: 'tests/run-all-integrity-selftest.mjs' }];"),
        L("const OBSERVES = [{ name: '合成守门', script: 'tests/run-all-integrity-selftest.mjs', args: [], hard: true }];")
    ].join('\n');
    const seg = [
        L('if (OBSERVES.length) {'),
        L("  const code = (typeof r.status === 'number') ? r.status : 1;"),
        L("  if (code !== 0) observeFails.push({ name: c.name, code, hard: c.hard });"),
        L("  console.log('  ' + (code === 0 ? '🔎' : '❌ exit=' + code) + c.name);"),
        L('  if (observeFails.length) {'),
        L("    console.log('   · ' + (f.hard ? '[确定型守门·建议升 CHECKS 开红] ' : '') + f.name);"),
        L('  }'),
        L('}'),
        L('process.exit(gateFailed ? 1 : 0);')
    ].join('\n');
    const good = head + '\n' + seg;
    const okExists = () => true;
    const noExists = () => false;
    const r0 = auditRunAllIntegrity(good, okExists);
    if (r0.fails.length || r0.missing.length || r0.broken.length ||
        r0.duplicates.length || r0.nameClashes.length || r0.hardSplits.length) {
        fails.push('正路径：齐全样本本应全绿，实得 fails=' + r0.fails.length + ' missing=' + r0.missing.length +
            ' broken=' + r0.broken.length + ' dup=' + r0.duplicates.length +
            ' clash=' + r0.nameClashes.length + ' split=' + r0.hardSplits.length);
    }
    const noStatus = good.replace(/const code = \(typeof r\.status === 'number'\) \? r\.status : 1;/, 'const code = 0;');
    if (!auditRunAllIntegrity(noStatus, okExists).missing.some(x => x.id === 'readStatus')) {
        fails.push('负路径 A：删掉 r.status 读取，本件竟没报 readStatus ⇒ 假绿');
    }
    const noCollect = good.replace(/if \(code !== 0\) observeFails\.push\([^\n]*\);/, '');
    if (!auditRunAllIntegrity(noCollect, okExists).missing.some(x => x.id === 'collectFail')) {
        fails.push('负路径 B：删掉 observeFails.push，本件竟没报 ⇒ 假绿');
    }
    const rBroken = auditRunAllIntegrity(good, noExists);
    if (!rBroken.broken.length) fails.push('负路径 C：脚本全部不存在，本件竟没报断链 ⇒ 假绿');
    const crossed = good.replace('process.exit(gateFailed ? 1 : 0);', "if (code !== 0) failed++;\nprocess.exit(gateFailed ? 1 : 0);");
    if (!auditRunAllIntegrity(crossed, okExists).fails.some(x => x.includes('拍板边界'))) {
        fails.push('负路径 D：OBSERVES 段塞进 failed++，本件竟没报越界 ⇒ 假绿');
    }
    if (!auditRunAllIntegrity('', okExists).fails.length) fails.push('负路径 E：空源码竟没报 ⇒ 假绿');
    const segNoStatus = good.replace(/const code = \(typeof r\.status === 'number'\) \? r\.status : 1;/, 'const code = 0;');
    const decoy = "const checksCode = (typeof r.status === 'number') ? r.status : 1;\n" + head + '\n' + segNoStatus;
    if (!auditRunAllIntegrity(L(decoy), okExists).missing.some(x => x.id === 'readStatus')) {
        fails.push('负路径 F：CHECKS 段读码做诱饵、OBSERVES 段丢读码，本件竟没报 readStatus ⇒ 退回全文匹配的假绿');
    }
    const withObserve = (body) => head.replace(/const OBSERVES = \[[\s\S]*?\];/, 'const OBSERVES = [' + body + '];');
    const one = "{ name: '合成守门', script: 'tests/run-all-integrity-selftest.mjs', args: [], hard: true }";
    const rDup = auditRunAllIntegrity(withObserve(one + ', ' + one) + '\n' + seg, okExists);
    if (!rDup.duplicates.length) fails.push('负路径 G：OBSERVES 里两条一模一样的条目，本件竟没报重复挂载 ⇒ 假绿');
    const rClash = auditRunAllIntegrity(withObserve(one + ", { name: '合成守门', script: 'tests/another.mjs', args: [] }") + '\n' + seg, okExists);
    if (!rClash.nameClashes.length) fails.push('负路径 H：同名指向不同脚本，本件竟没报同名异绑 ⇒ 假绿');
    const rSplit = auditRunAllIntegrity(withObserve(one + ", { name: '合成守门', script: 'tests/run-all-integrity-selftest.mjs', args: [] }") + '\n' + seg, okExists);
    if (!rSplit.hardSplits.length) fails.push('负路径 I：同名条目 hard 声明不一致，本件竟没报口径分裂 ⇒ 假绿');
    const rDecoy = auditRunAllIntegrity('// ' + one + '\n' + good, okExists);
    if (rDecoy.counts.OBSERVES !== 1 || rDecoy.duplicates.length) {
        fails.push('负路径 J：注释里的假条目被当成真条目 ⇒ 清单自洽取样面被污染');
    }
    const noList = good.replace('const CHECKS = [', 'const CHECK_LIST = [');
    if (!auditRunAllIntegrity(noList, okExists).fails.some(x => x.includes('CHECKS'))) {
        fails.push('负路径 K：CHECKS 段抽不到，本件竟没报抽取器失位 ⇒ 假绿');
    }
    return fails;
}
function main() {
    const srcArg = process.argv.find(a => a.startsWith('--src='));
    console.log('=== 编排器自身完整性守门 ' + VER + ' ===');
    const tFails = truthSelfCheck();
    if (tFails && tFails.length) {
        console.log('⚠ 公共剥注释件 ' + TRUTH_VER + ' 自证失败 ' + tFails.length + ' 处（仍计进退码）：');
        for (const x of tFails) console.log('  · ' + x);
    }
    let sFails;
    try { sFails = selfCheck(); }
    catch (e) {
        console.log('⛔ 本件自证抛异常（剥注释公共件功能可能已失效）：' + (e && e.message ? e.message : String(e)));
        return 1;
    }
    if (sFails.length) {
        console.log('⛔ 本件自证失败 ' + sFails.length + ' 处（自身判据先坏了）：');
        for (const x of sFails) console.log('  · ' + x);
        return 1;
    }
    console.log('· 自证：正路径全绿 + 11 条负路径（读码/收集/断链/越界/空源码/段内诱饵/重复挂载/同名异绑/hard分裂/注释诱饵/清单失位）全部咬住');
    const relOrAbs = srcArg ? srcArg.slice('--src='.length) : RUN_ALL;
    const p = path.isAbsolute(relOrAbs) ? relOrAbs : path.join(root, relOrAbs);
    if (srcArg) console.log('· 指定基底：' + p);
    if (!fs.existsSync(p)) {
        console.log('⛔ ' + RUN_ALL + ' 不在盘 ⇒ 工作区/基底可疑，夜间任务应先走重建，别拿残缺基底谈体检分数');
        return 1;
    }
    const src = fs.readFileSync(p, 'utf8');
    let r;
    try { r = auditRunAllIntegrity(src, (rel) => fs.existsSync(path.join(root, rel))); }
    catch (e) {
        console.log('⛔ 本件判据抛异常（剥注释公共件功能可能已失效）：' + (e && e.message ? e.message : String(e)));
        return 1;
    }
    for (const h of r.hits) console.log('  ✅ ' + h.id.padEnd(14) + ' L' + h.line);
    for (const x of r.missing) console.log('  ❌ ' + x.id.padEnd(14) + ' ' + x.why);
    for (const x of r.fails) console.log('  ❌ ' + x);
    for (const b of r.broken) console.log('  ❌ 断链 ' + b + '（run-all 清单登记了，磁盘上没有）');
    for (const d of r.duplicates) {
        const [n, s, a] = d.key.split('|');
        console.log('  ❌ 重复挂载 [' + d.list + '] L' + d.lines.join(' & L') + ' 「' + n + '」' + s + ' [' + a + ']');
    }
    for (const x of r.nameClashes) {
        console.log('  ❌ 同名异绑 [' + x.list + '] L' + x.lines.join(' & L') + ' 「' + x.name + '」指向了不同的脚本/参数');
    }
    for (const x of r.hardSplits) {
        console.log('  ❌ hard 口径分裂 [' + x.list + '] L' + x.lines.join(' & L') + ' 「' + x.name + '」同名条目 hard 声明不一致');
    }
    console.log('· 清单脚本 ' + r.scripts.length + ' 条，在盘 ' + (r.scripts.length - r.broken.length) + ' 条，断链 ' + r.broken.length + ' 条');
    console.log('· 清单自洽：CHECKS ' + (r.counts.CHECKS ?? '?') + ' 条 / OBSERVES ' + (r.counts.OBSERVES ?? '?') +
        ' 条，重复 ' + r.duplicates.length + ' 组 / 同名异绑 ' + r.nameClashes.length +
        ' 处 / hard 分裂 ' + r.hardSplits.length + ' 处');
    if (!fs.existsSync(path.join(root, NIGHTLY_LOG))) {
        console.log('  ⚠ ' + NIGHTLY_LOG + ' 不在盘 —— 夜间任务靠它接力，若这是夜间沙箱请先走「工作区自愈重建」');
    }
    const bad = r.fails.length + r.missing.length + r.broken.length +
        r.duplicates.length + r.nameClashes.length + r.hardSplits.length +
        (tFails ? tFails.length : 0);
    console.log(bad ? ('⛔ 编排器自身完整性 ' + bad + ' 处失守（见上）') :
        '✅ 编排器自身完整性 PASS（显形未腐烂 / 边界未越 / 清单无断链 / 清单自洽）');
    return bad ? 1 : 0;
}
if (process.argv[1] && /run-all-integrity-selftest\.mjs$/.test(process.argv[1])) process.exit(main());
