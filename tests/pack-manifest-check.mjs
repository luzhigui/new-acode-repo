import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './_lib/static-truth-slice.mjs';
export const VER = 'tests/pack-manifest-check.mjs V1.3.0';
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const MANIFEST = path.join(repoRoot, 'tools/8007-ai-pack-config.js');
const RUNALL = path.join(repoRoot, 'tests/run-all.mjs');
const HR_DIR = path.join(repoRoot, 'tests/health-rules');
const reportOnly = process.argv.includes('--report-only');
function extractExisting(text) {
  const code = stripComments(String(text || ''));
  return [...new Set(
    [...code.matchAll(/'\.\.\/([^'\r\n]+)'/g)].map((m) => `../${m[1]}`)
  )];
}
function extractScripts(text) {
  const code = stripComments(String(text || ''));
  return [...code.matchAll(/script:\s*'([^'\r\n]+)'/g)].map((m) => m[1]);
}
function extractRelativeSpecifiers(text) {
  const code = stripComments(String(text || ''));
  const out = [];
  for (const m of code.matchAll(/(?:^|\n)[ \t]*import\s+(?:[^;]*?\sfrom\s+)?['"]([^'"]+)['"]/g)) out.push(m[1]);
  for (const m of code.matchAll(/(?:^|\n)[ \t]*export\s+(?:\*|\{[^;]*?\})\s*from\s+['"]([^'"]+)['"]/g)) out.push(m[1]);
  return out.filter((s) => s.startsWith('./') || s.startsWith('../'));
}
function collectMissingClosure(seeds, existingSet, readFile, pathExists, baseRoot = repoRoot) {
  const missing = new Set();
  const seen = new Set();
  const queue = [...seeds];
  while (queue.length) {
    const fp = queue.shift();
    if (seen.has(fp)) continue;
    seen.add(fp);
    let src = '';
    try { src = readFile(fp); } catch { continue; }
    for (const spec of extractRelativeSpecifiers(src)) {
      const target = path.resolve(path.dirname(fp), spec);
      const rel = '../' + path.relative(baseRoot, target).split(path.sep).join('/');
      if (!existingSet.has(rel)) missing.add(rel);
      if (pathExists(target) && !seen.has(target)) queue.push(target);
    }
  }
  return [...missing].sort();
}
function selfTestSamples() {
  const fails = [];
  const manifest = [
    "    '../tests/a.mjs', '../tests/b.mjs',",
    "    // 说明：本检查只认 '../ 前缀，不受影响）。",
    "    //   script: 'tests/fake-from-comment.mjs'",
    "    '../tests/c.mjs',",
    "    '../tests/gone.js',   // 磁盘已删，属真陈旧，必须仍能抽到"
  ].join('\n');
  const runall = [
    "// script: 'tests/fake-from-comment.mjs'",
    "{ name: '真守门', script: 'tests/real.mjs', args: [] },"
  ].join('\n');
  const got = extractExisting(manifest);
  const want = ['../tests/a.mjs', '../tests/b.mjs', '../tests/c.mjs', '../tests/gone.js'];
  for (const w of want) if (!got.includes(w)) fails.push('正路径：真条目 ' + w + ' 没抽到 ⇒ 取样面塌陷');
  if (got.length !== want.length) fails.push('正路径：抽出 ' + got.length + ' 条，应恰好 ' + want.length + ' 条 —— 注释残片仍被当条目');
  if (got.some((x) => /[\r\n]|[\u4e00-\u9fff]/.test(x))) fails.push('负路径 A：抽出的条目含换行或中文 ⇒ 跨行吞注释的老毛病复发');
  const scripts = extractScripts(runall);
  if (scripts.length !== 1 || scripts[0] !== 'tests/real.mjs') {
    fails.push('负路径 B：注释里的假 script 被当成期望集 ⇒ 自动补全可能把假脚本写进 806');
  }
  if (extractExisting('').length || extractScripts('').length) fails.push('边界：空文本竟抽出条目');
  const legacy = [...manifest.matchAll(/'\.\.\/([^']+)'/g)].map((m) => `../${m[1]}`);
  if (!legacy.some((x) => /[\r\n]/.test(x))) fails.push('负路径 C：旧跨行正则在合成样本上没造出假条目 ⇒ 本自证失去意义');
  return fails;
}
function closureSelfTestSamples() {
  const fails = [];
  const files = {
    '/repo/tests/a.mjs': "import { x } from './lib.mjs';\nconst y = 1;\n",
    '/repo/tests/lib.mjs': "export const x = 1;\n",
  };
  const readFile = (fp) => { if (!(fp in files)) throw new Error('no such file'); return files[fp]; };
  const pathExists = (fp) => fp in files;
  const existing = new Set(['../tests/a.mjs']);
  const missing = collectMissingClosure(['/repo/tests/a.mjs'], existing, readFile, pathExists, '/repo');
  if (!missing.includes('../tests/lib.mjs')) fails.push('正路径：a.mjs 的相对依赖 lib.mjs 未登记却没被抓出 ⇒ 闭包检查形同虚设');
  const existing2 = new Set(['../tests/a.mjs', '../tests/lib.mjs']);
  const missing2 = collectMissingClosure(['/repo/tests/a.mjs'], existing2, readFile, pathExists, '/repo');
  if (missing2.length !== 0) fails.push('负路径 A：依赖已登记却仍报漏登 ' + missing2.join(', '));
  const files2 = { '/repo/tests/b.mjs': "import fs from 'node:fs';\nimport p from 'node:path';\n" };
  const readFile2 = (fp) => { if (!(fp in files2)) throw new Error('no such file'); return files2[fp]; };
  const missing3 = collectMissingClosure(['/repo/tests/b.mjs'], new Set(['../tests/b.mjs']), readFile2, (fp) => fp in files2, '/repo');
  if (missing3.length !== 0) fails.push('负路径 B：裸包名 node:* 被当成清单漏登 ' + missing3.join(', '));
  const files3 = { '/repo/tests/c.mjs': "// import { z } from './ghost.mjs';\nconst w = 1;\n" };
  const readFile3 = (fp) => { if (!(fp in files3)) throw new Error('no such file'); return files3[fp]; };
  const missing4 = collectMissingClosure(['/repo/tests/c.mjs'], new Set(['../tests/c.mjs']), readFile3, (fp) => fp in files3, '/repo');
  if (missing4.length !== 0) fails.push('负路径 C：注释里的假 import 被当成漏登 ' + missing4.join(', '));
  const missing5 = collectMissingClosure(['/repo/tests/a.mjs'], new Set(['../tests/a.mjs']), readFile, () => false, '/repo');
  if (!missing5.includes('../tests/lib.mjs')) fails.push('负路径 D：磁盘上不存在就不报漏登 ⇒ 包内必然 import 断裂却无人知');
  return fails;
}
function parseManifestVer(text, kind) {
  const re = kind === 'header'
    ? /^\/\/ V(\d+\.\d+\.\d+) \|/gm
    : /export const VER = 'tools\/8007-ai-pack-config\.js V(\d+\.\d+\.\d+)';/g;
  const all = [...String(text || '').matchAll(re)];
  return all.length ? all[all.length - 1][1] : null;
}
function bumpVersionBlock(text, today, count) {
  const header = parseManifestVer(text, 'header');
  const constant = parseManifestVer(text, 'constant');
  const cmp = (a, b) => {
    const x = (a || '0.0.0').split('.').map(Number);
    const y = (b || '0.0.0').split('.').map(Number);
    for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] - y[i];
    return 0;
  };
  const base = cmp(constant, header) > 0 ? constant : (header || '6.0.40');
  const parts = base.split('.').map(Number);
  parts[2] += 1;
  const next = parts.join('.');
  const marker = "export const VER = 'tools/8007-ai-pack-config.js V";
  const at = String(text || '').indexOf(marker);
  if (at === -1) return { out: String(text || ''), base, next, ok: false };
  const headerLine = `// V${next} | ${today} 自动补全 ${count} 项 run-all 引用但漏登的 tests 顶层脚本`;
  const out = text.slice(0, at) + headerLine + '\n' + text.slice(at)
    .replace(marker + constant + "';", marker + next + "';");
  return { out, base, next, ok: true };
}
function versionBumpSamples() {
  const fails = [];
  const sample = "// V6.0.76 | 旧记录\nexport const VER = 'tools/8007-ai-pack-config.js V6.0.78';\n";
  const r = bumpVersionBlock(sample, '2026-12-07', 3);
  if (!r.ok) fails.push('版本抬升：找不到 806 的 VER 锚点');
  if (r.base !== '6.0.78' || r.next !== '6.0.79') {
    fails.push('版本抬升：头注释 V6.0.76 / 常量 V6.0.78 时应取常量为基线，实得 ' + r.base + '→' + r.next);
  }
  if (!r.out.includes('// V6.0.79 | 2026-12-07 自动补全 3 项')) {
    fails.push('版本抬升：头注释没追加新版本行');
  }
  if (!r.out.includes("export const VER = 'tools/8007-ai-pack-config.js V6.0.79';")) {
    fails.push('版本抬升：VER 常量没对齐到新版本');
  }
  if (/tools\/106-ai-pack-config\.js V/.test(r.out)) {
    fails.push('负路径：旧 106 编号回潮');
  }
  const noHeader = sample.replace(/^\/\/ V6\.0\.76.*\n/m, '');
  const r2 = bumpVersionBlock(noHeader, '2026-12-07', 1);
  if (r2.next !== '6.0.79') fails.push('边界：头注释缺失时应仍以 VER 常量为基线，实得 ' + r2.next);
  return fails;
}
const sampleFails = [...selfTestSamples(), ...versionBumpSamples(), ...closureSelfTestSamples()];
if (sampleFails.length) {
  console.log('❌ 打包清单取样面自证失败 ' + sampleFails.length + ' 处（结论不可信，已中止）：');
  for (const f of sampleFails) console.log('  · ' + f);
  process.exit(1);
}
if (process.argv.includes('--self-test')) {
  console.log('✅ 打包清单自证全过（取样面：真条目/跨行假路径/注释假脚本/空边界/旧口径反证；版本抬升：806 真号/头常量漂移取大/缺失边界；传递闭包：漏登被抓/已登记不误报/裸包名不误报/注释假 import 不误报/磁盘缺失仍报）');
  process.exit(0);
}
const expected = new Set();
for (const f of fs.readdirSync(HR_DIR)) {
  if (f.endsWith('.js')) expected.add(`../tests/health-rules/${f}`);
}
const runallText = fs.readFileSync(RUNALL, 'utf8');
const scripts = extractScripts(runallText);
for (const s of scripts) {
  if (s.startsWith('tests/')) expected.add(`../${s}`);
}
const manifestText = fs.readFileSync(MANIFEST, 'utf8');
const existing = new Set(extractExisting(manifestText));
const closureSeeds = [];
for (const e of existing) {
  if (!e.startsWith('../tests/')) continue;
  const fp = path.join(repoRoot, e.replace(/^\.\.\//, ''));
  if (fs.existsSync(fp) && /\.(?:mjs|js)$/.test(fp)) closureSeeds.push(fp);
}
for (const f of fs.readdirSync(HR_DIR)) {
  if (!f.endsWith('.js')) continue;
  const fp = path.join(HR_DIR, f);
  if (fs.existsSync(fp)) closureSeeds.push(fp);
}
const closureMissing = collectMissingClosure(
  closureSeeds,
  existing,
  (fp) => fs.readFileSync(fp, 'utf8'),
  (fp) => fs.existsSync(fp),
);
for (const e of closureMissing) expected.add(e);
const missing = [...expected].filter((e) => !existing.has(e)).sort();
const stale = [...existing]
  .filter((e) => {
    const fp = path.join(repoRoot, e.replace(/^\.\.\//, ''));
    return !fs.existsSync(fp);
  })
  .sort();
if (missing.length === 0 && stale.length === 0) {
  console.log(`✅ 打包清单(106)完整：health-rules 全登记 + run-all 引用脚本全登记 + 相对 import 传递闭包无漏登（闭包种子 ${closureSeeds.length} 个），无漏登/无陈旧`);
  process.exit(0);
}
console.log(`体检·打包清单完整性自检：发现漏登 ${missing.length} 项、陈旧 ${stale.length} 项`);
for (const m of missing) console.log('  漏登: ' + m);
for (const s of stale) console.log('  陈旧: ' + s + '（磁盘无此文件，仅告警不删）');
if (stale.length) console.log('⚠️ 陈旧条目需人工清理，本次不动。');
if (reportOnly) {
  if (missing.length) console.log('（--report-only：未写入）');
  process.exit(missing.length ? 1 : 0);
}
if (missing.length === 0) {
  console.log('无漏登需补，跳过写入');
  process.exit(0);
}
const today = new Date().toISOString().slice(0, 10);
const lines = manifestText.split('\n');
const insIdx = lines.findIndex((l) => l.includes('// tools（开发工具箱）'));
if (insIdx === -1) {
  console.error('❌ 找不到插入锚点（// tools（开发工具箱）），中止写入避免破坏清单');
  process.exit(1);
}
const addedLine = `    // ${today} 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错`;
const perLine = 4;
const entryLines = [];
for (let i = 0; i < missing.length; i += perLine) {
  const chunk = missing
    .slice(i, i + perLine)
    .map((m) => `'${m}'`)
    .join(', ');
  entryLines.push('    ' + chunk + ',');
}
lines.splice(insIdx, 0, addedLine, ...entryLines);
const bumped = bumpVersionBlock(lines.join('\n'), today, missing.length);
if (!bumped.ok) {
  console.error('❌ 找不到 tools/806 的 VER 常量锚点，中止写入避免抬版本空转');
  process.exit(1);
}
const out = bumped.out;
try {
  fs.writeFileSync(MANIFEST, out, 'utf8');
} catch (e) {
  console.error('❌ 写入 106 失败（只读？）：' + e.message);
  process.exit(1);
}
const after = fs.readFileSync(MANIFEST, 'utf8');
const afterSet = new Set(extractExisting(after));
const stillMissing = missing.filter((m) => !afterSet.has(m));
if (stillMissing.length) {
  console.error('❌ 自动补全后仍有漏登（写入异常）：' + stillMissing.join(', '));
  process.exit(1);
}
const headerAfter = parseManifestVer(after, 'header');
const constAfter = parseManifestVer(after, 'constant');
if (headerAfter !== bumped.next || constAfter !== bumped.next) {
  console.error(`❌ 版本抬升空转：头注释=${headerAfter} / VER=${constAfter}，应为 ${bumped.next}`);
  process.exit(1);
}
console.log(
  `✅ 已自动补全 ${missing.length} 项进入 tools/8007-ai-pack-config.js（V${bumped.base}→V${bumped.next}，头注释/VER 已对齐），请提交。`
);
process.exit(0);
