// tools/8032-pack-config-sync-check.mjs — 校验打包清单（tools/8007）是否覆盖全部主代码 JS 文件
// 用法：node tools/8032-pack-config-sync-check.mjs（有漏登 exit 1）
// 预估字节数：约 1.3 KB（1300 字节）
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..');
const cfg = fs.readFileSync(path.join(ROOT, 'tools/8007-ai-pack-config.js'), 'utf8');
const listed = new Set([...cfg.matchAll(/['"]\.\.\/((?:core|modules|player|render|ui|infra)\/[^'"]+\.js)['"]/g)].map(m => m[1]));
const dirs = ['infra', 'core', 'modules', 'player', 'render', 'ui'];
const missing = [];
for (const d of dirs) {
    for (const f of fs.readdirSync(path.join(ROOT, d))) {
        if (!f.endsWith('.js')) continue;
        const rel = `${d}/${f}`;
        if (!listed.has(rel)) missing.push(rel);
    }
}
if (missing.length) {
    console.error(`❌ 打包清单漏登 ${missing.length} 个文件：`);
    for (const m of missing.slice(0, 50)) console.error('  - ' + m);
    process.exit(1);
}
console.log(`✅ 打包清单覆盖完整：${dirs.join('/')} 共 ${listed.size} 条`);