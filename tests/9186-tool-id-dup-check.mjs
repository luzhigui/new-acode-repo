// tests/9186-tool-id-dup-check.mjs — tools/ 4 位编号撞号检查（node-only，从 8027 迁出）
// 预估字节数：约 1.7 KB（1779 字节）
// V1.0.0 | 2026-12-29 从 8027 迁出为独立 tests 脚本（修浏览器工具链全死 #480）；补 VER 常量与版本日志（ver-drift 断言⑩）
export const VER = 'tests/9186-tool-id-dup-check.mjs V1.0.0';
// 2026-12-29 迁出原因：昨晚 Q10 把本检查塞进 8027-tool-registry.js（浏览器共用常量文件），
//   node:fs/node:url 在浏览器 import 即炸，把 8013/8011/8042 整条工具链拖死（评测不了）。
// 用法：node tests/9186-tool-id-dup-check.mjs   （撞号 exit 1）
//   .json 随附数据（如 8034-eventbus-baseline.json）不算独立工具，不参与撞号
//   「8044b」这类带字母后缀的旧编号同样按 4 位前缀纳入检查
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function findDuplicateToolIds(dir = fileURLToPath(new URL('../tools/', import.meta.url))) {
    const byId = new Map();
    for (const f of readdirSync(dir)) {
        if (!/\.(?:js|mjs|html)$/i.test(f)) continue;
        const m = f.match(/^(\d{4})/);
        if (!m) continue;
        if (!byId.has(m[1])) byId.set(m[1], []);
        byId.get(m[1]).push(f);
    }
    return [...byId.entries()].filter(([, files]) => files.length > 1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const dups = findDuplicateToolIds();
    if (dups.length) {
        console.error('❌ 工具编号撞号：' + dups.map(([id, fs]) => `${id} → ${fs.join(' / ')}`).join('；'));
        process.exit(1);
    }
    console.log('✅ 工具编号唯一：tools/ 下 4 位编号无撞号');
}
