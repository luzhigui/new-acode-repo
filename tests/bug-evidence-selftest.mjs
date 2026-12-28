// tests/bug-evidence-selftest.mjs — Bug 现场切片新证据链离线自检（不跑战斗、不碰 DOM）
// 覆盖：结构化 fact 保关键字段 / 锚点时刻前后快照 / 全量名单含召唤物 / 日志与飘字重复检测 / 锚点 facts 窗口
// 跑法：node tests/bug-evidence-selftest.mjs → 全部 PASS EXIT=0；任一不符 EXIT=1。
// 预估字节数：约 5.5 KB
// V1.0.0 | 2026-12-28 新增：2026-12 切片升级（召唤物/锚点快照/fact结构/显示轨迹/重复检测）回归自证
export const VER = 'tests/bug-evidence-selftest.mjs V1.0.0';

// 361 → 104 顶层会挂 window.GlobalStore，故先做无头垫片，再动态 import
globalThis.window = globalThis;
globalThis.localStorage = {
    _d: new Map(),
    getItem(k) { return this._d.has(k) ? this._d.get(k) : null; },
    setItem(k, v) { this._d.set(k, String(v)); },
    removeItem(k) { this._d.delete(k); }
};

const mod = await import('../modules/361-error-capture-data.js');
const { GlobalStore } = await import('../infra/104-global-store.js');
const { FACT_TYPES } = await import('../infra/106-battle-enums.js');
const fs = await import('node:fs');
const path = await import('node:path');
const { fileURLToPath } = await import('node:url');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let ok = 0, bad = 0;
function check(name, cond) {
    if (cond) { ok++; console.log('  ✅ ' + name); }
    else { bad++; console.log('  ❌ ' + name); }
}
function units() {
    return [
        { uid: 'u1', name: '寒离飒', camp: 'ally', pos: 2, hp: 90, maxHp: 120, atk: 30, def: 20, alive: true,
          state: { _hlsCharge: 2, _acted: true, _shield: 40 } },
        { uid: 'e1', name: '雄鹰', camp: 'ally', pos: 5, hp: 50, maxHp: 50, atk: 18, def: 12, alive: true,
          isCarryEagle: true, state: { _acted: false } },
        { uid: 'f1', name: '雌鹰', camp: 'ally', pos: 6, hp: 50, maxHp: 50, atk: 18, def: 12, alive: true,
          isEagleFemale: true, state: {} }
    ];
}

