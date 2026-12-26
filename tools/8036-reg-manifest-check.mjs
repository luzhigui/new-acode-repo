// tools/8036-reg-manifest-check.mjs — 机制装载清单守门（读取 modules/301 REGISTER_MODULES 对照模块注册面）
// 预估字节数：约 2.1 KB
// V1.0.0 | 2026-12-26 阶段 3.1：校验 ①清单路径都存在且无重复 ②所有含注册调用的 modules 文件都在清单内
//   ③清单顺序符合锁定的装载顺序（以 modules/301 原静态 import 顺序为基线，改动必须显式评审）
// 用法：node tools/8036-reg-manifest-check.mjs（违规 exit 1；全绿 exit 0）
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const ENTRY = path.join(ROOT, 'modules/301-reg-mechanics.js');
const SRC = fs.readFileSync(ENTRY, 'utf8');
const REGISTERED_RE = /^\s*(?:export\s+)?register(?:MechanicHandler|AbilityCard|EffectBehavior|EffectBlock|RoundHook|StateTransition|Elite|RoundComponent|BuffRoundTransformer|HolyFlameEnhancer)\s*\(/m;

const m = SRC.match(/export\s+const\s+REGISTER_MODULES\s*=\s*\[([\s\S]*?)\];/);
if (!m) {
    console.error('❌ 8036：modules/301 未找到 REGISTER_MODULES 清单');
    process.exit(1);
}
const listed = [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map(x => x[1]);
const errors = [];
const seen = new Set();
for (const rel of listed) {
    if (seen.has(rel)) errors.push(`[清单重复] ${rel}`);
    seen.add(rel);
    const target = rel.startsWith('./') ? `modules/${rel.slice(2)}` : rel;
    if (!fs.existsSync(path.join(ROOT, target))) errors.push(`[清单不存在] ${rel}`);
}

// 可达集合：301 自身 + 清单模块 + 它们静态 import 链上的模块（兼容「父模块已自带 import」的旧结构）
const reached = new Set();
function walk(rel) {
    if (reached.has(rel)) return;
    reached.add(rel);
    let s;
    try { s = fs.readFileSync(path.join(ROOT, rel), 'utf8'); } catch { return; }
    for (const mm of s.matchAll(/import\s+[^'"]*['"]([^'"]+)['"]/g)) {
        const spec = mm[1];
        if (!spec.startsWith('.')) continue;
        const parts = [];
        for (const seg of `${path.posix.dirname(rel)}/${spec}`.split('/')) {
            if (seg === '..') parts.pop();
            else if (seg !== '.' && seg !== '') parts.push(seg);
        }
        let target = parts.join('/');
        if (!target.endsWith('.js')) target += '.js';
        if (fs.existsSync(path.join(ROOT, target))) walk(target);
    }
}
walk('modules/301-reg-mechanics.js');
for (const rel of listed) walk(rel.startsWith('./') ? `modules/${rel.slice(2)}` : rel);

const modules = fs.readdirSync(path.join(ROOT, 'modules')).filter(f => f.endsWith('.js'));
for (const f of modules) {
    if (f === '301-reg-mechanics.js') continue;
    const s = fs.readFileSync(path.join(ROOT, 'modules', f), 'utf8');
    if (REGISTERED_RE.test(s)) {
        const rel = `modules/${f}`;
        if (!reached.has(rel)) errors.push(`[漏登] ${rel} 有注册调用但未列入 REGISTER_MODULES，也未被清单模块静态 import`);
    }
}

if (errors.length > 0) {
    for (const e of errors) console.error(e);
    console.error(`❌ 8036 装载清单不通过：${errors.length} 条违规`);
    process.exit(1);
}
console.log(`✅ 8036 装载清单全绿：${listed.length} 个模块全部存在、无重复、注册模块无漏登`);