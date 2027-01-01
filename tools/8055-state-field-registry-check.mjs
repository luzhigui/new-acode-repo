// tools/8055-state-field-registry-check.mjs — state._ 字段冻结登记校验器（只读校验，可单独运行）
// 预估字节数：约 6 KB
// V1.0.0 | 2027-01-01 P2：扫描现存 .state._xxx 用法 vs core/264 登记表；新增未登记字段或登记条目不合法 exit 1，登记多余仅告警。
// 用法：node tools/8055-state-field-registry-check.mjs [--json]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const json = args.includes('--json');
if (args.includes('--help') || args.includes('-h')) {
    console.log('用法：node tools/8055-state-field-registry-check.mjs [--json]');
    console.log('校验 .state._xxx 是否全部登记在 core/264-state-field-registry.js；新增未登记字段 exit 1，登记多余只告警。');
    process.exit(0);
}

async function loadRegistryModule(relPath) {
    try {
        const src = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
        return await import(`data:text/javascript;base64,${Buffer.from(src, 'utf8').toString('base64')}`);
    } catch (err) {
        console.error(`⚠ 加载失败 ${relPath}：${err.message}`);
        return null;
    }
}

const registryMod = await loadRegistryModule('core/264-state-field-registry.js');
const STATE_FIELD_REGISTRY = registryMod && registryMod.STATE_FIELD_REGISTRY ? registryMod.STATE_FIELD_REGISTRY : null;
const schemaMod = await loadRegistryModule('core/233-state-schema-data.js');
const schemaKeys = new Set();
if (schemaMod) {
    for (const sch of [schemaMod.ROUND_STATE_SCHEMA, schemaMod.BATTLE_STATE_SCHEMA]) {
        if (sch && typeof sch === 'object') for (const k of Object.keys(sch)) schemaKeys.add(k);
    }
}

const DIRS = ['core', 'modules', 'ui', 'player', 'render', 'fx'];
const usage = new Map();
for (const dir of DIRS) {
    const p = path.join(ROOT, dir);
    if (!fs.existsSync(p)) continue;
    for (const f of fs.readdirSync(p).filter(x => x.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(p, f), 'utf8');
        const re = /\.state\.(_[A-Za-z0-9_]+)\s*=(?!=)|\.state\.(_[A-Za-z0-9_]+)\b/g;
        let m;
        while ((m = re.exec(src))) {
            const key = m[1] || m[2];
            const rec = usage.get(key) || { key, writes: 0, reads: 0 };
            if (m[1]) rec.writes++; else rec.reads++;
            usage.set(key, rec);
        }
    }
}

const registry = STATE_FIELD_REGISTRY || {};
const scannedKeys = [...usage.keys()].sort();
const registeredKeys = Object.keys(registry);
const missing = scannedKeys.filter(k => !registry[k]);
const extra = registeredKeys.filter(k => !usage.has(k));
const ALLOWED_OWNER = new Set(['engine', 'common', 'role']);
const ALLOWED_RESET = new Set(['round', 'battle', 'create', 'transient']);
const ALLOWED_TYPE = new Set(['boolean', 'number', 'string', 'array', 'object']);
const invalidEntries = [];
function checkEntry(key, meta) {
    const problems = [];
    if (!meta || typeof meta !== 'object') {
        invalidEntries.push({ key, problems: ['条目必须是对象'] });
        return;
    }
    if (!ALLOWED_OWNER.has(meta.owner)) problems.push(`owner 非法：${meta.owner}`);
    if (!ALLOWED_RESET.has(meta.reset)) problems.push(`reset 非法：${meta.reset}`);
    if (typeof meta.writer !== 'string' || !meta.writer.trim()) problems.push('writer 缺失');
    else {
        const writerFile = String(meta.writer).split(/\s|\+/)[0];
        if (!/^(core|modules|ui|player|render|fx)\/[^/]+\.js$/.test(writerFile) || !fs.existsSync(path.join(ROOT, writerFile))) {
            problems.push(`writer 文件不存在或路径不合法：${meta.writer}`);
        }
    }
    if (!ALLOWED_TYPE.has(meta.type)) problems.push(`type 非法：${meta.type}`);
    if (!Object.prototype.hasOwnProperty.call(meta, 'default')) problems.push('default 缺失');
    if (typeof meta.summary !== 'string' || !meta.summary.trim()) problems.push('summary 缺失');
    if (problems.length) invalidEntries.push({ key, problems });
}
for (const key of registeredKeys) checkEntry(key, registry[key]);
const schemaMissing = schemaMod ? registeredKeys.filter(k => !schemaKeys.has(k)) : [];

const ok = !!(STATE_FIELD_REGISTRY && missing.length === 0 && invalidEntries.length === 0);
const report = {
    ok,
    totalScanned: scannedKeys.length,
    totalRegistered: registeredKeys.length,
    matched: scannedKeys.length - missing.length,
    missing,
    extra,
    invalidEntries,
    schemaChecked: !!schemaMod,
    schemaMissing,
    usage: scannedKeys.map(k => ({ key: k, ...usage.get(k) }))
};

if (json) {
    console.log(JSON.stringify(report, null, 2));
} else {
    console.log('state._ 字段登记校验（core/264-state-field-registry.js）');
    console.log(`扫描字段 ${scannedKeys.length} 个 · 登记 ${registeredKeys.length} 个 · 已登记 ${report.matched}/${scannedKeys.length} · 未登记 ${missing.length} 个 · 登记多余 ${extra.length} 个 · 结构违规 ${invalidEntries.length} 条`);
    if (!STATE_FIELD_REGISTRY) console.error('❌ 未加载 core/264-state-field-registry.js');
    if (missing.length) console.error(`❌ 新增未登记 state._ 字段（${missing.length}）：${missing.join('、')}`);
    for (const item of invalidEntries) console.error(`❌ 登记条目非法 ${item.key}：${item.problems.join('；')}`);
    if (extra.length) console.error(`⚠ 登记表中有 ${extra.length} 个字段当前源码未扫描到（仅告警，不拦截）：${extra.join('、')}`);
    if (schemaMissing.length) console.error(`⚠ 登记表中有 ${schemaMissing.length} 个字段未出现在 core/233 schema（仅告警）：${schemaMissing.join('、')}`);
    if (ok) console.log('✅ PASS：现有 state._ 字段全部在冻结登记表内且条目结构合法');
    else console.error('❌ FAIL：请补 core/264-state-field-registry.js 或修正非法条目');
}
if (!ok) process.exitCode = 1;
