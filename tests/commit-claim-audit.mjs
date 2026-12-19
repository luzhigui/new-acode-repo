#!/usr/bin/env node
// tests/commit-claim-audit.mjs | V1.3.0 | 2026-12-19 #228 二次提速：diff-tree --stdin 一次取全部 diff（原逐笔 git show）、消息 --no-walk 一次取全部、父树只查"未落盘候选"（原查全部声称点）、HEAD 存在性一次批量 grep（原逐 token），判据/输出/退码不变
// （前版 V1.2.0 | 2026-12-17 #218 并发池 + 批量预取）
//
// 「提交声称 vs 实际落盘」对账：把第 152 轮那款病从"人工发现"变成"机械点名"。
//
// 背景（第 152 轮实证，本轮照抄其第一节）：
//   第 151 轮在日志与提交信息里写下「判据收紧为只认 import 语句 RE_IMPORT_TRUTH」，
//   但**收紧没进提交** —— 代码里落盘的仍是它自己诊断出的"形同虚设"那一版宽口径。
//   第 152 轮靠人工 grep 才抓到：全仓 RE_IMPORT_TRUTH 只有一条命中，且在日志散文里。
//   ★ 那款病的名字叫**验证态与交付态混淆**：牙是在收紧后的工作区里咬出来的，
//     最后从备份还原时把收紧一起覆盖掉了，撰写者把"验证时看到的现象"当成"已落盘的改动"。
//     日志写了、牙也报了、报告也 PASS，机制却一路漏到第 152 轮。
//
// 本件干什么（只**点名**，不改提交习惯、不改退码口径）：
//   逐笔回溯夜间轮提交，把提交信息里点名的**代码符号**与该笔提交的**实际 diff**对账：
//     · 该符号在本笔 diff 的 .js/.mjs **新增代码行**（剥注释后）里出现 ⇒ 已落盘，不报；
//     · 在本笔 diff 的**删除行**里出现 ⇒ 删除侧命中（声称的是"删掉/改掉"），单列不报；
//     · 在本笔的**父提交** tests 代码里已存在 ⇒ 引用既有符号（不是"本轮新增物"），单列不报；
//     · 其余 ⇒ **声称未落盘**，逐条点名。
//
// ★ 两条降噪判据各自咬一款假红（都是先实测再定的，不是拍脑袋）：
//   ① 不收**文件路径**类声称：日志里提到某个文件，往往是"它被自动改动、本轮已还原"或
//      "点名挂账、故意不改"（实测 xinhun-death-case.js / 8007-ai-pack-config.js /
//      9004static-scan.js 全属此类）⇒ 收了就是纯噪音，把真信号淹掉。
//   ② 必须在**剥注释之后**的代码里找，且不认 .md：否则日志散文里写一句 RE_IMPORT_TRUTH
//      就把声称"兑现"了 —— 这正是第 149 轮立的老规矩（注释里的东西不算真值）与
//      第 151 轮牙A、第 152 轮那款病的同一处伤口。证据来源必须可靠，否则机制形同虚设。
//
// 挂 OBSERVES 而非 CHECKS：与第 147/148/149/151 轮同一取舍 —— 挂 CHECKS 会让体检分母
//   24 变 25，须拍板；挂观察项不改分母，结论照常打出来供研判。哪天拍板开红，挪进
//   CHECKS 即可，本件逻辑一个字不用改（退码已在自证失败时为 1）。
//
// 棘轮 CLAIM_MISS_RATCHET = 1：首次点名的实测基线（第 151 轮那笔 RE_IMPORT_TRUTH）。
//   ★ 只降不抬：新增一笔"声称未落盘"立刻报超棘轮。要抬须拍板并写明理由。
import { execFileSync, execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    VER as TRUTH_VER, selfCheck as truthSelfCheck, stripCommentsMapped
} from './_lib/static-truth-slice.mjs';

const VER = 'tests/commit-claim-audit.mjs V1.3.0';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

/** 回溯基线：第 99 轮（git log 里能找到的最早夜间轮提交） */
const BASE = '8fc478e1';

/** 声称点提取：全大写常量（必须含下划线）与 camelCase 标识符 —— 只收"代码符号"这一形态。
 *  ★ 常量必须含下划线（RE_IMPORT_TRUTH / DUP_FN_RATCHET 命中，而 "PASS159" 这类
 *    "英文大写词 + 数字"的粘连不命中）：实测这类粘连占噪音的多数，且从不指向真声称。 */
