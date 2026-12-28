export const VER = 'tests/_lib/health-report-parse.mjs V1.4.0';
export function extractRedLines(output) {
    const all = String(output || '').split(/\r?\n/);
    const ri = all.findIndex(l => /^结果：/.test(l));
    const scope = ri >= 0 ? all.slice(0, ri) : all;
    return scope.filter(l => /^  ❌/.test(l)).map(l => l.replace(/^  ❌\s*/, ''));
}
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
    eq(parseBugCandidates(['规则回放 exit=1 规则回放自检：156 场', '胜负基线 exit=1 基线回归']), [], '⑤ 无coverage行应空');
    eq(parseBugCandidates(['名 156 100.0% 70/0/86         ❌ 某规则']), [], '⑥ fail=0应过滤');
    eq(parseBugCandidates(null), [], '⑦ null输入');
    eq(parseBugCandidates(['名 156 100.0% 70/86/0        伤害印数与血条实落同源 ❌']), [], '⑧ 真实格式(❌在名后=未触发)不得误报');
    const withObs = [
        '  ❌ 规则回放              1730ms  exit=1  规则回放自检：156 场',
        '结果：13/28 通过，耗时 22.1s，X 15 项红（见上方对应行）',
        '观察项（取证类探针，结果供人工研判、不计退码）：',
        '  ❌ exit=1 清单新鲜度自检      241ms  · 指纹过期',
        '  ❌ exit=3 变异树新鲜度绊线     275ms  RESULT: TRIP',
    ].join('\n');
    const scoped = extractRedLines(withObs);
    eq(scoped.length, 1, '⑨ 结果行后的观察项❌不得混入CHECKS红行');
    if (scoped.some(l => /清单新鲜度|变异树/.test(l))) fails.push('⑩ 观察项混入红卡');
    eq(extractRedLines('  ❌ 规则回放  exit=1\n  ❌ 胜负基线  exit=1').length, 2, '⑪ 无结果行时回退全量不丢红项');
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
