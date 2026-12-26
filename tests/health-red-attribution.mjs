// V1.0.1 | 2026-12-26 看板 #449：补实测预估字节数占位（逻辑/判据零改）。
// V1.0.0 | 2026-12-25 看板 #443：体检红项自动归因只读分类器草案——按五类（业务回归 / 主代码WIP / 锚点过期 / 环境缺工具 / 基线待拍板）对给定输出证据输出归类+依据；只读不判红、不接 run-all CHECKS、不改退码。
// 预估字节数：约 6.0 KB（6048 字节）
export const VER = 'tests/health-red-attribution.mjs V1.0.1';

import fs from 'node:fs';

export const CATEGORIES = [
    { key: 'env_missing_tool', label: '环境缺工具' },
    { key: 'main_wip', label: '主代码WIP' },
    { key: 'stale_anchor', label: '锚点过期' },
    { key: 'baseline_pending', label: '基线待拍板' },
    { key: 'business_regression', label: '业务回归' },
];

const RED_SIGNAL = /❌|✗|FAIL|失败|TRIP|Error|Exception|未通过|不一致|漂移|塌方/;

export function classifyEvidence(raw) {
    const text = String(raw ?? '');
    if (!text.trim() || !RED_SIGNAL.test(text)) {
        return { category: 'none', label: '非红项/无需归因', reasons: ['未检测到红项信号（❌/✗/FAIL/失败/Error 等）'] };
    }
    const pick = (key, reasons) => {
        const c = CATEGORIES.find(x => x.key === key);
        return { category: key, label: c.label, reasons };
    };
    const reasons = [];
    const envPatterns = [
        [/Cannot find package|ERR_MODULE_NOT_FOUND|command not found|rg: not found|缺\s*rg|取样面塌方.*(?:rg|工具)/i, '缺依赖/外部命令（rg/node_modules 等）'],
        [/Junction\s*失效|ENOENT[^\n]*node_modules/i, '链接/依赖目录不可用'],
        [/nightly-merge-guard|nightly.*(?:未配|未探测|取回\s*0|离线|超时|旧\s*gitee\s*远端)/i, '夜间守门按旧远端名/离线口径报 TRIP（环境口径，不是业务断言）'],
    ];
    for (const [re, why] of envPatterns) if (re.test(text)) reasons.push(why);
    if (reasons.length) return pick('env_missing_tool', reasons);

    const wipPatterns = [
        [/脏树守卫|脏树.*(?:WIP|未提交|失真)|dirty tree|未提交.*WIP|并行.*WIP/i, '检测到工作树有未提交 WIP/脏树守卫拦截'],
    ];
    for (const [re, why] of wipPatterns) if (re.test(text)) reasons.push(why);
    if (reasons.length) return pick('main_wip', reasons);

    const anchorPatterns = [
        [/锚点.*(?:失败|过期|变了|未命中|失效)|抽取.*失败|结算块抽取失败|找不到.*(?:文件|函数|导出).*锚点/i, '源码定位/抽取锚点失效（文件搬迁、改名或注释锚点变化）'],
        [/旧文件编号|旧短编号|旧路径.*(?:不存在|失效)|行号锚点.*越界/i, '守门依赖旧文件编号/旧路径/行号锚点'],
    ];
    for (const [re, why] of anchorPatterns) if (re.test(text)) reasons.push(why);
    if (reasons.length) return pick('stale_anchor', reasons);

    const baselinePatterns = [
        [/基线预期变更|待人工核对后重录|REGEN_DRAW|重录.*基线/i, '世界状态/基线读数已漂移，待人工核对后按窗口重录'],
        [/抽签次数.*漂移|rng-draw-runtime-baseline|运行期抽签.*(?:漂移|FAIL)|35\/35.*漂移/i, '随机序列抽签次数快照漂移（世界状态快照类，不是强度阈值）'],
    ];
    for (const [re, why] of baselinePatterns) if (re.test(text)) reasons.push(why);
    if (reasons.length) return pick('baseline_pending', reasons);

    return pick('business_regression', ['输出含红项/失败信号，但不符合 WIP/锚点/环境/基线特征，默认归为业务回归（需人工复核）']);
}

function selftest() {
    const cases = [
        ['业务回归：运行时 ReferenceError', 'ReferenceError: zhouPriority is not defined', 'business_regression'],
        ['锚点过期：抽取失败', '✗ 结算块抽取失败（tierOf/取格分档 锚点变了或代码被重构）', 'stale_anchor'],
        ['环境缺工具：缺 rg / acorn', "❌ 取样面塌方：rg 是否可用？Cannot find package 'acorn'", 'env_missing_tool'],
        ['环境口径：nightly 守门 TRIP', 'RESULT: TRIP（nightly 远端实时未探测（离线/超时/未配 gitee 远端））', 'env_missing_tool'],
        ['基线待拍板：rng 抽签漂移', 'RESULT: FAIL（1 项）\n35/35 个 case 运行期抽签次数漂移\n基线预期变更 24/24 场（winner 未变，待人工核对后重录）', 'baseline_pending'],
        ['主代码 WIP：脏树守卫', '❌ 脏树守卫：检测到未提交 WIP，rules-replay 在脏树上失真', 'main_wip'],
        ['反例：干净输出不归因', '✅ 全部通过\n0 项问题', 'none'],
    ];
    let pass = 0;
    for (const [name, text, want] of cases) {
        const got = classifyEvidence(text);
        const ok = got.category === want;
        console.log(`${ok ? '✅' : '❌'} ${name} → ${got.label}（${got.category}）`);
        if (ok) pass++;
    }
    console.log(`── 自测结论：${pass}/${cases.length} ${pass === cases.length ? 'PASS' : 'FAIL'} ──`);
    if (pass !== cases.length) process.exitCode = 1;
}

function main() {
    const args = process.argv.slice(2);
    if (args.includes('--selftest')) { selftest(); return; }
    if (args.includes('--help') || args.length === 0) {
        console.log('用法：node tests/health-red-attribution.mjs --text "红项输出文本" [--json] | <file> [--json] | --selftest');
        return;
    }
    const json = args.includes('--json');
    const rest = args.filter(a => a !== '--json');
    let text = '';
    if (rest[0] === '--text') text = rest.slice(1).join(' ');
    else if (rest[0] && fs.existsSync(rest[0])) text = fs.readFileSync(rest[0], 'utf8');
    else text = rest.join(' ');
    const r = classifyEvidence(text);
    if (json) console.log(JSON.stringify(r, null, 2));
    else console.log(`归因：${r.label}（${r.category}）\n依据：${r.reasons.join('；')}`);
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/health-red-attribution.mjs')) main();