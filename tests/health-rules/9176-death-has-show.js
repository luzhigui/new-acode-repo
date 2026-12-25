// tests/health-rules/9176-death-has-show.js | 2026-12-06（第 334 轮·存活胜负与结算链域）
// 体检规则：死亡必有演出（UNIT_DEATH 必须与同 step 的受击/演出事实配对；阵亡必有死亡登记）
// 预估字节数：6532 字节
//
// 背景：core/213 resolveDeaths 是唯一真实死亡出口（killUnit + UNIT_DEATH fact），core/210 V6.5.0 在
//   每个 phase 收尾补调它，保证死亡事实与造成死亡的动作同一步。本规则守两个方向：
//   ① 前向：每条 UNIT_DEATH 在同一 step 内必须能找到「该 uid 的受击/演出事实」——
//      攻击/DOT/反弹/技能公告等任何引用该 uid 的非死亡 fact 都算（毒发走 pushSkillAnnounce 的
//      floatUid、炎爆走 cue.target、普攻走 target.uid），否则 = 死亡凭空出现、没有演出；
//   ② 反向：终局快照 alive=false 的单位，日志里必须出现过它的 UNIT_DEATH，否则 = 死亡没登记
//      （战报/复活链/存活统计会一起错）。
//   · 「终局清场」「复活前补账」两类 UNIT_DEATH 是收尾记账、本来就没有受击动作，豁免①。
//   · 帧边界沿用 285：ATTACK / ROUND_START / ROUND_END 开启新 step，其余 fact 归入当前 step。
//   · 数据全部取自 facts / afterA / afterE，不读运行时私有状态，与 233/283/284/285 同口径。
// 基线口径：先量再立规 —— 默认样本 0 反例才保持硬判。
// V1.1.1 | 2026-12-25 看板 #442：空列表守卫接入公共断言底座 isEmptyList；判据/阈值/输出不变。
export const VER = 'tests/health-rules/9176-death-has-show.js V1.1.1';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { isEmptyList } from '../_lib/health-assert-base.js';

const FRAME_BOUNDARY = new Set([
    FACT_TYPES.ATTACK,
    FACT_TYPES.ROUND_START,
    FACT_TYPES.ROUND_END
]);

// 收尾记账型死亡：不来自一次受击，天然没有同 step 的受击演出。
function isBookkeepingDeath(reason) {
    const r = String(reason || '');
    // 蝶变无队友可附身 = 自毁离场（无受击来源，本来就没有伤害演出）
    return r.indexOf('终局清场') !== -1 || r.indexOf('战斗结束') !== -1 || r.indexOf('补账') !== -1
        || r.indexOf('蝶变') !== -1 || r.indexOf('香消玉殒') !== -1;
}

// 递归收集 fact.data 里出现过的 uid（受击方/施术方/飘字落点都算引用；只做「有没有人提到它」）
function collectUidRefs(node, out) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
        for (const x of node) collectUidRefs(x, out);
        return;
    }
    for (const k of Object.keys(node)) {
        const v = node[k];
        if ((k === 'uid' || k === 'unitUid' || k === 'uidA' || k === 'uidD'
            || k === 'targetUid' || k === 'attackerUid' || k === 'floatUid'
            || k === 'summonUid' || k === 'deadUid')
            && (typeof v === 'number' || typeof v === 'string')) {
            out.add(v);
        } else if (v && typeof v === 'object') {
            collectUidRefs(v, out);
        }
    }
}

export const rule334 = {
    group: '行动与目标回归',
    name: '死亡必有演出(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = (facts && facts.length) ? facts : ((ctx && ctx.facts) || []);
        if (isEmptyList(fs)) return 'skip';
        if (!Array.isArray(afterA) || !Array.isArray(afterE)) return 'skip';

        const deathUids = new Set();       // 全流 UNIT_DEATH 登记过的 uid
        const errs = [];

        // 当前 step 缓冲：【非死亡 fact 引用到的 uid】 + 【本帧 UNIT_DEATH】
        let mentionUids = new Set();
        let frameDeaths = [];

        const flushFrame = () => {
            for (const dth of frameDeaths) {
                if (dth.uid == null) continue;
                if (isBookkeepingDeath(dth.reason)) continue;
                if (!mentionUids.has(dth.uid)) {
                    errs.push('死亡无演出：' + (dth.name || dth.uid) + '（uid ' + dth.uid + '）的 UNIT_DEATH@'
                        + dth.idx + ' 同一 step 内找不到任何受击/演出事实');
                }
            }
            mentionUids = new Set();
            frameDeaths = [];
        };

        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;

            if (FRAME_BOUNDARY.has(f.factType)) {
                flushFrame();
                // 边界 fact 本身归入新 step（ATTACK 的 target.uid 就是本帧的受击引用）
            }

            if (f.factType === FACT_TYPES.UNIT_DEATH) {
                const d = f.data || {};
                if (d.uid != null) deathUids.add(d.uid);
                frameDeaths.push({ uid: d.uid, name: d.name, reason: d.reason, idx: i });
                continue;
            }
            collectUidRefs(f.data || {}, mentionUids);
        }
        flushFrame();

        if (errs.length) {
            return { fail: true, msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '') };
        }

        // 反向：终局 alive=false 必须有 UNIT_DEATH 登记（开战前就死的单位豁免）
        const initialDead = new Set();
        for (const u of (beforeA || [])) if (u && u.uid != null && u.alive === false) initialDead.add(u.uid);
        for (const u of (beforeE || [])) if (u && u.uid != null && u.alive === false) initialDead.add(u.uid);

        const missing = [];
        for (const side of [afterA, afterE]) {
            for (const u of side) {
                if (!u || u.uid == null || u.alive !== false) continue;
                if (initialDead.has(u.uid)) continue;
                if (!deathUids.has(u.uid)) missing.push((u.name || u.uid) + '(uid ' + u.uid + ')');
            }
        }
        if (missing.length) {
            return {
                fail: true,
                msg: '死亡无登记：终局阵亡但日志里从未出现 UNIT_DEATH：' + missing.slice(0, 3).join('、')
                    + (missing.length > 3 ? '（共 ' + missing.length + ' 人）' : '')
            };
        }

        return { fail: false, msg: '死亡演出闭环：UNIT_DEATH ' + deathUids.size + ' 条均有同 step 演出与终局一致' };
    }
};