const RE_CONST = /\b[A-Z][A-Z0-9]*_[A-Z0-9_]{3,}\b/g;
const RE_CAMEL = /\b[a-z][a-zA-Z0-9]{3,}[A-Z][A-Za-z0-9]{2,}\b/g;

/**
 * 「真漏」条数棘轮上限（只降不抬；要抬须拍板并写明理由）。
 * ★ 只约束真漏桶（该符号当前 HEAD 代码里存在 ⇒ 它本该落盘却漏了），
 *   不约束"疑似打桩样本"桶：打桩是每轮验牙的常态（牙E 的 dupProbeFn152、牙的探针函数
 *   还原后本就不该留在代码里），给它设棘轮等于天天被顶穿，属自找假红。
 */
export const CLAIM_MISS_RATCHET = 1;

const RE_NIGHT = /夜间第(\d+)轮/;
const RE_PLAIN = /第(\d+)轮/;

/**
 * ★ 已知真相（ground truth）：第 151 轮那笔提交声称"判据收紧为 RE_IMPORT_TRUTH"却没进提交，
 *   第 152 轮人工 grep 才发现，本件的存在理由就是它。把它钉成端到端断言：
 *   扫描 → 提取 → 落盘判据 → 豁免 → 分桶 → 棘轮这条链**任何一环**被改坏（放宽、改恒值、
 *   改成不调用），这一条都会在真漏桶里消失 ⇒ 立刻报。
 *   ★ 为什么必须在真数据上钉一条，而不是只咬单个函数：只咬函数咬不住"调用方到底有没有
 *   真的调用它"（第 152 轮牙F 那款病："拿被检查的东西自己来证明自己"的邻近形态）。
 */
export const KNOWN_TRUTH = { round: 151, token: 'RE_IMPORT_TRUTH' };

/**
 * ★ 端到端守门人的两条通道（第 154 轮补上，专为第 153 轮牙K 那个洞）。
 *   牙K 的实证：把端到端断言的计数整段关掉 ⇒ 不产生任何信号 ⇒ 守门者被关掉这件事
 *   本身没人守。单条断言守不住"自己还在不在"，所以做成两条**物理分离**的通道，
 *   各自把结果登记进 guard 对象，由第三个位置（guardCheck）统一校验：
 *     · indep —— 独立复算：不读真漏桶，自己重新取那笔提交的 diff 再判一遍（置于扫描之前）；
 *     · bucket —— 桶内命中：沿用原断言，在扫描产出的真漏桶里找（置于扫描之后）。
 *   ★ 关掉任一条 ⇒ 该键缺失 ⇒ guardCheck 报"通道未执行"；两条都关 ⇒ 报两条。
 *   残余边界（如实记）：连同 guardCheck 一起关掉则无人守 —— 这是任何自检的固有边界，
 *   本件能做的是把三条语句放在文件三个不同位置，提高"一次全关掉"的代价。
 */
export const GUARD_CHANNELS = ['indep', 'bucket'];

/**
 * 通道 indep：独立复算已知真相（纯函数，样本由调用方注入，自证直接喂假数据）。
 * opts = { known, getShow: (round)=>{msg,files}|null, headHas, isPreExisting }
 * ★ 为什么要独立复算一遍，而不是只在结果桶里找：结果桶是"整条链的输出"，
 *   链任一环被改坏它都会静默变空（第 153 轮牙E 已经实证过一次）。
 */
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

/**
 * 守门人校验（第三个位置）：两条通道都必须**执行过且命中**。
 * ★ 缺键与未命中分开报：缺键 = 有人把断言整段关掉了（牙K 那款），
 *   未命中 = 断言还在跑但链条断了（牙E 那款）—— 两款病的修法不同，不能混成一条。
 */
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

/** 从提交信息里提取"声称点"（去重、排序） */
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

/**
 * 单笔提交的对账（纯函数，自证直接喂样本，不需要真 git）。
 * opts = { msg, files:[{path, added:[], removed:[]}], isPreExisting: (token)=>bool,
 *          strip: 是否剥注释（默认 true，关掉=退化成"注释也算落盘"的宽口径）,
 *          usePre: 是否认"既有符号"豁免（默认 true） }
 * 返回 { miss:[], removedHit:[], preHit:[], landed:[] }
 */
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

