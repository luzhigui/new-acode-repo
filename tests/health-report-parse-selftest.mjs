// tests/health-report-parse-selftest.mjs | V1.0.0 | 2026-12-02（第86轮 #129）
// 薄壳：把 _lib/health-report-parse.mjs 里的 selftestHealthReportParse() 接进 run-all 调用链。
// ★ 为什么必须有这个壳：该自证函数自 2026-11-18 第28轮起就只 export、全仓零调用——
//   等于 7 条断言从来没跑过（孤儿自证 = 假绿）。本条把它接上，并顺手把样本换成真实格式。
// 纯 node 只读、零子进程、零网络。
export const VER = 'tests/health-report-parse-selftest.mjs V1.0.0';

import { selftestHealthReportParse, parseBugCandidates, extractRedLines } from './_lib/health-report-parse.mjs';

// 反向样本（D12 296 B1）：薄壳此前把自证藏在 import 的 lib 里，静态扫描看不见 ⇒ 本件自带一条
//   「坏写法必须命中 / 干净写法不得误伤」的可执行断言。解析口径仍只有 lib 一份，不造第二份真相。
function selfCheck() {
    const bad = parseBugCandidates(['名 156 100.0% 70/86/0         ❌ 某规则']);
    const cleanFails = parseBugCandidates(['名 156 100.0% 70/0/86         ❌ 某规则']);
    const cleanSuffix = parseBugCandidates(['名 156 100.0% 70/86/0        某规则 ❌']);
    const ok = bad.length === 1 && bad[0].fail === 86
        && cleanFails.length === 0 && cleanSuffix.length === 0
        && extractRedLines('  ❌ A\n  ✅ B').length === 1
        && extractRedLines('  ✅ B').length === 0;
    console.log(ok
        ? '[绿] 报告解析自证反向样本通过：坏覆盖率行命中 1、两种干净写法 0 误伤、❌/✅ 分流正确'
        : '[红] 报告解析自证反向样本失败：' + JSON.stringify({ bad, cleanFails, cleanSuffix }));
    return ok;
}
const ok = selftestHealthReportParse() && selfCheck();
process.exit(ok ? 0 : 1);
