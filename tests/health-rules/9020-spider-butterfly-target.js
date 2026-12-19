// 回归规则：小昭妹/姐不可选期目标保护 —
//   妹妹(_spiderFlying 飞天窗口)与姐姐(_untargetable 附身窗口)期间不应被选为攻击目标
// 复发信号：飞天窗口内出现以妹妹为目标的攻击组（SPIDER_IMMUNE 对已飞天目标提前 return 未免疫且未 _untargetable）
//          附身窗口内出现以姐姐为目标的攻击组
//          姐姐开局前排却整场零承伤（附身前疑似提前不可选）
// 对应已报 Bug：妹妹被飞天了还会被打；姐姐附身前不会被打
// V6.1.28 | 2026-12-19：飞天窗口改为按 spiderUid 各自计时（众志成城/永久众志会召出小昭·妹复制体，
//   多体可同时或先后飞天；旧版单全局 spiderFlyIdx/spiderUid 会被后一次飞天覆盖）；同一日志条目内
//   同时含 fly+return 标记时按顺序处理（旧版见 fly 即 continue 会漏掉同条 return，窗口永不闭合 → 误报）。
export const VER = 'tests/health-rules/9020-spider-butterfly-target.js V6.1.28';

// 标记可能嵌套在攻击组内（飞天 fact 嵌在免疫组 entries 里），需双层扫描
function findMarker(e, key, val) {
    if (!e) return null;
    if (e[key] === val) return e;
    if (e.entries) {
        for (var j = 0; j < e.entries.length; j++) {
            if (e.entries[j] && e.entries[j][key] === val) return e.entries[j];
        }
    }
    return null;
}

// 收集一个日志条目下所有飞天/蛛落标记（保持渲染顺序；可能同时存在，不能见 fly 就 continue）
function collectSpiderMarkers(e, out) {
    if (!e || typeof e !== 'object') return out;
    if (e.spiderAction === 'fly' || e.spiderAction === 'return') out.push(e);
    if (Array.isArray(e.entries)) {
        for (var j = 0; j < e.entries.length; j++) collectSpiderMarkers(e.entries[j], out);
    }
    return out;
}

// 宿主阵亡被迫返回：无 butterflyAction 可认，只能按渲染文本识别（文本由 render/35:364 写死）
function isHostDeadReturn(e) {
    if (!e || typeof e.text !== 'string') return false;
    return e.text.indexOf('蝶变') !== -1 && e.text.indexOf('宿主已阵亡') !== -1;
}

