export const VER = 'tests/health-rules/9105-rewind-write-dynamic.js V1.2.0';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { locateProbeCase, rewindFeatureArchived } from '../_lib/health-rule-helpers.mjs';
const PROBE = locateProbeCase('倒针写入面「动态」探针');
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
let _cached = null;
function runProbe() {
    if (_cached) return _cached;
    if (!PROBE) {
        _cached = { ok: false, out: '✗ 未按结构锚点定位到探针 case（tests/ 顶层 *.mjs 含唯一标记「倒针写入面「动态」探针」）' };
        return _cached;
    }
    try {
        const out = execFileSync(process.execPath, [PROBE], {
            cwd: ROOT,
            encoding: 'utf8',
            timeout: 60000,
            stdio: ['ignore', 'pipe', 'pipe']
        });
        _cached = { ok: /RESULT:\s*PASS/.test(out), out: out };
    } catch (e) {
        _cached = {
            ok: false,
            out: String((e && (e.stdout || '')) || '') + String((e && (e.stderr || '')) || '') + ' [exit=' + (e && e.status) + ']'
        };
    }
    return _cached;
}
export const rule254 = {
    group: '战报与渲染一致性',
    name: '回看静默期账本零写入(动态探针)',
    test: function(ctx, log) {
        const _arch = rewindFeatureArchived();
        if (_arch) {
            console.log('[倒针] 归档态跳过：' + _arch + ' ⇒ 特性恢复后本次判定自动恢复');
            return 'skip';
        }
        const r = runProbe();
        if (!r.ok) {
            const tail = (r.out || '').split('\n').filter(l => /✗|RESULT|Error/i.test(l)).slice(-6).join(' | ');
            return { fail: true, msg: '倒针写入探针未通过（回看期间真实账本被写/还原失效）：' + (tail || '无输出') };
        }
        return { fail: false, msg: '动态探针 PASS：回看期间真账本零 set、退出按引用还原、静默态复位' };
    }
};
