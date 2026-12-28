export const VER = 'tests/rewind-guard-prereq-case.mjs V1.0.0';
import { runChildWithEnv, ENV_SKIP_REASON, isSpawnEnvFailure } from './rewind-probe-sandbox-case.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), '..');
const R = [];
function check(name, cond, detail) {
    R.push({ name, ok: !!cond });
    console.log((cond ? '  ✓ ' : '  ✗ ') + name + (detail ? ' — ' + detail : ''));
}
const CHILD = process.env.HC_PREREQ_CHILD || '';
if (CHILD) {
    const which = CHILD.split('-')[0];               // '9158' / '9159'
    const mod = await import('./health-rules/' + which + '-rewind-' +
        (which === '9158' ? 'gate-park-runtime.js' : 'snapshot-restore-runtime.js'));
    const key = Object.keys(mod).find(k => k.startsWith('rule'));
    let res = null, err = null;
    try { res = mod[key].test({}, () => { }); } catch (e) { err = String((e && e.message) || e); }
    console.log('PREREQ_RESULT ' + JSON.stringify({ res, err }));
    process.exit(0);
}
const BOGUS_EXE = path.join(ROOT, '__no_such_node_binary__');
for (const which of ['9158', '9159']) {
    const child = runChildWithEnv(SELF, { HC_PREREQ_CHILD: which + '-spawnfail', HC_PROBE_EXE: BOGUS_EXE });
    const out = child.out || '';
    const m = /PREREQ_RESULT\s+(\{.*\})/.exec(out);
    let res = null;
    try { res = m ? JSON.parse(m[1]).res : null; } catch (e) { res = null; }
    const isSkip = res === 'skip';
    const notFail = !(res && typeof res === 'object' && res.fail === true);
    check('① 子进程起不来时规则 ' + which + ' 必须返回 skip（不得 fail:true）',
        isSkip && notFail, 'res=' + JSON.stringify(res));
    check('① 子进程起不来时规则 ' + which + ' 必须打印「' + ENV_SKIP_REASON + '」',
        out.indexOf(ENV_SKIP_REASON) >= 0, out.split('\n').filter(l => /守卫前提失效/.test(l))[0] || '没打印');
}
const MUT_FOR = { '9158': 'no-gate', '9159': 'steps-live' };
for (const which of ['9158', '9159']) {
    const child = runChildWithEnv(SELF, { HC_PREREQ_CHILD: which + '-mut', HC_PROBE_MUT: MUT_FOR[which] });
    const out = child.out || '';
    const m = /PREREQ_RESULT\s+(\{.*\})/.exec(out);
    let res = null;
    try { res = m ? JSON.parse(m[1]).res : null; } catch (e) { res = null; }
    const isFail = !!(res && typeof res === 'object' && res.fail === true);
    check('② 改坏 ui/727（' + MUT_FOR[which] + '）时规则 ' + which + ' 仍必须报红 fail:true',
        isFail, 'res=' + JSON.stringify(res && res.msg ? res.msg.slice(0, 90) : res));
    check('② 改坏 ui/727 时规则 ' + which + ' 不得返回 skip（豁免只给环境问题，不给真缺陷）',
        res !== 'skip', 'res=' + JSON.stringify(res));
}
const bad = R.filter(x => !x.ok);
if (bad.length) {
    console.log('RESULT: FAIL (' + bad.length + '/' + R.length + ' 条断言失败)');
    process.exit(1);
}
console.log('RESULT: PASS (' + R.length + ' 条断言全过) · 守卫前提失效自证（起不来 ⇒ skip / 改坏 ⇒ 仍红）');
process.exit(0);
