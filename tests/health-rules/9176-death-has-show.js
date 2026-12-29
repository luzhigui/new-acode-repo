// V1.1.3 | 2026-12-28 看板 #504：collectUidRefs 从硬编码 9 个 uid 键改为「/Uid$|^uid$/ 任意 uid 键」公共收口，
//   补漏 butterflyNoHost.sisterUid 等宿主/蝶变死亡演出引用（死因可验证、判据不放宽）；补 --selftest 正反合成牙。
//   保留 V1.1.2 并行诊断改进（报错附死亡原因）。
export const VER = 'tests/health-rules/9176-death-has-show.js V1.1.3';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { isEmptyList } from '../_lib/health-assert-base.js';
const FRAME_BOUNDARY = new Set([
    FACT_TYPES.ATTACK,
    FACT_TYPES.ROUND_START,
    FACT_TYPES.ROUND_END
]);
function isBookkeepingDeath(reason) {
    const r = String(reason || '');
    return r.indexOf('终局清场') !== -1 || r.indexOf('战斗结束') !== -1 || r.indexOf('补账') !== -1
        || r.indexOf('蝶变') !== -1 || r.indexOf('香消玉殒') !== -1;
}
export function collectUidRefs(node, out) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
        for (const x of node) collectUidRefs(x, out);
        return;
    }
    for (const k of Object.keys(node)) {
        const v = node[k];
        // #504：硬编码 9 键漏看 butterflyNoHost.sisterUid（宿主阵亡→小昭·姊同帧死亡的真实演出），
        //   改为按「/Uid$/ 或 uid」公共形态收口：仍要求同帧存在指向该 uid 的真实事实，不认纯名字提及。
        if ((k === 'uid' || k === 'uidA' || k === 'uidD' || /Uid$/.test(k))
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
        let mentionUids = new Set();
        let frameDeaths = [];
        const flushFrame = () => {
            for (const dth of frameDeaths) {
                if (dth.uid == null) continue;
                if (isBookkeepingDeath(dth.reason)) continue;
                if (!mentionUids.has(dth.uid)) {
                    errs.push('死亡无演出：' + (dth.name || dth.uid) + '（uid ' + dth.uid + '）的 UNIT_DEATH@'
                        + dth.idx + '（原因 ' + (dth.reason || '?') + '）同一 step 内找不到任何受击/演出事实');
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

export function selftest() {
    const bad = [];
    const death = { factType: FACT_TYPES.UNIT_DEATH, data: { uid: 'u7', name: '小昭·姊', reason: '死亡结算', hpBefore: 0, hpAfter: 0 } };
    const boundary = { factType: FACT_TYPES.ATTACK, data: { attacker: { uid: 'u99' } } };
    const pos = rule334.test({}, [], [], [], [], [], [
        boundary,
        { factType: FACT_TYPES.BUTTERFLY_NO_HOST, data: { unitName: '小昭·姊', sisterUid: 'u7' } },
        death,
        boundary
    ]);
    if (!pos || pos.fail !== false) bad.push('正路径：butterflyNoHost.sisterUid 的真实演出未被认出 ⇒ 假红');
    const neg = rule334.test({}, [], [], [], [], [], [
        boundary,
        { factType: FACT_TYPES.BUFF_SUMMARY, data: { unitName: '小昭·姊', allyTeamUids: ['u2'] } },
        death,
        boundary
    ]);
    if (!neg || neg.fail !== true || !String(neg.msg).includes('死亡无演出')) bad.push('负路径：仅名字提及无 uid 竟被当成演出 ⇒ 判据放松');
    const book = { factType: FACT_TYPES.UNIT_DEATH, data: { uid: 'u7', name: '小昭·姊', reason: '复活前补账（待死未结算）', hpBefore: 0, hpAfter: 0 } };
    const bk = rule334.test({}, [], [], [], [], [], [boundary, book, boundary]);
    if (!bk || bk.fail !== false) bad.push('记账死亡豁免失效 ⇒ 假红');
    if (bad.length) { console.log('❌ 9176 --selftest：' + bad.join('；')); process.exit(1); }
    console.log('✅ 9176 --selftest 3/3 PASS（sisterUid 演出 / 纯名字负样本 / 记账死亡豁免）');
    process.exit(0);
}

if (process.argv.includes('--selftest')) selftest();
