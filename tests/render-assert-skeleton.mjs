import { readFileSync } from 'node:fs';
const KNOWN_TYPES = new Set(['attack-group', 'buff-swap', 'buff-push', 'txt', 'skill', 'death', 'fact']);
function checkEntry(e, idx) {
  const out = [];
  if (!e || typeof e !== 'object') {
    out.push({ name: `entry[${idx}] 非对象`, pass: false, detail: 'log 条目必须是对象' });
    return out;
  }
  if (typeof e.type !== 'string') {
    out.push({ name: `entry[${idx}] 缺 type`, pass: false, detail: '条目缺少 type 字段' });
  } else if (!KNOWN_TYPES.has(e.type)) {
    out.push({ name: `entry[${idx}] 未知 type=${e.type}`, pass: true, detail: '未知类型，仅提示' });
  }
  if (e.type === 'buff-swap') {
    if (!Array.isArray(e.swaps)) {
      out.push({ name: `entry[${idx}] buff-swap 缺 swaps[]`, pass: false, detail: 'buff-swap 条目未带 swaps 数组' });
    } else {
      e.swaps.forEach((s, i) => {
        if (!s || typeof s.uid === 'undefined' || typeof s.name !== 'string' ||
            typeof s.fromPos !== 'number' || typeof s.toPos !== 'number') {
          out.push({ name: `entry[${idx}] swaps[${i}] 字段不全`, pass: false,
            detail: 'swap 元素需含 uid(number/string)/name(string)/fromPos(number)/toPos(number)' });
        }
      });
    }
  }
  if (e.type === 'attack-group' && e._fxSnapshot) {
    const fx = e._fxSnapshot;
    if (typeof fx.attackerPos !== 'number' || typeof fx.defenderPos !== 'number') {
      out.push({ name: `entry[${idx}] attack-group._fxSnapshot 坐标缺失`, pass: false,
        detail: '需 attackerPos/defenderPos 均为 number' });
    }
  }
  if (e.type === 'buff-push') {
    if (typeof e.pushTargetUid === 'undefined' && typeof e.behindUid === 'undefined') {
      out.push({ name: `entry[${idx}] buff-push 缺目标 uid`, pass: false,
        detail: 'buff-push 需 pushTargetUid 或 behindUid' });
    }
  }
  if (out.length === 0) out.push({ name: `entry[${idx}] 契约通过`, pass: true, detail: '' });
  return out;
}
export function assertRenderLog(log) {
  const fail = [];
  const warn = [];
  if (!Array.isArray(log)) {
    return { fail: [{ name: 'log 非数组', pass: false, detail: '传入的渲染日志必须是数组' }], warn: [], total: 0 };
  }
  log.forEach((e, idx) => {
    const res = checkEntry(e, idx);
    res.forEach(r => { (r.pass ? warn : fail).push(r); });
  });
  return { fail, warn: warn.filter(w => w.name.startsWith('entry') && w.detail === '未知类型，仅提示'), total: log.length };
}
function selftest() {
  let ok = true;
  const cases = [
    { tag: '正-buff-swap 完整', entry: { type: 'buff-swap', swaps: [{ uid: 8, name: '空性', fromPos: 3, toPos: 5 }] }, expectFail: false },
    { tag: '正-attack-group 带快照', entry: { type: 'attack-group', _fxSnapshot: { attackerPos: 5, defenderPos: 2 } }, expectFail: false },
    { tag: '正-buff-push 带目标', entry: { type: 'buff-push', pushTargetUid: 3 }, expectFail: false },
    { tag: '正-txt 无名无碍', entry: { type: 'txt', text: 'hello' }, expectFail: false },
    { tag: '负-buff-swap 掉 swaps', entry: { type: 'buff-swap' }, expectFail: true },
    { tag: '负-buff-swap swaps 缺 uid', entry: { type: 'buff-swap', swaps: [{ name: '空性', fromPos: 3, toPos: 5 }] }, expectFail: true },
    { tag: '负-attack-group 快照缺坐标', entry: { type: 'attack-group', _fxSnapshot: { attackerPos: 5 } }, expectFail: true },
    { tag: '负-buff-push 无目标', entry: { type: 'buff-push' }, expectFail: true },
    { tag: '负-缺 type', entry: { name: '无 type' }, expectFail: true },
  ];
  console.log('=== render-assert-skeleton --selftest ===');
  for (const c of cases) {
    const res = checkEntry(c.entry, 0);
    const failed = res.some(r => !r.pass);
    const got = failed; // 该条目是否产生了 fail
    const pass = (got === c.expectFail); // 期望 fail 的产生了 fail=对；期望 pass 的没产生 fail=对
    if (!pass) ok = false;
    console.log(`${pass ? '✅' : '❌'} ${c.tag} | 期望${c.expectFail ? 'fail' : 'pass'} 实际${got ? 'fail' : 'pass'}`);
  }
  const goodLog = [
    { type: 'buff-swap', swaps: [{ uid: 8, name: '空性', fromPos: 3, toPos: 5 }] },
    { type: 'attack-group', _fxSnapshot: { attackerPos: 5, defenderPos: 2 } },
    { type: 'buff-push', pushTargetUid: 3 },
    { type: 'txt', text: 'x' },
  ];
  const r = assertRenderLog(goodLog);
  if (r.fail.length !== 0) { ok = false; console.log('❌ 正向装配应 0 fail，实际', r.fail.length); }
  else console.log(`✅ 正向装配 ${r.total} 条 0 fail`);
  console.log(ok ? 'SELFTEST_PASS' : 'SELFTEST_FAIL');
  return ok;
}
function checkFile(path) {
  let raw;
  try { raw = readFileSync(path, 'utf8'); }
  catch (e) { console.error('读取失败:', e.message); process.exit(2); }
  let log;
  try { log = JSON.parse(raw); } catch (e) { console.error('JSON 解析失败:', e.message); process.exit(2); }
  const r = assertRenderLog(log);
  console.log(`=== render-assert 对 ${path}（${r.total} 条）===`);
  if (r.fail.length === 0) {
    console.log(`✅ 全部通过（warn ${r.warn.length} 条：多为未知 type 提示）`);
    process.exit(0);
  } else {
    console.log(`❌ ${r.fail.length} 条契约违例：`);
    r.fail.forEach(f => console.log(`  - ${f.name}: ${f.detail}`));
    process.exit(1);
  }
}
const mode = process.argv[2] || '--selftest';
if (mode === '--selftest' || mode === undefined) {
  process.exit(selftest() ? 0 : 1);
} else if (mode === '--check') {
  const f = process.argv[3];
  if (!f) { console.error('用法: --check <file.json>'); process.exit(2); }
  checkFile(f);
} else {
  console.error('未知参数:', mode);
  process.exit(2);
}
