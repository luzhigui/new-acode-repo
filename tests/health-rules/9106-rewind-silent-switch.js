export const VER = 'tests/health-rules/9106-rewind-silent-switch.js V1.2.0';
import { enterReview, exitReview, startPlay, resumePlay, fastForward } from '../../tools/839-rewind/8002-rewind-core.js';
import { playStepInterleaved } from '../../player/504-player-play-step.js';
var FX_CALL = /applyStageActionToFX\s*\(/;
function unguardedCalls(source, callRe) {
    var lines = source.split('\n');
    var depth = 0;
    var guardDepths = [];
    var bad = [];
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        var inBlock = guardDepths.length > 0;
        if (callRe.test(line) && !/!c\.isRewinding/.test(line) && !inBlock) {
            bad.push((i + 1) + ': ' + line.trim().slice(0, 90));
        }
        if (/if\s*\([^)]*!c\.isRewinding[^)]*\)\s*\{/.test(line)) guardDepths.push(depth);
        depth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
        while (guardDepths.length && depth <= guardDepths[guardDepths.length - 1]) guardDepths.pop();
    }
    return bad;
}
export const rule255 = {
    group: '战报与渲染一致性',
    name: '倒针静默开关完整性(进场/定位/退出)',
    test: function(ctx, log) {
        var enter = String(enterReview);
        var exitS = String(exitReview);
        var play = String(startPlay);
        var resume = String(resumePlay);
        var ff = String(fastForward);
        var step = String(playStepInterleaved);
        var hasRewindHooks = /isRewinding/.test(step);
        if (!/setReviewSilent\(c,\s*true\)/.test(enter)) {
            return { fail: true, msg: '进场未静默：enterReview 缺 setReviewSilent(c, true) —— 回看会重放战场演出' };
        }
        if (!/setReviewSilent\(c,\s*false\)/.test(exitS)) {
            return { fail: true, msg: '退出未恢复演出：exitReview 缺 setReviewSilent(c, false) —— 回真实战场后 FX 全被静默' };
        }
        if (!/setReviewSilent\(\s*(ctx\(\)|c)\s*,\s*true\)/.test(ff)) {
            return { fail: true, msg: '快进未静默：fastForward 缺 setReviewSilent(..., true) —— 后台算到底会逐帧重放历史演出' };
        }
        if (!/setReviewSilent\(c,\s*false\)/.test(play)) {
            return { fail: true, msg: '连续播放未恢复演出：startPlay 缺 setReviewSilent(c, false) —— 该有的攻击/伤害/死亡特效全丢' };
        }
        if (!/setReviewSilent\(c,\s*false\)/.test(resume)) {
            return { fail: true, msg: '继续播放未恢复演出：resumePlay 缺 setReviewSilent(c, false)' };
        }
        if (hasRewindHooks) {
            var fxCount = (step.match(/applyStageActionToFX\s*\(/g) || []).length;
            if (fxCount < 5) {
                return { fail: true, msg: '504 演出调用点只剩 ' + fxCount + ' 处（应 ≥5）——守卫可能连着调用点一起被删，演出通道缺失' };
            }
            var fxBad = unguardedCalls(step, FX_CALL);
            if (fxBad.length) {
                return { fail: true, msg: '504 有 ' + fxBad.length + ' 处演出调用缺 !c.isRewinding 守卫（回看会重放历史特效）：' + fxBad.join(' | ') };
            }
            var brushBad = unguardedCalls(step, /BRUSH_EFFECT/);
            if (brushBad.length) {
                return { fail: true, msg: '504 死亡红墨 BRUSH_EFFECT 缺 !c.isRewinding 守卫（回看会刷历史死亡红叉）：' + brushBad.join(' | ') };
            }
            return { fail: false, msg: '静默开关 5 处齐备，504 演出调用点 ' + fxCount + ' 处全带守卫' };
        }
        return { fail: false, msg: '727 静默开关 4 处齐备；504 倒针挂点已随功能删除（tools/839 头注），跳过 504 守卫检查' };
    }
};
