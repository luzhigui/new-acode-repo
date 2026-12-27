// tests/fact-contract-behavior-probe.mjs V1.0.2 | 2026-12-27 看板 #451/#455/#461
// 干什么：fact 契约「声明 → 产出 → 消费」最小行为探针（V3.3 从检查源码长什么样转向验证战斗行为对不对）。
//   目标一 FACT_TYPES.ROUND_START：FACT_SPECS 声明 requiredFields:['round'] + renderFn:'renderRoundStartFact'；
//   目标二 FACT_TYPES.ROUND_END（#455）：同窗口验证声明 → 真回放产出 → renderRoundEndFact 消费非空文本；
//   目标三 FACT_TYPES.ENDLESS_BREATH（#461）：同窗口验证声明（requiredFields:['unitName','heal']）→ 真回放产出 → renderEndlessBreathFact 消费非空文本；
//   真跑单场引擎回放取实际发射的 fact，再调用真正注册的渲染器消费它（不是只查注册文本是否存在）。
//   反向样本：FACT_TYPES.XING_FEN_EXTRA_ATTACK 在同一样本窗口内「已声明但未产出」，说明判据边界（≠ 全局死代码）。
// 用法：node tests/fact-contract-behavior-probe.mjs [--selftest]
// 退出码：0 = 三个目标链三段全通且反向样本如实报未产出；1 = 有缺口；只读、不写盘、不录基线、不进 CHECKS。
// 预估字节数：约 11.6 KB（11911 字节）
export const VER = 'tests/fact-contract-behavior-probe.mjs V1.0.2';

// 环境垫片（与 fact-emission-census.mjs 同源，必须在引擎 import 之前）
globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.fetch = async (url) => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const p = fileURLToPath(new URL(url));
    return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(p, 'utf8')) };
};

import { CONFIG, loadGameData, loadHexEnhanceData } from '../core/201-config-5v5-test.js';
import { SeededRNG } from '../infra/102-core-utils.js';
import { createRoundStepper } from '../core/210-battle-round.js';
import { initBattleTeams } from '../modules/330-battle-init.js';
import { tickAndPickBuffs } from './_lib/buff-picker.mjs';
import { GlobalStore } from '../infra/104-global-store.js';
import { FACT_TYPES } from '../infra/106-battle-enums.js';
import { FACT_SPECS } from '../infra/107-fact-contract.js';
import { getFactRenderer } from '../render/406-fact-registry.js';
import '../render/411-facts-misc.js'; // 副作用：registerFactRenderer(ROUND_START/ROUND_END, renderRoundStartFact/renderRoundEndFact)
import '../render/410-facts-heal.js'; // 副作用：registerFactRenderer(ENDLESS_BREATH, renderEndlessBreathFact)

function* walkFacts(nodes) {
    for (const n of (nodes || [])) {
        if (!n || typeof n !== 'object') continue;
        if (n.factType) yield n;
        if (n.data && n.data.phantomFact) yield* walkFacts([n.data.phantomFact]);
        const inner = (n.data && Array.isArray(n.data.entries)) ? n.data.entries
            : (Array.isArray(n.entries) ? n.entries : null);
        if (inner) yield* walkFacts(inner);
    }
}

// 纯函数：三段链路判定（声明 / 产出 / 消费），可用合成夹具做正反自证
export function probeChain({ factType, declared, emitted, renderer, renderOutput }) {
    const gaps = [];
    if (!declared) gaps.push(`未声明：FACT_SPECS 缺 ${factType}`);
    const required = (declared && Array.isArray(declared.requiredFields)) ? declared.requiredFields : [];
    const valid = emitted.filter(f => required.every(k => f[k] !== undefined && f[k] !== null));
    if (emitted.length === 0) gaps.push(`未产出：回放 0 条 ${factType}`);
    else if (valid.length < emitted.length) gaps.push(`契约字段缺失：${emitted.length - valid.length} 条缺 ${required.join('/')}`);
    // renderLog 把 fact.data 传给渲染器；渲染器返回 { type, text } 或字符串
    const textOf = (o) => (o && typeof o === 'object') ? String(o.text ?? '').trim() : String(o ?? '').trim();
    const outText = textOf(renderOutput);
    if (typeof renderer !== 'function') gaps.push(`未消费：渲染器未注册（${factType}）`);
    else if (valid.length > 0 && !outText) gaps.push('未消费：渲染器对真实 fact 返回空输出');
    return { declared: !!declared, emitted: emitted.length, consumed: typeof renderer === 'function' && !!outText, gaps };
}

