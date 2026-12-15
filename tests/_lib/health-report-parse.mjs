// tests/_lib/health-report-parse.mjs | V1.4.0 | 2026-12-15（看板 #187）：加 parseParamDrift——把 param-read-guard 主判据
//   输出的 14 项真漂移（`  ✗ [类别] 键 字段「X」`）解析成结构化清单，供一键报告单列呈现。
//   该项挂在 run-all 的是 --selftest，主判据明细不进 run-all 输出，故由 one-click 单独 spawn 主判据喂本函数。
//   只解析、不改判据/退码/分母/tools/8025。自证 17→20 条。
// tests/_lib/health-report-parse.mjs | V1.3.0 | 2026-12-04（第95轮 #140）：加 extractObserveFails——把 run-all 末尾「观察项 N 项退出非0」汇总段翻成结构化数据，供一键报告单列呈现（此前观察项被剔出红卡后彻底隐身）。两种跑法都认：汇总段（顺序/并发同格式）为主、结果行后的 ❌/▶ 行兜底；自证 11→17 条加 6 牙。只解析不改判据/退码。
// tests/_lib/health-report-parse.mjs | V1.2.0 | 2026-12-04（第94轮 #137续）：extractRedLines 只扫结果行前的 CHECKS 段——OBSERVES 观察项的 ❌ 行不再混进红卡（否则「通过数/红数」口径打架）；自证 8→11 条加 3 牙。
// health-report-parse.mjs V1.0.0 | 2026-11-18 第28轮
// 一键体检报告的纯解析函数（无副作用，可离线自证）。
// 背景：#40 把"真实 bug 候选"从 run-all 输出里抓出来给用户看，但解析一直没端到端验证成功
//   （全套 28 项太重、机器并发负载高）。把解析抽成纯函数后，喂真实输出样本即可 --selftest，
//   不再依赖跑全套——解析器哑了当场知道。
// 解析对象：run-all 汇总表的 key line（pickKeyLine 剥过前缀），形如
// ★ V1.1.0 | 2026-12-02 第86轮 #129：加第8条牙「真实格式不得误报」——
//   coverage-report 现输出 `pass/fail/skip  规则名 ❌`，❌ 是「触发率0」不是「判失败」；
//   本解析器对现网格式零产出是**设计退役**，不是坏了；上面那条样本属历史格式。
//   同时新建 health-report-parse-selftest.mjs 把本自证接进 run-all（此前零调用=孤儿假绿）。
//   `覆盖率/空转红线  99317ms  exit=1  156  100.0% 70/86/0  ❌ 伤害印数与血条实落同源`

// 从 run-all 完整输出抓 CHECKS 汇总表红行，剥掉 "  ❌ " 前缀。
// ★ V1.2.0 | 2026-12-04 第94轮 #137续：只取「结果：」行**之前**的部分。
//   根因：run-all 的 CHECKS 汇总表红行(  ❌ name)与 OBSERVES 观察项失败行(  ❌ exit=N name)都是 `^  ❌` 开头，
//   旧版全量扫把"不计退码、供人工研判"的观察项也当 CHECKS 红塞进报告 → 大标题出现「13/28通过·17项红」自相矛盾。
//   结构：结果行在 CHECKS 汇总表之后、OBSERVES 段之前（run-all.mjs 打印顺序）。异常无结果行时回退全量，不丢红项。
// V1.1.0 | 2026-12-02 第86轮 #129：真实格式(❌在规则名后=触发率0)不得误报为 bug 候选。
// V1.0.0 | 2026-11-21 第36轮：补 VER 常量与版本日志行（原文件无 VER，ver-drift 断言⑩判为无版本孤儿）。
export const VER = 'tests/_lib/health-report-parse.mjs V1.4.0';

export function extractRedLines(output) {
    const all = String(output || '').split(/\r?\n/);
    const ri = all.findIndex(l => /^结果：/.test(l));
    // 有结果行→只扫它之前的 CHECKS 段；没有→回退全量（异常退出也要保住红项）
    const scope = ri >= 0 ? all.slice(0, ri) : all;
    return scope.filter(l => /^  ❌/.test(l)).map(l => l.replace(/^  ❌\s*/, ''));
}

