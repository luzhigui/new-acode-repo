// V6.2.34 | 2026-12-29 看板 #508：补登阶段契约与事实切片公共探针（tests/_lib/stage-fact-slice-probe.mjs + 9186 规则 + 自检）
// V6.2.31 | 2026-12-28 看板 #489：补登 tests/gate-external-command-census.mjs（gateSet 外部命令依赖只读普查，未挂 run-all）
// V6.2.30 | 2026-12-28 线C 加一退一：移出已归档 tests/_archive/ 的 source-anchor-census.mjs / health-rule-type-census.mjs 两条打包路径。
// V6.2.28 | 2026-12-28 看板 #485：补登 tests/witness-freshness-audit.mjs（过期证人/恒真下界断言家族普查，只读观察、未挂 run-all）
// V6.2.27 | 2026-12-28 Bug 证据链/回归守门配套：补登 tests/bug-evidence-selftest.mjs + tests/bug-targeted-replay.mjs（均已挂 run-all OBSERVES+hard）。
// V6.2.26 | 2026-12-28 看板 #479：补登 tests/fact-contract-behavior-probe.mjs（#451 fact 契约声明→产出→消费最小行为探针，HEAD 干净底补登、不掺并行 WIP）
// V6.2.24 | 2026-12-28 线C 一次性审计归档：移出 5 件已迁 tests/_archive/ 的探针路径（xinhun-death-targeted-case / spider-dead-target-case / phantom-confuse-brother-case / xiaozhao-horse-carry-case / claw-hit-shield-split），打包清单不再登记归档文件。
// V6.2.23 | 2026-12-27 看板 #470：补登 tests/health-tier-budget.mjs（体检三层分层预算只读报表，已挂 run-all OBSERVES+hard）+ 自动补全 6 项 HEAD 已存在的漏登件
// V6.2.22 | 2026-12-26 看板 #462：补登 tests/health-rule-anchor-census.mjs（health-rules 静态锚点只读普查，已挂 run-all OBSERVES+hard）
// V6.2.20 | 2026-12-26 看板 #457：补登 tests/coverage-semantics-behavior-probe.mjs（覆盖率/触发率语义行为探针，已挂 run-all OBSERVES+hard）
// V6.2.19 | 2026-12-26 看板 #452：补登 tests/_lib/rule-module-table.js（9004static-scan 与 registration-check 双端同源 RULE_MODULES 表解析公共件，漏登则包内 9004 加载断裂）
// V6.2.18 | 2026-12-26 看板 #449：补登 tests/health-red-attribution.mjs（红项归因分类器 --selftest，已挂 run-all OBSERVES+hard）
// V6.2.16 | 2026-12-25 看板 #444：补登 tests/source-anchor-census.mjs、tests/health-rule-type-census.mjs（均只读普查，已挂 run-all OBSERVES+hard）
// V6.2.15 | 2026-12-25 看板 #428：主代码编号重复收口，同步打包清单 257-attack-select-target / 258-attack-hit / 259-attack-group
// V6.2.14 | 2026-12-25 看板 #417：补登 tests/registry-audit.mjs（注册面 6 条硬判据自测，已挂 run-all OBSERVES+hard）
// V6.2.10 | 2026-12-25 看板 #399：补登 tests/snapshot-readout-census.mjs（#211 写死读数断言普查仪，已挂 run-all OBSERVES+hard）
// V6.2.9 | 2026-12-25 看板 #396：补登 tests/undef-import-audit.mjs（漏 import + 模块级 `_` 局部量漏传静态审计，已挂 run-all OBSERVES+hard / CI / pre-commit）
// V6.2.8 | 2026-12-25 主代码结构优化五：补登 core/240~242、render/428（core/201 文案解析 / core/217 契约与实现 / render/416 翻译器拆分）
// V6.2.6 | 2026-12-25 #391：补登 tests/_registry/orphan-red-triage.json（orphan-selftest-sweep V1.8.0 只读归因覆盖层唯一真相，漏登则包内归因层降级为「全未定性」）
// V6.2.5 | 2026-12-24 主代码结构优化三：补登 content/005、core/233/234、render/422~427；115 元数据表外置、218/209/420 分片
// V6.2.2 | 2026-12-24 看板 #380：打包清单补登 tests/_lib/health-scan-dirs.mjs（主代码 7 目录清单唯一来源，9 个扫描脚本 import 它，含浏览器双用 9004static-scan.js）
// V6.2.1 | 2026-12-23 #375：打包清单补登 tests/_lib/health-rule-helpers.mjs（health-rules 10 组逐字重复局部函数收口后的唯一来源，30 条规则 import 它，漏登则包内规则加载断裂）
// V6.2.0 | 2026-12-23 架构行动：T0 真源统一（8007 ENGINE_HIGH_FREQ ↔ 8008 t0，补回 core/227）、补登 354~357 拆分模块与 pack-t0-sync-check 守门
// V6.1.10 | 2026-12-23 #369/#377/#376/#378：打包清单合并补登 ① tests/lex-clean-equiv-case.mjs（#369 两份并存公共 clean 口径对拍取证脚本）
//   ② tests/_lib/js-lex-mask.mjs（#377：4 个已登记消费方 import 它，漏登则包内 ERR_MODULE_NOT_FOUND）
//   ③ 自动补全 18 项传递依赖漏登（#377 新增的「相对 import 传递闭包」期望集抓出：core/224-226、tests/_lib 9 件、
//   health-rules/_mech-handler-bundle、tests/lib 2 件、tools 2 件 —— 逐项核过：磁盘存在 + 被已登记文件 import）
//   ④ tests/lex-census-guard.mjs（#376 词法 census 归零守门）⑤ tests/fact-triage-b2-386-case.mjs（#378 夜间386轮 B2 复核口径 case）。
// V6.1.8 | 2026-12-23 #374：打包清单补登 tests/lex-import-closure-guard.mjs（9004 浏览器双用静态 import 闭包防退守门）。
// V6.1.2 | 2026-12-23 #367/#372：打包清单补登 tests/_lib/js-lex-core.js（零 node 依赖的公共词法内核，9004static-scan.js V1.9.6 同源 import，漏登则包内 9004 加载断裂）。
// V6.1.1 | 2026-12-22 #334：打包清单补登 dead-field-constprop-selftest.mjs（死字段 triage 静态常量传播新算法与离线自检）。
// V6.1.0 | 2026-12-21 #265：打包清单补登 9185-hp-loss-settlement-consistency.js + hp-loss-settlement-selftest.mjs（伤害结算 hpLossApplied 对账）。
// V6.0.99 | 2026-12-21 #254：打包清单补登 9184-heal-settlement-hp-consistency.js + heal-settlement-hp-selftest.mjs（治疗吸血结算 HP 对账）。
// V6.0.98 | 2026-12-21 #256：打包清单补登 9183-same-round-duplicate-pass.js（普通单位同回合重复 PASS 检测）。
// V6.0.97 | 2026-12-21 #251：打包清单补登 9182-hex-active-damage-heal.js + hex-active-heal-dmg-selftest.mjs（圣火令主动数值与斩杀落账）。
// V6.0.96 | 2026-12-21 #250：打包清单补登 health-meta-reconcile.mjs（元数据四方逐文件对账脚本）。
// V6.0.95 | 2026-12-21 #247：打包清单补登 9181-summon-action-rights.js（召唤物行动权与名册一致性）。
// V6.0.94 | 2026-12-21 #245：打包清单补登 9180-drop-ledger-consistency.js（掉落账本单调自洽）。
// V6.0.83 | 2026-12-14 第362轮自动补全 2 项 run-all 引用但漏登的 tests 顶层脚本（360/361 观察桶分档自证）
// V6.0.92 | 2026-12-17 分组名改语义化（旧名「高频/中频」看不出该不该发）：
//           引擎·高频 → 引擎核心（必发）｜引擎·中频 → 引擎扩展（角色渲染）｜UI → UI 与特效
//           三个低频组加「（不随包）」后缀；GROUP_PROMPTS 同步换 key，并补上原先缺失的
//           「引擎核心」「引擎扩展」提示词（旧 key 与 displayName 对不上，一直取到空）。
// V6.0.78 | 2026-12-02 参数实验台 820-param-lab.html 下线（人工入口并入 831 消融实验室）；
//   清单删 820 一条，822 核心 / 821 CLI / 823 worker / 824 说明表全部保留（AI 调参 + 835 参数扫描仍在用）。
// V6.0.76 | 2026-11-30 引擎组按调用频率拆分：「引擎·高频」= T0 常驻包 43 个（exact），
//           「引擎·中频」= 其余 modules/render/content。点「高频 → 全选组」即得 T0 包，无需额外按钮。
// V6.0.75 | 2026-11-16 低频再分一层 + 发包只发高频：
//           ① 新增 PLAYER_LOW_FREQ（513 导出/510 渲染器/511 战报/502 buff 面板/501 文案/505 关卡动作/507 入口）；
//           ② ENGINE_LOW_FREQ 追加 render/403、416、407（纯呈现/翻译），UI_LOW_FREQ 追加 ui/705、709（弹窗/控件壳）；
//           ③ 三个低频组加 packSkip: true —— 复制器照常显示可手动勾选，AI 复制包自动跳过（只发地基）。
// V6.0.74 | 2026-11-14 按用途瘦身复制包：移出 10 个「本机 node 脚本」——网页端和网页 AI 都用不到，
//           只留页面件（820~824 页面/核心/worker、834-idea-lab + 词条池、835 等照旧）。
//           移出清单：818-import-export-check / 819-auto-tuner / 821-param-lab / 834-fetch-pool /
//           build-versioned-site / check-manifest / probe-lioness / probe-lioness2 / probe-pang-balance / probe-yangxiao-jump。
//           文件仍在磁盘，需要时再登记回来即可。
// V6.0.73 | 2026-11-14 补登 850 关卡精英评分页签与 847~849 三件（模板名单 + 两个页签前端），
//           以及 check-manifest --strict 报出的 ui/723、ui/724 两个主代码文件。
//           漏登后果：包内页签 404 / fetch 模板名单失败 / AI 读到 0 字符。
// V6.0.72 | 2026-11-12 合流 D13 二轮：补登 317/318 规则与 3 个定向用例
// V6.0.71 | 2026-11-12 合流补登 4 条运行时规则（295/296/315/316），打包清单漏登 4→0。
// V6.0.70 | 2026-11-12 合流 D12/D13：补登定向用例与扫描器
// V6.0.69 | 2026-11-12 补登静态体检解耦两件：tests/9180static-entry.js（浏览器页运行时要动态
//           import，漏登则手机上点静态体检 404）、tests/static-entry-guard.mjs（已挂 run-all
//           OBSERVES）。包内容不变，仅补登。
// V6.0.68 | 2026-11-12 工作区清理（零引用大件归档，包内容不变）：
//           ① ARCHIVE_FILES 追加 archive/141voice-commentary-demo.html（830 KB）与
//              archive/142voice-audition.html（1.5 MB）——原在 tests/，全库零引用、不在打包清单；
//              语音工具本体 tools/836、837 仍在用，搬走的只是演示/试听页；
//           ② archive/lab-stage3.md、lab-stage3-patched.md（原 tools/output/ 的 2026-09-28 旧报告）
//              有意**不登记**，理由见 ARCHIVE_FILES 处注释；
//           ③ tools/output/lineups-stage3.json **未动** —— 它是 821-param-lab 的默认输入。
// V6.0.67 | 2026-11-11 主代码「📊 走势分析」下线、分析代码搬进工具箱：
//           ① 清单删 player/514-battle-log-analyze.js（文件已删，改由 tools/8040-battle-log-analyze.js 承接，
//              845 按老板要求归 ARCHIVE_FILES「📦 存档」组，不随主代码包/工具包发出）；
//           ② 删 tools/839-reflect-eval.html（「🛡️ 弱精英测评」已并入 802「🐦 弱精英评测」页签 = 846）。
// V6.0.76 | 2026-11-29 补登 340~345（弟子/空智/三渡/抢盾/空闻班淑娴/明教三连）与 infra/113：
//   三渡独立成第8关后主代码新增 6 个模块文件，清单漏登会让文件复制器与 AI 复制包整段发不出去。
// V6.0.77 | 2026-11-29 清僵尸条目：删 ui/8001-rewind-panel.js、ui/8002-rewind-core.js 与 archive/ 四条
//   （archive 目录已不在仓库，git ls-files archive 为空；726/727 仓库与磁盘均无）→ 清单 478 → 472 条。
// V6.0.79 | 2026-12-07 自动补全 3 项 run-all 引用但漏登的 tests 顶层脚本
// V6.0.80 | 2026-12-12 自动补全 1 项 run-all 引用但漏登的 tests 顶层脚本
// V6.0.81 | 2026-12-13 自动补全 3 项 run-all 引用但漏登的 tests 顶层脚本
// V6.0.82 | 2026-12-13 第361轮自动补全 snapshot-doc-followup-361-case.mjs（观测值文案跟随自证）
// V6.0.84 | 2026-12-14 自动补全 1 项 run-all 引用但漏登的 tests 顶层脚本
// V6.0.85 | 2026-12-14 自动补全 1 项 run-all 引用但漏登的 tests 顶层脚本
// V6.0.86 | 2026-12-15 自动补全 1 项 run-all 引用但漏登的 tests 顶层脚本
// V6.0.87 | 2026-12-15 自动补全 1 项 run-all 引用但漏登的 tests 顶层脚本
// V6.0.88 | 2026-12-16 自动补全 8 项 run-all 引用但漏登的 tests 顶层脚本
// V6.0.89 | 2026-12-16 自动补全 4 项 run-all 引用但漏登的 tests 顶层脚本
// V6.0.90 | 2026-12-16 自动补全 1 项 run-all 引用但漏登的 tests 顶层脚本
// V6.0.91 | 2026-12-16 自动补全 2 项 run-all 引用但漏登的 tests 顶层脚本
// V6.0.93 | 2026-12-19 自动补全 1 项 run-all 引用但漏登的 tests 顶层脚本
// V6.1.3 | 2026-12-23 自动补全 1 项 run-all 引用但漏登的 tests 顶层脚本
// V6.1.4 | 2026-12-23 modules/331 拆分为 349/350/351/352，打包清单补登 4 个新模块（少登则包内 331 入口 import 断裂）
// V6.1.5 | 2026-12-23 351 再拆出 353-team-hex-summons.js，打包清单补登 353
// V6.1.6 | 2026-12-23 #374：打包清单补登 tests/lex-import-closure-guard.mjs（9004 浏览器双用静态 import 闭包防退守门）
// V6.1.7 | 2026-12-23 core/210 拆出 core/227-battle-round-prep.js + 新增 tests/doc-ref-guard.mjs，打包清单补登
// V6.1.9 | 2026-12-23 #376：打包清单补登 tests/lex-census-guard.mjs（词法 census 归零守门）
// V6.1.9 | 2026-12-23 #377：自动补全 18 项传递依赖漏登（相对 import 闭包期望集抓出；逐项核过磁盘存在 + 被已登记文件 import）
// V6.2.1 | 2026-12-23 #375：打包清单补登 tests/_lib/health-rule-helpers.mjs（health-rules 10 组逐字重复局部函数收口唯一来源）
// V6.2.2 | 2026-12-24 #380：打包清单补登 tests/_lib/health-scan-dirs.mjs（主代码 7 目录清单唯一来源，9 个扫描脚本 import 它）
// V6.2.12 | 2026-12-25 自动补全 7 项 run-all 引用但漏登的 tests 顶层脚本
// V6.2.13 | 2026-12-25 自动补全 1 项 run-all 引用但漏登的 tests 顶层脚本
// V6.2.17 | 2026-12-25 自动补全 1 项 run-all 引用但漏登的 tests 顶层脚本
// V6.2.21 | 2026-12-26 自动补全 2 项 run-all 引用但漏登的 tests 顶层脚本
// V6.2.25 | 2026-12-28 自动补全 2 项 run-all 引用但漏登的 tests 顶层脚本
// V6.2.29 | 2026-12-28 自动补全 2 项 run-all 引用但漏登的 tests 顶层脚本
import { REGISTER_MODULES } from '../modules/300-reg-module-list.js';
// V6.2.32 | 2026-12-28 合并：保留 Q2 从 300 派生 modules 清单 + 远端 V6.2.31 打包清单更新
// V6.2.33 | 2026-12-29 自动补全 2 项 run-all 引用但漏登的 tests 顶层脚本
// V6.2.35 | 2027-01-01 T-UI-1：打包清单补登 fx/626 拆分出的 627/628/629 三个新文件
// V6.2.36 | 2027-01-01 自动补全 1 项 run-all 引用但漏登的 tests 顶层脚本
export const VER = 'tools/8007-ai-pack-config.js V6.2.36';

