// tests/voice-lines-registry-audit.mjs — 角色语音台词表 ↔ assets/voice 静态守门
// 检查：362 中所有 wav 引用存在、非空、RIFF/WAVE 头有效；无重复引用；assets/voice 无孤儿 wav
// 预估字节数：约 2.7 KB（2710 字节）
// 用法：node tests/voice-lines-registry-audit.mjs
export const VER = 'tests/voice-lines-registry-audit.mjs V1.0.1';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VOICE_MODULE_REL = 'modules/362-voice-lines.js';
const VOICE_JS = path.join(ROOT, 'modules', '362-voice-lines.js');
const VOICE_DIR = path.join(ROOT, 'assets', 'voice');

function fail(msg) { console.error('❌ ' + msg); errors++; }
let errors = 0;

if (!fs.existsSync(VOICE_JS)) fail('缺少模块: ' + VOICE_MODULE_REL);
if (!fs.existsSync(VOICE_DIR)) fail('缺少目录: assets/voice');

let refs = [];
if (fs.existsSync(VOICE_JS)) {
    const src = fs.readFileSync(VOICE_JS, 'utf8');
    const re = /'([A-Za-z0-9_]+\.wav)'/g;
    let m;
    while ((m = re.exec(src))) refs.push(m[1]);
}

const counts = new Map();
for (const f of refs) counts.set(f, (counts.get(f) || 0) + 1);
for (const [f, n] of counts) if (n > 1) fail(`台词表重复引用 wav: ${f} × ${n}`);

let missing = 0, badHeader = 0, tooSmall = 0;
for (const f of counts.keys()) {
    const p = path.join(VOICE_DIR, f);
    if (!fs.existsSync(p)) { fail(`缺少文件: assets/voice/${f}`); missing++; continue; }
    const st = fs.statSync(p);
    if (st.size < 1000) { fail(`文件过小: assets/voice/${f} (${st.size} 字节)`); tooSmall++; continue; }
    const fd = fs.openSync(p, 'r');
    const buf = Buffer.alloc(12);
    fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);
    if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
        fail(`非 RIFF/WAVE 文件: assets/voice/${f}`); badHeader++;
    }
}

const diskFiles = fs.existsSync(VOICE_DIR) ? fs.readdirSync(VOICE_DIR).filter(f => f.toLowerCase().endsWith('.wav')).sort() : [];
const refSet = new Set(refs);
const orphans = diskFiles.filter(f => !refSet.has(f));
for (const f of orphans) fail(`孤儿 wav（未被 362 引用）: assets/voice/${f}`);

const summary = `台词表引用 ${refs.length} 条（去重 ${counts.size}）/ assets/voice 文件 ${diskFiles.length} 个 / 缺失 ${missing} / 过小 ${tooSmall} / 头部异常 ${badHeader} / 孤儿 ${orphans.length}`;
if (errors > 0) {
    console.error('结果：' + summary + ' · 失败 ' + errors + ' 项');
    process.exit(1);
}
console.log('结果：' + summary + ' · 全部通过');
process.exit(0);