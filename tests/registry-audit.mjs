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
const overrides = new Map();   // relPath -> mutated text
function readRel(rel) {
    if (overrides.has(rel)) return overrides.get(rel);
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}
function relOf(abs) { return path.relative(ROOT, abs).split(path.sep).join('/'); }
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
        if (!regs.cardOwner) regs.cardOwner = new Set();
        for (const m of code.matchAll(/registerAbilityCard\(\s*\{[\s\S]{0,800}?owner:\s*['"]([^'"]+)['"]/g)) regs.cardOwner.add(m[1]);
        // Q1：技能卡 mechanicType 接管（卡自带安装/触发），静态审计视为已有实现，不再要求 219 handler
        if (!regs.cardMechanic) regs.cardMechanic = new Set();
        for (const m of code.matchAll(/mechanicType:\s*\[([^\]]+)\]/g)) {
            for (const tok of m[1].split(',')) {
                const v = resolveEnumExpr(tok.trim(), enums);
                if (v) regs.cardMechanic.add(v);
            }
        }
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
    {
        const byType = new Map();
        for (const [name, ch] of Object.entries(chars)) {
            for (const mech of (ch && ch.mechanics) || []) {
                if (!mech || !mech.type) continue;
                if (regs.mechanic.has(mech.type)) continue;
                if (regs.cardMechanic && regs.cardMechanic.has(mech.type)) continue;
                if (!byType.has(mech.type)) byType.set(mech.type, new Set());
                byType.get(mech.type).add(name);
            }
        }
        for (const [type, names] of byType) v('R07', '硬', `缺类型 ${type} 的 install 实现`, [...names]);
    }
    {
        const miss = [...queryCalls.keys()].filter(n => !regs.query.has(n));
        for (const name of miss) v('R17', '硬', `未注册查询 "${name}"`, queryCalls.get(name).slice(0, 5));
    }
    {
        const specs = parseFactSpecs(readRel(FACTS_REL));
        for (const [type, spec] of specs) {
            if (spec.renderFn === 'null') continue;
            const val = enums.FACT_TYPES[type] || type;
            if (regs.fact.has(val)) continue;
            v('R02', '硬', `缺渲染器 ${type}`, [type]);
        }
    }
    {
        const list = (RULE_MAP.get('R08') || {})['effectHandler族'] || [];
        for (const val of list) {
            if (regs.effect.has(val)) continue;
            v('R08', '硬', `effectHandler 族缺 ${val} 的结算实现`, [val]);
        }
    }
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
