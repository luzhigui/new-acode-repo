// tests/registry-audit.mjs — 注册面只读扫描（17 个注册面 / 6 条硬判据）
// 描述：静态读取源码与 content，校验「声明了就必须登记」的一致性。只读：不写盘、不改引擎、不跑战斗、不录基线。
// 判据真源：tests/_registry/registry-rules.json（R01 冲突检测 + 其余 16 条覆盖检测）。
// 用法：
//   node tests/registry-audit.mjs              # 跑基线，有硬违规 exit 1
//   node tests/registry-audit.mjs --selftest   # 基线 + 6 条硬判据逐一内存造红，全过 exit 0
// V1.1.0 | 2026-12-27 线A：R10 接受 content mechanics 声明（空壳旧组件退场）；--selftest R10 锚点迁到仍走 registerElite 的张三丰
// V1.0.2 | 2026-12-25 看板 #417：R03 契约真源 CALC_REL 由兼容转口 core/217 回源 core/240-effect-registry.js，
//   R08/R03 两条 --selftest 造红锚点迁到 core/253 / core/251；修复 R03 恒真空转，6/6 造红全过、基线 0 硬违规
// V1.0.1 | 2026-12-07 第331轮：删本地 stripComments 第二份，改用公共件唯一来源
//   （两份实现在 160 个主源码上「注册面判据正则匹配集合」对拍零差异，判据结论不变）
// 预估字节数：约 13 KB
export const VER = 'tests/registry-audit.mjs V1.1.0';

import fs from 'node:fs';
import path from 'node:path';
import { readEnumsSource } from './_lib/enums-source.mjs';
import { fileURLToPath } from 'node:url';
import { stripComments } from './_lib/static-truth-slice.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const RULES_PATH = path.join(HERE, '_registry', 'registry-rules.json');
const RULES = JSON.parse(fs.readFileSync(RULES_PATH, 'utf8'));
const RULE_MAP = new Map(RULES.rules.map(r => [r.id, r]));

const CONTENT_REL = 'content/001-game-data.json';
const ENUMS_101_REL = 'infra/101-event-bus.js';
const ENUMS_106_REL = 'infra/106-battle-enums.js';
const CALC_REL = 'core/240-effect-registry.js';
const FACTS_REL = 'infra/107-fact-contract.js';

// ── 文件读取（支持内存覆盖，自测用；永不写盘）──
const overrides = new Map();   // relPath -> mutated text
function readRel(rel) {
    if (overrides.has(rel)) return overrides.get(rel);
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}
function relOf(abs) { return path.relative(ROOT, abs).split(path.sep).join('/'); }

// ── 注释剥离：改用公共件 tests/_lib/static-truth-slice.mjs 的 stripComments（唯一来源）──
// 第331轮收口：本文件原有第二份手写实现，被「第二份快照普查 / 守门人的守门人 /
// 编排器自身完整性 / 蓄意轰拳口径对账」四处同时点名。对拍证据：160 个主源码上
// 两份实现的注册面判据正则匹配集合零差异（104 个文件字节不同仅在块注释留空格/删除，
// 不影响本判据取到的 token）。删本地实现后由 auditStripCopies 守着不许再长回来。

// ── 遍历源码 ──
function walk(dir, out) {
    if (!fs.existsSync(dir)) return;
    for (const name of fs.readdirSync(dir)) {
        if (excludeSet.has(name)) continue;
        const p = path.join(dir, name);
        let st;
        try { st = fs.statSync(p); } catch { continue; }
        if (st.isDirectory()) walk(p, out);
        else if (name.endsWith('.js')) out.push(p);
    }
}
const excludeSet = new Set(RULES.excludeRoots || []);

