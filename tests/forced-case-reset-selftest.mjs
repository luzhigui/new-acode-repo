export const VER = 'tests/forced-case-reset-selftest.mjs V1.0.0';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FORCE_KEYS, RESET_VALUE } from './_lib/forced-case-normalize.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const SCHEMA_REL = 'infra/112-store-schema.js';
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };
const schemaPath = path.join(root, SCHEMA_REL);
if (!fs.existsSync(schemaPath)) {
    console.log('❌ 零触发守卫：schema 文件不存在：' + SCHEMA_REL);
    process.exit(1);
}
const raw = fs.readFileSync(schemaPath, 'utf8');
const code = raw.split('\n').map(l => l.replace(/\/\/.*$/, '')).join('\n');
const TYPES = {};   // key -> array of type names
for (const m of code.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*\{\s*type\s*:\s*(\[[^\]]*\]|[A-Za-z_$][\w$.]*)/g)) {
    const key = m[1];
    const rawType = m[2].replace(/[[\]]/g, '').trim();
    TYPES[key] = rawType.split(',').map(s => s.trim()).filter(Boolean);
}
const BOOL_TOKENS = ['BOOLEAN', 'BOOL'];
const STR_TOKENS = ['STRING', 'STR'];
const isBoolType = (t) => BOOL_TOKENS.some(tok => t.includes(tok));
const isStrType = (t) => STR_TOKENS.some(tok => t.includes(tok));
const rvKeys = Object.keys(RESET_VALUE).sort();
const fkKeys = [...FORCE_KEYS].sort();
const onlyRv = rvKeys.filter(k => !fkKeys.includes(k));
const onlyFk = fkKeys.filter(k => !rvKeys.includes(k));
ok(onlyRv.length === 0, '① RESET_VALUE 有多余键（不在 FORCE_KEYS 里）：' + onlyRv.join(', '));
ok(onlyFk.length === 0, '① FORCE_KEYS 有键缺复位值：' + onlyFk.join(', '));
for (const k of fkKeys) {
    if (!rvKeys.includes(k)) continue;
    const types = TYPES[k];
    if (!types || types.length === 0) continue;   // ③ 单独判
    const v = RESET_VALUE[k];
    const acceptBool = types.some(isBoolType);
    const acceptStr = types.some(isStrType);
    const vIsBool = typeof v === 'boolean';
    const vIsNull = v === null;
    const vIsStr = typeof v === 'string';
    const legal = (acceptBool && vIsBool) || (acceptStr && (vIsStr || vIsNull));
    ok(legal, `② 复位值类型不符：${k} = ${JSON.stringify(v)}（schema 声明 ${types.join('|')}）`);
}
for (const k of fkKeys) {
    ok(TYPES[k] && TYPES[k].length > 0, `③ schema 未声明 ${k} 的类型（不许当「无约束」放过）`);
}
ok(FORCE_KEYS.length >= 9, `④ FORCE_KEYS ${FORCE_KEYS.length} 条 < 9（有人删了一批）`);
ok(rvKeys.length >= 9, `④ RESET_VALUE ${rvKeys.length} 条 < 9（有人删了一批）`);
{
    const strKey = fkKeys.find(k => (TYPES[k] || []).some(isStrType) && !(TYPES[k] || []).some(isBoolType));
    if (strKey) {
        let rejected = false;
        try {
            const mod = await import('../infra/112-store-schema.js');
            mod.validateStoreValue(strKey, false);
        } catch (e) { rejected = true; }
        ok(rejected, `⑤ 反向样本：${strKey} 塞 boolean 竟被 schema 接受（②空转了？）`);
    } else {
        ok(false, '⑤ 找不到纯 string 型的 force 键做反向样本（schema 类型表可能变了）');
    }
}
if (fails.length) {
    console.log('❌ 强制开关复位形态自检失败（' + fails.length + ' 条）：');
    for (const f of fails) console.log('  - ' + f);
    process.exit(1);
}
console.log(`✅ 强制开关复位形态自检通过（FORCE_KEYS ${FORCE_KEYS.length} 条 / RESET_VALUE ${rvKeys.length} 条 · 键集双向相等 · 复位值类型合 schema · schema 无漏声明 · 反向样本咬住）`);
