export const VER = 'tests/health-rules/9014-death-effect.js V6.1.15';
import { collectNodes } from '../9003health-utils.js';
export const rule80 = {
    group: '特效回归',
    name: '死亡特效缺失(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var saw = false; // 本场是否真扫到「斩杀」这类需要死亡特效的条目
        var nodes = collectNodes(log);
        for (var j = 0; j < nodes.length; j++) {
            var e = nodes[j];
            if (!e) continue;
            if (e.type === 'attack-group' && !e.isDead) {
                var entries = e.entries || [];
                for (var k = 0; k < entries.length; k++) {
                    var en = entries[k];
                    if (en && typeof en.text === 'string' && en.text.indexOf('战士斩杀') !== -1) {
                        saw = true;
                        return { fail: true, msg: '复发：攻击组内出现战士斩杀但isDead未标记（战士斩杀缺死亡特效）' };
                    }
                }
            }
            if (e.type === 'attack-group' && e.isDead) {
                var es = e.entries || [];
                for (var k2 = 0; k2 < es.length; k2++) {
                    if (es[k2] && typeof es[k2].text === 'string' && es[k2].text.indexOf('战士斩杀') !== -1) { saw = true; break; }
                }
            }
            if (typeof e.text === 'string' && e.text.indexOf('九阴白骨爪斩杀') !== -1) {
                saw = true;
                if (e.isExecute !== true) {
                    return { fail: true, msg: '复发：九阴白骨爪斩杀条目缺少 isExecute 标记（播放器判不出斩杀，死亡特效缺失）' };
                }
                if (!e.clawTargetUid) {
                    return { fail: true, msg: '复发：九阴白骨爪斩杀条目缺少 clawTargetUid（播放器定位不到尸体，尸体不消失）' };
                }
            }
            if (e.isDodge === true && typeof e.hpAfter === 'number') {
                var shouldDead = e.hpAfter <= 0;
                if (shouldDead !== (e.isDead === true)) {
                    saw = true;
                    return { fail: true, msg: '复发：闪避反击组 isDead=' + e.isDead + ' 与攻击者剩余血量 ' + e.hpAfter
                        + ' 不一致（renderDodgeFact 的 isDead 必须等价于 attackerHpAfter<=0，否则尸体不消失）' };
                }
                if (shouldDead) saw = true; // 真发生过反击击杀，这条防线本场验证过一次
            }
        }
        if (!saw) return 'skip'; // 本场没有斩杀类条目，机制未出场
        return { fail: false };
    }
};
