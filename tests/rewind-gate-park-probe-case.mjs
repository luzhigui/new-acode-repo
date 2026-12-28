export const VER = 'tests/rewind-gate-park-probe-case.mjs V1.0.0';
import { installDom, makeFakeStore, mkStep, loadRewind, runChildWithEnv, envSkipMarker, check, summarize, REPO } from './rewind-probe-sandbox-case.mjs';
import { fileURLToPath } from 'node:url';
const SELF = fileURLToPath(import.meta.url);
const MUTATIONS = {
    'no-gate': (src) => src.replace(
        "if (!wasParked) c._rewindGate = () => new Promise((resolve) => { S.gateResolve = resolve; });",
        "if (false) c._rewindGate = () => new Promise((resolve) => { S.gateResolve = resolve; });"),
    'no-park-listen': (src) => src.replace(
        "if (inBattle) armPark();",
        "if (inBattle) unarmPark();  // 故意不注册停泊监听"),
    'no-release-gate': (src) => src.replace(
        "if (c && c._rewindGate) c._rewindGate = null;",
        "if (c && c._rewindGate) { /* 故意不清闸门句柄 */ }"),
    'resume-no-clear': (src) => src.replace(
        "        unarmPark();\n        c._rewindGate = null;",
        "        unarmPark();  // 故意不拆闸门")
};
const R = [];
installDom();
const { GlobalStore, getPlayerContext } = await import('../infra/104-global-store.js');
const { STATE } = await import('../core/201-config-5v5.js');
const { FACT_TYPES } = await import('../infra/106-battle-enums.js');
const { startBattleRecording, feedBattleStep } = await import('../player/513-battle-export.js');
const rw = await loadRewind(process.env.HC_PROBE_MUT || '', MUTATIONS);
const store = makeFakeStore();
GlobalStore.set('battleStore', store);
GlobalStore.set('gs', STATE.RUNNING);
GlobalStore.set('isPaused', false);
GlobalStore.set('speed', 300);
GlobalStore.set('activeBuffs', []);
GlobalStore.set('battleLog', [{ text: '真账本-哨兵' }]);
GlobalStore.set('battleFacts', [{ factType: FACT_TYPES.ROUND_START, data: { round: 1 } }]);
startBattleRecording({ mode: 'probe' });
feedBattleStep(mkStep(['u1']), []);
feedBattleStep(mkStep(['u1', 'u2']), []);
const c = getPlayerContext();
c._removedUids = new Set();
c._deathTimers = {};
c._lastLogType = null;
let gatePromise = null;
async function enter() {
    const p = rw.enterReview();
    if (typeof c._rewindGate === 'function') {
        try { gatePromise = c._rewindGate(); } catch (e) { /* ignore */ }
    }
    return await p;
}
try {
    const r1 = await enter();
    check(R, '进场成功（gs=RUNNING 且已有录制步）', !!(r1 && r1.ok), (r1 && r1.msg) || '');
    check(R, '① 进场必须挂推进闸门 c._rewindGate（战斗不得在回看面板背后偷跑）',
        typeof c._rewindGate === 'function', '类型=' + typeof c._rewindGate);
    let gateSettled = false;
    if (gatePromise && typeof gatePromise.then === 'function') gatePromise.then(() => { gateSettled = true; });
    await new Promise(r => setTimeout(r, 20));
    check(R, '① 闸门 promise 仍 pending（主循环停在步首，没偷跑）', gateSettled === false,
        'settled=' + gateSettled);
    rw.exitReview({ resume: false });
    check(R, '② 停泊退出后闸门保留（画面钉住，等用户点「继续」）',
        typeof c._rewindGate === 'function', '类型=' + typeof c._rewindGate);
    check(R, '② 停泊退出后 isPaused=true', GlobalStore.get('isPaused') === true);
    check(R, '② 停泊退出后 gs=PAUSED', GlobalStore.get('gs') === STATE.PAUSED);
    let released = false;
    if (gatePromise && typeof gatePromise.then === 'function') gatePromise.then(() => { released = true; });
    GlobalStore.set('isPaused', false);
    await new Promise(r => setTimeout(r, 30));
    check(R, '③ 点「继续」后闸门 promise 被放行（主循环能接着走）', released === true,
        'released=' + released);
    check(R, '③ 点「继续」后闸门句柄被清（c._rewindGate=null）', c._rewindGate === null,
        '类型=' + typeof c._rewindGate);
    await enter();
    rw.exitReview({ resume: true });
    check(R, '④ 「继续播」退出后闸门必须拆掉（否则战斗永远卡在步首）', c._rewindGate === null,
        '类型=' + typeof c._rewindGate);
    check(R, '④ 「继续播」退出后 gs=RUNNING', GlobalStore.get('gs') === STATE.RUNNING);
    check(R, '④ 「继续播」退出后 isPaused=false', GlobalStore.get('isPaused') === false);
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
const ok = summarize(R, '倒针推进闸门 + 停泊放行');
if (process.env.HC_PROBE_MUT) process.exit(ok ? 0 : 1);
process.exit(ok ? 0 : (process.exitCode || 1));
