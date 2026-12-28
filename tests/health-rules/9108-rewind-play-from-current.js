export const VER = 'tests/health-rules/9108-rewind-play-from-current.js V1.1.0';
import { startPlay, resumePlay, prevStep, nextStep } from '../../tools/839-rewind/8002-rewind-core.js';
export const rule257 = {
    group: '战报与渲染一致性',
    name: '连续播放只从当前步往后(不重演)',
    test: function(ctx, log) {
        var play = String(startPlay);
        var resume = String(resumePlay);
        var prev = String(prevStep);
        var next = String(nextStep);
        if (!/for\s*\(\s*let\s+i\s*=\s*S\.stepIdx;\s*i\s*<\s*S\.steps\.length;\s*i\+\+\)/.test(play)) {
            return { fail: true, msg: '连续播放未从当前步起播：startPlay 循环不是 i = S.stepIdx 起 —— 会把已看过的历史步重演一遍' };
        }
        if (/for\s*\(\s*let\s+i\s*=\s*0;\s*i\s*<\s*S\.steps\.length/.test(play)) {
            return { fail: true, msg: '连续播放从第 0 步起播：startPlay 存在 i = 0 循环 —— 历史步会全部重演' };
        }
        if (!/for\s*\(\s*let\s+i\s*=\s*S\.stepIdx[\s\S]{0,120}S\.stepIdx\s*=\s*i;/.test(play)) {
            return { fail: true, msg: '播放循环未推进 S.stepIdx：播放器停点/暂停位置会与实际演出步错位' };
        }
        if (!/paintAt\(S\.stepIdx,\s*-1\)/.test(play) || !/syncReviewLog\(S\.stepIdx\s*-\s*1,\s*null\)/.test(play)) {
            return { fail: true, msg: '起播未回摆到本步之前：缺 paintAt(S.stepIdx,-1) 或 syncReviewLog(S.stepIdx-1) —— 本步会叠在段拨中间态上' };
        }
        if (!/startPlay\(\)/.test(resume)) {
            return { fail: true, msg: 'resumePlay 没有接回 startPlay：暂停后继续会失效或走错路径' };
        }
        if (/enterReview\(/.test(resume)) {
            return { fail: true, msg: 'resumePlay 重进 enterReview：位置会被重置到末步，继续播放回不到原处' };
        }
        if (!/Math\.min\(\s*S\.steps\.length\s*-\s*1\s*,\s*S\.stepIdx\s*\+\s*1\s*\)/.test(next)) {
            return { fail: true, msg: 'nextStep 未夹末步上限：跳步可能越界' };
        }
        if (!/Math\.max\(\s*0\s*,\s*S\.stepIdx\s*-\s*1\s*\)/.test(prev)) {
            return { fail: true, msg: 'prevStep 未夹 0 下限：跳步可能取到负步号' };
        }
        return { fail: false, msg: '连续播放从当前步往后：起播回摆/循环起点/继续播放/跳步夹区间 4 项齐备' };
    }
};
