import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './static-truth-slice.mjs';
export const VER = 'tests/_lib/foundation-scan.mjs V1.2.0';
const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..', '..');
export const TESTS_DIR = 'tests';
export const RE_ITEM = /name:\s*'([^']+)'\s*,\s*script:\s*'([^']+)'/g;
const RE_PATH_LIT = /['"]([^'"\n]{1,160})['"]/g;
export const SELFCHECK_BEGIN = 'FOUNDATION-SELFCHECK-BEGIN';
export const SELFCHECK_END = 'FOUNDATION-SELFCHECK-END';
const RE_SELFCHECK_REGION = new RegExp(
    '^[^\\n]*' + SELFCHECK_BEGIN + '[^\\n]*$[\\s\\S]*?^[^\\n]*' + SELFCHECK_END + '[^\\n]*$',
    'gm',
);
export function stripSelfCheckRegions(src) {
    return String(src || '').replace(RE_SELFCHECK_REGION, m => m.replace(/[^\n]/g, ' '));
}
export const STRIP_NONE = 'none';
export const STRIP_SELFCHECK = 'selfcheck';
export const STRIP_ALL = 'all';
const ignoreCache = new Map();
export function gitIgnoredBatch(rels) {
    const todo = [...new Set(rels)].filter((r) => !ignoreCache.has(r));
    if (todo.length) {
        for (const r of todo) ignoreCache.set(r, false);
        let out = '';
        try {
            const r = spawnSync('git', ['check-ignore', '--stdin', '-z'],
                { cwd: ROOT, input: todo.join('\0') + '\0', encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
            out = r.stdout || '';
        } catch (e) {
            out = ''; // 判据异常按"未忽略"处理，与原单次 spawnSync 读 status 的失败口径一致
        }
        for (const p of out.split('\0')) if (p) ignoreCache.set(p, true);
    }
    return rels.map((r) => ignoreCache.get(r) === true);
}
export function gitIgnored(rel) {
    return gitIgnoredBatch([rel])[0];
}
export function ignoredPresentEntries(dirRel) {
    const r = spawnSync('git', ['ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '--', dirRel],
        { cwd: ROOT, encoding: 'utf8' });
    return (r.stdout || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
}
export function normalizeToRepoRel(s) {
    if (!s || !s.includes('/')) return null;
    if (/^https?:/i.test(s) || s.startsWith('node:')) return null;
    let t = s.replace(/^\.\//, '');
    const i = t.indexOf('tests/');
    if (i > 0) t = t.slice(i);
    else if (i < 0 && t.startsWith('.mut')) t = 'tests/' + t;
    else if (i < 0) return null;
    t = t.replace(/\/\*+$/, '').replace(/\/$/, '');
    if (!/^tests\/[A-Za-z0-9._\-\/]{1,160}$/.test(t)) return null;
    return t;
}
const RE_JOIN_CALL = /path\.join\(([^();]*)\)/g;
const RE_SEG_LIT = /'([^']*)'|"([^"]*)"/g;
export function extractJoinTails(src) {
    const out = [];
    RE_JOIN_CALL.lastIndex = 0;
    let m;
    while ((m = RE_JOIN_CALL.exec(src))) {
        const segs = [];
        RE_SEG_LIT.lastIndex = 0;
        let s;
        while ((s = RE_SEG_LIT.exec(m[1]))) segs.push(s[1] !== undefined ? s[1] : s[2]);
        if (!segs.length) continue;
        const tail = segs.join('/').replace(/\/+/g, '/').replace(/^\//, '');
        if (tail) out.push({ kind: 'join', segs, tail });
    }
    return out;
}
export function extractPathLits(src, opts = {}) {
    const mode = opts.strip || STRIP_ALL;
    let work = String(src || '');
    if (mode === STRIP_SELFCHECK || mode === STRIP_ALL) work = stripSelfCheckRegions(work);
    if (mode === STRIP_ALL) work = stripComments(work);
    const out = [];
    const seen = new Set();
    RE_PATH_LIT.lastIndex = 0;
    let m;
    while ((m = RE_PATH_LIT.exec(work))) {
        const rel = normalizeToRepoRel(m[1]);
        if (!rel || seen.has(rel)) continue;
        seen.add(rel);
        out.push({ rel, why: '字面量 ' + m[1] });
    }
    for (const j of extractJoinTails(work)) {
        for (const cand of ['tests/' + j.tail, j.tail]) {
            const rel = normalizeToRepoRel(cand);
            if (!rel || seen.has(rel)) continue;
            seen.add(rel);
            out.push({ rel, why: 'path.join 分段拼装（' + j.segs.join(' + ') + '）' });
            break;
        }
    }
    return out;
}
export function pathLitViews(src) {
    const at = mode => extractPathLits(src, { strip: mode }).map(x => x.rel);
    return { raw: at(STRIP_NONE), selfcheck: at(STRIP_SELFCHECK), truth: at(STRIP_ALL) };
}
export function collectItems(src) {
    const out = [];
    RE_ITEM.lastIndex = 0;
    let m;
    while ((m = RE_ITEM.exec(src))) out.push({ name: m[1], script: m[2] });
    return out;
}
export function enumerateFoundations(items, scanDir = TESTS_DIR) {
    const cands = [];
    for (const it of items) {
        let src = '';
        try {
            src = fs.readFileSync(path.join(ROOT, it.script), 'utf8');
        } catch (e) {
            continue;
        }
        for (const p of extractPathLits(src)) {
            if (p.rel === it.script) continue;
            cands.push({ it, p });
        }
    }
    const ignored = gitIgnoredBatch(cands.map((c) => c.p.rel));
    const declared = new Map();
    for (let k = 0; k < cands.length; k++) {
        if (!ignored[k]) continue;
        const { it, p } = cands[k];
        if (!declared.has(p.rel)) declared.set(p.rel, { users: [], why: p.why });
        const d = declared.get(p.rel);
        if (!d.users.includes(it.name)) d.users.push(it.name);
    }
    const presentIgnored = ignoredPresentEntries(scanDir);
    const unversioned = [];
    const push = (rel, users, why) => {
        if (unversioned.some(u => u.rel === rel)) return;
        unversioned.push({ rel, users, why, present: fs.existsSync(path.join(ROOT, rel)) });
    };
    for (const rel of presentIgnored) push(rel, ['（磁盘实测：存在但被 git 忽略）'], 'git ls-files --ignored 实测');
    for (const [rel, d] of declared) push(rel, d.users.slice().sort(), d.why);
    return unversioned;
}
export function selfCheck() {
    const fails = [];
    try {
        if (!gitIgnored('tests/.mut/teeth-results.txt')) {
            fails.push('① git 忽略判据失位：tests/.mut/teeth-results.txt 应判为被忽略，实判未忽略 —— 地基清单会静默变空');
        }
        if (gitIgnored('tests/run-all.mjs')) {
            fails.push('①b git 忽略判据失位：tests/run-all.mjs 应判为已跟踪，实判被忽略 —— 会把整个 tests 目录当成地基');
        }
        if (normalizeToRepoRel('https://example.com/a/b') !== null) {
            fails.push('② 路径归一失位：URL 被当成仓库路径了（地基清单会被外链淹没）');
        }
        const probeJoin = "const EVIDENCE = path.join(here, '.mut', 'teeth-results.txt');";
        const gotJoin = extractPathLits(probeJoin).map(x => x.rel);
        if (!gotJoin.includes('tests/.mut/teeth-results.txt')) {
            fails.push('③ 分段拼装抽取失位：path.join(here, .mut, teeth-results.txt) 没还原成 tests/.mut/teeth-results.txt（实得 ' + JSON.stringify(gotJoin) + '）');
        }
        const items2 = collectItems("{ name: '合成项', script: 'tests/synthetic-probe.mjs' }");
        if (!items2.some(x => x.name === '合成项' && x.script === 'tests/synthetic-probe.mjs')) {
            fails.push('④ 清单配对抽取器失位：合成样本里的 name+script 没抠成配对 —— 依赖绑定会全线对不上号');
        }
        const L = q => "'tests/.mut/" + q + "'";
        const probeSrc = [
            'const REAL_DEP = ' + L('real-dep.txt') + ';',
            '// ' + SELFCHECK_BEGIN,
            'const FAKE = ' + L('probe-fake.txt') + ';',
            '// ' + SELFCHECK_END,
            '// 注释里提一句 ' + L('comment-only.txt') + ' 也不该算',
        ].join('\n');
        const v = pathLitViews(probeSrc);
        const REAL = 'tests/.mut/real-dep.txt';
        if (!v.truth.includes(REAL)) {
            fails.push('⑤ 抽取误杀真值：区外的真依赖 ' + REAL + ' 没抽出来（实得 ' + JSON.stringify(v.truth) + '）—— 剔注释或剔自证区把代码也吃掉了，依赖表会静默变空');
        }
        if (v.truth.includes('tests/.mut/probe-fake.txt')) {
            fails.push('⑤b 自证区豁免失位：标记区内的合成探针混进真值（实得 ' + JSON.stringify(v.truth) + '）—— 这正是第 149 轮「地基普查 MATCH 变 DRIFT」的那款污染');
        }
        if (v.truth.includes('tests/.mut/comment-only.txt')) {
            fails.push('⑤c 注释豁免失位：注释里的假料混进真值（实得 ' + JSON.stringify(v.truth) + '）—— 注释里提一句路径就会凭空多一条地基');
        }
        if (!v.raw.includes('tests/.mut/probe-fake.txt') || !v.raw.includes('tests/.mut/comment-only.txt')) {
            fails.push('⑤d 自证样本本身没生效：raw 视图里就没有探针（实得 ' + JSON.stringify(v.raw) + '）—— 样本写坏了，⑤⑤b⑤c 三条是空转的假绿');
        }
        if (v.truth.length >= v.raw.length) {
            fails.push('⑤e 三视图失位：真值 ' + v.truth.length + ' 条未少于 raw ' + v.raw.length + ' 条 ⇒ 两道豁免一道都没咬到，机制形同虚设');
        }
    } catch (e) {
        fails.push('地基枚举公共件自证自身抛异常（' + (e && e.message ? e.message : String(e)) + '）⇒ 用地基枚举得到的任何结论一并作废');
    }
    return fails;
}