// AI 复制包踢除清单（8005-toolkit.js 的 FILES 过滤会无条件跳过这里的文件）
// 2026-09-04 用户决定不再精简：特效/音效/错误面板/入口页全部随包发送。
// 2026-09-16 73/74 两版备选CG 已从仓库删净（无引用），排除表清空。
// 2026-10-31 用户拍板：新手引导 / 开场CG / 角色名片（图鉴）/ 海克斯手选弹窗属纯演出层，
//   网页端改战斗逻辑用不上 → 剔出复制包（共省约 42 KB）。游戏运行不受影响（只影响发包）。
//   ⚠️ 这些文件被主控 import（ui/702/703/704/705/706/716/717、render/414），包内会出现「import 指向缺失文件」，
//   属预期而非 bug；AI_INTERFACE_NOTE 与 103 的索引/路径清单都从本集合自动生成说明，改这里不用改文案。
// ❌ 2026-11-10 复核：上述「剔 5 件」的判定**已全部推翻**，本表现为空。逐件去向——
//   · 712-tutorial / 713-opening-cg → 已真正断链并搬 archive/（改归 ARCHIVE_FILES，独立「📦 存档」组）；
//   · 711-buff-dialog → 误判（player/512 每次选海克斯都调它，属核心玩法），已加回；
//   · 710 / 414-role-cards → 误判（被 render/403、406、ui/703、706、fx/616 五处依赖、历史改动 39 笔仍在动），已加回。
//   教训：「纯演出层」不等于「AI 用不上」——显示层恰恰是 AI 改内容（加精英/换图标/改短名）时的必改项。
//   判据应是「改动频率 + 被依赖数」，不是「看起来像不像画面」。详见 AI_EXCLUDE 定义处的完整说明。
export const AI_EXCLUDE = new Set([
    // 2026-11-10 下线存档：712-tutorial / 713-opening-cg 已搬 archive/（真正断链，不在主代码里了），
    //   故从本排除表移出——它们现在归 ARCHIVE_FILES 管（独立「📦 存档」组，默认不勾，不随包）。
    //   排除表只装「仍在主代码里、但不想随包」的文件，两者语义不同，别混。
    //
    // 2026-11-10 撤出 711-buff-dialog：它被 ui/704 注册成 UIHandler、player/512 战斗流程每次选海克斯都调用，
    //   属核心玩法不是纯演出层。原先被剔出包是误判——发给网页端的包里若缺它，512 的 showBuffPopup 调用
    //   会指向缺失文件，AI 读代码会以为海克斯手选不存在。
    //
    // 2026-11-10 撤出 710/414-role-cards（原注释误标为「角色名片（图鉴）」，老板核对后确认是**漏**不是有意）：
    //   ① 它是 render/403 格子图标、render/406 文本归一、ui/703 技能栏、ui/706 日志标签、fx/616 的共同依赖，
    //      缺了它 AI 读这 5 个文件的 import 全是断的，根本读不懂格子渲染怎么出图标；
    //   ② 改动频率实测 **39 笔**且仍在动（金毛狮王短名、金刚不坏飘字、反伤弟子图标…），
    //      历次「新增精英」提交都把它列为必改的 7 处之一（如空见：content+02unit+17schema+16护罩+26组件+注册+37名片）。
    //      即它跟「加内容」强绑定，不是「几乎不改」的死文件。
    //   ③ 原先判「纯演出层」不准确：图标/短名/技能说明确实是显示用途，但显示层正是 AI 改内容时要动的地方。
    //
    // 本表当前为空（保留集合结构：将来再有「还在主代码里但确实不想随包」的纯演出件，往这里加）。
    //   ⚠️ 2026-10-31 那轮「剔出 5 件省 42 KB」的判定已基本推翻：4 件已移出（3 件归 archive/、1 件是误判），
    //      剩下 0 件。发主代码包时不再有静默缺失的 import 目标。
]);

// ── 存档层清单（archive/）：下线了但留着以防将来要用 ──────────────────────────
// 和 AI_EXCLUDE 的区别（这条最容易混，写清楚）：
//   AI_EXCLUDE = 文件**还在主代码里、还在被 import**，只是不想让它随包发（纯演出层）。
//   ARCHIVE_FILES = 文件**已经不在主代码链上了**（搬进 archive/），复制器给它们单开一组，
//     **默认不勾选**，所以正常发主代码包时它们不会被带进去。
//
// 为什么单独开一组、不塞进「工具」组：老板明确要求——工具组本来就大，
//   给网页端发工具包时不该再额外背上这些不用的存档件。
//   要发的时候在这一组里手动勾，不想要就当它不存在。
//
// 维护：新增存档件时在这里加一行 + archive/README.md 的表格加一行 + 在那里写清「怎么捡回来」。
export const ARCHIVE_FILES = [
    // 2026-11-29 核实：archive/ 目录已不存在于仓库（git ls-files archive = 空），
    //   原登记 712/713/141/142 四条已成僵尸条目（复制器 fetch 404），已删。
    //   下面这条是「文件还在工具目录、只是不随包发」的存档件，保留。
    // 2026-11-11 主代码「📊 走势分析」下线：分析模块从 player/514 搬进工具箱。
    //   老板要求「复制包不要复制它，但复制器里要能看到、归到存档」→ 登记在这里（存档组默认不勾、
    //   不随主代码包/工具包发出），803 的分组逻辑另有 ARCHIVE_ONLY 覆盖，把它从「工具」组挪进本组。
    '../tools/8040-battle-log-analyze.js',
    // 2026-11-29 删 archive/141voice-commentary-demo.html、archive/142voice-audition.html（目录已不存在）
    // 另外两件存档**有意不列**（列了就会出现在复制器里，徒增勾选的诱惑）：
    //   · archive/展示与CG/精英展示-04-…html  —— 524 KB，图鉴嵌页。列表里出现它只会诱导误勾，把包撑爆；
    //     要恢复照 archive/README.md 表格搬回 展示与CG/ 即可。
    //   · archive/tutorial-styles.css         —— 复制器只收 .js/.mjs/.html/.cjs/.md/.json，.css 本就不在可选面内。
    //   · archive/702-showEliteGallery.snippet.js —— 参考代码片段，非可运行模块，同样不列。
    //   · archive/lab-stage3.md / lab-stage3-patched.md —— 2026-09-28 的历史实验报告，纯文本存档
    //     （2026-11-12 同批从 tools/output/ 搬入）；注意 tools/output/lineups-stage3.json **没搬**，
    //     它是 821-param-lab 的默认输入，搬走会让工具少个默认样本。
];
// AI 上下文契约
// 「已剔除」段随 AI_EXCLUDE 自动生成（不手写，避免集合与文案双源漂移）
export const AI_INTERFACE_NOTE = `// ============================================================
// AI 上下文提示：本项目按主题打包发送。
// 运行文件（引擎/播放器/UI/特效/音效/工具箱/体检/入口页）均已含在包中。
// ============================================================${AI_EXCLUDE.size ? `

// ============================================================
// ⚠️ 已按用户要求剔除 ${AI_EXCLUDE.size} 个纯演出层文件（不在包内）：
${[...AI_EXCLUDE].map(f => `//   ⊘ ${f.replace(/^\.\.\//, '')}`).join('\n')}
// 这些只做画面展示，不含战斗逻辑。
// 主控里对它们的 import 仍写在源码中 → 包内看到「找不到该文件」属预期，不是代码 bug，
// 不要追问「请补发」。确实需要时按 raw 单读：
//   https://raw.githubusercontent.com/luzhigui/new-acode-repo/main/<上面路径去掉 ../ 后>
// ============================================================` : ''}`;

// ── 本表用途口径（2026-09-26 用户定案，维护前必读，勿误补）────────────
// 本表服务于「网页端 DeepSeek 复制包」，唯一判断标准：
//   网页端 DeepSeek 拿到包后，运行或阅读是否需要这个文件 —— 需要才登记。
// 本表**不追求全量**：体检脚本（tests/）、本机工具、构建/发布脚本本就不该纳入，
//   不登记属正常，**不许补登**；历史已登记条目保留、无需清理、不因此报错。
// ───────────────────────────────────────────────────────────────

