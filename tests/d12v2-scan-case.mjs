import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { selfCheck, analyzeSource, SELF_FIXTURES } from './rule-false-green-scan.mjs';
export const VER = 'tests/d12v2-scan-case.mjs V1.0.0';
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const scannerPath = path.join(here, 'rule-false-green-scan.mjs');
const GUARD_MSG = '守卫前提失效：acorn 缺失';
console.log('=== 1. 判据自证（扫描器自己的反例必须被咬住，且不多咬） ===');
const selfProblems = selfCheck();
if (selfProblems.length) {
    console.log('❌ 自证失败:');
    selfProblems.forEach(p => console.log('  · ' + p));
    process.exit(1);
}
console.log('✅ 自证通过：' + SELF_FIXTURES.length + ' 条夹具 / 六类判据（A B C D1 D2 D3）精确命中，干净夹具 0 误咬');
console.log('\n=== 2. 逐夹具精确断言（命中集合必须**恰好**等于 expectCats） ===');
const catMap = { A: '形状非法', B: '无 fail 路径', C: '恒 pass 分支', D1: 'catch 吞成 pass', D2: 'catch 吞成 skip', D3: '空 catch' };
let allOk = true;
for (const fx of SELF_FIXTURES) {
    const got = analyzeSource(fx.src, '(fixture)');
    const cats = [...new Set(got.map(f => f.cat))].sort();
    const want = [...new Set(fx.expectCats || fx.categories)].sort();
    const missing = want.filter(c => !cats.includes(c));
    const extra = cats.filter(c => !want.includes(c));
    if (missing.length || extra.length) {
        console.log('❌ 「' + fx.name + '」实际命中 ' + (cats.join(',') || '0 类')
            + '，期望恰好 ' + (want.join(',') || '0 类')
            + (missing.length ? '；漏 ' + missing.join(',') : '')
            + (extra.length ? '；多 ' + extra.join(',') : ''));
        allOk = false;
        continue;
    }
    console.log('✅ 「' + fx.name + '」命中恰好 ' + (want.join(',') || '0 类')
        + (want.length ? '（' + want.map(c => catMap[c] || c).join(' / ') + '）' : ''));
}
if (!allOk) process.exit(1);
console.log('✅ ' + SELF_FIXTURES.length + ' 条夹具全部精确命中（0 漏 0 多）');
console.log('\n=== 3. acorn 缺失守卫 · 真反向样本（真把 acorn 拦掉跑一次） ===');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-d12-acorn-'));
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* 清理失败不影响结论 */ } });
fs.writeFileSync(path.join(tmp, 'block-acorn-loader.mjs'), [
    'export async function resolve(specifier, context, nextResolve) {',
    "    if (specifier === 'acorn') {",
    "        const e = new Error(\"Cannot find package 'acorn'\");",
    "        e.code = 'ERR_MODULE_NOT_FOUND';",
    '        throw e;',
    '    }',
    '    return nextResolve(specifier, context);',
    '}'
].join('\n'), 'utf8');
fs.writeFileSync(path.join(tmp, 'register-block-acorn.mjs'), [
    "import { register } from 'node:module';",
    "register('./block-acorn-loader.mjs', import.meta.url);"
].join('\n'), 'utf8');
function runNode(args, opts) {
    const r = spawnSync(process.execPath, args, { encoding: 'utf8', ...opts });
    if (r.error) return { code: -1, out: '', err: String(r.error) };
    return { code: r.status, out: (r.stdout || '') + (r.stderr || ''), err: '' };
}
function guardCheck(r) {
    if (r.code === -1) return { ok: false, why: '起不了子进程（' + r.err + '）' };
    if (r.code !== 1) return { ok: false, why: '退出码 ' + r.code + '（应为 1）' };
    if (!r.out.includes(GUARD_MSG)) return { ok: false, why: '没打印「' + GUARD_MSG + '」' };
    if (r.out.includes('规则假绿静态扫描')) return { ok: false, why: '守卫失效后仍继续跑主流程' };
    if (/\n\s+at\s/.test(r.out) || /Error:/.test(r.out)) return { ok: false, why: '进程是崩掉的（守卫没真正拦住）' };
    const lines = r.out.split('\n').map(s => s.trim()).filter(Boolean)
        .filter(s => !/^\(node:\d+\)/.test(s)); // node 自身告警行不算
    if (lines.length !== 1) {
        return { ok: false, why: '守卫之外还有 ' + (lines.length - 1) + ' 行输出（守卫没真拦住）' };
    }
    return { ok: true, why: '' };
}
const blocked = runNode(['--import', pathToFileURL(path.join(tmp, 'register-block-acorn.mjs')).href, scannerPath], { cwd: tmp });
const blockedCheck = guardCheck(blocked);
if (!blockedCheck.ok) {
    console.log('❌ acorn 被拦掉时守卫没按预期生效：' + blockedCheck.why);
    console.log(blocked.out);
    process.exit(1);
}
console.log('✅ 反向样本成立：acorn 加载不到 ⇒ 打印「' + GUARD_MSG + '」+ exit(1)，未继续跑主流程，也没崩');
console.log('   实际输出：' + blocked.out.trim().split('\n').slice(-1)[0]);
const scannerSrc = fs.readFileSync(scannerPath, 'utf8');
const GUARD_RE = /(console\.error\('守卫前提失效：acorn 缺失[^\n]*?)(\r?\n)([ \t]*)process\.exit\(1\);/;
const mutations = [
    {
        name: '守卫只打印不退出',
        src: scannerSrc.replace(GUARD_RE, '$1$2$3/* 变体：故意不退出 */')
    },
    {
        name: '守卫整段被拆掉',
        src: scannerSrc.replace(GUARD_RE, '')
    }
];
for (const mu of mutations) {
    if (mu.src === scannerSrc) {
        console.log('❌ 变异体没改到东西（扫描器源码结构变了，变异样本失效）');
        process.exit(1);
    }
    const muPath = path.join(tmp, 'scanner-mutant.mjs');
    fs.writeFileSync(muPath, mu.src, 'utf8');
    const muRes = runNode(['--import', pathToFileURL(path.join(tmp, 'register-block-acorn.mjs')).href, muPath], { cwd: tmp });
    const muCheck = guardCheck(muRes);
    if (muCheck.ok) {
        console.log('❌ 变异体「' + mu.name + '」竟然仍被判通过 ⇒ 这套守卫判定没有牙');
        process.exit(1);
    }
    console.log('✅ 变异体「' + mu.name + '」被判红（' + muCheck.why + '）⇒ 守卫判定有牙');
}
const normal = runNode([scannerPath], { cwd: repoRoot });
if (normal.code === -1) {
    console.log('❌ 守卫前提失效：起不了子进程（' + normal.err + '）');
    process.exit(1);
}
if (normal.out.includes(GUARD_MSG)) {
    console.log('❌ acorn 可用时守卫误触发');
    console.log(normal.out);
    process.exit(1);
}
if (!normal.out.includes('规则假绿静态扫描')) {
    console.log('❌ acorn 可用时扫描器没跑到主流程');
    console.log(normal.out);
    process.exit(1);
}
console.log('✅ 正向对照成立：acorn 可用 ⇒ 守卫不触发，扫描器正常进入主流程（本轮退出码 ' + normal.code + '）');
console.log('\n🎉 所有定向用例通过');
process.exit(0);
