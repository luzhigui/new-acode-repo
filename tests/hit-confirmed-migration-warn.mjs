#!/usr/bin/env node
export const VER = 'tests/hit-confirmed-migration-warn.mjs V1.0.0';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['modules', 'core'];
const DMG_HIT_PATTERNS = [
    /!\s*dmg\s*\|\|\s*dmg\s*<=\s*0/,
    /dmg\s*<=\s*0\s*\)\s*return/,
    /if\s*\(\s*dmg\s*<=\s*0/,
    /dmg\s*\?\s*[^:]*:\s*[^;]*return/
];
const WINDOW = 30;   // 监听点后多少行内算「同一监听器附近」
const hits = [];
for (const dir of DIRS) {
    const abs = path.join(ROOT, dir);
    for (const f of fs.readdirSync(abs)) {
        if (!f.endsWith('.js')) continue;
        const rel = `${dir}/${f}`;
        const lines = fs.readFileSync(path.join(abs, f), 'utf8').split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
            if (!lines[i].includes('AFTER_DAMAGE_APPLIED')) continue;
            for (let j = i; j < Math.min(lines.length, i + WINDOW); j++) {
                if (DMG_HIT_PATTERNS.some(re => re.test(lines[j]))) {
                    hits.push({ rel, at: i + 1, guard: j + 1, code: lines[j].trim().slice(0, 90) });
                    break;
                }
            }
        }
    }
}
console.log('=== HIT_CONFIRMED 迁移提醒（警告级，不影响退码） ===');
if (hits.length === 0) {
    console.log('✅ 未发现「用 dmg 判命中」的 AFTER_DAMAGE_APPLIED 监听器');
} else {
    for (const h of hits) {
        console.log(`[警告] ${h.rel}:${h.guard} 用 dmg 判命中，建议迁到 HIT_CONFIRMED（监听点在第 ${h.at} 行）`);
        console.log(`        ${h.code}`);
    }
    console.log(`\n合计 ${hits.length} 处待迁（阶段 D 归表时逐条处理）`);
}
process.exit(0);
