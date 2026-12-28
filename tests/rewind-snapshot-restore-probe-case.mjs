export const VER = 'tests/rewind-snapshot-restore-probe-case.mjs V1.0.0';
import { installDom, makeFakeStore, mkStep, loadRewind, runChildWithEnv, envSkipMarker, check, summarize, REPO } from './rewind-probe-sandbox-case.mjs';
import { fileURLToPath } from 'node:url';
const SELF = fileURLToPath(import.meta.url);
const MUTATIONS = {
    'steps-live': (src) => src.replace(
        "S.steps = steps.slice();",
        "S.steps = steps;  // 故意不定格：拿活数组"),
    'restore-to-player-step': (src) => src.replace(
        "const last = c._rewindLastStep || S.steps[S.steps.length - 1];",
        "const last = S.steps[Math.max(0, S.stepIdx)];  // 故意还原到玩家拨到的那一步"),
    'no-clear-steps': (src) => src.replace(
        "    S.steps = [];\n    S.cueCache.clear();",
        "    /* 故意不清步数 */\n    S.cueCache.clear();"),
    'snapshot-no-speed': (src) => src.replace(
        "        speed: GlobalStore.get('speed'),",
        "        /* 故意漏存倍速 */")
};
const R = [];
installDom();
const { GlobalStore, getPlayerContext } = await import('../infra/104-global-store.js');
const { STATE } = await import('../core/201-config-5v5.js');
const { FACT_TYPES } = await import('../infra/106-battle-enums.js');
const { startBattleRecording, feedBattleStep, getLiveRecordedSteps } = await import('../player/513-battle-export.js');
const rw = await loadRewind(process.env.HC_PROBE_MUT || '', MUTATIONS);
const store = makeFakeStore();
const MARK_LOG = [{ text: '真账本-日志-哨兵' }];
const MARK_FACTS = [{ factType: FACT_TYPES.ROUND_START, data: { round: 1 } }];
GlobalStore.set('battleStore', store);
GlobalStore.set('gs', STATE.RUNNING);
GlobalStore.set('isPaused', false);
GlobalStore.set('speed', 300);
GlobalStore.set('activeBuffs', []);
GlobalStore.set('battleLog', MARK_LOG);
GlobalStore.set('battleFacts', MARK_FACTS);
startBattleRecording({ mode: 'probe' });
feedBattleStep(mkStep(['u1']), []);
feedBattleStep(mkStep(['u1', 'u2']), []);
feedBattleStep(mkStep(['u1', 'u2', 'u3']), []);
const c = getPlayerContext();
c._removedUids = new Set();
c._deathTimers = {};
c._lastLogType = null;
const uids = () => (store.getState().units || []).map(u => u.uid).sort().join(',');
try {
    const r1 = await rw.enterReview();
    check(R, '进场成功（gs=RUNNING 且已录 3 步）', !!(r1 && r1.ok), (r1 && r1.msg) || '');
    check(R, '① 进场后回看总步数 = 进场时的已录步数（3）', rw.getView().stepCount === 3,
        'stepCount=' + rw.getView().stepCount);
    feedBattleStep(mkStep(['u1', 'u2', 'u3', 'u4']), []);
    check(R, '② 回看期间真播新增的步不得进入回看（进度定格在进场那一刻）',
        rw.getView().stepCount === 3, 'stepCount=' + rw.getView().stepCount);
    rw.prevStep();   // 第 2 步 → 第 1 步
    rw.prevStep();   // 第 1 步 → 第 0 步
    check(R, '（前置）玩家已把进度拨到第 0 步', rw.getView().stepIdx === 0,
        'stepIdx=' + rw.getView().stepIdx);
    check(R, '（前置）拨到第 0 步后 store 落在第 0 步的阵容', uids() === 'u1', 'units=' + uids());
    c._rewindLastStep = getLiveRecordedSteps()[2];
    GlobalStore.set('speed', 999);           // 回看期间外部改了倍速（模拟用户滑速）
    let exitErr = null;
    try { rw.exitReview({ resume: false }); } catch (e) { exitErr = e; }
    check(R, '⑥ 退出回看不抛异常', !exitErr, exitErr ? String((exitErr && exitErr.message) || exitErr) : '');
    check(R, '③ 退出后画面还原到真实战场那一步（第 2 步阵容 u1,u2,u3），不是玩家拨到的第 0 步',
        uids() === 'u1,u2,u3', 'units=' + uids());
    check(R, '④ 退出后回看态全清（active=false / 步数归零 / 静默关）',
        rw.getView().active === false && rw.getView().stepCount === 0 && c.isRewinding === false,
        'active=' + rw.getView().active + ' stepCount=' + rw.getView().stepCount + ' isRewinding=' + c.isRewinding);
    check(R, '④ 退出后两份账本按引用还原', GlobalStore.get('battleLog') === MARK_LOG
        && GlobalStore.get('battleFacts') === MARK_FACTS);
    check(R, '⑤ 退出后倍速回到进场快照值（300），不能留回看期间的 999',
        GlobalStore.get('speed') === 300, 'speed=' + GlobalStore.get('speed'));
} catch (e) {
    check(R, '探针执行不抛异常', false, String((e && e.message) || e));
} finally {
    try { rw.exitReview({ resume: false }); } catch (e) { /* ignore */ }
}
const mutNames = Object.keys(MUTATIONS);
if (!process.env.HC_PROBE_MUT) {
    for (const name of mutNames) {
        const child = runChildWithEnv(SELF, { HC_PROBE_MUT: name });
        if (child.spawnError) {
            console.log(envSkipMarker('变异子进程起不来：' + child.spawnError));
            process.exit(0);
        }
        const crashed = /Error:|没改到任何字符/.test(child.out);
        const red = /RESULT:\s*FAIL/.test(child.out);
        const which = (child.out.match(/✗\s*(.+)/g) || []).map(s => s.replace(/✗\s*/, '').split(' — ')[0]);
        check(R, '反向样本「' + name + '」必须让本用例报红', red && !crashed,
            red ? ('红在：' + which.join(' / ')) : ('子进程没报红' + (crashed ? '（崩了）' : '') + ' ⇒ 这条判据没咬住'));
    }
}
const ok = summarize(R, '倒针回看快照语义 + 退出还原终点');
if (process.env.HC_PROBE_MUT) process.exit(ok ? 0 : 1);
process.exit(ok ? 0 : (process.exitCode || 1));
