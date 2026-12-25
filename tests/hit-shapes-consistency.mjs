// V1.4.0 | 2026-12-25 看板 #441：从「硬编码旧文件路径 + 注释文本尾锚」改为「按导出符号定位模块 + 代码声明尾锚」，修复 modules/319 拆出后抽取失败假红；补 --selftest 活牙；判据/阈值/基线零改。
// tests/hit-shapes-consistency.mjs — 寒离飒「蓄意轰拳」数值口径对账（静态检查，非运行时体检）
// V1.1.0 | 2026-10-25 第 134 轮：上游把 UI 模块 的九位九形**收口为唯一数据源**——删掉本地抄写的
//        —— 直接求值引擎侧真实源码里的分档/伤害函数，不复刻实现（规则不许复制产品旧实现）。
//   零触发守卫：真值/引擎源码任一读取失败、或对账格子数为 0 → 硬红（解析失效 = 空跑出绿，不许有）。
// V1.3.2 | 2026-12-07 第331轮：真值参考跟上 content 的 rowAtkRatio 分档化
//   （主代码 V3.5.14 把 rowAtkRatio 从标量拆成 {front,back}，结算侧/UI 侧都已分档，
//    本脚本真值侧还按标量 floor(atk*ratio) 算 → NaN 假红 9 条，且被公共件自证失败掩盖。
//    真值侧改按 isFront 取 front/back，与另两侧同口径；判据/阈值/基线/退码未动。）
// 用法：node tests/hit-shapes-consistency.mjs
export const VER = 'tests/hit-shapes-consistency.mjs V1.4.0';

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { auditAnchorSites, selfCheck as truthSelfCheck } from './_lib/static-truth-slice.mjs';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

// ---- 真值源：content/001-game-data.json ----
function loadTruth() {
    const raw = JSON.parse(read('../content/001-game-data.json'));
    const ch = raw?.characters?.['寒离飒'];
    const skill = ch?.skills?.['xuLi'];
    if (!skill || !skill.params) throw new Error('真值读取失败：content/001-game-data.json 里找不到 寒离飒.skills.xuLi.params');
    return { params: skill.params, desc: skill.desc || '' };
}

// ---- 从引擎源码里抽函数原文并求值（不复刻实现，用的是引擎本体） ----
// 抽 `function <name>(...) {...}` 完整原文；抽不到返回 null（调用方硬红）。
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

