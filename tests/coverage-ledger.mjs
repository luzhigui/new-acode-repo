// tests/coverage-ledger.mjs — 体检覆盖总账 V1.13.0
// 第 373 轮：给 357 §6 挂账三的 12 项「本模块零命中」逐项量坐标性质与关键词真实落点（观察桶、不进 --enforce）。
//   ★ 由头（357 §6 挂账三）：「12 项命中落点，其中 6 项的 module 坐标指向聚合型文件（core/209、fx/ 等），
//     本模块零命中可能只是坐标粒度问题，不一定是覆盖来源错。等白天判断该重定坐标还是该换 scan 词。」
//   ★ 本轮用两件可复算事实把它量到底：
//     ① 坐标性质四档（按磁盘与登记表可验）：stale 坐标失效 / dir 目录 / shared 共享文件（≥2 项机制登记同一文件）
//        / solo 专属文件（只登记这一项机制）。
//     ② 关键词真实落点：该项 scan 词在规则文件代码里命中的文件数与首个落点（file:line）、
//        在 stat-decl 代码里的首个落点（或 0）。
//   ★ 真树实测：12 项 = 坐标失效 5 · 目录 1 · 共享文件 3 · 专属文件 3（357 挂账说的「6 项聚合型」与当前登记表不符，
//     逐项复算后认账：核心聚合坐标 core/209 不在 12 项里；3 项共享文件=317×2 与 content/001×1，目录 1 项=fx/）。
//   ★ 只出读数、不判红、不进 --enforce；不改 357 的 12 项判定与旧行文字一字未动。
// 第 370 轮：给 369 §3j 的「全仓」补齐扫描面与访问形态（观察桶、不进 --enforce）。
//   ★ 病由：369 版 §3j 标称「全仓」但只扫了 CONSUMER_DIRS 五目录（core/modules/render/ui/infra），
//     漏掉 player/（13 个 js，战斗流/攻击组/战报）、fx/（20 个）、tools/（25 个）—— 369 日志正文自己
//     写着「player/512:224 由瞄准窗写回」，表里却把 _hlsAimHoldMs 的写数记成 1，正是扫描面缺口的自证。
//   ★ 本轮：§3j 改用八目录（REGKEY_SCAN_DIRS = 五目录 + player/fx/tools），访问形态从「仅点式」补到
//     点式 / 方括号 / 解构 / in 四种（方括号写按 `['键'] =` 判写、读判读）。
//     真树读数：17 键新增命中（读 +24 / 写 +26 / 字面量 +13），四档总数 A147/B4/C2/D1 与 7 键档位不变；
//     B 档唯一写数变化 _hlsAimHoldMs 写 1→2（modules/319:344 清 0 + player/512:224 写回）；
//     方括号 / 解构 / in 三种新形态在八目录真树 154 键零命中。
//   ★ 只改扫描面与读数，档位判法（A 有读 / B 仅写 / C 仅字面量 / D 零出现）与不进 --enforce 一字未动。
// 第 368 轮：给 361 的「W4 无写点 3 组」逐组拆读点（观察桶、不进 --enforce）。
//   ★ 先纠标签：W4 由 361 起叫「无写点」，但 writeTierOf 实际判的是「writers=1 且组内读 0、别家只读 0」——
//     这 3 组都有写点（state.键 =），只是组内两个机制文件零读。把「组内零读」叫「无写点」是标签错位。
//   ★ 再量读点：361 的 readers 只扫组内机制文件，读点在组外 core/ 或另一个 modules/ 文件时看不见。
//     本轮用 §3f 同一把尺（lineReadsKey + consumersOfKey 扫 core/modules/render/ui/infra，排除核心登记表 core/218）
//     给 3 组找全仓读点，分五档：ext-core / ext-module / ext-ui / self-read / write-only。
//   ★ 只出名单不判红，不动 361 的 W1/W2/W3/W4 四数与旧行原文，另起一行把标签与读点讲清。
// 第 367 轮：给 361 的「W3 单写同文件读 15 组」逐组补一列「写点字面量清单」（观察桶、不进 --enforce）。
//   ★ 由头（358 §7③ 挂了三轮的旧账）：「同源同值 0 项仍挂着，可在本轮 W3 的 15 组里找『同文件同键两条写入字面量相同』的候选」。
//   ★ 先纠一处口径：358 的「同源同值」数是「module 里同一个数值字面量既钉进断言行又挂该项名/词」，那是数值层面的
//     同源同值；「同文件同键两条写点写的是不是同一个文本」不是它 —— 两个同名不同义的「同源同值」，本轮另起一列另记。
//   ★ 判据只认「同键写点数」与「写点右侧文本去重后剩几个」两件可复算事实，分三档：
//     单写（≤1 条写入，无两个写点可撞）/ 多写同字面量（≥2 条写入、文本完全相同）/ 多写异字面量（文本不同）。
//     文本相同只说明写法一样，不代表同一个值（true/false/null 这类常量本就多写点同形，属设计），故只出名单不判红。
// 第 361 轮：给 358 的「同源共享状态」27 组补两列可复算事实 ——「谁写谁读」与「写点是不是同一个实例」。
//   ★ 认账（358 §7 下轮优先② 的旧账）：358 的措辞是「两项机制的 module 文件写同一个 state 键 ⇒ 一个状态面撑两项机制」。
//     前半句可复算，后半句是推出来的 —— 键写在**谁的** state 上，358 没看。实测 27 组里：
//       单写多读（别家只读）0 组 · 各写各读 9 组 · 单写同文件读 15 组 · 无写点 3 组。
//     即「一个状态面撑两项」的字面形态在本仓**一组都没有**；_jinMai 是最典型反例：310 写宋青书自己的 target.state、
//     327 写杨逍自己的 target.state，两人施于**各自对手**，只是变量名撞车 —— 不是共享数据。
//   ★ 收口两次（都记在 §2）：① 第一版把「接收者表达式字符串相同」当成同一个对象 ⇒ _jinMai 被印成「同一实例」；
//     ② 第一版按机制行统计读点，漏掉同一文件里未登记的辅助函数 ⇒ 别家只读恒为 0。两处都由自证 K361 咬住。
//   只加两列，27 组键名账一字未动（作为反证），不进 --enforce。
// 第 360 轮：给 359 的「无出口状态键」4 项补一列「谁在读」（消费点分档，观察桶、不进 --enforce）。
//   ★ 先纠一处口径：359 的「无出口」只说了「没结算成 fact」，没说过「没人读」；但读起来容易读成后者。
//     实仓反证：宋青书/杨逍的 _jinMai 在 core/214-battle-shared.js:212 就是治疗打折的取数点（`st._jinMai.ratio` 直接乘进
//     applied），core/217:222 还拿它算面板描述 —— 数值在战斗里生效，只是规则与契约都读不到这个比例。
//     359 只扫了 tests/health-rules 与 stat-decl（两条断言链），没扫引擎（core/render/ui/modules），所以「无出口」成立、但「无消费」不成立。
//   分档（四档都是「谁在读」这个可复算事实，不猜意图）：
//     L1 真盲区：除写入外全仓零读点 ⇒ 纯私货，才真该问「是不是漏了」
//     L2 引擎旁路：core/ 有读点，数值在结算里生效，但没有 fact ⇒ 规则/契约看不见这个数（这才是「该不该补出口」的候选）
//     L3S 跨模块模块：别的 modules 文件读它，core 不读
//     L3  模块自用+界面：只有写入模块自读（+ render/ui 展示）
//   ★ 声明表 core/218-state-keys.js 不算消费点：它登记 type/default、不读值。不排除会把 4 项全推成 L2 —— 自证 K360f 专门咬这条。
//   ★ 只出分档、不判红：L2 该不该补 fact 出口要白天拍板（动主代码），夜间只把名单分好。
// 第 359 轮：把 358 §7 下轮优先②量到底（「表面命中 9 项逐项量判据到底在哪个文件」），并顺带纠了 358 的一处措辞。
//   ★ 口径纠错（先认账）：358 的「表面命中」在 module 里找「断言行」，可 module 是**引擎** —— 逐节点扫过 25 个读过
//     value 字段的 module，测试语句（test/it/assert/expect）**一条都没有**。那个读数的真实含义是「这个值在本模块内
//     没人直接断言」，不是「没有断言」；本仓断言面在规则文件与 stat-decl。358 的「从不断言」写偏了，本轮在新读数里说清。
//   ★ 新读数只有一个：**无出口状态键** —— module 写了带数值载荷的 `state._键 = {…}`，但既没有以它为 group 的
//     recordHpAudit、也没有 content 的 stateKey 声明、规则/契约代码里也没点名它 ⇒ 规则通道与契约通道都读不到它。
//     这就是「复制进状态然后什么也没断言」的**可复算形态**（不是按名字猜）。
//     收口两次（两次都是「按名字认形态」的老病）：① 第一版把 `state._acted = true` 这类布尔标记也算，印出 26 项 206 键；
//     改为只认**带数值载荷**的写入。② 第一版按整键硬匹配记账 group，把张中 `_bengHanDu`（第 160 行有
//     recordHpAudit(u,'bengHanDuDot',…)）判成无出口；改按词干匹配。③ 旁证只认代码里的点名，不认注释点名
//     （_jinMai 在 159/143 里只在注释出现 —— 注释替判据签字是 356 刚清掉的病）。
//   只加读数：status 判据一字未动（full 17 / partial 24 / none 1 应逐字不变，作为反证），新桶不进 --enforce。
// 第 358 轮：把「表面命中」与「同源同值」分开 —— 358 之前 full/partial 只判「本模块里有没有这个词」，
//   于是两件事混成一件：(a) 真判据（读到该机制的值并断言）与 (b) 表面命中（规则/引擎只因同名字段或
//   共用状态对象才出现这个词）。本轮只加读数，不改 status 判据（full/partial/none 三数应逐字不变，作为反证）：
//   · 同源共享状态：两个机制的 module 文件都写同一个 state 键 ⇒ 共享状态面（例：_xuanmingPoison 由 216 施加、302 结算）。
//   · 表面命中：本模块只**读**了该机制的 value 字段（dotPercents / duration / ratio 之类），从未把该字段写进断言语境。
//     ★ 判据只认「读没读 value 字段」，不认「像不像判据」——猜「意图」就是重演按名字判形态的老病。
//   · 同值项：module 里把同一个数值字面量同时钉进断言与机制名 ⇒ 唯一能算「同源同值」的形态，本轮 0 项，
//     如实印 0（不美化），并逐条列出表面命中项等白天判断「真判据 vs 换个词」。
// 第 357 轮：把「共享识别词」与「命中落点」做成可复算读数（两桶都是观察、不判红），并查清 356 §7③ 那条线索。
//   ★ 356 记的是「鹿杖客与鹤笔翁靠同一个『玄冥』拿契约命中」，本轮量到底：那一处契约侧代码命中是
//     stat-decl 里的 `id: 'XUAN_MING_DOT'`（玄冥中毒 DoT）—— 玄冥二老共用的一条中毒契约，**不是**两人的招式。
//     于是「一个证据顶两项」在 full 17 里不可见：一项真覆盖、一项借来，账本写得一模一样。
//   ★ 同一条线还量出鹿杖客的真实形态：42 项里它**没有独家规则文件**，规则侧 15 处命中里除
//     `202-xuanming-poison-dot.js`（玄冥二老共用的中毒档位规则）外，其余全是别家语境（126 联动 / 143 抑疗 / 177 补员 / 287 关卡名）。
//   ★ 口径：只显形、不判红。共用词可能是设计（同门同毒），判红会逼人删同义词，属反向激励。
//     与 356 的「单关键词孤证」同一条主张：先把「分不清谁是谁」印出来，改不改由白天拍板。
//   只补形态：阈值、候选口径、group 契约口径、坐标口径一字未动。
// 第 356 轮：机制覆盖从「全文本命中即算覆盖」收成「代码命中才算覆盖」，并给机制坐标加存在性校验。
//   ★ 旧写法把规则文件与 stat-decl 的**整段文本**（含注释）拿去做关键词计数，任一词命中一次即算「有判据」：
//     实测 42 项里 13 项的「契约侧覆盖」全部落在 stat-decl 头部的历史叙述注释里（如「宋青书 maxHp 应下降」），
//     代码口径下这 13 项契约命中为 0 ⇒ 旧口径的 full 31 项里有 14 项是注释撑起来的（31 → 代码口径 17）。
//     这正是 352–355 四轮收口的同一款病：判的是「名字在不在文本里」，不是「判据读到了哪个值」。
//   ★ 另一处实证：机制登记的 module 坐标 5 条指向早已不存在的上游旧编号文件（core/16、core/05、core/11、render/38），
//     因为覆盖靠全局关键词命中、从不校验坐标，这 5 条一直没被发现。本轮加坐标存在性校验 + 存量基线棘轮
//     （存量 5 条只报告、只许收缩；新增失效一律显形，--enforce 拦截），坐标怎么重定需白天拍板，夜间不猜。
//   只补形态：候选生成口径、覆盖阈值、group 契约口径一字未动。
// 第 355 轮：历史号（< claimFrom）从「按名字免检」收成「按域认领表（legacySlots）唯一认领 + 登记必须等于认领」；
//   并把 domains.json 里那段全仓无人读取、且与实测不符的 legacyRange 修正为实测窗口 [123,228] 并真的用起来。
//   只补形态：候选生成口径、机制覆盖口径、group 契约口径一字未动。
// 第 354 轮：GROUP_WHITELIST 由「裸名字豁免」收为「结构豁免 + 登记册棘轮」（见 §4 注释）。判据口径未动，
//   只把豁免条件从「名字在册」改成「该 group 只在 addMod/addBuff 标签位出现且不走 recordHpAudit 通道」。
// 作用：把「机制清单 ↔ 规则 ↔ 数值契约 ↔ 账本 group」合成一张缺口表；只读，不改任何文件。
// 数据源：tests/_registry/*.json（域边界/归属/机制清单）+ 磁盘上的规则文件 + stat-decl 契约表。
// 用法：node tests/coverage-ledger.mjs           报告模式（恒退 0）
//       node tests/coverage-ledger.mjs --enforce 缺口服从模式（有机制零覆盖或 group 无契约则退 1）
// 说明：本工具属公共层，只有框架会话可改；机制域会话只读输出、按域认领自己的段落。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const REG = path.join(HERE, '_registry');
const RULES_DIR = path.join(HERE, 'health-rules');
const STAT_DECL = path.join(HERE, 'stat-decl-vs-actual-check.mjs');
const ENFORCE = process.argv.includes('--enforce');

