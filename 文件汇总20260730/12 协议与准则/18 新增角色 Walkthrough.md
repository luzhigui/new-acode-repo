# 18 新增角色 Walkthrough

> **⚠️ 你要是被派来加角色：先读完 1~9 步再动手。每步标了实测卡点，跳着做会撞。**

> 本文是「从零加一个角色」的单线操作手册。11 号清单管「别漏」，本文管「怎么写」，09 号铁律管「为什么」。
> 三份不交叉：交付前拿 11 号对账，写的时候照本文，理解设计动机查 09 号。
>
> 版本 V1.0.0 | 2026-12-12 | 预估约 16.6 KB（实测 16,993 字节 / 376 行）| 适用：新增/升级角色、新增机制

## 先选路线

新角色按强度分三档，决定它从哪条路出场（第 6 步细讲）：

| 路线 | 适用 | content 必填字段 |
|---|---|---|
| 普通兵 | m=95~100，无专属技能或只有简单被动 | `everyday: true` + `poolTier` |
| 弱精英 | m=104，有完整技能组 | `tier: "weak"` + `flag` + `poolTier` |
| 强精英 | m=107，有专属机制 | `tier: "strong"` + `flag` + `eliteOrder`/`recruitOrder` |

先定路线，再往下走。

---

## 第 1 步：数据层 — content/001 加条目

文件：`content/001-game-data.json` → `characters` 下加一条。

最小条目（弱精英示例，字段名照抄）：

```json
"角色名": {
  "named": true,
  "tags": ["明教", "战士", "精英"],
  "m": 104, "poolTier": 104, "flag": "isXxx", "tier": "weak",
  "camp": "明教", "sect": "明教",
  "summon": true, "everyday": true, "encounter": true,
  "mingOrder": 25,
  "skills": {
    "skillKey": {
      "name": "技能名",
      "desc": "说明文案，{占位符} 会自动从 params 填",
      "params": { "某参数": 1.5 }
    }
  },
  "mechanics": [
    { "camp": "ally", "type": "damageReflect", "reflectRatio": 0.3 }
  ],
  "taunts": { "attack": ["台词1"], "kill": ["击杀台词"] }
}
```

必填项说明：
- `named`：具名 true / 杂兵 false，**必填**，缺失会报数据卫生错误
- `m`：面板预算（决定攻防血掷点），`poolTier`：入池档位，两个都要
- `flag`：身份标记名，全局唯一，`isXxx` 格式
- `camp`：`明教` 或 `六大派`
- `taunts`：至少 attack 一条；职业台词池已由 `core/203 assertTauntPools` 兜底，角色专属池可选

验收：JSON 语法合法（编辑器不报红）。

> **复用现成机制（如 `damageReflect`）时，参数清单不在本文**——去 `content/001` 找同一个 `type` 的现有角色，把它的 `mechanics` 条目整段照抄。缺字段开局会报 `[core/216] 机制字段 X 缺失`，看到就回去补，别自己猜。（实测：`damageReflect` 只填 `reflectRatio` 会连炸两次，依次缺 `defDown`、`jinMaiRounds`。）

---

## 第 2 步：契约层 — 两处登记

### 2a. 新机制类型进 106（只有 mechanics 带 type 时才需要）

文件：`infra/106-battle-enums.js` → `MECHANIC_TYPES` 里加一行。

```js
MY_NEW_TYPE: 'myNewType',   // 角色名·技能名（modules/xxx）
```

> 只复用已有机制（如 `damageReflect` / `dotTick` / `chainClaw`）时跳过这步。

### 2b. 新状态字段进 218（机制往 `unit.state._xxx` 写东西时才需要）

文件：`core/218-state-keys.js` → `BATTLE_STATE_SCHEMA`（跨回合）或 `ROUND_STATE_SCHEMA`（回合清）里加一行。

```js
_myField: { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG] 说明
```

判断进哪个表：
- 每回合开始要清零 → `ROUND_STATE_SCHEMA`
- 整场累计 / 跨回合保留 → `BATTLE_STATE_SCHEMA`

> 漏登记不会整批炸（V2.13.0 起自动补登 + warn），但**必须在提交前补上**，否则 `tools/828` 源码扫描会红。

验收：跑 `node tools/8028-verify-registry.mjs`，无「未登记字段」告警。

