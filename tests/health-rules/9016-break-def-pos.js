// 回归规则：破防显示位置 + 破防量 — 破防发生于 beforeDamageCalc（伤害结算前），应在攻击组最前面（波动行之前）；
//   破防量（防御 -X）取自 core/01config WARRIOR_BREAK_DEF_TIERS（V6.1.3 参数三源收敛后集中管理，reduce 仅可能为 2/3/4）。
// 复发信号：
//   1. 破防行挂在攻击组末尾（fact.entries 被压到伤害行之后）
//   2. 破防行的攻击者/目标与所在攻击组不一致（破防信息挂错攻击组）
//   3. 破防行游离在攻击组之外
//   4. 破防量 -X 不在合法区间 (0, 4]（V6.1.3 分档回归：reduce 归零/越界 = 破防逻辑回退）
export const VER = 'tests/health-rules/9016-break-def-pos.js V6.1.8';

// V6.1.8 | 2026-12-19：破防上限读取 core/201 CONFIG（WARRIOR_BREAK_DEF_TIERS + WARRIOR_BREAK_DEF_EXTEND），
//   不再硬编码 4。主代码 core/203 L418-439 按目标防御落档：≤40→2、≤50→3、≤60→4、≤70→5、≤80→6，
//   >80 每 10 防 +1，最后夹到 floor(目标防御)。旧常量 4 使 5/6 档合法破防被判红（用户 12-19 报告关2/关5）。
//   判据语义不变：仍要求 reduce∈(0, 当时合法上限]，并保留空闻配置豁免上限 30。
// V6.1.7 | 2026-12-17 第214轮：空闻破防豁免常量 20→30（真值跟随 content）。
//   真值源 content/001-game-data.json 的空闻 yeHuo.params.breakDef：commit 078dc817「平衡(空闻): 破防30」
//   把破防量由 20 改回 30，modules/344 L44/176 读该配置播报「防御 -30」。规则仍豁免到旧值 20 ⇒
//   体检假阳（用户 12-17 报告：seed=2093904819 关7「空闻 破防：张无忌 防御 -30」→ 解析值30 判红）。
//   判据语义不变：破防量必须 ≤ 该攻击者当前合法上限；只是常量跟上真值（同 #210/#212 快照重录性质，
//   非放宽——20 本就是改动前的过期值）。消息区间模板同步按 cap 动态显示，杜绝「豁免30却写(0,4]」误导。

// V6.1.6 | 2026-12-06：归属核对不再盲取 entries[0]。木桩代受提示（「🪵 X 挡在 Y 身前」）
//   会占攻击组首条，破防行自身仍是合法的同组条目，旧取法把 8 例合法破防误判为「挂错组」。
//   改认组内真正的攻击行（「X(攻…) → Y(防…)」）；「波动：攻35→40 …」是拆出的明细行不能当 head。
//   破防与攻击同条 entry 时破防行自身即攻击行；仍找不到则不判归属，避免纯播报组造红。
// V6.1.5 | 2026-11-08 第 194 轮：破防量允许小数（正则改 (\d+(?:\.\d+)?)）。
//   core/203 L219 `defReduced = Math.min(defReduced, getStat(target,'def'))` 会把整数档夹成小数
//   （实测 0.8）——旧正则 `防御 -(\d+)` 把 -0.8 截成 0，再撞整数白名单被判非法（seed=20 stage=1 误报）。
//   判定改为区间 (0, 4]：0 = reduce 归零、>4 = 越界，两者才是回归信号；夹取产生的任意小数放行。
import { CONFIG } from '../../core/201-config-5v5-test.js';
const KONG_WEN_BREAK_CAP = 30;   // content yeHuo.params.breakDef（空闻不再慈悲）

// 主代码 core/203 同款：目标防御 → 破防量上限（表内档位；>最高档按扩展表线性 +1）
function breakCapByDef(targetDef) {
    var tiers = CONFIG && CONFIG.WARRIOR_BREAK_DEF_TIERS;
    var maxTier = 0;
    if (Array.isArray(tiers)) {
        for (var ti = 0; ti < tiers.length; ti++) {
            if (tiers[ti] && typeof tiers[ti].reduce === 'number') {
                if (tiers[ti].reduce > maxTier) maxTier = tiers[ti].reduce;
                if (tiers[ti].defMax !== null && targetDef <= tiers[ti].defMax) return tiers[ti].reduce;
            }
        }
    }
    var ext = CONFIG && CONFIG.WARRIOR_BREAK_DEF_EXTEND;
    if (ext && typeof ext.fromDef === 'number' && typeof ext.baseReduce === 'number'
        && typeof ext.stepDef === 'number' && ext.stepDef > 0 && typeof ext.stepReduce === 'number'
        && targetDef > ext.fromDef) {
        return ext.baseReduce + Math.ceil((targetDef - ext.fromDef) / ext.stepDef) * ext.stepReduce;
    }
    return maxTier || 6;
}

// 目标防御取四份快照里的最大值：破防会累减防御，不能用被削减后的值反推上限（否则 5 档会被误判成 4）
function findTargetDef(name, beforeA, beforeE, afterA, afterE) {
    var lists = [beforeA, beforeE, afterA, afterE], best = -1;
    for (var li = 0; li < lists.length; li++) {
        var arr = lists[li];
        if (!Array.isArray(arr)) continue;
        for (var ui = 0; ui < arr.length; ui++) {
            var u = arr[ui];
            if (u && u.name === name && typeof u.def === 'number' && isFinite(u.def) && u.def > best) best = u.def;
        }
    }
    return best;
}

