export const VER = 'tests/health-rules/9143-selfcheck-reverse-sample.js V1.1.0';
import { stripComments } from '../_lib/static-truth-slice.mjs';
import { locateRunAllSource, readRepoFile } from '../_lib/health-rule-helpers.mjs';
export const KNOWN = [
    {
        script: 'tests/health-rules-syntax-sweep.mjs',
        cat: 'B1',
        reason: '只做「逐个 parse 全库规则」的正向扫描，无「喂一段坏语法必须报错」的反例；'
            + '改它的判据（如把语法错误降级成 warn）目前不会有任何自检变红 ⇒ 已登记，归覆盖/语法扫描所属域补反例',
    },
];
const REVERSE_PROOFS = [
    /--selftest/, /--self-test/, /\bselftest\s*\(/, /\bselfCheck\s*\(/, /\bselfProof\s*\(/,
    /\bself_check\s*\(/, /\bverifySelf\s*\(/, /\bteethCheck\s*\(/, /\bshouldFail\s*\(/,
    /\bexpectFail\s*\(/, /\bmustFail\b/, /\bnegativeCases?\b/, /\bbadSamples?\b/,
    /\u53cd\u4f8b/, /\u8d1f\u8def\u5f84/, /\u8d1f\u5411/, /\u53cd\u5411/, /\u5408\u6210\u6837\u672c/, /\u5408\u6210\u6e90\u7801/, /\u574f\u6837\u672c/, /\u4eba\u4e3a\u6539\u574f/, /\u81ea\u8bc1/,
    /\u5e94\u6293\u5230/, /\u4e0d\u8be5\u88ab/, /\u4e0d\u5e94\u88ab/, /\u5047\u9633\u6027/, /\u6b63\u53cd\u6837\u672c/,
];
export function collectHardGates(runAllSrc) {
    const byScript = new Map();
    const re = /\{[^{}]*?script:\s*'(tests\/[^']+)'[^{}]*?\}/g;
    let m;
    while ((m = re.exec(runAllSrc)) !== null) {
        const obj = m[0];
        const nm = obj.match(/name:\s*'([^']*)'/);
        const hard = /hard:\s*true/.test(obj);
        const cur = byScript.get(m[1]);
        byScript.set(m[1], { script: m[1], name: nm ? nm[1] : (cur ? cur.name : ''), hard: hard || (cur ? cur.hard : false) });
    }
    return [...byScript.values()];
}
export function scanReverseSample(src, isHard) {
    const code = stripComments(src || '');
    const hits = [];
    const hasProof = REVERSE_PROOFS.some(rx => rx.test(code));
    if (isHard && !hasProof) hits.push('B1');
    const DEF_NAMES = /\b(?:function|const|let|var)\s+(selftest|selfCheck|selfProof|self_check|runSelfChecks|verifySelf|teethCheck)\b/g;
    const defs = [...code.matchAll(DEF_NAMES)];
    const codeWithoutDefs = code.replace(DEF_NAMES, '');
    for (const d of defs) {
        const callRe = new RegExp('\\b' + d[1] + '\\s*\\(\\s*\\)');
        if (!callRe.test(codeWithoutDefs)) hits.push('B2:' + d[1]);
    }
    return hits;
}
export function pickStaleKnows(knownList, registryScripts) {
    const live = new Set(registryScripts);
    return (knownList || []).filter(x => x && !live.has(x.script));
}
let cache = null;
export const rule296 = {
    group: '体检自检与假绿',
    name: '硬判据必须配反向样本(防装饰品闸门)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (cache === null) {
            let runAll = '';
            try { runAll = locateRunAllSource(); }
            catch (e) { return { fail: true, msg: '读不到 run-all 登记表，本规则无法作数：' + (e && e.message || e) }; }
            if (!runAll) return { fail: true, msg: '读不到 run-all 登记表，本规则无法作数：未按登记表结构定位到 run-all（tests/ 顶层）' };
            const gates = collectHardGates(runAll);
            const hardOnes = gates.filter(g => g.hard);
            const bad = [];
            for (const g of hardOnes) {
                let src = '';
                try { src = readRepoFile(g.script); }
                catch (e) { bad.push({ script: g.script, hits: ['读不到源码'], name: g.name }); continue; }
                const hits = scanReverseSample(src, true);
                if (!hits.length) continue;
                const k = KNOWN.find(x => x.script === g.script && hits.every(h => h === x.cat || h.startsWith(x.cat)));
                if (k) continue;
                bad.push({ script: g.script, hits, name: g.name });
            }
            const vanished = pickStaleKnows(KNOWN, gates.map(g => g.script));
            cache = { gates: gates.length, hard: hardOnes.length, bad, vanished };
        }
        const { gates, hard, bad, vanished } = cache;
        const knownLine = '已登记 ' + KNOWN.length + ' 条（只报不改，逐条见 KNOWN.reason）';
        if (bad.length) {
            return { fail: true, msg: 'hard 闸门 ' + hard + ' 条中 ' + bad.length + ' 条缺反向样本（表外新增，装饰品闸门）：'
                + bad.map(b => b.script + '[' + b.hits.join(',') + ']「' + b.name + '」').join('、')
                + '；' + knownLine };
        }
        if (vanished.length) {
            return { fail: true, msg: 'KNOWN 有 ' + vanished.length + ' 条豁免已失效（脚本不在 run-all 登记表，须同步收缩）：'
                + vanished.map(x => x.script + '[' + x.cat + ']').join('、') };
        }
        return { fail: false, msg: '硬判据反向样本配对：登记表 ' + gates + ' 条 / hard ' + hard + ' 条均有可执行反向样本证据；' + knownLine };
    }
};
