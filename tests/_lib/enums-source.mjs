import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