export const rule82 = {
    group: '战报渲染回归',
    name: '破防显示位置/破防量(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var misplace = 0, latePos = 0, badReduce = 0, total = 0, badSamples = [];
        for (var i = 0; i < log.length; i++) {
            var e = log[i];
            if (!e || e.type !== 'attack-group' || !e.entries) continue;
            var brk = null, brkIdx = -1, waveIdx = -1;
            for (var j = 0; j < e.entries.length; j++) {
                var en = e.entries[j];
                if (!en) continue;
                var t = en.text || '';
                // 波动行是攻击组第2条（有phantom时第3条），展示了 defBase→defAct（已含破防削减）
                if (waveIdx === -1 && t.indexOf('波动：') !== -1) waveIdx = j;
                if (!brk && t.indexOf('🗡️') !== -1 && t.indexOf('破防') !== -1) { brk = en; brkIdx = j; }
            }
            if (!brk) continue;
            total++;
            // 1) 位置：破防先于伤害计算发生，应在攻击组最前面（波动行之前）展示；
            //    波动行展示的 defBase→defAct 已含破防削减，破防行若在其后则因果倒置
            if (waveIdx !== -1 && brkIdx > waveIdx) latePos++;
            // 2) 归属 + 4) 破防量：解析"🗡️ 攻击者 破防：目标 防御 -X"
            var plain = (brk.text || '').replace(/<[^>]+>/g, '');
            var ma = plain.match(/🗡️\s*(\S+)\s*破防：(\S+)\s*防御/);
            if (ma) {
                // 攻击组首条可能是「🪵 木桩弟子 挡在 X 身前，替他承受这一击」（木桩代受新文案），
                //   不是攻击行；盲取首条会把同组合法破防行误判为归属错误。改认真正的攻击行。
                var head = '';
                for (var hj = 0; hj < e.entries.length; hj++) {
                    var ht = (e.entries[hj] && e.entries[hj].text || '').replace(/<[^>]+>/g, '');
                    if (ht.indexOf('破防：') !== -1) continue;   // 破防行自身不能当 head（会自证通过）
                    // 攻击行形如「明教 X(攻35 血…) → 六大派 Y(防20 血…)」；
                    // 「波动：攻35→40 防20→23」是拆出的数字明细行，不含双方名字，不能当 head
                    if (ht.indexOf('→') !== -1 && ht.indexOf('(攻') !== -1) { head = ht; break; }
                }
                // 破防与攻击写在同一条 entry 时没有独立攻击行，破防行自身即攻击行（自带双方，天然同组）
                if (!head) head = plain;
                if (head.indexOf(ma[1]) === -1 || head.indexOf(ma[2]) === -1) misplace++;
            }
            var mr = plain.match(/防御\s*-(\d+(?:\.\d+)?)/);
            if (mr) {
                var reduce = parseFloat(mr[1]);
                // 空闻·不再慈悲：觉醒后每刀固定破防 = content yeHuo.params.breakDef（现为 30），
                //   按攻击者名豁免到 30；其余战士走 core/201 分档表 + core/203 的 floor(目标防御) 夹取。
                var brkCap;
                if (ma && ma[1] === '空闻') {
                    brkCap = KONG_WEN_BREAK_CAP;
                } else {
                    var tDef = ma ? findTargetDef(ma[2], beforeA, beforeE, afterA, afterE) : -1;
                    brkCap = breakCapByDef(tDef >= 0 ? tDef : 80);
                    if (tDef >= 0) brkCap = Math.min(brkCap, Math.floor(tDef));
                }
                // 破防量回归：0（归零）或 >cap（越界）才是信号；Math.min 夹取产生的 0.x 小数属正常
                if (!(reduce > 0 && reduce <= brkCap)) { badReduce++; badSamples.push('第' + i + '组「' + plain.slice(0, 80) + '」→ 解析值 ' + reduce + '，上限 ' + brkCap); }
            }
        }
        // 3) 游离：破防行不应出现在攻击组之外
        for (var i2 = 0; i2 < log.length; i2++) {
            var e2 = log[i2];
            if (e2 && e2.type !== 'attack-group' && (e2.text || '').indexOf('破防：') !== -1 && (e2.text || '').indexOf('🗡️') !== -1) misplace++;
        }
        if (total === 0 && misplace === 0 && badReduce === 0) return 'skip';
        var msgs = [];
        if (latePos > 0) msgs.push(latePos + '/' + total + '处破防显示位置靠后（应在攻击组最前面、波动行之前）');
        if (misplace > 0) msgs.push(misplace + '处破防行与所在攻击组攻击者/目标不一致或游离在攻击组外');
        if (badReduce > 0) msgs.push(badReduce + '处破防量超过当时合法上限（按 core/201 破防分档表 + core/203 夹取；空闻≤30；归零或越界）：' + badSamples.slice(0, 3).join('；'));
        // ★ 第 132 轮：原 msg 为「复发：」+ msgs.join()，整体动态 ⇒ 无法定位到分支，现已补前缀
        if (msgs.length > 0) return { fail: true, msg: '复发：破防显示位置/破防量：' + msgs.join(' | ') };
        return { fail: false };
    }
};