// ---- 从 结算模块 的结算块里抽「取格分档」原文并求值 ----
// 结算模块 的分档逻辑是一段内联块（tierOf + shapes/tierDen/eightDen + 按排 rowDen 组 cells），不是独立函数。
// 抽取策略：按锚点切出该块原文，包成函数体后求值——求值的是引擎源码本身，不是本检查复刻的版本。
// V1.3.0 | 2026-11-20 第32轮：引擎两次改口径（11-17 按列穿深 → 11-18 按排两档+半攻击力），
//   旧 flatMap 整行锚点已不存在。新结构 = tierOf 定义 + if(有形状)/else(按排) 两个 cells 赋值分支；
//   抽取范围 = 「tierOf 起点 → 真伤声明注释之前」，仍抽引擎源码本体求值，不复刻实现。
// 符号锚定：不再硬编码旧 modules/319 路径；按导出符号 resolveHanLiSaBurst 扫 modules/ 定位归属模块。
export function locateModuleBySymbol(pattern = /export\s+function\s+resolveHanLiSaBurst\s*\(/) {
    const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../modules');
    for (const f of readdirSync(dir).filter(n => n.endsWith('.js')).sort()) {
        const src = readFileSync(path.join(dir, f), 'utf8');
        if (pattern.test(src)) return { rel: 'modules/' + f, src };
    }
    return null;
}

// 按代码声明锚点抽取 tierOf→cells 结算块；尾锚从注释文本改为真实代码声明（不再怕注释被清）。
export function extractSettlementBlock(src) {
    const startAnchor = 'const tierOf = (a, p) => {';
    const endAnchor = 'const lines = [], hits = [], bounces = [];';
    const s = src.indexOf(startAnchor);
    const e = s < 0 ? -1 : src.indexOf(endAnchor, s);
    if (s < 0 || e < 0 || e <= s) return null;
    return src.slice(s, e);
}

// 结算块求值 → 返回 { cellsByAim, fullCells }：cellsByAim[aim] = [{pos,tier,den}]
// （整段当脚本在 vm 沙箱里跑，注入 xl/aim；跑的是引擎源码本体，不复刻实现）
function evalCells(blockSrc, xl, aim, enemies = [], hls = null) {
    // 第32轮：新结算块的全轰分支调用 getStat(hls,'atk') 并按 enemies 站位分档；
    //   注入固定的假输入，跑的仍是引擎源码本体（不是复刻实现）。getStat 返回固定攻击力，
    //   使两侧对账可复现；注入值经 HLS_ATK 常量固定，咬牙测试改它会红。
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

// ---- 引擎结算侧：全屏兜底 + 9 个瞄位，逐格取 (pos,tier,den) ----
// 固定敌人阵列：pos 1..9 全在，供全轰分支按排分档对账（与 UI 侧注入同一份，保证可比）。
export const FULL_ENEMIES = Object.freeze(
    Array.from({ length: 9 }, (_, i) => Object.freeze({ pos: i + 1, alive: true }))
);

function settlementCells(blockSrc, xl) {
    const byAim = {};
    for (let aim = 1; aim <= 9; aim++) byAim[aim] = evalCells(blockSrc, xl, aim, FULL_ENEMIES, null);
    byAim[0] = evalCells(blockSrc, xl, 0, FULL_ENEMIES, null); // 0 = 不瞄（引擎走按排两档）
    return byAim;
}

// ---- 引擎 UI 侧：求值 UI 模块 的 dmgMapFor + 取格表 ----
// V1.1.0 | 2026-10-25 第 134 轮：上游把 UI 模块 的九位九形**收口为唯一数据源**——
//   删除了本地抄写的 `const HIT_MAP = {...}`，改为 `function hitShapeOf(aim)` 直读
//   content 寒离飒.xuLi.hitShapes（与 结算模块 同一张表，0/未指定 = UI 侧全屏兜底）。
//   这是正确的收口（两份数据要同步维护，改一处另一处不跟就会错位），但本检查的抽取器
//   只认 `const HIT_MAP` ⇒ 抽取返回 null ⇒ 报「抽取或求值失败」并退出码 1。
//   ★ 这个红是**自检失效**，不是发现了数值漂移：它根本没做比对。更坏的是它一旦长期红着，
//     以后真出现数值漂移也看不出来（红得没有信息量）⇒ 等于 UI 模块 侧口径**彻底失去监控**。
//     这正是第 128 轮立的通规「自检自身也会腐烂」的又一实例，且成因与第 133 轮的牙口腐烂同源：
//     主代码/上游把被监控对象换了写法，而监控口径没跟。
//   修法（收紧，不是放宽）：按新写法求值引擎本体的 hitShapeOf（注入 content 真值，不复刻实现），
//   并新增断言④「UI 侧不得再抄一份取格表」——收口了就要守住，不许又分叉回去。
export function extractHitMap(src) {
    const m = /const\s+HIT_MAP\s*=\s*\{([\s\S]*?)\n\};/.exec(src);
    if (!m) return null;
    try {
        // eslint-disable-next-line no-new-func
        return new Function('return {' + m[1] + '};')();
    } catch (e) {
        return null;
    }
}

// 新版取格：求值 UI 模块 的 hitShapeOf 本体，逐瞄位（含 0）还原成取格表。
// hitShapeOf 内部调 getSkillParams('寒离飒', 'xuLi') —— 注入 content 真值，跑的是引擎源码而非复刻。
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
            // 第32轮：dmgMapFor 新签名 (aim, N, xl, enemies, hls)，全轰分支还依赖 getStat(hls,'atk')。
            //   注入与结算侧同口径的固定攻击力与敌人阵列，保证两侧可比（都跑引擎源码本体）。
            const HLS_ATK = 20;
            const getStat = (u, field) => (field === 'atk' ? HLS_ATK : 0);
            const fn = new Function('hitShapeOf', 'tierOf', 'getStat', 'return (' + fnSrc + ');');
            const uiFn = (aim, N, config) => fn(shaped.shapeFn, tierFn, getStat)(aim, N, config, FULL_ENEMIES, {});
            return { dmgMapFor: uiFn, hitMap: shaped.hitMap };
        }
        // 旧口径回退（仍认 const HIT_MAP）：仅为兼容历史写法，正常路径不该走这里
        const hitMap = extractHitMap(src);
        if (!hitMap) return null;
        const fn = new Function('HIT_MAP', 'tierOf', 'return (' + fnSrc + ');');
        return { dmgMapFor: fn(hitMap, tierFn), hitMap };
    } catch (e) {
        return null;
    }
}

