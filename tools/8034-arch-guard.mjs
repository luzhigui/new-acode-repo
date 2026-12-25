// tools/8034-arch-guard.mjs — 主代码架构增量守门（只读静态扫描，<1s）
// 预估字节数：约 2.8 KB
// 规则来源：文件汇总20260730/主代码架构现状与演进路线-20261225.md 阶段 0.2
//   ① core/*.js 禁止新增按角色中文名做身份判断（.name === '中文'）
//   ② render/*.js 禁止直连 ../modules/（全部经 infra 表现端口注入，当前存量 0）
//   ③ state._xxx 字段必须在 core/233-state-schema-data.js 有登记（3 个非 Unit 局部对象键挂白名单）
//   ④ modules 内做注册调用的文件必须能被 modules/301-reg-mechanics.js 直接/间接 import 到（装载闭环）
//   ⑤ _allowStatWrite 只允许 core/227（守卫读取）与 core/236（withStatWrite 唯一开关）出现，禁止业务文件手工开关
//   ⑥ _fsm 只允许 core/202（持有/克隆）与 modules/320/322/323（张无忌/小昭状态机主人）出现，其他文件走 isUnitInFsmState
// 用法：node tools/8034-arch-guard.mjs（违规 exit 1；全绿 exit 0）
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const MAIN_DIRS = ['infra', 'core', 'modules', 'player', 'render', 'ui', 'fx'];
const CORE_NAME_RE = /\.name\s*(===|!==)\s*['"][^'"]*[\u4e00-\u9fff]/;
const ALLOW_RENDER_TO_MODULES = new Set();
const ALLOW_STATE_KEYS = new Set(['firstSide', 'rng', 'mods']);
const ALLOW_STAT_WRITE_FILES = new Set(['core/227-battle-round-prep.js', 'core/236-stat-mods.js']);
const ALLOW_FSM_FILES = new Set(['core/202-unit.js', 'modules/320-elite-mingjiao-zhangwuji.js', 'modules/322-elite-mingjiao-xiaozhao-sister.js', 'modules/323-elite-mingjiao-xiaozhao-brother.js']);
const REG_CALL_RE = /^\s*(?:export\s+)?register(?:MechanicHandler|AbilityCard|EffectBehavior|RoundHook|StateTransition|Elite|RoundComponent|BuffRoundTransformer|HolyFlameEnhancer)\s*\(/m;

const errors = [];
const stats = { coreName: 0, renderToModules: 0, stateKeys: 0, regModules: 0, statWrite: 0 };

function relFiles(dir) {
    return fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.js')).map(f => `${dir}/${f}`);
}

// ① core 中文名判断
for (const rel of relFiles('core')) {
    const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/);
    lines.forEach((line, i) => {
        if (CORE_NAME_RE.test(line)) {
            stats.coreName++;
            errors.push(`[架构守门①] ${rel}:${i + 1} core 禁止按角色中文名比较：${line.trim().slice(0, 100)}`);
        }
    });
}

// ② render → modules 新增直连
for (const rel of relFiles('render')) {
    const s = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (/from\s+['"]\.\.\/modules\//.test(s)) {
        stats.renderToModules++;
        if (!ALLOW_RENDER_TO_MODULES.has(rel)) {
            errors.push(`[架构守门②] ${rel} render 层禁止新增直连 ../modules/（应经表现指令/端口注入）`);
        }
    }
}

// ③ state._xxx 必须在 233 schema 登记
const schemaText = fs.readFileSync(path.join(ROOT, 'core/233-state-schema-data.js'), 'utf8');
const seenKeys = new Set();
for (const dir of MAIN_DIRS) {
    for (const rel of relFiles(dir)) {
        const s = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        for (const m of s.matchAll(/\bstate\._([A-Za-z0-9_]+)/g)) {
            const key = m[1];
            if (seenKeys.has(key)) continue;
            seenKeys.add(key);
            if (ALLOW_STATE_KEYS.has(key)) continue;
            stats.stateKeys++;
            if (!schemaText.includes(key)) {
                errors.push(`[架构守门③] ${rel} 使用了未在 core/233 登记的 state._${key}`);
            }
        }
    }
}

// ④ 注册模块必须能从 modules/301 递归 import 到
const reached = new Set();
function walk(rel) {
    if (reached.has(rel)) return;
    reached.add(rel);
    let s;
    try { s = fs.readFileSync(path.join(ROOT, rel), 'utf8'); } catch { return; }
    for (const m of s.matchAll(/import\s+[^'"]*['"]([^'"]+)['"]/g)) {
        const spec = m[1];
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
for (const rel of relFiles('modules')) {
    if (rel === 'modules/301-reg-mechanics.js') continue;
    const s = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (REG_CALL_RE.test(s)) {
        stats.regModules++;
        if (!reached.has(rel)) {
            errors.push(`[架构守门④] ${rel} 有机制/组件注册调用，但未被 modules/301 直接或间接 import（漏装载）`);
        }
    }
}

// ⑤ _allowStatWrite 只准在守卫与 withStatWrite 所在文件出现（排除注释行）
for (const dir of MAIN_DIRS) {
    for (const rel of relFiles(dir)) {
        if (ALLOW_STAT_WRITE_FILES.has(rel)) continue;
        const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/);
        lines.forEach((line, i) => {
            if (/^\s*(\/\/|\*)/.test(line)) return;
            if (line.includes('_allowStatWrite')) {
                stats.statWrite++;
                errors.push(`[架构守门⑤] ${rel}:${i + 1} 禁止手工开关 _allowStatWrite，请改用 core/236 的 withStatWrite`);
            }
        });
    }
}

// ⑥ _fsm 外部直读收口（排除注释行）
for (const dir of MAIN_DIRS) {
    for (const rel of relFiles(dir)) {
        if (ALLOW_FSM_FILES.has(rel)) continue;
        const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/);
        lines.forEach((line, i) => {
            if (/^\s*(\/\/|\*)/.test(line)) return;
            if (/\._fsm\b/.test(line)) {
                errors.push(`[架构守门⑥] ${rel}:${i + 1} 禁止直读单位 _fsm，请改用 core/202 的 isUnitInFsmState/getUnitFsmState`);
            }
        });
    }
}

if (errors.length > 0) {
    for (const e of errors) console.error(e);
    console.error(`❌ 架构守门不通过：${errors.length} 条违规`);
    process.exit(1);
}
console.log(`✅ 架构守门全绿：core 中文名 0 · render→modules 存量 ${stats.renderToModules} 条挂基线 · state 键 ${stats.stateKeys} 个全登记 · 注册模块 ${stats.regModules} 个全可达 · 业务文件手工开关属性 0`);