/** 解析 `git show --unified=0` 的输出为 { msg, files:[{path,added,removed}] } */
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

// #218：异步版 git（供提交对账并发池用；与 git() 同参数/同 maxBuffer）。
function gitAsync(args) {
    return new Promise((resolve, reject) => {
        execFile('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 }, (err, stdout) => {
            if (err) reject(err); else resolve(stdout);
        });
    });
}

/**
 * #228：一次 `git cat-file --batch` 取多个 <treeish>:<path> 的内容（原逐文件 git show）。
 * 入参/返回均按 paths 顺序对齐；某路径在 tree 里不存在时对应 null。
 */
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

// 异步版：保持并发池不被同步 spawn 阻塞；stdin 一次喂完。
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

/**
 * #228：一次 `git log --no-walk` 取全部入选提交的完整消息（原逐笔 `git show --format=%B`）。
 * 返回 Map<hash, msg>；取不到的 hash 不在表里，由调用方退回逐笔 git show。
 */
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

/**
 * #228：一次 `git diff-tree --stdin` 取全部入选提交的 diff（原逐笔 `git show --unified=0`）。
 * 输出形如 `<hash>\n<diff>`（--pretty 打 \x01 前缀）；路径过滤与原口径一致（tests/ + tools/）。
 * 返回 Map<hash, files[]>；缺少的 hash 由调用方退回逐笔 git show。
 */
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

/** 取夜间轮提交清单（每轮只取最新一笔，跳过 merge 提交） */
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

/**
 * 该符号在指定 tree-ish 的代码文件里是否已存在（带缓存）。
 * ★ 范围是全仓 .js/.mjs 而不只是 tests/：提交信息里点名的既有符号常常住在主代码
 *   （实测 butterflyHostDead / xuanmingDot / previewHeal / auraApply / emitEvent /
 *   unityApplyOp 全在 core/、modules/ 一侧）—— 只查 tests/ 会把"引用既有主代码符号"
 *   误报成"声称未落盘"，噪音一多真信号就被淹了。
 * #218 耗时治理：可选第二参 tokens[] 一次 git grep 批量预取（多 -e 同 OR 语义），
 *   候选文件内容按 treeish 缓存、只 git show 一次；单 token 查询仍逐字同旧口径。
 */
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