// ── 枚举解析 ──
function parseEnum(src, name) {
    const idx = src.indexOf('export const ' + name);
    if (idx < 0) return {};
    const start = src.indexOf('{', idx);
    if (start < 0) return {};
    let depth = 0, end = -1;
    for (let i = start; i < src.length; i++) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
    }
    if (end < 0) return {};
    const body = src.slice(start + 1, end);
    const map = {};
    for (const m of body.matchAll(/([A-Z0-9_]+)\s*:\s*(?:'([^']*)'|"([^"]*)")/g)) {
        map[m[1]] = m[2] !== undefined ? m[2] : m[3];
    }
    return map;
}

function resolveEnumExpr(expr, enums) {
    const s = String(expr || '').trim();
    const mm = s.match(/^([A-Za-z_$][\w$]*)\.([A-Z0-9_]+)$/);
    if (mm) return enums[mm[1]] ? enums[mm[1]][mm[2]] : undefined;
    const lit = s.match(/^['"]([^'"]+)['"]$/);
    if (lit) return lit[1];
    return undefined;
}

function lineOf(text, index) {
    let n = 1;
    for (let i = 0; i < index && i < text.length; i++) if (text[i] === '\n') n++;
    return n;
}

// ── 事实表解析 ──
function parseFactSpecs(src) {
    const map = new Map();
    for (const m of src.matchAll(/\[FACT_TYPES\.([A-Z0-9_]+)\]:\s*\{([\s\S]*?)\}/g)) {
        const r = m[2].match(/renderFn:\s*([^,\n}]+)/);
        if (!r) continue;
        map.set(m[1], { renderFn: r[1].trim(), index: m.index });
    }
    return map;
}

function parseCalcContracts(src) {
    const idx = src.indexOf('CALC_MODIFIER_CONTRACTS');
    if (idx < 0) return [];
    const obj = src.indexOf('Object.freeze', idx);
    const start = src.indexOf('{', obj < 0 ? idx : obj);
    const end = src.indexOf('});', start);
    const body = src.slice(start, end);
    const keys = [];
    for (const m of body.matchAll(/\[EFFECT_TYPES\.([A-Z0-9_]+)\]/g)) keys.push(m[1]);
    return keys;
}

// ── 结算钩子调用体提取（R01 冲突检测用）──
function extractSettlementHooks(src, file) {
    const out = [];
    const token = 'registerSettlementHook(';
    let i = 0;
    while ((i = src.indexOf(token, i)) >= 0) {
        let k = i + token.length;
        let depth = 1;
        let q = null;
        while (k < src.length && depth > 0) {
            const c = src[k];
            if (q) {
                if (c === '\\') { k += 2; continue; }
                if (c === q) q = null;
            } else if (c === "'" || c === '"' || c === '`') q = c;
            else if (c === '(') depth++;
            else if (c === ')') depth--;
            k++;
        }
        out.push({ file, index: i, body: src.slice(i + token.length, k - 1) });
        i = k;
    }
    return out;
}

