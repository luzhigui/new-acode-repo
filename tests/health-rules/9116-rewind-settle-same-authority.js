export const VER = 'tests/health-rules/9116-rewind-settle-same-authority.js V1.2.0';
import { enterReview, exitReview } from '../../tools/839-rewind/8002-rewind-core.js';
import { playStepInterleaved } from '../../player/504-player-play-step.js';
export const rule265 = {
    group: '战报与渲染一致性',
    name: '定格与真播同一落账顺序(单一权威)',
    test: function(ctx, log) {
        var step = String(playStepInterleaved);
        var enter = String(enterReview);
        var exitS = String(exitReview);
        var hasRewindHooks = /_rewindCue\(/.test(step);
        if (hasRewindHooks) {
            var syncCount = (step.match(/syncStoreFromStep\(c,\s*step\)/g) || []).length;
            if (syncCount !== 2) {
                return { fail: true, msg: '504 整步落账点数量为 ' + syncCount + '（应为 2：复活重同步 + 权威落账）——多一处=二次落账，少一处=复活后状态脱节' };
            }
            var iSync = step.lastIndexOf('syncStoreFromStep(c, step)');
            var iSettle = step.indexOf("_rewindCue('settle'");
            var iFlash = step.indexOf('SET_FLASH');
            var iDeath = step.indexOf("_rewindCue('death'");
            var iBrush = step.indexOf('BRUSH_EFFECT');
            if (iSettle < 0 || iDeath < 0) {
                return { fail: true, msg: '504 缺倒针停点：settle/death 停点必须存在（定格与真播共用停点）' };
            }
            if (!(iSync > 0 && iSync < iSettle && iSettle < iFlash && iFlash < iDeath && iDeath < iBrush)) {
                return { fail: true, msg: '落账顺序错乱：要求「落账→settle停点→死亡闪→death停点→红墨」，实际下标 ' + [iSync, iSettle, iFlash, iDeath, iBrush].join('/') + ' —— 定格会停在半结算态' };
            }
        }
        if (!/paintAt\(S\.stepIdx,\s*S\.cueIdx\)/.test(enter)) {
            return { fail: true, msg: '进场未定格到末步末段：enterReview 缺 paintAt(S.stepIdx, S.cueIdx)，回看初始状态与真播末步不一致' };
        }
        if (!/c\._rewindLastStep/.test(exitS)) {
            return { fail: true, msg: '退出还原未优先 c._rewindLastStep：退出后状态可能跳回录制末步而非上次定位步' };
        }
        return { fail: false, msg: hasRewindHooks
            ? '落账顺序链 5 环完整（落账→settle→死亡闪→death→红墨），落账点 2 处（复活+权威）'
            : '727 进场/退出还原 2 判据通过；504 倒针挂点已随功能删除（tools/839 头注），跳过落账链检查' };
    }
};
