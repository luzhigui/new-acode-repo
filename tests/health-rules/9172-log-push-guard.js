// tests/health-rules/9172-log-push-guard.js
// V1.1.0 | 2026-11-30 第68轮：补 VER 常量与日志行（原文件无 VER，ver-drift 断言⑩判无版本孤儿）。
export const VER = 'tests/health-rules/9172-log-push-guard.js V1.1.0';
// 规则：core/ modules/ player/ render/ 里禁止新增「裸 log.push({ factType ... })」，
//   统一走 pushFact(log, FACT_TYPES.X, data)。
// 存量基线（115 条，只减不增）：按「相对路径|该行 trim 的 sha1 前 10 位」记账，行号漂移不误报。
// 放行：该行内写 `// log-guard:allow` 即跳过。
// 跑法：node tests/health-rules/9172-log-push-guard.js   （违规退出码 1）
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const DIRS = ['core', 'modules', 'player', 'render'];

// ── 存量基线（只减不增）：新增裸 push 请改用 pushFact；确属合法的加 `// log-guard:allow` ──
const BASE_KEYS = new Set([
    'core/203-battle-utils.js|c55398cea7',
    'core/204-buff-system.js|04573cf6e2', 'core/204-buff-system.js|0f94a4f132',
    'core/204-buff-system.js|19466ff12a', 'core/204-buff-system.js|215ca42f7b',
    'core/204-buff-system.js|2b56fa9c7b', 'core/204-buff-system.js|33e6408f75',
    'core/204-buff-system.js|403f3be64b', 'core/204-buff-system.js|4f4b544a7f',
    'core/204-buff-system.js|5349d2d303', 'core/204-buff-system.js|5bafe36109',
    'core/204-buff-system.js|5fd8d84252', 'core/204-buff-system.js|5fe06438f7',
    'core/204-buff-system.js|62eda4130b', 'core/204-buff-system.js|6daed0b73a',
    'core/204-buff-system.js|835bbf4ff6', 'core/204-buff-system.js|cddb08bcaf',
    'core/204-buff-system.js|d3bc1a4c4f', 'core/204-buff-system.js|d6cedb181f',
    'core/204-buff-system.js|da3505658a', 'core/204-buff-system.js|f5a37227ba',
    'core/204-buff-system.js|fc694d3dc5',
    'core/205-battle-horse.js|016f6fff28', 'core/205-battle-horse.js|ac2f042a06',
    'core/209-battle-attack.js|06958f4b69', 'core/209-battle-attack.js|27831f0563',
    'core/209-battle-attack.js|377a87b1ff', 'core/209-battle-attack.js|4e21279857',
    'core/209-battle-attack.js|62b9ddccb3', 'core/209-battle-attack.js|62eda4130b',
    'core/209-battle-attack.js|9a9624676a', 'core/209-battle-attack.js|c6978bf854',
    'core/210-battle-round.js|1856d4ae2c', 'core/210-battle-round.js|29d3b3cb53',
    'core/210-battle-round.js|2f49fca756', 'core/210-battle-round.js|8d30fd80ed',
    'core/210-battle-round.js|995c670c3b', 'core/210-battle-round.js|a755f45583',
    'core/210-battle-round.js|ad9c5496cf', 'core/210-battle-round.js|eb1262d9cd',
    'core/210-battle-round.js|f0d45847e6',
    'core/212-battle-attack-chain.js|9ef9bddc5c', 'core/212-battle-attack-chain.js|adba6af3f1',
    'core/212-battle-attack-chain.js|db03b6ad09',
    'core/213-battle-attack-edge.js|da3505658a',
    'core/214-battle-shared.js|0e596c387f', 'core/214-battle-shared.js|29e0d19985',
    'core/214-battle-shared.js|32502af9a0',
    'core/215-buff-effects.js|0c00eb7e2d', 'core/215-buff-effects.js|1bb71038e3',
    'core/215-buff-effects.js|2c0c29679f', 'core/215-buff-effects.js|2dea91338f',
    'core/215-buff-effects.js|38c0ff524f', 'core/215-buff-effects.js|6c42fb60cd',
    'core/215-buff-effects.js|a1b69c6a38', 'core/215-buff-effects.js|e97efb837a',
    'core/215-buff-effects.js|ee188a188b',
    'core/217-effect-handlers.js|253a73d2da', 'core/217-effect-handlers.js|946c13d4ce',
    'core/217-effect-handlers.js|f7df7d512c',
    'modules/302-elite-skills.js|2c7850eeaa', 'modules/302-elite-skills.js|3c63ff6d37',
    'modules/302-elite-skills.js|5c258ceb70', 'modules/302-elite-skills.js|90707f97c2',
    'modules/307-elite-imperial.js|7c0926e0cb',
    'modules/310-elite-sixsects-songqingshu.js|0fcff2a43e',
    'modules/310-elite-sixsects-songqingshu.js|531eb3342c',
    'modules/310-elite-sixsects-songqingshu.js|55ec3f3fbf',
    'modules/310-elite-sixsects-songqingshu.js|5ea9c78b22',
    'modules/310-elite-sixsects-songqingshu.js|a5c8d6d86c',
    'modules/310-elite-sixsects-songqingshu.js|c8d235c96d',
    'modules/310-elite-sixsects-songqingshu.js|f2471c9f39',
    'modules/310-elite-sixsects-songqingshu.js|fb1049294f',
    'modules/310-elite-sixsects-songqingshu.js|fbe360d512',
    'modules/311-elite-sixsects-zhangsanfeng.js|5c258ceb70',
    'modules/311-elite-sixsects-zhangsanfeng.js|9ebce1cc90',
    'modules/311-elite-sixsects-zhangsanfeng.js|aaa4d44821',
    'modules/311-elite-sixsects-zhangsanfeng.js|e7afeb08c5',
    'modules/312-elite-sixsects-pangyuanqiao.js|e7afeb08c5',
    'modules/313-elite-sixsects-miejueshitai.js|a694692c9e',
    'modules/315-elite-sixsects-tangwenliang.js|983b45a834',
    'modules/315-elite-sixsects-tangwenliang.js|d1f2793f56',
    'modules/318-elite-mingjiao-eagle.js|07eaed0644', 'modules/318-elite-mingjiao-eagle.js|e55b7aa5a4',
    'modules/319-elite-mingjiao-hanlisa.js|095d9bc60e', 'modules/319-elite-mingjiao-hanlisa.js|1a50d7086c',
    'modules/319-elite-mingjiao-hanlisa.js|4d60c88b71',
    'modules/320-elite-mingjiao-zhangwuji.js|5c258ceb70',
    'modules/320-elite-mingjiao-zhangwuji.js|a9a4a9995d',
    'modules/322-elite-mingjiao-xiaozhao-sister.js|5c258ceb70',
    'modules/322-elite-mingjiao-xiaozhao-sister.js|808ed61509',
    'modules/322-elite-mingjiao-xiaozhao-sister.js|c9f7539585',
    'modules/322-elite-mingjiao-xiaozhao-sister.js|fea85eb6a3',
    'modules/323-elite-mingjiao-xiaozhao-brother.js|40f892d7ae',
    'modules/323-elite-mingjiao-xiaozhao-brother.js|415f5d6d9f',
    'modules/323-elite-mingjiao-xiaozhao-brother.js|d7a7931f82',
    'modules/324-elite-mingjiao-brother-laststand.js|5c258ceb70',
    'modules/326-elite-mingjiao-xiexun.js|732ed6de8d', 'modules/326-elite-mingjiao-xiexun.js|e7afeb08c5',
    'modules/326-elite-mingjiao-xiexun.js|ed341e83d6',
    'modules/331-custom-effects.js|c37a8d1969',
    'modules/334-common-absorb.js|e7afeb08c5',
    'modules/335-common-heal-ally.js|5c258ceb70',
    'modules/339-elite-mingjiao-zhangzhong.js|5c258ceb70',
    'modules/340-common-mech-disciples.js|a030f088d4',
    'modules/340-common-mech-disciples.js|e7afeb08c5',
    'modules/343-common-shield-steal.js|5c258ceb70',
]);

