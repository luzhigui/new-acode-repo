#!/usr/bin/env node
// tests/hit-confirmed-migration-warn.mjs — 阶段 A3：HIT_CONFIRMED 迁移提醒（纯静态 · 警告级 · 永不退非 0）
//
// 判据（只提示、不判红）：
//   扫 modules/ 与 core/ 里挂 SIGNAL_TYPES.AFTER_DAMAGE_APPLIED 的监听器，
//   若监听点附近出现「用 dmg 判命中/没打中」的写法（如 `if (!dmg || dmg <= 0) return`），
//   打一行 [警告]，建议改成挂 HIT_CONFIRMED（2026-12-13 阶段 A 新增的打中确认广播）。
//   理由：这些早退把「没打中」和「打中了但伤害为 0（护罩挡下）」两种语义混成一个，
//   而 HIT_CONFIRMED 只描述「打中」这件事、与伤害数值解耦。见 19 技能分类体系.md §三 层③。
//
// 用法：node tests/hit-confirmed-migration-warn.mjs
// 退出码：恒 0（警告级，不许挡仓库）
//
// 版本 V1.0.0（2026-12-13）｜预估 2.6 KB

// tests/hit-confirmed-migration-warn.mjs | V1.0.0 | 2026-12-13 阶段 A3 HIT_CONFIRMED 迁移提醒（警告级）
export const VER = 'tests/hit-confirmed-migration-warn.mjs V1.0.0';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['modules', 'core'];
// 「用 dmg 判命中」的写法指纹（按行匹配，宁漏不误报）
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