// 结构性排除项登记册：引擎有记账、但按设计不设单条契约（见体检规范「静态对账」）。
//   ★ 第 354 轮起本表不再凭名字豁免 —— 豁免由 §4 的结构条件判定（只作 addMod/addBuff 标签、不走 recordHpAudit），
//     本表只承担「登记理由」与「腐烂检测」两个职责（名字已不在实测名单里 ⇒ 报告里点名要求删登记）。
const GROUP_WHITELIST = new Set(['roundStatGrant', 'xiaoZhaoCarry']);

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(REG, name), 'utf8'));
const registryDomains = readJson('domains.json');
const domains = registryDomains.domains;
const CLAIM_FROM = registryDomains.claimFrom || 229;
const ruleDomains = readJson('rule-domains.json').files;
const contractDomains = readJson('contract-domains.json').contracts;
const mechanisms = readJson('mechanisms.json').mechanisms;

const listFiles = (dir, ext) => fs.readdirSync(dir).filter((f) => f.endsWith(ext)).map((f) => path.join(dir, f));
const read = (f) => fs.readFileSync(f, 'utf8');

// ---------- 去注释（第 356 轮新增，供机制覆盖计数用） ----------
// 只认「代码里的命中」：// 行注释与 /* */ 块注释一律剥掉；字符串里的 // 不当注释（否则 URL 之类会吃掉后续代码）。
// 不做 AST 级解析 —— 本文件只需要「注释不计数」这一个性质，保守剥离足以支撑，且不引入新依赖。
//   ★ 已知边界：正则字面量里的 /* 会被误剥（本仓规则文件与 stat-decl 均未出现）。属可接受近似，已在报告里如实标注口径。
const stripComments = (src) => {
  let out = '';
  let i = 0;
  let st = 0; // 0=代码 1=行注释 2=块注释
  let quote = null;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (st === 0) {
      if (quote) {
        out += c;
        if (c === '\\') { out += n === undefined ? '' : n; i += 2; continue; }
        if (c === quote) quote = null;
        i += 1; continue;
      }
      if (c === '"' || c === "'" || c === '`') { quote = c; out += c; i += 1; continue; }
      if (c === '/' && n === '/') { st = 1; i += 2; continue; }
      if (c === '/' && n === '*') { st = 2; i += 2; continue; }
      out += c; i += 1; continue;
    }
    if (st === 1) { if (c === '\n') { st = 0; out += c; } i += 1; continue; }
    if (c === '*' && n === '/') { st = 0; i += 2; continue; }
    i += 1;
  }
  return out;
};

// 机制坐标存量基线（第 356 轮冻结，棘轮只许收缩）：
//   这 5 条 module 指向上游旧编号文件（两位置号时代的 core/16-damage-calc、core/05-unit-pool、
//   core/11-battle-actions、render/38-translate），文件已随上游重构改名/改号，磁盘上不存在。
//   为什么不夜间直接改：关键词在多个 core 文件里都命中（BREAK_DEF 落在 201/203/212/217/106 五处），
//   没有唯一映射证据，改坐标等于替主代码定归属 ⇒ 只报告不猜，重定等白天拍板。
//   棘轮：本表只许收缩（修好一条就要删一条，否则报「基线可收缩」）；基线外新增失效一律显形并被 --enforce 拦。
const MECH_COORD_BASELINE = new Set(['break-def', 'death-effect', 'double-strike', 'horse', 'translate']);

// 域归属：主段 slots + 补盲段 extraSlots 都要读（V1.0.1 修 301-309 误报「不属于任何域」）
const inRange = (num, seg) => Array.isArray(seg) && num >= seg[0] && num <= seg[1];
const domainOfSlot = (num) => (domains.find((d) =>
  inRange(num, d.slots) || (Array.isArray(d.extraSlots) && d.extraSlots.some((s) => inRange(num, s))) ) || {}).id || null;
const allSegs = (d) => [d.slots, ...(Array.isArray(d.extraSlots) ? d.extraSlots : [])];

// ---------- 0. 历史号认领表（第 355 轮新增） ----------
// 352/353/354 三轮把「按名字判形态 / 按名字豁免」在形态判定、名字白名单、两处豁免册上收了口。本轮量第三处：历史号归属。
//   ★ 旧写法只有 `if (r.num >= CLAIM_FROM)` 一道闸 —— 号小于 229 的规则，只要在 rule-domains.json 里有个名字就放行：
//     既不验这个号有没有域认领过，也不验登记值与认领是否一致，更不验名字是否还是个在册域。
//     实测 80/169 条（47.3%）落在这个洞里。这正是「按名字豁免」的同款：判的是名字在不在，不是号被谁认领。
//   ★ 另一处实证：domains.json 里声明的 legacyRange [173,228] 全仓无一处读取（grep 只剩本件按 CLAIM_FROM 算的循环），
//     属**死元数据**；且与实测不符 —— 历史号最低到 123。声明与判据脱钩，正是「判据不判读到的值」的老病。
//   本轮：历史号必须在某个域的 legacySlots 里被**唯一认领**；登记值必须等于认领域；认领了却没有规则文件 ⇒ 报过期。
//   认领表本身按当前现实逐条对账后冻结（边界未重画，只把「名字放行」换成「号-域双对账」）。
const legacyRange = Array.isArray(registryDomains.legacyRange) ? registryDomains.legacyRange : [CLAIM_FROM, CLAIM_FROM - 1];
const domainIds = new Set(domains.map((d) => d.id));
const legacyClaim = new Map();
const legacyLedgerIssues = [];
for (const d of domains) {
  const slots = Array.isArray(d.legacySlots) ? d.legacySlots : [];
  for (const n of slots) {
    if (!Number.isInteger(n) || n < legacyRange[0] || n > legacyRange[1]) {
      legacyLedgerIssues.push(`${d.id} 的 legacySlots 里 ${n} 不在历史窗口 ${legacyRange[0]}–${legacyRange[1]} 内`);
      continue;
    }
    if (legacyClaim.has(n)) legacyLedgerIssues.push(`历史号 ${n} 被 ${legacyClaim.get(n).dom} 与 ${d.id} 同时认领（重复认领）`);
    else legacyClaim.set(n, { dom: d.id });
  }
}

// ---------- 1. 规则盘点 ----------
const rules = listFiles(RULES_DIR, '.js').map((file) => {
  const src = read(file);
  const base = path.basename(file);
  const num = Number((base.match(/^(\d+)-/) || [])[1] || 0);
  return {
    base,
    file: 'tests/health-rules/' + base,
    num,
    ruleId: (src.match(/export const (rule\d+)/) || [])[1] || '(未找到 ruleId)',
    name: (src.match(/name:\s*'([^']+)'/) || [])[1] || '(未找到 name)',
  };
});

const ruleIssues = [];
const idMap = new Map();
for (const r of rules) {
  idMap.set(r.ruleId, (idMap.get(r.ruleId) || []).concat(r.base));
  const assigned = ruleDomains[r.base];
  if (!assigned) {
    ruleIssues.push(`规则 ${r.base} 没有域归属，请在 rule-domains.json 补登`);
    continue;
  }
  if (!domainIds.has(assigned)) {
    ruleIssues.push(`规则 ${r.base} 的归属 ${assigned} 不在 domains.json 在册域里`);
    continue;
  }
  if (r.num >= CLAIM_FROM) {
    const owner = domainOfSlot(r.num);
    if (!owner) ruleIssues.push(`新规则 ${r.base} 的号段 ${r.num} 不在任何域（${CLAIM_FROM} 起）内`);
    else if (owner !== assigned) ruleIssues.push(`新规则 ${r.base} 号段属 ${owner}，但归属写了 ${assigned}`);
  } else {
    // 第 355 轮：历史号不再凭名字放行 —— 必须被某域 legacySlots 唯一认领，且登记值等于认领域。
    const claim = legacyClaim.get(r.num);
    if (!claim) ruleIssues.push(`历史规则 ${r.base} 的号 ${r.num} 未被任何域 legacySlots 认领（历史号不许凭名字归属）`);
    else if (claim.dom !== assigned) ruleIssues.push(`历史规则 ${r.base} 号 ${r.num} 由 ${claim.dom} 认领，但归属写了 ${assigned}`);
  }
}
for (const [id, files] of idMap) {
  if (files.length > 1) ruleIssues.push(`同号导出 ${id}：${files.join(' / ')}（121 已用别名隔离，可继续；新文件请避开）`);
}
for (const base of Object.keys(ruleDomains)) {
  if (!rules.some((r) => r.base === base)) ruleIssues.push(`rule-domains.json 登记了不存在的文件 ${base}`);
}
// 认领表腐烂检测（棘轮：认领了却已无文件 ⇒ 必须删认领，不许留着骗人）
const legacyStale = [...legacyClaim.entries()]
  .filter(([n]) => !rules.some((r) => r.num === n))
  .map(([n, v]) => `${v.dom}:${n}`)
  .sort();
const legacyStaleIssues = legacyStale.map((x) => `legacySlots 过期：${x} 无对应规则文件（须删认领）`);
const legacyIssues = [...legacyLedgerIssues, ...legacyStaleIssues];

// ---------- 2. 数值契约盘点 ----------
const statDeclText = read(STAT_DECL);
const contractIds = [...new Set([...statDeclText.matchAll(/id:\s*'([A-Z][A-Z0-9_]+)'/g)].map((m) => m[1]))];
const contractIssues = [];
for (const id of contractIds) if (!contractDomains[id]) contractIssues.push(`契约 ${id} 没有域归属`);
for (const id of Object.keys(contractDomains)) if (!contractIds.includes(id)) contractIssues.push(`contract-domains.json 登记了不存在的契约 ${id}`);
// 第 355 轮：契约归属值原先只判「存在」，不判「是不是在册域」—— 写个 D99 也能过。与规则侧对齐。
for (const [id, dom] of Object.entries(contractDomains)) if (!domainIds.has(dom)) contractIssues.push(`契约 ${id} 的归属 ${dom} 不在 domains.json 在册域里`);

