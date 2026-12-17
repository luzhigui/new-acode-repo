import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// tests/_lib/enums-source.mjs — infra 枚举源码读取单点（V1.18.0 拆分后的适配层）
// 背景：infra/106-battle-enums.js 从 109KB/1526 行拆成「106 聚合出口 + 114 基础类型 + 115 机制元表 + 116 信号状态」。
//   原本直接 readFileSync('infra/106-battle-enums.js') 做静态取样的规则，拆完会读到空壳。
// 口径：按层序拼接还原「一份全文」，声明集合与拆分前逐字一致；只换取样来源，不改任何判据/阈值/退码。
export const VER = 'tests/_lib/enums-source.mjs V1.0.0';

export const ENUMS_PART_FILES = ['114-enums-core-types.js', '115-enums-mechanic-meta.js', '116-enums-signals.js'];

export function readEnumsSource(root) {
    const base = root || '.';
    const parts = [];
    for (const f of ENUMS_PART_FILES) {
        try { parts.push(readFileSync(join(base, 'infra', f), 'utf8')); } catch (e) { parts.push(''); }
    }
    return parts.join('\n');
}