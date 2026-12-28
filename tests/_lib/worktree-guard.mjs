export const VER = 'tests/_lib/worktree-guard.mjs V1.0.2';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GIT_CANDIDATES = process.platform === 'win32'
    ? ['git', 'D:/Git/bin/git.exe', 'D:/Git/cmd/git.exe', 'C:/Program Files/Git/cmd/git.exe', 'C:/Program Files (x86)/Git/cmd/git.exe']
    : ['git', '/usr/bin/git', '/usr/local/bin/git', '/opt/homebrew/bin/git'];
let _gitExe;
function resolveGit() {
    if (_gitExe !== undefined) return _gitExe;
    for (const c of GIT_CANDIDATES) {
        try {
            execFileSync(c, ['--version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
            _gitExe = c;
            return c;
        } catch { /* 试下一个 */ }
    }
    _gitExe = null;
    return null;
}
function gitOut(cwd, args) {
    const exe = resolveGit();
    if (!exe) {
        return { ok: false, out: '', err: '找不到 git 可执行文件（PATH 与常见安装路径都没有；请把 git 目录加进 PATH 后再跑）' };
    }
    try {
        return { ok: true, out: String(execFileSync(exe, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })).trim() };
    } catch (e) {
        const stderr = e && e.stderr ? String(e.stderr).trim() : '';
        return { ok: false, out: '', err: (e && e.message ? e.message : String(e)) + (stderr ? ' | ' + stderr : '') };
    }
}
function resolveRoot(hint) {
    const start = hint ? path.dirname(fileURLToPath(hint)) : process.cwd();
    const r = gitOut(start, ['rev-parse', '--show-toplevel']);
    return r.ok ? r.out : path.resolve(start, '..');
}
export function evaluateWorktree(input) {
    const { statusOk, statusOut = '', statusErr = '', ahead = 0, behind = 0, hasRemote = false, remoteRef = null } = input || {};
    const reasons = [];
    const notes = [];
    const changed = [];
    if (!statusOk) {
        reasons.push('无法读取工作树状态：' + (statusErr || '(unknown)'));
    } else if (statusOut) {
        const lines = statusOut.split(/\r?\n/).filter(Boolean);
        for (const l of lines) changed.push(l.slice(0, 120));
        reasons.push('工作树存在未提交改动 ' + lines.length + ' 项（含主代码/测试/未跟踪的 WIP 皆会导致引擎回放失真）');
    }
    const tipDrift = !!hasRemote && (ahead !== 0 || behind !== 0);
    if (tipDrift) {
        notes.push('HEAD 与远端 tip(' + remoteRef + ') 不一致：ahead ' + ahead + ' / behind ' + behind
            + '（干净树上属正常：锁历史提交或本地领先/落后；仅提示，不影响结论）');
    }
    const dirty = reasons.length > 0;
    return { dirty, clean: !dirty, reasons, notes, changed, tipDrift };
}
export function checkWorktreeClean(hint) {
    const root = resolveRoot(hint);
    const headR = gitOut(root, ['rev-parse', '--short', 'HEAD']);
    const head = headR.ok ? headR.out : '(unknown)';
    const st = gitOut(root, ['status', '--porcelain']);
    let remoteRef = null;
    let ahead = 0, behind = 0, hasRemote = false;
    const candidates = ['@{u}', 'gh-ssh/main', 'gitee/main', 'origin/main'];
    for (const ref of candidates) {
        const r = gitOut(root, ['rev-parse', '--verify', '--quiet', ref]);
        if (r.ok && r.out) { remoteRef = ref; break; }
    }
    if (remoteRef) {
        const diff = gitOut(root, ['rev-list', '--left-right', '--count', 'HEAD...' + remoteRef]);
        if (diff.ok) {
            const parts = diff.out.split(/\s+/);
            ahead = parseInt(parts[0], 10) || 0;
            behind = parseInt(parts[1], 10) || 0;
            hasRemote = true;
        }
    }
    const judged = evaluateWorktree({ statusOk: st.ok, statusOut: st.out, statusErr: st.err, ahead, behind, hasRemote, remoteRef });
    return {
        ...judged,
        root, head, remoteRef,
        remoteAhead: hasRemote ? (ahead !== 0 || behind !== 0) : null
    };
}
export function warnIfDirty(g, opts) {
    const label = (opts && opts.label) || '本脚本';
    const maxShow = (opts && opts.maxShow) || 8;
    if (!g || !g.dirty) return g;
    console.log('⚠️  脏树警告（' + label + '）—— 当前运行环境不干净，以下结论**不可作为恒空转/假绿/覆盖不足的判定依据**：');
    for (const r of g.reasons) console.log('    · ' + r);
    for (const n of (g.notes || [])) console.log('    · 提示：' + n);
    if (g.head) console.log('    · HEAD=' + g.head + (g.remoteRef ? '  远端参照=' + g.remoteRef : '  远端参照=（无可用远端 ref，跳过 tip 对比）'));
    if (g.changed && g.changed.length) {
        console.log('    · 改动明细（前 ' + Math.min(maxShow, g.changed.length) + ' 项）：');
        for (const c of g.changed.slice(0, maxShow)) console.log('      ' + c);
        if (g.changed.length > maxShow) console.log('      … 其余 ' + (g.changed.length - maxShow) + ' 项略');
    }
    console.log('    · 处置：在干净的 detached worktree（git status --porcelain 为空）复跑后再下结论；叠 WIP 的主树结论一律作废。');
    return g;
}
function selftest() {
    const cases = [
        { name: 'A 干净树锁当前 tip', in: { statusOk: true, statusOut: '', hasRemote: true, ahead: 0, behind: 0, remoteRef: 'gh-ssh/main' }, dirty: false },
        { name: 'B 干净树锁历史提交(behind 1)', in: { statusOk: true, statusOut: '', hasRemote: true, ahead: 0, behind: 1, remoteRef: 'gh-ssh/main' }, dirty: false },
        { name: 'C 干净树本地领先(ahead 1)', in: { statusOk: true, statusOut: '', hasRemote: true, ahead: 1, behind: 0, remoteRef: 'gh-ssh/main' }, dirty: false },
        { name: 'D 干净树无远端 ref', in: { statusOk: true, statusOut: '', hasRemote: false }, dirty: false },
        { name: 'E 脏树有 WIP（拒绝路径不放宽）', in: { statusOk: true, statusOut: ' M core/210-battle-round.js\n M tools/8004-toolkit.html', hasRemote: true, ahead: 0, behind: 0, remoteRef: 'gh-ssh/main' }, dirty: true },
        { name: 'F 状态读取失败（不吞异常）', in: { statusOk: false, statusErr: 'fatal: not a git repository' }, dirty: true }
    ];
    let bad = 0;
    for (const c of cases) {
        const r = evaluateWorktree(c.in);
        const ok = r.dirty === c.dirty;
        if (!ok) bad++;
        console.log((ok ? '  ✅ ' : '  ❌ ') + c.name + ' → dirty=' + r.dirty + '（期望 ' + c.dirty + '）');
    }
    const b = evaluateWorktree(cases[1].in);
    const okNotes = b.tipDrift && b.notes.length === 1 && b.reasons.length === 0;
    if (!okNotes) bad++;
    console.log((okNotes ? '  ✅ ' : '  ❌ ') + 'G tip 漂移降级为 notes，reasons 为空');
    console.log(bad ? '结论：' + bad + ' 项自证失败' : '结论：7/7 自证通过（干净树不误判、脏树不放宽、信息不丢）');
    return bad ? 1 : 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    if (process.argv.includes('--selftest')) process.exit(selftest());
}