// ---------- 3. 机制覆盖 ----------
// 第 356 轮：计数文本改为「去注释后的代码」。旧写法对整段文本（含注释）计数，任一词命中一次即算有判据 ——
//   实测 13 项的契约侧「覆盖」只在 stat-decl 头部历史叙述注释里出现，代码口径下命中为 0。
//   本轮同时保留 raw（含注释）计数，只用于报告「仅注释命中」这一假绿桶，不再参与 status 判定。
const ruleRawText = rules.map((r) => read(path.join(ROOT, r.file))).join('\n');
const ruleCodeText = rules.map((r) => stripComments(read(path.join(ROOT, r.file)))).join('\n');
const declRawText = statDeclText;
const declCodeText = stripComments(statDeclText);
const countKw = (text, kws) => kws.reduce((n, kw) => n + (text.split(kw).length - 1), 0);
const mechRows = mechanisms.map((m) => {
  const kws = (m.scan && m.scan.length ? m.scan : [m.name]);
  const ruleHit = countKw(ruleCodeText, kws);
  const contractHit = countKw(declCodeText, kws);
  const ruleHitRaw = countKw(ruleRawText, kws);
  const contractHitRaw = countKw(declRawText, kws);
  const status = ruleHit > 0 && contractHit > 0 ? 'full' : ruleHit > 0 || contractHit > 0 ? 'partial' : 'none';
  const statusRaw = ruleHitRaw > 0 && contractHitRaw > 0 ? 'full' : ruleHitRaw > 0 || contractHitRaw > 0 ? 'partial' : 'none';
  // 仅注释命中：旧口径算命中、代码口径为 0 —— 旧口径的「覆盖」实际只有注释撑腰
  const commentOnly = {
    rule: ruleHitRaw > 0 && ruleHit === 0,
    contract: contractHitRaw > 0 && contractHit === 0,
  };
  // 单关键词孤证：多词机制里只有一个词命中（同义词设计保留，不作判红依据，只作观察口径显形）
  const kwHitRule = kws.filter((kw) => ruleCodeText.includes(kw)).length;
  const kwHitContract = kws.filter((kw) => declCodeText.includes(kw)).length;
  // 坐标存在性：文件或目录任一存在即视为坐标有效（fx/ 是目录）
  const coordPath = path.join(ROOT, m.module);
  const coordOk = fs.existsSync(coordPath);
  const coordBaseline = MECH_COORD_BASELINE.has(m.id);
  return {
    ...m, kws, ruleHit, contractHit, status, ruleHitRaw, contractHitRaw, statusRaw, commentOnly,
    kwTotal: kws.length, kwHitRule, kwHitContract, coordOk, coordBaseline,
  };
});
const commentOnlyMechs = mechRows.filter((r) => r.commentOnly.rule || r.commentOnly.contract);
const staleCoords = mechRows.filter((r) => !r.coordOk);
const newStaleCoords = staleCoords.filter((r) => !r.coordBaseline);
const shrunkCoords = mechRows.filter((r) => r.coordOk && r.coordBaseline);
const singleKwMechs = mechRows.filter((r) => r.kwTotal > 1 && r.kwHitRule === 1);
const singleKwContract = mechRows.filter((r) => r.kwTotal > 1 && r.kwHitContract === 1);

// ---------- 3b. 共享识别词（第 357 轮新增，观察桶、不判红） ----------
// 由头（356 §7 下轮优先③）：「鹿杖客与鹤笔翁靠同一个『玄冥』拿契约命中」—— 本轮把它量到底。
//   ★ 量出来的病比 356 记的更硬：那唯一的一处契约侧代码命中是 stat-decl 里的
//     `id: 'XUAN_MING_DOT', label: '玄冥中毒DoT'` —— 一条**玄冥二老共用的中毒 DoT 契约**，
//     验的是中毒掉血，不是鹿杖客或鹤笔翁各自的招式。换句话说，一个证据同时被算成两项机制的覆盖。
//   ★ 再往下量一层，鹿杖客的形态更难看：42 项里它**没有独家规则**。15 处规则侧命中里只有 1 处是本名，
//     落在 `202-xuanming-poison-dot.js`（玄冥二老共用的中毒档位规则）；其余 14 处全是「玄冥」，
//     而且 126 联动 / 143 抑疗 / 177 补员 / 287 关卡名 这 5 处根本是别家语境 —— 与鹿杖客这个角色无关。
//   这类「一个证据顶两项」在计数上不可见：full 17 里一项是真覆盖、另一项是借来的，账本写得一样。
//   本轮只显形、不判红 —— 同门共用词可能是设计（玄冥二老同毒），判红会逼人删词，反向激励。
//   本桶给每一项算三个读数：
//     · 独家词 = 本机制词表里没有被别的机制共用的词（为空 ⇒ 本机制没有任何自己的识别词）；
//     · 本名占比 = 规则侧命中里，本名占多少（分子=本名在规则文件里的代码命中数，分母=该项规则侧总命中）；
//     · 借来 = 该项为 full，自己的本名一条规则都咬不住（本名在规则文件里 0 命中），规则侧全靠共用词撑起。
//       ★ 为什么不是「本名占比低」就判借来：鹿杖客本名在 202 里出现 1 次（共用的中毒档位规则），
//         占比 1/15 —— 难看，但确实有一条规则读到了它的名字，不能叫「一条都没有」。
//         判据只认 0，不认「低」：低是观察值，要不要动由白天拍板（与 356 单关键词孤证同一条主张）。
const sharedKwGroups = (() => {
  const byWord = new Map();
  for (const r of mechRows) for (const w of r.kws) byWord.set(w, (byWord.get(w) || []).concat(r.id));
  const out = [];
  for (const [w, ids] of byWord) {
    const uniq = [...new Set(ids)];
    if (uniq.length < 2) continue;
    const rows = uniq.map((id) => mechRows.find((r) => r.id === id));
    out.push({ word: w, ids: uniq, names: rows.map((r) => r.name), rows });
  }
  return out.sort((a, b) => a.word.localeCompare(b.word));
})();
const sharedWordIds = new Map(); // 词 → 共用它的机制 id 列表
for (const g of sharedKwGroups) sharedWordIds.set(g.word, g.ids);
// 本名（去掉「·」后的主体）在各规则文件里的代码命中数
const ruleFiles = rules.map((r) => ({ base: r.base, code: stripComments(read(path.join(ROOT, r.file))) }));
const ownNameRuleHits = (m) => {
  const body = m.name.replace(/·.*$/, '');
  const count = ruleFiles.reduce((n, f) => n + (f.code.split(body).length - 1), 0);
  return count;
};
const mechKwReport = mechRows.map((r) => {
  const exclusive = r.kws.filter((w) => !sharedWordIds.has(w));
  const shared = r.kws.filter((w) => sharedWordIds.has(w));
  const ownRuleHit = ownNameRuleHits(r);
  const ownShare = r.ruleHit > 0 ? ownRuleHit / r.ruleHit : null;
  // 借来：full 且 本名在规则文件里 0 命中（一条规则都没读到它自己的名字）。0 与「低」分开：低进另一桶。
  const borrowed = r.status === 'full' && shared.length > 0 && ownRuleHit === 0;
  return { id: r.id, name: r.name, domain: r.domain, exclusive, shared, ruleHit: r.ruleHit, ownRuleHit, ownShare, borrowed, status: r.status };
});
const borrowedCoverage = mechKwReport.filter((r) => r.borrowed);
const thinOwnShare = mechKwReport.filter((r) => r.status === 'full' && r.shared.length > 0 && r.ownRuleHit > 0 && r.ownShare != null && r.ownShare < 0.25);

// ---------- 3c. 命中落点（第 357 轮新增，观察桶、不判红） ----------
// 356 已知 6 项「坐标有效但关键词在本模块零命中」。本轮把它做成可复算的读数，并把「本模块命中」
//   与「全库命中」分开印：本模块零命中 ⇒ 这份覆盖的来源不在被登记的源文件里，读者一眼能看到。
//   ★ 只算读数，不判红 —— 关键词在别的文件出现属正常（同门共用规则、跨模块引用），判红同样会逼人删词。
const moduleHitRows = mechRows.map((r) => {
  const p = path.join(ROOT, r.module);
  let inModule = 0;
  try {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      const code = stripComments(read(p));
      inModule = r.kws.reduce((n, kw) => n + (code.split(kw).length - 1), 0);
    }
  } catch { inModule = 0; }
  return { id: r.id, name: r.name, module: r.module, inModule, ruleHit: r.ruleHit, contractHit: r.contractHit };
});
const moduleZeroHit = moduleHitRows.filter((r) => r.inModule === 0 && (r.ruleHit > 0 || r.contractHit > 0));

