// tools/8034-arch-guard.mjs — 主代码架构增量守门（只读静态扫描，<1s）
// 预估字节数：约 2.8 KB
// 规则来源：文件汇总20260730/主代码架构现状与演进路线-20261225.md 阶段 0.2
//   ① core/*.js 禁止新增按角色中文名做身份判断（.name === '中文'）
//   ② render/*.js 禁止直连 ../modules/（全部经 infra 表现端口注入，当前存量 0）
//   ③ state._xxx 字段必须在 core/233-state-schema-data.js 有登记（3 个非 Unit 局部对象键挂白名单）
//   ④ modules 内做注册调用的文件必须能被 modules/301-reg-mechanics.js 直接/间接 import 到（装载闭环）
//   ⑤ _allowStatWrite 只允许 core/227（守卫读取）与 core/236（withStatWrite 唯一开关）出现，禁止业务文件手工开关
//   ⑥ _fsm 只允许 core/202（持有/克隆）与 modules/320/322/323（张无忌/小昭状态机主人）出现，其他文件走 isUnitInFsmState
//   ⑦ 业务代码禁止裸读写 state._acted / state._isDead / state._stunned / state._pendingDeath，必须走 core/218 语义函数
//   ⑧ 业务代码禁止裸 eventBus.on：统一走 infra/101 subscribeSignal，仅 infra/101 本身允许（零存量）`n//   ⑨ 业务代码禁止直接点读 8 个具名角色布尔：统一走 core/202 hasHeroFlag/setHeroFlag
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
const stats = { coreName: 0, renderToModules: 0, stateKeys: 0, regModules: 0, statWrite: 0, eventBusOn: 0 };
const EVENTBUS_BASELINE = {};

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
// 301 改为显式有序清单 + 动态 import：清单中每个模块都算可达起点
if (reached.has('modules/301-reg-mechanics.js')) {
    const src301 = fs.readFileSync(path.join(ROOT, 'modules/301-reg-mechanics.js'), 'utf8');
    const listM = src301.match(/REGISTER_MODULES\s*=\s*\[([\s\S]*?)\]/);
    if (listM) {
        for (const m of listM[1].matchAll(/['"](?:\.\/)?([^'"]+)['"]/g)) {
            const target = 'modules/' + m[1].replace(/^\.\//, '');
            if (fs.existsSync(path.join(ROOT, target))) walk(target);
        }
    }
}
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

// ⑦ 裸读写高频状态键（排除注释与 core/218 本体）
for (const dir of MAIN_DIRS) {
    for (const rel of relFiles(dir)) {
        if (rel === 'core/218-state-keys.js') continue;
        const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/);
        lines.forEach((line, i) => {
            if (/^\s*(\/\/|\*)/.test(line)) return;
            if (/(?:^|[^A-Za-z0-9_$])state\??\.(?:_acted|_isDead|_stunned|_pendingDeath)\b/.test(line)) {
                errors.push(`[架构守门⑦] ${rel}:${i + 1} 禁止裸读写 state._acted/_isDead/_stunned/_pendingDeath，请走 core/218 语义函数：${line.trim().slice(0, 90)}`);
            }
        });
    }
}

// ⑧ 裸 eventBus.on 只减不增（按文件计数对比存量基线）
for (const dir of MAIN_DIRS) {
    for (const rel of relFiles(dir)) {
        if (rel === 'infra/101-event-bus.js') continue;
        const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/).filter(l => !/^\s*(\/\/|\*)/.test(l));
        const cnt = (lines.join('\n').match(/\beventBus\.on\s*\(/g) || []).length;
        if (cnt <= 0) continue;
        stats.eventBusOn += cnt;
        errors.push(`[架构守门⑧] ${rel} 裸 eventBus.on 共 ${cnt} 处，请改走 infra/101 的 subscribeSignal / registerSettlementHook / core/247 技能卡`);
    }
}


// ⑨ 业务代码禁止直接点读 8 个具名角色布尔：统一走 core/202 hasHeroFlag / setHeroFlag（core/202/232 自身除外）
const HERO_FLAG_RE = /\.(isXiaoZhaoSister|isXiaoZhaoBrother|isXiaoZhao|isZhang|isWei|isChengKun|isSongQingshu|isYangXiao)\b/;
let heroFlagDirect = 0;
for (const dir of MAIN_DIRS) {
    for (const rel of relFiles(dir)) {
        if (rel === 'core/202-unit.js' || rel === 'core/232-unit-kind.js') continue;
        const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/).filter(l => !/^\s*(\/\/|\*)/.test(l));
        lines.forEach((line, i) => {
            if (line.includes('ENEMY_ELITE_POS_FLAGS_MAP')) return;
            if (HERO_FLAG_RE.test(line)) {
                heroFlagDirect++;
                errors.push(`[架构守门⑨] ${rel}:${i + 1} 禁止直接点读具名角色布尔，请走 core/202 hasHeroFlag/setHeroFlag：${line.trim().slice(0, 90)}`);
            }
        });
    }
}
if (errors.length > 0) {
    for (const e of errors) console.error(e);
    console.error(`❌ 架构守门不通过：${errors.length} 条违规`);
    process.exit(1);
}
console.log(`✅ 架构守门全绿：core 中文名 0 · render→modules 现存 ${stats.renderToModules} 条 · state 键 ${stats.stateKeys} 个全登记 · 注册模块 ${stats.regModules} 个全可达 · 业务文件手工开关属性 0 · 裸 eventBus.on 存量 ${stats.eventBusOn} 处（零存量） · 具名角色布尔直读 ${heroFlagDirect} 处`);