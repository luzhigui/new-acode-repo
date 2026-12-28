export const VER = 'tests/health-rules/9174-damage-response-guard.js V1.0.0';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const DIRS = ['core', 'modules'];
const BAD = /(dmgType|damageType|dType|damageKind)\s*[!=]==?\s*['"`]/;
export function scanDamageResponseHardcode() {
    const bad = [];
    let files = 0;
    for (const d of DIRS) {
        const abs = path.join(ROOT, d);
        if (!fs.existsSync(abs)) continue;
        for (const f of fs.readdirSync(abs)) {
            if (!f.endsWith('.js')) continue;
            files++;
            const lines = fs.readFileSync(path.join(abs, f), 'utf8').split(/\r?\n/);
            lines.forEach((ln, i) => {
                if (!BAD.test(ln)) return;
                if (/response-guard:allow/.test(ln)) return;
                bad.push(`${d}/${f}:${i + 1}  伤害类型字面量硬编码 — 请改查 DAMAGE_RESPONSE_TABLE 或加 // response-guard:allow`);
            });
        }
    }
    if (files === 0) bad.push('（自证失败）core/modules 下未扫到任何 .js，判据腐烂');
    return bad;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const bad = scanDamageResponseHardcode();
    if (bad.length) {
        console.error(`[931-damage-response-guard] ${bad.length} 处伤害类型硬编码：`);
        for (const b of bad) console.error('  ' + b);
        process.exit(1);
    }
    console.log('[931-damage-response-guard] 通过（无伤害类型字面量硬编码）');
}
