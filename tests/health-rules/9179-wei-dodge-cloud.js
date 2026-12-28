export const VER = 'tests/health-rules/9179-wei-dodge-cloud.js V6.1.3';
import { getDodgeBreakdown } from '../../render/403-grid-render.js';
import { getGameData, getHexEnhanceData } from '../../core/201-config-5v5.js';
export const rule87 = {
    group: '面板数据回归',
    name: '流云身法闪避面板不生效(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var hasCloud = false;
        for (var i = 0; i < log.length; i++) {
            var e = log[i];
            if (e && e.text && e.text.indexOf('流云身法') !== -1) { hasCloud = true; break; }
        }
        if (!hasCloud) return 'skip';
        var allyBuffs = [];
        var hasCloudBuff = false;
        var ab = ctx.activeBuffs || [];
        for (var c = 0; c < ab.length; c++) {
            if (!ab[c]) continue;
            if (ab[c].target && ab[c].target !== 'ally') continue;
            allyBuffs.push(ab[c]);
            if (ab[c].key === 'cloudBody') hasCloudBuff = true;
        }
        if (!hasCloudBuff) {
            if (!getGameData() || !getHexEnhanceData()) return 'skip';
            var anyAlive = (afterA || []).filter(function (x) { return x && x.alive; });
            if (anyAlive.length === 0) return 'skip';
            var synthBuff = [{ key: 'cloudBody', target: 'ally', remaining: 1 }];
            var shownS = 0;
            for (var q = 0; q < anyAlive.length; q++) {
                var dbS;
                try { dbS = getDodgeBreakdown(anyAlive[q], synthBuff, anyAlive); }
                catch (errS) { return { fail: true, msg: '面板函数异常(合成流云)：' + ((errS && errS.message) || '未知错误') }; }
                var srcS = (dbS && dbS.sources) || [];
                for (var sS = 0; sS < srcS.length; sS++) {
                    if (srcS[sS] && srcS[sS].label === '流云身法' && srcS[sS].value > 0) { shownS++; break; }
                }
            }
            if (shownS === 0) {
                return { fail: true, msg: '复发：流云身法面板数据源失效——合成 cloudBody buff 后，' + anyAlive.length + ' 名存活队友的面板仍不显示流云加成（面板不再读 cloudBody）' };
            }
            return { fail: false };
        }
        var alive = [];
        for (var j = 0; j < afterA.length; j++) {
            if (afterA[j] && afterA[j].alive) alive.push(afterA[j]);
        }
        if (alive.length === 0) return 'skip';
        if (!getGameData()) return 'skip';
        var shown = 0;
        for (var k = 0; k < alive.length; k++) {
            var db;
            try {
                db = getDodgeBreakdown(alive[k], allyBuffs, alive);
            } catch (err) {
                return { fail: true, msg: '面板函数异常：' + ((err && err.message) || '未知错误') };
            }
            var src = (db && db.sources) || [];
            for (var s = 0; s < src.length; s++) {
                if (src[s] && src[s].label === '流云身法' && src[s].value > 0) { shown++; break; }
            }
        }
        if (shown === 0) {
            var wei = null;
            for (var m = 0; m < alive.length; m++) {
                if (alive[m].isWei) wei = alive[m];
            }
            return { fail: true, msg: '复发：流云身法末年仍挂在我方，但' + alive.length + '名存活队友的闪避面板都不显示流云加成' +
                (wei ? '（含韦一笑）' : '') };
        }
        return { fail: false };
    }
};
