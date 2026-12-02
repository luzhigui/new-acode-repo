// tests/health-report-parse-selftest.mjs | V1.0.0 | 2026-12-02（第86轮 #129）
// 薄壳：把 _lib/health-report-parse.mjs 里的 selftestHealthReportParse() 接进 run-all 调用链。
// ★ 为什么必须有这个壳：该自证函数自 2026-11-18 第28轮起就只 export、全仓零调用——
//   等于 7 条断言从来没跑过（孤儿自证 = 假绿）。本条把它接上，并顺手把样本换成真实格式。
// 纯 node 只读、零子进程、零网络。
export const VER = 'tests/health-report-parse-selftest.mjs V1.0.0';

import { selftestHealthReportParse } from './_lib/health-report-parse.mjs';

const ok = selftestHealthReportParse();
process.exit(ok ? 0 : 1);
