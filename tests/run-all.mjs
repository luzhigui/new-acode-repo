import { spawnSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { formatRedRows, formatObserveRows } from './health-red-attribution.mjs';
export const VER = 'tests/run-all.mjs V1.87.1';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const GATE_KEYS = (() => {
    try {
        const tiers = JSON.parse(readFileSync(path.join(root, 'tests/_registry/HEALTH_TIERS.json'), 'utf8'));
        const gates = Array.isArray(tiers.gateSet) ? tiers.gateSet : [];
        return new Set(gates.map(g => String(g.script || '').replace(/\\/g, '/') + '|' + JSON.stringify(Array.isArray(g.args) ? g.args : [])));
    } catch (e) {
        console.error('❌ 硬门禁白名单读取失败（tests/_registry/HEALTH_TIERS.json）：' + (e && e.message || e));
        process.exit(1);
    }
})();
const gateKey = c => String(c.script || '').replace(/\\/g, '/') + '|' + JSON.stringify(c.args || []);
const isGate = c => GATE_KEYS.has(gateKey(c));
const node = process.execPath;
const CHECKS = [
    { name: '静态扫描(import/枚举)', script: 'tests/9004static-scan.js', args: [] },
    { name: 'TypeScript静态类型检查(tsc)', script: 'node_modules/typescript/bin/tsc', args: ['--noEmit'] },
    { name: '主代码编号守门', script: 'tests/main-number-guard.mjs', args: [] },
    { name: '主代码陈旧引用扫描', script: 'tests/comment-ref-scan.mjs', args: [] },
    { name: '强制开关复位形态自检', script: 'tests/forced-case-reset-selftest.mjs', args: [] },
    { name: '分层依赖方向(新增闸门)', script: 'tests/layer-direction-scan.mjs', args: ['--enforce'] },
    { name: '静态契约一致性(门槛/翻译器)', script: 'tests/contract-consistency.mjs', args: [] },
    { name: '蓄意轰拳数值口径对账', script: 'tests/hit-shapes-consistency.mjs', args: [] },
    { name: '版本号遗忘抬升绊线', script: 'tests/ver-bump-selftest.mjs', args: [] },
    { name: '精英注册一致性', script: 'tests/registration-check.mjs', args: [] },
    { name: '规则回放(20seed×7关)', script: 'tests/rules-replay.mjs', args: [] },
    { name: '胜负基线闸门(18场)', script: 'tests/9021-baseline.js', args: ['--check'] },
    { name: '无头冒烟', script: 'tests/smoke-headless.mjs', args: [] },
    { name: '账本对照(声明vs实际)', script: 'tests/stat-decl-vs-actual-check.mjs', args: [] },
    { name: '静默位移判据自检(离线断言)', script: 'tests/silent-relocate-judge-selftest.mjs', args: [] },
    { name: '韦一笑吸血额度判据自检(离线断言)', script: 'tests/wei-leech-quota-selftest.mjs', args: [] },
    { name: '圣火令主动数值与斩杀落账自检(离线断言)', script: 'tests/hex-active-heal-dmg-selftest.mjs', args: [] },
    { name: '治疗吸血结算HP对账自检(离线断言)', script: 'tests/heal-settlement-hp-selftest.mjs', args: [] },
    { name: '死字段静态常量传播判据自检(离线断言)', script: 'tests/dead-field-constprop-selftest.mjs', args: [] },
    { name: '流星成长渲染判据自检(离线断言)', script: 'tests/meteor-growth-render-selftest.mjs', args: [] },
    { name: '对照器守卫自检(离线断言)', script: 'tests/contract-guard-selftest.mjs', args: [] },
    { name: '契约绑定键漂移自检(离线断言)', script: 'tests/contract-binding-drift-selftest.mjs', args: [] },
    { name: '规则绑定键漂移自检(离线断言)', script: 'tests/rule-binding-drift-selftest.mjs', args: [] },
    { name: '规则恒空转自检(离线断言)', script: 'tests/rule-idle-selftest.mjs', args: [] },
    { name: '判据分支级空转自检(离线断言)', script: 'tests/rule-branch-idle-selftest.mjs', args: [] },
    { name: '牙口证据链对账(离线断言)', script: 'tests/rule-teeth-evidence-selftest.mjs', args: [] },
    { name: '蝶血分支定向用例(妹永久嗜血)', script: 'tests/xiaozhao-brother-leech-case.mjs', args: [], tier: 'heavy' },
    { name: '版本常量漂移自检(离线断言)', script: 'tests/ver-drift-selftest.mjs', args: [] },
    { name: 'isDead修复回归护栏(蛛袭/寒毒)', script: 'tests/isdead-fix-guard.mjs', args: [], tier: 'heavy' },
    { name: '覆盖率/空转红线', script: 'tests/coverage-report.mjs', args: [] },
    { name: 'fact 发射普查(契约腐烂守门)', script: 'tests/fact-emission-census.mjs', args: [] },
    { name: '大样本fuzz(300seed×7关)', script: 'tests/fuzz-invariants.mjs', args: [], tier: 'heavy' },
    { name: '翻译层golden对照', script: 'tests/translate-golden.mjs', args: [], tier: 'heavy' },
    { name: '打包清单完整性(自动补全106)', script: 'tests/pack-manifest-check.mjs', args: [] },
    { name: 'D12规则自检与假绿域(295/296)', script: 'tests/d12-selfcheck-case.mjs', args: [] },
    { name: 'D12扫描器定向用例(13夹具+acorn守卫)', script: 'tests/d12v2-scan-case.mjs', args: [] },
    { name: '妹继承资格×整局时长轴对账', script: 'tests/buff-ttl-contract.mjs', args: [] },
    { name: '主代码注释旧短编号守门', script: 'tests/old-code-ref-guard.mjs', args: [] }
];
const OBSERVES = [
    { name: '工具登记表/抽卡池对账自检', script: 'tests/pool-reconcile-check.mjs', args: [], hard: true },
    { name: '读参漂移守卫·抽取器自证', script: 'tests/param-read-guard.mjs', args: ['--selftest'], hard: true },
    { name: '顶层台词池键普查', script: 'tests/taunt-key-audit.mjs', args: [], hard: true },
    { name: '顶层脚本挂载决策普查', script: 'tests/mount-decision-census.mjs', args: [], hard: true },
    { name: '公共clean口径等价性对拍', script: 'tests/lex-clean-equiv-case.mjs', args: [], hard: true },
    { name: '词条钩子顺序守门', script: 'tests/hook-order-check.mjs', args: [] },
    { name: '回合结算顺序守门', script: 'tests/round-order-check.mjs', args: [] },
    { name: '商店真值守门', script: 'tests/shop-truth-check.mjs', args: [] },
    { name: '渲染断言骨架自检', script: 'tests/render-assert-skeleton.mjs', args: [] },
    { name: 'hit机制迁移提醒', script: 'tests/hit-confirmed-migration-warn.mjs', args: [] },    // V1.74.0 #193：MEANING 反向缺口（真红翻成「其他」）只报不判红
    { name: '一键报告翻译覆盖率普查', script: 'tests/meaning-coverage-census.mjs', args: [], hard: true },
    { name: '规则号段/归属对账', script: 'tests/domain-ownership-census.mjs', args: [], hard: true },
    { name: '文案实物漂移普查', script: 'tests/doc-drift-census.mjs', args: [], hard: true },
    { name: '登记表扫描面自证370', script: 'tests/regkeys-scope-370-case.mjs', args: [], hard: true },
    { name: '消费点补充面自证371', script: 'tests/consumers-scope-371-case.mjs', args: [], hard: true },
    { name: '断链旁证面自证372', script: 'tests/brokenchain-peer-372-case.mjs', args: [], hard: true },
    { name: '命中落点面自证373', script: 'tests/hitlanding-373-case.mjs', args: [], hard: true },
    { name: '死字段triage B2逐条复核386', script: 'tests/fact-triage-b2-386-case.mjs', args: [], hard: true },
    { name: '载荷死字段普查', script: 'tests/fact-dead-field-scan.mjs', args: [] },
    { name: '结构不可达分支扫描', script: 'tests/structural-dead-branch-scan.mjs', args: [] },
    { name: '孤儿自检普查(不在清单里的)', script: 'tests/orphan-selftest-sweep.mjs', args: [] },
    { name: '沙箱易碎地基普查', script: 'tests/sandbox-fragility-scan.mjs', args: [] },
    { name: '地基可携化', script: 'tests/foundation-portability.mjs', args: [] },
    { name: '第二份快照普查', script: 'tests/second-source-scan.mjs', args: [] },
    { name: '提交声称vs落盘对账', script: 'tests/commit-claim-audit.mjs', args: [] },
    { name: '守门人的守门人', script: 'tests/guard-presence-scan.mjs', args: [] },
    { name: '海克斯分库启动链守门', script: 'tests/hex-boot-chain-guard.mjs', args: [] },
    { name: '海克斯强化接线守门', script: 'tests/hex-enhance-wiring-guard.mjs', args: [] },
    { name: '双海克斯效应哨兵', script: 'tests/hex-dual-effect-check.mjs', args: [], hard: true },
    { name: '海克斯配置三边闭环', script: 'tests/hex-config-closure-check.mjs', args: [], hard: true },
    { name: '海克斯逐键双档覆盖', script: 'tests/hex-dual-effect-check.mjs', args: ['--keys'], hard: true },
    { name: '信号通道守门(探针/fact藏匿点)', script: 'tests/signal-channel-guard.mjs', args: [] },
    { name: '小昭命名指称守门', script: 'tests/xiaozhao-naming-guard.mjs', args: [] },
    { name: '输出标签耦合守门', script: 'tests/output-label-coupling-guard.mjs', args: [] },
    { name: '蓄意轰拳演出归属守门', script: 'tests/hls-playback-ownership-guard.mjs', args: [] },
    { name: '变异树新鲜度绊线', script: 'tests/mutation-freshness-tripwire.mjs', args: [] },
    { name: '强制开关登记漂移守门', script: 'tests/force-switch-registry-drift-guard.mjs', args: [] },
    { name: '语义陈旧引用扫描', script: 'tests/semantic-stale-ref-scan.mjs', args: [] },
    { name: '看板解析(open 不设下限)', script: 'tests/board-state-count-guard.mjs', args: [] },
    { name: '看板 open 数自动补格', script: 'tests/board-open-seed-guard.mjs', args: [] },
    { name: 'fact 覆盖交叉自检', script: 'tests/fact-coverage-selftest.mjs', args: [] },
    { name: '清单新鲜度自检', script: 'tests/manifest-fresh-selftest.mjs', args: [] },
    { name: '中央登记簿交叉对账', script: 'tests/registry-cross-check.mjs', args: [] },
    { name: '体检模块语法扫描守门', script: 'tests/health-rules-syntax-sweep.mjs', args: [], hard: true },
    { name: '枚举契约表守门', script: 'tests/enum-contract-check.mjs', args: [], hard: true },
    { name: 'MECHANIC_META 覆盖守门', script: 'tests/mechanic-meta-coverage.mjs', args: [], hard: true },
    { name: '编排器自身完整性守门', script: 'tests/run-all-integrity-selftest.mjs', args: [], hard: true },
    { name: '结论行挑选口径守门', script: 'tests/pick-key-line-selftest.mjs', args: [], hard: true },
    { name: '机制装配收口守门', script: 'tests/mechanics-install-selftest.mjs', args: [], hard: true },
    { name: '变异锚点有效性绊线', script: 'tests/mutation-anchor-tripwire.mjs', args: [], hard: true },
    { name: '两本账口径自检(需回放产物)', script: 'tests/two-ledger-selfcheck.mjs', args: [] },
    { name: '体检报告解析自证', script: 'tests/health-report-parse-selftest.mjs', args: [], hard: true },
    { name: '并行接力漂移守门', script: 'tests/relay-drift-guard.mjs', args: [], hard: true },
    { name: '夜间成果合入守门', script: 'tests/nightly-merge-guard.mjs', args: [], hard: true },
    { name: '变异指纹换行等价自证', script: 'tests/mutation-fp-eol-selftest.mjs', args: [], hard: true },
    { name: '入口路径强制', script: 'tests/entry-path-guard.mjs', args: ['--enforce'], hard: true },
    { name: '转交队列出口守门', script: 'tests/transfer-exit-guard.mjs', args: [], hard: true },
    { name: '转交块交付守门', script: 'tests/transfer-block-guard.mjs', args: [], hard: true },
    { name: '多会话文件所有权守门', script: 'tests/session-scope-guard.mjs', args: [], hard: true },
    { name: '飞天三档跨档判定守卫', script: 'tests/spider-tier-leap-guard.mjs', args: [], hard: true },
    { name: '静态入口解耦守门', script: 'tests/static-entry-guard.mjs', args: [], hard: true },
    { name: '规则假绿静态扫描', script: 'tests/rule-false-green-scan.mjs', args: [] },
    { name: '一键报告翻译覆盖度自检', script: 'tests/one-click-health-translation-selfcheck.mjs', args: [] }
,
    { name: '一键报告selfcheck', script: 'tests/one-click-health.mjs', args: ['--selfcheck'] },
    { name: '覆盖率语义自检', script: 'tests/coverage-report.mjs', args: ['--selfcheck'] },
    { name: '上游落地预演', script: 'tests/upstream-landing-rehearsal.mjs', args: [] },
    { name: '共享识别词/命中落点自证(离线断言)', script: 'tests/mech-shared-kw-357-case.mjs', args: [], hard: true },
    { name: '值/名分离自证(离线断言)', script: 'tests/mech-value-vs-name-358-case.mjs', args: [], hard: true },
    { name: '无出口状态键自证(离线断言)', script: 'tests/state-key-outlet-359-case.mjs', args: [], hard: true },
    { name: '观测值文案跟随自证(离线断言)', script: 'tests/snapshot-doc-followup-361-case.mjs', args: [], hard: true },
    { name: '无出口键消费点分档自证(离线断言)', script: 'tests/no-outlet-consumer-360-case.mjs', args: [], hard: true },
    { name: '同源共享状态分档自证(离线断言)', script: 'tests/shared-state-writer-361-case.mjs', args: [], hard: true },
    { name: '共享标志位撤销越界普查(离线断言)', script: 'tests/shared-flag-revoke-guard.mjs', args: [], hard: true },
    { name: '具名精英登记点普查(离线断言)', script: 'tests/elite-onboard-checklist-guard.mjs', args: [], hard: true },
    { name: 'B类精英相位表可校验模板', script: 'tests/elite-fsm-template-guard.mjs', args: [], hard: true },
    { name: '妹继承资格×整局时长轴两轴自证', script: 'tests/buff-inherit-eligibility-case.mjs', args: [], hard: true },
    { name: '元数据四方逐导出对账', script: 'tests/health-meta-reconcile.mjs', args: [], hard: true },
    { name: '加成词条来源闭环(静态)', script: 'tests/mod-source-closure.mjs', args: [], hard: true },
    { name: 'B2 窗口归属只读归类(静态)', script: 'tests/fact-triage-b2-window-owner-393-case.mjs', args: [], hard: true },
    { name: '未定义标识符/漏import审计(静态)', script: 'tests/undef-import-audit.mjs', args: [], hard: true },
    { name: '写死读数断言普查(只读)', script: 'tests/snapshot-readout-census.mjs', args: [], hard: true },
    { name: '注册面6条硬判据自测(静态)', script: 'tests/registry-audit.mjs', args: ['--selftest'], hard: true },
    { name: '源码文本锚点只读普查', script: 'tests/source-anchor-census.mjs', args: [], hard: true },
    { name: '体检规则判定类型普查(只读)', script: 'tests/health-rule-type-census.mjs', args: [], hard: true },
    { name: '体检红项归因分类器自检(只读)', script: 'tests/health-red-attribution.mjs', args: ['--selftest'], hard: true },
    { name: '能量机制回归自证', script: 'tests/energy-ult-case.mjs', args: [], hard: true },
    { name: '覆盖率语义行为探针(只读)', script: 'tests/coverage-semantics-behavior-probe.mjs', args: [], hard: true },
    { name: 'health-rules静态锚点普查(只读)', script: 'tests/health-rule-anchor-census.mjs', args: [], hard: true },
    { name: '体检三层分层预算(只读)', script: 'tests/health-tier-budget.mjs', args: [], hard: true },
    { name: '注册面闭合主跑', script: 'tests/registry-audit.mjs', args: [], hard: true },
    { name: 'ESM语法链接探针', script: '.githooks/esm-syntax-check.mjs', args: ['--link'], nodeArgs: ['--experimental-vm-modules'], hard: true },
    { name: '架构守门8034', script: 'tools/8034-arch-guard.mjs', args: [], hard: true },
    { name: '装载清单守门8036', script: 'tools/8036-reg-manifest-check.mjs', args: [], hard: true },
    { name: '读参审计', script: 'tests/params-audit.mjs', args: [], hard: true },
    { name: 'fact渲染差集审计', script: 'tests/fact-render-audit.mjs', args: [], hard: true },
    { name: 'Bug证据链切片自检', script: 'tests/bug-evidence-selftest.mjs', args: [], hard: true },
    { name: 'Bug定向回放覆盖', script: 'tests/bug-targeted-replay.mjs', args: [], hard: true }
];
function pickKeyLine(out, failed) {
    const lines = out.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const hit = lines.filter(l =>
        /RESULT|MATCH|✅|❌|⛔|通过|无失败|issue|偏差|未覆盖|未触发|全过|失败|Error|exit/i.test(l));
    let chosen = hit[hit.length - 1] || lines[lines.length - 1] || '';
    if (failed === true) {
        const neg = hit.filter(l =>
            /❌|⛔|\bFAIL\b|Error|异常|致命|偏差|未覆盖|未触发|未通过|不一致|漂移|断链|红项|失败/i.test(l)
            && !/无失败|零失败/.test(l));
        if (neg.length) chosen = neg[neg.length - 1];
    }
    return chosen.slice(0, 100);
}
const QUICK = process.argv.includes('--quick');
const FULL = process.argv.includes('--full');
const OBSERVE_ONLY = process.argv.includes('--observe');
const activeChecks = FULL ? (QUICK ? CHECKS.filter(c => c.tier !== 'heavy') : CHECKS) : CHECKS.filter(isGate);
const skippedHeavy = (FULL && QUICK) ? CHECKS.filter(c => c.tier === 'heavy') : [];
const activeObserves = FULL ? OBSERVES : OBSERVES.filter(isGate);
const JOBS = (() => {
    const i = process.argv.indexOf('--jobs');
    if (i >= 0 && process.argv[i + 1]) {
        const n = parseInt(process.argv[i + 1], 10);
        if (Number.isInteger(n) && n >= 1) return n;
    }
    return 1;
})();
function runChild(script, args, nodeArgs = []) {
    return new Promise((resolve) => {
        const r = spawn(node, [...nodeArgs, path.join(root, script), ...args],
            { cwd: root, encoding: 'utf8', env: process.env, maxBuffer: 64 * 1024 * 1024 });
        let out = '', err = '';
        r.stdout.on('data', d => { out += d; });
        r.stderr.on('data', d => { err += d; });
        r.on('error', e => { err += String(e && e.message || e); resolve({ code: 1, out, err }); });
        r.on('close', code => resolve({ code: typeof code === 'number' ? code : 1, out, err }));
    });
}
async function runList(list, isObserve) {
    const queue = list.slice();
    const done = new Map();
    const workers = [];
    for (let i = 0; i < Math.min(JOBS, queue.length); i++) {
        workers.push((async () => {
            let c;
            while ((c = queue.shift()) !== undefined) {
                const t0 = Date.now();
                const r = await runChild(c.script, c.args || [], c.nodeArgs || []);
                const ms = Date.now() - t0;
                const key = pickKeyLine(r.out + '\n' + r.err, r.code !== 0);
                done.set(c, { ms, code: r.code, key });
                if (!isObserve && r.code !== 0) failed++;
                if (r.code !== 0 && isGate(c)) gateFailed++;
                console.log('▶ ' + c.name + ' ... ' + (r.code === 0 ? (isObserve ? '🔎' : '✅') : (isGate(c) ? '❌' : '⚠非门禁')) + ' (' + ms + 'ms)' + (r.code !== 0 ? ' exit=' + r.code : '') + '  ' + key);
            }
        })());
    }
    await Promise.all(workers);
    for (const c of list) {
        const d = done.get(c);
        if (!d) continue;
        if (isObserve) {
            if (d.code !== 0) observeFails.push({ name: c.name, code: d.code, key: d.key, hard: !!c.hard, gate: isGate(c) });
        } else {
            rows.push({ ok: d.code === 0, name: c.name, ms: d.ms, code: d.code, key: d.key });
        }
    }
}
async function runObserveReport() {
    const obsChecks = CHECKS.filter(c => !isGate(c));
    const obsObserves = OBSERVES.filter(c => !isGate(c));
    const items = [...obsChecks.map(c => ({ c, list: 'CHECKS' })), ...obsObserves.map(c => ({ c, list: 'OBSERVES' }))];
    const t0 = Date.now();
    const fails = [];
    let pass = 0;
    let cursor = 0;
    const workers = [];
    for (let i = 0; i < Math.min(JOBS, items.length); i++) {
        workers.push((async () => {
            while (cursor < items.length) {
                const { c, list } = items[cursor++];
                const t1 = Date.now();
                const r = await runChild(c.script, c.args || [], c.nodeArgs || []);
                const ms = Date.now() - t1;
                if (r.code === 0) pass++;
                else fails.push({ name: c.name, code: r.code, key: pickKeyLine(r.out + '\n' + r.err, true), hard: !!c.hard, list, ms });
            }
        })());
    }
    await Promise.all(workers);
    console.log('================ 光明顶 5v5 · 观测层合并报表（只读不拦 push） ================');
    console.log('· 观测层 ' + items.length + ' 项（非门禁 CHECKS ' + obsChecks.length + ' + 非门禁 OBSERVES ' + obsObserves.length + '）· 并发 ' + JOBS + ' · 耗时 ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
    console.log('· 通过 ' + pass + ' / 红 ' + fails.length + '（本层只出报表、不拦 push，红项人工分诊；硬门禁层见默认档 run-all）');
    if (fails.length) {
        console.log('---------------------------------------------------------');
        console.log('【红项清单】（按 health-red-attribution 分类器归因；含 [确定型] hard:true 项）');
        const att = formatRedRows(fails.map(f => ({ ok: false, name: f.name, code: f.code, key: f.key })));
        const byCat = new Map();
        for (const a of att) byCat.set(a.category, (byCat.get(a.category) || 0) + 1);
        for (let i = 0; i < fails.length; i++) {
            const f = fails[i];
            const a = att[i] || { label: '?', category: '?' };
            console.log('   · ' + (f.hard ? '[确定型] ' : '') + f.name + ' [' + f.list + ']  exit=' + f.code + ' → ' + a.label + '（' + a.category + '）  ' + f.key);
        }
        console.log('【归因分布】' + [...byCat.entries()].map(([k, v]) => k + ' ' + v).join(' / '));
    }
    console.log('结论：观测层 ' + pass + '/' + items.length + ' 通过，红 ' + fails.length + ' 项（只读报表，不拦 push）EXIT=0');
}
if (OBSERVE_ONLY) {
    await runObserveReport();
    process.exit(0);
}
console.log('================ 光明顶 5v5 · 一键全量体检 ================');
if (FULL) console.log('· --full：全量 CHECKS + OBSERVES');
else console.log('· 默认档：只跑硬门禁 gateSet（' + (activeChecks.length + activeObserves.length) + ' 项）；全量加 --full，观测层合并报表加 --observe');
if (skippedHeavy.length) console.log('· --quick：跳过 ' + skippedHeavy.length + ' 项重型采样（' + skippedHeavy.map(c => c.name).join('、') + '）');
if (JOBS > 1) console.log('· --jobs ' + JOBS + '：并发跑（默认 1 = 顺序）');
const rows = [];
const observeFails = [];
let failed = 0;
let gateFailed = 0;
const tStart = Date.now();
if (JOBS === 1) {
    for (const c of activeChecks) {
        const t0 = Date.now();
        let r;
        try {
            r = spawnSync(node, [...(c.nodeArgs || []), path.join(root, c.script), ...c.args],
                { cwd: root, encoding: 'utf8', env: process.env, maxBuffer: 64 * 1024 * 1024 });
        } catch (e) {
            r = { status: 1, stdout: '', stderr: String(e && e.message || e) };
        }
        const ms = Date.now() - t0;
        const code = (typeof r.status === 'number') ? r.status : 1;
        const ok = code === 0;
        if (!ok) failed++;
        if (!ok && isGate(c)) gateFailed++;
        const key = pickKeyLine((r.stdout || '') + '\n' + (r.stderr || ''), !ok);
        rows.push({ ok, name: c.name, ms, code, key });
        console.log('▶ ' + c.name + ' ... ' + (ok ? '✅' : (isGate(c) ? '❌' : '⚠非门禁')) + ' (' + ms + 'ms)' + (ok ? '' : ' exit=' + code) + '  ' + key);
    }
} else {
    await runList(activeChecks, false);
}
console.log('=========================================================');
const pass = activeChecks.length - failed;
for (const r2 of rows) {
    console.log((r2.ok ? '  ✅ ' : '  ❌ ') + r2.name.padEnd(22) + ' ' + r2.ms + 'ms' + (r2.ok ? '' : '  exit=' + r2.code + '  ' + r2.key));
}
console.log('---------------------------------------------------------');
const gateEntries = [...activeChecks, ...activeObserves].filter(c => isGate(c));
if (gateEntries.length) {
    console.log('硬门禁（gateSet）：' + (gateEntries.length - gateFailed) + '/' + gateEntries.length + ' 通过' + (gateFailed ? '，红 ' + gateFailed + ' 项 ← 只有这些拦 push' : '，全绿'));
}
console.log('结果：' + pass + '/' + activeChecks.length + ' 通过，耗时 ' + ((Date.now() - tStart) / 1000).toFixed(1) + 's'
    + (failed ? '，X ' + failed + ' 项红（见上方对应行）' : (FULL ? (QUICK ? '（--quick 精简态）' : '，全套全绿') : '（默认档：CHECKS 仅硬门禁层，全量加 --full）')));
const redRows = formatRedRows(rows);
if (redRows.length) {
    console.log('---------------------------------------------------------');
    console.log('🔎 红项只读归因（health-red-attribution 分类器；不改判定/退码，仅供研判）：');
    for (const a of redRows) console.log(a.line);
}
try {
    const leftovers = [];
    for (const dir of [root, path.join(root, 'tests')]) {
        try {
            for (const n of readdirSync(dir)) {
                if (/^(_tmp-|\.tmp-)/.test(n)) leftovers.push(n);
            }
        } catch (e) { /* 目录不可读就跳过，不报 */ }
    }
    if (leftovers.length) {
        console.log('---------------------------------------------------------');
        console.log('⚠ 仓库内临时产物残留 ' + leftovers.length + ' 项（只提示不改退码；请移到仓库外或删除）：');
        for (const n of leftovers) console.log('   · ' + n);
    }
} catch (e) { /* 扫描失败不影响体检结论 */ }
if (OBSERVES.length) {
    console.log('---------------------------------------------------------');
    console.log('观察项（取证类探针，结果供人工研判；仅 gateSet 白名单内的项计退码）：');
    if (JOBS === 1) {
        for (const c of activeObserves) {
            const t0 = Date.now();
            let r;
            try {
                r = spawnSync(node, [...(c.nodeArgs || []), path.join(root, c.script), ...c.args],
                    { cwd: root, encoding: 'utf8', env: process.env, maxBuffer: 64 * 1024 * 1024 });
            } catch (e) {
                r = { status: 1, stdout: '', stderr: String(e && e.message || e) };
            }
            const code = (typeof r.status === 'number') ? r.status : 1;
            const key = pickKeyLine((r.stdout || '') + '\n' + (r.stderr || ''), code !== 0);
            const ms = Date.now() - t0;
            if (code !== 0) {
                if (isGate(c)) gateFailed++;
                observeFails.push({ name: c.name, code, key, hard: !!c.hard, gate: isGate(c) });
            }
            console.log('  ' + (code === 0 ? '🔎' : (isGate(c) ? '❌ exit=' + code : '⚠非门禁 exit=' + code)) + ' ' + c.name.padEnd(22) + ' ' + ms + 'ms  ' + key);
        }
    } else {
        await runList(activeObserves, true);
    }
    if (observeFails.length) {
        console.log('---------------------------------------------------------');
        console.log('⚠ 观察项 ' + observeFails.length + ' 项退出非 0（按现行 OBSERVES 口径不计退码，待人工研判）：');
        for (const f of observeFails) {
            console.log('   · ' + (f.gate ? '[硬门禁·计退码] ' : (f.hard ? '[确定型守门·建议升 CHECKS 开红] ' : '')) + f.name + '  exit=' + f.code + '  ' + f.key);
        }
        const observeRows = formatObserveRows(observeFails);
        if (observeRows.length) {
            console.log('🔎 观察项只读归因（health-red-attribution 分类器；不改退码，仅供研判）：');
            for (const r of observeRows) console.log(r.line);
        }
    }
}
process.exit(gateFailed ? 1 : 0);
