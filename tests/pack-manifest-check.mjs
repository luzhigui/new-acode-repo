// V1.3.0 | 2026-12-23 看板 #377：期望集新增「相对 import 传递闭包」——原期望集只看 run-all 直接引用的
//   tests 脚本，漏登的**传递依赖**（如 _lib/js-lex-mask.mjs 被 4 个已登记消费方 import）抓不到，
//   包内跑这些脚本必 ERR_MODULE_NOT_FOUND。现从已登记 tests 脚本出发递归追相对 import 闭包，
//   闭包内未登记的 tests/ 文件一并计入漏登（只追 tests/ 内，主代码模块不在复制包口径内）。
//   自证 5 路：漏登被抓 / 已登记不误报 / 裸包名 node:* 不误报 / 注释里假 import 不误报 / 磁盘缺失仍报漏登。
//   ★ 必打包集口径、漏登/陈旧判据、自动补全写入逻辑一字未动；只增期望集的一条来源。
// V1.2.0 | 2026-12-07 第330轮：修自动补全的版本抬升静默空转。
//   实证：抬版本正则写死 `tools/106-ai-pack-config.js`（106 是旧编号），806 永远匹配不上 ⇒
//   每次自动补全都走 6.0.40→6.0.41 兜底，两处 replace 全落空；头注释停在 V6.0.77、
//   VER 常量却在 V6.0.78，ver-drift「版本号遗忘抬升绊线」长期报红。本轮改按真实 806 解析，
//   头注释追加一行、VER 常量对齐，取两者较大者作基线（顺手收口既有漂移）；写完必复查两者相等。
//   判据、漏登/陈旧口径、CHECKS 分母、退码语义一字未动。
// V1.1.0 | 2026-11-11 白天迭代：修取样面被注释污染。
//   实证：清单 806 第 23 行注释里写「只认 '../ 前缀，不受影响）」，旧正则 /'\.\.\/([^']+)'/g
//   的 [^'] 允许跨行，把注释里的半个引号一路吞到下一个真条目的引号，造出一条含整段注释的
//   假路径 ⇒ 「陈旧 1 项」长期假红；更险的是 run-all 侧同样全文抠 script:，注释里写个假脚本名
//   会被当成期望集，进而被「自动补全」真写进 806（不是只报错）。
//   修法：两处取样都先剥注释（用公共件 stripComments，不抄第二份），且条目正则禁止跨行；
//   第 6 步「写入后复查」也走同一个抽取器，避免两处口径分叉。
//   ★ 必打包集、漏登/陈旧判据、自动补全写入逻辑一字未动；只改「从哪读」。
// tests/pack-manifest-check.mjs | V1.0.0 | 2026-10-27 第143轮(续)：打包清单(106)完整性自检 + 自动补全
// 职责：自动帮「工具文件复制器」(tools/8007-ai-pack-config.js 的 ALL_PROJECT_FILES 清单) 检测漏登并补上。
//   必打包集（遗漏 = 包内真问题）：
//     ① 全部 tests/health-rules/*.js —— rules-replay 走 readdir 自动加载，漏登 ⇒ 包内静默丢弃该规则、无报错无覆盖。
//     ② run-all.mjs 的 CHECKS/OBSERVES 里 `script:` 指向的 tests/* —— spawnSync 直跑，漏登 ⇒ 包内找不到文件即跳过/报错。
//   任何磁盘有、清单漏登的，自动补进 ALL_PROJECT_FILES 的 tests 段末尾，并抬版本号（头注释 + VER 常量）。
//   反向：清单条目指向磁盘不存在的文件 ⇒ 仅告警、不擅删（删除有风险，交人工）。
// 退出码：0 = 完整或已自动补全；1 = 只读环境写失败，或 --report-only 且有漏登。
// 幂等：补完后再次运行即 0 漏登（不重复写入）。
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

/** 清单条目抽取：只认剥注释后的真代码，且单引号内容不许跨行（防注释残片吞掉几十行）。 */
function extractExisting(text) {
  const code = stripComments(String(text || ''));
  return [...new Set(
    [...code.matchAll(/'\.\.\/([^'\r\n]+)'/g)].map((m) => `../${m[1]}`)
  )];
}