// 项目全部文件清单（全项目唯一数据源）
// 注意：ALL_PROJECT_FILES 是文件复制器（103）与 AI 复制包的唯一来源；
// 新增/删除项目文件时只需改这一处，无需再同步 104。
export const ALL_PROJECT_FILES = [
    // core（核心战斗引擎）
    '../infra/101-event-bus.js',
    '../core/201-config-5v5.js', '../core/201-config-5v5.js', '../core/202-unit.js',
    '../core/203-battle-utils.js', '../core/204-buff-system.js', '../core/205-battle-horse.js',
    '../infra/102-core-utils.js', '../infra/103-clock.js', '../infra/106-battle-enums.js',
    // 2026-12-17 补登记 3：枚举按层拆分件（106 只做聚合出口；漏登则包内 106 的 export * 断裂）
    '../infra/114-enums-core-types.js', '../infra/115-enums-mechanic-meta.js', '../infra/116-enums-signals.js', '../infra/117-presentation-audio.js', '../infra/107-fact-contract.js', '../infra/108-state-change.js', '../infra/109-net-pvp.js', '../infra/110-view-sheet.js',
    // 2026-10-31 补登记 62：特效门控（订阅链改造产物，fx 层统一入口判定；漏登则包内 import 断裂）
    '../infra/111-fx-gate.js',
    '../core/208-registry-elite.js',
    '../core/209-battle-attack.js', '../core/256-attack-target-prep.js', '../core/210-battle-round.js', '../core/255-round-end.js', '../core/211-battle-attack-steps.js', '../core/227-battle-round-prep.js',
    // 2026-10-21 补登记 12 拆分件：攻击链/攻击边（211-battle-attack-steps 的同批产物，包内引用）
    '../core/212-battle-attack-chain.js', '../core/213-battle-attack-edge.js',
    '../core/214-battle-shared.js', '../core/228-battle-attack-helpers.js', '../core/229-battle-shield-ops.js',
    // 2026-12-24 结构优化二拆分件：角色结算钩子 / 攻击纯数值段 / 单位形态 helper
    '../core/230-battle-role-hooks.js', '../core/231-attack-damage.js', '../core/232-unit-kind.js', '../core/233-state-schema-data.js', '../core/234-attack-extra-requests.js', '../core/235-combat-stats.js', '../core/236-stat-mods.js', '../core/237-battle-state-ops.js', '../core/238-position-ops.js', '../core/239-battle-runtime-context.js', '../core/240-effect-registry.js', '../core/241-effect-handlers-impl.js', '../core/242-skill-desc.js', '../core/243-config-validate.js', '../core/244-hero-pools.js', '../core/245-battle-targeting.js', '../core/246-battle-relations.js', '../core/257-attack-select-target.js', '../core/258-attack-hit.js', '../core/249-attack-apply-result.js', '../core/259-attack-group.js', '../core/251-effect-calc-modifiers.js', '../core/252-effect-heal-handlers.js', '../core/253-effect-combat-handlers.js', '../core/254-effect-round-handlers.js', '../core/216-skill-mechanisms.js',
    '../core/217-effect-handlers.js', '../core/218-state-keys.js', '../core/219-mechanic-registry.js', '../core/220-unit-watch.js',
    // 2026-10-16 注册面归位批：闪避规则表 / 计算修饰器表分别迁入 core/221-registry-dodge、core/222-registry-calc
    '../core/221-registry-dodge.js', '../core/222-registry-calc.js',
    // 2026-10-25 补登记 23：表现参数表（倍速表现统一配置，core/216-skill-mechanisms、player/501-player-text、player/509-attack-group、fx/602-fx-arrows-5v5-test、fx/603-fx-crash-5v5-test、fx/615-fx-hanlisa-burst、infra/106-battle-enums 等消费；
    // 漏登则包内这些消费点 import 断裂）
    '../core/223-perf-params.js',
    '../core/206-battle-runner.js',
    '../core/207-target-strategies.js',
    // player（播放器）
    '../player/501-player-text.js', '../player/502-player-buff-ui.js', '../player/503-player-core.js',
    // 2026-10-24 补登记：生涯记录（42player-core 已 import；dev-index 生涯按钮也动态 import）
    '../tools/8043-career-log.js',
    // 2026-10-21 补登记 42 拆分件：播放步/阶段动作/步同步（42player-core 的同批产物）
    '../player/504-player-play-step.js', '../player/505-player-stage-actions.js', '../player/506-player-step-sync.js',
    '../player/507-battle-player-5v5-test.js', '../player/508-event-handlers.js', '../player/509-attack-group.js', '../player/510-renderer.js',
    '../player/511-battle-report.js', '../player/512-battle-flow.js',
    // 2026-10-08 补登记 50：玩家层战报导出（42/61/64/68 已 import）
    // 2026-11-11 51（战报日志分析）已从 player 迁入工具箱 tools/8040-battle-log-analyze.js，
    //   按老板要求归「📦 存档」组、不随包 —— 见 ARCHIVE_FILES，不在此处登记
    '../player/513-battle-export.js', '../player/514-battle-report-codec.js',
    // ui（UI 主控）
    '../ui/701-main-utils.js', '../ui/702-main-5v5-test.js', '../ui/737-bug-context.js', '../ui/703-ui-render-5v5-test.js',
    '../ui/704-main-state.js', '../ui/705-main-dialogs.js', '../ui/736-battle-report.js', '../ui/706-main-battle.js',
    '../ui/707-audio-control.js', '../ui/708-fx-trigger.js', '../ui/709-ui-controls.js', '../ui/734-lineup-controls.js',
    // 2026-10-04 补登记 69-role-cards：角色名片表（ui/703-ui-render-5v5-test、ui/706-main-battle、render/403-grid-render 已 import）
    '../ui/710-role-cards.js',
    '../ui/715-reset-runtime.js', '../ui/711-buff-dialog.js',
    // 2026-11-10 清除死登记：ui/712-tutorial / ui/713-opening-cg 已搬进 archive/（登记改走 ARCHIVE_FILES +
    //   「📦 存档」组），这两行是搬走时该删未删留下的 → check-manifest --strict 报「清单指向不存在的文件」。
    //   **勿补回**：文件已不在主代码链上。
    // 2026-10-11 补登记 75/76：ui/702-main-5v5-test 减负批拆出的联网会话与战报回放入口（ui/702-main-5v5-test、ui/709-ui-controls 已 import）
    '../ui/716-net-session.js', '../ui/717-replay-entry.js',
    // 2026-10-14 补登记 77/78：ui/709-ui-controls 三拆产物（77 倍速系统、78 按钮状态+buff 槽，709 入口 re-export 二者；漏登则包内引用断裂）
    '../ui/718-speed-controls.js', '../ui/719-button-state.js',
    // 2026-10-19 补登记 79：蓄意轰拳瞄准黑幕（ui/706-main-battle 已 import；漏登则包内引用断裂）
    '../ui/720-hanlisa-aim.js',
    '../ui/726-hanlisa-aim-sfx.js',
    '../ui/727-hanlisa-aim-geom.js',
    '../ui/728-hanlisa-aim-stage.js',
    '../ui/729-hanlisa-aim-view.js',
    // 2026-10-25 补登记 80：8x 参数面板（表现参数表 core/223-perf-params 的调参面板；漏登则包内引用断裂）
    '../ui/721-perf-panel.js', '../ui/731-perf-preview.js', '../ui/740-perf-preview-kit.js', '../ui/741-perf-preview-demos.js', '../ui/738-perf-preview-style.js', '../ui/732-bug-panel-kit.js', '../ui/733-log-anchor-controller.js',
    // 2026-10-31 补登记 81：buff 提示浮层（漏登则包内 import 断裂）
    '../ui/722-buff-tooltip.js',
    // 2026-11-01 补登记 714：联网从机 / 战报回放共用的会话初始化件（716、717 已 import，漏登则包内断链）
    '../ui/714-session-common.js',
    // fx（特效）
    '../fx/601-fx-common-5v5-test.js', '../fx/602-fx-arrows-5v5-test.js', '../fx/603-fx-crash-5v5-test.js',
    '../fx/604-fx-position-swap.js', '../fx/605-fx-push-back.js', '../fx/606-fx-dodge-bullet.js', '../fx/620-dodge-bullet-art.js',
    '../fx/607-fx-butterfly-spider.js', '../fx/608-fx-manager.js', '../fx/609-fx-trigger.js', '../fx/610-fx-subscriber.js',
    '../fx/611-fx-ref-manager.js', '../fx/612-hanlisa-charge.js', '../fx/613-fx-lion-roar.js', '../fx/614-fx-pang-antics.js', '../fx/615-fx-hanlisa-burst.js', '../fx/616-tangwenliang-dash.js', '../fx/621-dash-art.js',
    // 2026-10-24 补登记：render/420-actions-defs 动态 import 的空见护罩碎裂特效
    '../fx/617-immune-shield-break.js',
    // modules（通用系统 + 精英角色组件）
    '../modules/301-reg-mechanics.js',
    ...REGISTER_MODULES.map(m => '../modules/' + m.replace(/^\.\//, '')),
    // 2026-10-02 补登记 00reg-mechanics：机制装配统一入口（ui/702-main-5v5-test 唯一 import 点，307~328、331 经它装载）
    
     '../ui/730-error-capture.js', '../ui/742-bug-saved-list.js', '../ui/739-bug-record-format.js', '../modules/304-audio-manager.js',
    // 2026-10-21 补登记 23：精英通用助手（26/27 组件共用）
    '../modules/305-elite-helpers.js',
    '../infra/104-global-store.js', '../infra/105-fx-signals.js', '../modules/330-battle-init.js', '../modules/306-battle-store.js',
      
    // 2026-10-17 补登记 27 九组件：317-elite-mingjiao.js 拆成 barrel + 8 角色文件（V7.2.0 纯搬零行为）后新增
    //   寒离飒（新精英）——27 barrel 逐字 import 它们，漏登则包内明教精英全部引用断裂
    '../modules/318-elite-mingjiao-eagle.js', '../modules/319-elite-mingjiao-hanlisa.js',
    '../modules/320-elite-mingjiao-zhangwuji.js', '../modules/321-elite-mingjiao-weiyixiao.js',
    '../modules/322-elite-mingjiao-xiaozhao-sister.js', '../modules/323-elite-mingjiao-xiaozhao-brother.js',
    '../modules/378-xiaozhao-qiankun-derived.js',
    // 2026-10-31 补登记：妹永久背水专属组件（301-reg-mechanics.js 已 import，漏登则包内装配断链）
    
    // 2026-10-31 补登记说不得：明教精英（26/27 同批落地，漏登则包内 import 断裂）
    '../modules/325-elite-mingjiao-shuobude.js',
    '../modules/326-elite-mingjiao-xiexun.js', '../modules/327-elite-mingjiao-yangxiao.js',
    '../modules/328-elite-mingjiao-yintianzheng.js',
    // 2026-10-13 补登记 26 六组件：308-elite-sixsects.js 拆分出的组件文件（26 入口 import 它们，漏登则包内引用断裂）
    '../modules/310-elite-sixsects-songqingshu.js', '../modules/309-elite-sixsects-zhouzhiruo.js',
    '../modules/311-elite-sixsects-zhangsanfeng.js', 
    '../modules/313-elite-sixsects-miejueshitai.js', 
    // 2026-10-17 补登记：唐文亮组件文件（26 入口已 registerElite，V6.0.23 六组件批时它尚未拆出、后拆时漏登）
    
    // 2026-10-24 补登记：空见组件文件（26 入口已 import createKongJianComponent）
    '../modules/316-elite-sixsects-kongjian.js',
    '../modules/329-buff-tools.js', 
    '../modules/349-generic-mechanics.js', '../modules/350-single-buff-effects.js', '../modules/351-team-hex-effects.js', '../modules/352-hex-hooks-registry.js', '../modules/353-team-hex-summons.js',
    '../modules/354-ally-lineup-store.js', '../modules/355-team-hex-bonuses.js', '../modules/356-last-stand.js', '../modules/357-holy-fire-revive.js',
    '../modules/358-hex-effect-impls.js', '../modules/359-battle-init-finalize.js', '../modules/360-battle-init-helpers.js', '../modules/361-error-capture-data.js', 
    '../modules/364-ming-team-builder.js', '../modules/363-six-sects-team-builder.js',
    '../modules/332-career-log.js',
    // 2026-11-06 补登记：新普通兵三机制（301-reg-mechanics.js L9-11 已 import，漏登则包内装配断链）
      
    // render（渲染层）
    '../render/401-fact-renderer.js', '../render/402-stage-actions.js', '../render/403-grid-render.js',
    // 2026-10-21 补登记 32 拆分件：格徽章/格单元（403-grid-render 的同批产物）
    '../render/404-grid-badges.js', '../render/405-grid-cells.js',
    '../render/406-fact-registry.js', '../render/407-facts-attack.js', '../render/408-facts-effect.js', '../render/413-generic-renderers.js',
    // 2026-10-21 补登记 35 拆分件：控制/治疗/杂项/属性四族（35-facts-effect 的同批产物）
    '../render/409-facts-control.js', '../render/410-facts-heal.js', '../render/411-facts-misc.js', '../render/412-facts-stat.js',
    // 2026-10-11 补登记 37：角色名片表从 ui/710 转口迁入 render（消除 render→ui 反向依赖；ui/703、ui/706、render/403 已 import）
    '../render/414-role-cards.js',
    '../render/415-actions-translate.js',
    // 2026-10-13 补登记 38 四族：415-actions-translate.js 拆分出的 fact 族翻译器文件（38 入口 import 它们，漏登则包内引用断裂）
    '../render/416-actions-translate-attack.js', '../render/418-actions-translate-heal.js',
    '../render/417-actions-translate-control.js', '../render/419-actions-translate-stat.js',
    '../render/420-actions-defs.js', '../render/421-action-character-fx.js',
    '../render/422-actions-shared.js', '../render/423-actions-combat.js', '../render/424-actions-position.js', '../render/425-actions-status.js', '../render/426-actions-special.js', '../render/427-actions-tail.js', '../render/428-attack-translator-impl.js', '../render/429-attack-entry-effects.js',
    // content（游戏内容数据）
    '../content/001-game-data.json',
    '../content/004-voice-lines.json',
    '../content/005-mechanic-meta.json',
    // 2026-10-31 补登记 201：小昭 hexEnhance（姐妹强化/妹永久）已从 200 迁出到独立文件，
    //   core/201-config-5v5 的 getSkillParams / getBrotherHexEnhance 与 modules/317-328、329-buff-tools 都读它，漏登则包内直接抛「缺 sister 段」。
    '../content/002-hex-enhance.json',
    // 2026-11-11 补登记：8006-shop.html 运行时 fetch 商店配置，漏登则包内商店页读不到配置
    '../content/003-shop-config.json',
    // tests（体检规则与自动测试）
    '../tests/9001test-runner.html', '../tests/9002health-monitor.js', '../tests/9003health-utils.js',
    '../tests/9004static-scan.js', '../tests/9005rule-recipes.js',
    // 2026-11-12：静态体检独立入口 + 解耦守门（手机端不依赖 160 个运行时规则模块）
    '../tests/9180static-entry.js', '../tests/static-entry-guard.mjs',
    // 2026-11-12 合流 D12/D13：域会话定向用例与被挂清单的扫描器
    '../tests/d12-selfcheck-case.mjs', '../tests/d12v2-scan-case.mjs', '../tests/rewind-probe-sandbox-case.mjs', '../tests/rewind-gate-park-probe-case.mjs', '../tests/rewind-snapshot-restore-probe-case.mjs', '../tests/rule-false-green-scan.mjs',
    '../tests/health-rules/9177-claw-heal-spam.js',
    '../tests/health-rules/9178-aftermiss.js',
    '../tests/health-rules/9006-fortify-timing.js',
    '../tests/health-rules/9007-xuanming-link.js',
    '../tests/health-rules/9008-butterfly-stack.js',
    '../tests/health-rules/9009-butterfly-return.js',
    '../tests/health-rules/9010-spider-fly-count.js',
    '../tests/health-rules/9011-fortify-overflow.js',
    '../tests/health-rules/9012-separator-duplicate.js',
    '../tests/health-rules/9013-claw-damage.js', '../tests/health-rules/9014-death-effect.js',
    '../tests/health-rules/9015-zhang-switch.js', '../tests/health-rules/9016-break-def-pos.js',
    '../tests/health-rules/9017-meteor-atk.js', '../tests/health-rules/9018-kulian-prompt.js',
    '../tests/health-rules/9019-wind-push.js', '../tests/health-rules/9020-spider-butterfly-target.js',
    '../tests/health-rules/9179-wei-dodge-cloud.js',
    // 2026-09-21 补登记 141-146：9002health-monitor.js 已 import rule88-93、9004static-scan.js 已入 SCAN_FILES、9005rule-recipes.js 已列规则名，仅打包清单漏登
    '../tests/health-rules/9022-zhangsanfeng-fortify-round.js',
    '../tests/health-rules/9023-zhangsanfeng-endless-roundstart.js',
    '../tests/health-rules/9024-jiuyang-heal-pct.js',
    '../tests/health-rules/9025-xinhun-kuaile.js',
    '../tests/health-rules/9026-fly-miss-aura.js',
    '../tests/health-rules/9027-double-strike.js',
    // 2026-09-22 补登记 147-149：9002health-monitor.js 已 import rule94-96，仅打包清单漏登
    '../tests/health-rules/9028-horse-destroy.js',
    '../tests/health-rules/9029-carry-bonus.js',
    '../tests/health-rules/9030-holy-flame-cols-rows.js',
    // 2026-09-22 补登记 150：夜间体检第 7 趟新增（9002health-monitor.js 已 import rule97）
    '../tests/health-rules/9031-hot-blood-leech.js',
    // 2026-09-22 补登记 151：夜间体检第 8 趟新增（9002health-monitor.js 已 import rule98）
    '../tests/health-rules/9032-bloodthirst-leech.js',
    // 2026-09-22 补登记 152：夜间体检第 9 趟新增（9002health-monitor.js 已 import rule99）
    '../tests/health-rules/9033-xingfen-extra-attack.js',
    // 2026-09-29 补登记 153/154/155：夜间体检第 43 轮新增（153 流星成长数值 / 154 生生不息回血加成 / 155 流星成长渲染形态）
    '../tests/health-rules/9034-meteor-growth-render.js',
    '../tests/health-rules/9035-endless-breath-gain.js',
    '../tests/health-rules/9036-meteor-growth-dup.js',
    // 2026-09-29 参数单一真值源收口：156 技能说明数字 == 引擎真值（DESC_TRUTH 单源守卫）
    '../tests/health-rules/9037-desc-truth-drift.js',
    // 2026-10-08 补登记 157-159：9002health-monitor.js 已 import rule104-106（158 第143轮回填，夜间139重写版）
    '../tests/health-rules/9038-mechanic-install-reconcile.js',
    '../tests/health-rules/9039-fact-anchor-align.js',
    '../tests/health-rules/9040-wei-bloodsiphon.js',
    // 2026-10-13 补登记 160-166：9002health-monitor.js 已 import rule107-113、9004static-scan.js SCAN_FILES 已列，
    //   仅打包清单漏登 —— 漏登则包内 9001test-runner.html 体检页引用断裂（同 153-155 / 157-159 两次补登判据）
    '../tests/health-rules/9041-spider-transform-mastery.js',
    '../tests/health-rules/9042-lion-grow.js',
    '../tests/health-rules/9043-stat-change.js',
    '../tests/health-rules/9044-righteous-face.js',
    '../tests/health-rules/9045-leech-maxhp.js',
    '../tests/health-rules/9046-miejue-redesign.js',
    '../tests/health-rules/9047-mind-control-swap.js',
    // 2026-10-17 补登记 170：9002health-monitor.js 已 import rule114、9004static-scan.js SCAN_FILES 已列（台词池双向一致性，同 160-166 判据）
    '../tests/health-rules/9048-taunts-integrity.js',
    // 2026-10-25 补登记 171/172：唐文亮冲刺档位 / 空见金刚不坏覆盖（121health-monitor 已列，同 160-166 判据）
    '../tests/health-rules/9049-tangwenliang-dash.js',
    '../tests/health-rules/9050-kongjian-jingang.js',
    // （上一行的 121/122 为重复登记，已于 V6.0.16 删除 —— 上方 tests 段已各登记过一次）
    '../tests/9021-baseline.js', '../tests/baselines/baseline-v1.json',
    // 2026-09-27 补登记三个 node 直跑入口（V6.0.16：长期漏登，体检的主力命令都靠它们）
    '../tests/rules-replay.mjs', '../tests/smoke-headless.mjs', '../tests/registration-check.mjs',
    '../tests/health-meta-reconcile.mjs',
    // 2026-09-27 再补登两个 node 直跑入口（经用户授权）：覆盖度体检 + 逐步真值对照器
    '../tests/coverage-report.mjs', '../tests/stat-decl-vs-actual-check.mjs',
    // 2026-10-08 补登记：变异测试主力（stat-decl-vs-actual-check 与 153/157 规则注释均引用它）
    '../tests/mutation-teeth.mjs',
    // 2026-09-29 补登记：skills.params 引擎真读字段漂移守卫（import tools/8025-param-lab-glossary.js 的 ENGINE_READ 表）
    '../tests/param-read-guard.mjs',
    // 2026-10-25 补登记 5 项：测试单源库 + node 直跑入口（第 122-124 轮体检产物；
    // rules-replay/translate-golden/structure 扫描器等已登记文件 import _lib 两件，漏登则包内 harness 断裂；
    // run-all/fact-dead-field-scan 为文档与 SCAN_FILES 引用的直跑入口，同 rules-replay 先例）
    '../tests/_lib/buff-picker.mjs', '../tests/_lib/rule-branch-extract.mjs',
    '../tests/fact-dead-field-scan.mjs', '../tests/run-all.mjs',
    // 2026-11-24 第49轮：夜间263移植的上游落地预演脚本（quick/full 双档，纯工具不改判据）
    '../tests/upstream-landing-rehearsal.mjs',
    // 2026-10-27 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/contract-binding-drift-selftest.mjs', '../tests/contract-consistency.mjs', '../tests/contract-guard-selftest.mjs', '../tests/fact-emission-census.mjs',
    '../tests/fuzz-invariants.mjs', '../tests/hit-shapes-consistency.mjs', '../tests/isdead-fix-guard.mjs', '../tests/rule-binding-drift-selftest.mjs',
    '../tests/rule-branch-idle-selftest.mjs', '../tests/rule-idle-selftest.mjs', '../tests/rule-teeth-evidence-selftest.mjs', '../tests/silent-relocate-judge-selftest.mjs',
    '../tests/structural-dead-branch-scan.mjs', '../tests/translate-golden.mjs', '../tests/ver-bump-selftest.mjs', '../tests/xiaozhao-brother-leech-case.mjs',
    // 2026-10-27 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/pack-manifest-check.mjs',
    // 2026-12-23 架构行动：T0 清单一致性守门（8007 ENGINE_HIGH_FREQ ↔ 8008 t0）
    '../tests/pack-t0-sync-check.mjs',
    // 2026-10-27 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/foundation-portability.mjs', '../tests/orphan-selftest-sweep.mjs', '../tests/_registry/orphan-red-triage.json', '../tests/sandbox-fragility-scan.mjs', '../tests/ver-drift-selftest.mjs',
    // 2026-10-28 补登记 3 个 tests/_lib 公共件：被上方多个已登记体检脚本 import，漏登则包内引用断裂
    //（sample-sufficiency 4 处 / static-truth-slice 6 处 / foundation-scan 2 处，同 V6.0.25 _lib 两件判据）
    '../tests/_lib/sample-sufficiency.mjs', '../tests/_lib/static-truth-slice.mjs', '../tests/_lib/foundation-scan.mjs',
    // 2026-12-23 补登记 _lib 公共词法内核 js-lex-core.js（tests/9004static-scan.js V1.9.6 #367 同源 import，漏登则包内加载断裂）
    '../tests/_lib/js-lex-core.js',
    // 2026-12-26 补登记 _lib 公共规则表解析 rule-module-table.js（tests/9004static-scan.js V1.9.9 #452 同源 import，漏登则包内加载断裂）
    '../tests/_lib/rule-module-table.js',
    // 2026-12-23 补登 #374 守门 tests/lex-import-closure-guard.mjs（9004 浏览器双用静态 import 闭包防退守门）
    '../tests/lex-import-closure-guard.mjs',
    // 2026-12-23 补登 #378 消化夜间386 tests/fact-triage-b2-386-case.mjs（死字段 triage B2 逐条复核口径，main 真树重录）
    '../tests/fact-triage-b2-386-case.mjs',
    // 2026-12-25 补登 #393 tests/fact-triage-b2-window-owner-393-case.mjs（B2 窗口归属只读归类 OBSERVES case）
    '../tests/fact-triage-b2-window-owner-393-case.mjs',
    // 2026-12-25 补登 #392 遗留 tests/mod-source-closure.mjs（加成词条来源闭环静态守门，挂 run-all OBSERVES）
    '../tests/mod-source-closure.mjs',
    // 2026-12-25 补登 #396 tests/undef-import-audit.mjs（漏 import + 模块级 `_` 局部量漏传静态审计，挂 run-all OBSERVES / CI / pre-commit）
    '../tests/undef-import-audit.mjs',
    // 2026-12-25 补登 #399 tests/snapshot-readout-census.mjs（#211 写死读数断言普查仪，只读不判红；已挂 run-all OBSERVES+hard）
    '../tests/snapshot-readout-census.mjs',
    // 2026-12-25 补登 #417 tests/registry-audit.mjs（注册面 6 条硬判据 --selftest，已挂 run-all OBSERVES+hard）
    '../tests/registry-audit.mjs',
    // 2026-12-26 补登 #449 tests/health-red-attribution.mjs（红项归因分类器 --selftest，已挂 run-all OBSERVES+hard）
    '../tests/health-red-attribution.mjs',
    // 2026-12-26 补登 #462 tests/health-rule-anchor-census.mjs（health-rules 静态锚点只读普查，已挂 run-all OBSERVES+hard）
    '../tests/health-rule-anchor-census.mjs',
    // 2026-12-27 补登 #470 tests/health-tier-budget.mjs（体检三层分层预算只读报表，已挂 run-all OBSERVES+hard）
    '../tests/health-tier-budget.mjs',
    // 2026-12-28 补登 #479 tests/fact-contract-behavior-probe.mjs（#451 fact 契约行为探针，只读取证）
    '../tests/fact-contract-behavior-probe.mjs',
    // 2026-12-27 自动补全（HEAD 已存在、被引用但漏登）
    '../player/515-player-runtime.js', '../player/516-battle-finish.js', '../player/517-nonhost-entries.js',
    '../modules/379-elite-shared-effects.js', '../modules/380-xiaozhao-brother-helpers.js', 
    // 2026-12-26 补登 #457 tests/coverage-semantics-behavior-probe.mjs（覆盖率/触发率语义行为探针，已挂 run-all OBSERVES+hard）
    '../tests/coverage-semantics-behavior-probe.mjs',
    // 2026-12-23 补登 #376 守门 tests/lex-census-guard.mjs（词法 census 归零守门，censusFromSources 扫 tests/ 非 0 判红）
    '../tests/lex-census-guard.mjs',
    // 2026-12-23 补登 #369 取证 tests/lex-clean-equiv-case.mjs（两份并存公共 clean 口径等价性对拍，只读取证）
    '../tests/lex-clean-equiv-case.mjs',
    // 2026-12-23 补登 #377 tests/_lib/js-lex-mask.mjs（registration-check / health-meta-reconcile / hook-order-check /
    //   dead-field-constprop-selftest 4 个已登记消费方都 import 它，漏登则包内 import 断裂 ERR_MODULE_NOT_FOUND）
    '../tests/_lib/js-lex-mask.mjs',
    // 2026-12-23 补登 #375 tests/_lib/health-rule-helpers.mjs（health-rules 10 组逐字重复局部函数收口唯一来源，30 条规则 import 它）
    '../tests/_lib/health-rule-helpers.mjs',
    // 2026-12-24 补登 #380 tests/_lib/health-scan-dirs.mjs（主代码 7 目录清单唯一来源；9 个扫描脚本 import 它，含浏览器双用 9004static-scan.js，漏登则包内 import 断裂）
    '../tests/_lib/health-scan-dirs.mjs',
    // 2026-10-28 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/second-source-scan.mjs',
    // 2026-12-28 补登 #485 tests/witness-freshness-audit.mjs（过期证人/恒真下界断言家族普查，只读观察、未挂 run-all）
    '../tests/witness-freshness-audit.mjs',
    // 2026-10-28 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/commit-claim-audit.mjs',
    // 2026-10-28 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/guard-presence-scan.mjs',
    // 第 161 轮冲突裁决：上游登记的两个文件一并保留，两侧登记不删。
    // 2026-10-30 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/layer-direction-scan.mjs', '../tests/layer-direction-baseline.json',
    // 2026-10-30 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    // 2026-10-30 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/hex-boot-chain-guard.mjs',
    // 2026-10-30 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    // 2026-10-30 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/signal-channel-guard.mjs',
    // 2026-10-30 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    // 2026-10-31 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/xiaozhao-naming-guard.mjs',
    // 2026-10-31 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/output-label-coupling-guard.mjs',
    // 2026-11-01 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/hls-playback-ownership-guard.mjs',
    // 2026-11-01 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/mutation-freshness-tripwire.mjs',
    // 2026-11-01 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/force-switch-registry-drift-guard.mjs',
    // 2026-11-05 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/fact-coverage-selftest.mjs', '../tests/health-rules-syntax-sweep.mjs', '../tests/manifest-fresh-selftest.mjs', '../tests/registry-cross-check.mjs',
    // 2026-11-06 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/mechanics-install-selftest.mjs', '../tests/pick-key-line-selftest.mjs', '../tests/run-all-integrity-selftest.mjs',
    // 2026-11-07 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/mutation-anchor-tripwire.mjs',
    // 2026-11-07 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/relay-drift-guard.mjs',
    // 2026-11-08 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/nightly-merge-guard.mjs',
    // 2026-11-08 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/mutation-fp-eol-selftest.mjs',
    // 2026-11-09：转交队列出口守门 + 其存量基线（基线不进包则守门报「基线缺失」）
    '../tests/transfer-exit-guard.mjs', '../tests/transfer-exit-baseline.json',
    // 2026-11-10：多会话文件所有权（守门 + 唯一真值表 + 启动提示词生成）
    '../tests/_registry/session-scope.json', '../tests/session-scope-guard.mjs', '../tests/session-start.mjs',
    // 2026-11-17 第38轮：双推兜底手册（沙箱内 git push 不可用时的现象判别与处置，含实测 6 种无效绕法）
    '../tests/_registry/PUSH-FALLBACK.md',
    // 2026-11-11 合入夜间 207：飞天三档跨档判定守卫（已挂 OBSERVES，夜间漏登）
    '../tests/spider-tier-leap-guard.mjs',
    // 2026-11-08 自动补全：health-rules 173–266 被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/health-rules/9051-hp-death-revive.js', '../tests/health-rules/9052-ally-roster.js', '../tests/health-rules/9053-ally-anchor-pos.js', '../tests/health-rules/9054-enemy-stage-roster.js',
    '../tests/health-rules/9055-enemy-mix-integrity.js', '../tests/health-rules/9056-stage3-variant.js', '../tests/health-rules/9057-hex-enhance-contract.js', '../tests/health-rules/9058-damage-precision.js',
    '../tests/health-rules/9059-round-sequence.js', '../tests/health-rules/9060-target-validity.js', '../tests/health-rules/9061-action-order.js', '../tests/health-rules/9062-death-revive-rights.js',
    '../tests/health-rules/9063-log-group-consistency.js', '../tests/health-rules/9064-display-single-exit.js', '../tests/health-rules/9065-damage-float-same-source.js', '../tests/health-rules/9066-multi-attack-count.js',
    '../tests/health-rules/9067-zhou-dian-crazy-chain.js', '../tests/health-rules/9068-tangwenliang-qishang.js', '../tests/health-rules/9069-pengyingyu-doubleface.js', '../tests/health-rules/9070-hebiweng-hornstrike.js',
    '../tests/health-rules/9071-chengkun-phantom.js', '../tests/health-rules/9072-shuobude-bag.js', '../tests/health-rules/9073-tangwenliang-huichun.js', '../tests/health-rules/9074-tangwenliang-tonggui.js',
    '../tests/health-rules/9075-zhangwuji-qiankun.js', '../tests/health-rules/9076-hp-chain-same-source.js', '../tests/health-rules/9077-group-entry-order.js', '../tests/health-rules/9144-xuanming-poison-dot.js',
    '../tests/health-rules/9145-xiexun-lion-grow.js', '../tests/health-rules/9146-xiexun-lion-inspire.js', '../tests/health-rules/9147-zhuangzheng-duanchui.js', '../tests/health-rules/9078-buff-lifecycle.js',
    '../tests/health-rules/9079-buff-effect-decl.js', '../tests/health-rules/9080-buff-permanent.js', '../tests/health-rules/9081-cross-group-hp-trajectory.js', '../tests/health-rules/9082-revive-chain.js',
    '../tests/health-rules/9083-revive-action-quota.js', '../tests/health-rules/9084-battle-end-state.js', '../tests/health-rules/9085-round-settlement-order.js', '../tests/health-rules/9086-final-unit-consistency.js',
    '../tests/health-rules/9087-round-boundary.js', '../tests/health-rules/9088-mod-entry-shape.js', '../tests/health-rules/9089-decl-vs-ledger.js', '../tests/health-rules/9090-qiankun-decl-vs-ledger.js',
    '../tests/health-rules/9091-qiankun-accumulation.js', '../tests/health-rules/9092-round-entry-duplicate.js', '../tests/health-rules/9093-stat-closure.js', '../tests/health-rules/9094-move-payload-validity.js',
    '../tests/health-rules/9095-push-payload-selfconsistent.js', '../tests/health-rules/9096-javelin-range-select.js', '../tests/health-rules/9097-empty-target-explicit.js', '../tests/health-rules/9098-target-selectable-state.js',
    '../tests/health-rules/9099-landing-snapshot-consistency.js', '../tests/health-rules/9106-rewind-silent-switch.js', '../tests/health-rules/9107-rewind-account-isolation.js', '../tests/health-rules/9108-rewind-play-from-current.js',
    '../tests/health-rules/9109-rewind-state-cleanup.js', '../tests/health-rules/9110-summon-uid-trace.js', '../tests/health-rules/9111-summon-death-closure.js', '../tests/health-rules/9112-horse-slot-lifecycle.js',
    '../tests/health-rules/9113-butterfly-window-pairing.js', '../tests/health-rules/9114-butterfly-window-no-action.js', '../tests/health-rules/9115-lion-grow-timing.js', '../tests/health-rules/9116-rewind-settle-same-authority.js',
    '../tests/health-rules/9117-heal-amount-same-source.js', '../tests/hex-dual-effect-check.mjs', '../tests/hex-enhance-wiring-guard.mjs',
    // 2026-11-09 合并夜间 195–199：补登夜间新增/白天未登记的体检脚本
    '../tests/health-rules/9118-growth-decl-vs-ledger.js', '../tests/health-rules/9119-growth-curve-quantity.js', '../tests/health-rules/9120-panel-stored-vs-ledger.js', '../tests/health-rules/9121-ttl-expiry-closure.js', '../tests/health-rules/9130-post-death-action.js', '../tests/health-rules/9131-battle-end-race.js', '../tests/health-rules/9132-settlement-order.js', '../tests/hex-config-closure-check.mjs', '../tests/meteor-growth-render-selftest.mjs', '../tests/wei-leech-quota-selftest.mjs',
    // 2026-11-10 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/entry-path-guard.mjs', '../tests/health-rules/9100-position-bounds-unique.js', '../tests/health-rules/9101-swap-permutation-closure.js', '../tests/health-rules/9102-post-swap-followup.js',
    '../tests/health-rules/9103-phantom-fact-completeness.js', '../tests/health-rules/9104-rewind-write-surface.js', '../tests/health-rules/9105-rewind-write-dynamic.js', '../tests/health-rules/9122-absorb-summary-same-source.js',
    '../tests/health-rules/9123-hidden-renderer-outlets.js', '../tests/health-rules/9124-rewind-progress-boundary.js', '../tests/health-rules/9125-rewind-speed-boundary.js', '../tests/health-rules/9126-d9-holy-fire-enhance.js',
    '../tests/health-rules/9127-d9-fortify-enhance.js', '../tests/health-rules/9128-d9-mind-control-enhance.js', '../tests/health-rules/9129-d9-horse-formation-enhance.js', '../tests/health-rules/9133-stage-variant-truth.js',
    '../tests/health-rules/9134-stage-name-source.js', '../tests/health-rules/9135-enemy-elite-pos.js', '../tests/health-rules/9136-control-target-trace.js', '../tests/health-rules/9137-control-attacker-identity.js',
    '../tests/health-rules/9138-control-trace-on-edge.js', '../tests/health-rules/9139-control-stacking-crazy.js', '../tests/health-rules/9140-control-cleanup-on-release.js', '../tests/health-rules/9141-double-face-retarget.js',
    '../tests/health-rules/9148-disciple-rebound-account.js', '../tests/health-rules/9149-control-window-consistency.js', '../tests/health-rules/9150-damage-printed-vs-hp.js', '../tests/health-rules/9151-break-def-order-and-zero.js',
    '../tests/health-rules/9152-true-splash-display-source.js', '../tests/health-rules/9153-damage-rounding-granularity.js', '../tests/health-rules/9154-hetaichong-liangyi-pair.js', '../tests/health-rules/9155-hetaichong-mark-lifecycle.js',
    '../tests/health-rules/9156-hetaichong-red-swap-account.js', '../tests/health-rules/9162-d10-mod-mul-truth.js', '../tests/health-rules/9163-d10-decl-ledger-mul.js', '../tests/health-rules/9164-d10-mod-lifecycle.js',
    '../tests/health-rules/9165-d10-brother-laststand-ledger.js', '../tests/health-rules/9166-d10-flyer-kill-growth.js', '../tests/health-rules/9167-d6-butterfly-host-cleanup.js', '../tests/health-rules/9168-d6-butterfly-window-payload.js',
    '../tests/health-rules/9169-d6-summon-authorship.js', '../tests/health-rules/9170-d6-summon-death-exit.js', '../tests/health-rules/9171-d6-roster-stats-purity.js',
    // 2026-11-12 合流 D12/D13：4 条运行时规则（漏登则包内 rules-replay 静默丢弃）
    '../tests/health-rules/9142-selfcheck-red-path.js', '../tests/health-rules/9143-selfcheck-reverse-sample.js',
    '../tests/health-rules/9158-rewind-gate-park-runtime.js', '../tests/health-rules/9159-rewind-snapshot-restore-runtime.js',
    // 2026-11-12 合流 D13 二轮：317/318 规则 + 3 个定向用例
    '../tests/health-rules/9160-rewind-cue-interrupt-runtime.js', '../tests/health-rules/9161-rewind-fastforward-cancel-runtime.js', '../tests/rewind-cue-interrupt-probe-case.mjs', '../tests/rewind-fastforward-cancel-probe-case.mjs', '../tests/rewind-guard-prereq-case.mjs',
    // 2026-11-16 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/transfer-block-guard.mjs',
    // 2026-11-17 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/comment-ref-scan.mjs', '../tests/main-number-guard.mjs',
    // 2026-11-17 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/health-rules/9157-mind-swap-bag-exclusion.js', '../tests/one-click-health-translation-selfcheck.mjs',
    // 2026-11-17 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/forced-case-reset-selftest.mjs',
    // 2026-11-19 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/board-open-seed-guard.mjs', '../tests/board-state-count-guard.mjs', '../tests/semantic-stale-ref-scan.mjs',
    // 2026-11-29 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/enum-contract-check.mjs',
    // 2026-11-30 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/health-rules/9172-log-push-guard.js', '../tests/health-rules/9173-state-key-tag-guard.js', '../tests/health-rules/9174-damage-response-guard.js',
    // 2026-12-02 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/health-report-parse-selftest.mjs', '../tests/two-ledger-selfcheck.mjs',
    // 2026-12-07 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/health-rules/9175-wipe-must-end.js', '../tests/health-rules/9176-death-has-show.js',
    '../tests/health-rules/9180-drop-ledger-consistency.js',
    '../tests/health-rules/9181-summon-action-rights.js', '../tests/one-click-health.mjs',
    // 2026-12-21 #251：圣火令主动数值与斩杀落账规则 + 离线定向注入自检
    '../tests/health-rules/9182-hex-active-damage-heal.js', '../tests/hex-active-heal-dmg-selftest.mjs',
    // 2026-12-21 #256：普通单位同回合重复 PASS 检测
    '../tests/health-rules/9183-same-round-duplicate-pass.js', '../tests/same-round-dup-pass-selftest.mjs',
    // 2026-12-28：Bug 切片证据链离线自检 + carry 雄鹰/雌鹰定向回放覆盖（均已挂 run-all OBSERVES+hard）
    '../tests/bug-evidence-selftest.mjs', '../tests/bug-targeted-replay.mjs',
    // 2026-12-21 #254：治疗吸血结算 HP 与实落数值对账规则 + 离线自检
    '../tests/health-rules/9184-heal-settlement-hp-consistency.js', '../tests/heal-settlement-hp-selftest.mjs',
    // 2026-12-21 #265：伤害结算 hpLossApplied 与血量链/死亡边界对账规则 + 离线自检
    '../tests/health-rules/9185-hp-loss-settlement-consistency.js', '../tests/hp-loss-settlement-selftest.mjs',
    // 2026-12-29 #508：阶段契约与事实切片公共探针 + 规则 + 自检
    '../tests/_lib/stage-fact-slice-probe.mjs', '../tests/health-rules/9186-stage-fact-slice-contract.js', '../tests/stage-fact-slice-probe-selftest.mjs',
    // 2026-12-22 #334：死字段 triage 静态常量传播新算法 + 离线自检
    '../tests/dead-field-constprop-selftest.mjs',
    // 2026-12-12 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/mechanic-meta-coverage.mjs',
    // 2026-12-13 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/mech-shared-kw-357-case.mjs', '../tests/mech-value-vs-name-358-case.mjs', '../tests/state-key-outlet-359-case.mjs', '../tests/snapshot-doc-followup-361-case.mjs',
    '../tests/no-outlet-consumer-360-case.mjs', '../tests/shared-state-writer-361-case.mjs',
    // 2026-12-14 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/shared-flag-revoke-guard.mjs',
    // 2026-12-14 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/elite-onboard-checklist-guard.mjs',
    // 2026-12-15 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/taunt-key-audit.mjs',
    // 2026-12-15 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/doc-drift-census.mjs',
    // 2026-12-16 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/domain-ownership-census.mjs', '../tests/hit-confirmed-migration-warn.mjs', '../tests/hook-order-check.mjs', '../tests/meaning-coverage-census.mjs',
    '../tests/mount-decision-census.mjs', '../tests/render-assert-skeleton.mjs', '../tests/round-order-check.mjs', '../tests/shop-truth-check.mjs',
    // 2026-12-16 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/brokenchain-peer-372-case.mjs', '../tests/consumers-scope-371-case.mjs', '../tests/hitlanding-373-case.mjs', '../tests/regkeys-scope-370-case.mjs',
    // 2026-12-16 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/elite-fsm-template-guard.mjs',
    // 2026-12-16 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/buff-inherit-eligibility-case.mjs', '../tests/buff-ttl-contract.mjs',
    // 2026-12-19 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/old-code-ref-guard.mjs',
    '../tests/doc-ref-guard.mjs',
    // 2026-12-23 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/pool-reconcile-check.mjs',
    // 2026-12-23 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../core/224-hex-actions.js', '../core/225-damage-settlement.js', '../core/226-heal-settlement.js', '../tests/_lib/enums-source.mjs',
    '../tests/_lib/eventbus-error-guard.mjs', '../tests/_lib/fact-collect.mjs', '../tests/_lib/forced-case-normalize.mjs', '../tests/_lib/health-report-parse.mjs',
    '../tests/_lib/hex-key-refs.mjs', '../tests/_lib/read-if-abs.mjs', '../tests/_lib/rule-internal-filter.mjs', '../tests/_lib/stderr-evidence.mjs',
    '../tests/_lib/worktree-guard.mjs', '../tests/health-rules/_mech-handler-bundle.mjs', '../tests/lib/coverage-ledger-run.mjs', '../tests/lib/rules-replay-run.mjs',
    '../tools/8030-manifest-gen.mjs', '../tools/8034-arch-guard.mjs', '../tools/8034-eventbus-baseline.json', '../tools/8036-reg-manifest-check.mjs', '../tools/839-rewind/8002-rewind-core.js',
    // 2026-12-25 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../core/247-ability-context.js', '../core/248-effect-instances.js',
    '../core/250-attack-settle.js', '../modules/369-audio-synth.js', '../modules/369-energy-ult.js',
    '../modules/370-audio-voice.js', '../modules/371-audio-sfx.js', '../render/430-grid-cell-labels.js',
    '../modules/372-voice-catalog.js', '../modules/374-songqingshu-handlers.js', '../ui/743-hanlisa-aim-art.js',
    '../ui/744-bug-unit-chips.js', '../ui/745-bug-error-list.js',
    '../ui/746-main-global-actions.js',
    '../ui/747-main-start-battle.js',
    '../ui/748-main-dom-init.js',
    '../modules/375-tangwenliang-position.js', '../modules/376-hanlisa-burst.js',
    '../modules/377-six-sects-position.js',
    '../modules/378-xiaozhao-qiankun-derived.js',
    // 2026-12-25 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    
    // 2026-12-25 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/_lib/health-assert-base.js',
    // 2026-12-26 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/_lib/board-guard-helpers.mjs', '../tests/energy-ult-case.mjs',
    // 2026-12-28 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../tests/fact-render-audit.mjs', '../tests/params-audit.mjs', '../tests/gate-external-command-census.mjs',
    // 2026-12-28 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../core/259-attack-hit-log.js', '../core/218-state-keys.js',
    // 2026-12-28 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../modules/302-elite-skills.js', '../modules/307-elite-imperial.js', '../modules/308-elite-sixsects.js', '../modules/312-elite-sixsects-pangyuanqiao.js',
    '../modules/314-elite-sixsects-hetaichong.js', '../modules/315-elite-sixsects-tangwenliang.js', '../modules/317-elite-mingjiao.js', '../modules/324-elite-mingjiao-brother-laststand.js',
    '../modules/331-custom-effects.js', '../modules/333-elite-mingjiao-crazy.js', '../modules/334-common-absorb.js', '../modules/337-elite-mingjiao-zhuangzheng.js',
    '../modules/338-elite-mingjiao-pengyingyu.js', '../modules/339-elite-mingjiao-zhangzhong.js', '../modules/340-common-mech-disciples.js', '../modules/341-common-mech-kongzhi.js',
    '../modules/342-elite-sixsects-san-du.js', '../modules/344-common-mech-poison-monk.js', '../modules/345-common-mech-ming-three.js', '../modules/346-elite-sixsects-kongxing.js',
    '../modules/347-elite-sixsects-m97.js', '../modules/348-elite-sixsects-zongweixia.js', '../modules/365-nine-yang-guard.js', '../modules/373-energy-ult.js',
    '../modules/381-effect-blocks.js',
    // 2026-12-29 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../core/261-mechanic-decl-schema.js', '../core/262-declared-blocks-installer.js',
    // 2027-01-01 自动补全：以下 tests 顶层脚本被 run-all.mjs 的 CHECKS/OBSERVES 引用（spawnSync 直跑），漏登则包内套件找不到文件即跳过/报错
    '../core/263-effect-instance-catalog.js',
    // tools（开发工具箱）
    '../tools/8004-toolkit.html', '../tools/8005-toolkit.js',
    '../tools/8006-shop.html', '../tools/8007-ai-pack-config.js', '../tools/8052-server.js',
    '../tools/8009-battle-log-viewer.js', '../tools/8010-hex-dashboard.js',
    '../tools/8011-role-balance.js', '../tools/8017-role-balance-worker.js', '../tools/8018-shared-worker-runner.js', '../tools/8012-role-balance-random.html',
    '../tools/8013-elite-eval.js', '../tools/8014-stats-check.js',
    '../tools/8015-baseline-compare.js', '../tools/8016-lineup-search.js',
    '../tools/8023-param-lab-core.js', '../tools/8024-param-lab-worker.js', '../tools/8025-param-lab-glossary.js',
    // 2026-11-14 移出复制包（本机 node CLI，网页端与网页 AI 都跑不到，只留页面件）：
    //   8020-import-export-check.mjs / 8021-auto-tuner.mjs / 8022-param-lab.mjs
    // 2026-10-18 补登记 126：工具箱「🚨 平衡告警」按钮的实现（102 V6.1.3 挂 module 脚本）
    // 2026-12-26：平衡告警保持原名原功能、入口移入备用工具；顶栏原位置新增「⚡ 能量对照评测」8046
    '../tools/8026-balance-alert.js',
    '../tools/8046-energy-compare.js',
    // 2026-10-22 补登记 127：工具箱共用名单与文案表（112/126/122/116/108 的单一来源；
    // 漏登则包内这些工具 import 断裂）
    '../tools/8027-tool-registry.js',
    // 2026-10-19 补登记 133：dev-index V6.3.17「📖 文档与准则」文本入口的 MD 阅读器
    //（起点读书式阅读页，漏登则包内 dev-index 文档按钮点开 404）
    '../tools/8048-md-reader.html',
    // 2026-10-22 补登记 134/135：创意摸奖（自带元素池 + 手动维护的外部词条池）与参数扫描
    //（135 依赖 123 V1.2.0 的 stages 多关支持；134 只读 content，不跑战斗）
    '../tools/8050-idea-lab.html', '../tools/8053-idea-pool-additions.json',
    // 2026-11-14 移出复制包：8049-fetch-pool.mjs（本机 node 维护脚本，网页端不加载）
    '../tools/8035-param-scan.html',
    // 2026-10-25 补登记：语音解说从主游戏下线，搬到 tools 存档（136 引擎 / 137 设置面板）
    '../tools/8051-voice-commentary.js', '../tools/8037-voice-panel.js',
    // 2026-11-11 弱精英评测从 812 拆出，独立成 802「🐦 弱精英评测」页签（838 弱精英机制贡献单页已下线删除）
    '../tools/8041-weak-elite-eval.js',
    // 2026-11-19 精英评价收口为「⚔ 精英评级」单一入口（851 单榜：交叉对战矩阵 + Bradley-Terry 强度分）。
    //   同日删除 847-templates.json / 848 / 849 / 850 四条登记——旧的模板战力/交叉积分赛/关卡精英评分已下线。
    '../tools/8042-elite-bench.js',
    // 2026-11-10 补登记 831：消融实验室单页（802 备用工具卡片「🧪 消融实验室」直接打开，跑批走 816 V1.22.0
    //   kind:'ablation'，开关 globalThis.MING_ABLATION）。与 833/834/835/838 同类的**页面件**，
    //   属「网页端阅读需要」——漏登则包内工具箱点开这张卡 404。（对照：828/829/830 是本机 node 脚本，
    //   按本表 2026-09-26 定案不纳入、不补登。）
    '../tools/8031-ablation-lab.html',
    // 2026-11-11 删 tools/839-reflect-eval.html：原「🛡️ 弱精英测评」单页已并入 802「🐦 弱精英评测」页签（846）
    // 2026-11-14 移出复制包：build-versioned-site.mjs / check-manifest.mjs（本机 node 构建/自检脚本）
    // 2026-10-22 补登记：AI 工具借用索引（探针 4 件已于 2026-11-14 移出复制包）
    '../tools/TOOL-AI.md',
    // 移除了：52-version-calibrator / 53-dead-code-scanner / 54-filelist-checker（这些工作直接问 AI 更高效）
    // 移除了：100build-5v5.cjs（构建脚本已废弃为 .TXT，不再随包复制）
    // assets（音频资源，不参与 fetch 复制）
    '../assets/sfx_arrow.mp3', '../assets/sfx_fly.mp3',
    '../assets/sfx_melee.mp3', '../assets/sfx_xinai.mp3',
    '../assets/bgm-wuxia.mp3', '../assets/bgm-chinese.mp3',
    '../assets/icon-source.webp',
    // 2026-12-22 角色语音 demo（张无忌/小昭·姊/小昭·妹/韦一笑）
    '../modules/362-voice-lines.js',
    '../assets/voice/zwj_attack_1.wav', '../assets/voice/zwj_attack_2.wav', '../assets/voice/zwj_attack_3.wav',
    '../assets/voice/zwj_kill_1.wav', '../assets/voice/zwj_kill_2.wav', '../assets/voice/zwj_kill_3.wav',
    '../assets/voice/xzz_attack_1.wav', '../assets/voice/xzz_attack_2.wav', '../assets/voice/xzz_attack_3.wav',
    '../assets/voice/xzz_kill_1.wav', '../assets/voice/xzz_kill_2.wav',
    '../assets/voice/xzm_attack_1.wav', '../assets/voice/xzm_attack_2.wav', '../assets/voice/xzm_attack_3.wav',
    '../assets/voice/xzm_kill_1.wav', '../assets/voice/xzm_kill_2.wav',
    '../assets/voice/wyx_attack_1.wav', '../assets/voice/wyx_attack_2.wav', '../assets/voice/wyx_attack_3.wav',
    '../assets/voice/wyx_kill_1.wav', '../assets/voice/wyx_kill_2.wav', '../assets/voice/wyx_kill_3.wav',
    // 根目录（入口与设计文档）
    // 注意：中文文件名（记录-更改履历.md、待办-bug待修.md）在手机上 fetch 会卡住，已从清单剔除
    // 有意不收录：debug-dash.html / hanlisa-grapple-demo.html（本地调试页）、tools/output/*（脚本产物）
    '../index.html', '../dev-index.html',
    // 2026-11-08 补登记 10 个主代码新文件（check-manifest --strict 报出的未登记项）。
    //   漏登 = AI 复制包里这些文件「读取失败(0 字符)」；今后引擎目录新增文件必须同步登记，
    //   verify:tools 已切严格模式，没登记会直接报红。
    // 2026-11-29 删 ui/8001-rewind-panel.js、ui/8002-rewind-core.js：两文件在仓库与磁盘均已不存在（僵尸条目）
    // 2026-11-14 补登记：check-manifest --strict 报出的两个 UI 新文件（海克斯生效态 / 张无忌目标选择器）
    '../ui/723-hex-active.js', '../ui/724-zhang-target-picker.js', '../ui/725-yangxiao-token-picker.js',
    '../modules/336-elite-sixsects-yuanzhen.js', 
     
    '../fx/618-fx-timeline.js', '../fx/619-skill-cues.js', '../fx/620-sword-rain.js', '../fx/621-bagua-unity.js', '../fx/626-ult-cutin.js',
    '../fx/627-ult-cutin-specs.js', '../fx/628-ult-cutin-canvas.js', '../fx/629-ult-cutin-prewarm.js',
    '../infra/112-store-schema.js',
    // 2026-11-29 补登漏收录：三渡独立第8关与新机制文件（清单漏登 → 文件复制器/AI 复制包都发不出去）
    
    
    
    '../modules/366-sixsects-san-du-shared.js', '../modules/367-elite-sixsects-blaze-lion.js', '../modules/368-elite-sixsects-demon-xiexun.js',
    '../modules/343-common-shield-steal.js',
    
    
    
    
    
    '../infra/113-report-scope.js',
    // 2026-11-10 下线存档层：这些文件已从主代码链断开（搬进 archive/），登记在此只为让复制器
    //   能列出「📦 存档」独立组（默认不勾）。不登记则复制器里根本看不到它们，想捡回来时无从下手。
    //   注意：它们**不在**引擎/UI/工具/体检任何一组里，不会随正常包发出。
    ...ARCHIVE_FILES
    // 2026-10-19 移除了 126/127/128/129/131 五个寒离飒·瑟提特效 demo 页的登记：
    //   这五页已移出仓库（搬去同级 _仓库外产物\），清单按旧名 fetch 必 404 → 包内 3 组「读取失败(0 字符)」；
    //   用户拍板「不要了」→ 106 清单 + dev-index 入口一并清除，demo 页不再随包复制
    // 备注：README.md 已不再复制（网页端粘贴不需要它）；其余 MD 文档已归档到 文件汇总20260730/，不参与自动复制
];

// ── 低频文件清单（2026-11-14 老板拍板分「高频/低频」两组）────────────────
// 判据：改代码时是不是「用到才翻」的大件专用件。
//   高频 = 不改它就没法干活的地基（infra/core/modules/player/render/content/index + 常用 ui）；
//   低频 = 功能专一的大文件、空壳、demo，改到那个功能才读。
// 只挑大件 + 空壳，低频占比约 15%（原始总量 160 万字符里约 25 万）。
// 维护纪律：新增「功能专一的大文件」（>15 KB 且平时不翻）往这里加；普通小文件不动，留在高频更安全。
// ── 低频文件清单（2026-11-14 老板拍板：引擎组、UI 组各拆一份「低频」）────────────
// 判据：改代码时「用到才翻」的大件专用件、空壳、开发入口页。其余一律留高频组。
export const ENGINE_LOW_FREQ = new Set([
    '../modules/309-elite-sixsects-zhouzhiruo.js',    // 空壳（由灭绝召唤入场）
    '../dev-index.html',                              // 开发入口（正式入口是 index.html）
      // 31.2 KB 唐文亮七伤/冲刺（配套 fx/616 已在 UI 低频）
    '../modules/319-elite-mingjiao-hanlisa.js',       // 26.9 KB 寒离飒蓄力轰拳（配套 ui/720、fx/615 已在 UI 低频）
    '../ui/730-error-capture.js', '../ui/742-bug-saved-list.js', '../ui/739-bug-record-format.js',                // 52 KB 错误捕获面板（ui/730）（纯调试工具，改战斗逻辑用不到；
    '../modules/361-error-capture-data.js',           // 18 KB 错误捕获切片/报告数据层（ui/730 的从属件，同属纯调试工具）
                                                      //   被 ui/702 顶层 import，从主包拆走后包内会出现「import 指向缺失文件」，
                                                      //   与 ARCHIVE_FILES 同一性质，属预期不是 bug）
    // 2026-11-16 追加：纯呈现/纯翻译层，改战斗逻辑时用不到
    '../render/403-grid-render.js',                   // 34.8 KB 网格渲染
    '../render/416-actions-translate-attack.js', '../render/428-attack-translator-impl.js', '../render/429-attack-entry-effects.js',      // 416 兼容口 + 428 攻击动作文案翻译实现 攻击动作文案翻译
    '../render/407-facts-attack.js'                   // 24.2 KB facts 攻击呈现
]);

export const UI_LOW_FREQ = new Set([
    '../ui/730-error-capture.js', '../ui/742-bug-saved-list.js', '../ui/739-bug-record-format.js',        // 52 KB 错误捕获面板（纯调试 UI，从 modules/303 迁入）
    '../ui/720-hanlisa-aim.js',         // 24 KB 寒离飒蓄力瞄准弹窗入口
    '../ui/726-hanlisa-aim-sfx.js',
    '../ui/727-hanlisa-aim-geom.js',
    '../ui/728-hanlisa-aim-stage.js',
    '../ui/729-hanlisa-aim-view.js',
    '../ui/721-perf-panel.js', '../ui/731-perf-preview.js', '../ui/740-perf-preview-kit.js', '../ui/741-perf-preview-demos.js', '../ui/738-perf-preview-style.js', '../ui/732-bug-panel-kit.js', '../ui/733-log-anchor-controller.js',          // 40.7 KB 8x 参数面板
    '../ui/722-buff-tooltip.js',        // 11.9 KB buff 槽点击弹窗（纯展示，改战斗逻辑用不到）
    // 2026-11-16 追加：UI 外壳/弹窗，改战斗与工具逻辑用不到
    '../ui/705-main-dialogs.js', '../ui/736-battle-report.js',        // 26.7 KB 主界面弹窗
    '../ui/709-ui-controls.js', '../ui/734-lineup-controls.js',         // 24.3 KB 控件外壳
    // fx 专用演出（大件、功能专一，改对应机制才读）
    '../fx/606-fx-dodge-bullet.js',     // 闪避子弹时间
    '../fx/620-dodge-bullet-art.js',    // 闪避子弹时间 DOM 构件
    '../fx/615-fx-hanlisa-burst.js',    // 19.0 KB 轰拳爆发视觉
    '../fx/616-tangwenliang-dash.js',   // 唐文亮冲刺多人推挤
    '../fx/621-dash-art.js',            // 唐文亮冲刺 DOM/克隆/血条构件
    '../fx/607-fx-butterfly-spider.js', // 12.2 KB 蝶变/蛛变全套
    '../fx/604-fx-position-swap.js',    // 14.8 KB 换位/惑心换位/两仪互换
    '../fx/605-fx-push-back.js',        // 5.9 KB 击退/推挤
    '../fx/619-skill-cues.js'           // 14.8 KB 轻量技能演出（吸星/现形/双锤/双面观音/蹦蹦挪位）
]);

// 2026-11-16 新增：播放器低频（整组约 127 KB，切出「不看也能改战斗逻辑」的边角，省 ~4.6 万字节）
//   核心循环（503/504/506/508/509/512）留高频：那是每一帧都在跑的东西。
export const PLAYER_LOW_FREQ = new Set([
    '../player/513-battle-export.js', '../player/514-battle-report-codec.js',       // 22.4 KB 战斗导出/日志落盘
    '../player/510-renderer.js',            // 7.6 KB 渲染器壳
    '../player/511-battle-report.js',       // 6.9 KB 战报文案
    '../player/502-player-buff-ui.js',      // 4.0 KB buff 面板
    '../player/501-player-text.js',         // 3.1 KB 文案表
    '../player/505-player-stage-actions.js',// 2.6 KB 关卡动作
    '../player/507-battle-player-5v5-test.js' // 0.8 KB 入口
]);

// 主题分组：高频三组在前（1/2/3），低频三组在后（4/5/6），再是工具/体检/存档。
// 分组判据（2026-11-16 改）：
//   低频组带 exact: true —— 按「精确文件路径」匹配，803 先做精确匹配、再按目录前缀匹配，
//   所以它们可以安全地排在引擎/播放器/UI 后面，不会被前面的目录前缀抢走。
// 引擎·高频（T0 常驻包，43 个）：引擎大脑，每次改机制都要看的那批。
//   与 tools/8008-default-pack.json 的 t0 同步维护；改一处必须改另一处。
//   拆组原因（2026-11-30）：原来「引擎」组把 infra+core+modules+render+content 全塞一起，
//   点「全选组」会带上 20 多个角色组件；拆成高频/中频后，点「引擎·高频 → 全选组」正好得到 T0 包。
export const ENGINE_HIGH_FREQ = new Set([
    '../infra/101-event-bus.js', '../infra/102-core-utils.js', '../infra/103-clock.js',
    '../infra/104-global-store.js', '../infra/105-fx-signals.js', '../infra/106-battle-enums.js',
    '../infra/107-fact-contract.js', '../infra/108-state-change.js', '../infra/110-view-sheet.js',
    '../infra/111-fx-gate.js', '../infra/112-store-schema.js', '../infra/113-report-scope.js',
    '../core/201-config-5v5.js', '../core/202-unit.js', '../core/203-battle-utils.js',
    '../core/204-buff-system.js', '../core/205-battle-horse.js', '../core/206-battle-runner.js',
    '../core/207-target-strategies.js', '../core/208-registry-elite.js', '../core/209-battle-attack.js', '../core/256-attack-target-prep.js',
    '../core/210-battle-round.js', '../core/255-round-end.js', '../core/211-battle-attack-steps.js', '../core/227-battle-round-prep.js', '../core/212-battle-attack-chain.js',
    '../core/213-battle-attack-edge.js', '../core/214-battle-shared.js', '../core/229-battle-shield-ops.js',
    '../core/230-battle-role-hooks.js', '../core/231-attack-damage.js', '../core/232-unit-kind.js', '../core/233-state-schema-data.js', '../core/234-attack-extra-requests.js', '../core/235-combat-stats.js', '../core/236-stat-mods.js', '../core/237-battle-state-ops.js', '../core/238-position-ops.js', '../core/239-battle-runtime-context.js', '../core/240-effect-registry.js', '../core/241-effect-handlers-impl.js', '../core/242-skill-desc.js', '../core/243-config-validate.js', '../core/244-hero-pools.js', '../core/245-battle-targeting.js', '../core/246-battle-relations.js', '../core/257-attack-select-target.js', '../core/258-attack-hit.js', '../core/249-attack-apply-result.js', '../core/259-attack-group.js', '../core/251-effect-calc-modifiers.js', '../core/252-effect-heal-handlers.js', '../core/253-effect-combat-handlers.js', '../core/254-effect-round-handlers.js', '../core/216-skill-mechanisms.js', '../core/217-effect-handlers.js', '../core/218-state-keys.js',
    '../core/219-mechanic-registry.js', '../core/220-unit-watch.js', '../core/221-registry-dodge.js',
    '../core/222-registry-calc.js', '../core/223-perf-params.js',
    '../content/001-game-data.json', '../content/002-hex-enhance.json',
      '../modules/305-elite-helpers.js',
    '../modules/306-battle-store.js', '../modules/329-buff-tools.js', '../modules/330-battle-init.js'
]);

export const FILE_GROUPS = [
    { name: 'engineHigh', displayName: '引擎核心（必发）', exact: true, prefixes: [...ENGINE_HIGH_FREQ] },
    { name: 'engineMid', displayName: '引擎扩展（角色渲染）', prefixes: ['../infra/', '../core/', '../modules/', '../render/', '../content/', '../index.html', '../dev-index.html'] },
    { name: 'player', displayName: '播放器', prefixes: ['../player/'] },
    { name: 'uiHigh', displayName: 'UI 与特效', prefixes: ['../ui/', '../fx/'] },
    // packSkip: true = 复制器里照常显示、可手动勾选，但 AI 复制包自动跳过（只发高频地基）。
    { name: 'engineLow', displayName: '引擎低频（不随包）', packSkip: true, exact: true, prefixes: [...ENGINE_LOW_FREQ] },
    { name: 'playerLow', displayName: '播放器低频（不随包）', packSkip: true, exact: true, prefixes: [...PLAYER_LOW_FREQ] },
    { name: 'uiLow', displayName: 'UI 低频（不随包）', packSkip: true, exact: true, prefixes: [...UI_LOW_FREQ] },
    { name: 'tools', displayName: '工具', prefixes: ['../tools/'] },
    { name: 'tests', displayName: '体检', prefixes: ['../tests/'] },
    // 2026-11-10 第六类：下线存档层。老板要求——这些「不用了但怕以后要」的东西
    //   既不该进主代码包（拖大），也不该进工具包（工具组本来就太大、更没必要），
    //   所以单开一组，**默认不勾选**，要用时手动勾上发。
    //   必须排在最后；前缀写死 ../archive/，不参与兜底（兜底进第一组＝引擎）。
    { name: 'archive', displayName: '📦 存档（不随包）', prefixes: ['../archive/'] }
];

// 文档组（2026-11-13）：只进「文件复制器」的 📚 文档 组，**不**进 AI 复制包（不进 ALL_PROJECT_FILES）。
// 用途：一次性把所有 .md 连同路径复制出来，丢给网页端判断哪些该删、哪些该留。
// 增删文档时同步这里。
export const DOC_FILES = Object.freeze([
    '../04 网页端协议.md',
    '../README.md',
    '../多会话开工.md',
    '../文件汇总20260730/05 游戏设定 不看不能理解/00 总览.md',
    '../文件汇总20260730/05 游戏设定 不看不能理解/01 海克斯机制详解.md',
    '../文件汇总20260730/05 游戏设定 不看不能理解/02 游戏设定.md',
    '../文件汇总20260730/05 游戏设定 不看不能理解/03 人物设定.md',
    '../文件汇总20260730/05 游戏设定 不看不能理解/04 职业设定.md',
    '../文件汇总20260730/05 游戏设定 不看不能理解/05 游戏流程.md',
    '../文件汇总20260730/05 游戏设定 不看不能理解/06 玩家指南.md',
    '../文件汇总20260730/05 游戏设定 不看不能理解/07 杂谈进阶.md',
    '../文件汇总20260730/05 游戏设定 不看不能理解/08 术语表.md',
    '../文件汇总20260730/10 待办事项和想法优化/00 总览.md',
    '../文件汇总20260730/10 待办事项和想法优化/01 想法和优化.md',
    '../文件汇总20260730/10 待办事项和想法优化/02 事项待办.md',
    '../文件汇总20260730/10 待办事项和想法优化/03 参数体系收敛清单.md',
    '../文件汇总20260730/10 待办事项和想法优化/04-海克斯精英新设计梳理-20261015.md',
    '../文件汇总20260730/10 待办事项和想法优化/05 优化二-B方案-characters单一真源迁移清单.md',
    '../文件汇总20260730/10 待办事项和想法优化/06 GlobalStore-schema化方案.md',
    '../文件汇总20260730/10 待办事项和想法优化/req-tools-stats-fix.md',
    '../文件汇总20260730/10 待办事项和想法优化/spec-stats-audit.md',
    '../文件汇总20260730/10 待办事项和想法优化/tasks-stats-audit.md',
    '../文件汇总20260730/100 资产要保留找机会梳理/00 总览.md',
    '../文件汇总20260730/100 资产要保留找机会梳理/01 核心资产清单.md',
    '../文件汇总20260730/100 资产要保留找机会梳理/02 补充-角色设定.md',
    '../文件汇总20260730/100 资产要保留找机会梳理/03 补充-时序模板.md',
    '../文件汇总20260730/100 资产要保留找机会梳理/04 补充-特效规范.md',
    '../文件汇总20260730/100 资产要保留找机会梳理/05 舞台动作映射.md',
    '../文件汇总20260730/100 资产要保留找机会梳理/06 补充-界面与特效资产快照.md',
    '../文件汇总20260730/11 错题集及履历/00 总览.md',
    '../文件汇总20260730/11 错题集及履历/01 错误与经验库.md',
    '../文件汇总20260730/11 错题集及履历/02 历史履历归档.md',
    '../文件汇总20260730/11 错题集及履历/03 更改履历-20261108.md',
    '../文件汇总20260730/11 错题集及履历/07 本轮改动审核清单-20261107.md',
    '../文件汇总20260730/12 协议与准则/00 总览.md',
    '../文件汇总20260730/12 协议与准则/01 工程决策.md',
    '../文件汇总20260730/12 协议与准则/02 架构决策.md',
    '../文件汇总20260730/12 协议与准则/03 架构终态蓝图.md',
    '../文件汇总20260730/12 协议与准则/04 网页端协议.md',
    '../文件汇总20260730/12 协议与准则/05 IDE协议.md',
    '../文件汇总20260730/12 协议与准则/06 体检协议.md',
    '../文件汇总20260730/12 协议与准则/07 工具协议.md',
    '../文件汇总20260730/12 协议与准则/08 文件协议.md',
    '../文件汇总20260730/12 协议与准则/09 架构铁律13条.md',
    '../文件汇总20260730/12 协议与准则/10 多会话并行协议.md',
    '../文件汇总20260730/12 协议与准则/12 网页端交付规范.md',
    '../文件汇总20260730/200 人物志等延伸内容/00 总览.md',
    '../文件汇总20260730/200 人物志等延伸内容/01 人物志.md',
    '../记录-更改履历.md',
]);


// 主题分析提示词
export const GROUP_PROMPTS = {
    '引擎': {
        before: '请深入分析战斗引擎代码（基础设施、核心战斗、播放器、通用模块、渲染层、游戏内容数据、入口页面）。无需输出详细分析，收到全部代码后直接开始协助开发。',
        after: '战斗引擎代码发送完毕。'
    },
    '引擎核心（必发）': {
        before: '以下是战斗引擎**核心层**（基础设施 infra / 核心战斗 core / 游戏数据 content / 通用模块）：改任何机制都要先读这一层。无需输出详细分析，收到全部代码后直接开始协助开发。',
        after: '引擎核心代码发送完毕。'
    },
    '引擎扩展（角色渲染）': {
        before: '以下是引擎**扩展层**（角色与精英组件 modules、渲染与翻译层 render、入口页面）：改具体角色 / 表现 / 翻译时才需要读，请勿据此判断核心机制缺失。无需输出详细分析，收到全部代码后直接开始协助开发。',
        after: '引擎扩展代码发送完毕。'
    },
    '协议与规范': {
        before: '以下是**网页端协议 + 技术规范**（04 网页端协议 / 09 架构铁律 / 08 文件协议 / 12 网页端交付规范）：请先读完再动手，出「旧→新」清单时必须按交付规范给出《涉及文件清单》，不得只发局部代码。收到后回一句「协议与规范已读」。',
        after: '协议与规范发送完毕。'
    },
    '引擎低频（不随包）': {
        before: '以下是引擎组的**低频文件**（空壳组件、开发入口页）：改到对应功能才需要读，日常开工不必读。请勿据此判断游戏功能存在缺失。无需输出详细分析。',
        after: '引擎低频文件发送完毕。'
    },
    '播放器': {
        before: '请深入分析战斗播放器层（战斗日志播放、攻击组渲染、事件处理、动画调度、结算渲染）。播放器是战斗引擎与画面演出之间的独立子系统，重点理解事件→事实→渲染的链路。无需输出详细分析，收到全部代码后直接开始协助开发。',
        after: '播放器层代码发送完毕。'
    },
    'UI 与特效': {
        before: '请深入分析 UI 与特效代码（血条渲染、弹窗对话框、飘字弹幕、飞箭冲撞、换位击退、子弹时间）。无需输出详细分析，收到全部代码后直接开始协助开发。',
        after: 'UI 与特效代码发送完毕。'
    },
    'UI 低频（不随包）': {
        before: '以下是 UI 组的**低频文件**（蓄力瞄准弹窗、8x 参数面板、倒针面板与核心、闪避子弹时间、轰拳爆发视觉、唐文亮冲刺）：改到对应功能才需要读，日常开工不必读。请勿据此判断游戏功能存在缺失。无需输出详细分析。',
        after: 'UI 低频文件发送完毕。'
    },
    '工具': {
        before: '请深入分析工具箱代码（自动战斗、工具箱UI、日志复盘、海克斯仪表盘、职业平衡分析、精英评测、商店）。无需输出详细分析，收到全部代码后直接开始协助开发。',
        after: '工具箱代码发送完毕。'
    },
    '体检': {
        before: '请深入分析测试与体检代码（健康检查、单元测试、运行时采样、体检规则）。无需输出详细分析，收到全部代码后直接开始协助开发。',
        after: '体检代码发送完毕。'
    },
    // 2026-11-10 下线存档组专用提示词：只有老板手动勾选这一组发出去时才会用到
    '📦 存档（不随包）': {
        before: '以下是本项目**已下线但保留存档**的代码（新手引导 / 开场CG 等，见 archive/README.md 的清单与捡回方法）。这些文件当前**不在运行链上**，请勿据此判断游戏功能存在缺失，也不要主动把它们接回主代码。仅在我明确要求恢复时才使用。',
        after: '存档代码发送完毕。'
    }
};