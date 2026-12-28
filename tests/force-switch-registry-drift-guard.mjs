export const VER = 'tests/force-switch-registry-drift-guard.mjs V1.1.1';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './_lib/static-truth-slice.mjs';
import { FORCE_KEYS } from './_lib/forced-case-normalize.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
export const MAIN_RELS = ['modules/363-six-sects-team-builder.js', 'modules/364-ming-team-builder.js'];
export const MAIN_REL = MAIN_RELS.join(' + ');
export const WRITER_REL = 'ui/701-main-utils.js';
export const MIN_MAIN_KEYS = 8;
export const UNREG_RATCHET = 1;
const RE_GS_GET = /GlobalStore\s*\.\s*get\s*\(\s*(['"])(force[A-Za-z0-9_]*)\1\s*\)/g;
const RE_LS_GET = /localStorage\s*\.\s*getItem\s*\(\s*(['"])_?(force[A-Za-z0-9_]*)\1\s*\)/g;
const RE_GS_SET = /GlobalStore\s*\.\s*set\s*\(\s*(["'])(force[A-Za-z0-9_]*)\1\s*,/g;
const RE_GS_GET_ONE = /GlobalStore\s*\.\s*get\s*\(\s*(['"])(force[A-Za-z0-9_]*)\1\s*\)/;
const RE_LS_GET_ONE = /localStorage\s*\.\s*getItem\s*\(\s*(['"])_?(force[A-Za-z0-9_]*)\1\s*\)/;
const RE_ANYFORCE = /const\s+anyForce\s*=([^;]*);/;
const RE_IDENT = /[A-Za-z_$][\w$]*/g;
function readMainSource(rootDir) {
    const missing = [];
    const parts = [];
    for (const rel of MAIN_RELS) {
        const p = path.join(rootDir, rel);
        if (!fs.existsSync(p)) missing.push(rel);
        else parts.push(fs.readFileSync(p, 'utf8'));
    }
    return { src: parts.join('\n'), missing };
}
const sorted = (arr) => [...new Set(arr)].sort();
export function parseForceSwitches(src) {
    const code = stripComments(src || '');
    const read = [];
    for (const m of code.matchAll(RE_GS_GET)) read.push(m[2]);
    for (const m of code.matchAll(RE_LS_GET)) read.push(m[2]);   // `_forceX` 归一成 `forceX`
    const am = code.match(RE_ANYFORCE);
    if (!am) {
        return { ok: false, reason: `源码里找不到 anyForce 表达式 ⇒ 无法判断轮盘抑制面（不许假装 0 条）`, readKeys: sorted(read), anyForceKeys: [], unresolved: [] };
    }
    const vars = (am[1].match(RE_IDENT) || []).filter(v => v !== 'true' && v !== 'false' && v !== 'null' && v !== 'undefined');
    const keys = [];
    const unresolved = [];
    for (const v of vars) {
        const decl = code.match(new RegExp('const\\s+' + v.replace(/\$/g, '\\$') + '\\s*=([^;]*);'));
        let key = null;
        if (decl) {
            const g = decl[1].match(RE_GS_GET_ONE) || decl[1].match(RE_LS_GET_ONE);
            if (g) key = g[2];
        }
        if (!key && /^force/.test(v)) key = v;
        if (key) keys.push(key); else unresolved.push(v);
    }
    const readKeys = sorted(read);
    const anyForceKeys = sorted(keys);
    if (readKeys.length === 0 || anyForceKeys.length === 0) {
        return { ok: false, reason: `解析出 0 条开关（读取面 ${readKeys.length} / 抑制面 ${anyForceKeys.length}）⇒ 不放行`, readKeys, anyForceKeys, unresolved };
    }
    return { ok: true, reason: '', readKeys, anyForceKeys, unresolved };
}
export function parseForceWriters(src) {
    const out = [];
    for (const m of stripComments(src || '').matchAll(RE_GS_SET)) out.push(m[2]);
    return sorted(out);
}
export function assess(p) {
    const parsed = parseForceSwitches(p.mainSrc);
    if (!parsed.ok) return { ok: false, reason: parsed.reason, trips: [`解析不放行：${parsed.reason}`] };
    const registry = sorted(p.registry || []);
    const readKeys = parsed.readKeys;
    const unregistered = readKeys.filter(k => !registry.includes(k));
    const phantom = registry.filter(k => !readKeys.includes(k));
    const scaleOk = readKeys.length >= MIN_MAIN_KEYS;
    const trips = [];
    if (phantom.length) trips.push(`幽灵登记 ${phantom.length} 条（主代码根本不读）：${phantom.join(' / ')}`);
    if (unregistered.length > UNREG_RATCHET) trips.push(`未登记 ${unregistered.length} 条 > 棘轮上限 ${UNREG_RATCHET}`);
    if (!scaleOk) trips.push(`读取面 ${readKeys.length} 条 < 规模闸门 ${MIN_MAIN_KEYS}`);
    const writers = p.writerSrc == null ? null : parseForceWriters(p.writerSrc);
    const writeOnly = writers == null ? null : writers.filter(k => !readKeys.includes(k));
    const readOnly = writers == null ? null : readKeys.filter(k => !writers.includes(k));
    return {
        ok: true, reason: '', readKeys, anyForceKeys: parsed.anyForceKeys, unresolved: parsed.unresolved,
        registry, unregistered, phantom, scaleOk, writers, writeOnly, readOnly,
        trips, pass: trips.length === 0
    };
}
function report(a) {
    const L = [];
    L.push(`强制开关登记漂移守门（登记面唯一来源 tests/_lib/forced-case-normalize.mjs）`);
    if (!a.ok) {
        L.push(`  ❌ 不放行：${a.reason}`);
        L.push(`RESULT: TRIP —— ${a.reason}`);
        return L.join('\n');
    }
    L.push(`  ① 主代码读取面 ${MAIN_REL}：${a.readKeys.length} 条 —— ${a.readKeys.join(' / ')}`);
    L.push(`  ② 轮盘抑制面 anyForce：${a.anyForceKeys.length} 条 —— ${a.anyForceKeys.join(' / ')}`);
    L.push(`  ③ tests 登记面 FORCE_KEYS：${a.registry.length} 条 —— ${a.registry.join(' / ')}`);
    if (a.writers == null) {
        L.push(`  ④ 写入面 ${WRITER_REL}：文件缺失 ⇒ 本栏留空（不假装 0 条）`);
    } else {
        L.push(`  ④ 写入面 ${WRITER_REL}：${a.writers.length} 条 —— ${a.writers.join(' / ')}`);
        L.push(`     设了没人读 ${a.writeOnly.length} 条 / 读了没 dev 通道 ${a.readOnly.length} 条${a.readOnly.length ? '：' + a.readOnly.join(' / ') : ''}`);
    }
    L.push(`  ★ 未登记（主代码读而 tests 不认）${a.unregistered.length} 条${a.unregistered.length ? ' —— ' + a.unregistered.join(' / ') : ''}`);
    L.push(`     不判红：补登记属扩能力须拍板；棘轮上限 ${UNREG_RATCHET}（只许降不许升），主代码再加一条立刻 TRIP`);
    L.push(`  ★ 幽灵（tests 认而主代码根本不读）${a.phantom.length} 条${a.phantom.length ? ' —— ' + a.phantom.join(' / ') : ''}${a.phantom.length ? ' ⇒ 静默无效的后门/假绿，判红' : ''}`);
    if (a.unresolved.length) L.push(`  · 未解析标识符 ${a.unresolved.length} 条：${a.unresolved.join(' / ')}（如实报，不猜）`);
    if (a.pass) {
        L.push(`RESULT: PASS —— 登记面无幽灵键（读取 ${a.readKeys.length} / 登记 ${a.registry.length} / 未登记 ${a.unregistered.length} ≤ ${UNREG_RATCHET}）`);
    } else {
        L.push(`RESULT: TRIP —— ${a.trips.join('；')}`);
    }
    return L.join('\n');
}
function mkSrc(keys, opts = {}) {
    const lines = keys.map((k, i) => `    const v${i} = GlobalStore.get('${k}') || localStorage.getItem('_${k}') === '1';`);
    if (opts.noAnyForce) return lines.join('\n');
    lines.push(`    const anyForce = ${keys.map((_, i) => 'v' + i).join(' || ')};`);
    return lines.join('\n');
}
function selftest() {
    const fails = [];
    const ok = (cond, msg) => { if (!cond) fails.push(msg); };
    const FULL = ['forceZhang', 'forceWei', 'forceXieXun', 'forceHanLiSa', 'forceXiaoZhao', 'forceSoloWeakElite', 'forceWeakElite', 'forcePang'];
    const z1 = assess({ mainSrc: mkSrc(['forceXiaoZhao', 'forceWei', 'forceZhang']), writerSrc: null, registry: ['forceXiaoZhao'] });
    ok(z1.ok && z1.unregistered.includes('forceWei') && z1.unregistered.includes('forceZhang'), 'Z1 主代码多读的开关应进未登记');
    const z2 = assess({ mainSrc: mkSrc(FULL), writerSrc: null, registry: ['forceXiaoZhao', 'forceGhost'] });
    ok(z2.ok && z2.phantom.length === 1 && z2.phantom[0] === 'forceGhost', 'Z2 主代码不读的登记键应判幽灵');
    ok(z2.pass === false, 'Z2 幽灵键应判红 TRIP');
    const z3 = assess({ mainSrc: mkSrc(FULL), writerSrc: null, registry: FULL });
    ok(z3.ok && z3.pass === true && z3.unregistered.length === 0 && z3.phantom.length === 0, 'Z3 两面一致应 PASS 且无差集');
    const z4 = assess({ mainSrc: mkSrc(FULL, { noAnyForce: true }), writerSrc: null, registry: FULL });
    ok(z4.ok === false && z4.trips.length > 0, 'Z4 缺 anyForce 应不放行');
    const z5 = assess({ mainSrc: 'const anyForce = someOtherFlag;', writerSrc: null, registry: FULL });
    ok(z5.ok === false, 'Z5 解析出 0 条开关应不放行');
    const z6src = `    // const x = GlobalStore.get('forceCommentOnly');\n` + mkSrc(FULL);
    const z6 = assess({ mainSrc: z6src, writerSrc: null, registry: FULL });
    ok(z6.ok && !z6.readKeys.includes('forceCommentOnly'), 'Z6 注释里的 force 键不得算数');
    const z7 = assess({ mainSrc: mkSrc(['forceXiaoZhao']), writerSrc: null, registry: [] });
    ok(z7.ok && z7.readKeys.length === 1 && z7.readKeys[0] === 'forceXiaoZhao', 'Z7 双通道应归一成一条（实测 ' + (z7.ok ? z7.readKeys.length : 'n/a') + '）');
    const z8 = assess({ mainSrc: mkSrc(FULL), writerSrc: null, registry: [] });
    ok(z8.ok && z8.unregistered.length === FULL.length && z8.pass === false, 'Z8 未登记超棘轮上限应 TRIP');
    const z9 = assess({ mainSrc: mkSrc(['forceXiaoZhao', 'forceWei']), writerSrc: null, registry: ['forceXiaoZhao', 'forceWei'] });
    ok(z9.ok === false || z9.pass === false, 'Z9 读取面低于规模闸门应不放行或 TRIP');
    const z10 = assess({ mainSrc: mkSrc(FULL), writerSrc: "GlobalStore.set('forceZhang', true); GlobalStore.set('forceGhost2', true);", registry: FULL });
    ok(z10.ok && z10.writeOnly && z10.writeOnly.includes('forceGhost2'), 'Z10 写入面「设了没人读」应算出');
    ok(z10.pass === true, 'Z10 写入面只报不判，不得拖累结论');
    try {
        const realMain = readMainSource(root);
        ok(realMain.missing.length === 0, 'Z11 真实主代码文件缺失：' + realMain.missing.join(','));
        const z11 = assess({ mainSrc: realMain.src, writerSrc: null, registry: FORCE_KEYS });
        ok(z11.ok === true, 'Z11 真实主代码须可解析（不许假装 0 条）');
        ok(z11.readKeys.length === 13, 'Z11 真实读取面须为 13 条（实测 ' + z11.readKeys.length + '）');
        ok(JSON.stringify(z11.unregistered) === JSON.stringify(['forceDisciple','forceMechTest','forceSanDu','forceSoloWeakElite']),
            'Z11 未登记须恰为 4 条（forceDisciple/forceMechTest/forceSanDu/forceSoloWeakElite；实测 ' + JSON.stringify(z11.unregistered) + '）');
        ok(z11.phantom.length === 0, 'Z11 幽灵必须为 0（实测 ' + JSON.stringify(z11.phantom) + '）');
        ok(z11.pass === false && z11.trips.some(t => t.includes('未登记 4 条 > 棘轮上限 1')), 'Z11 真实数据下须给出 TRIP 真结论（未登记 4 > 上限 1）');
    } catch (e) {
        ok(false, 'Z11 端到端断言抛错：' + e.message);
    }
    if (fails.length) {
        console.log('自证牙失败 ' + fails.length + ' 条：');
        for (const f of fails) console.log('  ❌ ' + f);
        return 1;
    }
    console.log('自证牙 11 条全咬住（Z1 多读必进未登记 / Z2 幽灵必判红 / Z3 一致必 PASS / Z4 缺 anyForce 不放行 / Z5 零解析不放行 / Z6 注释不算数 / Z7 双通道归一 / Z8 超棘轮必 TRIP / Z9 规模缩水必报 / Z10 写入面只报不判 / Z11 端到端真实数据未登记恰为 4 条并如实 TRIP）');
    return 0;
}
function main() {
    if (process.argv.includes('--selftest')) return selftest();
    const pWriter = path.join(root, WRITER_REL);
    const main = readMainSource(root);
    if (main.missing.length) {
        console.log(`RESULT: TRIP —— 主代码文件缺失：${main.missing.join(' / ')} ⇒ 不放行（不许假装 0 条）`);
        return 0;
    }
    const a = assess({
        mainSrc: main.src,
        writerSrc: fs.existsSync(pWriter) ? fs.readFileSync(pWriter, 'utf8') : null,
        registry: FORCE_KEYS
    });
    console.log(report(a));
    return 0;   // 观察项：结论供人工研判，不计退码（与变异树绊线同一取舍）
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.exit(main());
}