// #140：抓 OBSERVES 观察项里退出非 0 的项，供一键报告单列呈现（供人工研判、不计退码）。
//   根因：#139 把观察项 ❌ 从 CHECKS 红卡剔出去是对的（口径不能混），但剔完报告一个字都不提，
//   第94轮实跑 18 项观察项失败用户全看不到——等于"修了混淆，丢了可见"。
//   两条取证路径：① run-all 末尾汇总段「⚠ 观察项 N 项 ... · name  exit=N  key」——顺序/并发同格式，最稳；
//   ② 汇总段缺失时（脚本中途崩/老版本 run-all）扫结果行后的单项行：
//      顺序 = `  ❌ exit=1 name  241ms  key`；并发 = `▶ name ... ❌ exit=1 (241ms)  key`。
//   ★ 只解析、不改 CHECKS 分母与退码口径；名字去重防汇总段+单项行双算。
export function extractObserveFails(output) {
    const all = String(output || '').split(/\r?\n/);
    const out = [];
    const seen = new Set();
    const add = (name, code, key, hard) => {
        const n = String(name || '').trim();
        if (!n || seen.has(n)) return;
        seen.add(n);
        out.push({ name: n, code: Number(code) || 0, key: String(key || '').trim(), hard: !!hard });
    };
    const si = all.findIndex(l => /^⚠ 观察项 \d+ 项退出非 0/.test(l));
    if (si >= 0) {
        for (const l of all.slice(si + 1)) {
            if (!/^   · /.test(l)) { if (String(l).trim()) break; continue; }
            const body = l.replace(/^   ·\s*/, '');
            const hard = body.startsWith('[确定型守门');
            const m = body.replace(/^\[确定型守门[^\]]*\]\s*/, '')
                .match(/^(.+?)\s{2,}exit=(\d+)\s{2,}(.*)$/);
            if (m) add(m[1], m[2], m[3], hard);
        }
    }
    if (out.length) return out;
    const ri = all.findIndex(l => /^结果：/.test(l));
    for (const l of (ri >= 0 ? all.slice(ri + 1) : [])) {
        let m = String(l).match(/^  ❌ exit=(\d+)\s+(.+?)\s{2,}\d+ms\s{2,}(.*)$/);
        if (m) { add(m[2], m[1], m[3], false); continue; }
        m = String(l).match(/^▶ (.+?) \.\.\. ❌ exit=(\d+) \(\d+ms\)\s{2,}(.*)$/);
        if (m) add(m[1], m[2], m[3], false);
    }
    return out;
}

// 从红行里抓 coverage 的 "pass/fail/skip ❌ 规则名"，只留 fail>0（真实 bug 候选）
export function parseBugCandidates(redLines) {
    const out = [];
    for (const line of (redLines || [])) {
        const m = String(line).match(/(\d+)\/(\d+)\/(\d+)\s+❌\s+(.+)$/);
        if (!m) continue;
        const [, pass, fail, skip, name] = m;
        if (Number(fail) > 0) out.push({ name: name.trim(), pass: +pass, fail: +fail, skip: +skip });
    }
    return out;
}

// #187：解析 param-read-guard 主判据 stdout 的漂移明细。
//   真实行：`  ✗ [表陈旧（源码已不读该字段）] huiChunShu 字段「lowHpThreshold」`
//   也有整键行：`  ✗ [表陈旧（源码已不读该技能键）] eagleEye`（无「字段」段）。
//   只认 `✗ [类别] 键` 行；汇总行（=== / 登记表：/ ✗ 共 N 项漂移）不收，避免重复计数。
export function parseParamDrift(output) {
    const out = [];
    const seen = new Set();
    for (const line of String(output || '').split(/\r?\n/)) {
        const m = String(line).match(/^\s*✗\s*\[([^\]]+)\]\s+([A-Za-z_$][\w$]*)(?:\s+字段「([^」]+)」)?/);
        if (!m) continue;
        const [, kind, key, field] = m;
        const id = kind + '|' + key + '|' + (field || '');
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({ kind: kind.trim(), key, field: field || null });
    }
    return out;
}

