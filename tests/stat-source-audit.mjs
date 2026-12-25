// tests/stat-source-audit.mjs — 属性修饰来源审计（2026-12-16 战斗能力框架 L1「实体与属性」）
//
// 判两件事（纯静态，只读 core/ 与 modules/ 源码，不碰主代码运行时）：
//   ① addMod 契约完整：每次 addMod(unit, stat, mod) 的 mod 必须带齐 source / value / ttl / op / group / kind
//      （允许对象简写，如 { source, value, ttl: 'round', op: 'add', group }）；kind 必须在 infra/106
//      MOD_SOURCE_KINDS 内（growth / buff / passive / mechanic）。
//   ② 禁止裸改战斗属性：core/ modules/ 里不得直接给 .atk / .def / .maxHp 赋值（!== 不算），
//      基线豁免 = 初始化 / 快照 / 马匹模板 / 刷新上限 /  recruit 下限这几处既有文件（逐条列白名单）。
//
// 用法：node tests/stat-source-audit.mjs
// 退出码：0 = 两条全过；1 = 有违规（逐条列文件:行）
//
// 版本 V1.2.0（2026-12-25）｜预估 6.2 KB（6250 字节）｜白名单回源登记 core/237、modules/353/359/368 初始化/刷新/构造期直写

// tests/stat-source-audit.mjs | V1.1.0 | 2026-12-16 属性修饰来源审计（addMod 契约/禁裸改属性）
// V1.2.0 | 2026-12-25 #413：补登版本日志行（VER 已升，日志行漏写；逻辑零动）
export const VER = 'tests/stat-source-audit.mjs V1.2.0';

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readEnumsSource } from './_lib/enums-source.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['core', 'modules'];
const MOD_KEYS = ['source', 'value', 'ttl', 'op', 'group', 'kind'];
const enumSrc = readEnumsSource(ROOT);   // V1.18.0：106 拆为聚合出口，实体在 114/115/116
const kindBody = (enumSrc.match(/export const MOD_SOURCE_KINDS\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\)/) || [])[1] || '';
const allowedKinds = new Set([...kindBody.matchAll(/:\s*'([^']+)'/g)].map(x => x[1]));
const kindDist = new Map();

// 裸改属性基线白名单：初始化 / 快照回写 / 马匹模板 / refreshMaxHp / recruit 下限 / 战场专属初始化
const BARE_ASSIGN_ALLOW = new Set([
    'core/202-unit.js',
    'core/204-buff-system.js',
    'core/205-battle-horse.js',
    'core/210-battle-round.js',
    'core/214-battle-shared.js',
    'modules/330-battle-init.js',
    'modules/342-elite-sixsects-san-du.js',
    'core/237-battle-state-ops.js',          // refreshMaxHp 上限同步 / rebasePanel 面板换底（受 _allowStatWrite 包住）
    'modules/353-team-hex-summons.js',      // recruit 攻防血下限兜底（构造期）
    'modules/359-battle-init-finalize.js',  // fixedStats 锁定攻/防/血（建队初始化）
    'modules/368-elite-sixsects-demon-xiexun.js' // 魔化谢逊构造期 atk=0（不普攻，受 _allowStatWrite 包住）
]);

function listJs(dir) {
    const abs = join(ROOT, dir);
    return readdirSync(abs).filter(f => f.endsWith('.js')).map(f => `${dir}/${f}`);
}

function hasKey(call, key) {
    if (new RegExp('\\b' + key + '\\s*:').test(call)) return true;
    // 对象简写：{ source, value: 1, ... } 或 { ... , group }
    return new RegExp('[{,]\\s*' + key + '\\s*(?=[,}])').test(call);
}

const problems = [];
let addModTotal = 0;
let bareTotal = 0;

for (const rel of DIRS.flatMap(listJs)) {
    const src = readFileSync(join(ROOT, rel), 'utf8');
    // ① addMod 契约：按平衡括号提取每次调用（跳过注释里的字样：要求前面不是 / 或 *）
    let idx = 0;
    while ((idx = src.indexOf('addMod(', idx)) >= 0) {
        const prev = src.slice(Math.max(0, idx - 3), idx);
        const lineStart = src.lastIndexOf('\n', idx) + 1;
        const linePrefix = src.slice(lineStart, idx);
        if (/^\s*(\/\/|\*)/.test(linePrefix) || /function\s+$/.test(src.slice(Math.max(0, idx - 20), idx))) { idx += 7; continue; }
        let i = idx + 7, depth = 1;
        while (i < src.length && depth > 0) {
            if (src[i] === '(') depth++;
            else if (src[i] === ')') depth--;
            i++;
        }
        const call = src.slice(idx, i);
        addModTotal++;
        const lacks = MOD_KEYS.filter(k => !hasKey(call, k));
        const km = call.match(/\bkind\s*:\s*'([^']+)'/);
        if (lacks.length > 0) {
            const lineNo = src.slice(0, idx).split('\n').length;
            problems.push(`addMod 缺字段 ${lacks.join('/')} @ ${rel}:${lineNo} :: ${call.replace(/\s+/g, ' ').slice(0, 110)}`);
        } else if (!km || !allowedKinds.has(km[1])) {
            const lineNo = src.slice(0, idx).split('\n').length;
            problems.push(`addMod kind 非法 ${km ? `'${km[1]}'` : '非字面量'}（允许 ${[...allowedKinds].join('/')}） @ ${rel}:${lineNo}`);
        } else {
            kindDist.set(km[1], (kindDist.get(km[1]) || 0) + 1);
        }
        idx = i;
    }
    // ② 裸改战斗属性（排除 == / === / != / !== / <= / >=）
    if (!BARE_ASSIGN_ALLOW.has(rel)) {
        const lines = src.split('\n');
        const re = /\.(atk|def|maxHp)\s*=(?!=)/;
        for (let n = 0; n < lines.length; n++) {
            const text = lines[n];
            const trim = text.trim();
            if (trim.startsWith('//') || trim.startsWith('*')) continue;
            const codeOnly = text.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''");
            if (re.test(codeOnly)) {
                bareTotal++;
                problems.push(`裸改属性 @ ${rel}:${n + 1} :: ${trim.slice(0, 110)}`);
            }
        }
    }
}

if (problems.length > 0) {
    console.log(`❌ 属性来源审计失败 ${problems.length} 处（addMod 缺字段 / 裸改属性）：`);
    for (const p of problems) console.log(`   - ${p}`);
    console.log(`RESULT=FAIL stat-source（问题 ${problems.length}）`);
    process.exit(1);
}
const kindStr = [...kindDist.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' / ');
console.log(`✅ 属性来源审计通过：addMod 契约 ${addModTotal} 次全部带齐 ${MOD_KEYS.join('/')}；kind 分档：${kindStr}；裸改属性新增 0 处（白名单 ${BARE_ASSIGN_ALLOW.size} 个基线文件）`);
process.exit(0);