console.log('bug-evidence-selftest ' + mod.VER + ' / ' + VER);
{
    const f = mod.compactFactStructured({
        factType: 'heal',
        data: {
            unitName: '寒离飒', unitUid: 'u1', label: '左拳·九阳回复', heal: 19,
            hpBefore: 90, hpAfter: 109, note: '回复 19 点生命',
            nested: { target: { uid: 'u1', name: '寒离飒' } },
            extra1: 1, extra2: 2, extra3: 3, extra4: 4, extra5: 5, extra6: 6, extra7: 7, extra8: 8
        }
    });
    check('结构化 fact 保留 label/heal/hpBefore/hpAfter/unitUid', !!f && f.data.label === '左拳·九阳回复' && f.data.heal === 19 && f.data.hpBefore === 90 && f.data.hpAfter === 109 && f.data.unitUid === 'u1');
    check('结构化 fact 不把关键 JSON 截在 160 字前', JSON.stringify(f).length > 80 && !JSON.stringify(f).includes('…(截断)'));
}
{
    mod.clearBugEvidence();
    mod.recordLogSnapshot(100, { round: 3, factIndex: 2, factType: FACT_TYPES.SKILL_ANNOUNCE, text: '<span>🦅 雄鹰振翅！寒离飒 恢复行动力</span>' }, units());
    mod.updateLogSnapshotAfter(100, [
        { uid: 'u1', name: '寒离飒', camp: 'ally', pos: 2, hp: 90, maxHp: 120, alive: true, state: { _hlsCharge: 3 } },
        { uid: 'e1', name: '雄鹰', camp: 'ally', pos: 5, hp: 50, maxHp: 50, alive: true, isCarryEagle: true, state: { _acted: true } }
    ]);
    const snap = mod.getAnchorSnapshot(100);
    check('锚点快照按 battleLog 下标取回', !!snap && snap.logNo === 100 && snap.round === 3 && snap.factIndex === 2);
    check('锚点快照同时保留 before 与 after（血量/状态能看出这一行改了什么）',
        !!snap && snap.before.find(u => u.uid === 'u1').state._hlsCharge === 2 &&
        snap.after.find(u => u.uid === 'u1').state._hlsCharge === 3);
    check('锚点快照含召唤物（雄鹰/雌鹰）与 uid', !!snap && snap.before.some(u => u.name === '雌鹰' && u.uid === 'f1' && u.summon === true));
    const near = mod.getAnchorSnapshot(101);
    check('锚点快照允许 ±2 行容错命中', !!near && near.logNo === 100);

    GlobalStore.set('battleFacts', [
        { factType: 'roundStart', data: { round: 3 } },
        { factType: 'attack', data: { attacker: { uid: 'u1', name: '寒离飒' }, target: { uid: 'e1', name: '雄鹰' }, dmgResult: 12 } },
        { factType: 'heal', data: { unitName: '寒离飒', unitUid: 'u1', label: '左拳·九阳回复', heal: 19, hpBefore: 90, hpAfter: 109 } },
        { factType: FACT_TYPES.SKILL_ANNOUNCE, data: { unitName: '雄鹰', unitUid: 'e1', floatUid: 'u1', skillName: '雄鹰', note: '🦅 雄鹰振翅！寒离飒 恢复行动力', restoreActed: true } },
        { factType: 'heal', data: { unitName: '寒离飒', unitUid: 'u1', label: '左拳·九阳回复', heal: 19, hpBefore: 109, hpAfter: 128 } }
    ]);

    const lc = mod.buildLogContext('manual', '雌鹰为什么恢复行动力', ['寒离飒'], null, {
        total: 120, from: 100, anchor: 0, logNo: 100, indexBasis: 'battleLog',
        nos: [100, 101, 102],
        lines: [
            '🦅 雄鹰振翅！寒离飒 恢复行动力',
            '左拳·九阳回复：回复 19 点生命',
            '左拳·九阳回复：回复 19 点生命'
        ]
    });
    check('切片附上锚点时刻快照（不是保存时状态）', !!lc && !!lc.anchorSnapshot && lc.anchorSnapshot.logNo === 100 && lc.anchorSnapshot.before.find(u => u.name === '寒离飒').hp === 90);
    check('切片名单从快照补进召唤物，锚点单位不再误标成名单第一个', !!lc && lc.names.includes('雄鹰') && lc.names.includes('雌鹰'));
    check('切片附上锚点步完整 fact 窗口（结构化对象）', !!lc && lc.anchorFactsSource === 'anchor' && Array.isArray(lc.anchorFacts) && lc.anchorFacts.some(f => f.factType === 'heal' && f.data.label === '左拳·九阳回复'));
    check('切片能标出相邻重复日志行（两行回复日志证据）', !!lc && lc.duplicates.log.some(d => d.index === 2 && d.prevIndex === 1));
    check('切片 nos 使用 battleLog 下标而不是 DOM 下标', !!lc && lc.indexBasis === 'battleLog' && lc.nos[0] === 100 && lc.total === 120);
}
{
    mod.clearBugEvidence();
    mod.recordUiTrace({ kind: 'healFloat', uid: 'u1', name: '寒离飒', text: '+19', value: 19, logNo: 100, domLines: 10 });
    mod.recordUiTrace({ kind: 'healFloat', uid: 'u1', name: '寒离飒', text: '+19', value: 19, logNo: 100, domLines: 10 });
    const t = mod.getUiTrace(10);
    const dup = mod.detectDuplicateUiTrace(t);
    check('显示事件轨迹记录飘字并按 kind+uid+text 检出重复', t.length === 2 && dup.length === 1 && dup[0].kind === 'healFloat' && dup[0].uid === 'u1');
}
{
    // 回放时序回归静态守门（2026-12-28 召唤/死亡提前剧透修复 27fb149e）：
    //   召唤必须按日志行 revealSummonedUnit、整步 syncStoreFromStep 必须在日志循环之后，防止以后又被挪回步首。
    const play = fs.readFileSync(path.join(ROOT, 'player/504-player-play-step.js'), 'utf8');
    const sync = fs.readFileSync(path.join(ROOT, 'player/506-player-step-sync.js'), 'utf8');
    const loopIdx = play.indexOf('for (let i = 0; i < log.length; i++)');
    const fullSyncIdx = play.indexOf('syncStoreFromStep(c, step);');
    check('回放时序守门：召唤按日志行 revealSummonedUnit 落位', play.includes('revealSummonedUnit(c, step, rawEntry)') && sync.includes('export function revealSummonedUnit'));
    check('回放时序守门：整步 syncStoreFromStep 在逐条日志循环之后，不在步首提前刷终局', loopIdx >= 0 && fullSyncIdx > loopIdx);
    check('回放时序守门：步首只补真正复活单位，不再整步 sync', /syncRevivedUnitsFromStep\(c, step\)/.test(play) && !/syncStoreFromStep\(c, step\)/.test(play.slice(0, loopIdx)));
}
{
    const s1 = mod.bugSignature({ note: '【应该】修复A\n【步骤】x', units: ['寒离飒', '雄鹰'] });
    const s2 = mod.bugSignature({ note: '【应该】修复A\n【步骤】x', units: ['雄鹰', '寒离飒'] });
    const s3 = mod.bugSignature({ note: '【应该】另一个问题', units: ['寒离飒'] });
    check('Bug 记录签名：同描述同角色（顺序无关）同签名，不同问题不同签名', s1 === s2 && s1 !== s3);
    check('生命周期标签归一化（未知值回落待处理）', mod.normalizeBugStatus('fixed') === 'fixed' && mod.normalizeBugStatus('xyz') === 'open' && mod.bugStatusLabel('guarded') === '已加守门');
}
console.log(`结果：${ok} PASS / ${bad} FAIL`);
if (bad > 0) process.exit(1);