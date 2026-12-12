// tests/health-rules/9173-state-key-tag-guard.js
// V1.0.0 | 2026-11-30 新建：218 字段分类强制加标（[STATE]/[FLAG]/[COEF]/[AUX]）。
// 规则：core/218-state-keys.js 的 ROUND_STATE_SCHEMA / BATTLE_STATE_SCHEMA 每个字段定义行尾，
//   必须带 [STATE] / [FLAG] / [COEF] / [AUX] 之一（语义见 218 文件头分类说明）。
//   漏标 = 新增字段没想清归属，报错提示「状态字段 XXX 未标注分类」。
// 放行：该行内写 `// tag-guard:allow`。
// 跑法：node tests/health-rules/9173-state-key-tag-guard.js   （违规退出码 1）
export const VER = 'tests/health-rules/9173-state-key-tag-guard.js V1.0.0';

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const TARGET = path.join(ROOT, 'core/218-state-keys.js');
const TAGS = /\[(STATE|FLAG|COEF|AUX)\]/;
const DEF = /^\s{4}_\w+:\s*\{\s*type:\s*STATE_FIELD_TYPES\./;

export function scanStateKeyTags() {
    const lines = fs.readFileSync(TARGET, 'utf8').split(/\r?\n/);
    const bad = [];
    let scanned = 0;
    lines.forEach((ln, i) => {
        if (!DEF.test(ln)) return;
        scanned++;
        if (TAGS.test(ln)) return;
        if (/tag-guard:allow/.test(ln)) return;
        const name = (ln.match(/^\s*(_\w+):/) || [])[1] || '?';
        bad.push(`core/218-state-keys.js:${i + 1}  状态字段 ${name} 未标注分类`);
    });
    // 自证：schema 解析不到任何字段定义 ⇒ 判据已腐烂，不许静默通过
    if (scanned === 0) bad.push('（自证失败）core/218-state-keys.js 未解析到任何字段定义，判据腐烂');
    return bad;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const bad = scanStateKeyTags();
    if (bad.length) {
        console.error(`[930-state-key-tag-guard] ${bad.length} 个字段漏标分类：`);
        for (const b of bad) console.error('  ' + b);
        process.exit(1);
    }
    console.log('[930-state-key-tag-guard] 通过（218 字段全部标注分类）');
}