// ---------------------------------------------------------------------------
// 自证：本件的判据本身必须被咬过（第 152 轮立的规矩：机制守护机制，只有把口径钉进自证一条路）
// ---------------------------------------------------------------------------
export function selfCheck() {
    const fails = [];
    const md = (t) => ({ path: 'tests/体检迭代日志.md', added: ['（散文里提到 ' + t + '）'], removed: [] });
    const code = (t) => ({ path: 'tests/x.mjs', added: ['export const ' + t + ' = 1;'], removed: [] });
    const cmt = (t) => ({ path: 'tests/x.mjs', added: ['// 收紧为 ' + t + '，只认 import'], removed: [] });
    const blk = (t) => ({ path: 'tests/x.mjs', added: ['/* 收紧为', '   ' + t + ' 只认 import', '*/'], removed: [] });

    // ① 声称新增、但只写在 .md 散文里 ⇒ 必须报（本件存在的全部理由）
    let r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_A，已落盘', files: [md('ZZZ_CLAIM_A')] });
    if (!r.miss.includes('ZZZ_CLAIM_A')) fails.push('自证①失效：只在 .md 散文里出现的声称未被点名');

    // ② 声称新增、只写在 .mjs 的行注释里 ⇒ 必须报（剥注释必须生效，否则注释抄一句就"兑现"）
    r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_B，已落盘', files: [cmt('ZZZ_CLAIM_B')] });
    if (!r.miss.includes('ZZZ_CLAIM_B')) fails.push('自证②失效：行注释里的声称被当成已落盘（第 149 轮那款病原样复发）');

    // ③ 声称新增、只写在 .mjs 的块注释里 ⇒ 必须报（同款病的第二种写法）
    r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_G，已落盘', files: [blk('ZZZ_CLAIM_G')] });
    if (!r.miss.includes('ZZZ_CLAIM_G')) fails.push('自证③失效：块注释里的声称被当成已落盘');

    // ④ 声称新增、且真在 .mjs 代码里 ⇒ 必须不报（防剥注释误伤真代码）
    r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_C，已落盘', files: [code('ZZZ_CLAIM_C')] });
    if (r.miss.includes('ZZZ_CLAIM_C')) fails.push('自证④失效：真代码里的声称被误报未落盘（剥注释误伤）');

    // ⑤ 引用既有符号（父提交已有）⇒ 必须不报，且归到 preHit
    const pre = (t) => t === 'ZZZ_CLAIM_D';
    r = auditCommitClaims({ msg: '改前改后 ZZZ_CLAIM_D 输出逐字一致', files: [md('ZZZ_CLAIM_D')], isPreExisting: pre });
    if (r.miss.includes('ZZZ_CLAIM_D')) fails.push('自证⑤失效：引用既有符号被误报未落盘');
    if (!r.preHit.includes('ZZZ_CLAIM_D')) fails.push('自证⑤失效：既有符号未归入 preHit 桶（透明度缺失）');

    // ⑥ 咬"既有符号豁免"：把它关掉 ⇒ ⑤ 必须立刻报（否则豁免形同虚设）
    r = auditCommitClaims({ msg: '改前改后 ZZZ_CLAIM_D 输出逐字一致', files: [md('ZZZ_CLAIM_D')], isPreExisting: pre, usePre: false });
    if (!r.miss.includes('ZZZ_CLAIM_D')) fails.push('自证⑥失效：关掉既有符号豁免后仍未报 ⇒ 豁免未被咬住');

    // ⑦ 咬"剥注释"：把它关掉 ⇒ ② 必须不报（宽口径复活，正是第 151 轮那款病）
    r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_B，已落盘', files: [cmt('ZZZ_CLAIM_B')], strip: false });
    if (r.miss.includes('ZZZ_CLAIM_B')) fails.push('自证⑦失效：剥注释关掉后反而报了 ⇒ 咬的方向反了');
    r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_B，已落盘', files: [code('ZZZ_CLAIM_B')], strip: false });
    if (r.miss.includes('ZZZ_CLAIM_B')) fails.push('自证⑦失效：宽口径下真代码里的声称被误报');

    // ⑧ 咬"声称点提取"：提取环节必须是承重的 —— 改坏（要求 ≥30 字符）就提不出来 ⇒ 本条自证立刻报
    const msgA = '收紧为 ZZZ_CLAIM_A，已落盘';
    if (!extractClaims(msgA).includes('ZZZ_CLAIM_A')) {
        fails.push('自证⑧失效：声称点提取正则没抓到样本 ⇒ 提取环节退化未被发现');
    }
    if (extractClaims(msgA, { reConst: /\b[A-Z][A-Z0-9_]{29,}\b/g }).includes('ZZZ_CLAIM_A')) {
        fails.push('自证⑧失效：提取正则改坏后照样抓到样本 ⇒ 本条咬不住退化（样本不构成风险）');
    }

    // ⑫ 咬"常量必须含下划线"这条降噪判据：退回宽口径（只要 ≥6 位大写）⇒ "PASS159" 这类
    //    "英文大写词 + 数字"的粘连会被当成声称点 ⇒ 实测它会凭空多报一条假红，真信号被淹。
    if (extractClaims('实测 PASS159 条判据分支逐字一致').includes('PASS159')) {
        fails.push('自证⑫失效：无下划线的粘连词（PASS159）被当成声称点 ⇒ 噪音判据被放宽');
    }

    // ⑨ 咬"删除侧命中"：声称的是删掉某符号 ⇒ 归 removedHit，不报未落盘
    r = auditCommitClaims({ msg: '删除 ZZZ_CLAIM_E 手写第二份', files: [{ path: 'tests/x.mjs', added: [], removed: ['function ZZZ_CLAIM_E() {'] }] });
    if (r.miss.includes('ZZZ_CLAIM_E')) fails.push('自证⑨失效：删除侧命中的声称被误报未落盘');
    if (!r.removedHit.includes('ZZZ_CLAIM_E')) fails.push('自证⑨失效：删除侧命中未单独成桶');

    // ⑪ 咬"分桶依据"（HEAD 侧存在性）：这一条决定真漏会不会被静默归进打桩桶（第 152 轮那款病的同一处伤口）
    //    两端都要咬：恒判"不存在" ⇒ 真漏全被洗掉；恒判"存在" ⇒ 打桩桶形同虚设、棘轮天天被顶穿。
    const headHas = makeExisting('HEAD');
    if (!headHas('DUP_FN_RATCHET')) {
        fails.push('自证⑪失效：HEAD 侧存在性判据说「HEAD 代码里没有 DUP_FN_RATCHET」⇒ 真漏会被静默归进打桩桶');
    }
    // ★ 不存在的样本必须**拼接**构造：整串写死在本件代码里的话，它自己就在 HEAD 代码里存在了
    //   ⇒ 判据判"存在" ⇒ 自证自己把自己绊倒（第 153 轮当场自伤第二次；与第 152 轮牙F
    //   "拿被检查的东西自己来证明自己"同一款）。拼接后源码里不出现完整串，样本依旧确定。
    const NOT_EXIST = 'ZZZ_NOT_EXIST_' + String(153);
    if (headHas(NOT_EXIST)) {
        fails.push('自证⑪失效：HEAD 侧存在性判据说「HEAD 代码里有 ' + NOT_EXIST + '」⇒ 打桩桶形同虚设');
    }

    // ⑬ 咬"存在性判据必须剥注释"：ZZZ_COMMENT_ONLY_153 只写在本件的注释里（见下方注释行），
    //    代码里没有 ⇒ 必须判"不存在"。★ 否则注释里复述一句历史条目，就会把那条从
    //    "疑似打桩"升格成"真漏"（第 153 轮当场自伤实证，元凶正是注释里的 dupProbeFn152）。
    //    样本硬编码、独立于被检查对象 —— 第 152 轮牙F 立的规矩：不能拿被检查的东西自己证明自己。
    // ★ 样本同样必须拼接构造：若把完整串写进 `headHas('...')` 这个**字符串字面量**里，
    //   它就根本不在注释里、而是在代码里 ⇒ 剥注释也删不掉 ⇒ 判据判"存在" ⇒ 自证自己把自己绊倒
    //   （第 153 轮自伤三之后又踩一次，两次都是同一款：自证样本写在自证代码里 = 自指污染）。
    //   拼接后代码里没有完整串，完整串只活在下方的注释行里 —— 这才是本条要验的"真风险形态"。
    const COMMENT_ONLY = 'ZZZ_COMMENT_ONLY_' + String(153);
    if (headHas(COMMENT_ONLY)) {
        fails.push('自证⑬失效：只写在注释里的 ' + COMMENT_ONLY + ' 被判为「HEAD 代码里存在」⇒ 存在性判据被注释污染');
    }
    // ZZZ_COMMENT_ONLY_153 —— 这就是那条自证样本本体：它只存在于本行注释里，代码里没有。

    // ⑩ 咬"代码文件限定"：.md 之外的非代码文件（如 .json）新增行命中不算落盘（少收不是错收）
    r = auditCommitClaims({ msg: '收紧为 ZZZ_CLAIM_F，已落盘', files: [{ path: 'tests/baselines/x.json', added: ['"ZZZ_CLAIM_F": 1'], removed: [] }] });
    if (!r.miss.includes('ZZZ_CLAIM_F')) fails.push('自证⑩失效：非代码文件里的字样被当成已落盘');

    // ⑭ 咬"守门人校验"本身：两条通道都**没登记** ⇒ 必须报两条"未执行"
    //    （第 153 轮牙K：关掉端到端断言整段，实测零信号 ⇒ 守门者被关掉没人守）
    for (const empty of [{}, { indep: { ran: true, hit: true } }, { bucket: { ran: true, hit: true } }]) {
        const gf = guardCheck(empty);
        const want = Object.keys(empty).length === 2 ? 0 : (Object.keys(empty).length === 1 ? 1 : 2);
        if (gf.length !== want) {
            fails.push('自证⑭失效：guardCheck 对 ' + JSON.stringify(Object.keys(empty))
                + ' 报了 ' + gf.length + ' 条（应为 ' + want + ' 条）⇒ 守门人校验本身没咬住缺通道');
        }
    }

    // ⑮ 咬"守门人不许恒绿"：通道登记了但没真跑（ran=false）⇒ 必须报
    if (guardCheck({ indep: { ran: false, hit: true }, bucket: { ran: true, hit: true } }).length !== 1) {
        fails.push('自证⑮失效：通道 ran=false 未被点名 ⇒ 光登记不算跑过');
    }

    // ⑯ 咬"独立复算不许恒命中"：把已知真相那笔喂成"符号其实已落盘" ⇒ 必须判未命中
    //    ★ 这是防止有人把 endToEndGuard 改成 return { ran:true, hit:true } 抄近路
    const gLanded = endToEndGuard({
        known: KNOWN_TRUTH,
        getShow: () => ({ msg: '收紧为 ' + KNOWN_TRUTH.token, files: [{ path: 'tests/x.mjs', added: ['const ' + KNOWN_TRUTH.token + ' = 1;'], removed: [] }] }),
        headHas: () => true
    });
    if (gLanded.hit !== false) fails.push('自证⑯失效：已知真相被喂成"已落盘"仍判命中 ⇒ 独立复算恒真，形同虚设');

    // ⑰ 咬"独立复算不许吞掉取样失败"：getShow 取不到那笔 ⇒ ran 仍为真但必须判未命中
    const gNull = endToEndGuard({ known: KNOWN_TRUTH, getShow: () => null, headHas: () => true });
    if (gNull.ran !== true || gNull.hit !== false) {
        fails.push('自证⑰失效：取不到提交时独立复算未如实报未命中 ⇒ 断链被静默吞掉');
    }

    // ⑱ 咬"独立复算不许赖掉分桶依据"：符号确实未落盘但 HEAD 里也没有 ⇒ 必须判未命中
    const gNoHead = endToEndGuard({
        known: KNOWN_TRUTH,
        getShow: () => ({ msg: '收紧为 ' + KNOWN_TRUTH.token, files: [{ path: 'tests/体检迭代日志.md', added: ['散文提到 ' + KNOWN_TRUTH.token], removed: [] }] }),
        headHas: () => false
    });
    if (gNoHead.hit !== false) fails.push('自证⑱失效：HEAD 侧不存在时仍判命中 ⇒ 分桶依据被绕过，真漏会被洗进打桩桶');

    return fails;
}

