export const VER = 'tests/health-rules/9159-rewind-snapshot-restore-runtime.js V1.1.1';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isSpawnEnvFailure, isEnvSkipOutput, ENV_SKIP_REASON } from '../rewind-probe-sandbox-case.mjs';
import { locateProbeCase, rewindFeatureArchived } from '../_lib/health-rule-helpers.mjs';
const PROBE = locateProbeCase('倒针「回看快照语义 + 退出还原终点」动态探针');
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
let _cached = null;
const EXE = process.env.HC_PROBE_EXE || process.execPath;
function runProbe() {
    if (_cached) return _cached;
    if (!PROBE) {
        _cached = { ok: false, out: '✗ 未按结构锚点定位到探针 case（tests/ 顶层 *.mjs 含唯一标记「倒针「回看快照语义 + 退出还原终点」动态探针」）', skip: null };
        return _cached;
    }
    try {
        const out = execFileSync(EXE, [PROBE], {
            cwd: ROOT,
            encoding: 'utf8',
            timeout: 180000,
            stdio: ['ignore', 'pipe', 'pipe'],
            env: process.env
        });
        _cached = { ok: /RESULT:\s*PASS/.test(out), out: out, skip: null };
    } catch (e) {
        const errOut = String((e && (e.stdout || '')) || '') + String((e && (e.stderr || '')) || '');
        if (isSpawnEnvFailure(e)) {
            _cached = { ok: false, out: errOut, skip: String((e && (e.code || e.errno || e.syscall)) || 'SPAWN_FAILED') };
        } else {
            _cached = { ok: false, out: errOut + ' [exit=' + (e && e.status) + ']' };
        }
    }
    return _cached;
}
export const rule316 = {
    group: '战报与渲染一致性',
    name: '倒针回看快照与退出还原终点(运行时)',
    test: function(ctx, log) {
        const _arch = rewindFeatureArchived();
        if (_arch) {
            console.log('[倒针] 归档态跳过：' + _arch + ' ⇒ 特性恢复后本次判定自动恢复');
            return 'skip';
        }
        const r = runProbe();
        if (r.skip) {
            console.log('[916] ' + ENV_SKIP_REASON + '（' + r.skip + '）⇒ 本项本轮跳过，不计失败');
            return 'skip';
        }
        if (isEnvSkipOutput(r.out)) {
            console.log('[916] ' + ENV_SKIP_REASON + '（探针内部子进程起不来）⇒ 本项本轮跳过，不计失败');
            return 'skip';
        }
        if (!r.ok) {
            const tail = (r.out || '').split('\n').filter(l => /✗|RESULT|Error/i.test(l)).slice(-6).join(' | ');
            return { fail: true, msg: '倒针快照/还原探针未通过（回看看到进场后的内容，或退出后停在回看位置/倍速没还原）：' + (tail || '无输出') };
        }
        return { fail: false, msg: '运行时探针 PASS：回看进度定格在进场那一刻 / 退出还原到真实战场那一步 / 回看态与倍速全还原（4 条反向样本全红）' };
    }
};
