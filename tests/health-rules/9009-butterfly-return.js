export const VER = 'tests/health-rules/9009-butterfly-return.js V6.0.0';
export const rule75 = {
    group: '精英技能回归',
    name: '姐姐飞回血量(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var returnText = null;
        for (var j = 0; j < log.length; j++) {
            var e = log[j];
            if (!e) continue;
            if (e.type === 'info' && (e.text || '').indexOf('飞回') !== -1 && (e.text || '').indexOf('蝶变') !== -1) {
                returnText = e.text;
                break;
            }
        }
        if (!returnText) return 'skip';
        var m = returnText.match(/血\s*(\d+)/);
        if (!m) return 'skip';
        var returnHp = parseInt(m[1], 10);
        var sister = null;
        var allBefore = (beforeA || []).concat(beforeE || []);
        for (var i = 0; i < allBefore.length; i++) {
            if (allBefore[i] && allBefore[i].isXiaoZhaoSister) { sister = allBefore[i]; break; }
        }
        if (!sister) {
            var allAfter = (afterA || []).concat(afterE || []);
            for (var i2 = 0; i2 < allAfter.length; i2++) {
                if (allAfter[i2] && allAfter[i2].isXiaoZhaoSister) { sister = allAfter[i2]; break; }
            }
        }
        if (!sister || !sister.maxHp) return 'skip';
        var hasDeadAlly = false;
        for (var d = 0; d < afterA.length; d++) {
            var du = afterA[d];
            if (du && du.uid !== sister.uid && du.alive === false) { hasDeadAlly = true; break; }
        }
        if (hasDeadAlly && returnHp >= sister.maxHp) {
            return { fail: true, msg: '复发：姐姐飞回血量' + returnHp + ' = maxHp' + sister.maxHp + '（满血），但场上有阵亡队友——修复后应按所有队友含阵亡计算、比例应<1（仍满血=只算存活队友，回归）' };
        }
        return { fail: false };
    }
};
