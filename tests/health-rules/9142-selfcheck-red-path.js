export const VER = 'tests/health-rules/9142-selfcheck-red-path.js V1.1.0';
import { stripComments } from '../_lib/static-truth-slice.mjs';
import { locateRunAllSource, readRepoFile } from '../_lib/health-rule-helpers.mjs';
export const EXEMPT = [];
const SELF = 'tests/health-rules/9142-selfcheck-red-path.js';
export function parseRunAllRegistry(text) {
    const out = [];
    const re = /\{[^{}]*?script:\s*'(tests\/[^']+)'[^{}]*?\}/g;
    let m;
    while ((m = re.exec(text)) !== null) {
        const obj = m[0];
        const nameM = obj.match(/name:\s*'([^']*)'/);
        const argsM = obj.match(/args:\s*\[([^\]]*)\]/);
        out.push({
            script: m[1],
            name: nameM ? nameM[1] : '',
            hard: /hard:\s*true/.test(obj),
            args: argsM ? argsM[1].trim() : '',
        });
    }
    return out;
}
export function scanRedPath(src) {
    const hits = [];
    const code = stripComments(src || '');
    const exits = [...code.matchAll(/process\.exit\s*\(([^)]*)\)/g)].map(m => m[1].trim());
    const hasNonZeroLiteral = exits.some(a => /^[1-9]\d*$/.test(a));
    const hasDelegated = exits.some(a => a !== '' && a !== '0' && !/^[1-9]\d*$/.test(a));
    const hasExitCodeSet = /process\.exitCode\s*=\s*[1-9]\d*/.test(code);
    const hasThrow = /(^|[^.\w$'"`])throw[\s]+/.test(code);
    const canRed = hasNonZeroLiteral || hasDelegated || hasExitCodeSet || hasThrow;
    if (!canRed) hits.push(exits.length > 0 ? 'R2' : 'R1');
    return hits;
}
export function scanExemptDrift(exemptList, registryScripts) {
    const inRegistry = new Set(registryScripts);
    return (exemptList || []).filter(x => x && !inRegistry.has(x.script));
}
let cache = null;
export const rule295 = {
    group: '体检自检与假绿',
    name: '自检脚本必须有变红出口(防恒返回通过)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (cache === null) {
            let runAll = '';
            try { runAll = locateRunAllSource(); }
            catch (e) { return { fail: true, msg: '读不到 run-all 登记表，本规则无法作数：' + (e && e.message || e) }; }
            if (!runAll) return { fail: true, msg: '读不到 run-all 登记表，本规则无法作数：未按登记表结构定位到 run-all（tests/ 顶层）' };
            const items = parseRunAllRegistry(runAll);
            const bad = [];
            for (const it of items) {
                if (it.script === SELF) continue;
                let src = '';
                try { src = readRepoFile(it.script); }
                catch (e) { bad.push({ script: it.script, hits: ['读不到源码'], name: it.name }); continue; }
                const hits = scanRedPath(src);
                if (!hits.length) continue;
                if (EXEMPT.some(x => x.script === it.script && hits.every(h => x.cats.includes(h)))) continue;
                bad.push({ script: it.script, hits, name: it.name });
            }
            const dead = scanExemptDrift(EXEMPT, items.map(i => i.script));
            cache = { total: items.length, bad, dead };
        }
        const { total, bad, dead } = cache;
        if (bad.length) {
            const lines = bad.map(b => b.script + '[' + b.hits.join(',') + ']「' + b.name + '」');
            return { fail: true, msg: 'run-all 登记的 ' + total + ' 条自检/守门脚本中 ' + bad.length + ' 条没有可达的变红出口（恒绿线，每轮白占一个名额）：' + lines.join('、') + ' —— 修法二选一：补真能变红的退码，或从登记表摘掉（挂观察项就别占闸门位）' };
        }
        if (dead.length) {
            return { fail: true, msg: 'EXEMPT 有 ' + dead.length + ' 条豁免已失效（对应脚本不再登记于 run-all，须同步收缩）：' + dead.map(x => x.script).join('、') };
        }
        return { fail: false, msg: '自检变红出口普查：' + total + ' 条登记脚本均有可达的红路径，豁免在册 ' + EXEMPT.length + ' 条' };
    }
};
