// V1.2.0 | 2026-12-27 看板 #469：探针 case 改为公共定位器 health-rule-helpers.locateProbeCase(标记) 按结构锚点枚举定位（去写死 ../*-probe-case.mjs 相对文件名）；判据/输出零改。
// 倒针「快进收尾与取消」（运行时探针）：上一棒自己列的运行时证据空白之三。
// 为什么需要：快进（fastForward）是倒针面板里唯一会自己改画面的入口：把进度一路摆到录制末步，
//   然后在 finally 里 exitReview（真暂停）。这条路径要钉死两处：
//   ① 快进期间必须置 busy（面板据此禁重复操作）；快进完成后必须收敛成「已退出回看 + 真暂停 +
//      倍速还原 + 两份账本按引用还原」；
//   ② **快进的尾巴不得越界动真战场**：用户在快进途中关掉面板（取消）时，尾巴仍会跑
//      syncReviewLog —— 而此时 #log 已经被 exitReview 还原成「真战场的战报行」，尾巴那次同步
//      把它们当成「多出来的行」整块清掉 ⇒ 玩家继续打的时候，战报日志凭空消失。
//      根因：尾巴不知道自己负责的那一回看还在不在（没有会话代次概念），也没判断
//      「回看已经被换掉了」⇒ 主代码已在 fcd5dd04 落地会话代次守卫（mySteps），③ 转绿销项。
// 本规则调用合成探针 tests/rewind-fastforward-cancel-probe-case.mjs（复用共用沙箱：DOM/Store 桩 +
//   变异体工厂，另加 rAF 桩让 infra/103 的时钟走起来、log 元素 innerHTML↔children 联动——不联动就
//   看不见「真账本被清空」），真跑 ui/727，逐条断言：
//     ① 快进期间 busy=true；
//     ② 快进完成后：回看已退出 + gs=PAUSED + isPaused=true + 倍速回到进场快照值 + 两份账本按引用还原；
//     ③ 快进被取消时，尾巴不得清空真战场的 #log（真账本必须还在）。
//   探针自带 3 条反向样本：no-busy（去掉 busy→①红）/ ff-resume（快进后改成 resume→②红）/
//   no-tail-guard（删掉两处会话代次守卫→③红），证明每条判据都咬得住。
// ★ 环境起不来子进程（EPERM/ENOENT…）时返回 skip（守卫前提失效），不误报红。
// VV1.2.1 | 2026-12-27 看板 #475：加「被测前提」守卫——player 侧已无倒针挂点（8002 头注声明仅作归档参考）时 return skip，特性恢复自动恢复判定；判据/断言零改。
export const VER = 'tests/health-rules/9161-rewind-fastforward-cancel-runtime.js V1.2.1';
// V1.1.0（2026-11-07 第 186 轮）：主代码 fcd5dd04 落地 mySteps 守卫后 ③ 转绿；探针反向样本
//   由「修好样本 fix-tail-guard」改为「去掉守卫 no-tail-guard」（改不到源码会报错防打空）。

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isSpawnEnvFailure, isEnvSkipOutput, ENV_SKIP_REASON } from '../rewind-probe-sandbox-case.mjs';
import { locateProbeCase, rewindFeatureArchived } from '../_lib/health-rule-helpers.mjs';

const PROBE = locateProbeCase('倒针「快进收尾与取消」动态探针');
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
let _cached = null;

// 故障注入钩子（只给体检自证用）：把要起的解释器指到不存在的路径 ⇒ 模拟「环境不许起子进程」。
const EXE = process.env.HC_PROBE_EXE || process.execPath;

function runProbe() {
    if (_cached) return _cached;
    if (!PROBE) {
        _cached = { ok: false, out: '✗ 未按结构锚点定位到探针 case（tests/ 顶层 *.mjs 含唯一标记「倒针「快进收尾与取消」动态探针」）', skip: null };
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

export const rule318 = {
    group: '战报与渲染一致性',
    name: '倒针快进收尾与取消(运行时)',
    test: function(ctx, log) {
        const _arch = rewindFeatureArchived();
        if (_arch) {
            console.log('[倒针] 归档态跳过：' + _arch + ' ⇒ 特性恢复后本次判定自动恢复');
            return 'skip';
        }
        const r = runProbe();
        if (r.skip) {
            console.log('[918] ' + ENV_SKIP_REASON + '（' + r.skip + '）⇒ 本项本轮跳过，不计失败');
            return 'skip';
        }
        if (isEnvSkipOutput(r.out)) {
            console.log('[918] ' + ENV_SKIP_REASON + '（探针内部子进程起不来）⇒ 本项本轮跳过，不计失败');
            return 'skip';
        }
        if (!r.ok) {
            const tail = (r.out || '').split('\n').filter(l => /✗|RESULT|Error/i.test(l)).slice(-6).join(' | ');
            return { fail: true, msg: '倒针快进探针未通过（快进取消后尾巴清空了真战场的战报日志 / 快进后没收敛）：' + (tail || '无输出') };
        }
        return { fail: false, msg: '运行时探针 PASS：快进期间 busy / 快进后收敛（退出+真暂停+倍速还原）/ 取消后真账本未被清空（3 条反向样本全红）' };
    }
};
