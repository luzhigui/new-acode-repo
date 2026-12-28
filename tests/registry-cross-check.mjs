import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readEnumsSource } from './_lib/enums-source.mjs';
export const VER = 'tests/registry-cross-check.mjs V1.0.3';
const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const SKIP_DIRS = new Set([
    'node_modules', '.git', 'vendor', 'assets',
    '展示与CG', '文件汇总20260730', '.workbuddy'
]);
const SCAN_LAYERS = ['core', 'modules', 'render', 'player'];
function walk(dir, acc) {
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
    for (const e of ents) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) {
            if (SKIP_DIRS.has(e.name)) continue;
            if (e.name.startsWith('.')) continue;      // 跳过 .mut 变异沙箱等点目录
            walk(full, acc);
        } else if (e.name.endsWith('.js') || e.name.endsWith('.mjs')) {
            acc.push(full);
        }
    }
    return acc;
}
const rel = p => path.relative(ROOT, p).replace(/\\/g, '/');
function lineOf(src, index) {
    let n = 1;
    for (let i = 0; i < index && i < src.length; i++) if (src.charCodeAt(i) === 10) n++;
    return n;
}
function isCommentLine(src, index) {
    const lineStart = src.lastIndexOf('\n', index) + 1;
    const head = src.slice(lineStart, index).trimStart();
    return head.startsWith('//') || head.startsWith('*') || head.startsWith('/*');
}
function extractObjectBody(src, marker) {
    const i = src.indexOf(marker);
    if (i < 0) return null;
    const j = src.indexOf('{', i);
    if (j < 0) return null;
    let depth = 0;
    for (let k = j; k < src.length; k++) {
        if (src[k] === '{') depth++;
        else if (src[k] === '}') {
            depth--;
            if (depth === 0) return src.slice(j + 1, k);
        }
    }
    return null;
}
function parseExecutionLayer(body) {
    const out = {};
    let cur = null;
    for (const raw of body.split('\n')) {
        const line = raw.replace(/\/\/.*$/, '');
        const start = line.match(/^\s{4}([A-Z_]+)\s*:\s*\{(.*)$/);
        if (start) {
            cur = start[1];
            out[cur] = {};
            for (const kv of start[2].matchAll(/([A-Z_]+)\s*:\s*(\d+)/g)) out[cur][kv[1]] = Number(kv[2]);
            continue;
        }
        if (/^\s{4}\}\s*,?\s*$/.test(line)) { cur = null; continue; }
        if (cur) {
            for (const kv of line.matchAll(/([A-Z_]+)\s*:\s*(\d+)/g)) out[cur][kv[1]] = Number(kv[2]);
        }
    }
    return out;
}
function parseEnum(src, marker) {
    const body = extractObjectBody(src, marker);
    if (body === null) return null;
    const out = {};
    for (const m of body.matchAll(/([A-Z_0-9]+)\s*:\s*'([^']*)'/g)) out[m[1]] = m[2];
    return out;
}
const PHASE_TO_SIGNAL = {
    ROUND_START: 'ON_ROUND_START',
    ROUND_END: 'ON_ROUND_END',
    BEFORE_ACTION: 'BEFORE_ACTION_SELECT'
};
const signalOf = phase => PHASE_TO_SIGNAL[phase] || phase;
function signalFromWhenLiteral(lit) {
    return lit.replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase();
}
const UNIT_RECEIVERS = new Set([
    'u', 'unit', 'self',
    'target', 'targetUnit', 'attacker', 'attackerUnit', 'defender', 'defenderUnit',
    'def', 'atk', 'caster', 'victim', 'hero', 'src', 'dst',
    'ally', 'enemy'
]);
const readNorm = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
function collect() {
    const files = [];
    for (const layer of SCAN_LAYERS) walk(path.join(ROOT, layer), files);
    return files.map(f => ({ abs: f, rel: rel(f), src: readNorm(f) }));
}
function loadRegistries() {
    const src17 = readNorm(path.join(ROOT, 'core/218-state-keys.js'));
    const src50 = readNorm(path.join(ROOT, 'infra/101-event-bus.js'));
    const src56 = readEnumsSource(ROOT);   // 106 已拆为 114/115/116，拼接还原一份全文
    const src58 = readNorm(path.join(ROOT, 'infra/107-fact-contract.js'));
    const schemas = {};
    for (const [name, marker] of [
        ['ROUND_STATE_SCHEMA', 'export const ROUND_STATE_SCHEMA'],
        ['BATTLE_STATE_SCHEMA', 'export const BATTLE_STATE_SCHEMA']
    ]) {
        const body = extractObjectBody(src17, marker);
        const keys = new Set();
        if (body) {
            for (const line of body.split('\n')) {
                const m = line.replace(/\/\/.*$/, '').match(/^\s{4}(_[A-Za-z]\w*)\s*:/);
                if (m) keys.add(m[1]);
            }
        }
        schemas[name] = keys;
    }
    const allStateKeys = new Set([...schemas.ROUND_STATE_SCHEMA, ...schemas.BATTLE_STATE_SCHEMA]);
    const layerBody = extractObjectBody(src50, 'export const EXECUTION_LAYER');
    const layer = layerBody ? parseExecutionLayer(layerBody) : {};
    const signals = parseEnum(src56, 'export const SIGNAL_TYPES') || {};
    const specs = {};
    const specBody = extractObjectBody(src58, 'export const FACT_SPECS');
    if (specBody) {
        for (const m of specBody.matchAll(/\[FACT_TYPES\.([A-Z_0-9]+)\]\s*:\s*\{([^}]*)\}/g)) {
            const name = m[1];
            const rf = m[2].match(/renderFn\s*:\s*(?:'([^']+)'|(null))/);
            specs[name] = { renderFn: rf ? (rf[2] ? null : rf[1]) : undefined };
        }
    }
    return { schemas, allStateKeys, layer, signals, specs };
}
function checkStateFields(files, allStateKeys) {
    const hits = new Map();     // field → [{rel, line, receiver}]（只装未登记字段）
    const allUsed = new Set();  // 全部被读写的字段名（用于反向对账）
    for (const f of files) {
        for (const m of f.src.matchAll(/\b([A-Za-z_$][\w$]*)\.state\.(_[A-Za-z]\w*)\b/g)) {
            const receiver = m[1];
            const field = m[2];
            allUsed.add(field);
            if (allStateKeys.has(field)) continue;      // 已登记，不报
            if (!hits.has(field)) hits.set(field, []);
            hits.get(field).push({ rel: f.rel, line: lineOf(f.src, m.index), receiver });
        }
        for (const m of f.src.matchAll(/Object\.assign\(\s*[^,]+,\s*\{([^}]*)\}/g)) {
            for (const km of m[1].matchAll(/\b(_[A-Za-z]\w*)\s*:/g)) allUsed.add(km[1]);
        }
    }
    const sure = [];
    const unsure = [];
    for (const [field, list] of hits) sure.push({ field, sites: list });
    const byCount = (a, b) => b.sites.length - a.sites.length;
    sure.sort(byCount);
    unsure.sort(byCount);
    const unused = [...allStateKeys].filter(k => !allUsed.has(k)).sort();
    return { sure, unsure, unused, scannedFields: allUsed.size };
}
function checkPriorities(files, layer, signals) {
    const eventIndex = new Map();
    for (const [phase, map] of Object.entries(layer)) {
        for (const [ev, pr] of Object.entries(map)) {
            if (!eventIndex.has(ev)) eventIndex.set(ev, []);
            eventIndex.get(ev).push({ phase, priority: pr });
        }
    }
    const entries = [];     // 全部注册点
    for (const f of files) {
        for (const m of f.src.matchAll(/eventBus\.on\(\s*SIGNAL_TYPES\.([A-Z_]+)\s*,\s*([^,\n]+)/g)) {
            entries.push({
                via: 'eventBus.on', signal: m[1], priorityRaw: m[2].trim(),
                rel: f.rel, line: lineOf(f.src, m.index)
            });
        }
        for (const m of f.src.matchAll(/registerSettlementHook\(\s*\{/g)) {
            const from = m.index;
            const window = f.src.slice(from, from + 600);
            const whenSig = window.match(/when\s*:\s*SIGNAL_TYPES\.([A-Z_]+)/);
            const whenLit = window.match(/when\s*:\s*'([a-zA-Z]+)'/);
            const when = whenSig ? whenSig : (whenLit ? { 1: signalFromWhenLiteral(whenLit[1]) } : null);
            const pr = window.match(/priority\s*:\s*([^,\n]+)/);
            if (when) {
                entries.push({
                    via: 'registerSettlementHook', signal: when[1],
                    priorityRaw: pr ? pr[1].trim() : '(缺 priority)',
                    rel: f.rel, line: lineOf(f.src, from)
                });
            }
        }
    }
    const problems = { bareNumber: [], badRef: [], crossSignal: [], unknownSignal: [] };
    const usedEvents = new Set();
    for (const e of entries) {
        if (!(e.signal in signals)) problems.unknownSignal.push(e);
        const raw = e.priorityRaw;
        const ref = raw.match(/^L\.([A-Z_]+)\.([A-Z_]+)$/);
        if (ref) {
            const [, phase, ev] = ref;
            usedEvents.add(phase + '.' + ev);
            const expect = signalOf(phase);
            if (!layer[phase]) {
                problems.badRef.push({ ...e, why: `L.${phase} 阶段不存在` });
            } else if (!(ev in layer[phase])) {
                problems.badRef.push({ ...e, why: `L.${phase}.${ev} 未登记` });
            } else if (expect !== e.signal) {
                problems.crossSignal.push({ ...e, why: `跨信号复用 L.${phase}.${ev} 的优先级数值（本应由 ${expect} 消费），实际挂在 ${e.signal}——疑似故意定序，需人工确认` });
            }
            continue;
        }
        if (/^\d+$/.test(raw)) {
            const phase = Object.keys(layer).find(p => signalOf(p) === e.signal) || null;
            const sameNum = phase
                ? Object.entries(layer[phase]).filter(([, v]) => v === Number(raw)).map(([k]) => k)
                : [];
            problems.bareNumber.push({ ...e, phase, sameNum });
            continue;
        }
        problems.bareNumber.push({ ...e, phase: null, sameNum: [], custom: true });
    }
    const orphans = [];
    for (const [phase, map] of Object.entries(layer)) {
        for (const ev of Object.keys(map)) {
            if (!usedEvents.has(phase + '.' + ev)) orphans.push({ phase, event: ev, priority: map[ev] });
        }
    }
    const dupPriority = [];
    for (const [phase, map] of Object.entries(layer)) {
        const byNum = {};
        for (const [ev, pr] of Object.entries(map)) (byNum[pr] = byNum[pr] || []).push(ev);
        for (const [pr, evs] of Object.entries(byNum)) {
            if (evs.length > 1) dupPriority.push({ phase, priority: Number(pr), events: evs });
        }
    }
    return { entries, problems, orphans, dupPriority };
}
function checkRenderers(files, specs) {
    const registered = new Map();   // factType → [{rel, line}]
    for (const f of files) {
        for (const m of f.src.matchAll(/registerFactRenderer\(\s*FACT_TYPES\.([A-Z_0-9]+)/g)) {
            if (isCommentLine(f.src, m.index)) continue;
            if (!registered.has(m[1])) registered.set(m[1], []);
            registered.get(m[1]).push({ rel: f.rel, line: lineOf(f.src, m.index) });
        }
    }
    const missingRenderer = [];   // 声明了 renderFn 但没注册 → renderLog 可能返回 undefined
    const undeclared = [];        // 注册了但 FACT_SPECS 没这条 → 缺 requiredFields 校验
    const contradicted = [];      // 声明 renderFn: null 却注册了
    for (const [name, spec] of Object.entries(specs)) {
        if (spec.renderFn === undefined) continue;
        if (spec.renderFn && !registered.has(name)) missingRenderer.push({ factType: name, renderFn: spec.renderFn });
        if (spec.renderFn === null && registered.has(name)) {
            contradicted.push({ factType: name, sites: registered.get(name) });
        }
    }
    for (const [name, sites] of registered) {
        if (!(name in specs)) undeclared.push({ factType: name, sites });
    }
    const noRenderFnField = Object.entries(specs)
        .filter(([, s]) => s.renderFn === undefined).map(([n]) => n);
    return { missingRenderer, undeclared, contradicted, noRenderFnField, registeredCount: registered.size };
}
function selfCheck(reg, prio, rend) {
    const issues = [];
    const totalState = reg.allStateKeys.size;
    if (totalState < 40) issues.push(`状态 schema 只解析出 ${totalState} 个字段（下限 40）——解析器可能失效`);
    const phases = Object.keys(reg.layer).length;
    if (phases < 15) issues.push(`EXECUTION_LAYER 只解析出 ${phases} 个阶段（下限 15）`);
    const sigs = Object.keys(reg.signals).length;
    if (sigs < 15) issues.push(`SIGNAL_TYPES 只解析出 ${sigs} 个信号（下限 15）`);
    const specCount = Object.keys(reg.specs).length;
    if (specCount < 60) issues.push(`FACT_SPECS 只解析出 ${specCount} 条（下限 60）`);
    if (rend.registeredCount < 60) issues.push(`registerFactRenderer 只解析出 ${rend.registeredCount} 处（下限 60）`);
    if (prio.entries.length < 80) issues.push(`监听器只解析出 ${prio.entries.length} 处（下限 80）`);
    return issues;
}
function main() {
    const asJson = process.argv.includes('--json');
    const strict = process.argv.includes('--strict');
    const files = collect();
    const reg = loadRegistries();
    const state = checkStateFields(files, reg.allStateKeys);
    const prio = checkPriorities(files, reg.layer, reg.signals);
    const rend = checkRenderers(files, reg.specs);
    const selfIssues = selfCheck(reg, prio, rend);
    const sureCount = state.sure.length;
    const prioProblemCount = prio.problems.badRef.length + prio.problems.unknownSignal.length;
    const rendProblemCount = rend.missingRenderer.length + rend.contradicted.length;
    if (asJson) {
        console.log(JSON.stringify({
            ver: VER,
            files: files.length,
            selfIssues,
            state: {
                sure: state.sure,
                unsure: state.unsure,
                unused: state.unused,
                scannedFields: state.scannedFields,
                schemaCount: reg.allStateKeys.size
            },
            priority: {
                totalEntries: prio.entries.length,
                problems: prio.problems,
                orphans: prio.orphans,
                dupPriority: prio.dupPriority,
                layerPhases: Object.keys(reg.layer).length
            },
            render: { ...rend, specsCount: Object.keys(reg.specs).length }
        }, null, 2));
    } else {
        console.log('=== ' + VER + ' ===');
        console.log(`扫描 ${files.length} 个主代码文件；登记簿：状态字段 ${reg.allStateKeys.size} / 执行阶段 ${Object.keys(reg.layer).length} / 信号 ${Object.keys(reg.signals).length} / fact 契约 ${Object.keys(reg.specs).length} / 渲染器 ${rend.registeredCount}`);
        console.log('口径：只报不改。三本账分别对应「状态存哪 / 何时跑 / 产出什么」。');
        console.log(`\n=== ① 状态字段 ===`);
        console.log(`代码读写但 schema 未登记：确定 ${state.sure.length} 个 / 待确认 ${state.unsure.length} 个`);
        if (!state.sure.length) console.log('  （无确定漏登）');
        for (const { field, sites } of state.sure) {
            console.log(`  ✗ ${field}  ${sites.length} 处`);
            for (const s of sites.slice(0, 3)) console.log(`      ${s.rel}:${s.line}`);
            if (sites.length > 3) console.log(`      …另 ${sites.length - 3} 处`);
        }
        if (state.unsure.length) {
            console.log(`  ── 待确认（接收者不是单位变量名，可能是 data._x 等内部字段）${state.unsure.length} 个`);
            for (const { field, sites } of state.unsure.slice(0, 12)) {
                console.log(`    ? ${field}  ${sites.length} 处  首个 ${sites[0].rel}:${sites[0].line}（接收者 ${sites[0].receiver}）`);
            }
            if (state.unsure.length > 12) console.log(`    …另 ${state.unsure.length - 12} 个`);
        }
        if (state.unused.length) {
            console.log(`  ── schema 登记但代码从不读写 ${state.unused.length} 个：${state.unused.join(', ')}`);
        }
        console.log(`\n=== ② 执行顺序 ===`);
        console.log(`监听器注册点 ${prio.entries.length} 处（eventBus.on + registerSettlementHook）`);
        const bn = prio.problems.bareNumber;
        const bnCustom = bn.filter(e => e.custom);
        const bnNumber = bn.filter(e => !e.custom);
        console.log(`  ✗ 引用不存在的表项 ${prio.problems.badRef.length} 处 / 未知信号 ${prio.problems.unknownSignal.length} 处`);
        for (const e of prio.problems.badRef) console.log(`      ${e.rel}:${e.line}  ${e.via}(${e.signal}, ${e.priorityRaw}) — ${e.why}`);
        for (const e of prio.problems.unknownSignal) console.log(`      ${e.rel}:${e.line}  ${e.signal} 不在 SIGNAL_TYPES`);
        if (prio.problems.crossSignal.length) {
            console.log(`  · 跨信号复用优先级（合法定序，需人工确认，不计入硬数）${prio.problems.crossSignal.length} 处`);
            for (const e of prio.problems.crossSignal) console.log(`      ${e.rel}:${e.line}  ${e.via}(${e.signal}, ${e.priorityRaw}) — ${e.why}`);
        }
        console.log(`  · 裸数字优先级 ${bnNumber.length} 处（绕开中央表）`);
        for (const e of bnNumber.slice(0, 20)) {
            const extra = e.sameNum && e.sameNum.length ? `  同值: ${e.sameNum.join('/')}` : '';
            console.log(`      ${e.rel}:${e.line}  ${e.signal} = ${e.priorityRaw}${extra}`);
        }
        if (bnNumber.length > 20) console.log(`      …另 ${bnNumber.length - 20} 处`);
        if (bnCustom.length) {
            console.log(`  · 自定义优先级常量 ${bnCustom.length} 处（不在表内，需人工确认是否应登记）`);
            for (const e of bnCustom) console.log(`      ${e.rel}:${e.line}  ${e.signal} = ${e.priorityRaw}`);
        }
        console.log(`  · 同阶段重复优先级 ${prio.dupPriority.length} 组（同值并列，次序取决于模块 import 顺序）`);
        for (const d of prio.dupPriority) console.log(`      ${d.phase} = ${d.priority}: ${d.events.join(' / ')}`);
        console.log(`  · 表内登记但无注册点 ${prio.orphans.length} 条（改机制后可能忘了删表项）`);
        for (const o of prio.orphans) console.log(`      ${o.phase}.${o.event} = ${o.priority}`);
        console.log(`\n=== ③ 渲染契约 ===`);
        console.log(`  ✗ 声明了 renderFn 但没注册 ${rend.missingRenderer.length} 条  注册了但契约没声明 ${rend.undeclared.length} 条  声明 null 却注册 ${rend.contradicted.length} 条`);
        for (const m of rend.missingRenderer) console.log(`      ✗ ${m.factType} 声明 renderFn=${m.renderFn}，render/ 里无 registerFactRenderer`);
        for (const u of rend.undeclared) console.log(`      ? ${u.factType} 已在 ${u.sites[0].rel}:${u.sites[0].line} 注册，FACT_SPECS 无此条`);
        for (const c of rend.contradicted) console.log(`      ✗ ${c.factType} 契约声明 renderFn:null，却在 ${c.sites[0].rel}:${c.sites[0].line} 注册了`);
        if (rend.noRenderFnField.length) {
            console.log(`  · 契约条目缺 renderFn 字段 ${rend.noRenderFnField.length} 条：${rend.noRenderFnField.join(', ')}`);
        }
        console.log(`\n=== 自证断言 ===`);
        if (!selfIssues.length) console.log('  （通过：各登记簿解析数量均在下限之上）');
        for (const s of selfIssues) console.log('  ✗ ' + s);
        const total = sureCount + prioProblemCount + rendProblemCount;
        console.log(`\n确定需要处理：${total} 项（状态漏登 ${sureCount} / 执行顺序 ${prioProblemCount} / 渲染契约 ${rendProblemCount}）`);
        console.log(strict
            ? '\n模式：STRICT（自证失败或上述确定项非空即退出 1）'
            : '\n模式：报告（只报不改，退出码 0）——看清清单后再决定要不要修');
    }
    if (strict && (selfIssues.length || sureCount + prioProblemCount + rendProblemCount > 0)) process.exit(1);
}
main();
