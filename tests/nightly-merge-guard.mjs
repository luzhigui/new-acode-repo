import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
export const VER = 'tests/nightly-merge-guard.mjs V1.1.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const LOG = path.join(HERE, '体检迭代日志.md');
export function parseNightlyRounds(text) {
    const out = [];
    const re = /^##\s*第\s*(\d+)\s*轮（[^）\n]*夜[^）\n]*）/gm;
    let m;
    while ((m = re.exec(text)) !== null) out.push(Number(m[1]));
    return out;
}
export function parseMergeMarks(text) {
    const out = [];
    for (const line of String(text).split(/\r?\n/)) {
        if (line.includes('`')) continue;
        const m = /^<!--\s*NIGHTLY-MERGED:\s*(\d+)\s*-->\s*$/.exec(line);
        if (m) out.push(Number(m[1]));
    }
    return out;
}
export function parseFetchedRounds(refsText) {
    const out = [];
    const re = /nightly\/(?:第)?(\d+)轮|nightly-(\d+)(?!\d)/g;
    let m;
    while ((m = re.exec(String(refsText))) !== null) out.push(Number(m[1] || m[2]));
    return out;
}
export function parseRemoteRounds(lsText) {
    const out = [];
    const re = /refs\/heads\/nightly\/(?:第)?(\d+)轮/g;
    let m;
    while ((m = re.exec(String(lsText))) !== null) out.push(Number(m[1]));
    return out;
}
export function judge(sig) {
    const reasons = [];
    const maxOf = arr => (arr.length ? Math.max(...arr) : 0);
    const latest = maxOf([sig.latestNightly ?? 0]);
    const merged = maxOf([sig.mergedUpTo ?? 0]);
    const fetched = maxOf([sig.fetchedUpTo ?? 0]);
    const remote = sig.remoteUpTo;
    const required = Math.max(latest, Number.isFinite(remote) ? remote : 0);
    if (!sig.logOk) reasons.push('读不到 tests/体检迭代日志.md —— 无法核对夜间轮次（fail-closed）');
    if (!sig.gitOk) reasons.push('git for-each-ref 不可用 —— 无法核本地已取回分支（fail-closed）');
    if (sig.logOk && latest === 0) reasons.push('日志里解析不到任何「## 第 N 轮（…夜间…）」标题 —— 解析器可能已腐烂');
    if (sig.logOk && latest > 0 && merged === 0) {
        reasons.push(`日志已有夜间第 ${latest} 轮，但没有任何合入登记 —— 成果是否进过主线无从证明`);
    }
    if (merged > 0 && merged < required) {
        reasons.push(`合入登记只到第 ${merged} 轮，落后于应有轮次 ${required}`
            + (Number.isFinite(remote) && remote > latest ? `（远端已推到第 ${remote} 轮，本地日志还没这轮）` : '（日志里已有更新的夜间轮）'));
    }
    if (sig.gitOk && latest > 0 && fetched < latest) {
        reasons.push(`本地只取回到 nightly 第 ${fetched} 轮，落后于日志第 ${latest} 轮 —— 先 git fetch gitee 的夜间分支`);
    }
    if (sig.gitOk && merged > 0 && merged > fetched) {
        reasons.push(`合入登记写的是第 ${merged} 轮，本地却只取回到第 ${fetched} 轮 —— 登记与取证对不上，不许凭空登记`);
    }
    return { ok: reasons.length === 0, reasons, required };
}
function selftest() {
    const fails = [];
    const check = (name, sig, wantOk) => {
        const got = judge(sig);
        if (got.ok !== wantOk) fails.push(`${name}（期望 ${wantOk ? 'PASS' : 'FAIL'}，实得 ${got.ok ? 'PASS' : 'FAIL'}）`);
    };
    const base = { latestNightly: 189, mergedUpTo: 189, fetchedUpTo: 189, remoteUpTo: 189, gitOk: true, logOk: true };
    check('Z1 全同步必过', base, true);
    check('Z2 无合入登记必咬', { ...base, mergedUpTo: 0 }, false);
    check('Z3 登记落后一轮必咬', { ...base, mergedUpTo: 188 }, false);
    check('Z4 本地 refs 落后必咬', { ...base, fetchedUpTo: 184 }, false);
    check('Z5 远端新推一轮、日志还没合入必咬', { ...base, remoteUpTo: 190 }, false);
    check('Z6 登记超过本地已取回必咬', { ...base, fetchedUpTo: 188 }, false);
    check('Z7 git 不可用必咬（fail-closed）', { ...base, gitOk: false }, false);
    check('Z8 日志读不到必咬（fail-closed）', { ...base, logOk: false }, false);
    check('Z9 日志解析不出夜间轮必咬', { ...base, latestNightly: 0 }, false);
    check('Z10 离线（远端探测不到）不误伤', { ...base, remoteUpTo: null }, true);
    const log = [
        '## 第 185 轮（2026-11-07 夜间 · V9 双通道轮）',
        '## 第 189 轮（2026-11-08 夜间 · V9 双通道轮）',
        '## 合并轮（2026-11-08 白天会话）',
        '<!-- NIGHTLY-MERGED: 189 -->',
    ].join('\n');
    if (Math.max(...parseNightlyRounds(log)) !== 189) fails.push('Z11 夜间轮标题解析错（把白天合并轮也算进去）');
    if (Math.max(...parseMergeMarks(log)) !== 189) fails.push('Z12 合入登记解析错');
    const decoy = [
        '<!-- NIGHTLY-MERGED: 999 -->  ← 这只是说明文字里的样例',
        '`<!-- NIGHTLY-MERGED: 999 -->`',
        '  <!-- NIGHTLY-MERGED: 999 -->',
        '<!-- NIGHTLY-MERGED: 12 -->',
    ].join('\n');
    if (parseMergeMarks(decoy).length !== 1 || parseMergeMarks(decoy)[0] !== 12) {
        fails.push('Z13 防自命中失效：解释文字/反引号/缩进行被当成了真登记');
    }
    if (Math.max(...parseFetchedRounds('gitee/nightly/第189轮\ngitee/nightly-188\ngitee/main')) !== 189) {
        fails.push('Z14 本地 refs 两种形态解析错');
    }
    if (Math.max(...parseRemoteRounds('abc\trefs/heads/nightly/第190轮\ndef\trefs/heads/nightly/第189轮')) !== 190) {
        fails.push('Z15 远端轮号解析错');
    }
    const mixed = [
        '## 第 209 轮（2026-11-07 夜间 · V9 双通道轮）',
        '## 第 232 轮（2026-11-17 夜）',
        '## 第 233 轮（2026-11-17 白天接力）',
        '## 合并轮（2026-11-16 夜）',
    ].join('\n');
    const parsed = parseNightlyRounds(mixed).sort((a, b) => a - b);
    if (parsed.length !== 2 || parsed[0] !== 209 || parsed[1] !== 232) {
        fails.push('Z16/Z17 夜间标题简写解析错：期望认出[209,232]（长写夜间+简写夜）、不认白天接力/合并轮，实得[' + parsed.join(',') + ']');
    }
    if (fails.length) {
        console.log('❌ 自证牙失败 ' + fails.length + ' 条：' + fails.join('；'));
        return 1;
    }
    console.log('✅ 自证牙 17 条全咬住（Z1 同步 / Z2 缺登记 / Z3 登记落后 / Z4 本地落后 / Z5 远端领先 / '
        + 'Z6 登记超前 / Z7 无 git / Z8 无日志 / Z9 零夜间轮 / Z10 离线不误伤 / Z11–Z15 解析层与防自命中 / '
        + 'Z16 简写「夜」必认 / Z17 白天接力不误收）');
    return 0;
}
function runGit(args, timeoutMs) {
    try {
        return execFileSync('git', args, {
            cwd: REPO, encoding: 'utf8', timeout: timeoutMs,
            stdio: ['ignore', 'pipe', 'ignore'],
        });
    } catch { return null; }
}
function main() {
    let logText = '';
    try { logText = fs.readFileSync(LOG, 'utf8'); } catch { /* logOk=false 交给 judge */ }
    const logOk = logText.length > 0;
    const refsText = runGit(['for-each-ref', '--format=%(refname:short)', 'refs/remotes/gitee'], 8000);
    const gitOk = refsText !== null;
    let remoteUpTo = null;
    const lsText = runGit(['ls-remote', '--heads', 'gitee', 'refs/heads/nightly/*'], 8000);
    if (lsText !== null) {
        const rr = parseRemoteRounds(lsText);
        remoteUpTo = rr.length ? Math.max(...rr) : 0;
    }
    const sig = {
        latestNightly: logOk ? (parseNightlyRounds(logText).reduce((a, b) => Math.max(a, b), 0)) : 0,
        mergedUpTo: logOk ? (parseMergeMarks(logText).reduce((a, b) => Math.max(a, b), 0)) : 0,
        fetchedUpTo: gitOk ? (parseFetchedRounds(refsText).reduce((a, b) => Math.max(a, b), 0)) : 0,
        remoteUpTo, gitOk, logOk,
    };
    const r = judge(sig);
    console.log('=== 夜间成果合入守门 ' + VER + ' ===');
    console.log('  ① 日志最新夜间轮        : 第 ' + sig.latestNightly + ' 轮');
    console.log('  ② 合入登记最高轮        : ' + (sig.mergedUpTo ? '第 ' + sig.mergedUpTo + ' 轮' : '（无登记）'));
    console.log('  ③ 本地已取回分支最高轮  : ' + (gitOk ? '第 ' + sig.fetchedUpTo + ' 轮' : '（git 不可用）'));
    console.log('  ④ 远端实时最高轮        : ' + (remoteUpTo === null ? '（未探测：离线/超时/未配 gitee 远端，不判红）' : '第 ' + remoteUpTo + ' 轮'));
    if (!r.ok) {
        console.log('RESULT: TRIP —— 有夜间成果没进主线，下列结论勿当作「昨夜没干活」：');
        for (const s of r.reasons) console.log('  · ' + s);
        console.log('  处置：git fetch gitee 的 nightly 分支 → 合并 tests/ 改动 → 在体检迭代日志追加独占一行的合入登记。');
        return 1;
    }
    console.log('RESULT: PASS —— 夜间第 ' + r.required + ' 轮及以前均有合入登记，且本地已取回');
    return 0;
}
if (process.argv.includes('--selftest')) {
    process.exit(selftest());
}
process.exit(main());