---

## 第 3 步：逻辑层 — 写机制模块

文件：`modules/3xx-<阵营>-<角色名>.js`（编号找 301 里最大号 +1）。

### 先判机制类型（填参数之前）

同一个 `type` 可能属于两类机制，填 mechanics 的效果完全不同：

| 类型 | 特征 | 填 mechanics 就够吗 | 例 |
|---|---|---|---|
| **角色绑定型** | 机制内部靠 `decl.name` 认人，自己注册信号监听 | ✅ 够 | `damageReflect`、各种 onHitEffects |
| **公共原语型** | 是给别的组件调用的结算器，自己不会启动 | ❌ 不够，还要有"施加方" | `dotTick`、`chainClaw` |

**怎么判**：去 content 找同 `type` 的现成角色，看它除了 `mechanics` 以外，还有没有别的东西在驱动——
- 如果那个角色的 `unitFlags` 出现在某个模块的组件里，或它的技能触发时另有代码去写 `stateKey`，就是**公共原语型**
- 如果 mechanics 条目本身就带 `decl.name` 认人（像 `damageReflect` 那样），就是**角色绑定型**

**公共原语型的额外工作**：照抄参数只能保证不炸；还得找到施加方（谁负责写 `stateKey` / 谁调 `chainClaw`），或者自己写一个施加逻辑。否则整局 0 触发，数值全对、战报无声。

判据：跑一局，数你目标 fact 的触发次数——**0 次不是"没触发"，是"没启动"**，先回去找施加方。

**角色绑定型机制的最小骨架**（照抄 `modules/349-generic-mechanics.js` 的 `damageReflect`）：

```js
// modules/349-elite-xxx.js — 角色名·技能名
export const VER = 'modules/349-elite-xxx.js V1.0.0';

import { registerSettlementHook, EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, FACT_TYPES, MECHANIC_TYPES } from '../infra/106-battle-enums.js';
import { addMod } from '../core/214-battle-shared.js';
import { fmtNum } from '../infra/102-core-utils.js';

registerMechanicHandler(MECHANIC_TYPES.MY_NEW_TYPE, {
    // fields：数据层必须提供的字段，缺一个开局就炸（不是静默跳过）
    fields: { 某参数: 'number' },
    install({ eventBus, decl }) {
        const ratio = decl && decl.某参数;
        if (typeof ratio !== 'number') throw new Error('缺机制参数: myNewType.某参数');

        registerSettlementHook({
            when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
            priority: L.AFTER_DAMAGE_APPLIED.REBOUND,   // 查 101 的相位表挑一个不冲突的
            handler: (data) => {
                const { unit, target, dmg } = data || {};
                // ★ 认人用 decl.name（buildMechanicDeclarations 注入的角色名），不要硬编码字符串
                if (!target || target.name !== decl.name || !target.alive) return;
                if (!dmg || dmg <= 0) return;
                const value = Math.floor(dmg * ratio);
                if (value <= 0) return;

                if (!data.declarations) data.declarations = [];
                data.declarations.push({
                    type: EFFECT_TYPES.REBOUND,
                    value,
                    source: target,
                    target: unit,
                    logText: `⚡ 技能名：${target.name} 反弹 ${fmtNum(value)} 点给 ${unit.name}`
                });
            }
        });
    }
});
```

关键点（每一条都是踩过的坑）：
- `decl.name` 是引擎注入的**角色名**，用它认人；硬编码 `"反伤弟子"` 那种写法已废弃
- `fields` 里声明的字段，数据层缺了就开局炸——这是保护，不要绕过
- `priority` 从 101 的 `EXECUTION_LAYER` 里查，**不要写裸数字**；同相位有顺序要求时查 `EXECUTION_LAYER_INVARIANTS`
- 往 `unit.state._xxx` 写之前，先回第 2b 步登记 218
- 要造成伤害/回血/上 buff，**只往 `data.declarations` 里 push**，由裁判（`core/217`）统一执行；不要自己调 `applyStatChange`

验收：文件被 `301` import 后（下一步），开局不报「未知机制 type」。

---

## 第 4 步：注册层 — 301 加一行

文件：`modules/301-reg-mechanics.js` 末尾加：

```js
import './349-elite-xxx.js';
```

