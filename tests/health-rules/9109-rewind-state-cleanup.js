export const VER = 'tests/health-rules/9109-rewind-state-cleanup.js V1.1.0';
import { enterReview, exitReview, startPlay, resumePlay, pausePlay, prevStep, nextStep, prevCue, nextCue, fastForward } from '../../tools/839-rewind/8002-rewind-core.js';
function has(re, s) { return re.test(s); }
export const rule258 = {
    group: '战报与渲染一致性',
    name: '播放状态机切换清理(无悬挂演出)',
    test: function(ctx, log) {
        var enter = String(enterReview);
        var exitS = String(exitReview);
        var play = String(startPlay);
        var resume = String(resumePlay);
        var pause = String(pausePlay);
        var prev = String(prevStep);
        var next = String(nextStep);
        var pCue = String(prevCue);
        var nCue = String(nextCue);
        var ff = String(fastForward);
        if (!has(/cancelRun\(\)/, prev)) return { fail: true, msg: 'prevStep 未 cancelRun：切换时在跑的播放没被取消，两路演出叠在一起' };
        if (!has(/cancelRun\(\)/, next)) return { fail: true, msg: 'nextStep 未 cancelRun：切换时在跑的播放没被取消' };
        if (!has(/cancelRun\(\)/, ff)) return { fail: true, msg: 'fastForward 未 cancelRun：后台算到底时原播放还在跑，落点会被旧播放覆盖' };
        if (!has(/scrubToCue\(/, pCue) || !has(/scrubToCue\(/, nCue)) {
            return { fail: true, msg: 'prevCue/nextCue 未走 scrubToCue：细拨失去 token 互斥，连续点会留下旧动画' };
        }
        if (!/finally\s*\{[\s\S]*?c\._rewindCue\s*=\s*null[\s\S]*?S\.busy\s*=\s*false[\s\S]*?S\.playing\s*=\s*false/.test(play)) {
            return { fail: true, msg: 'startPlay 的 finally 未清 _rewindCue / 复位 busy+playing：播放异常退出会留悬挂停点' };
        }
        if (!/finally\s*\{[\s\S]*?setReviewSilent\(c,\s*true\)/.test(play)) {
            return { fail: true, msg: 'startPlay 结束未回到静默态：停止后真实战场的 FX 会被误放' };
        }
        if (!has(/clearInterval\(S\.watchdog\)/, exitS)) return { fail: true, msg: 'exitReview 未清 watchdog：死亡摘格定时器继续跑，退出后尸体被反复摘掉' };
        if (!has(/clearDeathTimers\(c\)/, exitS)) return { fail: true, msg: 'exitReview 未清死亡摘格计时器' };
        if (!has(/c\._rewindCue\s*=\s*null/, exitS)) return { fail: true, msg: 'exitReview 未清 _rewindCue：残留停点回调会在真实战场触发' };
        if (!has(/S\.playRelease/, exitS)) return { fail: true, msg: 'exitReview 未释放 playRelease：停在停点时退出，继续按钮会永远等不到放行' };
        if (!has(/setInterval\(\(\)\s*=>\s*clearDeathTimers\(c\),\s*800\)/, enter)) {
            return { fail: true, msg: 'enterReview 未挂死亡摘格 watchdog：回看时尸体会被主循环摘掉，回看画面缺人' };
        }
        if (!has(/clearDeathTimers\(c\)/, enter)) return { fail: true, msg: 'enterReview 未先清残留死亡计时器：上次回看的定时器会带进新回看' };
        if (!has(/S\.stopPlay\s*=\s*true/, pause)) return { fail: true, msg: 'pausePlay 未打停点标记：暂停不生效' };
        if (!has(/S\.playRelease/, resume) || !has(/startPlay\(\)/, resume)) {
            return { fail: true, msg: 'resumePlay 未「放行停点 或 重回 startPlay」：暂停后继续会失效' };
        }
        return { fail: false, msg: '状态机切换清理 6 项齐备（粗拨/细拨/播放收口/退出清理/进场 watchdog/暂停继续）' };
    }
};
