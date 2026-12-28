export const VER = 'tests/health-rules/9158-rewind-gate-park-runtime.js V1.1.1';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isSpawnEnvFailure, isEnvSkipOutput, ENV_SKIP_REASON } from '../rewind-probe-sandbox-case.mjs';
import { locateProbeCase, rewindFeatureArchived } from '../_lib/health-rule-helpers.mjs';
const PROBE = locateProbeCase('倒针「推进闸门 + 停泊放行」动态探针');
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
let _cached = null;
const EXE = process.env.HC_PROBE_EXE || process.execPath;
function runProbe() {
    if (_cached) return _cached;
    if (!PROBE) {
        _cached = { ok: false, out: '✗ 未按结构锚点定位到探针 case（tests/ 顶层 *.mjs 含唯一标记「倒针「推进闸门 + 停泊放行」动态探针」）', skip: null };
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
export const rule315 = {
    group: '战报与渲染一致性',
    name: '倒针推进闸门与停泊放行(运行时)',
    test: function(ctx, log) {
        const _arch = rewindFeatureArchived();
        if (_arch) {
            console.log('[倒针] 归档态跳过：' + _arch + ' ⇒ 特性恢复后本次判定自动恢复');
            return 'skip';
        }
        const r = runProbe();
        if (r.skip) {
            console.log('[915] ' + ENV_SKIP_REASON + '（' + r.skip + '）⇒ 本项本轮跳过，不计失败');
            return 'skip';
        }
        if (isEnvSkipOutput(r.out)) {
            console.log('[915] ' + ENV_SKIP_REASON + '（探针内部子进程起不来）⇒ 本项本轮跳过，不计失败');
            return 'skip';
        }
        if (!r.ok) {
            const tail = (r.out || '').split('\n').filter(l => /✗|RESULT|Error/i.test(l)).slice(-6).join(' | ');
            return { fail: true, msg: '倒针闸门/停泊探针未通过（战斗可能在回看背后偷跑，或退出后卡在步首）：' + (tail || '无输出') };
        }
        return { fail: false, msg: '运行时探针 PASS：进场挂闸门且主循环停在步首 / 停住退出保留闸门 / 点「继续」放行 / 「继续播」退出拆闸门（4 条反向样本全红）' };
    }
};
