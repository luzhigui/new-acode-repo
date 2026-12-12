// tests/health-rules/9174-damage-response-guard.js
// V1.0.0 | 2026-11-30 新建：伤害响应判据必须查 infra/106 的 DAMAGE_RESPONSE_TABLE，禁新增字面量硬编码。
// 规则：core/ modules/ 里禁止「伤害类型与字符串字面量比较」的硬编码分支——
//   「这一刀吃不吃闪/反/盾/减伤」一律查 infra/106 的 DAMAGE_RESPONSE_TABLE。
//   合规：dmgType === DAMAGE_TYPES.DOT        （引用枚举，允许）
//   违规：dmgType === 'dot' / damageType == "true"  （字面量硬编码，拦截）
// 存量：本规则落地时全仓 0 处（伤害类型此前只做标签记账、未参与分支），故白名单为空。
// 放行：该行内写 `// response-guard:allow`。
// 跑法：node tests/health-rules/9174-damage-response-guard.js   （违规退出码 1）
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
    // 自证：一个文件都没扫到 ⇒ 目录路径错/判据腐烂，不许静默通过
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
