#!/usr/bin/env node
import { execFileSync, execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VER as TRUTH_VER, selfCheck as truthSelfCheck, stripCommentsMapped } from './_lib/static-truth-slice.mjs';
const VER = 'tests/commit-claim-audit.mjs V1.3.0';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const BASE = '8fc478e1';
const RE_CONST = /\b[A-Z][A-Z0-9]*_[A-Z0-9_]{3,}\b/g;
const RE_CAMEL = /\b[a-z][a-zA-Z0-9]{3,}[A-Z][A-Za-z0-9]{2,}\b/g;
export const CLAIM_MISS_RATCHET = 1;
const RE_NIGHT = /夜间第(\d+)轮/;
const RE_PLAIN = /第(\d+)轮/;
export const KNOWN_TRUTH = { round: 151, token: 'RE_IMPORT_TRUTH' };
export const GUARD_CHANNELS = ['indep', 'bucket'];
export function endToEndGuard(opts) {
    const o = opts || {};
    const know = o.known || KNOWN_TRUTH;
    const getShow = o.getShow;
    const headHas = o.headHas;
    if (typeof getShow !== 'function' || typeof headHas !== 'function') {
        return { ran: false, hit: false, why: '取样函数注入缺失 ⇒ 本通道没有真的跑' };
    }
    const c = getShow(know.round);
    if (!c) return { ran: true, hit: false, why: '第' + know.round + '轮那笔提交取不到 diff' };
    const r = auditCommitClaims({
        msg: c.msg, files: c.files,
        isPreExisting: typeof o.isPreExisting === 'function' ? o.isPreExisting : () => false
    });
    if (!r.miss.includes(know.token)) {
        return { ran: true, hit: false, why: '独立复算时该符号被判为"已落盘/既有/删除侧" ⇒ 落盘判据或豁免被放宽' };
    }
    if (!headHas(know.token)) {
        return { ran: true, hit: false, why: '独立复算时该符号在 HEAD 代码里不存在 ⇒ 分桶依据被改坏，真漏会被洗进打桩桶' };
    }
    return { ran: true, hit: true, why: '' };
}
export function guardCheck(guard) {
    const g = guard || {};
    const fails = [];
    for (const k of GUARD_CHANNELS) {
        if (!(k in g)) {
            fails.push('守门人通道「' + k + '」未执行 ⇒ 端到端断言被整段关掉却无人报（第 153 轮牙K 那款：守门者被关掉这件事本身没人守）');
            continue;
        }
        const v = g[k];
        if (!v || v.ran !== true) {
            fails.push('守门人通道「' + k + '」没有真的跑（ran≠true）⇒ 取样环节被跳过');
            continue;
        }
        if (v.hit !== true) fails.push('守门人通道「' + k + '」未命中：' + (v.why || '原因未知'));
    }
    return fails;
}
export function extractClaims(msg, opts) {
    const o = opts || {};
    const rc = o.reConst || RE_CONST;
    const rm = o.reCamel || RE_CAMEL;
    const set = new Set();
    for (const m of String(msg || '').matchAll(rc)) set.add(m[0]);
    for (const m of String(msg || '').matchAll(rm)) set.add(m[0]);
    return [...set].sort();
}
function isCodeFile(p) {
    return p.endsWith('.js') || p.endsWith('.mjs');
}
export function auditCommitClaims(opts) {
    const o = opts || {};
    const files = o.files || [];
    const strip = o.strip !== false;
    const usePre = o.usePre !== false;
    const isPre = typeof o.isPreExisting === 'function' ? o.isPreExisting : () => false;
    const addedCode = files.filter(f => isCodeFile(f.path)).map(f => (f.added || []).join('\n')).join('\n');
    const removedCode = files.filter(f => isCodeFile(f.path)).map(f => (f.removed || []).join('\n')).join('\n');
    const truth = strip ? stripCommentsMapped(addedCode).code : addedCode;
    const claims = extractClaims(o.msg, o);
    const miss = [], removedHit = [], preHit = [], landed = [];
    for (const t of claims) {
        if (truth.includes(t)) { landed.push(t); continue; }
        if (removedCode.includes(t)) { removedHit.push(t); continue; }
        if (usePre && isPre(t)) { preHit.push(t); continue; }
        miss.push(t);
    }
    return { miss, removedHit, preHit, landed };
}
export function parseShow(out) {
    const lines = out.split('\n');
    let i = 0;
    const msgLines = [];
    const files = [];
    let cur = null;
    for (; i < lines.length; i++) {
        const ln = lines[i];
        if (ln.startsWith('diff --git ')) break;
        msgLines.push(ln);
    }
    for (; i < lines.length; i++) {
        const ln = lines[i];
        if (ln.startsWith('diff --git ')) {
            if (cur) files.push(cur);
            const m = / b\/(.*)$/.exec(ln);
            cur = { path: m ? m[1] : '?', added: [], removed: [] };
        } else if (ln.startsWith('+++') || ln.startsWith('---')) {
            continue;
        } else if (ln.startsWith('+')) {
            if (cur) cur.added.push(ln.slice(1));
        } else if (ln.startsWith('-')) {
            if (cur) cur.removed.push(ln.slice(1));
        }
    }
    if (cur) files.push(cur);
    return { msg: msgLines.join('\n'), files };
}
function git(args) {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
}
function gitAsync(args) {
    return new Promise((resolve, reject) => {
        execFile('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 }, (err, stdout) => {
            if (err) reject(err); else resolve(stdout);
        });
    });
}
function parseCatFileBatch(buf, paths) {
    const out = new Map();
    let pos = 0;
    for (const p of paths) {
        if (pos >= buf.length) { out.set(p, null); continue; }
        const nl = buf.indexOf(10, pos);
        if (nl < 0) { out.set(p, null); break; }
        const header = buf.slice(pos, nl).toString('utf8');
        pos = nl + 1;
        const parts = header.split(' ');
        if (parts.length < 3 || parts[1] === 'missing') { out.set(p, null); continue; }
        const size = Number(parts[2]) || 0;
        out.set(p, buf.slice(pos, pos + size).toString('utf8'));
        pos += size + 1;
    }
    return out;
}
function gitCatFileBatch(treeish, paths) {
    if (!paths.length) return new Map();
    const input = paths.map(p => treeish + ':' + p).join('\n') + '\n';
    const buf = execFileSync('git', ['cat-file', '--batch'],
        { cwd: root, input, maxBuffer: 512 * 1024 * 1024 });
    return parseCatFileBatch(buf, paths);
}
function gitCatFileBatchAsync(treeish, paths) {
    if (!paths.length) return Promise.resolve(new Map());
    const input = paths.map(p => treeish + ':' + p).join('\n') + '\n';
    return new Promise((resolve, reject) => {
        const child = execFile('git', ['cat-file', '--batch'],
            { cwd: root, encoding: 'buffer', maxBuffer: 512 * 1024 * 1024 },
            (err, stdout) => { if (err) reject(err); else resolve(parseCatFileBatch(stdout, paths)); });
        child.stdin.end(input);
    });
}
function loadCommitBodies(hashes) {
    const map = new Map();
    if (!hashes.length) return map;
    const raw = execFileSync('git', ['log', '--no-walk=unsorted', '--format=%x01%H%x02%B%x03', ...hashes],
        { cwd: root, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
    for (const ch of raw.split('\x01').slice(1)) {
        const hEnd = ch.indexOf('\x02');
        const mEnd = ch.indexOf('\x03');
        if (hEnd < 0 || mEnd < hEnd) continue;
        map.set(ch.slice(0, hEnd).trim(), ch.slice(hEnd + 1, mEnd));
    }
    return map;
}
function loadCommitDiffs(hashes) {
    const map = new Map();
    if (!hashes.length) return map;
    const raw = execFileSync('git',
        ['diff-tree', '--stdin', '-p', '--unified=0', '--pretty=format:%x01%H', '--', 'tests/', 'tools/'],
        { cwd: root, input: hashes.join('\n') + '\n', encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
    for (const ch of raw.split('\x01').slice(1)) {
        const nl = ch.indexOf('\n');
        if (nl < 0) continue;
        map.set(ch.slice(0, nl).trim(), parseShow(ch.slice(nl + 1)).files);
    }
    return map;
}
function listNightCommits() {    // #218 耗时治理：一条 git log 同时取父提交（%P），不再逐笔 spawn rev-list（原每笔 1 次）。
    const raw = git(['log', '--format=%H%x09%P%x09%s', BASE + '..HEAD']).split('\n');
    const chosen = new Map();
    for (const line of raw) {
        const parts = line.split('\t');
        if (parts.length < 3) continue;
        const hs = parts[0];
        const parentsStr = parts[1].trim();
        const subj = parts.slice(2).join('\t');
        const m = RE_NIGHT.exec(subj) || RE_PLAIN.exec(subj);
        if (!m) continue;
        const n = Number(m[1]);
        if (n < 99 || chosen.has(n)) continue;
        const parentCount = parentsStr ? parentsStr.split(/\s+/).length : 0;
        if (parentCount > 1) continue; // merge 提交：第一父 diff 会把整段上游改动卷进来
        chosen.set(n, { hash: hs, subject: subj });
    }
    return [...chosen.entries()].sort((a, b) => a[0] - b[0]).map(([n, v]) => ({ round: n, ...v }));
}
function makeExisting(treeish, prefetchTokens) {
    const cache = new Map();
    const codeCache = new Map();
    const loadCodes = (paths) => {
        const need = [...new Set(paths)].filter((p) => !codeCache.has(p));
        if (!need.length) return;
        let got = new Map();
        try {
            got = gitCatFileBatch(treeish, need); // #228：一次进程取全部候选文件（原逐文件 git show）
        } catch (e2) {
            got = new Map(); // 取不到就按"不存在"处理，与原逐文件 catch 同口径
        }
        for (const p of need) {
            const src = got.get(p);
            codeCache.set(p, typeof src === 'string' ? stripCommentsMapped(src).code : null);
        }
    };
    const loadCode = (p) => {
        if (!codeCache.has(p)) loadCodes([p]);
        return codeCache.get(p);
    };
    const batchLookup = (tokens) => {
        const todo = [...new Set(tokens)].filter((t) => !cache.has(t));
        if (!todo.length) return;
        for (const t of todo) cache.set(t, false);
        let files = [];
        try {
            const args = ['grep', '-l', '-F'];
            for (const t of todo) args.push('-e', t);
            args.push(treeish);
            files = git(args).split('\n').filter(Boolean).filter(isCodeFile);
        } catch (e) {
            return; // grep 无命中会退码 1，属正常
        }
        const paths = files.map((raw) => (raw.includes(':') ? raw.slice(raw.indexOf(':') + 1) : raw));
        loadCodes(paths);
        for (const p of paths) {
            const code = loadCode(p);
            if (code == null) continue;
            for (const t of todo) if (code.includes(t)) cache.set(t, true);
        }
    };
    if (prefetchTokens && prefetchTokens.length) batchLookup(prefetchTokens);
    return (token) => {
        if (cache.has(token)) return cache.get(token);
        batchLookup([token]);
        return cache.get(token) === true;
    };
}
export function selfCheck() {
    const fails = [];
    const md = (t) => ({ path: 'tests/体检迭代日志.md', added: ['（散文里提到 ' + t + '）'], removed: [] });
    const code = (t) => ({ path: 'tests/x.mjs', added: ['export const ' + t + ' = 1;'], removed: [] });
    const cmt = (t) => ({ path: 'tests/x.mjs', added: ['// 收紧为 ' + t + '，只认 import'], removed: [] });
    const blk = (t) => ({ path: 'tests/x.mjs', added: ['/* 收紧为', '   ' + t + ' 只认 import', '*/'], removed: [] });
    let r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_A，已落盘', files: [md('ZZZ_CLAIM_A')] });
    if (!r.miss.includes('ZZZ_CLAIM_A')) fails.push('自证①失效：只在 .md 散文里出现的声称未被点名');
    r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_B，已落盘', files: [cmt('ZZZ_CLAIM_B')] });
    if (!r.miss.includes('ZZZ_CLAIM_B')) fails.push('自证②失效：行注释里的声称被当成已落盘（第 149 轮那款病原样复发）');
    r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_G，已落盘', files: [blk('ZZZ_CLAIM_G')] });
    if (!r.miss.includes('ZZZ_CLAIM_G')) fails.push('自证③失效：块注释里的声称被当成已落盘');
    r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_C，已落盘', files: [code('ZZZ_CLAIM_C')] });
    if (r.miss.includes('ZZZ_CLAIM_C')) fails.push('自证④失效：真代码里的声称被误报未落盘（剥注释误伤）');
    const pre = (t) => t === 'ZZZ_CLAIM_D';
    r = auditCommitClaims({ msg: '改前改后 ZZZ_CLAIM_D 输出逐字一致', files: [md('ZZZ_CLAIM_D')], isPreExisting: pre });
    if (r.miss.includes('ZZZ_CLAIM_D')) fails.push('自证⑤失效：引用既有符号被误报未落盘');
    if (!r.preHit.includes('ZZZ_CLAIM_D')) fails.push('自证⑤失效：既有符号未归入 preHit 桶（透明度缺失）');
    r = auditCommitClaims({ msg: '改前改后 ZZZ_CLAIM_D 输出逐字一致', files: [md('ZZZ_CLAIM_D')], isPreExisting: pre, usePre: false });
    if (!r.miss.includes('ZZZ_CLAIM_D')) fails.push('自证⑥失效：关掉既有符号豁免后仍未报 ⇒ 豁免未被咬住');
    r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_B，已落盘', files: [cmt('ZZZ_CLAIM_B')], strip: false });
    if (r.miss.includes('ZZZ_CLAIM_B')) fails.push('自证⑦失效：剥注释关掉后反而报了 ⇒ 咬的方向反了');
    r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_B，已落盘', files: [code('ZZZ_CLAIM_B')], strip: false });
    if (r.miss.includes('ZZZ_CLAIM_B')) fails.push('自证⑦失效：宽口径下真代码里的声称被误报');
    const msgA = '收紧为 ZZZ_CLAIM_A，已落盘';
    if (!extractClaims(msgA).includes('ZZZ_CLAIM_A')) {
        fails.push('自证⑧失效：声称点提取正则没抓到样本 ⇒ 提取环节退化未被发现');
    }
    if (extractClaims(msgA, { reConst: /\b[A-Z][A-Z0-9_]{29,}\b/g }).includes('ZZZ_CLAIM_A')) {
        fails.push('自证⑧失效：提取正则改坏后照样抓到样本 ⇒ 本条咬不住退化（样本不构成风险）');
    }
    if (extractClaims('实测 PASS159 条判据分支逐字一致').includes('PASS159')) {
        fails.push('自证⑫失效：无下划线的粘连词（PASS159）被当成声称点 ⇒ 噪音判据被放宽');
    }
    r = auditCommitClaims({ msg: '删除 ZZZ_CLAIM_E 手写第二份', files: [{ path: 'tests/x.mjs', added: [], removed: ['function ZZZ_CLAIM_E() {'] }] });
    if (r.miss.includes('ZZZ_CLAIM_E')) fails.push('自证⑨失效：删除侧命中的声称被误报未落盘');
    if (!r.removedHit.includes('ZZZ_CLAIM_E')) fails.push('自证⑨失效：删除侧命中未单独成桶');
    const headHas = makeExisting('HEAD');
    if (!headHas('DUP_FN_RATCHET')) {
        fails.push('自证⑪失效：HEAD 侧存在性判据说「HEAD 代码里没有 DUP_FN_RATCHET」⇒ 真漏会被静默归进打桩桶');
    }
    const NOT_EXIST = 'ZZZ_NOT_EXIST_' + String(153);
    if (headHas(NOT_EXIST)) {
        fails.push('自证⑪失效：HEAD 侧存在性判据说「HEAD 代码里有 ' + NOT_EXIST + '」⇒ 打桩桶形同虚设');
    }
    const COMMENT_ONLY = 'ZZZ_COMMENT_ONLY_' + String(153);
    if (headHas(COMMENT_ONLY)) {
        fails.push('自证⑬失效：只写在注释里的 ' + COMMENT_ONLY + ' 被判为「HEAD 代码里存在」⇒ 存在性判据被注释污染');
    }
    r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_F，已落盘', files: [{ path: 'tests/baselines/x.json', added: ['"ZZZ_CLAIM_F": 1'], removed: [] }] });
    if (!r.miss.includes('ZZZ_CLAIM_F')) fails.push('自证⑩失效：非代码文件里的字样被当成已落盘');
    for (const empty of [{}, { indep: { ran: true, hit: true } }, { bucket: { ran: true, hit: true } }]) {
        const gf = guardCheck(empty);
        const want = Object.keys(empty).length === 2 ? 0 : (Object.keys(empty).length === 1 ? 1 : 2);
        if (gf.length !== want) {
            fails.push('自证⑭失效：guardCheck 对 ' + JSON.stringify(Object.keys(empty))
                + ' 报了 ' + gf.length + ' 条（应为 ' + want + ' 条）⇒ 守门人校验本身没咬住缺通道');
        }
    }
    if (guardCheck({ indep: { ran: false, hit: true }, bucket: { ran: true, hit: true } }).length !== 1) {
        fails.push('自证⑮失效：通道 ran=false 未被点名 ⇒ 光登记不算跑过');
    }
    const gLanded = endToEndGuard({
        known: KNOWN_TRUTH,
        getShow: () => ({ msg: '收紧为 ' + KNOWN_TRUTH.token, files: [{ path: 'tests/x.mjs', added: ['const ' + KNOWN_TRUTH.token + ' = 1;'], removed: [] }] }),
        headHas: () => true
    });
    if (gLanded.hit !== false) fails.push('自证⑯失效：已知真相被喂成"已落盘"仍判命中 ⇒ 独立复算恒真，形同虚设');
    const gNull = endToEndGuard({ known: KNOWN_TRUTH, getShow: () => null, headHas: () => true });
    if (gNull.ran !== true || gNull.hit !== false) {
        fails.push('自证⑰失效：取不到提交时独立复算未如实报未命中 ⇒ 断链被静默吞掉');
    }
    const gNoHead = endToEndGuard({
        known: KNOWN_TRUTH,
        getShow: () => ({ msg: '收紧为 ' + KNOWN_TRUTH.token, files: [{ path: 'tests/体检迭代日志.md', added: ['散文提到 ' + KNOWN_TRUTH.token], removed: [] }] }),
        headHas: () => false
    });
    if (gNoHead.hit !== false) fails.push('自证⑱失效：HEAD 侧不存在时仍判命中 ⇒ 分桶依据被绕过，真漏会被洗进打桩桶');
    return fails;
}
async function main() {
    const scFails = selfCheck();
    for (const f of scFails) console.log('❌ 本件自证：' + f);
    const truthFails = truthSelfCheck();
    for (const f of truthFails) console.log('❌ 公共件自证：' + f);
    const commits = listNightCommits();
    const atHead = makeExisting('HEAD');
    const guard = {};
    const mark = (k) => (guard[k] && guard[k].hit === true ? '命中' : (guard[k] ? '未命中' : '未执行'));
    const knownCommit = commits.find(c => c.round === KNOWN_TRUTH.round);
    const showOf = (round) => {
        const c = commits.find(x => x.round === round);
        if (!c) return null;
        let out = '';
        try {
            out = git(['show', '--format=%B', '--unified=0', c.hash, '--', 'tests/', 'tools/']);
        } catch (e) {
            return null;
        }
        const p = parseShow(out);
        return p.files.length ? { msg: p.msg, files: p.files } : null;
    };
    const preOfKnown = knownCommit ? makeExisting(knownCommit.hash + '^') : () => false;
    guard.indep = endToEndGuard({ getShow: showOf, headHas: atHead, isPreExisting: preOfKnown });
    const missAll = [];
    let preCount = 0, removedCount = 0;
    const AUDIT_JOBS = Math.max(1, Math.min(8, Number(process.env.AUDIT_JOBS) || 6));
    const runPool = async (list, n, fn) => {
        const out = new Array(list.length);
        let idx = 0;
        const worker = async () => {
            while (true) {
                const k = idx++;
                if (k >= list.length) return;
                out[k] = await fn(list[k], k);
            }
        };
        await Promise.all(Array.from({ length: Math.min(n, Math.max(1, list.length)) }, () => worker()));
        return out;
    };
    const hashes = commits.map(c => c.hash);
    const bodyMap = loadCommitBodies(hashes);
    const diffMap = loadCommitDiffs(hashes);
    const parsedList = commits.map((c) => {
        const files = diffMap.get(c.hash);
        const msg = bodyMap.get(c.hash);
        if (files && typeof msg === 'string') return { msg, files };
        try {
            const out = git(['show', '--format=%B', '--unified=0', c.hash, '--', 'tests/', 'tools/']);
            return parseShow(out);
        } catch (e) {
            return null;
        }
    });
    const preSets = await runPool(commits, AUDIT_JOBS, async (c, k) => {
        const parsed = parsedList[k];
        const set = new Set();
        if (!parsed || !parsed.files.length) return set;
        const tokens = auditCommitClaims({ msg: parsed.msg, files: parsed.files, isPreExisting: () => false }).miss;
        if (!tokens.length) return set;
        const treeish = c.hash + '^';
        let files = [];
        try {
            const args = ['grep', '-l', '-F'];
            for (const t of tokens) args.push('-e', t);
            args.push(treeish);
            files = (await gitAsync(args)).split('\n').filter(Boolean).filter(isCodeFile);
        } catch (e) {
            return set; // grep 无命中会退码 1，属正常
        }
        const paths = files.map((raw) => (raw.includes(':') ? raw.slice(raw.indexOf(':') + 1) : raw));
        let got = new Map();
        try {
            got = await gitCatFileBatchAsync(treeish, paths); // #228：一次进程取本笔全部候选文件
        } catch (e2) {
            return set; // 取不到与"文件不存在"同口径：跳过
        }
        for (const p of paths) {
            const src = got.get(p);
            if (typeof src !== 'string') continue;
            const code = stripCommentsMapped(src).code;
            for (const t of tokens) if (code.includes(t)) set.add(t);
        }
        return set;
    });
    for (let k = 0; k < commits.length; k++) {
        const c = commits[k];
        const parsed = parsedList[k];
        if (!parsed) {
            console.log('⚠ 第' + c.round + '轮 ' + c.hash.slice(0, 8) + ' 取 diff 失败，跳过');
            continue;
        }
        if (!parsed.files.length) continue;
        const preSet = preSets[k] || new Set();
        const r = auditCommitClaims({ msg: parsed.msg, files: parsed.files, isPreExisting: (t) => preSet.has(t) });
        preCount += r.preHit.length;
        removedCount += r.removedHit.length;
        for (const t of r.miss) {
            missAll.push({ round: c.round, hash: c.hash.slice(0, 8), token: t });
        }
    }
    const atHeadBatch = makeExisting('HEAD', [...new Set(missAll.map(x => x.token))]);
    for (const x of missAll) x.real = atHeadBatch(x.token);
    const real = missAll.filter(x => x.real);
    const stub = missAll.filter(x => !x.real);
    console.log('【真漏 · 该符号当前 HEAD 代码里存在 ⇒ 本该落盘却漏了】' + real.length + ' 条 / 棘轮上限 ' + CLAIM_MISS_RATCHET + '：');
    for (const x of real) {
        console.log('  ✗ 第' + x.round + '轮 ' + x.hash + ' 声称「' + x.token + '」未落盘'
            + '（本笔 diff 的 .js/.mjs 新增代码行无、父提交代码里也没有）');
    }
    console.log('【疑似打桩样本 / 有意未采纳 · HEAD 里也没有】' + stub.length + ' 条（只点名，不设棘轮）：');
    for (const x of stub) {
        console.log('  ⚠ 第' + x.round + '轮 ' + x.hash + ' 声称「' + x.token + '」未落盘'
            + ' —— 当前 HEAD 代码里也不存在，疑似验牙打桩样本或"点名挂账故意不改"，待人工确认');
    }
    console.log('提交声称 vs 落盘对账：扫描夜间轮提交 ' + commits.length + ' 笔'
        + '；真漏 ' + real.length + ' 条 / 棘轮上限 ' + CLAIM_MISS_RATCHET
        + '；疑似打桩 ' + stub.length + ' 条'
        + '；引用既有符号 ' + preCount + ' 条；删除侧命中 ' + removedCount + ' 条（后二者均非漏落盘）');
    const knownHit = real.some(x => x.round === KNOWN_TRUTH.round && x.token === KNOWN_TRUTH.token);
    guard.bucket = {
        ran: true, hit: knownHit,
        why: '已知真漏「第' + KNOWN_TRUTH.round + '轮 ' + KNOWN_TRUTH.token
            + '」没落在真漏桶 ⇒ 扫描/提取/落盘判据/豁免/分桶任一环断了，本件等于没在抓它'
    };
    const guardFails = guardCheck(guard);
    for (const f of guardFails) console.log('❌ 端到端守门人：' + f);
    console.log('端到端守门（两条通道必须都命中，缺一条即报）：独立复算=' + mark('indep')
        + ' / 桶内命中=' + mark('bucket'));
    let bad = scFails.length + truthFails.length + guardFails.length;
    if (real.length > CLAIM_MISS_RATCHET) {
        bad++;
        console.log('❌ 真漏 ' + real.length + ' 条 > 棘轮上限 ' + CLAIM_MISS_RATCHET + '（只降不抬，要抬须拍板）');
    }
    if (bad === 0) {
        console.log('RESULT: PASS —— 真漏 ' + real.length + ' 条 / 棘轮上限 ' + CLAIM_MISS_RATCHET
            + '（历史基线即第 151 轮 RE_IMPORT_TRUTH 那一笔）＋ 疑似打桩 ' + stub.length + ' 条待人工确认');
    } else {
        console.log('RESULT: FAIL —— ' + bad + ' 项');
    }
    console.log('VER: ' + VER + ' | ' + TRUTH_VER);
    return bad === 0 ? 0 : 1;
}
process.exit(await main());