export function selfCheck() {
    const cases = [];
    const add = (label, ok, detail) => cases.push({ label, ok: !!ok, detail: detail || '' });
    const spec = { requiredFields: ['round'], renderFn: 'renderRoundStartFact' };
    const good = probeChain({ factType: 'ROUND_START', declared: spec, emitted: [{ factType: 'ROUND_START', round: 1 }], renderer: () => '第 1 回合', renderOutput: '第 1 回合' });
    add('① 正样本三段全通', good.gaps.length === 0 && good.consumed, good.gaps.join(' | '));
    add('② 反例：渲染器未注册', probeChain({ factType: 'ROUND_START', declared: spec, emitted: [{ round: 1 }], renderer: null, renderOutput: '' }).gaps.some(g => g.includes('未消费：渲染器未注册')), '');
    add('③ 反例：回放零产出', probeChain({ factType: 'ROUND_START', declared: spec, emitted: [], renderer: () => 'x', renderOutput: 'x' }).gaps.some(g => g.includes('未产出')), '');
    add('④ 反例：必填字段缺失', probeChain({ factType: 'ROUND_START', declared: spec, emitted: [{ factType: 'ROUND_START' }], renderer: () => 'x', renderOutput: 'x' }).gaps.some(g => g.includes('契约字段缺失')), '');
    add('⑤ 反例：未声明', probeChain({ factType: 'NOT_IN_SPEC', declared: null, emitted: [{ round: 1 }], renderer: () => 'x', renderOutput: 'x' }).gaps.some(g => g.includes('未声明')), '');
    const specEnd = { requiredFields: ['round'], renderFn: 'renderRoundEndFact' };
    const goodEnd = probeChain({ factType: 'ROUND_END', declared: specEnd, emitted: [{ factType: 'ROUND_END', round: 2 }], renderer: () => '第 2 回合结束', renderOutput: '第 2 回合结束' });
    add('⑥ 第二目标 ROUND_END 三段全通', goodEnd.gaps.length === 0 && goodEnd.consumed, goodEnd.gaps.join(' | '));
    add('⑦ 反例：ROUND_END 渲染器返回空输出', probeChain({ factType: 'ROUND_END', declared: specEnd, emitted: [{ factType: 'ROUND_END', round: 2 }], renderer: () => '', renderOutput: '' }).gaps.some(g => g.includes('未消费：渲染器对真实 fact 返回空输出')), '');
    const specBreath = { requiredFields: ['unitName', 'heal'], renderFn: 'renderEndlessBreathFact' };
    const goodBreath = probeChain({ factType: 'ENDLESS_BREATH', declared: specBreath, emitted: [{ factType: 'ENDLESS_BREATH', unitName: '张三丰', heal: 0 }], renderer: () => '☯ 生生不息', renderOutput: '☯ 生生不息' });
    add('⑧ 第三目标 ENDLESS_BREATH 三段全通', goodBreath.gaps.length === 0 && goodBreath.consumed, goodBreath.gaps.join(' | '));
    add('⑨ 反例：ENDLESS_BREATH 渲染器返回空输出', probeChain({ factType: 'ENDLESS_BREATH', declared: specBreath, emitted: [{ factType: 'ENDLESS_BREATH', unitName: '张三丰', heal: 0 }], renderer: () => '', renderOutput: '' }).gaps.some(g => g.includes('未消费：渲染器对真实 fact 返回空输出')), '');
    const bad = cases.filter(c => !c.ok);
    for (const c of cases) console.log(`${c.ok ? '✅' : '❌'} ${c.label}${c.detail ? '：' + c.detail : ''}`);
    if (bad.length) { console.error(`❌ fact-contract-behavior-probe --selftest：${bad.length}/${cases.length} 失败`); process.exit(1); }
    console.log(`✅ fact-contract-behavior-probe --selftest：${cases.length}/${cases.length} PASS（${VER}）`);
}

