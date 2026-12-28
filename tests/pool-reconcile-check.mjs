export const VER = 'tests/pool-reconcile-check.mjs V1.1.0';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = (rel) => spawnSync(process.execPath, [path.join(ROOT, rel)], { cwd: ROOT, encoding: 'utf8' });
const outOf = (p) => (p.stdout || '') + (p.stderr || '');
const p9 = run('tools/8029-verify-pools.mjs');
const o9 = outOf(p9);
const m9 = o9.match(/(\d+)\s*\/\s*(\d+)\s*组?\s*一致/);
const ok9 = p9.status === 0 && !!m9 && m9[1] === m9[2];
const p8 = run('tools/8028-verify-registry.mjs');
const o8 = outOf(p8);
const ok8 = p8.status === 0 && /无新漂移/.test(o8);
console.log('=== 工具登记表 / 抽卡池对账工具自检 ===');
console.log('  8029 exit=' + p9.status + ' 汇总=' + (m9 ? `${m9[1]}/${m9[2]}` : '未找到'));
console.log('  8028 exit=' + p8.status + ' ' + (ok8 ? '无新漂移' : '漂移或失败'));
if (!ok9) console.log(o9);
if (!ok8) console.log(o8);
if (!ok9 || !ok8) {
    console.log('RESULT: FAIL ❌ 工具对账口径漂移或工具失败');
    process.exit(1);
}
console.log(`RESULT: PASS ✅ 8028 无新漂移，8029 对账口径未漂（${m9[1]}/${m9[2]}）`);