/** run-all 清单脚本抽取：同取样面，注释里的 `script: 'tests/fake.mjs'` 不算条目。 */
function extractScripts(text) {
  const code = stripComments(String(text || ''));
  return [...code.matchAll(/script:\s*'([^'\r\n]+)'/g)].map((m) => m[1]);
}

/**
 * V1.3.0（#377）：相对 import 说明符抽取（静态 import / export-from），只看剥注释后的真代码。
 * 只认以 ./ 或 ../ 开头的相对说明符；裸包名（node:* 等）不是清单条目，不参与闭包。
 */
function extractRelativeSpecifiers(text) {
  const code = stripComments(String(text || ''));
  const out = [];
  for (const m of code.matchAll(/(?:^|\n)[ \t]*import\s+(?:[^;]*?\sfrom\s+)?['"]([^'"]+)['"]/g)) out.push(m[1]);
  for (const m of code.matchAll(/(?:^|\n)[ \t]*export\s+(?:\*|\{[^;]*?\})\s*from\s+['"]([^'"]+)['"]/g)) out.push(m[1]);
  return out.filter((s) => s.startsWith('./') || s.startsWith('../'));
}

/**
 * V1.3.0（#377）：已登记 tests 文件的**相对 import 传递闭包** —— 漏登的传递依赖（如 _lib 公共件）
 *   在包内会让消费方 import 断裂（ERR_MODULE_NOT_FOUND），而原期望集只看 run-all 直接引用的脚本，抓不到。
 *   纯函数：seeds = 已登记且磁盘存在的 tests 文件；返回未登记的相对依赖清单条目（../ 前缀形式）。
 *   路径换算必须相对**清单所在目录**（tools/ 的父目录 = 仓库根），故以 repoRoot 为基准；
 *   合成样本用 /repo/tests/... 形态时由 baseRoot 参数指定对应根，保证纯函数可测。
 */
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

/** V1.1.0 纯内存自证：正路径保真条目、负路径挡住两类注释污染、边界不抛异常。 */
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
  // 反向证明：若退回未剥注释的旧正则，上述样本必然产出假条目（防后人把剥注释删掉）
  const legacy = [...manifest.matchAll(/'\.\.\/([^']+)'/g)].map((m) => `../${m[1]}`);
  if (!legacy.some((x) => /[\r\n]/.test(x))) fails.push('负路径 C：旧跨行正则在合成样本上没造出假条目 ⇒ 本自证失去意义');
  return fails;
}

/** V1.3.0（#377）纯内存自证：传递依赖闭包能抓到漏登的 _lib 公共件，且不误报裸包名/注释里的说明符。 */
function closureSelfTestSamples() {
  const fails = [];
  // 合成文件系统：a.mjs 消费 lib.mjs（未登记）→ 必须被抓出来
  const files = {
    '/repo/tests/a.mjs': "import { x } from './lib.mjs';\nconst y = 1;\n",
    '/repo/tests/lib.mjs': "export const x = 1;\n",
  };
  const readFile = (fp) => { if (!(fp in files)) throw new Error('no such file'); return files[fp]; };
  const pathExists = (fp) => fp in files;
  const existing = new Set(['../tests/a.mjs']);
  const missing = collectMissingClosure(['/repo/tests/a.mjs'], existing, readFile, pathExists, '/repo');
  if (!missing.includes('../tests/lib.mjs')) fails.push('正路径：a.mjs 的相对依赖 lib.mjs 未登记却没被抓出 ⇒ 闭包检查形同虚设');
  // 已登记的依赖不应再报
  const existing2 = new Set(['../tests/a.mjs', '../tests/lib.mjs']);
  const missing2 = collectMissingClosure(['/repo/tests/a.mjs'], existing2, readFile, pathExists, '/repo');
  if (missing2.length !== 0) fails.push('负路径 A：依赖已登记却仍报漏登 ' + missing2.join(', '));
  // 裸包名（node:fs 等）不是清单条目，不该被抓
  const files2 = { '/repo/tests/b.mjs': "import fs from 'node:fs';\nimport p from 'node:path';\n" };
  const readFile2 = (fp) => { if (!(fp in files2)) throw new Error('no such file'); return files2[fp]; };
  const missing3 = collectMissingClosure(['/repo/tests/b.mjs'], new Set(['../tests/b.mjs']), readFile2, (fp) => fp in files2, '/repo');
  if (missing3.length !== 0) fails.push('负路径 B：裸包名 node:* 被当成清单漏登 ' + missing3.join(', '));
  // 注释里的说明符不是真 import ⇒ 不该被抓
  const files3 = { '/repo/tests/c.mjs': "// import { z } from './ghost.mjs';\nconst w = 1;\n" };
  const readFile3 = (fp) => { if (!(fp in files3)) throw new Error('no such file'); return files3[fp]; };
  const missing4 = collectMissingClosure(['/repo/tests/c.mjs'], new Set(['../tests/c.mjs']), readFile3, (fp) => fp in files3, '/repo');
  if (missing4.length !== 0) fails.push('负路径 C：注释里的假 import 被当成漏登 ' + missing4.join(', '));
  // 咬牙：把 lib.mjs 从文件系统里删掉（磁盘不存在）⇒ 仍应报漏登（漏登本身就是问题）
  const missing5 = collectMissingClosure(['/repo/tests/a.mjs'], new Set(['../tests/a.mjs']), readFile, () => false, '/repo');
  if (!missing5.includes('../tests/lib.mjs')) fails.push('负路径 D：磁盘上不存在就不报漏登 ⇒ 包内必然 import 断裂却无人知');
  return fails;
}