就是一行，放哪个位置都行（模块顶层 `registerMechanicHandler` 在 import 时执行）。

验收：`node tests/registration-check.mjs` 通过。

---

## 第 5 步：（可选）dev 强制按钮

只为调试加。文件：`dev-index.html` 加一个按钮，`ui/706-main-battle.js` 或对应点击处理器里写：

```js
GlobalStore.set('forceWeakElite', '角色名');   // 弱精英
GlobalStore.set('forceSectUnit', '角色名');   // 六大派指定
```

新加 `forceXxx` 键时，去 `infra/112-store-schema.js` 的 `STORE_SCHEMA` 补一行，否则 strict 模式会抛错。

---

## 第 6 步：出场通道 — 决定它在哪些关能出

三条路，改的地方不同：

| 路线 | 改哪 |
|---|---|
| 普通兵 | `everyday:true` + `poolTier` + **`mingOrder` 靠前**（实测 25/17 都 0 出场，3 时 3 场出 1 场）+ `mingAll:true`。⚠️ 靠前是**提高出场概率**，不是保证出场；想要 100% 必出请走出场通道或 dev 强制。另：改 content 后 `tools/8029-verify-pools.mjs` 冻结表会红，第 9 步有对应验收 |
| 弱精英（明教） | 上面即可；`HERO_FLAGS` 自动从 `flag` 派生，无需改代码 |
| 弱精英（六大派） | 想让它被「额外混入」抽到，进 `modules/330-battle-init.js` 的 `SIX_SECTS_WEAK_ELITE_POOLS` |
| 关卡固定 | 改 `content/001 encounters.enemySquads` 对应关卡数组；固定精英关另在 `characters.<名>.enemyEliteStages` 声明（201 `CONFIG.ELITE_POOL` 派生，旧 `encounters.elitePool` 已退役） |
| 关卡变体 | 改 `content/001 encounters.squadVariants`；**必须**同时 bump `modules/330` 的 `RNG_CONTRACT_VERSION` 并重录抽签基线（改错了 PVP 双端不同步） |

RNG 契约 bump 的判据（任一命中就要 bump）：
1. 增删任何一颗骰子
2. 调换抽签顺序
3. 改变 `pick` / `nextInt` 的调用次数

重录命令（**`rules-replay.mjs` 没有 `--record`，别照旧文档抄**）：
- 抽签基线：`REGEN=1 node tests/rng-discipline-check.mjs`
- 胜负基线：`node tests/9021-baseline.js --update`
- 翻译 golden：`node tests/translate-golden.mjs --update`

重录后全量复跑一遍确认无 diff；基线一律在干净 detached worktree 里重录。

---

## 第 7 步：演出层 — 只有新机制要上屏时才需要

判断：新机制如果只改数值（如纯被动加攻），跳过；如果要出日志行/飘字/特效，走下面。

### 7a. fact 登记

文件：`infra/107-fact-contract.js` → `FACT_SPECS` 加一条：

```js
[FACT_TYPES.MY_FACT]: { requiredFields: ['unitName', '某字段'], renderFn: 'renderMyFact', translateFn: 'translateMyFact' },
```

- `requiredFields`：渲染/翻译必须读到的字段，漏了会静默吞
- `renderFn: null` = 不上屏（纯账本），渲染器注册时可以 `() => null`
- `translateFn: null` = 不产生舞台动作（无动画）

### 7b. 渲染 + 翻译

按 `renderFn` / `translateFn` 的名字去对应文件注册：
- `render/407-facts-attack.js` / `408-facts-effect.js` / `410-facts-heal.js` / `411-facts-misc.js` / `412-facts-stat.js` → `registerFactRenderer(FACT_TYPES.MY_FACT, renderMyFact)`
- `render/415~419-actions-translate-*.js` → 翻译函数
- 回血/持续伤害类通用语义，先查 `render/413-generic-renderers.js` 有没有现成工厂（`makeHealRenderer` 等），有就别手写

验收：跑一局，缺渲染器会在 `render/406 validateRegistry` 启动期报错。

---

## 第 8 步：补体检规则（可选，但改机制就该补）

### 先判断要不要写

一句话判据：**这个机制如果哪天被改坏了，人眼看战报能立刻发现吗？**