async function main() {
    await import('./_lib/install-mechanics.mjs');
    await loadGameData();
    await loadHexEnhanceData();
    const seed = 50, stage = 1, MAX_ROUND = Math.min(CONFIG.MAX_ROUND || 35, 8);
    GlobalStore.set('forceXiaoZhao', null);
    const rng = new SeededRNG(seed);
    const { allyTeam, enemyTeam } = initBattleTeams(stage, rng);
    let battleState = {
        ally: allyTeam.map(u => u.clone()),
        enemy: enemyTeam.map(u => u.clone()),
        round: 1,
        activeBuffs: tickAndPickBuffs([], allyTeam, enemyTeam, 1, seed, true),
        allAllies: allyTeam.map(u => u.clone()),
        _rng: rng
    };
    const byType = new Map();
    let winner = null, steps = 0;
    while (battleState.round <= MAX_ROUND) {
        const stepper = createRoundStepper(battleState);
        let lastStep = null;
        for (const step of stepper) {
            lastStep = step; steps++;
            for (const f of walkFacts(step.log)) {
                if (!byType.has(f.factType)) byType.set(f.factType, []);
                byType.get(f.factType).push(f);
            }
            if (step.winner) winner = step.winner;
        }
        if (winner || !lastStep) break;
        battleState = { ally: lastStep.ally.map(u => u.clone()), enemy: lastStep.enemy.map(u => u.clone()),
            round: lastStep.round + 1, activeBuffs: lastStep.activeBuffs, allAllies: lastStep.allAllies, _rng: lastStep._rng || rng };
    }

    const probeTarget = (factType) => {
        const emitted = (byType.get(factType) || []).map(f => f.data || {});   // 与 renderLog 同口径：渲染器消费 fact.data
        const renderer = getFactRenderer(factType);
        const renderOutput = renderer && emitted.length ? renderer(emitted[0]) : '';
        return {
            factType, emitted, renderer, renderOutput,
            res: probeChain({ factType, declared: FACT_SPECS[factType], emitted, renderer, renderOutput })
        };
    };
    const start = probeTarget(FACT_TYPES.ROUND_START);
    const end = probeTarget(FACT_TYPES.ROUND_END);
    const breath = probeTarget(FACT_TYPES.ENDLESS_BREATH);
    const reverseTarget = FACT_TYPES.XING_FEN_EXTRA_ATTACK;
    const reverseEmitted = byType.get(reverseTarget) || [];
    const reverse = probeChain({ factType: reverseTarget, declared: FACT_SPECS[reverseTarget], emitted: reverseEmitted,
        renderer: getFactRenderer(reverseTarget), renderOutput: '' });

    console.log(`=== fact 契约行为探针（seed=${seed} stage=${stage} 步=${steps} 结束=${winner || '未分胜负'}）===`);
    for (const t of [start, end, breath]) {
        const text = String(t.renderOutput?.text ?? t.renderOutput).slice(0, 60);
        console.log(`目标 ${t.factType}：声明=${t.res.declared}（requiredFields=${(FACT_SPECS[t.factType]?.requiredFields || []).join('/')}）· 产出=${t.res.emitted} 条 · 渲染器=${t.renderer ? t.renderer.name : '未注册'} · 消费输出=${JSON.stringify(text)}`);
    }
    console.log(`反向样本 ${reverseTarget}：声明=${reverse.declared} · 本窗口产出=${reverse.emitted} 条 ⇒ ${reverse.gaps.join('；') || '本窗口亦产出'}（样本窗口边界，非全局死代码结论）`);
    const gaps = [
        ...start.res.gaps.map(g => `${FACT_TYPES.ROUND_START}: ${g}`),
        ...end.res.gaps.map(g => `${FACT_TYPES.ROUND_END}: ${g}`),
        ...breath.res.gaps.map(g => `${FACT_TYPES.ENDLESS_BREATH}: ${g}`)
    ];
    if (gaps.length) {
        console.error('❌ 目标契约行为链缺口：' + gaps.join('；'));
        process.exit(1);
    }
    if (reverseEmitted.length === 0 && !reverse.gaps.some(g => g.includes('未产出'))) {
        console.error('❌ 反向样本判据未如实报未产出');
        process.exit(1);
    }
    console.log('✅ 三个目标契约「声明→产出→消费」全通，反向样本如实标注样本窗口边界');
    process.exit(0);
}

if (process.argv.includes('--selftest')) selfCheck();
else main().catch(e => { console.error('❌ fact-contract-behavior-probe 异常：', e); process.exit(1); });
