export const VER = 'tests/health-rules/9059-round-sequence.js V1.1.0';
import { isEmptyList } from '../_lib/health-assert-base.js';
export const rule181 = {
    group: '日志回归',
    name: '回合时序连续性(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        if (isEmptyList(fs)) return 'skip';
        let starts = 0, ends = 0;
        let cur = null;          // 当前已开始、还没落结束符的回合号
        let lastStart = 0;       // 最后一个已开始的回合号
        const ended = {};        // 已落结束符的回合号
        const errs = [];
        for (const f of fs) {
            if (!f || !f.factType) continue;
            const r = f.data && f.data.round;
            if (f.factType === 'roundStart') {
                starts++;
                if (typeof r !== 'number') { errs.push('回合开始 fact 缺 round 字段'); continue; }
                if (cur !== null) errs.push('第' + cur + '回合还没结束，就先开始了第' + r + '回合');
                if (r !== lastStart + 1) errs.push('回合号不连续：上一回合是第' + lastStart + '回合，这次却是第' + r + '回合');
                if (ended[r]) errs.push('第' + r + '回合已经结束过，又出现一次回合开始');
                cur = r;
                lastStart = r;
            } else if (f.factType === 'roundEnd') {
                ends++;
                if (typeof r !== 'number') { errs.push('回合结束 fact 缺 round 字段'); continue; }
                if (cur === null) { errs.push('第' + r + '回合的结束符出现在回合开始之前（或本回合没开始）'); continue; }
                if (r !== cur) errs.push('回合结束错位：开始的是第' + cur + '回合，结束却写第' + r + '回合');
                ended[r] = true;
                cur = null;
            }
        }
        if (starts === 0) return 'skip';   // 战报里没有回合结构（非战斗日志），不归本规则管
        for (let k = 1; k < lastStart; k++) {
            if (!ended[k]) errs.push('第' + k + '回合有开始、却没有结束分隔符');
        }
        if (starts !== lastStart) errs.push('回合开始次数（' + starts + '）与最后一个回合号（' + lastStart + '）对不上');
        if (errs.length) {
            return {
                fail: true,
                msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处时序异常）' : '')
            };
        }
        return { fail: false, msg: '回合开始/结束分隔符连续对齐：1→' + lastStart + '，开始 ' + starts + ' 个、结束 ' + ends + ' 个' };
    }
};