- 能（比如大招没伤害、技能没触发）→ 不用写，人跑一局就看见了
- 不能（比如破防行跑到了伤害行后面、吸血上限少抬了 0.5、某个加攻悄悄算了两次）→ 写，只有机器能盯

### 两种写法，按你查什么选

| 类型 | 看什么 | 适合查 | 样板 |
|---|---|---|---|
| **战报扫描式** | `log`（渲染后的攻击组、日志条目） | 显示位置对不对、行挂没挂错组、文案有没有出现 | `9016-break-def-pos.js` |
| **账本扫描式** | `facts`（引擎原始事实流，未渲染） | 数值算得对不对、字段是不是 NaN/负数、同单位跨次是否单调 | `9045-leech-maxhp.js` |

**第三条路先排除**：如果只想验「声明的数」和「账本实际加的数」是否一致，**不要自己写规则**——`tests/stat-decl-vs-actual-check.mjs` 已经统一管这事，你只需把新 fact 登记进 `infra/107` 的 `FACT_SPECS`（第 7 步已做）。自己再写一遍等于造第二套尺子。

### 骨架 A：战报扫描式（查显示）

```js
// tests/health-rules/165-my-check.js — 检查XXX显示对不对
export const VER = 'tests/health-rules/165-my-check.js V1.0.0';

export const rule165 = {
    group: '战报渲染回归',
    name: 'XXX显示位置(回归)',
    test: function(ctx, log) {
        let bad = 0, total = 0, samples = [];
        for (let i = 0; i < log.length; i++) {
            const e = log[i];
            if (!e || e.type !== 'attack-group' || !e.entries) continue;
            // 在攻击组里找你要盯的那一行（用文本标记定位，别靠下标）
            for (let j = 0; j < e.entries.length; j++) {
                const t = (e.entries[j] && e.entries[j].text || '').replace(/<[^>]+>/g, '');
                if (t.indexOf('你的技能标记') === -1) continue;
                total++;
                // 判定：位置/归属/数值区间
                if (/* 不符合预期 */) { bad++; samples.push('第' + i + '组「' + t.slice(0, 60) + '」'); }
            }
        }
        if (total === 0 && bad === 0) return 'skip';   // 本场没触发，不算红
        if (bad > 0) return { fail: true, msg: '复发：XXX显示异常 ' + bad + '/' + total + '：' + samples.slice(0, 3).join('；') };
        return { fail: false };
    }
};
```

### 骨架 B：账本扫描式（查数值）

```js
// tests/health-rules/166-my-value-check.js — 检查XXX数值算得对不对
export const VER = 'tests/health-rules/166-my-value-check.js V1.0.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';

export const rule166 = {
    group: '数值回归',
    name: 'XXX数值(回归)',
    // 要读原始 fact，test 签名必须带 facts（最后一个参数）
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        let checked = 0;
        for (const f of facts) {
            if (!f || f.factType !== FACT_TYPES.MY_FACT) continue;
            const d = f.data || {};
            checked++;
            // 判据写法：有限性 / 恒等式 / 跨次单调
            if (typeof d.某字段 !== 'number' || !isFinite(d.某字段)) {
                return { fail: true, msg: '复发：XXX 的 某字段=' + d.某字段 + '（应为有限数）' };
            }
            if (typeof d.heal === 'number' && d.heal > 0 && d.maxHpDelta !== d.heal) {
                return { fail: true, msg: '复发：回复 ' + d.heal + ' 但上限增量 ' + d.maxHpDelta + '（应等量）' };
            }
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
```

### 契约（三条硬规矩）

1. **入参**：最少 `(ctx, log)`；要读原始事实就补到 7 个（见骨架 B）。
2. **返回值只有三种**：
   - `'skip'` —— 本场根本没触发这个机制，**不算红**，但要显式返回，不能什么都不 return
   - `{ fail: false }` —— 触发了、检查通过
   - `{ fail: true, msg: '复发：…' }` —— 触发了、有问题。`msg` 必须能定位到第几组、具体哪个值
3. **只读**：规则里不许改任何游戏状态、不许调 `applyStatChange`、不许往 log/facts push。规则是复查员，不是运动员。

### 文件放哪、编号怎么排

