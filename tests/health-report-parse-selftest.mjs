export const VER = 'tests/health-report-parse-selftest.mjs V1.0.0';
import { selftestHealthReportParse, parseBugCandidates, extractRedLines } from './_lib/health-report-parse.mjs';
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