export function selftestHealthReportParse() {
    const fails = [];
    const eq = (a, b, label) => {
        if (JSON.stringify(a) !== JSON.stringify(b)) fails.push(label + '：得 ' + JSON.stringify(a) + ' 期望 ' + JSON.stringify(b));
    };
    // 真实样本（第27轮从一键报告 raw 字段抓到的原文）
    const sample = [
        '✅ 全绿项                  12ms',
        '  ✅ 静态快检                846ms',
        '  ❌ 覆盖率/空转红线       99317ms  exit=1  156  100.0% 70/86/0         ❌ 伤害印数与血条实落同源',
        '  ❌ 规则回放             1730ms  exit=1  规则回放自检：156 场',
        '  ❌ 胜负基线闸门         6418ms  exit=1  RESULT: 基线回归 10/24 场',
    ].join('\n');
    const reds = extractRedLines(sample);
    eq(reds.length, 3, '① 红行数（✅不计、❌计）');
    if (reds.some(l => l.startsWith('❌ '))) fails.push('② 红行前缀未剥干净');
    const bugs = parseBugCandidates(reds);
    eq(bugs.length, 1, '③ bug候选数（只有 coverage 那行符合）');
    eq(bugs[0], { name: '伤害印数与血条实落同源', pass: 70, fail: 86, skip: 0 }, '④ 解析字段值');
    // 负路径：没有 coverage 行时不误报候选
    eq(parseBugCandidates(['规则回放 exit=1 规则回放自检：156 场', '胜负基线 exit=1 基线回归']), [], '⑤ 无coverage行应空');
    // 负路径：fail=0 不算 bug 候选
    eq(parseBugCandidates(['名 156 100.0% 70/0/86         ❌ 某规则']), [], '⑥ fail=0应过滤');
    // 边界：空输入 / null
    eq(parseBugCandidates(null), [], '⑦ null输入');
    // 第86轮 #129 实跑取证：coverage-report 现在输出的是 `pass/fail/skip  规则名 ❌`，
    //   ❌ 语义已变成「触发率0=全程没跑到」，跟「规则判失败」不是一回事。
    //   这种行绝不能当成 bug 候选——否则「没跑到」会被误报成「有 bug」，比不报还糟。
    eq(parseBugCandidates(['名 156 100.0% 70/86/0        伤害印数与血条实落同源 ❌']), [], '⑧ 真实格式(❌在名后=未触发)不得误报');
    // 第94轮 #137续：OBSERVES 观察项失败行也是 `  ❌ exit=N name`，但它在「结果：」行之后、不计退码，
    //   绝不能混进 CHECKS 红卡（否则大标题「通过数/红数」口径打架）。只扫结果行之前的段。
    const withObs = [
        '  ❌ 规则回放              1730ms  exit=1  规则回放自检：156 场',
        '结果：13/28 通过，耗时 22.1s，X 15 项红（见上方对应行）',
        '观察项（取证类探针，结果供人工研判、不计退码）：',
        '  ❌ exit=1 清单新鲜度自检      241ms  · 指纹过期',
        '  ❌ exit=3 变异树新鲜度绊线     275ms  RESULT: TRIP',
    ].join('\n');
    const scoped = extractRedLines(withObs);
    eq(scoped.length, 1, '⑨ 结果行后的观察项❌不得混入CHECKS红行');
    // 只认观察项的名字特征，不能用 exit=N——CHECKS 真红行也带 exit=1，那样会冤枉真红。
    if (scoped.some(l => /清单新鲜度|变异树/.test(l))) fails.push('⑩ 观察项混入红卡');
    eq(extractRedLines('  ❌ 规则回放  exit=1\n  ❌ 胜负基线  exit=1').length, 2, '⑪ 无结果行时回退全量不丢红项');
    // 第95轮 #140：观察项解析——汇总段为主、两种单项行兜底，且不把 CHECKS 红行当观察项。
    const summary = [
        '结果：13/28 通过，耗时 22.1s，X 15 项红（见上方对应行）',
        '⚠ 观察项 2 项退出非 0（按现行 OBSERVES 口径不计退码，待人工研判）：',
        '   · [确定型守门·建议升 CHECKS 开红] 清单新鲜度自检  exit=1  RESULT: 指纹过期',
        '   · 变异树新鲜度绊线  exit=3  RESULT: TRIP',
    ].join('\n');
    const obs1 = extractObserveFails(summary);
    eq(obs1.length, 2, '⑫ 汇总段观察项数');
    eq(obs1[0], { name: '清单新鲜度自检', code: 1, key: 'RESULT: 指纹过期', hard: true }, '⑬ 汇总段字段/hard标记');
    eq(obs1[1].code, 3, '⑭ 汇总段退码3不丢');
    const seq = [
        '结果：13/28 通过',
        '观察项（取证类探针，结果供人工研判、不计退码）：',
        '  ❌ exit=1 清单新鲜度自检      241ms  · 指纹过期',
        '  🔎 变异树新鲜度绊线           33ms  · OK',
    ].join('\n');
    eq(extractObserveFails(seq), [{ name: '清单新鲜度自检', code: 1, key: '· 指纹过期', hard: false }], '⑮ 顺序模式单项行兜底');
    const par = [
        '结果：13/28 通过',
        '▶ 清单新鲜度自检 ... ❌ exit=1 (241ms)  RESULT: 指纹过期',
        '▶ 变异树新鲜度绊线 ... 🔎 (33ms)  OK',
    ].join('\n');
    eq(extractObserveFails(par), [{ name: '清单新鲜度自检', code: 1, key: 'RESULT: 指纹过期', hard: false }], '⑯ 并发模式▶行兜底');
    const mixed = [
        '  ❌ 规则回放  1730ms  exit=1  规则回放自检',
        '结果：13/28 通过',
        '⚠ 观察项 1 项退出非 0（按现行 OBSERVES 口径不计退码，待人工研判）：',
        '   · 清单新鲜度自检  exit=1  RESULT: 指纹过期',
        '   · 清单新鲜度自检  exit=1  RESULT: 重复别算',
    ].join('\n');
    eq(extractObserveFails(mixed), [{ name: '清单新鲜度自检', code: 1, key: 'RESULT: 指纹过期', hard: false }], '⑰ CHECKS红行不混入+同名去重');
    // #187：漂移清单解析——字段行/整键行/汇总行不收/去重
    const driftSample = [
        '=== skills.params 引擎真读字段 · 漂移守卫 ===',
        '  ✗ [表陈旧（源码已不读该技能键）] eagleEye',
        '  ✗ [表遗漏（源码读了，表未登记）] redBlood 字段「swapHealPct」',
        '  ✗ [表陈旧（源码已不读该字段）] huiChunShu 字段「lowHpThreshold」',
        '  ✗ 共 3 项漂移 —— ENGINE_READ 表已过时',
        '✅ 表与源码双向一致（引擎读取无漂移）',
    ].join('\n');
    const drift = parseParamDrift(driftSample);
    eq(drift.length, 3, '⑱ 漂移3条(整键+2字段)，汇总行/一致行不收');
    eq(drift[0], { kind: '表陈旧（源码已不读该技能键）', key: 'eagleEye', field: null }, '⑲ 整键行字段=null');
    eq(drift[1].field, 'swapHealPct', '⑳ 字段行解析字段值');
    if (fails.length) {
        console.error('❌ 体检报告解析自证失败：\n  ' + fails.join('\n  '));
        return false;
    }
    console.log('✅ 体检报告解析自证 20/20（红行提取/前缀剥离/bug候选/字段值/负路径/边界/真实格式不误报/观察项不混入/无结果行回退/观察项汇总段+两跑法兜底+去重）');
    return true;
}
