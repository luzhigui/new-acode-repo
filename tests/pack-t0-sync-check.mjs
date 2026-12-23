// tests/pack-t0-sync-check.mjs — T0 打包清单一致性守门（8007 ENGINE_HIGH_FREQ 为唯一真源，8008 t0 必须同步）
// V1.0.0 | 2026-12-23 架构行动：防再出现「8007 有 227 / 8008 没有」的默认 T0 清单漂移
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VER = 'tests/pack-t0-sync-check.mjs V1.0.0';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const { ENGINE_HIGH_FREQ } = await import('../tools/8007-ai-pack-config.js');
const packPath = path.join(repoRoot, 'tools/8008-default-pack.json');
const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));

const expect = [...ENGINE_HIGH_FREQ].map((p) => String(p).replace(/^\.\.\//, ''));
const actual = Array.isArray(pack.t0) ? pack.t0 : [];
const missing = expect.filter((p) => !actual.includes(p));
const extra = actual.filter((p) => !expect.includes(p));
const dup = actual.filter((p, i) => actual.indexOf(p) !== i);
const missingFiles = [...new Set([...expect, ...actual])].filter((p) => !fs.existsSync(path.join(repoRoot, p)));

if (missing.length || extra.length || dup.length || missingFiles.length) {
    console.log('❌ T0 打包清单(8007/8008)不一致：');
    if (missing.length) console.log('  8008 缺: ' + missing.join(', '));
    if (extra.length) console.log('  8008 多: ' + extra.join(', '));
    if (dup.length) console.log('  8008 重复: ' + [...new Set(dup)].join(', '));
    if (missingFiles.length) console.log('  磁盘缺失: ' + missingFiles.join(', '));
    process.exit(1);
}
console.log(`✅ T0 打包清单一致：8007 ENGINE_HIGH_FREQ = 8008 t0（${expect.length} 项），无漏登/多项/重复/磁盘缺失`);