// ── 一次完整分析 ──
function analyze() {
    const files = [];
    for (const r of (RULES.scanRoots || [])) walk(path.join(ROOT, r), files);
    const sources = files.map(p => ({ rel: relOf(p), abs: p, text: readRel(relOf(p)) }));

    const enums = {
        EFFECT_TYPES: parseEnum(readRel(ENUMS_101_REL), 'EFFECT_TYPES'),
        MECHANIC_TYPES: parseEnum(readEnumsSource(ROOT), 'MECHANIC_TYPES'),
        FACT_TYPES: parseEnum(readEnumsSource(ROOT), 'FACT_TYPES')
    };

    const regs = {
        mechanic: new Set(), query: new Set(), fact: new Set(),
        effect: new Set(), calc: new Set(), elite: new Set()
    };
    const queryCalls = new Map();     // name -> ['file:line']
    const hookCalls = [];

    for (const { rel, text } of sources) {
        const code = stripComments(text);
        for (const m of code.matchAll(/registerMechanicHandler\(\s*([A-Za-z_$][\w$]*\.[A-Z0-9_]+|'[^']*'|"[^"]*")/g)) {
            const v = resolveEnumExpr(m[1], enums);
            if (v) regs.mechanic.add(v);
        }
        for (const m of code.matchAll(/registerQuery\(\s*'([^']+)'/g)) regs.query.add(m[1]);
        for (const m of code.matchAll(/registerQuery\(\s*"([^"]+)"/g)) regs.query.add(m[1]);
        for (const m of code.matchAll(/(?<!\.)\bquery\(\s*'([^']+)'/g)) {
            const name = m[1];
            if (!queryCalls.has(name)) queryCalls.set(name, []);
            queryCalls.get(name).push(`${rel}:${lineOf(text, m.index)}`);
        }
        for (const m of code.matchAll(/(?<!\.)\bquery\(\s*"([^"]+)"/g)) {
            const name = m[1];
            if (!queryCalls.has(name)) queryCalls.set(name, []);
            queryCalls.get(name).push(`${rel}:${lineOf(text, m.index)}`);
        }
        for (const m of code.matchAll(/registerFactRenderer\(\s*(FACT_TYPES\.[A-Z0-9_]+|'[^']*'|"[^"]*")/g)) {
            const v = resolveEnumExpr(m[1], enums);
            if (v) regs.fact.add(v);
        }
        for (const m of code.matchAll(/registerEffectHandler\(\s*([A-Za-z_$][\w$]*\.[A-Z0-9_]+|'[^']*'|"[^"]*")/g)) {
            const v = resolveEnumExpr(m[1], enums);
            if (v) regs.effect.add(v);
        }
        for (const m of code.matchAll(/registerCalcModifier\(\s*([A-Za-z_$][\w$]*\.[A-Z0-9_]+|'[^']*'|"[^"]*")/g)) {
            const v = resolveEnumExpr(m[1], enums);
            if (v) regs.calc.add(v);
        }
        for (const m of code.matchAll(/registerElite\(\s*'([^']+)'/g)) regs.elite.add(m[1]);
        for (const m of code.matchAll(/registerRoundComponent\(\s*'([^']+)'/g)) regs.elite.add(m[1]);
        for (const m of code.matchAll(/registerRoundComponent\(\s*"([^"]+)"/g)) regs.elite.add(m[1]);
        for (const m of code.matchAll(/registerElite\(\s*"([^"]+)"/g)) regs.elite.add(m[1]);
        for (const m of code.matchAll(/registerRoundComponent\(\s*'([^']+)'/g)) regs.elite.add(m[1]);
        for (const m of code.matchAll(/registerRoundComponent\(\s*"([^"]+)"/g)) regs.elite.add(m[1]);
        // 主梁 1（2026-12-26）：tier=strong/boss 角色迁成 core/247 技能卡后以 owner 声明参与 R10 判定
        if (!regs.cardOwner) regs.cardOwner = new Set();
        for (const m of code.matchAll(/registerAbilityCard\(\s*\{[\s\S]{0,800}?owner:\s*['"]([^'"]+)['"]/g)) regs.cardOwner.add(m[1]);
        hookCalls.push(...extractSettlementHooks(code, rel));
    }

    const content = JSON.parse(readRel(CONTENT_REL));
    const chars = content.characters || {};

    const violations = [];
    const v = (ruleId, level, missing, objects) => {
        const r = RULE_MAP.get(ruleId);
        violations.push({
            ruleId, level,
            registry: r ? r['登记处'] : ruleId,
            location: r ? r['定义位置'] : '?',
            missing, objects
        });
    };

    // R07 content mechanics.type ⊆ registerMechanicHandler
    {
        const byType = new Map();
        for (const [name, ch] of Object.entries(chars)) {
            for (const mech of (ch && ch.mechanics) || []) {
                if (!mech || !mech.type) continue;
                if (regs.mechanic.has(mech.type)) continue;
                if (!byType.has(mech.type)) byType.set(mech.type, new Set());
                byType.get(mech.type).add(name);
            }
        }
        for (const [type, names] of byType) v('R07', '硬', `缺类型 ${type} 的 install 实现`, [...names]);
    }

    // R17 query 调用 ⊆ registerQuery
    {
        const miss = [...queryCalls.keys()].filter(n => !regs.query.has(n));
        for (const name of miss) v('R17', '硬', `未注册查询 "${name}"`, queryCalls.get(name).slice(0, 5));
    }

    // R02 FACT_SPECS renderFn 非 null ⊆ registerFactRenderer
    {
        const specs = parseFactSpecs(readRel(FACTS_REL));
        for (const [type, spec] of specs) {
            if (spec.renderFn === 'null') continue;
            const val = enums.FACT_TYPES[type] || type;
            if (regs.fact.has(val)) continue;
            v('R02', '硬', `缺渲染器 ${type}`, [type]);
        }
    }

    // R08 effectHandler 显式清单全部已注册
    {
        const list = (RULE_MAP.get('R08') || {})['effectHandler族'] || [];
        for (const val of list) {
            if (regs.effect.has(val)) continue;
            v('R08', '硬', `effectHandler 族缺 ${val} 的结算实现`, [val]);
        }
    }

    // R03 CALC_MODIFIER_CONTRACTS ⊆ registerCalcModifier
    {
        const keys = parseCalcContracts(readRel(CALC_REL));
        const effEnum = enums.EFFECT_TYPES;
        for (const key of keys) {
            const val = effEnum[key];
            if (!val) {
                v('R03', '硬', `CALC_MODIFIER_CONTRACTS 键 ${key} 不在 EFFECT_TYPES 枚举里`, [key]);
                continue;
            }
            if (regs.calc.has(val)) continue;
            v('R03', '硬', `缺 calc 修饰器 ${val}`, [val]);
        }
    }

    // R10 tier boss/strong ⊆ registerElite（content 键 或 形态名）
    {
        const formMap = (RULE_MAP.get('R10') || {})['多形态映射'] || {};
        for (const [name, ch] of Object.entries(chars)) {
            if (!ch || !['boss', 'strong'].includes(ch.tier)) continue;
            const candidates = [name];
            for (const f of (formMap[name] || [])) candidates.push(f);
            if (ch.forms) for (const f of Object.values(ch.forms)) if (f && f.name) candidates.push(f.name);
            const hasDeclarative = Array.isArray(ch.mechanics) && ch.mechanics.length > 0;
            if (hasDeclarative) continue;
            if (candidates.some(n => regs.elite.has(n) || (regs.cardOwner && regs.cardOwner.has(n)))) continue;
            v('R10', '硬', `tier=${ch.tier} 缺 registerElite 组件工厂 / content mechanics 声明 / core/247 技能卡 owner 声明`, candidates);
        }
    }

    // R01 冲突检测（软）：同 when + 同 priority + 同 key ≥2
    {
        const groups = new Map();
        for (const call of hookCalls) {
            const when = call.body.match(/\bwhen:\s*([^,\n}]+)/);
            const pri = call.body.match(/\bpriority:\s*([^,\n}]+)/);
            const key = call.body.match(/\bkey:\s*([^,\n}]+)/);
            if (!when || !pri || !key) continue;
            const k = `${when[1].trim()}|${pri[1].trim()}|${key[1].trim()}`;
            if (!groups.has(k)) groups.set(k, []);
            groups.get(k).push(call.file);
        }
        for (const [k, locs] of groups) {
            if (locs.length < 2) continue;
            const [w, p, kk] = k.split('|');
            v('R01', '软', `同信号同优先级同 key 重复登记（when=${w}, priority=${p}, key=${kk}）`, locs);
        }
    }

    return { violations, stats: { sources: sources.length, mechanic: regs.mechanic.size, query: regs.query.size, fact: regs.fact.size, effect: regs.effect.size, calc: regs.calc.size, elite: regs.elite.size } };
}

// ── 输出 ──
function report(result) {
    const hard = result.violations.filter(x => x.level === '硬');
    const soft = result.violations.filter(x => x.level === '软');
    for (const x of result.violations) {
        console.log(`[${x.level}] ${x.registry} @ ${x.location} — ${x.missing} — 涉及：${x.objects.join('、')}`);
    }
    console.log(`\n统计：源码 ${result.stats.sources} 个 / mechanic ${result.stats.mechanic} / query ${result.stats.query} / fact ${result.stats.fact} / effect ${result.stats.effect} / calc ${result.stats.calc} / elite ${result.stats.elite}`);
    console.log(`结果：硬违规 ${hard.length} 条，软警告 ${soft.length} 条`);
    if (hard.length === 0) console.log('✅ 基线全绿：6 条硬判据全部通过');
    return { hard, soft };
}

// ── 自测：6 条硬判据逐一内存造红 ──
const MUTATIONS = [
    { rule: 'R07', rel: 'modules/347-elite-sixsects-m97.js', needle: 'registerMechanicHandler(MECHANIC_TYPES.TAIJI_PUSH, taijiPushHandler);', expect: 'taijiPush' },
    { rule: 'R17', rel: 'modules/302-elite-skills.js', needle: "registerQuery('damageModifiers', applyDamageModifiers);", expect: 'damageModifiers' },
    { rule: 'R02', rel: 'render/410-facts-heal.js', needle: 'registerFactRenderer(FACT_TYPES.CLAW_HEAL, renderClawHealFact);', expect: 'CLAW_HEAL' },
    { rule: 'R08', rel: 'core/253-effect-combat-handlers.js', needle: 'registerEffectHandler(EFFECT_TYPES.CLAW_CHAIN, (ctx) => {', expect: 'clawChain' },
    { rule: 'R03', rel: 'core/251-effect-calc-modifiers.js', needle: 'registerCalcModifier(EFFECT_TYPES.DMG_REDUCTION, (ctx) => {', expect: 'dmgReduction' },
    { rule: 'R10', rel: 'modules/311-elite-sixsects-zhangsanfeng.js', needle: "owner: '张三丰',", expect: '张三丰' },
];

function selftest() {
    overrides.clear();
    const base = analyze();
    const baseRep = report(base);
    let pass = baseRep.hard.length === 0;
    console.log(`\n── 自测 A：基线 ── ${pass ? 'PASS（0 硬违规）' : 'FAIL（基线非绿，先修基线）'}`);

    console.log('\n── 自测 B：6 条硬判据逐一内存造红 ──');
    for (const mut of MUTATIONS) {
        const original = fs.readFileSync(path.join(ROOT, mut.rel), 'utf8');
        const count = original.split(mut.needle).length - 1;
        if (count !== 1) {
            console.log(`✗ ${mut.rule} ${mut.rel}：锚点出现 ${count} 次（期望 1），无法造红 —— 判据锚点需更新`);
            pass = false;
            continue;
        }
        overrides.clear();
        overrides.set(mut.rel, original.replace(mut.needle, ''));
        const res = analyze();
        const hits = res.violations.filter(x => x.ruleId === mut.rule && x.level === '硬');
        const hit = hits.some(x => JSON.stringify(x).includes(mut.expect));
        if (hits.length > 0 && hit) {
            console.log(`✓ ${mut.rule} 造红成功：删除 ${mut.rel} 的 ${mut.expect} 登记 → ${hits.length} 条硬违规`);
            for (const x of hits.slice(0, 3)) console.log(`    [硬] ${x.registry} @ ${x.location} — ${x.missing} — 涉及：${x.objects.join('、')}`);
        } else {
            console.log(`✗ ${mut.rule} 造红失败：删除 ${mut.expect} 后没有对应硬违规（判据写错，不是脚本问题）`);
            pass = false;
        }
    }
    overrides.clear();
    console.log(`\n── 自测结论：${pass ? '全部通过（基线绿 + 6 条逐一红）' : '存在失败项，见上'} ──`);
    return pass ? 0 : 1;
}

if (process.argv.includes('--selftest')) {
    process.exit(selftest());
} else {
    const rep = report(analyze());
    process.exit(rep.hard.length > 0 ? 1 : 0);
}