/** 版本解析：头注释取最后一条 `// Vx.y.z |`，常量取 806 的 VER；两边都可能各自漂移。 */
function parseManifestVer(text, kind) {
  const re = kind === 'header'
    ? /^\/\/ V(\d+\.\d+\.\d+) \|/gm
    : /export const VER = 'tools\/8007-ai-pack-config\.js V(\d+\.\d+\.\d+)';/g;
  const all = [...String(text || '').matchAll(re)];
  return all.length ? all[all.length - 1][1] : null;
}

/** V1.2.0 纯函数：头注释追加版本行 + VER 常量对齐；基线取两者较大，避免旧漂移被带进下一版。 */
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

/** V1.2.0 纯内存自证：806 真号解析、头/常量漂移取大、旧 106 正则反证。 */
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

// ★ 每次跑都先自证（纯内存、零 IO）：取样面一旦回潮，后面的漏登/陈旧结论全是假的。
//   --self-test 只是「只跑自证并早退」的开关，不是自证生效的前提。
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

// ---- 1) 期望集 ----
const expected = new Set();

// ① health-rules 全量
for (const f of fs.readdirSync(HR_DIR)) {
  if (f.endsWith('.js')) expected.add(`../tests/health-rules/${f}`);
}

// ② run-all 引用的 tests 脚本
const runallText = fs.readFileSync(RUNALL, 'utf8');
const scripts = extractScripts(runallText);
for (const s of scripts) {
  if (s.startsWith('tests/')) expected.add(`../${s}`);
}

// ---- 2) 清单现有条目 ----
const manifestText = fs.readFileSync(MANIFEST, 'utf8');
const existing = new Set(extractExisting(manifestText));

// ③ V1.3.0（#377）已登记 tests 文件的相对 import 传递闭包：漏登的传递依赖（_lib 公共件等）
//   在包内会让消费方 import 断裂（ERR_MODULE_NOT_FOUND），原期望集只看 run-all 直接引用的脚本，抓不到。
//   种子 = 清单里已登记且磁盘存在的 tests 顶层脚本 + health-rules 脚本。
//   ★ 追的是**仓库内全部相对依赖**（_lib 公共件、主代码模块、tools 脚本都可能）——
//     复制包本来就随包发主代码（清单里已有 core/* 与 tools/* 若干），所以"被 import 就得随包"是同一口径；
//     只追 tests/ 内会漏掉 core//tools/ 的传递依赖，与清单实际口径不一致。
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

// ---- 3) 漏登 / 陈旧 ----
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

// ---- 4) 自动补全：在 `// tools（开发工具箱）` 之前插入 ----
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

// ---- 5) 抬版本号（头注释追加 + VER 常量对齐，基线取头/常量较大者）----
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

// ---- 6) 自证：重写后确实都登记了 ----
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