function lineKey(rel, line) {
    return rel + '|' + crypto.createHash('sha1').update(line.trim()).digest('hex').slice(0, 10);
}

export function scanLogPush() {
    const violations = [];
    for (const d of DIRS) {
        const abs = path.join(ROOT, d);
        if (!fs.existsSync(abs)) continue;
        for (const f of fs.readdirSync(abs)) {
            if (!f.endsWith('.js')) continue;
            const rel = d + '/' + f;
            const lines = fs.readFileSync(path.join(abs, f), 'utf8').split(/\r?\n/);
            for (let i = 0; i < lines.length; i++) {
                const ln = lines[i];
                if (!/log\.push\(\{/.test(ln)) continue;
                if (!/factType/.test(lines.slice(i, i + 8).join('\n'))) continue;
                if (/log-guard:allow/.test(ln)) continue;
                if (BASE_KEYS.has(lineKey(rel, ln))) continue;
                violations.push(`${rel}:${i + 1}  裸 log.push({factType}) — 请改 pushFact(log, FACT_TYPES.X, data) 或加 // log-guard:allow`);
            }
        }
    }
    return violations;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const bad = scanLogPush();
    if (bad.length) {
        console.error(`[929-log-push-guard] 发现 ${bad.length} 处新增裸 log.push：`);
        for (const b of bad) console.error('  ' + b);
        process.exit(1);
    }
    console.log(`[929-log-push-guard] 通过（基线 ${BASE_KEYS.size} 条，无新增）`);
}