- 放 `tests/health-rules/`，文件名格式 `编号-短名.js`
- **编号只决定执行顺序**（按文件名排序），**和导出名不绑死**：`9016-break-def-pos.js` 导出 `rule82`、`9045-leech-maxhp.js` 导出 `rule111`，都是历史遗留。新规则建议导出名与编号对齐（`165-xxx.js` 导出 `rule165`），但不强制。
- 导出对象三个字段：`group`（归到哪个体检大类）、`name`（显示名）、`test`（函数）

### 让规则跑起来：登记到 124

新规则文件放好后，去 `tests/9005rule-recipes.js` 的 `RULE_META` 里登记它适用于哪些场景——不登记的话它每场都跑，会在不相关的对局里反复 skip，刷噪音。登记完它只在能触发的关卡/阵容里执行。

### 写完必须做的一件事：验规则本身有效

跑 `node tests/mutation-teeth.mjs --verify`。

它会往引擎里**故意注入改错的样本**，看你的规则能不能抓到。抓不到 = 你的规则是"恒绿假规则"，写着好看但实际从不报红，等于没写。这一步是体检协议里"规则牙齿"的核心，跳过它等于没写完。

### 两个数字别照抄 06 协议

06 体检协议里有两处是 2026-10 的旧快照，现状已变：

| 06 里写的 | 现状 |
|---|---|
| 「rule70-114（45 条）」 | 164+ 条 |
| 「140-baseline 6 种子 × 3 关 = 18 场」 | 4 种子 × 6 关 = 24 场 |

看真实清单用 `ls tests/health-rules/`，别信文档里的数字。

---

## 第 9 步：验收 — 按顺序跑

| 阶段 | 命令 | 期望 |
|---|---|---|
| 写完模块 | `node tools/8028-verify-registry.mjs` | 无未登记枚举/状态字段 |
| 注册完 | `node tests/registration-check.mjs` | 全绿 |
| 数据合法 | `node tests/smoke-headless.mjs` | 数据卫生断言通过 |
| 跑一局 | 浏览器打开 `dev-index.html`，开自动战斗跑 3 局 | 无 console.error、无卡死 |
| 补了体检规则 | `node tests/mutation-teeth.mjs --verify` | 规则能抓到注入的错误（非恒绿） |
| 基线 | `node tests/rules-replay.mjs` | 与 baseline 无 diff（有 diff 先判断是不是预期的） |
| 改了 content 池 | `node tools/8029-verify-pools.mjs` | 冻结表顺序无漂移（有漂移先确认是否预期） |
| 复用机制没触发 | 机制结果落账检查 | 反伤/溅射/吸血这类结果是**嵌套在攻击组 entries 里的 factType**，不是顶层独立 fact；验触发要查 `log[i].data.entries[].factType`，别数 `step.log` 顶层的 factType（顶层看不到等于没触发，会误判为 bug） |
| 全量 | `node tests/run-all.mjs` | 全绿 |

> ⚠️ 判「机制生效」要看两处：**数值变了 + 攻击组 entries 里有对应 factType**。只看数值会漏战报问题，只看 entries 会漏数值问题；两处都过才算通。

出红时先看 `console.error` 的 `[EventBus]` / `[fact契约]` / `[core/218]` 前缀——都是直接指出哪一步缺什么。

---

## 附录 A：常见踩坑

1. **机制不生效**：先查 301 有没有 import，再查 `mechanics` 的 `type` 和 `MECHANIC_TYPES` 值是否逐字一致
2. **状态字段下回合消失**：218 没登记，`clone()` 静默丢了
3. **新机制触发了但战报没行**：`data.declarations` push 了，但没给 `factType` / `logText`
4. **改了 content 但游戏里没生效**：`core/201 invalidateConfigCache()` 没调（正常路径会在 `loadGameData` 末尾自动调，手动改写才需要）
5. **PVP 双端不同步**：RNG 契约 bump 了但没重录 baseline

## 附录 B：本文不覆盖的内容

- 新增 fact 的**具体渲染代码**（渲染器长什么样）：去 `render/407~412` 找同类 fact 抄，优先用 `render/413` 现成工厂
- 新增**体检规则**：见第 8 步（含两份骨架与 `mutation-teeth --verify`）
- 新增**海克斯 buff**（content.buffs + `modules/329`）：与角色流程不同，见 `16 海克斯门槛规则.md`
