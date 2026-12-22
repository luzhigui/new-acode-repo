// tests/pool-reconcile-check.mjs — 8029 抽卡池对账工具自检（只读）
// 目的：把「谁记得跑 tools/8029」变成每轮 run-all 必跑；8029 的独立重算口径一旦漂移、或它自己坏了，本件即红。
// 预估字节数：约 1.2 KB（1240 字节）
export const VER = 'tests/pool-reconcile-check.mjs V1.0.0';

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const p = spawnSync(process.execPath, [path.join(ROOT, 'tools/8029-verify-pools.mjs')], { cwd: ROOT, encoding: 'utf8' });
const out = (p.stdout || '') + (p.stderr || '');
const m = out.match(/(\d+)\s*\/\s*(\d+)\s*组?\s*一致/);
const ok = p.status === 0 && !!m && m[1] === m[2];
console.log('=== 8029 抽卡池对账工具自检 ===');
console.log('  exit=' + p.status + ' 汇总=' + (m ? `${m[1]}/${m[2]}` : '未找到'));
if (!ok) {
    console.log(out);
    console.log('RESULT: FAIL ❌ 8029 对账口径漂移或工具失败');
    process.exit(1);
}
console.log(`RESULT: PASS ✅ 8029 对账口径未漂（${m[1]}/${m[2]}）`);