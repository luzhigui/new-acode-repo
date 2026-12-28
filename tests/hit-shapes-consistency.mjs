export const VER = 'tests/hit-shapes-consistency.mjs V1.4.0';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { auditAnchorSites, selfCheck as truthSelfCheck } from './_lib/static-truth-slice.mjs';
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
function loadTruth() {
    const raw = JSON.parse(read('../content/001-game-data.json'));
    const ch = raw?.characters?.['寒离飒'];
    const skill = ch?.skills?.['xuLi'];
    if (!skill || !skill.params) throw new Error('真值读取失败：content/001-game-data.json 里找不到 寒离飒.skills.xuLi.params');
    return { params: skill.params, desc: skill.desc || '' };
}
export function extractFunctionSource(src, name) {
    const m = new RegExp('function\\s+' + name + '\\s*\\(').exec(src);
    if (!m) return null;
    const braceStart = src.indexOf('{', m.index);
    if (braceStart < 0) return null;
    let depth = 0;
    for (let i = braceStart; i < src.length; i++) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}') {
            depth--;
            if (depth === 0) return src.slice(m.index, i + 1);
        }
    }
    return null;
}
export function locateModuleBySymbol(pattern = /export\s+function\s+resolveHanLiSaBurst\s*\(/) {
    const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../modules');
    for (const f of readdirSync(dir).filter(n => n.endsWith('.js')).sort()) {
        const src = readFileSync(path.join(dir, f), 'utf8');
        if (pattern.test(src)) return { rel: 'modules/' + f, src };
    }
    return null;
}
export function extractSettlementBlock(src) {
    const startAnchor = 'const tierOf = (a, p) => {';
    const endAnchor = 'const lines = [], hits = [], bounces = [];';
    const s = src.indexOf(startAnchor);
    const e = s < 0 ? -1 : src.indexOf(endAnchor, s);
    if (s < 0 || e < 0 || e <= s) return null;
    return src.slice(s, e);
}
function evalCells(blockSrc, xl, aim, enemies = [], hls = null) {
    const HLS_ATK = 20;
    const sandbox = {
        xl, aim, enemies, hls,
        getStat: (u, field) => (field === 'atk' ? HLS_ATK : 0),
        __cells: undefined
    };
    vm.createContext(sandbox);
    new vm.Script(blockSrc + '\n;this.__cells = cells;', { filename: 'hanlisa-settle-block.js' }).runInContext(sandbox);
    return sandbox.__cells;
}
export const FULL_ENEMIES = Object.freeze(
    Array.from({ length: 9 }, (_, i) => Object.freeze({ pos: i + 1, alive: true }))
);
function settlementCells(blockSrc, xl) {
    const byAim = {};
    for (let aim = 1; aim <= 9; aim++) byAim[aim] = evalCells(blockSrc, xl, aim, FULL_ENEMIES, null);
    byAim[0] = evalCells(blockSrc, xl, 0, FULL_ENEMIES, null); // 0 = 不瞄（引擎走按排两档）
    return byAim;
}
export function extractHitMap(src) {
    const m = /const\s+HIT_MAP\s*=\s*\{([\s\S]*?)\n\};/.exec(src);
    if (!m) return null;
    try {
        return new Function('return {' + m[1] + '};')();
    } catch (e) {
        return null;
    }
}
export function evalHitShapeOf(src, xl) {
    const shapeSrc = extractFunctionSource(src, 'hitShapeOf');
    if (!shapeSrc) return null;
    try {
        const getSkillParams = (ch, sk) => (ch === '寒离飒' && sk === 'xuLi') ? xl : null;
        const shapeFn = new Function('getSkillParams', 'return (' + shapeSrc + ');')(getSkillParams);
        const map = {};
        for (let aim = 0; aim <= 9; aim++) map[aim] = shapeFn(aim);
        return { shapeFn, hitMap: map };
    } catch (e) {
        return null;
    }
}
function evalDmgMapFor(src, xl) {
    const fnSrc = extractFunctionSource(src, 'dmgMapFor');
    const tierSrc = extractFunctionSource(src, 'tierOf');
    if (!fnSrc || !tierSrc) return null;
    const tierFn = new Function('return (' + tierSrc + ');')();
    const shaped = evalHitShapeOf(src, xl);
    try {
        if (shaped) {
            const HLS_ATK = 20;
            const getStat = (u, field) => (field === 'atk' ? HLS_ATK : 0);
            const fn = new Function('hitShapeOf', 'tierOf', 'getStat', 'return (' + fnSrc + ');');
            const uiFn = (aim, N, config) => fn(shaped.shapeFn, tierFn, getStat)(aim, N, config, FULL_ENEMIES, {});
            return { dmgMapFor: uiFn, hitMap: shaped.hitMap };
        }
        const hitMap = extractHitMap(src);
        if (!hitMap) return null;
        const fn = new Function('HIT_MAP', 'tierOf', 'return (' + fnSrc + ');');
        return { dmgMapFor: fn(hitMap, tierFn), hitMap };
    } catch (e) {
        return null;
    }
}
const FALLBACK_PATTERNS = [
    /xl\.tierDen\s*\|\|\s*\{/,
    /xl\.eightDen\s*\?\?/,
    /xl\.fullDen\s*\|\|\s*\{/,
    /xl\.shieldPct\s*\?\?/,
    /xl\.vampDiv\s*\?\?/,
    /xl\.hitShapes\s*\|\|\s*\{\s*\}/
];
export function derivedFallbackPatterns(truthParams) {
    const fields = Object.keys(truthParams || {}).filter(k => truthParams[k] !== null && typeof truthParams[k] !== 'object');
    return fields.map(f => ({ field: f, re: new RegExp('(?<![!.\\w])xl\\.' + f + '\\s*(?:\\?\\?|\\|\\|)') }));
}
function scanFallbacks(src, derived) {
    const hits = [];
    FALLBACK_PATTERNS.forEach(re => {
        const m = re.exec(src);
        if (m) hits.push(m[0].replace(/\s+/g, ' '));
    });
    if (derived) derived.forEach(p => {
        const m = p.re.exec(src);
        if (m) hits.push(m[0].replace(/\s+/g, ' ') + '（字段 ' + p.field + '）');
    });
    return hits;
}
export function checkConsistency({ truth, settleBlock, uiSrc, settleSrc }) {
    const problems = [];
    const stats = {};
    if (!truth || !truth.params) problems.push('真值读取失败（content 里找不到 寒离飒.skills.xuLi.params）');
    if (!settleBlock) problems.push('结算模块 结算块抽取失败（tierOf/取格分档 锚点变了或代码被重构）');
    if (!uiSrc) problems.push('ui/720-hanlisa-aim.js 读取失败');
    if (problems.length) return { problems, stats };
    const xl = truth.params;
    const desc = truth.desc || '';
    const shapes = xl.hitShapes || {};
    const shapeKeys = Object.keys(shapes);
    if (shapeKeys.length !== 9) problems.push(`真值 hitShapes 应有 9 个瞄位，实为 ${shapeKeys.length} 个`);
    for (const f of ['tierDen', 'eightDen', 'rowDen', 'rowAtkRatio', 'shieldPct', 'vampPct']) {
        if (xl[f] == null) problems.push(`真值 xuLi.params 缺字段 ${f}`);
    }
    if (xl.rowAtkRatio != null && (typeof xl.rowAtkRatio !== 'object'
        || !Number.isFinite(xl.rowAtkRatio.front) || !Number.isFinite(xl.rowAtkRatio.back))) {
        problems.push('真值 xuLi.params.rowAtkRatio 应为 {front,back} 分档对象（主代码 V3.5.14 口径）');
    }
    if (problems.length) return { problems, stats };
    let cellsByAim;
    try {
        cellsByAim = settlementCells(settleBlock, xl);
    } catch (e) {
        problems.push('结算模块 结算块求值抛错：' + (e && e.message || e));
        return { problems, stats };
    }
    if (/const\s+HIT_MAP\s*=\s*\{/.test(uiSrc)) {
        problems.push('UI 模块 又抄了一份本地取格表 const HIT_MAP = {...} —— 取格表唯一数据源是 content 寒离飒.xuLi.hitShapes，本地第二份迟早与引擎错位，收口成果不许回退');
    }
    if (!extractFunctionSource(uiSrc, 'hitShapeOf')) {
        problems.push('UI 模块 找不到 hitShapeOf（取格表已改为从 content 唯一数据源读取）—— UI 侧抽取已降级或失效，不许静默出绿');
    }
    const ui = evalDmgMapFor(uiSrc, xl);
    if (!ui) {
        problems.push('UI 模块 的 取格表 / tierOf / dmgMapFor 抽取或求值失败');
        return { problems, stats };
    }
    const shapeMismatch = [];
    for (let aim = 1; aim <= 9; aim++) {
        const truthCells = [...(shapes[String(aim)] || [])].map(Number).sort((a, b) => a - b);
        const settleCells = (cellsByAim[aim] || []).map(c => c.pos).sort((a, b) => a - b);
        const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
        if (!eq(truthCells, settleCells)) shapeMismatch.push(`瞄${aim}：结算侧取格 {${settleCells}} ≠ 真值 {${truthCells}}`);
    }
    problems.push(...shapeMismatch);
    const N = 90;
    const dmgMismatch = [];
    let compared = 0;
    for (let aim = 1; aim <= 9; aim++) {
        const settleMap = {};
        for (const c of (cellsByAim[aim] || [])) settleMap[c.pos] = Math.floor(N / c.den);
        const uiMap = ui.dmgMapFor(aim, N, xl);
        const refMap = {};
        for (const p of (shapes[String(aim)] || [])) {
            const pos = Number(p);
            const isEight = (aim === 8 && pos !== 8);
            const t = tierOfRef(aim, pos);
            const den = isEight ? xl.eightDen : xl.tierDen[t];
            refMap[pos] = Math.floor(N / den);
        }
        const posSet = [...new Set([...Object.keys(settleMap), ...Object.keys(uiMap), ...Object.keys(refMap)])].map(Number).sort((a, b) => a - b);
        for (const pos of posSet) {
            compared++;
            const s = settleMap[pos], u = uiMap[pos] && uiMap[pos].dmg, r = refMap[pos];
            if (s !== r || u !== r) {
                dmgMismatch.push(`瞄${aim} 位${pos}（N=${N}）：结算侧 ${s} / UI 侧 ${u} / 真值参考 ${r} 不一致`);
            }
        }
    }
    problems.push(...dmgMismatch);
    const fullSettle = (cellsByAim[0] || []);
    const fullUi = ui.dmgMapFor(0, N, xl);
    let fullCompared = 0;
    const HLS_ATK = 20;
    const atkAddOf = (isFront) => Math.floor(HLS_ATK * (isFront ? xl.rowAtkRatio.front : xl.rowAtkRatio.back));
    const frontRow = Math.min(...FULL_ENEMIES.filter(e => e.alive).map(e => Math.floor((e.pos - 1) / 3)));
    for (const c of fullSettle) {
        fullCompared++;
        const s = Math.floor(N / c.den) + (c.atkAdd || 0), u = fullUi[c.pos] && fullUi[c.pos].dmg;
        const isFront = Math.floor((c.pos - 1) / 3) === frontRow;
        const atkAdd = atkAddOf(isFront);
        const r = Math.floor(N / (isFront ? xl.rowDen.front : xl.rowDen.back)) + atkAdd;
        if (s !== r || u !== r) problems.push(`全轰 位${c.pos}（N=${N}）：结算侧 ${s} / UI 侧 ${u} / 真值参考 ${r} 不一致`);
    }
    if (fullCompared === 0) problems.push('全轰对账 0 格 —— 结算块没产出 cells，检查未真正执行（不许空跑出绿）');
    const derivedFallbacks = derivedFallbackPatterns(truth.params);
    const settleFallbacks = scanFallbacks(settleSrc, derivedFallbacks);
    const uiFallbacks = scanFallbacks(uiSrc, derivedFallbacks);
    if (settleFallbacks.length) problems.push(`结算模块 仍有字面量兜底：${settleFallbacks.join('、')} —— 缺参数应报错，不该静默按旧口径算`);
    if (uiFallbacks.length) problems.push(`UI 模块 仍有字面量兜底：${uiFallbacks.join('、')} —— 缺参数应报错，不该静默按旧口径算`);
    problems.push(...auditExtractionAnchors(settleSrc, uiSrc));
    for (const bad of truthSelfCheck()) problems.push('静态真值口径公共件自证：' + bad);
    problems.push(...checkDescCrossTruth(desc, xl));
    Object.assign(stats, {
        shapes: shapeKeys.length,
        aims: 9,
        dmgCells: compared,
        fullCells: fullCompared,
        settleFallbacks: settleFallbacks.length,
        uiFallbacks: uiFallbacks.length,
        tierDen: JSON.stringify(xl.tierDen),
        eightDen: xl.eightDen
    });
    return { problems, stats };
}
export function auditExtractionAnchors(settleSrc, uiSrc) {
    const ANCHORS = [
        { id: 'const HIT_MAP = {', re: /const\s+HIT_MAP\s*=\s*\{/g },
        { id: 'function hitShapeOf', re: /function\s+hitShapeOf\s*\(/g },
        { id: 'function dmgMapFor', re: /function\s+dmgMapFor\s*\(/g },
        { id: 'function tierOf', re: /function\s+tierOf\s*\(/g },
        { id: 'const tierOf = (a, p) => {', re: /const tierOf = \(a, p\) => \{/g },
        { id: 'flatMap 收尾锚点', re: /\.flatMap\(\(\[a, b, c, d, t\]\) => \[a, b, c\]\.map/g },
    ];
    const problems = [];
    for (const [label, src] of [['结算模块', settleSrc], ['UI 模块', uiSrc]]) {
        const a = auditAnchorSites({ src, anchors: ANCHORS });
        for (const r of a.rows) {
            const ghost = r.phantomLine + r.phantomTail;
            if (ghost > 0) {
                problems.push(`${label} 的抽取锚点「${r.id}」有 ${ghost} 处只活在注释里（raw=${r.raw} / 真代码=${r.strip}）—— 注释里的旧写法会污染取样面，请清理或本检查的口径作废`);
            }
        }
    }
    return problems;
}
export function checkDescCrossTruth(desc, xl) {
    const problems = [];
    if (!desc) return ['技能说明（desc）为空 —— 无法做口径交叉验证（检查空跑=假绿）'];
    const foundFrac = [];
    const push = (a, b) => foundFrac.push([Number(a), Number(b)]);
    let m;
    const directRe = /该格吃基数\s*([\d.]+)\s*倍/;
    if ((m = directRe.exec(desc))) foundFrac.push([m[1], '1']);
    const adjRe = /相邻格\s*(\d+)\s*\/\s*(\d+)\s*(?:、|$|，|,)/;
    if ((m = adjRe.exec(desc))) push(m[1], m[2]);
    const farRe = /更远格\s*(\d+)\s*\/\s*(\d+)/;
    if ((m = farRe.exec(desc))) push(m[1], m[2]);
    const rowFrontRe = /第一排承受\s*1\s*\/\s*(\d+)/;
    if ((m = rowFrontRe.exec(desc))) push(1, m[1]);
    const rowBackRe = /第二排及以后承受\s*1\s*\/\s*(\d+)/;
    if ((m = rowBackRe.exec(desc))) push(1, m[1]);
    const eightRe = /8\s*号吃\s*([\d.]+)\s*倍/;
    if ((m = eightRe.exec(desc))) foundFrac.push(['1', String(1 / Number(m[1]))]);
    const expected = [
        { key: 'tierDen.direct(倍)', ratio: 1 / xl.tierDen.direct },
        { key: 'tierDen.near', ratio: 1 / xl.tierDen.near },
        { key: 'tierDen.far', ratio: 1 / xl.tierDen.far },
        { key: 'eightDen', ratio: 1 / xl.eightDen },
        { key: 'rowDen.front', ratio: 1 / xl.rowDen.front },
        { key: 'rowDen.back', ratio: 1 / xl.rowDen.back }
    ];
    for (const [a, z] of foundFrac) {
        const ratio = Number(a) / Number(z);
        const hit = expected.some(e => e.ratio > 0 && Math.abs(e.ratio - ratio) / e.ratio < 0.005); // 除数 content 只存 4 位小数(0.7143)，倒数有 ~0.003% 误差；0.5% 相对容差足够严，真脱节(如 8% vs 80%)差一个数量级必红
        if (!hit) problems.push(`技能说明里的「${a}/${z}」与 params 算出的任何档位倍率都对不上（${expected.map(e => e.key + '=' + e.ratio.toFixed(4)).join('、')}）——说明与数值脱节`);
    }
    for (const e of expected) {
        const inDesc = foundFrac.some(([a, z]) => e.ratio > 0 && Math.abs(Number(a) / Number(z) - e.ratio) / e.ratio < 0.005);
        if (!inDesc) problems.push(`params 的 ${e.key}（= ${e.ratio.toFixed(4)} 倍）在技能说明里找不到对应写法——数值改了但说明没同步`);
    }
    const shieldPctInDesc = /最大生命\s*(\d+(?:\.\d+)?)\s*%\s*护盾/.exec(desc);
    if (shieldPctInDesc) {
        const want = Number(shieldPctInDesc[1]) / 100;
        if (Math.abs(xl.shieldPct - want) > 1e-9) {
            problems.push(`技能说明写「最大生命 ${shieldPctInDesc[1]}% 护盾」，但 params.shieldPct=${xl.shieldPct} —— 说明与数值脱节`);
        }
    }
    const vampInDesc = /吸血[^。]*?总伤害的\s*(\d+(?:\.\d+)?)\s*%/.exec(desc);
    if (vampInDesc) {
        const want = Number(vampInDesc[1]) / 100;
        if (Math.abs(xl.vampPct - want) > 1e-9) {
            problems.push(`技能说明写「吸血 = 总伤害的 ${vampInDesc[1]}%」，但 params.vampPct=${xl.vampPct} —— 说明与数值脱节`);
        }
    }
    const dblInDesc = /生命低于\s*(\d+(?:\.\d+)?)\s*%.*?(\d+(?:\.\d+)?)\s*%.*?概率/.exec(desc);
    if (dblInDesc) {
        const wantHp = Number(dblInDesc[1]) / 100, wantProb = Number(dblInDesc[2]) / 100;
        if (Math.abs(xl.doublePunchHpPct - wantHp) > 1e-9) problems.push(`技能说明写「生命低于 ${dblInDesc[1]}%」，但 params.doublePunchHpPct=${xl.doublePunchHpPct} —— 说明与数值脱节`);
        if (Math.abs(xl.doublePunchProb - wantProb) > 1e-9) problems.push(`技能说明写「${dblInDesc[2]}% 概率」，但 params.doublePunchProb=${xl.doublePunchProb} —— 说明与数值脱节`);
    }
    return problems;
}
function tierOfRef(aim, pos) {
    const r1 = Math.ceil(aim / 3), c1 = aim - (r1 - 1) * 3;
    const r2 = Math.ceil(pos / 3), c2 = pos - (r2 - 1) * 3;
    const d = Math.abs(r1 - r2) + Math.abs(c1 - c2);
    return d <= 0 ? 'direct' : (d === 1 ? 'near' : 'far');
}
export function selftest() {
    const truth = loadTruth();
    const mod = locateModuleBySymbol();
    if (!mod) throw new Error('定位失败：modules/ 下找不到导出符号 resolveHanLiSaBurst');
    const settleBlock = extractSettlementBlock(mod.src);
    if (!settleBlock) throw new Error('抽取失败：代码声明锚点未命中');
    const uiSrc = read('../ui/720-hanlisa-aim.js');
    const good = checkConsistency({ truth, settleBlock, uiSrc, settleSrc: mod.src });
    if (good.problems.length !== 0) throw new Error('正常源码应为绿，实际：' + good.problems.join(' | '));
    const broken = settleBlock.replace('const d = Math.abs(r1 - r2) + Math.abs(c1 - c2);', 'const d = 99;');
    if (broken === settleBlock) throw new Error('活牙未生效：未找到 tierOf 距离公式');
    const bad = checkConsistency({ truth, settleBlock: broken, uiSrc, settleSrc: mod.src });
    if (bad.problems.length === 0) throw new Error('活牙失败：改坏 tierOf 公式后仍绿');
    console.log(`✅ 活牙自证通过：正常 0 问题；改坏 tierOf 距离后 ${bad.problems.length} 项红；定位模块 ${mod.rel}`);
    return 0;
}
function main() {
    console.log('=== 寒离飒·蓄意轰拳 数值口径对账（静态检查）===');
    let truth = null;
    try {
        truth = loadTruth();
    } catch (e) {
        console.error('✗ ' + (e && e.message || e));
        process.exit(1);
    }
    const settleMod = locateModuleBySymbol();
    if (!settleMod) {
        console.error('✗ 定位失败：modules/ 下找不到导出符号 resolveHanLiSaBurst');
        process.exit(1);
    }
    const settleSrc = settleMod.src;
    const uiSrc = read('../ui/720-hanlisa-aim.js');
    const settleBlock = extractSettlementBlock(settleSrc);
    const { problems, stats } = checkConsistency({ truth, settleBlock, uiSrc, settleSrc });
    if (!problems.length) {
        console.log(`✅ 三方一致：真值(content) ↔ 结算(结算模块) ↔ 引擎UI(UI 模块)；且与技能说明口径交叉验证通过`);
        console.log(`   九位九形 ${stats.shapes} 形 · 逐格伤害对账 ${stats.dmgCells} 格 · 全屏兜底 ${stats.fullCells} 格`);
        console.log(`   分档口径 tierDen=${stats.tierDen} · 8号特例除数=${stats.eightDen} · 字面量兜底 ${stats.settleFallbacks + stats.uiFallbacks} 处`);
        process.exit(0);
    }
    console.log(`\n✗ 发现 ${problems.length} 项口径漂移：`);
    for (const p of problems) console.log('  ✗ ' + p);
    process.exit(1);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    if (process.argv.includes('--selftest')) selftest();
    else main();
}