// ---------- 3d. 同源同值 / 同源共享状态 / 表面命中（第 358 轮新增，观察桶、不判红） ----------
// 由头（357 §7 下轮优先③）：「鹿杖客 mechanics 逐条量有没有可判的数值」—— 量完发现 357 的三个读数
//   都答不了这个问题：它们是「本模块里有没有这个词」的数量账，不是「读没读到值」。
//   ★ 实测（改前基线 45/50，树 bd1bebc8e）：42 项 full 17 里，12 项「命中落点」中有 6 项的 module 文件
//     写的是**别的机制**的状态对象；另有若干项本模块只是把该机制的 value 字段复制进状态，从不断言它。
//     两种形态在 full 账本里一模一样 —— 这正是 356/357 同款「判的是提到了哪个名字，不是读到了哪个值」。
//   本轮只加三个读数（status 判据一字未动 ⇒ full/partial/none 三数逐字不变，这是本轮的反证）：
//     · 同源共享状态：两个机制的 module 文件都在读/写同一个 state 键 ⇒ 一个状态面撑两项机制。
//     · 表面命中：本模块只读了该项的 value 字段（数值载荷），从未把该字段放进断言语境。
//     · 同值项：module 里把同一个数值字面量同时钉进断言与机制 name/scan ⇒ 唯一可算「同源同值」的形态。
//   ★ 为什么不把「表面命中」直接判红：判据只认「读没读 value 字段」这个可复算事实；
//     读到了值就是可对账的数值，读不到就不是 —— 但「该不该补断言」属拍板（要动主代码或改判据），夜间只上报。
const VALUE_FIELDS = ['dotPercents', 'duration', 'ratio', 'bonus', 'bonusRatio', 'value', 'stacks', 'maxStacks', 'perStack', 'percent', 'threshold'];
const ESCAPE_RE = /[\^$.*+?()[\]{}|\\]/g;
const escapeIdent = (s) => s.replace(ESCAPE_RE, '\\$&');
const stateKeyRe = (key) => new RegExp(`(?<![A-Za-z0-9_])${escapeIdent(key)}(?![A-Za-z0-9_])`, 'g');
// 断言语境：字符串字面量里出现「断言/期望/等于/应/必须」之类标记（与机器断言同形：expect/assert/equal/toBe）
const ASSERT_WORD_RE = /expect|assert|equal|toBe|期望|应|必须|断言/;
function moduleTextOf(m) {
  const p = path.join(ROOT, m.module);
  try {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return stripComments(read(p));
  } catch { /* 读不到按空处理：与 3c 口径一致 */ }
  return '';
}
// 表面命中：本模块读了该项的 value 字段，但这些字段一次都没出现在断言语境里
const surfaceHits = [];
for (const r of mechRows) {
  if (r.status !== 'full' && r.status !== 'partial') continue;
  const code = moduleTextOf(r);
  if (!code) continue;
  const readFields = VALUE_FIELDS.filter((f) => new RegExp(`\\.${f}\\b`).test(code));
  if (!readFields.length) continue;
  // 断言语境：含断言词的行 + 该机制自己的期望值常量（EXPECT_/GOLDEN_/WANT_）
  const assertLines = code.split('\n').filter((ln) => ASSERT_WORD_RE.test(ln) || /\b(?:EXPECT|GOLDEN|WANT)_[A-Z0-9_]+\b/.test(ln)).join('\n');
  // ★ 匹配口径（第 358 轮实测踩出来的）：不用「点 + 字段」
  //   —— 本仓断言行里字段常出现在插入位置之后（`expect(pct).toBe(0.04)` 前面先绑了一次），
  //     要求「点前置」会把「断言行里真提到了字段」误判成没提。改用「字段前后不再是标识符字符」，即整词命中。
  const assertedFields = readFields.filter((f) => new RegExp(`(?<![A-Za-z0-9_$])${f}(?![A-Za-z0-9_$])`).test(assertLines));
  if (assertedFields.length === 0) {
    surfaceHits.push({ id: r.id, name: r.name, module: r.module, readFields });
  }
}
// ---------- 3e. 断链（第 359 轮新增，观察桶、不判红） ----------
// 由头（358 §7 下轮优先②）：「表面命中 9 项逐项量判据到底在哪个文件」。
//   ★ 量之前先纠一处口径：358 的「表面命中」在 module 里找「断言行」，可 module 是**引擎**——
//     实测 25 个读过 value 字段的 module 里，测试语句（test/it/assert/expect）一条都没有（acorn 逐节点扫过）。
//     那个读数的真实含义不是「没有断言」，而是「这个值在本模块内没人直接断言」；本仓的断言面在规则文件与 stat-decl 里。
//   那么「判据在哪个文件」该怎么量？本仓的断言链只有两条，都得先有一个**能被规则读到的东西**：
//     · 规则通道：引擎把状态结算成 fact（FACT_TYPES.X），规则文件按 `factType === FACT_TYPES.X` 认领，再按 fact 的
//       `d.dot` / `d.amount` 取数对账 —— 202 玄冥中毒就是这条链。
//     · 契约通道：stat-decl 的契约块 `extract(stepLog)` 里认 factType、取 `.amount` 核对 —— HLS_HANDU_DOT 是这条链。
//   两条链的入口都是**状态 → fact**。所以本桶只量一件事：module 写进 state 的那个私有键，有没有人把它结算成 fact。
//     · 有出口：本模块里出现 `recordHpAudit(..., '<本键>', ...)`（fact 的 group 就是状态键），或出现
//       带 `stateKey: '<本键>'` 的声明（content 的 dotTick 范式）。
//     · 无出口：写了 `state._xxx = ...`，但本模块里既没有以它为 group 的记账，也没有 stateKey 声明。
//       ⇒ 规则与契约**都读不到它**：这个状态是谁都看不见的私货，358 说的「复制进状态然后什么也没断言」正是这种。
//   ★ 只认「有没有出口」这一个可复算事实，不猜「该不该有」。有出口不代表断得对（那是规则自己的事），
//     无出口也不必然是 bug（可能只是模块内即时状态）—— 故只出名单、不判红、不进 --enforce。
const STATE_KEY_DECL_RE = (k) => new RegExp(`stateKey\\s*:\\s*'${escapeIdent(k)}'`);
// 只取**带数值载荷**的状态写入：等号右边（到行尾或第一个 ; ）出现 VALUE_FIELDS 里的字段，或出现 [数字] 数组。
//   ★ 收窄的理由：第一版把 `state._acted = true`、`state._isDead = 1` 这类标记也算进来，一次印出 26 项、206 个键，
//     大半是状态机自己的布尔标记 —— 它们本来就不该结算成 fact，「无出口」不是问题而是设计。
//     这跟 358 第一版把函数名当 state 键是同一个病：量「写了没有」，而不是量「写进去的是不是一个值」。
const payloadWritesOf = (code) => {
  const out = new Map(); // key -> 行内出现的值字段
  for (const ln of code.split('\n')) {
    const m2 = ln.match(/\bstate\.(_[A-Za-z][A-Za-z0-9_]*)\s*=(?!=)([^;]*)/);
    if (!m2) continue;
    const rhs = m2[2];
    const fields = VALUE_FIELDS.filter((f) => new RegExp(`\\b${f}\\b`).test(rhs));
    if (!fields.length) continue;
    out.set(m2[1], fields);
  }
  return out;
};
const deadStateKeys = [];
for (const r of mechRows) {
  const code = moduleTextOf(r);
  if (!code) continue;
  const writes = payloadWritesOf(code);
  if (!writes.size) continue;
  // 出口判定按**词干**：状态键钉成 recordHpAudit 的 group 时，惯例只去掉前导下划线再加后缀
  //   （_bengHanDu → 'bengHanDuDot'、_hlsHanDu → 'hlsHanDuDot'、_crossdressRounds → 'crossdressRounds'）。
  //   ★ 第一版按整键硬匹配，把张中 _bengHanDu 判成「无出口」，可它第 160 行就有 recordHpAudit(u, 'bengHanDuDot', …)
  //     —— 判的是「键名一字不差」，又被名字咬了一次。改认「词干出现在任一记账 group 名里」。
  const auditGroups = [...code.matchAll(/recordHpAudit\([^,]+,\s*'([^']+)'/g)].map((m2) => m2[1]);
  const stemOf = (k) => k.replace(/^_+/, '');
  const orphan = [...writes.entries()]
    .filter(([k]) => {
      const stem = stemOf(k);
      const hasAudit = auditGroups.some((g) => g.toLowerCase().includes(stem.toLowerCase()));
      // 旁证：规则文件 / 契约里有没有直接点名这个键（jinMai 就是靠 HP 差值反推、规则 159/143 里写了这个键名）
      //   ★ 旁证只认**代码**里的点名：_jinMai 在规则 159/143 里只出现在注释（讲「抑疗打折」的背景），
      //     拿整段文本点名等于让注释替判据签字 —— 356 刚把这种「注释撑覆盖」清掉，这里不能再开回来。
      const namedInJudges = ruleFiles.some((f) => f.code.includes(k)) || declCodeText.includes(k);
      return !hasAudit && !namedInJudges && !STATE_KEY_DECL_RE(k).test(code);
    })
    .map(([k, f]) => ({ k, f }));
  if (orphan.length) deadStateKeys.push({ id: r.id, name: r.name, module: r.module, orphan, total: writes.size });
}

// ---------- 3f. 无出口键的消费点分档（第 360 轮新增，观察桶、不判红） ----------
// 由头（359 §7 下轮优先②）：「三条真候选逐条量该不该有 fact 出口」。
//   量的第一件事：「无出口」说的是「没结算成 fact」，不等于「没人读」。359 只扫了两条断言链（规则 + stat-decl），
//   没扫引擎目录；而 _jinMai 的取数点就在 core/214 的治疗打折里。先把「谁在读」量出来，才谈得上「该不该补出口」。
const CONSUMER_DIRS = ['core', 'modules', 'render', 'ui', 'infra'];
// ★ 声明表不是消费点：core/218-state-keys.js 只登记 type/default（`_jinMai: { type: OBJECT, default: null }`），
//   它出现在那里只证明「字段登记过」，不证明有人读值。不排除会把 4 项全推成 L2 —— 这就是「按名字认形态」。
const STATE_DECL_FILE = 'core/218-state-keys.js';
const consumerFiles = [];
for (const d of CONSUMER_DIRS) {
  const dir = path.join(ROOT, d);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
  for (const f of listFiles(dir, '.js')) {
    const rel = path.relative(ROOT, f).split(path.sep).join('/');
    if (rel === STATE_DECL_FILE) continue;
    try { consumerFiles.push({ rel, code: stripComments(read(f)) }); } catch { /* 读不到跳过，与 3c 口径一致 */ }
  }
}
// ★ 第 371 轮：同上再扫 player / fx / tools 三目录（CONSUMER_DIRS 之外，369 §3j 口径自查留下的挂账）。
//   只做复核读数、只出名单不进 --enforce，不改 §3f 原有 L1/L2/L3 的判定口径（旧行文字一字未动）。
const CONSUMER_EXTRA_DIRS = ['player', 'fx', 'tools'];
const consumerExtraFiles = [];
for (const d of CONSUMER_EXTRA_DIRS) {
  const dir = path.join(ROOT, d);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
  for (const f of listFiles(dir, '.js')) {
    const rel = path.relative(ROOT, f).split(path.sep).join('/');
    if (rel === STATE_DECL_FILE) continue;
    try { consumerExtraFiles.push({ rel, code: stripComments(read(f)) }); } catch { /* 读不到跳过 */ }
  }
}
// 一行算不算「读该键」：先抹掉赋值左值（`.键 =` 但不是 ==/=>），再看剩下还有没有 `.键`。
//   `st._jinMai = { ...st._jinMai }` 抹左值后右侧仍在 ⇒ 算读（复制也是读）；`unit.state._hcStacks = next` 全抹 ⇒ 不算读。
const lineReadsKey = (ln, key) => {
  const esc = escapeIdent(key);
  //   ★ 只对键尾加边界：点号本身就是左边界，把 `(?<![A-Za-z0-9_$])` 也套在 `\.` 前面会永远匹配不到
  //     （`st._jinMai` 里点前面正是 `t`）—— 第一版就是这样把 4 项全印成 L1 的，自证 K360a 当场咬住。
  const hit = new RegExp(`\\.${esc}(?![A-Za-z0-9_$])`);
  if (!hit.test(ln)) return false;
  const rhs = ln.replace(new RegExp(`\\.${esc}\\s*=(?!=)`, 'g'), '.ASSIGNED');
  return hit.test(rhs);
};
const consumersOfKey = (key, ownerModule) => {
  const hits = { core: [], module: [], ui: [], self: [] };
  for (const f of consumerFiles) {
    let n = 0;
    const lines = f.code.split('\n');
    for (let i = 0; i < lines.length; i += 1) if (lineReadsKey(lines[i], key)) n += 1;
    if (!n) continue;
    const at = `${f.rel}:${lines.findIndex((ln) => lineReadsKey(ln, key)) + 1}`;
    if (f.rel === ownerModule) hits.self.push({ at, n });
    else if (f.rel.startsWith('core/')) hits.core.push({ at, n });
    else if (f.rel.startsWith('modules/')) hits.module.push({ at, n });
    else hits.ui.push({ at, n });
  }
  return hits;
};
// 分档只看优先级最高的那一层，避免「有位 UI 标记」就把引擎旁路降格。
const tierOfHits = (h) => (h.core.length ? 'L2'
  : h.module.length ? 'L3S'
    : h.ui.length ? 'L3U'
      : h.self.length ? 'L3'
        : 'L1');
const consumerTiers = [];
for (const r of deadStateKeys) {
  for (const o of r.orphan) {
    const hits = consumersOfKey(o.k, r.module);
    const tier = tierOfHits(hits);
    const spot = (hits.core[0] || hits.module[0] || hits.ui[0] || hits.self[0] || { at: '—' }).at;
    consumerTiers.push({ id: r.id, name: r.name, module: r.module, key: o.k, fields: o.f, tier, spot, hits });
  }
}
const tierName = { L1: '真盲区', L2: '引擎旁路', L3S: '跨模块自用', L3U: '模块自用+界面', L3: '仅模块自用' };
// 同值项：module 里同一数值字面量既出现在断言行、又出现在该机制 name/scan 的同一行 —— 极窄，只认同字面量
const sameValueItems = [];
for (const r of mechRows) {
  const code = moduleTextOf(r);
  if (!code) continue;
  const nameish = [r.name, ...(r.kws || [])].filter((w) => w && w.length >= 2);
  const lines = code.split('\n');
  const values = new Set();
  for (const ln of lines) {
    if (!ASSERT_WORD_RE.test(ln) && !/\b(?:EXPECT|GOLDEN|WANT)_[A-Z0-9_]+\b/.test(ln)) continue;
    for (const m2 of ln.matchAll(/(?<![\w.])(\d+(?:\.\d+)?)(?![\w.])/g)) {
      if (Number(m2[1]) === 0 || Number(m2[1]) === 1) continue; // 0/1 太常见，不计数
      values.add(m2[1]);
    }
  }
  const shared = nameish.filter((w) => lines.some((ln) => nameish.some((x) => ln.includes(x)) && [...values].some((v) => new RegExp(`(?<![\\w.])${escapeIdent(v)}(?![\\w.])`).test(ln)) && ln.includes(w)));
  if (shared.length) sameValueItems.push({ id: r.id, name: r.name, words: [...new Set(shared)], values: [...values] });
}
// 同源共享状态（真读数）：只认**被写**的 state 键 ——
//   ★ 第一版把文件里出现的所有 _xxx 都收进来，连函数名 _executeAttach / _buildFsm 也算成「状态键」，
//     一次印出 28 组、大半是同一个模块内部的自有记号，等于把噪声当证据。这是「按名字认形态」的老病复发。
//   改法：键只认 `state.<键>` 的出现，并且**至少要有一处赋值**（`state.<键> =` / `Object.assign(state, { <键>:`），
//     读而不写的键不算「共享状态面」。两项及以上机制的 module 文件共享同一个被写的键 ⇒ 成组。
const WRITE_RE = (k) => new RegExp(`(?:\\bstate\\.${escapeIdent(k)}\\s*=(?!=)|Object\\.assign\\(\\s*[A-Za-z0-9_.]+\\.state\\s*,\\s*\\{[^}]*?\\b${escapeIdent(k)}\\s*:)`, 's');
const stateKeysOfFile = new Map();
for (const r of mechRows) {
  if (stateKeysOfFile.has(r.module)) continue;
  const code = moduleTextOf(r);
  const written = new Set();
  if (code) {
    const seen = new Set([...code.matchAll(/\bstate\.(_[A-Za-z][A-Za-z0-9_]*)/g)].map((m2) => m2[1]));
    for (const k of seen) if (WRITE_RE(k).test(code)) written.add(k);
  }
  stateKeysOfFile.set(r.module, written);
}
const sharedStateGroups = (() => {
  const byKey = new Map();
  for (const r of mechRows) {
    for (const k of stateKeysOfFile.get(r.module) || []) byKey.set(k, (byKey.get(k) || []).concat(r.id));
  }
  const out = [];
  for (const [k, ids] of byKey) {
    const uniq = [...new Set(ids)];
    if (uniq.length < 2) continue;
    out.push({ key: k, ids: uniq, names: uniq.map((id) => (mechRows.find((r) => r.id === id) || {}).name || id) });
  }
  return out.sort((a, b) => a.key.localeCompare(b.key));
})();

// ---------- 3g. 同源共享状态的「共享性质」分档（第 361 轮新增，观察桶、不判红） ----------
// 由头（358 §7 下轮优先② 的旧账，360 §7 下轮优先② 再次点名）：「同源共享状态挑 2 至 3 组量读数互相污染」。
//   量之前先认账：358 这一桶的措辞是「两项及以上机制的 module 文件写同一个 state 键 ⇒ 一个状态面撑两项机制」。
//   前半句可复算（两个 module 都写了 `state._键 =`），后半句「一个状态面」是**推出来的**，不是量出来的 ——
//   键写在谁的 state 上，358 没看。这正是本仓反复清的那款「按名字认形态」：两个玩家用同一个键名，不等于共用一份数据。
// 本轮只加一列「共享的性质」，27 组的分组与计数一字不动（作为反证）。判定只认一个可复算事实：
//   写入点的接收者是不是**同一个实例**。分四档：
//     S1 同一实例：写入态是 `X.state._键 =`，两文件写的是同一个表达式（如 `target.state`），或一方写、另一方读同一表达式
//        ⇒ 才配称「一个状态面撑两项」。
//     S2 各自实例：全部写入都是 `self.state._键 =` / `unit.state._键 =` 这类「写到自己身上」，
//        且两文件写的接收者表达式不同 ⇒ 同一个**键名**，各自的数据面；只是同名，不是共享。
//     S3 第三方承载：写入点接收者是 `target.state` / `victim.state` 这类对他者施加（抑疗、点穴），
//        两机制对**不同角色**各挂一份 ⇒ 也不是共享，是「同一条机制被两人各打一份」。
//     S0 判不了：无写入点解析成上述任一同构形态（含 Object.assign 形态、无 state. 前缀的动态写入）⇒ 如实印「判不了」，不硬猜。
//   ★ 只分档、不判红、不改 27 组：分组是「键名账」，分档是「实例账」，两本账分开记就不互相污染。
const SHARED_TIER_NAME = { S1: '同一实例', S2: '各自实例', S3: '第三方承载', S0: '判不了' };
// 解析一行写入的接收者表达式：`X.state._键 =` ⇒ 'X.state'（取到 state 为止，去掉属性链尾）
const writeReceiversOf = (code, key) => {
  const esc = escapeIdent(key);
  const out = [];
  for (const ln of code.split('\n')) {
    const m2 = ln.match(new RegExp(`([A-Za-z_$][A-Za-z0-9_$.]*\\.[A-Za-z_$][A-Za-z0-9_$]*)\\.${esc}\\s*=(?!=)`));
    if (m2) out.push(m2[1].replace(/^this\./, ''));
    // Object.assign(X.state, { 键: ...}) / 多行形态：把接收者也解析出来，否则整批落进「判不了」是假盲区
    const m3 = ln.match(new RegExp(`Object\\.assign\\(\\s*([A-Za-z_$][A-Za-z0-9_$.]*\\.state)[^)]*\\b${esc}\\s*:`, 's'));
    if (m3) out.push(m3[1].replace(/^this\./, ''));
  }
  // 多行 Object.assign：键在新行、接收者在上几行 —— 只在行内没解析到时补一次全文匹配
  if (!out.length) {
    const m4 = code.match(new RegExp(`Object\\.assign\\(\\s*([A-Za-z_$][A-Za-z0-9_$.]*\\.state)[\\s\\S]{0,200}?\\b${esc}\\s*:`, 's'));
    if (m4) out.push(m4[1].replace(/^this\./, ''));
  }
  return [...new Set(out)];
};
// 「写到自己身上」的接收者：self / unit / u / me / 本文件里 state 的裸别名 —— 用固定小表，不做语义推断
const SELF_RECEIVERS = new Set(['self.state', 'unit.state', 'u.state', 'me.state', 'this.state']);
// 他者承载：对他者施加（target/victim/occ/subject/角色名.state）的固定形态
const TARGET_RECV_RE = /^(?:target|victim|occ|other|subject|attacker|data\.unit|data\.target|data\.attacker|[a-z]{2,20})\.state$/;
// ★ 关键一条（第一读踩出来的）：「接收者表达式相同」不等于「同一个对象」。
//   `target.state` 在 310 里是宋青书施加的对象、在 327 里是杨逍施加的对象 —— **不同战斗的不同单位**，只是变量名撞了。
//   所以 S1 不能只看字符串相等，还要看「写入方是不是本机制的角色主体」（角色专属 module 写 `.state` 多半是写自己）。
//   本仓的判定口径（只认可复算形态）：同一 module 文件里，同键的写入必须有**两条以上不同的接收者表达式**，
//   或「一方写 A.state、另一方读同一 A.state」——才说明一份数据被两处代码共享。
//   更严的正向证据：写入态是 `本文件内某个角色对象的 state`，而同文件另一处（或另一机制文件）对**同一表达式**读值。
const isRoleModule = (module) => /^modules\/\d{3}-elite-/.test(module);
// ★ 第二读踩出来的（比第一读更要紧）：358 的组只看「两个 module 都出现了这个键」，可其中一半是**一个写、另一个只读**。
//   `_butterflyHost` 只有 322 写、其余全是读；`_linkTriggered` 只有 307 写（且写在 partner 身上）、另两处只读。
//   一个写多个读，正是「一个状态面撑多项机制」的字面意思 —— 358 对这几组**说对了**，但对 `_jinMai`（两个各写各的）
//   说错了。所以真正该印的第一列不是分档，是**写/读角色**：谁提供数据、谁消费数据。
const roleOfGroup = (key, rows) => {
  // ★ 按**文件**统计，不按机制行统计：一个 module 文件可能只登记了一项机制，却整文件读同一个键
  //   （322 的 _butterflyHost 16 处，多半读在未登记的辅助函数里）。按机制行统计会漏掉「只读方」，
  //   第一读就印出「只读 0」—— 与 358 的「按名字认形态」同型：只看了被登记的那一行。
  const files = [...new Set(rows.map((r) => r.module))];
  const per = files.map((mod) => {
    const code = moduleTextOf({ module: mod });
    const esc = escapeIdent(key);
    const lineHit = new RegExp(`\\.${esc}(?![A-Za-z0-9_$])`);
    const lineAssign = new RegExp(`\\.${esc}\\s*=(?!=)`);
    let reads = 0;
    for (const ln of code.split('\n')) {
      if (!lineHit.test(ln)) continue;
      if (!lineAssign.test(ln)) reads += 1;
    }
    return { module: mod, writes: writeReceiversOf(code, key).length, reads };
  });
  const w = per.filter((p) => p.writes > 0);
  const rOnly = per.filter((p) => p.writes === 0 && p.reads > 0);
  const selfRead = w.filter((p) => p.reads > 0);
  return { per, writers: w, readers: rOnly, selfReaders: selfRead };
};
const sharedTierOf = (key, rows) => {
  const perFile = rows.map((r) => ({ id: r.id, module: r.module, recv: writeReceiversOf(moduleTextOf(r), key) }));
  const writers = perFile.filter((p) => p.recv.length);
  if (!writers.length) return { tier: 'S0', why: '无 state. 形态写入' };
  const allRecv = [...new Set(writers.flatMap((p) => p.recv))];
  // S2：全部写入都是写自己（self/unit/u/me）—— 同一个键名，各自的数据面
  if (allRecv.every((r) => SELF_RECEIVERS.has(r))) {
    return { tier: 'S2', why: `各写自身（${allRecv.join('/')}）·${writers.length} 个文件` };
  }
  // S1：同一个状态对象被两处代码共享的**正面证据** —— 同一文件里同键出现两条不同接收者的写入（一份数据两个入口）
  const multiEntry = writers.find((p) => p.recv.length >= 2);
  if (multiEntry) {
    return { tier: 'S1', why: `${multiEntry.module.split('/').pop()} 同键 ${multiEntry.recv.length} 个写入接收者（${multiEntry.recv.join('/')}）` };
  }
  // 角色专属 module 之间「接收者字符串相同」不算同一对象：各自施于各自的对手
  const allRoleModules = writers.every((p) => isRoleModule(p.module));
  const allRecvNamed = allRecv.length > 0;
  if (allRecvNamed && allRoleModules) {
    const toOthers = allRecv.every((r) => /^(?:target|victim|occ|other|subject|attacker|data\.[a-z]+)\.state$/.test(r));
    return {
      tier: 'S3',
      why: toOthers
        ? `施加于对手（${allRecv.join('/')}），${writers.length} 个角色模块各挂一份 · 不是共享`
        : `绑定本模块角色（${allRecv.join('/')}），${writers.length} 个文件同写该对象 · 同文件读写该对象`,
    };
  }
  return { tier: 'S0', why: `接收者不同构（${allRecv.join('/')}）` };
};
const sharedTiered = sharedStateGroups.map((g) => {
  const rows = g.ids.map((id) => mechRows.find((r) => r.id === id)).filter(Boolean);
  return { ...g, ...(sharedTierOf(g.key, rows)), ...(roleOfGroup(g.key, rows)) };
});
// 按「写/读角色」再归一档（这一档才是文档 §2 要的分层）：
//   W1 单写多读：一个文件写、其余只读 ⇒ 一份数据被多项机制消费，358 的措辞对这几组成立
//   W2 多写多读：两个及以上文件各写各的 ⇒ 同名不同源，只是键名撞车（_jinMai 就是这类）
//   W3 单写单读：只有一个写、没有别家读 ⇒ 这一组本来就不该成组（同文件的两项机制用同一个键）
const writeTierOf = (g) => {
  if (g.writers.length >= 2) return 'W2';
  if (g.writers.length === 1) {
    if (g.readers.length) return 'W1';
    return g.selfReaders.length ? 'W3' : 'W4';
  }
  return 'W4';
};
const WT = { W1: '单写多读', W2: '各写各读', W3: '单写同文件读', W4: '无写点' };
const wtOf = sharedTiered.map((g) => ({ ...g, wt: writeTierOf(g) }));
const wtCount = (t) => wtOf.filter((g) => g.wt === t).length;
const countByTier = (arr, t) => arr.filter((g) => g.tier === t).length;

// ---------- 3h. W3 单写同文件读·写点字面量清单（第 367 轮新增，观察桶、不判红） ----------
// 由头（358 §7 下轮优先② 的原话，360 / 361 两轮点名未量）：「358 的『同源同值 0 项』仍挂着，
//   可在本轮 W3 的 15 组里找『同文件同键两条写入字面量相同』的候选」。
// 358 的「同源同值 0 项」数的是「module 里同一个数值字面量既钉进断言行、又挂该项名/词」—— 那是
//   **一个数值字面量** 层面的同源同值，不是「同一 state 键的两个写点写的是不是同一个东西」。
//   本轮把 W3 的 15 组（单写同文件读 = 一个文件写、读也在同一个文件、别家不读）逐组拆开：
//   把每个键的**每一条写入**的右侧字面量（`state.键 = <rhs>` 或 `Object.assign(state, { 键: <rhs> })`）取出来，
//   按「同一文件内同键的写点数」和「写点之间字面量是不是同一个字符串」分两档：
//     · 单写：该键在该文件里只有 1 条写入 ⇒ 没有「两个写点」可撞，不可能是同键同字面量；
//     · 多写同字面量 / 多写异字面量：同文件同键 ≥2 条写入，按去重后的右侧文本集大小分档。
//   ★ 只认「字面量文本相同」这一个可复算事实，不猜语义：两份文本相同只说明「写法一样」，
//     不代表「同一个值」（`false` / `true` / `null` 这类常量本来就是多写点同形，属设计而非缺陷）。
//   ⇒ 只出名单、不判红、不进 --enforce。
const writeRhssOf = (code, key) => {
  const esc = escapeIdent(key);
  const out = [];
  // ① `X.state.键 = rhs;` —— rhs 取到本行第一个「不在括号里的 ;」或行尾（用配平扫描，别用正则截断）
  const assignRe = new RegExp(`\\.${esc}\\s*=(?!=)`, 'g');
  for (const m2 of code.matchAll(assignRe)) {
    let rhs = rhsAfter(code, m2.index + m2[0].length);
    if (rhs) out.push(rhs);
  }
  // ② `Object.assign(X.state, { ... 键: rhs ... })` —— 含多行；rhs 从键后第一个冒号起，按配平取到同层的 , / } 为止
  const obRe = /Object\.assign\(\s*[A-Za-z_$][A-Za-z0-9_$.]*\.state\s*,\s*\{/g;
  for (const m3 of code.matchAll(obRe)) {
    const bodyStart = m3.index + m3[0].length; // 指向 `{` 之后
    // 扫描本对象字面量的顶层（配平到对应 `}`），逐段看是否出现 `键:`
    const segs = topLevelSegments(code, bodyStart);
    for (const seg of segs) {
      const mm = seg.match(new RegExp(`^\\s*${esc}\\s*:\\s*([\\s\\S]+)$`));
      if (mm) out.push(mm[1].trim());
    }
  }
  return out;
};
// 从 `=` 之后取右侧表达式文本：按 () [] {} 配平，到同层 `;` 或行尾为止
const rhsAfter = (code, from) => {
  let depth = 0;
  let i = from;
  const n = code.length;
  while (i < n) {
    const ch = code[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') { if (depth === 0) break; depth -= 1; }
    else if (depth === 0 && (ch === ';' || ch === '\n')) break;
    i += 1;
  }
  return code.slice(from, i).trim();
};
// 从对象字面量 `{` 之后开始，按配平切到顶层 `,`，返回每段文本；遇到配对 `}` 结束
const topLevelSegments = (code, from) => {
  const out = [];
  let depth = 0;
  let start = from;
  let i = from;
  const n = code.length;
  while (i < n) {
    const ch = code[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (ch === '}') {
      if (depth === 0) { out.push(code.slice(start, i)); break; }
      depth -= 1;
    } else if (ch === ',' && depth === 0) {
      out.push(code.slice(start, i));
      start = i + 1;
    }
    i += 1;
  }
  return out;
};
const w3LiteralItems = [];
for (const g of wtOf) {
  if (g.wt !== 'W3') continue;
  const rows = g.ids.map((id) => mechRows.find((r) => r.id === id)).filter(Boolean);
  const files = [...new Set(rows.map((r) => r.module))];
  const rhss = [];
  for (const mod of files) {
    const code = moduleTextOf({ module: mod });
    if (code) rhss.push(...writeRhssOf(code, g.key));
  }
  const uniq = [...new Set(rhss)];
  const kind = rhss.length <= 1 ? 'single' : (uniq.length === 1 ? 'multi-same' : 'multi-diff');
  w3LiteralItems.push({ key: g.key, files: files.map((f) => f.split('/').pop().replace(/-elite.*$/, '')), writes: rhss.length, uniq: uniq.length, kind, rhss: uniq });
}
const w3KindCount = (k) => w3LiteralItems.filter((x) => x.kind === k).length;

// ---------- 3i. W4「无写点」3 组逐组拆：组内零读 ≠ 无写点（第 368 轮新增，观察桶、不判红） ----------
// 由头（367 §6 下轮优先③）：「W3 写点字面量清单之外，W1 单写多读（0 组）/ W4 无写点（3 组）还没逐组拆」。
// ★ 先纠标签：W4 由 361 起叫「无写点」，但按 writeTierOf，W4 = writers 为 1 且组内读=0、别家只读=0
//   —— 3 组都有写点（`state.键 =`），只是**组内那两张机制文件里零读**。把「组内零读」叫「无写点」是标签错位。
// ★ 再量读点：361 的 readers 只扫组内机制文件，读点落在组外 core/ 或另一个 modules/ 文件就看不见。
//   本轮用 §3f 同一把尺（lineReadsKey + consumersOfKey 扫 core/modules/render/ui/infra，排除只登记不读值的
//   core/218-state-keys.js）给 3 组找全仓读点，分五档：
//     · ext-core / ext-module / ext-ui：组外三层有读点（核心引擎 / 另一机制 / 界面在消费）；
//     · self-read：仅本文件读（与 W4 定义相斥，留作分类的反向自证）；
//     · write-only：全仓（除登记表）零读 ⇒ 真·写了没人读的候选，只上报不改主代码。
const W4_READ_KIND_NAME = { 'ext-core': '核心层读', 'ext-module': '组外模块读', 'ext-ui': '界面层读', 'self-read': '仅组内读', 'write-only': '全仓零读' };
const w4ReaderItems = [];
for (const g of wtOf) {
  if (g.wt !== 'W4') continue;
  const rows = g.ids.map((id) => mechRows.find((r) => r.id === id)).filter(Boolean);
  const files = [...new Set(rows.map((r) => r.module))];
  const rhss = [];
  for (const mod of files) {
    const code = moduleTextOf({ module: mod });
    if (code) rhss.push(...writeRhssOf(code, g.key));
  }
  const hits = consumersOfKey(g.key, files[0]);
  const external = [
    ...hits.core.map((h) => ({ scope: 'core', at: h.at, n: h.n })),
    ...hits.module.map((h) => ({ scope: 'module', at: h.at, n: h.n })),
    ...hits.ui.map((h) => ({ scope: 'ui', at: h.at, n: h.n })),
  ];
  const extReads = external.reduce((s, h) => s + h.n, 0);
  const selfReads = hits.self.reduce((s, h) => s + h.n, 0);
  const kind = extReads > 0 ? (hits.core.length ? 'ext-core' : hits.module.length ? 'ext-module' : 'ext-ui')
    : (selfReads > 0 ? 'self-read' : 'write-only');
  w4ReaderItems.push({
    key: g.key, files: files.map((f) => f.split('/').pop().replace(/-elite.*$/, '')),
    writes: rhss.length, uniq: [...new Set(rhss)].length, selfReads, extReads, external, kind,
  });
}
const w4KindCount = (k) => w4ReaderItems.filter((x) => x.kind === k).length;
const w4ExtCount = w4ReaderItems.filter((x) => x.kind === 'ext-core' || x.kind === 'ext-module' || x.kind === 'ext-ui').length;
// 第 371 轮：§3f 补充面复核（观察桶、不进 --enforce）—— 用同一把尺 lineReadsKey 扫 player/fx/tools，
//   看 §3f 四类消费点（无出口键 4 项 + W4 组内零读 3 组）在三目录里还有没有漏掉的读点。
const extraConsumerHits = [];
if (consumerExtraFiles.length) {
  for (const r of deadStateKeys) for (const o of r.orphan) {
    const hits = [];
    for (const f of consumerExtraFiles) {
      const lines = f.code.split('\n');
      let n = 0; for (const ln of lines) if (lineReadsKey(ln, o.k)) n += 1;
      if (n) hits.push({ rel: f.rel, at: f.rel + ':' + (lines.findIndex((ln) => lineReadsKey(ln, o.k)) + 1), n });
    }
    if (hits.length) extraConsumerHits.push({ key: o.k, where: '无出口键', hits });
  }
  for (const x of w4ReaderItems) {
    const hits = [];
    for (const f of consumerExtraFiles) {
      const lines = f.code.split('\n');
      let n = 0; for (const ln of lines) if (lineReadsKey(ln, x.key)) n += 1;
      if (n) hits.push({ rel: f.rel, at: f.rel + ':' + (lines.findIndex((ln) => lineReadsKey(ln, x.key)) + 1), n });
    }
    if (hits.length) extraConsumerHits.push({ key: x.key, where: 'W4组内零读', hits });
  }
}

// 第 372 轮：§3e 断链「旁证点名」补充面复核（观察桶、不进 --enforce）。
//   由头（371 §6 挂账第一条）：371 用同一把尺复核了 §3f 消费点在三目录（player/fx/tools）的漏读，
//   三目录零命中；但 §3e 的「无出口」判定里有一条旁证 —— namedInJudges 只查规则文件与 stat-decl 契约文本
//   有没有点名这个键，**不扫引擎八目录**。本轮用同一把尺改扫三目录，量 4 个无出口键在 player/fx/tools
//   有没有被别的代码点名（若点名 ⇒ 说明「无出口」的旁证在八目录口径下同样成立或需重判）。
//   ★ 只做复核读数、只出名单不进 --enforce，不改 §3e 原有 deadStateKeys 判定与旧行文字一字未动。
const extraOrphanNamed = [];
for (const r of deadStateKeys) for (const o of r.orphan) {
  const hits = [];
  for (const f of consumerExtraFiles) {
    const lines = f.code.split('\n');
    let n = 0; for (const ln of lines) if (ln.includes(o.k)) n += 1;
    if (n) hits.push({ rel: f.rel, n });
  }
  if (hits.length) extraOrphanNamed.push({ key: o.k, where: '无出口键', hits });
}
const extraOrphanNamedKeys = [...new Set(extraOrphanNamed.map((x) => x.key))];

// ---------- 3j. 核心登记表 218 的 154 键「读 / 写 / 仅 assign / 零出现」分档（第 369 轮新增，观察桶、不判红） ----------
// 由头（368 §6 下轮优先一 / §5 挂账第一条）：「`_spiderTriggeredThisRound` 全仓零读 —— 是漏接线还是弃用字段，
//   待白天拍板」。368 用一把尺量出这一个候选键，但没问「154 个登记键里，同形状的还有几个」。
// 本轮把 core/218 的 ROUND+BATTLE 两个 schema 全部 154 个登记键逐键过一遍，分四档（只认可复算事实）：
//     A 有读：有 `\.键` 不在赋值左值的读点
//     B 仅写：有 `\.键 =` 点式写点，全仓无读点（`\.键` 只出现在 Object.assign 字面量里 ⇒ 归 C）
//     C 仅字面量：无 `\.键` 点式出现，但 `键:` 出现在 Object.assign 等字面量里（经动态键写、读不到点式）
//     D 零出现：点式与字面量全仓零命中（只登记、从未被任何代码碰）
//   ★ 口径差（与 368 对读）：368 的「写 N」把 `Object.assign(x.state, { 键: ... })` 也算进写点，
//     本桶只把 `\.键 =` 点式写算作「写」，Object.assign 字面量另计「字面量 N」——
//     所以 `_spiderTriggeredThisRound` 在 368 是「写 2」，在本桶是「写 1 / 字面量 1」，同一键两把尺不矛盾。
//   ★ 只出名单、不判红、不进 --enforce；与 §3f 的 consumersOfKey 同一把尺（stripComments），
//     不重造轮子，口径与 360 的 L1/L2/L3 不冲突（那桶量的是「无出口键」，这桶量的是「登记表全部键」）。
//   ★ 第 370 轮补扫描面与访问形态：369 版实际只扫五目录（漏 player/fx/tools），本版扫八目录，并把
//     访问形态从点式补到 点式/方括号/解构/in；另留一份「五目录旧口径」读数专门算增量并印复核行。
const REGKEYS_READ_TIER_NAME = { A: '有读', B: '仅写', C: '仅字面量', D: '零出现' };
const REGKEY_SCAN_DIRS = [...CONSUMER_DIRS, 'player', 'fx', 'tools'];
const loadRegKeyFiles = (dirs) => {
  const files = [];
  for (const d of dirs) {
    const dir = path.join(ROOT, d);
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
    for (const f of listFiles(dir, '.js')) {
      const rel = path.relative(ROOT, f).split(path.sep).join('/');
      if (rel === STATE_DECL_FILE) continue;
      try { files.push({ rel, code: stripComments(read(f)) }); } catch { /* 读不到跳过，与 3c 口径一致 */ }
    }
  }
  return files;
};
const regKeyBaseFiles = loadRegKeyFiles(CONSUMER_DIRS); // 369 版五目录旧口径（只用于算增量）
const regKeyScanFiles = loadRegKeyFiles(REGKEY_SCAN_DIRS); // 370 起八目录全口径
// 四种访问形态：点式 `.键`、方括号 `['键']`、解构 `{ 键 } = ...`、`'键' in ...`；
//   写只认赋值左值（点式 `.键 =` / 方括号 `['键'] =`，均排除 ==），解构与 in 恒为读。
const regKeyHitsOf = (files, k) => {
  const esc = escapeIdent(k);
  const dotRe = new RegExp(`\\.${esc}(?![A-Za-z0-9_$])`);
  const dotAssRe = new RegExp(`\\.${esc}\\s*=(?!=)`, 'g');
  const brRe = new RegExp(`\\[\\s*(['"\`])${esc}\\1\\s*\\]`);
  const brAssRe = new RegExp(`\\[\\s*(['"\`])${esc}\\1\\s*\\]\\s*=(?!=)`, 'g');
  const destrRe = new RegExp(`\\{[^{}]*?(?<![A-Za-z0-9_$])${esc}(?![A-Za-z0-9_$])[^{}]*?\\}\\s*=(?!=)`, 'g');
  const inRe = new RegExp(`(['"\`])${esc}\\1\\s+in\\b`);
  const litRe = new RegExp(`(?<![A-Za-z0-9_$])${esc}\\s*:`);
  let dotReads = 0; let dotWrites = 0; let brReads = 0; let brWrites = 0; let destrReads = 0; let inReads = 0; let litHits = 0;
  for (const f of files) {
    for (const ln of f.code.split('\n')) {
      if (dotRe.test(ln)) {
        const rhs = ln.replace(dotAssRe, '.ASSIGNED');
        if (dotRe.test(rhs)) dotReads += 1; else dotWrites += 1;
      }
      if (brRe.test(ln)) {
        const rhs = ln.replace(brAssRe, '.ASSIGNED');
        if (brRe.test(rhs)) brReads += 1; else brWrites += 1;
      }
      if (inRe.test(ln)) inReads += 1;
      if (litRe.test(ln)) litHits += 1;
    }
    destrReads += (f.code.match(destrRe) || []).length;
  }
  const reads = dotReads + brReads + destrReads + inReads;
  const writes = dotWrites + brWrites;
  return { reads, writes, litHits, forms: { dotReads, dotWrites, brReads, brWrites, destrReads, inReads } };
};
// 从 core/218 源码两个 schema 块取键（4 格缩进的 `_键:`；注释行不计）
const regKeyList = (() => {
  const src = stripComments(read(path.join(ROOT, STATE_DECL_FILE)));
  const out = [];
  let inBlock = false; let depth = 0;
  for (const line of src.split('\n')) {
    if (/export const (?:ROUND|BATTLE)_STATE_SCHEMA\s*=/.test(line)) { inBlock = true; depth = 0; }
    if (inBlock) {
      for (const ch of line) { if (ch === '{') depth += 1; else if (ch === '}') depth -= 1; }
      const m = line.match(/^\s{4}(_[A-Za-z]\w*)\s*:/);
      if (m) out.push(m[1]);
      if (depth <= 0 && /\}\s*\)?\s*;?\s*$/.test(line)) inBlock = false;
    }
  }
  return [...new Set(out)].sort();
})();
const regKeyKindOf = (x) => (x.reads > 0 ? 'A' : (x.writes > 0 ? 'B' : (x.litHits > 0 ? 'C' : 'D')));
const regKeyItems = [];
const regKeyBaseItems = [];
const regScopeDelta = [];
const regKeyFormTotals = { bracket: 0, destr: 0, in: 0 };
for (const k of regKeyList) {
  const all = regKeyHitsOf(regKeyScanFiles, k);
  const base = regKeyHitsOf(regKeyBaseFiles, k);
  const kind = regKeyKindOf(all);
  regKeyItems.push({ key: k, kind, reads: all.reads, writes: all.writes, litHits: all.litHits, forms: all.forms });
  regKeyBaseItems.push({ key: k, kind: regKeyKindOf(base), reads: base.reads, writes: base.writes, litHits: base.litHits });
  regKeyFormTotals.bracket += all.forms.brReads + all.forms.brWrites;
  regKeyFormTotals.destr += all.forms.destrReads;
  regKeyFormTotals.in += all.forms.inReads;
  if (all.reads !== base.reads || all.writes !== base.writes || all.litHits !== base.litHits) {
    regScopeDelta.push({
      key: k, dr: all.reads - base.reads, dw: all.writes - base.writes, dl: all.litHits - base.litHits,
      baseReads: base.reads, baseWrites: base.writes, flip: kind !== regKeyKindOf(base),
    });
  }
}
const regScopeDeltaReads = regScopeDelta.reduce((s, d) => s + d.dr, 0);
const regScopeDeltaWrites = regScopeDelta.reduce((s, d) => s + d.dw, 0);
const regScopeDeltaLit = regScopeDelta.reduce((s, d) => s + d.dl, 0);
const regScopeFlipCount = regScopeDelta.filter((d) => d.flip).length;
const regBWriteChanges = regKeyItems.filter((x) => x.kind === 'B').map((x) => {
  const b = regKeyBaseItems.find((y) => y.key === x.key);
  return b && b.writes !== x.writes ? `${x.key} 写 ${b.writes}→${x.writes}` : null;
}).filter(Boolean);
const regKindCount = (k) => regKeyItems.filter((x) => x.kind === k).length;

// ---------- 3k. 命中落点面：12 项「本模块零命中」的坐标性质 + 关键词真实落点（第 373 轮新增，观察桶、不进 --enforce） ----------
// 由头（357 §6 挂账三）：「其中 6 项的 module 坐标指向聚合型文件（core/209、fx/ 等），
//   本模块零命中可能只是坐标粒度问题，不一定是覆盖来源错。等白天判断该重定坐标还是该换 scan 词。」
// 本轮按两件可复算事实逐项量（只读数、不判红）：
//   ① 坐标性质：磁盘不存在 ⇒ stale；目录 ⇒ dir；文件且 ≥2 项机制登记到同一文件 ⇒ shared；文件且只登记这一项 ⇒ solo。
//      ★ 「共享文件」由登记表本身可验（同 module 计数），不靠文件名猜；「专属文件」说明零命中不是坐标粒度能解释的。
//   ② 关键词真实落点：该项 scan 词在规则文件代码里的命中文件数与首个落点（file:line），
//      以及在 stat-decl 代码里的首个落点。让读者直接看到「覆盖来自哪个文件」。
const MECH_COORD_KIND_NAME = { stale: '坐标失效', dir: '目录坐标', shared: '共享文件', solo: '专属文件' };
const mechRegCountByModule = new Map();
for (const m of mechanisms) mechRegCountByModule.set(m.module, (mechRegCountByModule.get(m.module) || 0) + 1);
const mechCoordKindOf = (mod) => {
  const p = path.join(ROOT, mod);
  if (!fs.existsSync(p)) return 'stale';
  if (fs.statSync(p).isDirectory()) return 'dir';
  return (mechRegCountByModule.get(mod) || 1) >= 2 ? 'shared' : 'solo';
};
const firstKwLanding = (code, kws) => {
  for (const kw of kws) {
    const i = code.indexOf(kw);
    if (i >= 0) return { kw, line: code.slice(0, i).split('\n').length };
  }
  return null;
};
const ruleLandingsOf = (kws) => {
  const out = [];
  for (const f of ruleFiles) {
    const hit = firstKwLanding(f.code, kws);
    if (hit) out.push({ base: f.base, kw: hit.kw, line: hit.line, at: f.base + ':' + hit.line });
  }
  return out;
};
const hitLandingItems = moduleZeroHit.map((r) => {
  const mr = mechRows.find((x) => x.id === r.id) || { kws: [r.name] };
  const kind = mechCoordKindOf(r.module);
  const ruleLandings = ruleLandingsOf(mr.kws);
  const cHit = firstKwLanding(declCodeText, mr.kws);
  const contractLanding = cHit ? { kw: cHit.kw, line: cHit.line, at: 'stat-decl:' + cHit.line } : null;
  return { id: r.id, name: r.name, module: r.module, kind, ruleLandings, contractLanding };
});
const hitLandingKindCount = (k) => hitLandingItems.filter((x) => x.kind === k).length;

// ---------- 4. 账本 group 静态对账 ----------
const engineDirs = ['core', 'modules', 'infra'].map((d) => path.join(ROOT, d));
const groupNames = new Set();
for (const dir of engineDirs) {
  if (!fs.existsSync(dir)) continue;
  for (const f of listFiles(dir, '.js')) {
    const src = read(f);
    for (const m of src.matchAll(/recordHpAudit\s*\(\s*[^,]+,\s*'([A-Za-z0-9_]+)'/g)) groupNames.add(m[1]);
    for (const m of src.matchAll(/group:\s*'([A-Za-z0-9_]+)'/g)) groupNames.add(m[1]);
  }
}
// 第 354 轮 · 第 353 轮挂账「先去量 GROUP_WHITELIST 是不是按名字豁免的老病」的实测答案：
//   ★ 是。本名单自称「结构性排除项：引擎有记账、但按设计不设单条契约」，但它是一张**裸名字表** ——
//     既不校验该 group 是否真的「按设计不设契约」（没有理由字段，也没有任何结构条件），
//     也不校验名单里的条目是否还有效。实测 15 个无契约 group，白名单只收 2 个、剩下 13 个照旧报；
//     而那 13 个里 12 个是同一写法（addMod 施加永久/回合属性修正，数值由 stat-decl 的 ATK/DEF/maxHp
//     键间接覆盖），与白名单里 2 个（同属 addMod 施加类）**结构上并无分别** —— 这正是「按名字挑」：
//     挑中的不报、挑不中的报，报告让读者以为后 13 条是真缺口，前 2 条不是，实际两类一模一样。
//   ★ 本轮改法（只补形态，不动判据口径）：把「裸名字豁免」换成「结构豁免 + 名字必须仍在实测名单里」。
//     · 结构豁免只认一种、且写死成一条可验的条件：该 group 在引擎里**只**以 addMod/addBuff 的 options.group
//       形式出现（即「属性修正的记账标签」），且**不**被 recordHpAudit 的 group 通道使用（那条通道是
//       血量/死亡审计，属数值契约的正面对象，不许豁免）。
//     · 名字表降级为「豁免理由登记册」：登记归登记，但不再凭名字豁免；名字已不在实测名单里 ⇒ 报「腐烂条目」
//       （棘轮：登记册只许收缩，不许留着骗人）。
//     · 净效果是**收紧**：随 addMod 标签出现的 group 不再因「有人登记过」而被静默放过，而是被要求说明
//       它是 addMod 标签（可判），或补契约；原先 2 个被豁免、13 个被报的分裂口径，收成同一把尺子。
const _addModTagGroups = new Set();
const _hpAuditGroups = new Set();
for (const dir of engineDirs) {
  if (!fs.existsSync(dir)) continue;
  for (const f of listFiles(dir, '.js')) {
    const src = read(f);
    for (const m of src.matchAll(/recordHpAudit\s*\(\s*[^,]+,\s*'([A-Za-z0-9_]+)'/g)) _hpAuditGroups.add(m[1]);
    for (const m of src.matchAll(/(?:addMod|addBuff)\s*\(\s*[^,]+,\s*[^,]+,\s*\{[^}]*?\bgroup:\s*'([A-Za-z0-9_]+)'/gs)) {
      _addModTagGroups.add(m[1]);
    }
  }
}
// 结构豁免：只作 addMod/addBuff 标签用、且不走 recordHpAudit 通道 —— 两者同时成立才豁免
const isStructuralTagGroup = (g) => _addModTagGroups.has(g) && !_hpAuditGroups.has(g);
const staleWhitelistEntries = [...GROUP_WHITELIST].filter((g) => !groupNames.has(g)).sort();
const uncoveredGroups = [...groupNames]
  .filter((g) => !statDeclText.includes(`'${g}'`) && !isStructuralTagGroup(g))
  .sort();
const structurallyExemptGroups = [...groupNames]
  .filter((g) => !statDeclText.includes(`'${g}'`) && isStructuralTagGroup(g))
  .sort();

// ---------- 5. 输出 ----------
const line = (s = '') => console.log(s);
line('=== 体检覆盖总账 V1.13.0 ===');
line(`规则 ${rules.length} 条 / 契约 ${contractIds.length} 条 / 机制 ${mechanisms.length} 项 / 引擎记账 group ${groupNames.size} 个`);
const legacyCount = rules.filter((r) => r.num < CLAIM_FROM).length;
const claimed = rules.filter((r) => r.num >= CLAIM_FROM).map((r) => r.num).sort((a, b) => a - b);
const allSlots = domains.flatMap((d) => allSegs(d).flatMap((s) => Array.from({ length: s[1] - s[0] + 1 }, (_, i) => s[0] + i)));
const nextFree = allSlots.find((n) => !claimed.includes(n)) ?? Math.max(CLAIM_FROM - 1, ...claimed) + 1;
line(`  其中 ${legacyRange[0]}–${CLAIM_FROM - 1} 遗留占用 ${legacyCount} 条（认领表 ${legacyClaim.size} 个）；${CLAIM_FROM} 起已认领 ${claimed.length} 条${claimed.length ? '（' + claimed.join(',') + '）' : ''}；下一个空闲号 ${nextFree}`);
line('');
line('【号段表】历史混合区 123–228 冻结（不再插入新文件）；新文件一律从 229 起按域连续分配');
for (const d of domains) {
  const legacy = rules.filter((r) => (legacyClaim.get(r.num) || {}).dom === d.id).map((r) => r.num).sort((a, b) => a - b);
  const segs = allSegs(d);
  const used = rules.filter((r) => ruleDomains[r.base] === d.id && segs.some((s) => r.num >= s[0] && r.num <= s[1])).length;
  const total = segs.reduce((acc, s) => acc + s[1] - s[0] + 1, 0);
  line(`  ${d.id} 历史认领 ${legacy.length} 条${legacy.length ? '：' + legacy.join(',') : ''}`);
  line(`     新段 ${segs.map((s) => `${s[0]}–${s[1]}`).join(' / ')}  已占 ${used}  剩余 ${total - used}`);
}
line('');
line('【机制覆盖缺口】（第 356 轮起按「代码命中」判定，注释里的提及不计）');
const none = mechRows.filter((r) => r.status === 'none');
const partial = mechRows.filter((r) => r.status === 'partial');
const full = mechRows.filter((r) => r.status === 'full');
line(`  口径：full ${full.length} / partial ${partial.length} / none ${none.length}（共 ${mechRows.length} 项）`);
const fullRaw = mechRows.filter((r) => r.statusRaw === 'full');
line(`  同树旧口径对照（含注释）：full ${fullRaw.length} / partial ${mechRows.filter((r) => r.statusRaw === 'partial').length} / none ${mechRows.filter((r) => r.statusRaw === 'none').length}` +
     ` ⇒ 差 ${fullRaw.length - full.length} 项原先是「注释撑起来的覆盖」`);
line(`  完全无判据（${none.length}）：` + (none.length ? none.map((r) => `${r.name}(${r.domain})`).join('、') : '无'));
line(`  只有一侧（${partial.length}）：` + (partial.length ? partial.map((r) => `${r.name}(${r.domain}·${r.ruleHit ? '仅规则' : '仅契约'})`).join('、') : '无'));
line(`  仅注释命中（${commentOnlyMechs.length}）：` +
     (commentOnlyMechs.length ? commentOnlyMechs.map((r) => `${r.name}(${r.domain}·${r.commentOnly.rule ? '规则' : ''}${r.commentOnly.rule && r.commentOnly.contract ? '+' : ''}${r.commentOnly.contract ? '契约' : ''})`).join('、') : '无'));
line(`  单关键词孤证（多词机制只命中一个词，不作判红；同义词设计保留）：规则侧 ${singleKwMechs.length} 项 / 契约侧 ${singleKwContract.length} 项` +
     `${singleKwMechs.length ? '〔规则：' + singleKwMechs.map((r) => `${r.name}·${r.kws.filter((w) => ruleCodeText.includes(w)).join('+')}`).join('、') + '〕' : ''}` +
     `${singleKwContract.length ? '〔契约：' + singleKwContract.map((r) => `${r.name}·${r.kws.filter((w) => declCodeText.includes(w)).join('+')}`).join('、') + '〕' : ''}`);
line(`  共享识别词（第 357 轮新增，观察桶；一个证据同时撑多项机制）：${sharedKwGroups.length} 组` +
     (sharedKwGroups.length ? sharedKwGroups.map((g) => `${g.word}→${g.names.join('/')}`).join('、') : ''));
line(`  其中「借来的覆盖」（本名在规则文件里 0 命中 + 有共用词 + 该项为 full ⇒ 规则侧全靠共用词撑）：` +
     (borrowedCoverage.length ? borrowedCoverage.map((r) => `${r.name}(${r.domain}·共用 ${r.shared.join('+')})`).join('、') : '无'));
line(`  本名占比偏低（有共用词、本名 > 0 但不足规则侧命中的 1/4，观察项、不判红）：` +
     (thinOwnShare.length ? thinOwnShare.map((r) => `${r.name}(${r.ownRuleHit}/${r.ruleHit}=${r.ownShare.toFixed(2)}·共用 ${r.shared.join('+')})`).join('、') : '无'));
line(`  无独家识别词（本机制词表全被别的机制共用，观察项）：` +
     (mechKwReport.filter((r) => r.shared.length > 0 && r.exclusive.length === 0).map((r) => r.name).join('、') || '无'));
line(`  命中落点（第 357 轮新增，观察桶；坐标有效但本模块代码零命中 = 覆盖不来自登记源文件）：${moduleZeroHit.length} 项` +
     (moduleZeroHit.length ? '：' + moduleZeroHit.map((r) => `${r.name}(${r.ruleHit ? '规则' : ''}${r.contractHit ? (r.ruleHit ? '·契约' : '契约') : ''})`).join('、') : ''));
line(`  命中落点面复核（第 373 轮新增，观察桶；对 357 的 12 项「本模块零命中」逐项量坐标性质与关键词真实落点，回应 357 §6 挂账三「6 项坐标指向聚合型文件」）：` +
     `坐标失效 ${hitLandingKindCount('stale')} · 目录 ${hitLandingKindCount('dir')} · 共享文件 ${hitLandingKindCount('shared')} · 专属文件 ${hitLandingKindCount('solo')}` +
     (hitLandingItems.length ? '：' + hitLandingItems.map((x) => `${x.name}[${MECH_COORD_KIND_NAME[x.kind]}·规则 ${x.ruleLandings.length} 文件${x.ruleLandings.length ? '@' + x.ruleLandings[0].at : ''}/契约${x.contractLanding ? '@' + x.contractLanding.at : ' 0'}]`).join('、') : ''));
line(`  同源共享状态（第 358 轮新增，观察桶；两项及以上机制的 module 文件写同一个 state 键 ⇒ 一个状态面撑两项）：${sharedStateGroups.length} 组` +
     (sharedStateGroups.length ? '：' + sharedStateGroups.slice(0, 12).map((g) => `${g.key}→${g.names.join('/')}`).join('、') +
       (sharedStateGroups.length > 12 ? ` 等 ${sharedStateGroups.length} 组` : '') : ''));
line(`  表面命中（第 358 轮新增，观察桶；本模块只读了 value 字段、断言语境里一次没出现 ⇒ 覆盖率是「提到了值」，不是「判到了值」）：${surfaceHits.length} 项` +
     (surfaceHits.length ? '：' + surfaceHits.map((r) => `${r.name}(${r.module}·读 ${r.readFields.join('/')})`).join('、') : ''));
line(`  无出口状态键（第 359 轮新增，观察桶；带数值载荷的 state._键，既无以它为 group 的 recordHpAudit、无 stateKey 声明、规则/契约里也没点名它 ⇒ 两条断言链都读不到）：${deadStateKeys.length} 项` +
     (deadStateKeys.length ? '：' + deadStateKeys.map((r) => `${r.name}(${r.module.split('/').pop()}·${r.orphan.map((o) => o.k + '[' + o.f.join('/') + ']').join('/')} · ${r.orphan.length}/${r.total})`).join('、') : ''));
line(`  无出口键消费点分档（第 360 轮新增，观察桶；「无出口」= 没结算成 fact，不等于没人读 —— 按最高一层读点分档）：${consumerTiers.length} 项` +
     ` · L1 真盲区 ${consumerTiers.filter((x) => x.tier === 'L1').length} · L2 引擎旁路 ${consumerTiers.filter((x) => x.tier === 'L2').length}` +
     ` · L3 模块侧 ${consumerTiers.filter((x) => x.tier === 'L3' || x.tier === 'L3S' || x.tier === 'L3U').length}` +
     (consumerTiers.length ? '：' + consumerTiers.map((x) => `${x.name}·${x.key}[${x.tier}${tierName[x.tier]} @${x.spot}]`).join('、') : ''));
line(`  §3f 消费点补充面复核（第 371 轮新增，观察桶；用同一把尺 lineReadsKey 扫 player/fx/tools 三目录，看 360 无出口键与 368 W4 组有没有漏读点）：` +
     `新增命中 ${extraConsumerHits.length} 键` + (extraConsumerHits.length
       ? '：' + extraConsumerHits.map((x) => `${x.key}[${x.where} @${x.hits.map((h) => h.at + '×' + h.n).join('+')}]`).join('、')
       : '（无）'));
line(`  §3e 断链旁证点名补充面复核（第 372 轮新增，观察桶；§3e 的无出口判定只查规则文件与 stat-decl 有没有点名，不扫引擎八目录 —— 本轮用同一把尺查 player/fx/tools 三目录有没有点名这 4 个无出口键）：` +
     `新增点名 ${extraOrphanNamed.length} 键` + (extraOrphanNamed.length
       ? '：' + extraOrphanNamed.map((x) => `${x.key}[${x.where} @${x.hits.map((h) => h.rel + '×' + h.n).join('+')}]`).join('、')
       : '（无）'));
line(`  同源共享状态·写读角色（第 361 轮新增，观察桶；★ 第一列：谁写谁读 —— 单写多读才配「一个状态面撑两项机制」，各写各读只是键名撞车）：` +
     `单写多读 ${wtCount('W1')} · 各写各读 ${wtCount('W2')} · 单写同文件读 ${wtCount('W3')} · 无写点 ${wtCount('W4')}` +
     (wtOf.length ? '：' + wtOf.map((g) => `${g.key}[${g.wt}${WT[g.wt]}·写 ${g.writers.map((p) => p.module.split('/').pop().replace(/-elite.*$/, '')).join('+') || '—'} / 别家只读 ${g.readers.length}]`).join('、') : ''));
line(`  同源共享状态·实例分档（第 361 轮新增，观察桶；第二列：写入点接收者是不是同一个实例 —— 「同一实例」与否各说各的）：` +
     `S1 同一实例 ${countByTier(wtOf, 'S1')} · S2 各自实例 ${countByTier(wtOf, 'S2')} · S3 第三方承载 ${countByTier(wtOf, 'S3')} · S0 判不了 ${countByTier(wtOf, 'S0')}` +
     (wtOf.length ? '：' + wtOf.filter((g) => g.tier !== 'S0').map((g) => `${g.key}[${g.tier}${SHARED_TIER_NAME[g.tier]}·${g.why}]`).join('、') +
       (countByTier(wtOf, 'S0') ? `；判不了 ${countByTier(wtOf, 'S0')} 组：` + wtOf.filter((g) => g.tier === 'S0').map((g) => `${g.key}(${g.why})`).join('、') : '') : ''));
line(`  同源同值（第 358 轮新增，观察桶；module 里同字面量既在断言行又挂该项名/词 ⇒ 唯一可算同源同值的形态）：${sameValueItems.length} 项` +
     (sameValueItems.length ? '：' + sameValueItems.map((r) => `${r.name}(${r.words.join('+')}·${r.values.slice(0, 4).join(',')})`).join('、') : ''));
line(`  写点字面量清单（第 367 轮新增，观察桶；W3 单写同文件读 15 组逐组拆：同键写点数 / 写点右侧文本去重 —— 回应 358 §7③「同文件同键两条写入字面量相同」的候选）：` +
     `单写 ${w3KindCount('single')} · 多写同字面量 ${w3KindCount('multi-same')} · 多写异字面量 ${w3KindCount('multi-diff')}` +
     (w3LiteralItems.length ? '：' + w3LiteralItems.map((x) => `${x.key}[${x.kind}·写 ${x.writes} / 各异 ${x.uniq}${x.rhss.length ? ' ' + x.rhss.slice(0, 3).join('|').replace(/\s+/g, ' ').slice(0, 60) : ''}]`).join('、') : ''));
line(`  W4 组内零读 3 组逐组拆（第 368 轮新增，观察桶；★ 361 旧称「无写点」实为「单写但组内零读」，3 组都有写点；用 §3f 同一把尺找组外读点）：` +
     `全仓零读 ${w4KindCount('write-only')} · 组外有读 ${w4ExtCount}（核心 ${w4KindCount('ext-core')} / 组外模块 ${w4KindCount('ext-module')} / 界面 ${w4KindCount('ext-ui')}）` +
     (w4ReaderItems.length ? '：' + w4ReaderItems.map((x) => `${x.key}[${x.kind}${W4_READ_KIND_NAME[x.kind]}·写 ${x.writes} / 组内读 ${x.selfReads} / 组外读 ${x.extReads}${x.external.length ? ' @' + x.external.map((e) => e.at).join('+') : ''}]`).join('、') : ''));
line(`  登记表 154 键读/写分档（第 369 轮新增，第 370 轮补扫描面与访问形态，观察桶；core/218 两个 schema 全部登记键逐键量 读点 / 写点 / 字面量出现，读点含点式/方括号/解构/in 四形态，回应 368 §6「_spiderTriggeredThisRound 零读候选」）：` +
     `A 有读 ${regKindCount('A')} · B 仅写 ${regKindCount('B')} · C 仅字面量 ${regKindCount('C')} · D 零出现 ${regKindCount('D')}` +
     (regKeyItems.length ? '：' + regKeyItems.filter((x) => x.kind !== 'A').map((x) => `${x.key}[${x.kind}${REGKEYS_READ_TIER_NAME[x.kind]}·读 ${x.reads} / 写 ${x.writes} / 字面量 ${x.litHits}]`).join('、') : ''));
line(`  登记表扫描面与访问形态复核（第 370 轮新增，观察桶；369 版 §3j 标称「全仓」实只扫 core/modules/render/ui/infra 五目录，本轮补 player/fx/tools 三目录并把访问形态由仅点式补到 点式/方括号/解构/in）：` +
     `新增命中 ${regScopeDelta.length} 键（读 +${regScopeDeltaReads} / 写 +${regScopeDeltaWrites} / 字面量 +${regScopeDeltaLit}）` +
     ` · 档位变化 ${regScopeFlipCount} 键 · 四档 A 有读 ${regKindCount('A')} · B 仅写 ${regKindCount('B')} · C 仅字面量 ${regKindCount('C')} · D 零出现 ${regKindCount('D')}` +
     ` · 新形态命中 方括号 ${regKeyFormTotals.bracket} / 解构 ${regKeyFormTotals.destr} / in ${regKeyFormTotals.in}` +
     ` · B 档写数变化：${regBWriteChanges.length ? regBWriteChanges.join('、') : '无'}`);
line('');
line('【机制坐标】');
line(`  坐标失效（module 指向磁盘上不存在的文件/目录，第 356 轮新增校验）：${staleCoords.length} 条` +
     `${staleCoords.length ? '：' + staleCoords.map((r) => `${r.id}→${r.module}`).join('、') : ''}`);
line(`  其中存量基线 ${staleCoords.filter((r) => r.coordBaseline).length} 条（只报告、等白天重定坐标）· 基线外新增 ${newStaleCoords.length} 条` +
     `${newStaleCoords.length ? '：' + newStaleCoords.map((r) => `${r.id}→${r.module}`).join('、') : ''}`);
line(`  基线可收缩（已修好但仍挂在基线里，须删登记）：${shrunkCoords.length ? shrunkCoords.map((r) => r.id).join('、') : '无'}`);
line('');
line('【账本 group 无契约】');
line(`  无契约 group 共 ${groupNames.size} 个，其中结构性豁免 ${structurallyExemptGroups.length} 个` +
     `（只作 addMod/addBuff 标签且不走 recordHpAudit 通道）`);
line(`  豁免：${structurallyExemptGroups.length ? structurallyExemptGroups.join('、') : '无'}`);
line(`  仍缺契约：${uncoveredGroups.length ? uncoveredGroups.join('、') : '无'}`);
line(`  登记册已过期（名字在 GROUP_WHITELIST 里但引擎已无此 group，须删登记）：` +
     `${staleWhitelistEntries.length ? staleWhitelistEntries.join('、') : '无'}`);
line('');
line('【登记异常】');
line(`  规则：${ruleIssues.length ? ruleIssues.join('；') : '无'}`);
line(`  契约：${contractIssues.length ? contractIssues.join('；') : '无'}`);
line(`  历史号认领表：认领 ${legacyClaim.size} 个（窗口 ${legacyRange[0]}–${legacyRange[1]}）· 过期 ${legacyStale.length} 个 · 认领表异常 ${legacyLedgerIssues.length} 条` +
     `${legacyIssues.length ? '：' + legacyIssues.join('；') : ''}`);
line('');

if (ENFORCE && (none.length || uncoveredGroups.length || ruleIssues.length || contractIssues.length)) {
  line('判定：不服从（存在缺口或登记异常）');
  process.exit(1);
}
line('判定：报告模式，恒退 0（加 --enforce 才按缺口退 1）');
