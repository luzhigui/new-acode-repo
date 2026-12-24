// tests/voice-lines-registry-audit.mjs — 角色语音台词表 ↔ assets/voice 静态守门
// 检查：362 中所有 wav 引用存在、非空、RIFF/WAVE 头有效；无重复引用；assets/voice 无孤儿 wav；全仓 voiceCue 指向的 name/event 均在 362 有台词
// 预估字节数：约 4.8 KB（约 4900 字节）
// 用法：node tests/voice-lines-registry-audit.mjs
export const VER = 'tests/voice-lines-registry-audit.mjs V1.1.0';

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

// 结构化 voiceCue 守门：全仓 voiceCue: { name: '...', event: '...' } 必须在 362 的 EVENT_RAW 有对应台词
const eventMap = new Map();
if (fs.existsSync(VOICE_JS)) {
    const src = fs.readFileSync(VOICE_JS, 'utf8');
    const block = src.match(/const EVENT_RAW = \{([\s\S]*?)\n\};/);
    if (block) {
        let curName = null;
        for (const line of block[1].split(/\r?\n/)) {
            const nm = line.match(/^\s{4}'([^']+)':\s*\{/);
            if (nm) {
                curName = nm[1];
                if (!eventMap.has(curName)) eventMap.set(curName, new Set());
                continue;
            }
            const ev = line.match(/^\s{8}([A-Za-z0-9_]+):\s*\[/);
            if (ev && curName) eventMap.get(curName).add(ev[1]);
        }
    }
}
function collectJs(dir, out) {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) {
            if (ent.name === 'node_modules' || ent.name === 'assets' || ent.name === 'tests') continue;
            collectJs(p, out);
        } else if (ent.isFile() && ent.name.endsWith('.js')) {
            out.push(p);
        }
    }
}
const jsFiles = [];
for (const d of ['modules', 'core', 'player', 'fx', 'render', 'ui', 'infra', 'content']) collectJs(path.join(ROOT, d), jsFiles);
let cueCount = 0, badCue = 0;
// 匹配所有 { name: '角色', event: '事件' } 台词引用（兼容 voiceCue 对象内三元分支）
const cueRe = /\{\s*name\s*:\s*['"]([^'"]+)['"]\s*,\s*event\s*:\s*['"]([^'"]+)['"]\s*\}/g;
for (const file of jsFiles) {
    const txt = fs.readFileSync(file, 'utf8');
    let m;
    cueRe.lastIndex = 0;
    while ((m = cueRe.exec(txt))) {
        cueCount++;
        const [, name, event] = m;
        if (!eventMap.has(name) || !eventMap.get(name).has(event)) {
            fail(`voiceCue 指向不存在的台词: ${path.relative(ROOT, file)} → ${name}/${event}`);
            badCue++;
        }
    }
}

const summary = `台词表引用 ${refs.length} 条（去重 ${counts.size}）/ assets/voice 文件 ${diskFiles.length} 个 / 缺失 ${missing} / 过小 ${tooSmall} / 头部异常 ${badHeader} / 孤儿 ${orphans.length} / voiceCue ${cueCount} 处（无效 ${badCue}）`;
if (errors > 0) {
    console.error('结果：' + summary + ' · 失败 ' + errors + ' 项');
    process.exit(1);
}
console.log('结果：' + summary + ' · 全部通过');
process.exit(0);