async function main() {
    // 公共件自证：本件的"剥注释"全部建立在它的口径上，它自己歪了则本件结论一并作废
    const scFails = selfCheck();
    for (const f of scFails) console.log('❌ 本件自证：' + f);
    const truthFails = truthSelfCheck();
    for (const f of truthFails) console.log('❌ 公共件自证：' + f);

    const commits = listNightCommits();
    const atHead = makeExisting('HEAD');

    // ★ 守门人通道一（独立复算，置于扫描之前）：它不读扫描结果，自己重新取那笔提交的
    //   diff 判一遍 ⇒ 扫描/分桶那整条链被改坏，这一条照样能独立复现第 151 轮那笔真漏。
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
    // #218 耗时治理：逐笔提交的 git show / git grep / git show:<path> 原为全串行（~100s），改异步并发池
    //   （默认 6 路，AUDIT_JOBS 可覆盖）。三阶段口径与串行版一致：①并发取 diff+parseShow；
    //   ②并发按本笔声称点批量 git grep 父树、候选文件取内容剥注释判存在；③仍按 commits 原顺序汇总。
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
    // #228：diff 与消息各一次进程批量取（原逐笔 git show），取不到的 hash 才退回逐笔 show。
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
        // #228：只查"未落盘候选"（既不在新增代码、也不在删除行）——原先把全部声称点都拿去 grep 父树；
        //   最终判据仍由下方 auditCommitClaims 复算，口径不变，只是把必然不走的查询省掉。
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
    // #228：HEAD 侧存在性一次批量 grep 覆盖全部待分桶 token（原逐 token 各起一次 grep）。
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
    // ★ 守门人通道二（桶内命中，置于扫描之后）：已知真漏必须仍在真漏桶里（钉住整条链）。
    const knownHit = real.some(x => x.round === KNOWN_TRUTH.round && x.token === KNOWN_TRUTH.token);
    guard.bucket = {
        ran: true, hit: knownHit,
        why: '已知真漏「第' + KNOWN_TRUTH.round + '轮 ' + KNOWN_TRUTH.token
            + '」没落在真漏桶 ⇒ 扫描/提取/落盘判据/豁免/分桶任一环断了，本件等于没在抓它'
    };
    // ★ 两通道的"都在且都命中"由第三个位置统一校验（见 guardCheck）：缺通道 = 断言被整段关掉。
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