// ---- 兜底扫描：xuLi 字段的字面量兜底 ----
// V1.2.0 | 夜间第 146 轮：手写名单 ⟶ 由真值 params 的标量字段推导。
const FALLBACK_PATTERNS = [
    /xl\.tierDen\s*\|\|\s*\{/,
    /xl\.eightDen\s*\?\?/,
    /xl\.fullDen\s*\|\|\s*\{/,
    /xl\.shieldPct\s*\?\?/,
    /xl\.vampDiv\s*\?\?/,
    /xl\.hitShapes\s*\|\|\s*\{\s*\}/
];

// 由 content 真值的 xuLi.params 推导标量字段名，逐个生成 `xl.<字段> ??|<| 字面量` 的兜底正则。
// ★ 为什么必须推导而不是继续手写名单：手写名单本身就是第二份「引擎参数快照」，它会腐烂 ——
//   本轮实测它已漏管 doublePunchHpPct / doublePunchProb 两条；将来谁再给 xuLi 加一个标量参数，
//   同款 `?? 默认值` 又会静默落在管辖之外。
// ★ 刻意排除 `!xl.X ||` 形态：那是「存在性校验」（缺参数就早退），不是「给默认值」，属被容许写法。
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

// ---- 主检查 ----
export function checkConsistency({ truth, settleBlock, uiSrc, settleSrc }) {
    const problems = [];
    const stats = {};

    // 零触发守卫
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
    // 第331轮：rowAtkRatio 已分档化，标量形态（旧口径）也要能报清楚，不许静默 NaN
    if (xl.rowAtkRatio != null && (typeof xl.rowAtkRatio !== 'object'
        || !Number.isFinite(xl.rowAtkRatio.front) || !Number.isFinite(xl.rowAtkRatio.back))) {
        problems.push('真值 xuLi.params.rowAtkRatio 应为 {front,back} 分档对象（主代码 V3.5.14 口径）');
    }
    if (problems.length) return { problems, stats };

    // ---- ① 引擎结算侧求值 ----
    let cellsByAim;
    try {
        cellsByAim = settlementCells(settleBlock, xl);
    } catch (e) {
        problems.push('结算模块 结算块求值抛错：' + (e && e.message || e));
        return { problems, stats };
    }
    // ---- 检查⑥：取格表唯一数据源收口（V1.1.0 | 第 134 轮新增）----
    // 上游已把九位九形收口为 content 唯一数据源：UI 模块 删掉本地抄写的 HIT_MAP，改 hitShapeOf 直读 content。
    // 收口是对的，但**收口了就得守住**，两条：
    //   ① 不得又抄一份本地表 —— 两份数据要同步维护，改一处另一处不跟就会错位，且错位时 UI 显示
    //      与引擎结算脱钩还不报错（与 132 预览页整份参数快照过期是同一类事故）。
    //   ② hitShapeOf 必须在位 —— 抽不到说明本检查的 UI 侧已经降级/失效，此时不许靠旧口径静默出绿
    //      （第 128 轮通规：自检自身也会腐烂，失效必须喊出来而不是悄悄降级）。
    // ★ 位置必须在**零触发守卫区**（UI 侧求值之前、提前 return 之前）：本项正是「自检还有效吗」的
    //   断言，若放到求值之后，抽取一失败就提前 return，它永远执行不到 ⇒ 变成永远绿的死断言。
    //   （第 134 轮验牙 2 实测抓出：改名 hitShapeOf 后只报「抽取失败」而不报本条，正是被提前 return
    //    短路了。第 133 轮立的通规「新增断言必须先问它有可能报吗」在此第二次应验，且是同一类坑。）
    if (/const\s+HIT_MAP\s*=\s*\{/.test(uiSrc)) {
        problems.push('UI 模块 又抄了一份本地取格表 const HIT_MAP = {...} —— 取格表唯一数据源是 content 寒离飒.xuLi.hitShapes，本地第二份迟早与引擎错位，收口成果不许回退');
    }
    if (!extractFunctionSource(uiSrc, 'hitShapeOf')) {
        problems.push('UI 模块 找不到 hitShapeOf（取格表已改为从 content 唯一数据源读取）—— UI 侧抽取已降级或失效，不许静默出绿');
    }

    // ---- ② 引擎 UI 侧求值 ----
    const ui = evalDmgMapFor(uiSrc, xl);
    if (!ui) {
        problems.push('UI 模块 的 取格表 / tierOf / dmgMapFor 抽取或求值失败');
        return { problems, stats };
    }

    // ---- 检查①：九位九形形状对账（真值 content ↔ 引擎结算 结算模块）----
    // 注：UI 侧旧对照的 HIT_MAP 已在 713d0ddb 移除——UI 模块 现直接读 content 真值(hitShapeOf)，
    // 与真值同源、结构上不可能脱节，故不再单独比对 UI 侧（避免真值自己比自己）；UI 的伤害口径由检查②覆盖。
    const shapeMismatch = [];
    for (let aim = 1; aim <= 9; aim++) {
        const truthCells = [...(shapes[String(aim)] || [])].map(Number).sort((a, b) => a - b);
        const settleCells = (cellsByAim[aim] || []).map(c => c.pos).sort((a, b) => a - b);
        const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
        if (!eq(truthCells, settleCells)) shapeMismatch.push(`瞄${aim}：结算侧取格 {${settleCells}} ≠ 真值 {${truthCells}}`);
    }
    problems.push(...shapeMismatch);

    // ---- 检查②：逐格伤害对账（同一 N，三方必须一致） ----
    const N = 90;
    const dmgMismatch = [];
    let compared = 0;
    for (let aim = 1; aim <= 9; aim++) {
        // 结算侧：dmg = floor(N / den)
        const settleMap = {};
        for (const c of (cellsByAim[aim] || [])) settleMap[c.pos] = Math.floor(N / c.den);
        // UI 侧：dmgMapFor
        const uiMap = ui.dmgMapFor(aim, N, xl);
        // 真值参考：按真值 tierDen/eightDen 独立算一次（只作对照基准，不参与实现）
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

    // ---- 检查③：全轰（不瞄）对账 ----
    // V1.3.0 | 2026-11-20 第32轮：口径已改「按排两档 + 一半攻击力」（老板 11-18 拍板，engine/UI/desc 三方同口径）。
    //   结算侧 cells 带 den 与 atkAdd(=floor(atk × xl.rowAtkRatio))；UI 侧 dmgMapFor 已含 atkAdd；
    //   真值参考独立按 content.rowDen.front/back + content.rowAtkRatio 与同一固定攻击力算，不复用被测对象的结果。
    //   V1.3.1 | 2026-11-20 第33轮复核：老板把全轰加成 50%→30% 并新增 rowAtkRatio 参数，
    //          旧版写死 /2 会让"UI 漏跟参数"的真缺陷被 9 条假红淹没，故真值侧改读 content 参数。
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
        // 第331轮：真值按分档独立算，与结算侧 c.atkAdd / UI 侧 dmgMapFor 同口径
        const atkAdd = atkAddOf(isFront);
        const r = Math.floor(N / (isFront ? xl.rowDen.front : xl.rowDen.back)) + atkAdd;
        if (s !== r || u !== r) problems.push(`全轰 位${c.pos}（N=${N}）：结算侧 ${s} / UI 侧 ${u} / 真值参考 ${r} 不一致`);
    }
    if (fullCompared === 0) problems.push('全轰对账 0 格 —— 结算块没产出 cells，检查未真正执行（不许空跑出绿）');

    // ---- 检查④：兜底扫描 ----
    // 名单（嵌套对象项）+ 由真值标量字段推导的兜底（V1.2.0 新增，见 derivedFallbackPatterns）
    const derivedFallbacks = derivedFallbackPatterns(truth.params);
    const settleFallbacks = scanFallbacks(settleSrc, derivedFallbacks);
    const uiFallbacks = scanFallbacks(uiSrc, derivedFallbacks);
    if (settleFallbacks.length) problems.push(`结算模块 仍有字面量兜底：${settleFallbacks.join('、')} —— 缺参数应报错，不该静默按旧口径算`);
    if (uiFallbacks.length) problems.push(`UI 模块 仍有字面量兜底：${uiFallbacks.join('、')} —— 缺参数应报错，不该静默按旧口径算`);

    // ---- 检查⑦（V1.2.0 新增）：抽取锚点的取样面口径审计 ----
    // 本检查的全部证据都是"在源文件里正则抠锚点"得来的：HIT_MAP / hitShapeOf / dmgMapFor /
    // tierOf / 结算块锚点 / 兜底 pattern。这些锚点一旦**只活在注释里**，上述所有结论就成了
    // "照着注释比对"，而报告仍然按同一套数字输出 —— 与第 144/145 轮那条病同源，只是载体从
    // "文本切片"换成了"锚点"。本项把这批锚点做一次三视图体检（详见 _lib 的 auditAnchorSites）。
    problems.push(...auditExtractionAnchors(settleSrc, uiSrc));

    // ---- 公共件自证：一处坏、多处喊（第 145 轮给受体的第三条接口）----
    for (const bad of truthSelfCheck()) problems.push('静态真值口径公共件自证：' + bad);

    // ---- 检查⑤：desc 口径交叉验证（独立的第二真值基准）----
    // desc 是给玩家看的技能说明，它写死了各档倍率（"该格吃基数 0.8 倍、相邻格 1/4、更远格 1/6"、
    // "瞄 8 号位特例：8 号吃 0.4 倍"、"全屏：1/2/3 号位各 1/3、4/5/6 各 1/4、7/8/9 各 1/5"、
    // "获最大生命 50% 护盾"、"吸血 = 总伤害的 1/3"、"生命低于 40% 时 50% 概率"）。
    // 三方对账只能抓「某一方脱离 content 单独变」；本项抓「content 自身被改歪却没同步 desc」——
    // 因为 desc 与 params 是两处独立书写，改一处不改另一处本身就是 bug。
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

// ---- 检查⑦：抽取锚点的取样面口径审计 ----
// 三视图：raw（原样源码）/ line（codeMask 屏纯注释行）/ strip（stripComments 精细剔注释）。
//   raw 比 strip 多的那部分 = 只活在注释里的"伪写法"。今天为 0 ⇒ 现有结论全部站得住；
//   哪天变非 0，说明有人在注释里留了同款的旧写法（例如注释掉的 HIT_MAP），本检查会先喊。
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

// ---- desc 口径交叉验证：desc 文字里写死的倍率/比例 ↔ params 数值 ----
// 从 desc 里抠出「X 倍」「1/Y」形式的数字，与 params 换算出的倍率逐条对账。
export function checkDescCrossTruth(desc, xl) {
    const problems = [];
    if (!desc) return ['技能说明（desc）为空 —— 无法做口径交叉验证（检查空跑=假绿）'];

    // desc 里的倍率是固定表述，泛泛地抓「A/Z」会把「1/2/3 号位」「7/8/9」这类格位列表误当倍率。
    // 故按**已知措辞**精确抠：谁吃多少倍 / 哪几档各多少 / 8 号特例 / 全屏各档。
    const foundFrac = [];
    const push = (a, b) => foundFrac.push([Number(a), Number(b)]);
    // ① 「该格吃基数 X 倍」「相邻格 A/B」「更远格 A/B」
    let m;
    const directRe = /该格吃基数\s*([\d.]+)\s*倍/;
    // direct 是除数（tierDen.direct=0.7143），desc 写的是倍率（1.4 倍 = 1/0.7143）；
    //   故 foundFrac 直接存 desc 的倍率 1.4，expected 侧存 1/tierDen.direct，两边同口径。
    //   旧版把这里存成 1/1.4=0.714 却拿 1/0.7143=1.4 去比，是一条被抽取失败短路掩盖的恒假红。
    if ((m = directRe.exec(desc))) foundFrac.push([m[1], '1']);
    // 相邻/更远：A/B 或 X 倍
    const adjRe = /相邻格\s*(\d+)\s*\/\s*(\d+)\s*(?:、|$|，|,)/;
    if ((m = adjRe.exec(desc))) push(m[1], m[2]);
    const farRe = /更远格\s*(\d+)\s*\/\s*(\d+)/;
    if ((m = farRe.exec(desc))) push(m[1], m[2]);
    // ② 全轰按排两档（11-18 新口径）：「第一排承受 1/4 + …攻击力，第二排及以后承受 1/5 + …」
    const rowFrontRe = /第一排承受\s*1\s*\/\s*(\d+)/;
    if ((m = rowFrontRe.exec(desc))) push(1, m[1]);
    const rowBackRe = /第二排及以后承受\s*1\s*\/\s*(\d+)/;
    if ((m = rowBackRe.exec(desc))) push(1, m[1]);
    // ③ 「8 号吃 0.4 倍」
    const eightRe = /8\s*号吃\s*([\d.]+)\s*倍/;
    if ((m = eightRe.exec(desc))) foundFrac.push(['1', String(1 / Number(m[1]))]);

    // 期望集合：直击/相邻/更远/8号特例 + 全轰按排 front/back（不再有 fullDen.row123/456/789）
    const expected = [
        { key: 'tierDen.direct(倍)', ratio: 1 / xl.tierDen.direct },
        { key: 'tierDen.near', ratio: 1 / xl.tierDen.near },
        { key: 'tierDen.far', ratio: 1 / xl.tierDen.far },
        { key: 'eightDen', ratio: 1 / xl.eightDen },
        { key: 'rowDen.front', ratio: 1 / xl.rowDen.front },
        { key: 'rowDen.back', ratio: 1 / xl.rowDen.back }
    ];
    // desc 里出现的每条倍率都该能在期望集合里找到同值（允许 1/4 同时匹配 near 与 row456）
    for (const [a, z] of foundFrac) {
        const ratio = Number(a) / Number(z);
        const hit = expected.some(e => e.ratio > 0 && Math.abs(e.ratio - ratio) / e.ratio < 0.005); // 除数 content 只存 4 位小数(0.7143)，倒数有 ~0.003% 误差；0.5% 相对容差足够严，真脱节(如 8% vs 80%)差一个数量级必红
        if (!hit) problems.push(`技能说明里的「${a}/${z}」与 params 算出的任何档位倍率都对不上（${expected.map(e => e.key + '=' + e.ratio.toFixed(4)).join('、')}）——说明与数值脱节`);
    }
    // 期望集合里每一条都该在 desc 里出现过（否则说明漏写了某档）
    for (const e of expected) {
        const inDesc = foundFrac.some(([a, z]) => e.ratio > 0 && Math.abs(Number(a) / Number(z) - e.ratio) / e.ratio < 0.005);
        if (!inDesc) problems.push(`params 的 ${e.key}（= ${e.ratio.toFixed(4)} 倍）在技能说明里找不到对应写法——数值改了但说明没同步`);
    }

    // 护盾比例：desc 写「获最大生命 50% 护盾」
    const shieldPctInDesc = /最大生命\s*(\d+(?:\.\d+)?)\s*%\s*护盾/.exec(desc);
    if (shieldPctInDesc) {
        const want = Number(shieldPctInDesc[1]) / 100;
        if (Math.abs(xl.shieldPct - want) > 1e-9) {
            problems.push(`技能说明写「最大生命 ${shieldPctInDesc[1]}% 护盾」，但 params.shieldPct=${xl.shieldPct} —— 说明与数值脱节`);
        }
    }
    // 吸血比例（11-18 新口径）：desc 写「吸血 = 总伤害的 8%」，真值字段 vampPct=0.08
    const vampInDesc = /吸血[^。]*?总伤害的\s*(\d+(?:\.\d+)?)\s*%/.exec(desc);
    if (vampInDesc) {
        const want = Number(vampInDesc[1]) / 100;
        if (Math.abs(xl.vampPct - want) > 1e-9) {
            problems.push(`技能说明写「吸血 = 总伤害的 ${vampInDesc[1]}%」，但 params.vampPct=${xl.vampPct} —— 说明与数值脱节`);
        }
    }
    // 注意：desc「转化总伤害的 8% 为最大生命」不对应 bucketConvert —— 后者是「承伤入桶系数 0.8」
    //   （modules/319 L189/203，2026-11-18 老板拍板普通桶转化 80%），是两个不同机制、不可对账。
    //   曾把它错配成 bucketConvert 会凭空造出「8% vs 80%」十倍差假红；此处刻意不比对，避免编造对应关系。
    // 双拳阈值与概率：desc 写「生命低于 40% 时 50% 概率追加一拳」
    const dblInDesc = /生命低于\s*(\d+(?:\.\d+)?)\s*%.*?(\d+(?:\.\d+)?)\s*%.*?概率/.exec(desc);
    if (dblInDesc) {
        const wantHp = Number(dblInDesc[1]) / 100, wantProb = Number(dblInDesc[2]) / 100;
        if (Math.abs(xl.doublePunchHpPct - wantHp) > 1e-9) problems.push(`技能说明写「生命低于 ${dblInDesc[1]}%」，但 params.doublePunchHpPct=${xl.doublePunchHpPct} —— 说明与数值脱节`);
        if (Math.abs(xl.doublePunchProb - wantProb) > 1e-9) problems.push(`技能说明写「${dblInDesc[2]}% 概率」，但 params.doublePunchProb=${xl.doublePunchProb} —— 说明与数值脱节`);
    }
    return problems;
}

// 真值参考用的分档（与引擎同口径：3×3 网格曼哈顿距离）
function tierOfRef(aim, pos) {
    const r1 = Math.ceil(aim / 3), c1 = aim - (r1 - 1) * 3;
    const r2 = Math.ceil(pos / 3), c2 = pos - (r2 - 1) * 3;
    const d = Math.abs(r1 - r2) + Math.abs(c1 - c2);
    return d <= 0 ? 'direct' : (d === 1 ? 'near' : 'far');
}

// ---- 活牙自证：正常源码必须绿；把结算侧 tierOf 改坏必须红（证明对账不是空跑）----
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

// ---- 组装 ----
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
