export const VER = 'tests/health-rules/9107-rewind-account-isolation.js V1.1.0';
import { enterReview, exitReview } from '../../tools/839-rewind/8002-rewind-core.js';
import { playStepInterleaved } from '../../player/504-player-play-step.js';
function has(re, s) { return re.test(s); }
export const rule256 = {
    group: '战报与渲染一致性',
    name: '回看不写真实账本(快照隔离)',
    test: function(ctx, log) {
        var enter = String(enterReview);
        var exitS = String(exitReview);
        var step = String(playStepInterleaved);
        if (!has(/battleLog\s*:\s*GlobalStore\.get\('battleLog'\)/, enter)) {
            return { fail: true, msg: '进场未快照战报：enterReview 的 S.snap 缺 battleLog —— 退出后无法还原本局真账' };
        }
        if (!has(/battleFacts\s*:\s*GlobalStore\.get\('battleFacts'\)/, enter)) {
            return { fail: true, msg: '进场未快照事实流：enterReview 的 S.snap 缺 battleFacts —— 退出后走势分析会被回看数据污染' };
        }
        if (!has(/GlobalStore\.set\('battleLog',\s*\[\]\)/, enter)) {
            return { fail: true, msg: '回看未隔离战报：enterReview 没有清空 battleLog，回看重演行会混进本局真账' };
        }
        if (!has(/GlobalStore\.set\('battleFacts',\s*\[\]\)/, enter)) {
            return { fail: true, msg: '回看未隔离事实流：enterReview 没有清空 battleFacts' };
        }
        if (!has(/GlobalStore\.set\('battleLog',\s*S\.snap\.battleLog\)/, exitS)) {
            return { fail: true, msg: '退出未还原战报：exitReview 没有把 S.snap.battleLog 写回 —— 本局真账丢了' };
        }
        if (!has(/GlobalStore\.set\('battleFacts',\s*S\.snap\.battleFacts\)/, exitS)) {
            return { fail: true, msg: '退出未还原事实流：exitReview 没有把 S.snap.battleFacts 写回' };
        }
        if (has(/GlobalStore\.set\('battleLog'/, step) || has(/GlobalStore\.set\('battleFacts'/, step)) {
            return { fail: true, msg: '504 直接写全局账本：播放层只许 get/push 临时数组，不许 set 真账本' };
        }
        return { fail: false, msg: '回看账本隔离四件齐备（快照/清空/还原/播放层只读）' };
    }
};
