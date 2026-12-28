export const VER = 'tests/wei-leech-quota-selftest.mjs V1.0.0';
import { fileURLToPath } from 'node:url';
globalThis.fetch = async (url) => {
    const fs = await import('node:fs');
    const text = fs.readFileSync(fileURLToPath(new URL(url)), 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
};
import { rule106 } from './health-rules/9040-wei-bloodsiphon.js';
import { loadGameData } from '../core/201-config-5v5.js';
let dataReady = false;
try {
    await loadGameData();   // 异步（fetch content/001-game-data.json），必须 await，漏了会静默拿到 null
    dataReady = true;
} catch (e) {
    dataReady = false;
    console.log('⚠ gameData 加载失败：' + (e && e.message ? e.message : e));
}
const WEI = { name: '韦一笑', uid: 101 };
function makeCase(opts) {
    const attack = {
        factType: 'attack',
        data: {
            attacker: { ...WEI, hp: opts.snapHp, maxHp: opts.snapMaxHp },
            snap: opts.snapReal != null ? { attackerHpReal: opts.snapReal } : {},
            dmgResult: { dmg: opts.dmg != null ? opts.dmg : 10 }
        }
    };
    const leech = {
        factType: 'weiLeech',
        data: { ...WEI, heal: opts.heal, healActual: opts.healActual, healNominal: opts.healNominal, newMaxHp: 100, maxHpDelta: opts.heal }
    };
    return { log: [{ text: '🦇 青翼蝠王·吸血+' + opts.heal }], facts: [attack, leech] };
}
function run(opts) {
    const c = makeCase(opts);
    const res = rule106.test({}, c.log, [], [], [], [], c.facts);
    if (res === 'skip') return 'skip';
    return res && res.fail ? 'fail' : 'pass';
}
const CASES = [
    ['R1 落地值大于声明额度（报大数）', { snapHp: 50, snapMaxHp: 100, heal: 9, healActual: 9, healNominal: 4 }, 'fail'],
    ['R2 快照满血却落下 +3，且无额度链可核', { snapHp: 100, snapMaxHp: 100, heal: 3, healActual: null, healNominal: null }, 'fail'],
    ['R3 落地值超过快照缺口且额度链自相矛盾', { snapHp: 80, snapMaxHp: 100, heal: 30, healActual: 12, healNominal: 12 }, 'fail'],
    ['R4 heal 为小数（previewHeal 出口取整被改）', { snapHp: 50, snapMaxHp: 100, heal: 2.5, healActual: 2, healNominal: 2 }, 'fail'],
    ['R5 heal 为负（方向写反）', { snapHp: 50, snapMaxHp: 100, heal: -2, healActual: -2, healNominal: -2 }, 'fail'],
    ['R6 缺口充足却落 0、额度链说应落 5（max(1) 漏守）', { snapHp: 50, snapMaxHp: 100, heal: 0, healActual: 0, healNominal: 5 }, 'fail'],
    ['R7 比例上限越界（+40 远超 dmg×0.35）', { snapHp: 10, snapMaxHp: 200, heal: 40, healActual: 40, healNominal: 40, dmg: 20 }, 'fail'],
    ['P1 快照取整掩盖了 0.4 缺口（seed19s7 原型）', { snapHp: 27, snapMaxHp: 27, snapReal: 26.6, heal: 1, healActual: 1, healNominal: 1 }, 'pass'],
    ['P2 同帧前序吸血抬高上限（seed6s2 原型）', { snapHp: 98, snapMaxHp: 102, snapReal: 98.01, heal: 4, healActual: 4, healNominal: 3.96 }, 'pass'],
    ['P3 满血落 0（previewHeal 夹缺口，合法）', { snapHp: 100, snapMaxHp: 100, heal: 0, healActual: 0, healNominal: 0 }, 'pass'],
    ['P4 有缺口正常落地', { snapHp: 60, snapMaxHp: 100, heal: 5, healActual: 5, healNominal: 5, dmg: 40 }, 'pass'],
    ['P5 小缺口落 1（floor 后夹到 1）', { snapHp: 99.6, snapMaxHp: 100, snapReal: 99.6, heal: 1, healActual: 1, healNominal: 1 }, 'pass']
];
let bad = 0;
let skipped = 0;
for (const [name, opts, want] of CASES) {
    if (name.startsWith('R7') && !dataReady) {
        skipped++;
        console.log(`⏭ ${name}：gameData 未加载，A4 无从核对（未覆盖，不计通过）`);
        continue;
    }
    const got = run(opts);
    if (got !== want) {
        bad++;
        console.log(`❌ ${name}：期望 ${want}，实得 ${got}`);
    }
}
if (bad === 0) {
    const pos = CASES.filter(c => c[2] === 'pass').length;
    const neg = CASES.filter(c => c[2] === 'fail').length - skipped;
    console.log(`✅ 韦一笑吸血额度判据自检通过（${CASES.length - skipped} 条：正向 ${pos} 条零误报 / 反向 ${neg} 条全咬住${skipped ? '；另有 ' + skipped + ' 条未覆盖' : ''}）`);
    process.exit(0);
}
console.log(`❌ 韦一笑吸血额度判据自检失败 ${bad} 条`);
process.exit(1);