export const rule86 = {
    group: '精英技能回归',
    name: '小昭妹/姐不可选期被打(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var problems = [];
        var spiderWindows = {};   // spiderUid -> 本次飞天起点 log 下标（多复制体各记各的）
        var sawSpiderMark = false;
        var attachIdx = -1;

        // 敌方 uid 集合（判攻击方向）+ 姐姐 uid（整场被选目标统计用）
        var enemyUids = {};
        for (var q = 0; q < beforeE.length; q++) {
            if (beforeE[q] && beforeE[q].uid !== undefined) enemyUids[beforeE[q].uid] = true;
        }
        var sisterUid = null;
        for (var q2 = 0; q2 < afterA.length; q2++) {
            if (afterA[q2] && afterA[q2].isXiaoZhaoSister) { sisterUid = afterA[q2].uid; break; }
        }

        var sisterTargeted = 0, enemyAttacks = 0;

        // 触发刀豁免（2026-11-30）：飞天正是被这一刀触发的——伤害被飞天全额吸收（战报文案
        //   「原本可造成 N 点伤害被吸收 / 化为蜘蛛遁走」由 render 写死），不算违规目标
        function isSpiderTriggerHit(f) {
            if (!f || !f.entries) return false;
            for (var k = 0; k < f.entries.length; k++) {
                var tt = f.entries[k] && typeof f.entries[k].text === 'string' ? f.entries[k].text : '';
                if (tt.indexOf('化为蜘蛛遁走') !== -1 && (tt.indexOf('被吸收') !== -1 || tt.indexOf('免疫本次攻击') !== -1)) return true;
            }
            return false;
        }
        // 免疫组豁免（2026-12-16）：攻击组文案已写明「免疫 / 被吸收 / 无效」时，这一刀没有真正落地，
        //   与 isImmune 标记同义（部分分支只在文本里体现，不置 isImmune）
        function isImmuneGroup(f) {
            if (f.isImmune === true) return true;
            if (!f.entries) return false;
            for (var k2 = 0; k2 < f.entries.length; k2++) {
                var tx = f.entries[k2] && typeof f.entries[k2].text === 'string' ? f.entries[k2].text : '';
                if (tx.indexOf('免疫') !== -1 || tx.indexOf('被吸收') !== -1 || tx.indexOf('无效') !== -1) return true;
            }
            return false;
        }
        function checkWindow(from, to, uid, label) {
            for (var j = from; j < to; j++) {
                var f = log[j];
                if (!f || f.type !== 'attack-group') continue;
                if (f.uidD === uid && !isImmuneGroup(f) && !isSpiderTriggerHit(f)) {
                    problems.push(label + '期间仍被攻击（第' + (j + 1) + '条日志）');
                }
            }
        }

        for (var i = 0; i < log.length; i++) {
            var e = log[i];
            if (!e) continue;
            if (e.type === 'attack-group') {
                if (enemyUids[e.uidA]) enemyAttacks++;
                // 姐姐被选为目标计数（正常受击=uidD；闪避反击组里闪避者为 uidA）
                if (sisterUid != null && (e.uidD === sisterUid || (e.isDodge === true && e.uidA === sisterUid))) {
                    sisterTargeted++;
                }
            }
            var sm = collectSpiderMarkers(e, []);
            if (sm.length) {
                sawSpiderMark = true;
                for (var mi = 0; mi < sm.length; mi++) {
                    var mk = sm[mi], muid = mk.spiderUid;
                    if (mk.spiderAction === 'fly') {
                        if (muid != null && spiderWindows[muid] == null) spiderWindows[muid] = i;
                    } else if (mk.spiderAction === 'return') {
                        if (muid != null && spiderWindows[muid] != null) {
                            checkWindow(spiderWindows[muid] + 1, i, muid, '妹妹飞天');
                            delete spiderWindows[muid];
                        } else if (muid == null) {
                            for (var wu in spiderWindows) checkWindow(spiderWindows[wu] + 1, i, wu, '妹妹飞天');
                            spiderWindows = {};
                        }
                    }
                }
            }
            var attachM = findMarker(e, 'butterflyAction', 'attach');
            if (attachM) {
                attachIdx = i;
                if (attachM.sisterUid != null) sisterUid = attachM.sisterUid;
                continue;
            }
            // 附身窗口关闭点：正常飞回 或 宿主阵亡被迫返回（两者都让姐姐恢复原形、重新可选）
            if (findMarker(e, 'butterflyAction', 'return') || isHostDeadReturn(e)) {
                if (attachIdx !== -1 && sisterUid != null) checkWindow(attachIdx + 1, i, sisterUid, '姐姐附身');
                attachIdx = -1;
                continue;
            }
        }
        // 战斗结束时仍在飞天/附身窗口：扫到日志末尾
        for (var endUid in spiderWindows) checkWindow(spiderWindows[endUid] + 1, log.length, endUid, '妹妹飞天');
        if (attachIdx !== -1 && sisterUid != null) checkWindow(attachIdx + 1, log.length, sisterUid, '姐姐附身');

        // 姐姐附身前疑似提前不可选：开局前排 + 敌方攻击≥5次 + 整场从未被选为目标 + 零承伤
        var snap = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.ally)) ? ctx.snapshot.ally : null;
        var sisterAfter = null;
        for (var r = 0; r < afterA.length; r++) {
            if (afterA[r] && afterA[r].isXiaoZhaoSister) sisterAfter = afterA[r];
        }
        if (snap && sisterAfter && sisterTargeted === 0 && enemyAttacks >= 5 && (sisterAfter.dmgTaken || 0) === 0) {
            var sisInit = null;
            for (var s = 0; s < snap.length; s++) {
                if (snap[s] && snap[s].isXiaoZhaoSister) sisInit = snap[s];
            }
            if (sisInit && sisInit.pos != null && sisInit.pos <= 3) {
                problems.push('姐姐开局' + sisInit.pos + '号位前排，敌方攻击' + enemyAttacks + '次却整场零承伤零被选（附身前疑似提前不可选）');
            }
        }

        // ★ 第 132 轮：原 msg 为「复发：」+ problems 拼装 ⇒ 无法定位到分支，现已补前缀
        if (problems.length > 0) return { fail: true, msg: '复发：小昭妹/姐不可选期被打：' + problems.slice(0, 3).join(' | ') };
        if (!sawSpiderMark && attachIdx === -1 && enemyAttacks === 0) return 'skip';
        return { fail: false };
    }
};
