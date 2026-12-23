// V1.9.5 | 2026-12-23 看板 #371：lexImportSource 改显式上下文栈（code 帧含 brace 深度与 inTemplateExpr 标记 + template 帧）修嵌套模板串 / ${} 插值内嵌套反引号、引号、注释、正则导致的内外串态失步（假绿吞后续真代码 + 内层模板文本泄漏进 masked 假红）；${} 内部 masked 仍按字符串段全掩、clean 保原文，等长保换行；补 9 正反自证；判据/阈值/基线/退码零改、零新增 import。
// V1.9.4 | 2026-12-23 看板 #365：stripComments 同源收口 lexImportSource(code).clean（正则字面量感知，注释等长补空格保偏移/换行，字符串与正则原样保留；不新增跨文件 _lib import，守第 151 轮浏览器双用加载路径边界）；补 9 正反自证；判据/阈值/基线零改。
// V1.9.3 | 2026-12-22 看板 #343：maskStrings 复用 lexImportSource.masked（补正则字面量/字符类/转义/flags 与箭头后正则识别，注释与字符串同掩、普通除法不误判，等长保换行）；补 6 正反自证；判据/阈值/基线零改。
// V1.9.2 | 2026-12-22 看板 #337：collectImports 精确解析 import 声明（先去注释，再在字符串/正则掩码副本上认语法，路径从 clean 同偏移读回；支持命名/默认/默认+命名/命名空间/副作用/表 from，别名记本地绑定；补块注释/行注释/字符串内 3 反例 + 正样本自证）；判据/阈值/基线零改。
// V1.9.1 | 2026-12-21 #277：ruleMultiExport 由「多导出即报」精确化为「多导出且存在未逐导出登记 121 的项才报」（9052/9054/9055/9058/9135 的 13 个次级导出已补登 121/RULE_META，全部覆盖后归零；新增漏登仍会报红）；判据/阈值/基线零改。
// V1.7.7 | 2026-12-21 #254：SCAN_FILES 补登 9184-heal-settlement-hp-consistency.js（治疗吸血结算 HP 与实落数值对账）；判据/阈值/基线零改。
// V1.9.0 | 2026-12-21 #278-#327：新增第二十八~七十七类共 50 项声明式静态契约检查（domains/rule-domains/health-rules/121/RULE_META/8007 路径契约；每项带正样本+反例自证）；判据/阈值/基线零改。
// V1.8.0 | 2026-12-21 #266-#273：新增第二十~二十七类注册/打包一致性静态槽位（域码定义/单文件单规则导出/8007 文件存在与重复/域登记文件存在/121 export 存在/SCAN_FILES 重复/规则漏登 121，均带正反自证）；判据/阈值/基线零改。
// V1.7.9 | 2026-12-21 #265：SCAN_FILES 补登 9185-hp-loss-settlement-consistency.js（伤害结算 hpLossApplied 对账）；判据/阈值/基线零改。
// V1.7.8 | 2026-12-21 #262/#263：新增第十八类「主代码同层文件编号重复」（scanDuplicateLayerNumbers）与第十九类「121 RULE_MODULES.from 文件不存在」（scanRuleModuleMissingFiles，均带正反自证）；判据/阈值/基线零改。
// V1.7.6 | 2026-12-21 #264：新增第十七类「主代码七层反向 import tests/」（scanMainImportsTests，带正反自证；单向依赖红线）；判据/阈值/基线零改。
// V1.7.5 | 2026-12-21 #260/#261：新增第十五类「规则中文 name 重复」（scanRuleNameDuplicates，只扫顶层导出 rule 对象）与第十六类「import 相对路径大小写不符」（checkImportCase + Node 目录项严格比对；带正反自证）；判据/阈值/基线零改。
// V1.7.4 | 2026-12-21 #256：SCAN_FILES 补登 9183-same-round-duplicate-pass.js（普通单位同回合重复 PASS 检测）；判据/阈值/基线零改。
// V1.7.3 | 2026-12-21 #259：新增第十四类「121 RULE_MODULES 重复登记（local / from+export）」（scanRuleModuleRegistryDuplicates，带正反自证；跨文件同名 ruleNNN 属合法别名机制不报）；判据/阈值/基线零改。
// V1.7.2 | 2026-12-21 #258：新增第十三类「主代码文件 VER 常量里的文件名与实际路径不一致」（scanVerPath，带正反自证）；判据/阈值/基线零改。
// V1.7.1 | 2026-12-21 #251：SCAN_FILES 补登 9182-hex-active-damage-heal.js（圣火令主动数值与斩杀落账）；判据/阈值/基线零改。
// V1.7.1 | 2026-12-21 #255：新增第十二类「主代码七层文件缺少 export const VER」（scanHasVer 剥注释后核对，带正反自证；303 注释隔断写法验证放行）；判据/阈值/基线零改。
// V1.7.0 | 2026-12-21 #252：新增第十一类「规则文件契约字段缺失」（scanRuleContract：导出 ruleNNN + group + 中文 name，静态守卫豁免；带正负自证），手动「⚡ 快速静态体检」直接可见；判据/阈值/基线零改。
// V1.6.9 | 2026-12-21 #247：SCAN_FILES 补登 9181-summon-action-rights.js（召唤物行动权与名册一致性）；判据/阈值/基线零改。
// V1.6.8 | 2026-12-21 #245：SCAN_FILES 补登 9180-drop-ledger-consistency.js（掉落账本单调自洽）；判据/阈值/基线零改。
// V1.6.7 | 2026-12-19 看板 #243：① 修枚举拆分后第四类失明——按 106 的 export * 现场 fetch 114/115/116 拼接（106 变空壳后 parseEnumMembers 解析到 0 个、自证报红 3 条）；② 新增第九类「事件总线信号名裸字符串」与第十类「绕过枚举聚合出口直连 114/115/116 子模块」（各带正负自证，判据不放宽）。
// V1.6.6 | 2026-12-07 第333轮 #128：修 5 条体检侧假红（不放宽任何真实拦截）——① 枚举引用检查改在
//   字符串掩码副本上跑：330 的 FACT_TYPES.X 只出现在注释与提示模板串里，不是代码引用，旧版把串内
//   文字当真引用报「未 import/成员未定义」；② 独立 CLI 哨兵（process.argv[1]+import.meta.url+
//   process.exit(1)+导出 scan*）不要求 test 函数——它们由 run-all 直接执行、有真退码，不进回放器，
//   不可能被静默算 pass；929/930/931 三条误报消除。③ SCAN_FILES 补登回放规则 333/334。
// V1.6.5 | 2026-11-30：登记 929/930/931 三个静态守卫到 SCAN_FILES（独立 Node 脚本，非回放规则，
//   不进 121；此处登记只为让 123 扫到它们的语法/import 断裂）。
// V1.6.4 | 2026-11-17 第25轮：新增第八类「体检登记的强制开关主代码没有」（scanForceSwitchDrift）。
//   起因：用户在"按规则体检"勾谢逊/小昭却一个都不强制上场——tests/124 的 RULE_META force 名若拼错，
//   下发 GlobalStore.set(错名) 会被主代码无视、静默失效（第23轮踩过：小昭须下发字符串 sister 而非 true）。
//   这类"体检登记的主代码根本没有"的漂移，静态快检原来 7 类一个都不查（330文件/0条），是"白跑"的一块。
//   判据：扫 124 的 force 名 vs 主代码 modules/330 真实 GlobalStore.get('forceX') —— 登记了却没有即报红；
//   反方向（主代码有但体检未登记）不报——那是工具按需登记，不是错误。带正负自证各一条。
// V1.6.3 | 2026-11-17：回填 914 到 SCAN_FILES
// V1.6.2 | 2026-11-12 合流 D13 二轮：回填 917/918 到 SCAN_FILES
// V1.6.1 | 2026-11-12 合流 D12/D13：回填 4 条规则到 SCAN_FILES
// 不跑游戏，直接 fetch 核心文件做结构性检查：
//   1. 枚举 import 缺失：代码使用了枚举常量（infra/106-battle-enums.js 导出的 13 个）但 import 行缺失
//   2. import 引用断裂：static import 的相对路径指向不存在的文件
//   3. 枚举成员未定义：ENUM.KEY 被引用但 infra/56 的枚举表里没有该键（运行时恒 undefined ⇒ 分支静默失效）
//   4. 去锚定化残留：render/特效层若重新出现已废弃的 fxAnchors 字段即报红（防去锚定化重构回潮）
// 对应需求：实时体检靠阵容触发机制，当轮没触发就 skip；静态快检秒出结构问题，两者互补
// 2026-09-24 补登 core/207-target-strategies.js（选敌策略抽取新文件，原先漏登导致本扫描不覆盖）
// V1.4.9 | ~35000 bytes | 2026-10-26 第 143 轮吸收夜间140：新增第四类「枚举成员未定义」（parseEnumMembers 现场解析 infra/56 为唯一来源 + scanEnumMemberRefs + 三条自证断言），专抓「ENUM.KEY 被引用但键不存在」的静默死分支（正是上游 5818419a 用 BUTTERFLY 顶掉 JAVELIN 的 P0 形态）；回填 158 注册项
// V1.6.0 | 2026-11-10 新增第七类「运行时消息里的悬空文件编号」（scanStaleRuntimeRefs + 三条自证断言）。
//   编号口径：本文件「第 N 类」按 result.slots 的**定义顺序**数（现 7 个槽位），与下方「检查 N」的
//   另一套历史编号不同——两套并存是历史遗留，别把「检查 5」当成「第五类」。
//   起因：排查 tools/819 全崩时，core/216 抛的 `[core/15] 未知顶层机制 type "dotTick"：未在 core/18 注册`
//   里两个编号都不存在（真身 core/216-skill-mechanisms.js / core/219-mechanic-registry.js），
//   照着错误信息去 core/15 找「分发名单」永远找不到，只能先反推编号映射——出故障时指错方向。
//   只锁运行时消息上下文（throw/console.* 所在行），注释侧 268 处历史叙述不纳入（多为 changelog 留痕，
//   塞进棘轮既看不懂也守不住）。锁定后基线为 0，规则无需白名单。
// V1.5.0 | 2026-11-06 D3：SCAN_FILES 退役主代码段——core/infra/modules/player/render/ui/fx 七个目录改为
//   运行期自动发现（Node 走 fs 遍历、浏览器走 manifest.json 全量清单），显式排除 tools/ tests/ content/ 与 dev 页。
//   实测七个目录共 142 个 js/mjs，旧手写清单只覆盖 87 个、漏 55 个（fx/60x-61x、modules/31x-33x、
//   player/504-506/513-514、render/404/405/409-412/414、ui/714/720-722、infra/102/110/111、core/212/213/223 等），
//   这些文件的 import 断裂 / 枚举漏 import 一路都扫不到。tests/ 侧仍保留字面量登记（registration-check.mjs 靠文本对账）。
export const VER = 'tests/9004static-scan.js V1.9.5';

// Node / 浏览器双用判定：自动发现的两套实现（fs 遍历 / manifest.json）与文末 CLI 自举共用这一个开关
export const IS_NODE = typeof process !== 'undefined' && !!(process.versions && process.versions.node);

// 枚举常量名列表（来自 infra/106-battle-enums.js 导出的 13 个枚举对象）
export const ENUM_NAMES = [
    'FACT_TYPES', 'BUFF_TYPES', 'BUFF_SUBTYPES', 'STAGE_ACTION_TYPES',
    'BUFF_EFFECT_TYPES', 'FLY_MODE_TYPES', 'UNIT_EVENT_TYPES',
    'DROP_TYPES', 'FLASH_TYPES', 'CAMP_TYPES', 'ROLE_TYPES',
    'SIGNAL_TYPES', 'STORE_ACTION_TYPES'
];

// 跨文件共享符号清单（非枚举、由特定文件导出、被大量模块消费的全局引用）。
// 来源：主代码侧诊断确认的两类高频缺 import 符号；新增共享容器时在此追加。
// 追加 getUnitCol / getUnitRow：二者由 infra/102-core-utils.js 导出、被 core/03/11/12/14、
// render/32 等广泛消费。2026-09-21 实测 tests/9003health-utils.js 用了却没 import，
// 运行时抛 ReferenceError 让圣火令校验静默失效——属同一类"缺 import"隐患，纳入扫描。
export const SHARED_SYMBOLS = ['eventBus', 'GlobalStore', 'getUnitCol', 'getUnitRow'];

// ============================ 扫描面：主代码自动发现 + tests/ 显式登记 ============================
// 为什么不再手写主代码清单（V1.5.0）：那是一場「补登长跑」——每加一个文件就要人肉往数组里补一行，
//   漏一次就永久静默失覆盖，且没人会回头核对。2026-11-06 实测：七个源码目录共 142 个 js/mjs，
//   旧清单只覆盖 87 个，漏 55 个。
export const SCAN_DIRS = ['core', 'infra', 'modules', 'player', 'render', 'ui', 'fx'];
export const SCAN_EXT = /\.(?:js|mjs)$/;
// 显式排除名单：工具链（tools/）、体检自身（tests/）、非代码数据（content/）、构建产物、开发页（dev-*）
export const SCAN_EXCLUDE = /^(?:tools|tests|content|node_modules|_site|\.git|\.github|dev-|debug)/;
const isExcludedSeg = (s) => SCAN_EXCLUDE.test(s);

// 显式登记项（相对 tests/ 页面路径）：tests/ 自身的 runner / 探针 / 体检规则。
//   registration-check.mjs 靠「本文件文本里是否存在 './health-rules/xxx.js'」对账，
//   故这些路径必须保持字面量，不能改成运行期拼串。
export const SCAN_FILES = [
    // 2026-09-21 扩到体检代码自身：tests/9003health-utils.js 曾漏 import getUnitCol 导致
    // 圣火令校验运行时抛错却静默"通过"——体检代码同样是 JS，同样会缺 import，必须一并扫。
    './9002health-monitor.js', './9003health-utils.js', './9004static-scan.js',
    './9005rule-recipes.js', './9021-baseline.js',
    // 两个活跃 runner 此前漏登（第 23 轮补）：它们同样 import 主代码符号，改名/删除会断裂，
    //   不进清单就扫不到。tools/106 打包清单仍未登记这两个（属工具侧，只报不动）。
    './rules-replay.mjs', './smoke-headless.mjs', './registration-check.mjs', './coverage-report.mjs',
    // 2026-10-21 第 112 轮补登两个新探针（依据第 113 轮沙箱交接规格主线重写）：
    //   xinhun-death-targeted-case.mjs（XIN_HUN_DEATH 定向最小触发用例 + 载荷死字段自证对撞）、
    //   fact-dead-field-scan.mjs（全 fact 载荷死字段普查）。二者 import 引擎符号，漏登则其
    //   import 断裂扫不到。
    './xinhun-death-targeted-case.mjs', './fact-dead-field-scan.mjs',
    // 2026-09-29 新增：skills.params 引擎真读字段漂移守卫。它跨目录 import tools/8025-param-lab-glossary.js，
    //   入册以便本扫描能发现该 import 路径断裂（改名/删除即断裂）。
    './param-read-guard.mjs',
    './health-rules/9177-claw-heal-spam.js', './health-rules/9178-aftermiss.js',
    './health-rules/9006-fortify-timing.js', './health-rules/9007-xuanming-link.js',
    './health-rules/9008-butterfly-stack.js', './health-rules/9009-butterfly-return.js',
    './health-rules/9010-spider-fly-count.js', './health-rules/9011-fortify-overflow.js',
    './health-rules/9012-separator-duplicate.js', './health-rules/9013-claw-damage.js',
    './health-rules/9014-death-effect.js', './health-rules/9015-zhang-switch.js',
    './health-rules/9016-break-def-pos.js', './health-rules/9017-meteor-atk.js',
    './health-rules/9018-kulian-prompt.js', './health-rules/9019-wind-push.js',
    './health-rules/9020-spider-butterfly-target.js',     './health-rules/9179-wei-dodge-cloud.js',
    './health-rules/9180-drop-ledger-consistency.js',
    './health-rules/9181-summon-action-rights.js',
    './health-rules/9182-hex-active-damage-heal.js',
    './health-rules/9183-same-round-duplicate-pass.js',
    './health-rules/9184-heal-settlement-hp-consistency.js',
    './health-rules/9185-hp-loss-settlement-consistency.js',
    './health-rules/9022-zhangsanfeng-fortify-round.js',
    './health-rules/9023-zhangsanfeng-endless-roundstart.js',
    './health-rules/9024-jiuyang-heal-pct.js',
    './health-rules/9050-kongjian-jingang.js',
    './health-rules/9049-tangwenliang-dash.js',
    // 海克斯锦衣卫（2026-11-08）：002 姊/妹强化配置完整性（键集/字段/概率越界）
    './health-rules/9057-hex-enhance-contract.js',
    // 2026-09-21 补登 144（第 2 趟新增时漏登）+ 新增 146
    './health-rules/9025-xinhun-kuaile.js',
    './health-rules/9026-fly-miss-aura.js',
    './health-rules/9027-double-strike.js',
    // 2026-09-21 第 4 趟新增：拒马阵生成/销毁判据（从上到下"本趟新增"逐条登记，别再漏）
    './health-rules/9028-horse-destroy.js',
    // 2026-09-21 第 5 趟新增：carry 五号位队友加成量
    './health-rules/9029-carry-bonus.js',
    // 2026-09-21 第 6 趟新增：圣火令行列选取（cols/rows 重掷 + 百分比与配置一致性）
    './health-rules/9030-holy-flame-cols-rows.js',
    './health-rules/9041-spider-transform-mastery.js',
    './health-rules/9042-lion-grow.js',
    './health-rules/9043-stat-change.js',
    './health-rules/9044-righteous-face.js',
    './health-rules/9045-leech-maxhp.js',
    './health-rules/9046-miejue-redesign.js',
    // 2026-10-13 第 87 轮新增：惑人心智换位配对/自洽/落地判据
    './health-rules/9047-mind-control-swap.js',
    // 2026-09-22 第 7 趟新增：热血奋战攻击回血（回血量取整/上限/重复登记 + 百分比与配置一致性）
    './health-rules/9031-hot-blood-leech.js',
    // 2026-09-22 第 8 趟新增：嗜血狂刀吸血（吸血量取整/比例上限/重复登记 + 百分比与配置一致性）
    './health-rules/9032-bloodthirst-leech.js',
    // 2026-09-22 第 9 趟新增：宋青书性奋授予/消耗配额（配额守恒/同回合重复/越界人名）
    './health-rules/9033-xingfen-extra-attack.js',
    // 2026-09-29 第 43 轮新增：流星溅射成长渲染形态（单位名缺失/同一笔重复渲染/成长量漂移）
    './health-rules/9034-meteor-growth-render.js',
    // 2026-09-29 第 43 轮新增：生生不息回血转永久攻防的**数值**（按 content 公式反推，T4 装饰品的补牙）
    './health-rules/9035-endless-breath-gain.js',
    // 2026-09-29 第 43 轮新增：流星成长渲染形态（⚡ undefined 单位名 / 同一笔渲染两遍）—— 干净树即红，盯既有 bug
    './health-rules/9036-meteor-growth-dup.js',
    './health-rules/9037-desc-truth-drift.js',
    './health-rules/9038-mechanic-install-reconcile.js',
    './health-rules/9048-taunts-integrity.js',
    // 2026-10-26 第143轮：回填 158（第142轮误退役，现改用夜间139重写版 fx 结构判据）
    './health-rules/9039-fact-anchor-align.js',
    // 2026-10-07 新增：韦一笑蝠影汲血吸血（rule106：heal 正整数 / 上限恒等 / 比例上限）
    './health-rules/9040-wei-bloodsiphon.js',
    // 血量/判死/复活：圣火不熄复活闭环（复活量/名单/名额上限）+ 回血家族账目自洽
    './health-rules/9051-hp-death-revive.js',
    // Buff/Debuff 专项：buff 时长递减/到期清理 + 四类乘率加成声明对配置真值（含小昭·姊强化路径）
    './health-rules/9078-buff-lifecycle.js',
    './health-rules/9079-buff-effect-decl.js',
    // 第 186 轮：回合时序 / 目标选择 / 行动顺序（只吃原始 fact 流的结构不变量）
    './health-rules/9059-round-sequence.js',
    './health-rules/9060-target-validity.js',
    './health-rules/9061-action-order.js',
    // 第 191 轮：死亡/复活行动权归属（同回合口径）+ 同回合多段出手计数口径
    './health-rules/9062-death-revive-rights.js',
    './health-rules/9066-multi-attack-count.js',
    // 第 185 轮：角色技能模块（modules/3xx）补盲 —— 周颠癫传染链 / 唐文亮七伤拳 /
    //   彭莹玉双面观音 / 鹤笔翁鹿角杖法 / 成昆混元霹雳劲与幻影治疗
    './health-rules/9067-zhou-dian-crazy-chain.js',
    './health-rules/9068-tangwenliang-qishang.js',
    './health-rules/9069-pengyingyu-doubleface.js',
    './health-rules/9070-hebiweng-hornstrike.js',
    './health-rules/9071-chengkun-phantom.js',
    // 第 187 轮：角色技能模块（modules/3xx）第二批 —— 说不得布袋 / 唐文亮回春·同归于尽 /
    //   张无忌乾坤 / 玄冥毒 DOT / 谢逊狮吼 / 庄铮断锤
    './health-rules/9072-shuobude-bag.js',
    './health-rules/9073-tangwenliang-huichun.js',
    './health-rules/9074-tangwenliang-tonggui.js',
    './health-rules/9075-zhangwuji-qiankun.js',
    './health-rules/9144-xuanming-poison-dot.js',
    './health-rules/9145-xiexun-lion-grow.js',
    './health-rules/9146-xiexun-lion-inspire.js',
    './health-rules/9147-zhuangzheng-duanchui.js',
    // 战报与渲染一致性（分组归属 / 显示取整单一出口 / 飘字与正文同源 / 血量链四处同源 / 组内顺序）
    './health-rules/9063-log-group-consistency.js',
    './health-rules/9064-display-single-exit.js',
    './health-rules/9065-damage-float-same-source.js',
    './health-rules/9076-hp-chain-same-source.js',
    './health-rules/9077-group-entry-order.js',
    './health-rules/9081-cross-group-hp-trajectory.js',
    // 第 187 轮：框架公共层补登记（并行会话已建文件、未登记）
    './health-rules/9052-ally-roster.js',
    './health-rules/9053-ally-anchor-pos.js',
    './health-rules/9054-enemy-stage-roster.js',
    './health-rules/9055-enemy-mix-integrity.js',
    './health-rules/9056-stage3-variant.js',
    './health-rules/9058-damage-precision.js',
    // 第 191 轮补登：229 由并行会话建文件但未登记（逻辑未动）
    './health-rules/9080-buff-permanent.js',
    // 第 193 轮·存活/胜负/回合结算链域（号段 231-236）
    './health-rules/9082-revive-chain.js',
    './health-rules/9083-revive-action-quota.js',
    './health-rules/9084-battle-end-state.js',
    './health-rules/9085-round-settlement-order.js',
    './health-rules/9086-final-unit-consistency.js',
    './health-rules/9087-round-boundary.js',
    // 第 194 轮·存活/胜负/结算链域续（号段 283-288）
    './health-rules/9130-post-death-action.js',
    './health-rules/9131-battle-end-race.js',
    './health-rules/9132-settlement-order.js',
    // 第 195 轮修正：rewind 挪号 253/254（D5）
    './health-rules/9104-rewind-write-surface.js',
    './health-rules/9105-rewind-write-dynamic.js',
    './health-rules/9124-rewind-progress-boundary.js',
    './health-rules/9125-rewind-speed-boundary.js',
    // 第 195 轮仲裁：日志域新件让出 286/287 → D8 271/272
    './health-rules/9122-absorb-summary-same-source.js',
    './health-rules/9123-hidden-renderer-outlets.js',
    // 第 195 轮·D10 续 + D11 控制与意识类（286-293）
    './health-rules/9133-stage-variant-truth.js',
    './health-rules/9134-stage-name-source.js',
    './health-rules/9135-enemy-elite-pos.js',
    './health-rules/9136-control-target-trace.js',
    './health-rules/9137-control-attacker-identity.js',
    './health-rules/9138-control-trace-on-edge.js',
    './health-rules/9139-control-stacking-crazy.js',
    './health-rules/9140-control-cleanup-on-release.js',
    './health-rules/9148-disciple-rebound-account.js',
    './health-rules/9149-control-window-consistency.js',
    './health-rules/9154-hetaichong-liangyi-pair.js',
    './health-rules/9155-hetaichong-mark-lifecycle.js',
    './health-rules/9156-hetaichong-red-swap-account.js',
    './health-rules/9157-mind-swap-bag-exclusion.js',
    './health-rules/9150-damage-printed-vs-hp.js',
    './health-rules/9151-break-def-order-and-zero.js',
    './health-rules/9152-true-splash-display-source.js',
    './health-rules/9153-damage-rounding-granularity.js',
    './health-rules/9088-mod-entry-shape.js',
    './health-rules/9089-decl-vs-ledger.js',
    './health-rules/9090-qiankun-decl-vs-ledger.js',
    './health-rules/9091-qiankun-accumulation.js',
    './health-rules/9092-round-entry-duplicate.js',
    './health-rules/9093-stat-closure.js',
    './health-rules/9118-growth-decl-vs-ledger.js',
    './health-rules/9119-growth-curve-quantity.js',
    './health-rules/9120-panel-stored-vs-ledger.js',
    './health-rules/9121-ttl-expiry-closure.js',
    // 第 192 轮·演出/倒针/回放状态机域（255-258 + 撞号顺延 265-266）
    './health-rules/9106-rewind-silent-switch.js',
    './health-rules/9107-rewind-account-isolation.js',
    './health-rules/9108-rewind-play-from-current.js',
    './health-rules/9109-rewind-state-cleanup.js',
    './health-rules/9116-rewind-settle-same-authority.js',
    './health-rules/9117-heal-amount-same-source.js',
    // 第 D6 域·召唤物/附身/占格（号段 259-264）
    './health-rules/9110-summon-uid-trace.js',
    './health-rules/9111-summon-death-closure.js',
    './health-rules/9112-horse-slot-lifecycle.js',
    './health-rules/9113-butterfly-window-pairing.js',
    './health-rules/9114-butterfly-window-no-action.js',
    './health-rules/9115-lion-grow-timing.js',
    // 第 192 轮·选目标 / 站位 / 落位（号段 243-248）
    './health-rules/9094-move-payload-validity.js',
    './health-rules/9095-push-payload-selfconsistent.js',
    './health-rules/9096-javelin-range-select.js',
    './health-rules/9097-empty-target-explicit.js',
    './health-rules/9098-target-selectable-state.js',
    './health-rules/9099-landing-snapshot-consistency.js',
    // 第 193 轮·选目标与站位（249~252）
    './health-rules/9100-position-bounds-unique.js',
    './health-rules/9101-swap-permutation-closure.js',
    './health-rules/9102-post-swap-followup.js',
    './health-rules/9103-phantom-fact-completeness.js',
    // D9 海克斯 277-280 / D11 294 / D14 919-923 / D6 补盲段 924-928（2026-11-08 补登）
    './health-rules/9126-d9-holy-fire-enhance.js',
    './health-rules/9127-d9-fortify-enhance.js',
    './health-rules/9128-d9-mind-control-enhance.js',
    './health-rules/9129-d9-horse-formation-enhance.js',
    './health-rules/9141-double-face-retarget.js',
    './health-rules/9162-d10-mod-mul-truth.js',
    './health-rules/9163-d10-decl-ledger-mul.js',
    './health-rules/9164-d10-mod-lifecycle.js',
    './health-rules/9165-d10-brother-laststand-ledger.js',
    './health-rules/9166-d10-flyer-kill-growth.js',
    './health-rules/9167-d6-butterfly-host-cleanup.js',
    './health-rules/9168-d6-butterfly-window-payload.js',
    './health-rules/9169-d6-summon-authorship.js',
    './health-rules/9170-d6-summon-death-exit.js',
    './health-rules/9171-d6-roster-stats-purity.js',
    // 静态守卫（独立 Node 脚本，非回放规则，不进 121；只在此登记以便扫语法/import）
    './health-rules/9172-log-push-guard.js',
    './health-rules/9173-state-key-tag-guard.js',
    './health-rules/9174-damage-response-guard.js',
    './health-rules/9175-wipe-must-end.js', './health-rules/9176-death-has-show.js',
    './health-rules/9142-selfcheck-red-path.js', './health-rules/9143-selfcheck-reverse-sample.js',
    './health-rules/9158-rewind-gate-park-runtime.js', './health-rules/9159-rewind-snapshot-restore-runtime.js',
    './health-rules/9160-rewind-cue-interrupt-runtime.js', './health-rules/9161-rewind-fastforward-cancel-runtime.js'
];

// 去锚定化（第 142 轮）后 fxAnchors 字段全仓清零（render/35-*、render/36、player/* 旧飘字通道已迁到 fx:[{kind,amount}]）。
// 原 158 规则靠扫 fxAnchors 防「锚文本不在正文」静默失效，现该字段恒空使其恒返 'skip'（假绿）已退役。
// 此处用一条硬扫取代它：专门盯历史持有 fxAnchors 的渲染/特效层，一旦出现该字段即报红，比 158 的恒 skip 更可靠。
//   不并入上方 SCAN_FILES 的 3 项 import 检查，以免对渲染层引入无关误报。
const FX_ANCHOR_WATCH_FILES = [
    '../render/410-facts-heal.js', '../render/411-facts-misc.js', '../render/408-facts-effect.js',
    '../render/409-facts-control.js', '../render/412-facts-stat.js', '../render/413-generic-renderers.js',
    '../player/501-player-text.js', '../player/503-player-core.js', '../player/508-event-handlers.js', '../player/509-attack-group.js',
    '../core/223-perf-params.js'
];
export function scanDeadFxAnchors(code) {
    // 剥注释后扫，避免注释里提一句触发假红（同 stripComments 口径）
    return /\bfxAnchors\b/.test(stripComments(code));
}

// --- 第七类（按 slots 定义顺序）：运行时消息里的悬空文件编号（V1.6.0）---
// 根因（2026-11-10 实测，排查 tools/819 全崩时当场踩到）：
//   全仓重编号后，注释与**运行时抛出的错误串**里仍留着旧短编号。注释只是脏，
//   但错误串里的旧编号是**在出故障时指错方向**——最要命的一类假信息：
//     core/216-skill-mechanisms.js 抛 `[core/15] 未知顶层机制 type "dotTick"：未在 core/18 注册`，
//     而 core/15、core/18 都不存在（真身 core/216-skill-mechanisms.js / core/219-mechanic-registry.js）。
//     照着它去 core/15 找「分发名单」永远找不到，只能先反推编号映射。
// 判据：**只扫运行时消息上下文**（throw new Error / console.error/warn/log 所在行）里的
//   `层/编号` 引用，若该层没有该编号的文件即报红。
//   为什么不扫注释：注释侧存量 268 处、63 种编号（多为 changelog 里的历史叙述，如「从 core/10 拆出」，
//   属正常留痕）。把 268 条塞进棘轮基线既看不懂也守不住，且噪音会淹没真问题。
//   锁定运行时消息后基线为 0，规则干净、永不需要白名单。
const LAYER_NUM_RE = /\b(infra|core|render|modules|fx|player|ui)\/(\d{1,3})\b/g;
const RUNTIME_MSG_RE = /throw\s+new\s+Error|new\s+Error\s*\(|console\.(?:error|warn|log)\s*\(/;

// layerNums: { core: Set(['201','202',...]), ... } —— 由扫描面文件名现算，不另维护清单
export function scanStaleRuntimeRefs(code, layerNums) {
    const out = [];
    const lines = code.split('\n');
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!RUNTIME_MSG_RE.test(line)) continue;
        // 该行是纯注释则跳过（注释里的历史叙述不算运行时消息）
        const t = line.trim();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) continue;
        LAYER_NUM_RE.lastIndex = 0;
        let m;
        while ((m = LAYER_NUM_RE.exec(line)) !== null) {
            const layer = m[1], num = m[2];
            const set = layerNums[layer];
            if (!set || set.has(num)) continue;
            out.push({ line: i + 1, ref: layer + '/' + num, text: t.slice(0, 120) });
        }
    }
    return out;
}

// 自证：扫描器自身腐烂时先把自己报红（否则规则恒绿＝假绿）
export function selfCheckStaleRuntimeRefs() {
    const fake = {
        core: new Set(['216', '219']),
        infra: new Set(['104'])
    };
    // 合成样本用拼接构造：若写字面量 `core/15`，本文件自身会被本规则扫到（自证样本自伤），
    //   实测就是这么冒出来两条假红的——样本必须拼出来，不能在源码里成形。
    const S = 'core/';
    const bad = 'throw new Error(`[' + S + '15] 未知机制 type X：未在 ' + S + '18 注册`);';
    const good = 'throw new Error(`[' + S + '216] 未知机制 type X：未在 ' + S + '219 注册`);';
    const cmt = '// 历史：从 ' + S + '15 拆出，见 ' + S + '18';
    const probs = [];
    const nBad = scanStaleRuntimeRefs(bad, fake).length;
    if (nBad !== 2) probs.push('合成样本应命中 2 处悬空编号，实际 ' + nBad + ' 处（抽取器已腐烂）');
    const nGood = scanStaleRuntimeRefs(good, fake).length;
    if (nGood !== 0) probs.push('合法编号样本被误报 ' + nGood + ' 处（会制造假红）');
    const nCmt = scanStaleRuntimeRefs(cmt, fake).length;
    if (nCmt !== 0) probs.push('纯注释样本被误报 ' + nCmt + ' 处（注释不该计入）');
    return probs;
}

// --- 第八类：体检登记的强制开关在主代码是否存在（V1.6.4）---
// 根因：tests/124 RULE_META 的 force 名若拼错/过期，下发 GlobalStore.set(错名) 会被主代码无视——
//   勾了规则却一个都不强制上场，规则大面积 skip，用户看到"体检啥也查不到"。静默失效，必须静态拦。
// 判据：登记名（force 值冒号前部分）必须出现在主代码 modules/330 的 GlobalStore.get('forceX') 里。
//   只报"登记了却没有"（真错）；反方向"主代码有但没登记"是工具按需登记，合法，不报。
export function scanForceSwitchDrift(recipeCode, initCode) {
    const out = [];
    if (!recipeCode || !initCode) return ['（自证/取数失败）124 或 330 源码为空，漂移检查未生效'];
    const known = new Set();
    // 正则/文案里的 GlobalStore 也用拼接，避免本文件被"共享符号 import"槽位自伤（stripComments 不剥字符串）
    const G = 'GlobalStore';
    const getRe = new RegExp(G + "\\.get\\(\\s*'([^']+)'\\s*\\)", 'g');
    for (const m of stripComments(initCode).matchAll(getRe)) known.add(m[1]);
    if (known.size === 0) return ['（自证/抽取器腐烂）330 里一个 ' + G + '.get 都没解析到，漂移检查未生效'];
    const seen = new Set();
    for (const m of stripComments(recipeCode).matchAll(/force:\s*'([^']+)'/g)) {
        const name = m[1].split(':')[0];
        if (seen.has(name)) continue;
        seen.add(name);
        if (!known.has(name)) out.push(name + '：124 RULE_META 登记了强制开关，但 modules/330 没有 ' + G + ".get('" + name + "')（下发会被静默忽略）");
    }
    if (seen.size === 0) return ['（自证/抽取器腐烂）124 里一个 force 登记都没解析到，漂移检查未生效'];
    return out;
}

export function selfCheckForceSwitchDrift() {
    const probs = [];
    // ★ 样本必须拼出来：若把 GlobalStore 写成字面量，本文件自身会被"共享符号 import"槽位扫到、自伤报红
    //   （与本文件 selfCheckStaleRuntimeRefs 用 'core/' 拼接避开自伤同一手法）。
    const G = 'GlobalStore';
    const init = 'const a = ' + G + ".get('forceZhang'); const b = " + G + ".get('forceXieXun');";
    const bad = scanForceSwitchDrift("'r': { force: 'forceTypo' }", init);
    const good = scanForceSwitchDrift("'r': { force: 'forceZhang' }", init);
    if (bad.length !== 1 || !bad[0].includes('forceTypo')) probs.push('编造开关名应报 1 条，实际 ' + bad.length + ' 条');
    if (good.length !== 0) probs.push('真实登记的开关被误报 ' + good.length + ' 条');
    const empty = scanForceSwitchDrift('', init);
    if (empty.length === 0) probs.push('源码为空必须报"检查未生效"，不能静默放过');
    return probs;
}

// --- 第九类：事件总线信号名裸字符串（V1.6.7 #243）---
// 项目铁律：信号名一律走 infra/106 的 SIGNAL_TYPES 枚举，禁止裸字符串。
//   为什么静态查：eventBus.on 传字符串字面量这类拼错/改名的裸串不报错，监听器静默永不触发；
//   hook-order-check 只把它当观察项（不计红），这里升级成静态硬拦（只查首参为引号字面量的调用）。
export function scanEventBusLiteral(code) {
    const out = [];
    const re = new RegExp('eventBus\\s*\\.\\s*(on|once|emit|off)\\s*\\(\\s*([\'"`])', 'g');
    let m;
    while ((m = re.exec(code)) !== null) {
        const line = code.slice(0, m.index).split('\n').length;
        out.push({ line, method: m[1] });
    }
    return out;
}

export function selfCheckEventBusLiteral() {
    const probs = [];
    // 样本拼接构造：若本文件正文里出现完整的 eventBus.on + 引号序列，会被本类自伤报红
    const EB = 'eventBus';
    const Q = String.fromCharCode(39);
    const bad = EB + '.on(' + Q + 'notASignal' + Q + ', fn);';
    const good = EB + '.on(SIGNAL_TYPES.HIT_CONFIRMED, fn);';
    if (scanEventBusLiteral(bad).length !== 1) probs.push('裸字符串首参应报 1 条');
    if (scanEventBusLiteral(good).length !== 0) probs.push('枚举常量首参被误报');
    return probs;
}

// --- 第十类：绕过枚举聚合出口直连 114/115/116 子模块（V1.6.7 #243）---
// 106-battle-enums.js V1.18.0 拆分后写明：全仓只认 106 出口，新代码不得直接 import 114/115/116。
//   豁免：106 聚合器本身（export *）与 115/116 的内部层序依赖（层序即依赖序：114←115←116）。
export function scanEnumSubmoduleImport(code, rel) {
    const r = String(rel || '').replace(/\\/g, '/');
    if (/(^|\/)(106-battle-enums|115-enums-mechanic-meta|116-enums-signals)\.js$/.test(r)) return [];
    const out = [];
    const re = /(?:from|import)\s*\(?\s*['"`]([^'"`]+)['"`]/g;
    let m;
    while ((m = re.exec(code)) !== null) {
        const p = m[1];
        if (/(^|\/)(114-enums-core-types|115-enums-mechanic-meta|116-enums-signals)\.js$/.test(p)) out.push(p);
    }
    return [...new Set(out)];
}

export function selfCheckEnumSubmoduleImport() {
    const probs = [];
    // 样本拼接构造：避免本文件正文出现完整的 import-from 字面量，反被 import 引用断裂/本类扫到自伤
    const KW = 'fr' + 'om';
    const SUB = '114-enums-core-types.js';
    const bad = 'import { FACT_TYPES } ' + KW + " '../infra/" + SUB + "';";
    const good = 'import { FACT_TYPES } ' + KW + " '../infra/106-battle-enums.js';";
    if (scanEnumSubmoduleImport(bad, 'modules/999-demo.js').length !== 1) probs.push('直连子模块应报 1 条');
    if (scanEnumSubmoduleImport(good, 'modules/999-demo.js').length !== 0) probs.push('走 106 出口被误报');
    const agg = 'export * ' + KW + " './" + SUB + "';";
    if (scanEnumSubmoduleImport(agg, 'infra/106-battle-enums.js').length !== 0) probs.push('106 聚合器自身被误报');
    const layer = 'import { MECHANIC_TYPES } ' + KW + " './" + SUB + "';";
    if (scanEnumSubmoduleImport(layer, 'infra/115-enums-mechanic-meta.js').length !== 0) probs.push('115 内部层序依赖被误报');
    return probs;
}

// --- 规则 test 返回形状守卫（V1.3.0）---
// 根因：回放器与体检中心只认 `{fail:true,msg}` 这一种形状，返回普通字符串一律算 pass
//   ⇒ 229 曾 156 场假绿、227/228 上线起一直假绿（直接调 .test 是 fail=70/70、回放却 pass=156）。
//   「静默计 pass」比报红危险得多，所以在写规则那一刻就拦，不等实测。
// 判据：test 函数体**顶层**（相对深度 1）的 return 只允许两种形状
//   ① 对象字面量 `{ ... }`（含 {fail:true/false}）②状态词字符串 'skip' / 'pass'
//   其余（普通失败文案字符串、数组 join、模板串、变量）一律报红。
export const LEGAL_TEST_STATUS = ["'skip'", '"skip"', "'pass'", '"pass"'];

// V1.6.6 #128：独立 CLI 哨兵识别——它不进回放器，由 run-all 直接执行、用 process.exit(1) 真退码，
//   不可能被回放器"静默算 pass"（那条假绿通道的前提根本不存在）。四条件同时满足才放行，缺一仍报红：
//   ① process.argv[1] 自执行守卫 ② import.meta.url 自比对 ③ process.exit(1) 真退码 ④ 导出 scan* 扫描函数。
//   只放行"没有 test 函数"这一种形态；有 test 但返回形状错的照旧拦。
export function isStandaloneCliGuard(code) {
    const src = stripComments(code);
    return /process\s*\.\s*argv\s*\[\s*1\s*\]/.test(src)
        && /import\s*\.\s*meta\s*\.\s*url/.test(src)
        && /process\s*\.\s*exit\s*\(\s*1\s*\)/.test(src)
        && /export\s+(?:async\s+)?function\s+scan[A-Za-z0-9_]*\s*\(/.test(src);
}

// --- 第十一类（按 slots 定义顺序）：规则文件契约字段缺失（V1.7.0 #252）---
// 回放规则文件必须导出 ruleNNN 对象，并带 group 与中文 name（9005 配方/报告分组依赖它们）。
// 独立 CLI 静态守卫无规则对象，调用方按 isStandaloneCliGuard 豁免；带正反自证防抽取器自瞎。
export function scanRuleContract(code) {
    const src = stripComments(code);
    const missing = [];
    if (!/export\s+(?:const|let|var)\s+rule\d+\s*=/.test(src) && !/export\s+(?:async\s+)?function\s+rule\d+\s*\(/.test(src)) missing.push('export ruleNNN');
    if (!/^\s*group:\s*['"][^'"]+['"]/m.test(src)) missing.push('group');
    if (!/^\s*name:\s*['"][^'"]*[\u4e00-\u9fff][^'"]*['"]/m.test(src)) missing.push('中文 name');
    return missing;
}

export function selfCheckRuleContract() {
    const good = "export const rule999 = {\n    group: '示例',\n    name: '示例规则(回归)',\n    test() { return 'skip'; }\n};";
    const probs = [];
    const ok = scanRuleContract(good);
    if (ok.length) probs.push('正样本误报：' + ok.join(','));
    const bads = [
        [good.replace(/^\s*group:.*\n/m, ''), 'group'],
        [good.replace('export const rule999 = {', 'const rule999 = {'), 'export ruleNNN'],
        [good.replace("name: '示例规则(回归)'", "name: 'demo'"), '中文 name'],
    ];
    for (const [bad, token] of bads) {
        const got = scanRuleContract(bad);
        if (!got.some(x => x.includes(token))) probs.push(`反例未红（缺 ${token}）：` + JSON.stringify(got));
    }
    return probs;
}

// --- 第十二类：主代码七层文件缺少 export const VER（V1.7.1 #255）---
// 303 的 `export // 注释\nconst VER = ...` 语法合法，必须剥注释后再匹配；注释里写 VER 不算。
export function scanHasVer(code) {
    return /export\s+const\s+VER\b/.test(stripComments(code));
}

export function selfCheckHasVer() {
    const probs = [];
    if (!scanHasVer("export // 注释\nconst VER = 'x V1.0.0';")) probs.push('正样本（注释隔断的 export const VER）被误报');
    if (scanHasVer("// export const VER = 'x';\nconst x = 1;")) probs.push('反例未红（注释里的 export const VER 被当成真导出）');
    if (scanHasVer('const VER = "x";')) probs.push('反例未红（缺 export 被放过）');
    return probs;
}

// --- 第十三类：主代码文件 VER 常量里的文件名与真实路径不一致（V1.7.2 #258）---
// 复制改名文件后常漏改 VER 前缀；取 VER 字符串首个空白前 token 的 basename 与真实文件名比对。
export function scanVerPath(code, rel) {
    const src = stripComments(code);
    const m = src.match(/export\s+const\s+VER\s*=\s*(['"`])([^'"`]+)\1/);
    if (!m) return null;
    const val = m[2].trim();
    const token = (val.split(/\s+/)[0] || '').replace(/\\/g, '/');
    const declared = token.split('/').pop().replace(/\.(?:js|mjs)$/i, '');
    const actual = String(rel).replace(/\\/g, '/').split('/').pop().replace(/\.(?:js|mjs)$/i, '');
    if (!declared) return val;
    return declared === actual ? null : val;
}

export function selfCheckVerPath() {
    const probs = [];
    if (scanVerPath("export const VER = 'modules/123-foo.js V1.0.0';", '../modules/123-foo.js') !== null) probs.push('正样本（路径文件名一致）被误报');
    if (scanVerPath("export const VER = 'foo V1.0.0';", '../modules/foo.js') !== null) probs.push('正样本（无目录仅 basename 一致）被误报');
    if (scanVerPath("export // 注释\nconst VER = 'modules/123-foo.js V1.0.0';", '../modules/123-foo.js') !== null) probs.push('正样本（注释隔断写法）被误报');
    if (scanVerPath("export const VER = 'modules/999-bar.js V1.0.0';", '../modules/123-foo.js') === null) probs.push('反例未红（VER 文件名与真实路径不一致被放过）');
    return probs;
}

// --- 第十四类：121 RULE_MODULES 重复登记（V1.7.3 #259）---
// 跨文件导出同名 ruleNNN 是合法别名机制（9002 用 namespace import + local 绑定），不能报；
// 真正危险的是 RULE_MODULES 里 local 重名（RULE_BINDINGS 静默覆盖）或 from+export 重复登记（同规则跑两遍）。
export function scanRuleModuleRegistryDuplicates(source) {
    const src = stripComments(String(source || ''));
    const a = src.indexOf('const RULE_MODULES = [');
    if (a < 0) return ['未找到 RULE_MODULES 表（抽取锚点失配）'];
    const b = src.indexOf('];', a);
    const seg = src.slice(a, b < 0 ? src.length : b);
    const re = /\{\s*local:\s*['"]([^'"]+)['"]\s*,\s*from:\s*['"]([^'"]+)['"]\s*,\s*export:\s*['"]([^'"]+)['"]\s*\}/g;
    const rows = [];
    let m;
    while ((m = re.exec(seg))) rows.push({ local: m[1], from: m[2], ex: m[3] });
    if (!rows.length) return ['RULE_MODULES 解析到 0 行（抽取器失明）'];
    const issues = [];
    const byLocal = new Map();
    const byTarget = new Map();
    for (const r of rows) {
        if (!byLocal.has(r.local)) byLocal.set(r.local, []);
        byLocal.get(r.local).push(r.from);
        const tk = r.from + '#' + r.ex;
        if (!byTarget.has(tk)) byTarget.set(tk, []);
        byTarget.get(tk).push(r.local);
    }
    for (const [k, v] of byLocal) if (v.length > 1) issues.push('121 RULE_MODULES 重复 local「' + k + '」：' + v.join('、') + '（后者会静默覆盖前者绑定）');
    for (const [k, v] of byTarget) if (v.length > 1) issues.push('121 RULE_MODULES 重复登记同一规则 ' + k + '：local ' + v.join('、') + '（同规则会被跑两遍）');
    return issues;
}

export function selfCheckRuleRegistryDup() {
    const probs = [];
    const good = "const RULE_MODULES = [\n { local: 'rule1', from: 'health-rules/mock-a.js', export: 'rule9' },\n { local: 'rule2', from: 'health-rules/mock-b.js', export: 'rule9' },\n];";
    if (scanRuleModuleRegistryDuplicates(good).length) probs.push('正样本（跨文件同 export、local 不同）被误报');
    const d1 = "const RULE_MODULES = [\n { local: 'rule1', from: 'health-rules/mock-a.js', export: 'rule1' },\n { local: 'rule1', from: 'health-rules/mock-b.js', export: 'rule2' },\n];";
    if (!scanRuleModuleRegistryDuplicates(d1).some(x => x.includes('重复 local'))) probs.push('反例未红（重复 local 被放过）');
    const d2 = "const RULE_MODULES = [\n { local: 'rule1', from: 'health-rules/mock-a.js', export: 'rule1' },\n { local: 'rule2', from: 'health-rules/mock-a.js', export: 'rule1' },\n];";
    if (!scanRuleModuleRegistryDuplicates(d2).some(x => x.includes('重复登记同一规则'))) probs.push('反例未红（from+export 重复登记被放过）');
    if (!scanRuleModuleRegistryDuplicates('const x = 1;').some(x => x.includes('未找到'))) probs.push('反例未红（缺 RULE_MODULES 表被放过）');
    return probs;
}

// --- 第十五类：health-rules 规则中文 name 重复（V1.7.5 #260）---
// 只取每个规则文件顶层 export const ruleNNN = { ... } 对象里的首个 name（不扫 helper 对象）；
// 同名会让体检报告聚合时把两条规则混成一条，排查时无法区分是谁红。
export function scanRuleNameDuplicates(entries) {
    const byName = new Map();
    for (const { rel, code } of entries || []) {
        const src = stripComments(String(code || ''));
        const blockRe = /export\s+const\s+rule\d+\s*=\s*\{[\s\S]*?^\};/gm;
        let bm;
        while ((bm = blockRe.exec(src))) {
            const nm = bm[0].match(/^\s*name:\s*(['"])([^'"]+)\1/m);
            if (!nm) continue;
            const name = nm[2];
            if (!byName.has(name)) byName.set(name, []);
            byName.get(name).push(rel);
        }
    }
    const issues = [];
    for (const [name, files] of byName) {
        if (files.length > 1) issues.push('规则中文 name 重复「' + name + '」：' + [...new Set(files)].join('、') + '（报告聚合会混淆）');
    }
    return issues;
}

export function selfCheckRuleNameDuplicates() {
    const probs = [];
    const mk = (rel, nm) => ({ rel, code: "export const rule1 = {\n    group: '示例',\n    name: '" + nm + "',\n    test() { return 'skip'; }\n};" });
    if (scanRuleNameDuplicates([mk('a.js', '规则甲'), mk('b.js', '规则乙')]).length) probs.push('正样本（不同 name）被误报');
    const dup = scanRuleNameDuplicates([mk('a.js', '规则甲'), mk('b.js', '规则甲')]);
    if (!dup.some(x => x.includes('规则甲') && x.includes('a.js') && x.includes('b.js'))) probs.push('反例未红（重复 name 未报出值与文件名）');
    return probs;
}

// --- 第十六类：import 相对路径大小写与真实目录项不一致（V1.7.5 #261）---
// 仅比对大小写：某一段目录项精确匹配 → 通过；否则存在大小写不敏感同名项 → 报大小写不符；
// 完全不存在 → 返回 null（由 importRef 的 HTTP 404 负责，不重复报）。
export function checkImportCase(relSpec, startParts, listDir) {
    const parts = Array.isArray(startParts) ? startParts.slice() : [];
    const declared = [];
    for (const seg of String(relSpec || '').replace(/\\/g, '/').split('/')) {
        if (!seg || seg === '.') continue;
        if (seg === '..') { if (parts.length) parts.pop(); declared.push(seg); continue; }
        declared.push(seg);
        const entries = listDir(parts.slice());
        if (!Array.isArray(entries)) return null;
        if (entries.includes(seg)) { parts.push(seg); continue; }
        const ci = entries.find(e => e.toLowerCase() === seg.toLowerCase());
        if (!ci) return null;
        parts.push(ci);
        return '相对路径大小写不符：' + declared.join('/') + '（实际目录项为 ' + ci + '，真实路径 ' + parts.join('/') + '）';
    }
    return null;
}

export function selfCheckImportCase() {
    const probs = [];
    const map = { '/': ['core'], '/core': ['123-foo.js'] };
    const listDir = parts => map['/' + parts.join('/')] || null;
    if (checkImportCase('../core/123-foo.js', [], listDir) !== null) probs.push('正样本（大小写一致）被误报');
    const bad = checkImportCase('../Core/123-foo.js', [], listDir);
    if (!bad || !bad.includes('大小写不符') || !bad.includes('core')) probs.push('反例未红（目录大小写不符被放过）');
    if (checkImportCase('../nope/123-foo.js', [], listDir) !== null) probs.push('不存在路径不应由大小写检查报（交给 importRef）');
    return probs;
}

// --- 第十七类：主代码七层反向 import tests/（V1.7.6 #264）---
export function scanMainImportsTests(code, rel) {
    if (!/^\.\.\/(?:core|infra|modules|player|render|ui|fx)\//.test(String(rel || ''))) return [];
    const src = stripComments(code);
    const out = [];
    const re = /\b(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]*tests\/[^'"]*)['"]/g;
    let m;
    while ((m = re.exec(src))) out.push(m[1]);
    return out;
}

export function selfCheckMainImportsTests() {
    const probs = [];
    const q = String.fromCharCode(39);
    if (scanMainImportsTests('import { a } from ' + q + '../core/123-x.js' + q + ';', '../core/123-foo.js').length) probs.push('正样本（主代码 import 主代码）被误报');
    const bad = scanMainImportsTests('import { a } from ' + q + '../tests/999-x.js' + q + ';', '../core/123-foo.js');
    if (!bad.length) probs.push('反例未红（主代码反向 import tests/ 被放过）');
    if (scanMainImportsTests('import { a } from ' + q + '../tests/999-x.js' + q + ';', '../tests/999-x.js').length) probs.push('体检代码 import tests/ 不应报');
    return probs;
}

// --- 第十八类：主代码七层同层文件编号重复（V1.7.7 #262）---
export function scanDuplicateLayerNumbers(rels) {
    const map = new Map();
    for (const rel of rels || []) {
        const s = String(rel).replace(/\\/g, '/').replace(/^\.\.\//, '');
        const m = s.match(/^(core|infra|modules|player|render|ui|fx)\/(\d{1,3})[^/]*$/);
        if (!m) continue;
        const key = m[1] + '/' + m[2];
        if (!map.has(key)) map.set(key, new Set());
        map.get(key).add(s.split('/').pop());
    }
    const issues = [];
    for (const [key, names] of map) {
        if (names.size > 1) issues.push('主代码同层编号重复 ' + key + '：' + [...names].join('、') + '（同层两个文件共用编号前缀，易被误认同一文件）');
    }
    return issues;
}

export function selfCheckDuplicateLayerNumbers() {
    const probs = [];
    if (scanDuplicateLayerNumbers(['../core/204-a.js', '../core/205-b.js', '../modules/204-c.js']).length) probs.push('正样本（跨层同号/同层异号）被误报');
    const bad = scanDuplicateLayerNumbers(['../core/204-a.js', '../core/204-b.js']);
    if (!bad.some(x => x.includes('core/204') && x.includes('204-a.js') && x.includes('204-b.js'))) probs.push('反例未红（同层同号重复未报出文件）');
    return probs;
}

// --- 第十九类：121 RULE_MODULES.from 指向文件存在性（V1.7.7 #263）---
export function scanRuleModuleMissingFiles(source, existingRelSet) {
    const src = stripComments(String(source || ''));
    const a = src.indexOf('const RULE_MODULES = [');
    if (a < 0) return ['未找到 RULE_MODULES 表（抽取锚点失配）'];
    const b = src.indexOf('];', a);
    const seg = src.slice(a, b < 0 ? src.length : b);
    const re = /\bfrom:\s*['"]([^'"]+)['"]/g;
    const froms = [];
    let m;
    while ((m = re.exec(seg))) froms.push(m[1]);
    if (!froms.length) return ['RULE_MODULES 解析到 0 条 from（抽取器失明）'];
    const norm = p => String(p).replace(/\\/g, '/').replace(/^\.\//, '');
    const set = new Set([...(existingRelSet || [])].map(norm));
    const issues = [];
    for (const f of [...new Set(froms)]) {
        if (!set.has(norm(f))) issues.push('121 RULE_MODULES.from 指向不存在文件：' + f + '（登记失效会静默漏跑规则）');
    }
    return issues;
}

export function selfCheckRuleModuleMissingFiles() {
    const probs = [];
    const good = "const RULE_MODULES = [\n { local: 'rule1', from: 'health-rules/mock-a.js', export: 'rule1' },\n];";
    if (scanRuleModuleMissingFiles(good, new Set(['health-rules/mock-a.js'])).length) probs.push('正样本（from 文件存在）被误报');
    if (!scanRuleModuleMissingFiles(good, new Set()).some(x => x.includes('health-rules/mock-a.js'))) probs.push('反例未红（from 指向不存在文件被放过）');
    if (!scanRuleModuleMissingFiles('const x = 1;', new Set()).some(x => x.includes('未找到'))) probs.push('反例未红（缺 RULE_MODULES 表被放过）');
    return probs;
}

// --- 第二十~二十七类（V1.8.0 #266-#273）：注册/打包静态一致性 ---
function normRegPath(p) { return String(p || '').replace(/\\/g, '/').replace(/^\.\//, ''); }

export function parseRuleModuleRows(source) {
    const src = stripComments(String(source || ''));
    const a = src.indexOf('const RULE_MODULES = [');
    if (a < 0) return null;
    const b = src.indexOf('];', a);
    const seg = src.slice(a, b < 0 ? src.length : b);
    const re = /\{\s*local:\s*['"]([^'"]+)['"]\s*,\s*from:\s*['"]([^'"]+)['"]\s*,\s*export:\s*['"]([^'"]+)['"]\s*\}/g;
    const rows = [];
    let m;
    while ((m = re.exec(seg))) rows.push({ local: m[1], from: m[2], ex: m[3] });
    return rows;
}

// 第二十类：rule-domains.json 域码必须在 domains.json 已定义（#266）
export function scanRuleDomainCodes(domainsSrc, ruleDomainsSrc) {
    let d, rd;
    try { d = JSON.parse(domainsSrc); rd = JSON.parse(ruleDomainsSrc); }
    catch (e) { return ['域注册 JSON 解析失败：' + (e.message || e)]; }
    const valid = new Set(((d && d.domains) || []).map(x => x && x.id).filter(Boolean));
    const files = (rd && rd.files) || {};
    const issues = [];
    if (!valid.size) issues.push('domains.json 未解析到任何域 id（抽取器失明）');
    if (!Object.keys(files).length) issues.push('rule-domains.json 未解析到任何登记文件（抽取器失明）');
    for (const [file, code] of Object.entries(files)) {
        if (!valid.has(code)) issues.push('rule-domains.json 域码未定义：' + file + ' → ' + String(code));
    }
    return issues;
}

export function selfCheckRuleDomainCodes() {
    const probs = [];
    const dom = JSON.stringify({ domains: [{ id: 'D1' }] });
    if (scanRuleDomainCodes(dom, JSON.stringify({ files: { 'a.js': 'D1' } })).length) probs.push('正样本（域码已定义）被误报');
    if (!scanRuleDomainCodes(dom, JSON.stringify({ files: { 'a.js': 'D99' } })).some(x => x.includes('D99'))) probs.push('反例未红（未定义域码被放过）');
    if (!scanRuleDomainCodes('{bad', '{}').some(x => x.includes('解析失败'))) probs.push('反例未红（坏 JSON 被放过）');
    return probs;
}

// 第二十一类：health-rules 多规则导出必须逐导出登记 121 RULE_MODULES（#267；#277 精确化）
export function scanRuleMultiExports(ruleEntries, registrySource) {
    const rows = registrySource === undefined ? null : parseRuleModuleRows(registrySource);
    if (registrySource !== undefined && !rows) return ['未找到 RULE_MODULES 表（抽取锚点失配）'];
    const coveredByFile = new Map();
    if (rows) {
        for (const r of rows) {
            const k = normRegPath(r.from);
            if (!coveredByFile.has(k)) coveredByFile.set(k, new Set());
            coveredByFile.get(k).add(r.ex);
        }
    }
    const issues = [];
    for (const { rel, code } of ruleEntries || []) {
        const src = stripComments(String(code || ''));
        const names = [...new Set([...src.matchAll(/\bexport\s+(?:const|let|var)\s+(rule\d+)\b/g)].map(m => m[1]))];
        if (names.length <= 1) continue;
        if (rows) {
            const covered = coveredByFile.get(normRegPath(rel)) || new Set();
            const uncovered = names.filter(n => !covered.has(n));
            if (!uncovered.length) continue;
            issues.push(rel + ' 多规则导出但未逐导出登记 121 RULE_MODULES：' + uncovered.join('、') + '（漏登导出的规则会在浏览器监测漏跑）');
        } else {
            issues.push(rel + ' 导出多个规则：' + names.join('、') + '（121 按 export 名显式登记，请核对是否漏登）');
        }
    }
    return issues;
}

export function selfCheckRuleMultiExports() {
    const probs = [];
    const multi = [{ rel: 'health-rules/mock-b.js', code: 'export const rule1 = {};\nexport const rule2 = {};' }];
    const regAll = "const RULE_MODULES = [\n"
        + "    { local: 'rule1', from: 'health-rules/mock-b.js', export: 'rule1' },\n"
        + "    { local: 'rule2', from: 'health-rules/mock-b.js', export: 'rule2' }\n"
        + "];";
    const regMissing = "const RULE_MODULES = [\n"
        + "    { local: 'rule1', from: 'health-rules/mock-b.js', export: 'rule1' }\n"
        + "];";
    if (scanRuleMultiExports([{ rel: 'health-rules/mock-a.js', code: 'export const rule1 = {};' }], regMissing).length) probs.push('正样本（单导出）被误报');
    if (!scanRuleMultiExports(multi, regMissing).some(x => x.includes('rule2'))) probs.push('反例未红（多导出漏登次级导出被放过）');
    if (scanRuleMultiExports(multi, regAll).length) probs.push('正样本（多导出全部逐项登记）被误报');
    return probs;
}

// 第二十二类：8007 打包清单 tests 条目存在性（#268）
export function extractPackTestPaths(source) {
    const src = String(source || '');
    const out = [];
    const re = /['"](\.\.\/tests\/[^'"\r\n]+)['"]/g;
    let m;
    while ((m = re.exec(src))) out.push(m[1]);
    return out;
}

export function scanPackMissingFiles(paths, existsSet) {
    const list = [...new Set(paths || [])];
    if (!list.length) return ['8007 打包清单未解析到 tests 条目（抽取器失明）'];
    const issues = [];
    for (const p of list) if (!existsSet || !existsSet.has(p)) issues.push('8007 打包清单指向不存在文件：' + p);
    return issues;
}

export function selfCheckPackMissingFiles() {
    const probs = [];
    const src = "const a = ['../tests/mock-a.js', '../tests/mock-b.mjs'];";
    const paths = extractPackTestPaths(src);
    if (paths.length !== 2) probs.push('正样本抽取数量不符：' + paths.length);
    if (scanPackMissingFiles(paths, new Set(paths)).length) probs.push('正样本（条目存在）被误报');
    if (!scanPackMissingFiles(paths, new Set(['../tests/mock-a.js'])).some(x => x.includes('mock-b.mjs'))) probs.push('反例未红（缺失条目被放过）');
    if (!scanPackMissingFiles([], new Set()).some(x => x.includes('失明'))) probs.push('反例未红（解析 0 条未报失明）');
    return probs;
}

// 第二十三类：rule-domains.json 登记规则文件必须存在（#269）
export function scanRuleDomainFilesMissing(ruleDomainsSrc, existingBasenames) {
    let rd;
    try { rd = JSON.parse(ruleDomainsSrc); } catch (e) { return ['rule-domains.json 解析失败：' + (e.message || e)]; }
    const files = (rd && rd.files) || {};
    if (!Object.keys(files).length) return ['rule-domains.json 未解析到登记文件（抽取器失明）'];
    const have = new Set([...(existingBasenames || [])].map(String));
    const issues = [];
    for (const f of Object.keys(files)) if (!have.has(f)) issues.push('rule-domains.json 登记了不存在的规则文件：' + f);
    return issues;
}

export function selfCheckRuleDomainFilesMissing() {
    const probs = [];
    const rd = JSON.stringify({ files: { 'a.js': 'D1' } });
    if (scanRuleDomainFilesMissing(rd, new Set(['a.js'])).length) probs.push('正样本（登记文件存在）被误报');
    if (!scanRuleDomainFilesMissing(rd, new Set(['b.js'])).some(x => x.includes('a.js'))) probs.push('反例未红（死登记文件被放过）');
    return probs;
}

// 第二十四类：121 RULE_MODULES 的 export 名必须在目标规则文件真实导出（#270）
export function scanRuleModuleExports(source, ruleEntries) {
    const rows = parseRuleModuleRows(source);
    if (!rows) return ['未找到 RULE_MODULES 表（抽取锚点失配）'];
    if (!rows.length) return ['RULE_MODULES 解析到 0 行（抽取器失明）'];
    const map = new Map();
    for (const { rel, code } of ruleEntries || []) map.set(normRegPath(rel), stripComments(String(code || '')));
    const issues = [];
    for (const r of rows) {
        const code = map.get(normRegPath(r.from));
        if (code === undefined) continue; // 缺文件由 ruleModuleFileMissing 负责
        const re = new RegExp('export\\s+(?:const|let|var)\\s+' + r.ex + '\\b|export\\s+(?:async\\s+)?function\\s+' + r.ex + '\\b|export\\s*\\{[^}]*\\b' + r.ex + '\\b');
        if (!re.test(code)) issues.push('121 RULE_MODULES export 不存在：' + r.from + ' 未导出 ' + r.ex + '（登记失效会静默漏跑）');
    }
    return issues;
}

export function selfCheckRuleModuleExports() {
    const probs = [];
    const good = "const RULE_MODULES = [{ local: 'rule1', from: 'health-rules/mock-a.js', export: 'rule1' }];";
    const entries = [{ rel: './health-rules/mock-a.js', code: 'export const rule1 = {};' }];
    if (scanRuleModuleExports(good, entries).length) probs.push('正样本（export 真实存在）被误报');
    if (!scanRuleModuleExports(good, [{ rel: './health-rules/mock-a.js', code: 'export const other = {};' }]).some(x => x.includes('rule1'))) probs.push('反例未红（export 名不存在被放过）');
    return probs;
}

// 第二十五类：8007 打包清单条目重复（#271）
export function scanPackDuplicatePaths(paths) {
    const seen = new Set(), dup = new Set();
    for (const p of paths || []) { if (seen.has(p)) dup.add(p); else seen.add(p); }
    const issues = [];
    for (const p of dup) issues.push('8007 打包清单重复条目：' + p);
    if (!seen.size) issues.push('8007 打包清单未解析到 tests 条目（抽取器失明）');
    return issues;
}

export function selfCheckPackDuplicatePaths() {
    const probs = [];
    if (scanPackDuplicatePaths(['../tests/a.js', '../tests/b.js']).length) probs.push('正样本（无重复）被误报');
    if (!scanPackDuplicatePaths(['../tests/a.js', '../tests/a.js']).some(x => x.includes('../tests/a.js'))) probs.push('反例未红（重复条目被放过）');
    return probs;
}

// 第二十六类：9004 SCAN_FILES 重复条目（#272）
export function scanDuplicateScanFiles(source) {
    const src = stripComments(String(source || ''));
    const a = src.indexOf('export const SCAN_FILES = [');
    if (a < 0) return ['未找到 SCAN_FILES（抽取锚点失配）'];
    const b = src.indexOf('];', a);
    const seg = src.slice(a, b < 0 ? src.length : b);
    const seen = new Set(), dup = new Set();
    const re = /['"]([^'"]+)['"]/g;
    let m;
    while ((m = re.exec(seg))) { if (seen.has(m[1])) dup.add(m[1]); else seen.add(m[1]); }
    if (!seen.size) return ['SCAN_FILES 解析到 0 条（抽取器失明）'];
    const issues = [];
    for (const p of dup) issues.push('9004 SCAN_FILES 重复条目：' + p);
    return issues;
}

export function selfCheckDuplicateScanFiles() {
    const probs = [];
    const good = "export const SCAN_FILES = [ './a.js', './b.js' ];";
    if (scanDuplicateScanFiles(good).length) probs.push('正样本（SCAN_FILES 无重复）被误报');
    const bad = "export const SCAN_FILES = [ './a.js', './a.js' ];";
    if (!scanDuplicateScanFiles(bad).some(x => x.includes('a.js'))) probs.push('反例未红（SCAN_FILES 重复条目被放过）');
    if (!scanDuplicateScanFiles('const x = 1;').some(x => x.includes('未找到'))) probs.push('反例未红（缺 SCAN_FILES 被放过）');
    return probs;
}

// 第二十七类：导出了 ruleNNN 的规则文件必须在 121 RULE_MODULES 登记（#273）
export function scanRuleUnregistered(ruleEntries, registrySource) {
    const rows = parseRuleModuleRows(registrySource);
    if (!rows) return ['未找到 RULE_MODULES 表（抽取锚点失配）'];
    if (!rows.length) return ['RULE_MODULES 解析到 0 行（抽取器失明）'];
    const registered = new Set(rows.map(r => normRegPath(r.from)));
    const issues = [];
    for (const { rel, code } of ruleEntries || []) {
        const src = stripComments(String(code || ''));
        if (!/\bexport\s+(?:const|let|var)\s+rule\d+\b/.test(src)) continue;
        if (!registered.has(normRegPath(rel))) issues.push('规则文件未在 121 RULE_MODULES 登记：' + rel + '（永远不参与回放）');
    }
    return issues;
}

export function selfCheckRuleUnregistered() {
    const probs = [];
    const reg = "const RULE_MODULES = [{ local: 'rule1', from: 'health-rules/mock-a.js', export: 'rule1' }];";
    const entries = [{ rel: './health-rules/mock-a.js', code: 'export const rule1 = {};' }];
    if (scanRuleUnregistered(entries, reg).length) probs.push('正样本（已登记）被误报');
    if (!scanRuleUnregistered([{ rel: './health-rules/mock-c.js', code: 'export const rule9 = {};' }], reg).some(x => x.includes('mock-c.js'))) probs.push('反例未红（漏登记规则文件被放过）');
    return probs;
}

// --- 第二十八~七十七类（V1.9.0 #278-#327）：50 项注册/规则/打包契约静态槽位 ---
// 设计：统一 extraCtx + 声明式 EXTRA_STATIC_CHECKS；每项自带正样本(extraBaseCtx)与反例(bad 变异)自证。
function extraParseJson(src) {
    try { return { ok: true, val: JSON.parse(String(src || '')) }; }
    catch (e) { return { ok: false, err: (e && e.message) || String(e) }; }
}
function extraDomains(c) { const r = extraParseJson(c.domainsSrc); return r.ok && r.val ? r.val.domains : null; }
function extraRuleDomains(c) { const r = extraParseJson(c.ruleDomainsSrc); return r.ok && r.val ? r.val.files : null; }
function extraMetaKeys(src) {
    const s = String(src || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const m = s.match(/export const RULE_META\s*=\s*\{([\s\S]*?)\n\};/);
    if (!m) return null;
    return [...m[1].matchAll(/^\s*(['"])(.*?)\1\s*:/gm)].map(x => x[2]);
}
function extraHasRuleExport(code) { return /\bexport\s+(?:const|let|var)\s+rule\d+\b/.test(String(code || '')); }
function extraRuleNames(code) {
    const src = stripComments(String(code || ''));
    const out = [];
    const re = /export\s+const\s+rule\d+\s*=\s*\{[\s\S]*?^\};/gm;
    let bm;
    while ((bm = re.exec(src))) {
        const nm = bm[0].match(/^\s*name:\s*(['"])([^'"]+)\1/m);
        if (nm) out.push(nm[2]);
    }
    return out;
}
const EXTRA_P1 = '.' + '/health-rules/1000-a.js';
const EXTRA_P2 = '.' + '/health-rules/1001-b.js';
const EXTRA_SYN = {
    domainsSrc: JSON.stringify({ version: '1.0.0', updated: '2026-01-01', note: 'x', domains: [
        { id: 'D1', title: '域一', scope: '范围一', slots: [1, 2], extraSlots: [[3, 4]] },
        { id: 'D2', title: '域二', scope: '范围二', slots: [5, 6] }
    ] }),
    ruleDomainsSrc: JSON.stringify({ version: '1.0.0', updated: '2026-01-01', note: 'x', files: { '1000-a.js': 'D1', '1001-b.js': 'D2' } }),
    recipesSrc: "export const VER = 'tests/9005rule-recipes.js V1.0.0';\nexport const RULE_META = {\n    '规则一': { tag: 't' },\n    '规则二': { tag: 't' },\n};\n",
    packSrc: "export const VER = 'tools/8007-ai-pack-config.js V1.0.0';\nconst a = ['../tests/a.js', '../tests/b.mjs'];\n",
    selfSrc: "export const VER = 'tests/9004static-scan.js V1.0.0';\nexport const SCAN_FILES = [EXTRA_P1, EXTRA_P2, './9003health-utils.js'];\n",
    ruleEntries: [
        { rel: EXTRA_P1, code: "export const VER = 'tests/health-rules/1000-a.js V1.0.0';\nexport const rule1 = {\n    group: 'g',\n    name: '规则一',\n    test() { return { fail: false, msg: '' }; }\n};\n" },
        { rel: EXTRA_P2, code: "export const VER = 'tests/health-rules/1001-b.js V1.0.0';\nexport const rule2 = {\n    group: 'g',\n    name: '规则二',\n    test() { return { fail: false, msg: '' }; }\n};\n" }
    ],
    ruleRows: [
        { local: 'rule1', from: EXTRA_P1, ex: 'rule1' },
        { local: 'rule2', from: EXTRA_P2, ex: 'rule2' }
    ],
    packPaths: ['../tests/a.js', '../tests/b.mjs'],
    scanFiles: [EXTRA_P1, EXTRA_P2, './9003health-utils.js'],
    healthFiles: ['1000-a.js', '1001-b.js'],
    ruleRegistrySrc: "const RULE_MODULES = [{ local: 'rule1', from: '" + EXTRA_P1 + "', export: 'rule1' },{ local: 'rule2', from: '" + EXTRA_P2 + "', export: 'rule2' }];\n"
};
function extraBaseCtx() {
    return {
        ...EXTRA_SYN,
        ruleEntries: EXTRA_SYN.ruleEntries.map(x => ({ ...x })),
        ruleRows: EXTRA_SYN.ruleRows.map(x => ({ ...x })),
        packPaths: [...EXTRA_SYN.packPaths],
        scanFiles: [...EXTRA_SYN.scanFiles],
        healthFiles: [...EXTRA_SYN.healthFiles]
    };
}
export const EXTRA_STATIC_CHECKS = [
    { k: 'sc01', name: 'domains.json 可解析且 domains 非空', run(c) { const r = extraParseJson(c.domainsSrc); if (!r.ok) return ['domains.json 解析失败：' + r.err]; return Array.isArray(r.val && r.val.domains) && r.val.domains.length ? [] : ['domains.json 未解析到 domains 数组']; }, bad(c) { c.domainsSrc = '{}'; } },
    { k: 'sc02', name: 'domains.json 域 id 格式为 D+正整数', run(c) { return (extraDomains(c) || []).filter(d => !d || !/^D[1-9]\d*$/.test(String(d.id || ''))).map(d => '非法域 id：' + (d && d.id)); }, bad(c) { c.domainsSrc = JSON.stringify({ domains: [{ id: 'X1' }] }); } },
    { k: 'sc03', name: 'domains.json 域 id 不重复', run(c) { const seen = new Set(), dup = new Set(); for (const d of extraDomains(c) || []) { const id = d && d.id; if (seen.has(id)) dup.add(id); else seen.add(id); } return [...dup].map(x => '域 id 重复：' + x); }, bad(c) { c.domainsSrc = JSON.stringify({ domains: [{ id: 'D1' }, { id: 'D1' }] }); } },
    { k: 'sc04', name: 'domains.json 域编号从 D1 连续递增', run(c) { const nums = (extraDomains(c) || []).map(d => Number(String((d && d.id) || '').replace(/^D/, ''))).filter(n => Number.isInteger(n) && n > 0).sort((a, b) => a - b); const miss = []; for (let i = 0; i < nums.length; i++) if (nums[i] !== i + 1) { miss.push('D' + (i + 1)); break; } return miss.length ? ['域编号不连续：缺少 ' + miss[0]] : []; }, bad(c) { c.domainsSrc = JSON.stringify({ domains: [{ id: 'D1' }, { id: 'D3' }] }); } },
    { k: 'sc05', name: 'domains.json 每个域 title 非空', run(c) { return (extraDomains(c) || []).filter(d => !d || typeof d.title !== 'string' || !d.title.trim()).map(d => '域 title 为空：' + (d && d.id)); }, bad(c) { c.domainsSrc = JSON.stringify({ domains: [{ id: 'D1', title: ' ' }] }); } },
    { k: 'sc06', name: 'domains.json 每个域 scope 非空', run(c) { return (extraDomains(c) || []).filter(d => !d || typeof d.scope !== 'string' || !d.scope.trim()).map(d => '域 scope 为空：' + (d && d.id)); }, bad(c) { c.domainsSrc = JSON.stringify({ domains: [{ id: 'D1', scope: '' }] }); } },
    { k: 'sc07', name: 'domains.json 主号段 slots 为两段正整数且起止有序', run(c) { const out = []; for (const d of extraDomains(c) || []) { const s = d && d.slots; if (!Array.isArray(s) || s.length !== 2 || !s.every(n => Number.isInteger(n) && n > 0) || s[0] > s[1]) out.push('域主号段非法：' + (d && d.id) + ' → ' + JSON.stringify(s)); } return out; }, bad(c) { c.domainsSrc = JSON.stringify({ domains: [{ id: 'D1', slots: [3, 1] }] }); } },
    { k: 'sc08', name: 'domains.json 各域主号段互不重叠', run(c) { const arr = (extraDomains(c) || []).map(d => ({ id: d && d.id, s: d && d.slots })).filter(x => Array.isArray(x.s)); const out = []; for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) if (arr[i].s[0] <= arr[j].s[1] && arr[j].s[0] <= arr[i].s[1]) out.push('域主号段重叠：' + arr[i].id + ' ' + JSON.stringify(arr[i].s) + ' / ' + arr[j].id + ' ' + JSON.stringify(arr[j].s)); return out; }, bad(c) { c.domainsSrc = JSON.stringify({ domains: [{ id: 'D1', slots: [1, 5] }, { id: 'D2', slots: [5, 9] }] }); } },
    { k: 'sc09', name: 'domains.json extraSlots 形态合法', run(c) { const out = []; for (const d of extraDomains(c) || []) { if (d && d.extraSlots === undefined) continue; if (!Array.isArray(d.extraSlots)) { out.push('域 extraSlots 非数组：' + d.id); continue; } for (const s of d.extraSlots) if (!Array.isArray(s) || s.length !== 2 || !s.every(n => Number.isInteger(n) && n > 0) || s[0] > s[1]) out.push('域 extraSlots 非法：' + d.id + ' → ' + JSON.stringify(s)); } return out; }, bad(c) { c.domainsSrc = JSON.stringify({ domains: [{ id: 'D1', slots: [1, 2], extraSlots: [[5, 3]] }] }); } },
    { k: 'sc10', name: 'domains.json extraSlots 与自身主号段/其他 extraSlots 不重叠', run(c) { const out = []; for (const d of extraDomains(c) || []) { const all = []; if (d && Array.isArray(d.slots)) all.push(['slots', d.slots]); if (d && Array.isArray(d.extraSlots)) d.extraSlots.forEach((s, i) => all.push(['extra' + i, s])); for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i][1], b = all[j][1]; if (Array.isArray(a) && Array.isArray(b) && a[0] <= b[1] && b[0] <= a[1]) out.push('域号段自重叠：' + d.id + ' ' + all[i][0] + ' ' + JSON.stringify(a) + ' / ' + all[j][0] + ' ' + JSON.stringify(b)); } } return out; }, bad(c) { c.domainsSrc = JSON.stringify({ domains: [{ id: 'D1', slots: [1, 4], extraSlots: [[4, 6]] }] }); } },
    { k: 'sc11', name: 'domains.json version/updated 字段非空', run(c) { const r = extraParseJson(c.domainsSrc); if (!r.ok) return ['domains.json 解析失败']; const v = r.val || {}; return ['version', 'updated'].filter(k => typeof v[k] !== 'string' || !v[k].trim()).map(k => 'domains.json 缺少 ' + k); }, bad(c) { c.domainsSrc = JSON.stringify({ domains: [], version: '', updated: '' }); } },
    { k: 'sc12', name: 'rule-domains.json 可解析且 files 非空', run(c) { const r = extraParseJson(c.ruleDomainsSrc); if (!r.ok) return ['rule-domains.json 解析失败：' + r.err]; return r.val && r.val.files && Object.keys(r.val.files).length ? [] : ['rule-domains.json 未解析到 files 对象']; }, bad(c) { c.ruleDomainsSrc = '{}'; } },
    { k: 'sc13', name: 'rule-domains.json 键均以 .js 结尾', run(c) { return Object.keys(extraRuleDomains(c) || {}).filter(k => !k.endsWith('.js')).map(k => 'rule-domains 键非 .js：' + k); }, bad(c) { c.ruleDomainsSrc = JSON.stringify({ files: { '1000-a.mjs': 'D1' } }); } },
    { k: 'sc14', name: 'rule-domains.json 键均带四位数字前缀', run(c) { return Object.keys(extraRuleDomains(c) || {}).filter(k => !/^\d{4}-/.test(k)).map(k => 'rule-domains 键缺四位数字前缀：' + k); }, bad(c) { c.ruleDomainsSrc = JSON.stringify({ files: { 'abc.js': 'D1' } }); } },
    { k: 'sc15', name: 'rule-domains.json 键不含路径分隔符/前导点', run(c) { return Object.keys(extraRuleDomains(c) || {}).filter(k => k.startsWith('.') || k.includes('/') || k.includes('\\')).map(k => 'rule-domains 键含路径成分：' + k); }, bad(c) { c.ruleDomainsSrc = JSON.stringify({ files: { './1000-a.js': 'D1' } }); } },
    { k: 'sc16', name: 'rule-domains.json 键大小写不敏感不重复', run(c) { const seen = new Set(), dup = new Set(); for (const k of Object.keys(extraRuleDomains(c) || {})) { const low = k.toLowerCase(); if (seen.has(low)) dup.add(k); else seen.add(low); } return [...dup].map(k => 'rule-domains 键大小写重复：' + k); }, bad(c) { c.ruleDomainsSrc = JSON.stringify({ files: { '1000-a.js': 'D1', '1000-A.js': 'D1' } }); } },
    { k: 'sc17', name: 'rule-domains.json 域值非空字符串', run(c) { return Object.entries(extraRuleDomains(c) || {}).filter(([, v]) => typeof v !== 'string' || !v.trim()).map(([k]) => 'rule-domains 域值为空：' + k); }, bad(c) { c.ruleDomainsSrc = JSON.stringify({ files: { '1000-a.js': '' } }); } },
    { k: 'sc18', name: 'rule-domains.json 域值格式为 D+正整数', run(c) { return Object.entries(extraRuleDomains(c) || {}).filter(([, v]) => !/^D[1-9]\d*$/.test(String(v || ''))).map(([k, v]) => 'rule-domains 域值格式非法：' + k + ' → ' + String(v)); }, bad(c) { c.ruleDomainsSrc = JSON.stringify({ files: { '1000-a.js': 'X1' } }); } },
    { k: 'sc19', name: 'rule-domains.json version/updated 字段非空', run(c) { const r = extraParseJson(c.ruleDomainsSrc); if (!r.ok) return ['rule-domains.json 解析失败']; const v = r.val || {}; return ['version', 'updated'].filter(k => typeof v[k] !== 'string' || !v[k].trim()).map(k => 'rule-domains.json 缺少 ' + k); }, bad(c) { c.ruleDomainsSrc = JSON.stringify({ files: {}, version: '', updated: '' }); } },
    { k: 'sc20', name: 'rule-domains.json 覆盖全部导出 ruleNNN 的规则文件', run(c) { const files = extraRuleDomains(c) || {}; const out = []; for (const { rel, code } of c.ruleEntries || []) { if (!extraHasRuleExport(code)) continue; const base = String(rel).split('/').pop(); if (!Object.prototype.hasOwnProperty.call(files, base)) out.push('规则文件未登记 rule-domains：' + base); } return out; }, bad(c) { c.ruleEntries = [{ rel: './health-rules/1999-z.js', code: 'export const rule9 = {};' }]; } },
    { k: 'sc21', name: 'health-rules 规则文件均含 export const VER', run(c) { return (c.ruleEntries || []).filter(x => !/export const VER\s*=/.test(String(x.code || ''))).map(x => '规则文件缺少 VER：' + x.rel); }, bad(c) { c.ruleEntries = [{ rel: './health-rules/1000-a.js', code: 'export const rule1 = {};' }]; } },
    { k: 'sc22', name: 'health-rules VER 字符串含语义版本 Vx.y.z', run(c) { const out = []; for (const x of c.ruleEntries || []) { const m = String(x.code || '').match(/export const VER\s*=\s*['"]([^'"]+)['"]/); if (m && !/V\d+\.\d+\.\d+/.test(m[1])) out.push('规则 VER 缺语义版本：' + x.rel + ' → ' + m[1]); } return out; }, bad(c) { c.ruleEntries[0].code = "export const VER = 'tests/health-rules/1000-a.js';\n"; } },
    { k: 'sc23', name: 'health-rules VER 字符串包含实际文件名', run(c) { const out = []; for (const x of c.ruleEntries || []) { const m = String(x.code || '').match(/export const VER\s*=\s*['"]([^'"]+)['"]/); const base = String(x.rel || '').split('/').pop(); if (m && !m[1].includes(base)) out.push('规则 VER 文件名不符：' + x.rel + ' → ' + m[1]); } return out; }, bad(c) { c.ruleEntries[0].code = "export const VER = 'tests/health-rules/wrong-name.js V1.0.0';\n"; } },
    { k: 'sc24', name: 'health-rules 文件名大小写不敏感不重复', run(c) { const seen = new Set(), dup = new Set(); for (const f of c.healthFiles || []) { const low = String(f).toLowerCase(); if (seen.has(low)) dup.add(f); else seen.add(low); } return [...dup].map(f => '规则文件名大小写重复：' + f); }, bad(c) { c.healthFiles = ['1000-a.js', '1000-A.js']; } },
    { k: 'sc25', name: 'health-rules 顶层 .js 均带四位数字前缀', run(c) { return (c.healthFiles || []).filter(f => String(f).endsWith('.js') && !/^\d{4}-/.test(String(f))).map(f => '规则文件名缺四位数字前缀：' + f); }, bad(c) { c.healthFiles = ['helper.js']; } },
    { k: 'sc26', name: 'health-rules 规则源码不得 export default', run(c) { return (c.ruleEntries || []).filter(x => /\bexport\s+default\b/.test(String(x.code || ''))).map(x => '规则文件出现 export default：' + x.rel); }, bad(c) { c.ruleEntries[0].code += 'export default 1;\n'; } },
    { k: 'sc27', name: 'health-rules 规则对象含 name 字段', run(c) { return (c.ruleEntries || []).filter(x => extraHasRuleExport(x.code) && !/\bname\s*:/.test(String(x.code || ''))).map(x => '规则对象缺 name：' + x.rel); }, bad(c) { c.ruleEntries[0].code = 'export const rule1 = { group: "g" };\n'; } },
    { k: 'sc28', name: 'health-rules 规则对象含 group 字段', run(c) { return (c.ruleEntries || []).filter(x => extraHasRuleExport(x.code) && !/\bgroup\s*:/.test(String(x.code || ''))).map(x => '规则对象缺 group：' + x.rel); }, bad(c) { c.ruleEntries[0].code = 'export const rule1 = { name: "规则一" };\n'; } },
    { k: 'sc29', name: 'health-rules 规则登记相对路径形如 ./health-rules/*.js', run(c) { return (c.ruleEntries || []).filter(x => !/^\.\/health-rules\/[^/]+\.js$/.test(String(x.rel || ''))).map(x => '规则路径形态非法：' + x.rel); }, bad(c) { c.ruleEntries[0].rel = '../tests/health-rules/1000-a.js'; } },
    { k: 'sc30', name: 'health-rules 规则登记路径不含 .. 段与反斜杠', run(c) { return (c.ruleEntries || []).filter(x => String(x.rel || '').includes('\\') || String(x.rel || '').split('/').includes('..')).map(x => '规则路径含越界成分：' + x.rel); }, bad(c) { c.ruleEntries[0].rel = './health-rules/../x.js'; } },
    { k: 'sc31', name: '121 RULE_MODULES 解析非空', run(c) { return c.ruleRows && c.ruleRows.length ? [] : ['121 RULE_MODULES 解析为空']; }, bad(c) { c.ruleRows = []; } },
    { k: 'sc32', name: '121 RULE_MODULES local 均为合法 JS 标识符', run(c) { return (c.ruleRows || []).filter(r => !/^[A-Za-z_$][\w$]*$/.test(String(r.local || ''))).map(r => 'local 名称非法：' + r.local); }, bad(c) { c.ruleRows[0].local = 'bad name'; } },
    { k: 'sc33', name: '121 RULE_MODULES export 均为 rule数字', run(c) { return (c.ruleRows || []).filter(r => !/^rule\d+$/.test(String(r.ex || ''))).map(r => 'export 名称非法：' + r.ex); }, bad(c) { c.ruleRows[0].ex = 'bad'; } },
    { k: 'sc34', name: '121 RULE_MODULES from 均以 ./health-rules/ 开头', run(c) { return (c.ruleRows || []).filter(r => !String(r.from || '').startsWith('./health-rules/')).map(r => 'from 路径前缀非法：' + r.from); }, bad(c) { c.ruleRows[0].from = 'health-rules/1000-a.js'; } },
    { k: 'sc35', name: '121 RULE_MODULES from 均以 .js 结尾', run(c) { return (c.ruleRows || []).filter(r => !String(r.from || '').endsWith('.js')).map(r => 'from 路径非 .js：' + r.from); }, bad(c) { c.ruleRows[0].from = '.' + '/health-rules/1000-a.mjs'; } },
    { k: 'sc36', name: '121 RULE_MODULES from 不含反斜杠', run(c) { return (c.ruleRows || []).filter(r => String(r.from || '').includes('\\')).map(r => 'from 路径含反斜杠：' + r.from); }, bad(c) { c.ruleRows[0].from = './health-rules\\1000-a.js'; } },
    { k: 'sc37', name: '121 RULE_MODULES from 不含 .. 段', run(c) { return (c.ruleRows || []).filter(r => String(r.from || '').split('/').includes('..')).map(r => 'from 路径含 .. 段：' + r.from); }, bad(c) { c.ruleRows[0].from = '.' + '/health-rules/../x.js'; } },
    { k: 'sc38', name: '121 RULE_MODULES local 不重复', run(c) { const seen = new Set(), dup = new Set(); for (const r of c.ruleRows || []) { if (seen.has(r.local)) dup.add(r.local); else seen.add(r.local); } return [...dup].map(x => 'local 重复：' + x); }, bad(c) { c.ruleRows.push({ ...c.ruleRows[0] }); } },
    { k: 'sc39', name: '121 RULE_MODULES (from,export) 对不重复', run(c) { const seen = new Set(), dup = new Set(); for (const r of c.ruleRows || []) { const key = r.from + '|' + r.ex; if (seen.has(key)) dup.add(key); else seen.add(key); } return [...dup].map(x => 'from+export 重复：' + x); }, bad(c) { c.ruleRows.push({ local: 'rule9', from: c.ruleRows[0].from, ex: c.ruleRows[0].ex }); } },
    { k: 'sc40', name: '121 RULE_MODULES from 均在 9004 SCAN_FILES 登记', run(c) { const set = new Set(c.scanFiles || []); return (c.ruleRows || []).filter(r => !set.has(r.from)).map(r => 'from 未在 SCAN_FILES：' + r.from); }, bad(c) { c.ruleRows[0].from = '.' + '/health-rules/1999-x.js'; } },
    { k: 'sc41', name: '121 RULE_MODULES from 均能在 rule-domains.json 找到登记', run(c) { const files = extraRuleDomains(c) || {}; return (c.ruleRows || []).filter(r => !Object.prototype.hasOwnProperty.call(files, String(r.from || '').split('/').pop())).map(r => 'from 未登记 rule-domains：' + r.from); }, bad(c) { c.ruleRows[0].from = '.' + '/health-rules/1999-x.js'; } },
    { k: 'sc42', name: '121 RULE_MODULES from 不含连续双斜杠', run(c) { return (c.ruleRows || []).filter(r => String(r.from || '').includes('//')).map(r => 'from 路径含双斜杠：' + r.from); }, bad(c) { c.ruleRows[0].from = '.' + '/health-rules//1000-a.js'; } },
    { k: 'sc43', name: '9005 RULE_META 可解析且非空', run(c) { const keys = extraMetaKeys(c.recipesSrc); if (!keys) return ['9005 RULE_META 解析锚点失配']; return keys.length ? [] : ['9005 RULE_META 未解析到任何键']; }, bad(c) { c.recipesSrc = 'export const VER = "x";'; } },
    { k: 'sc44', name: '9005 RULE_META 键首尾无空白', run(c) { return (extraMetaKeys(c.recipesSrc) || []).filter(k => k !== k.trim()).map(k => 'RULE_META 键含首尾空白：' + JSON.stringify(k)); }, bad(c) { c.recipesSrc = "export const RULE_META = {\n ' 规则一 ': { tag: 't' },\n};\n"; } },
    { k: 'sc45', name: '9005 RULE_META 键不重复', run(c) { const seen = new Set(), dup = new Set(); for (const k of extraMetaKeys(c.recipesSrc) || []) { if (seen.has(k)) dup.add(k); else seen.add(k); } return [...dup].map(k => 'RULE_META 键重复：' + k); }, bad(c) { c.recipesSrc = "export const RULE_META = {\n '规则一': {},\n '规则一': {},\n};\n"; } },
    { k: 'sc46', name: '9005 RULE_META 覆盖全部规则 name', run(c) { const keys = new Set(extraMetaKeys(c.recipesSrc) || []); const out = []; for (const x of c.ruleEntries || []) for (const nm of extraRuleNames(x.code)) if (!keys.has(nm)) out.push('规则 name 未登记 RULE_META：' + nm + '（' + x.rel + '）'); return out; }, bad(c) { c.recipesSrc = "export const RULE_META = {\n '规则一': {},\n};\n"; } },
    { k: 'sc47', name: '8007 打包清单 tests 路径扩展名在白名单内', run(c) { const ok = ['.js', '.mjs', '.json', '.html', '.md']; return (c.packPaths || []).filter(p => !ok.some(e => String(p).toLowerCase().endsWith(e))).map(p => '打包路径扩展名不在白名单：' + p); }, bad(c) { c.packPaths = ['../tests/a.exe']; } },
    { k: 'sc48', name: '8007 打包清单 tests 路径均以 ../tests/ 开头', run(c) { return (c.packPaths || []).filter(p => !String(p).startsWith('../tests/')).map(p => '打包路径前缀非法：' + p); }, bad(c) { c.packPaths = ['tests/a.js']; } },
    { k: 'sc49', name: '8007 打包清单 tests 路径不含反斜杠', run(c) { return (c.packPaths || []).filter(p => String(p).includes('\\')).map(p => '打包路径含反斜杠：' + p); }, bad(c) { c.packPaths = ['../tests\\a.js']; } },
    { k: 'sc50', name: '8007 打包清单 tests 路径不含空段/末尾斜杠/连续斜杠', run(c) { const out = []; for (const p of c.packPaths || []) { const s = String(p); const segs = s.split('/'); if (s.endsWith('/') || s.includes('//') || segs.slice(2).some(x => !x || x === '.' || x === '..')) out.push('打包路径畸形：' + s); } return out; }, bad(c) { c.packPaths = ['../tests/a//b.js']; } }
];
function extraSelfCheck(item) {
    const probs = [];
    const good = item.run(extraBaseCtx());
    if (good.length) probs.push('正样本被误报：' + good[0]);
    const bad = extraBaseCtx();
    item.bad(bad);
    if (!item.run(bad).length) probs.push('反例未红');
    return probs;
}

export function scanRuleTestShape(code) {
    const src = stripComments(code);
    // 两种写法：`test: (...) => {}` / `test(...) {}`（对象方法简写，173 属后者）
    const m = src.match(/test\s*:\s*(async\s*)?(function\s*)?[A-Za-z0-9_]*\s*\(/) || src.match(/\n\s*(async\s+)?test\s*\(/);
    if (!m) return null;
    let i = m.index + m[0].length - 1;
    let d = 0;
    for (; i < src.length; i++) {
        if (src[i] === '(') d++;
        else if (src[i] === ')') { d--; if (d === 0) { i++; break; } }
    }
    while (i < src.length && /\s/.test(src[i])) i++;
    if (src[i] !== '{') return [];           // 表达式体（几乎不会出现，放行）
    const bodyStart = i;
    let bd = 0;
    for (; i < src.length; i++) {
        if (src[i] === '{') bd++;
        else if (src[i] === '}') { bd--; if (bd === 0) { i++; break; } }
    }
    const body = src.slice(bodyStart, i);
    let line = src.slice(0, bodyStart).split('\n').length;
    const out = [];
    let quote = null, depth = 0;
    for (let k = 0; k < body.length; k++) {
        const c = body[k];
        if (c === '\n') { line++; continue; }
        if (quote) {
            if (c === '\\') { k++; continue; }
            if (c === quote) quote = null;
            continue;
        }
        if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
        if (c === '{') { depth++; continue; }
        if (c === '}') { depth--; continue; }
        if (depth !== 1) continue;
        if (!body.startsWith('return', k)) continue;
        if (/[A-Za-z0-9_$]/.test(body[k - 1] || '')) continue;   // 排除 myreturn 这类标识符
        if (!/\s/.test(body[k + 6] || '')) continue;             // 排除 returnHp / returnN 这类变量名
        let j = k + 6;
        while (j < body.length && /[ \t]/.test(body[j])) j++;
        const first = body[j];
        if (first === '{') continue;                             // ✅ 唯一合法形状
        if (first === '"' || first === "'" || first === '`') {
            const q = first;
            let e = j + 1, buf = '';
            while (e < body.length && body[e] !== q) { buf += body[e]; e++; }
            if (LEGAL_TEST_STATUS.includes(q + buf.trim() + q)) continue;   // ✅ 合法状态词
            out.push({ line, shape: '字符串', text: (q + buf.slice(0, 50) + q) });
            continue;
        }
        let e = j;
        while (e < body.length && !/[;\n]/.test(body[e])) e++;
        out.push({ line, shape: '非对象表达式', text: body.slice(j, Math.min(e, j + 50)).trim() });
    }
    return out;
}

// 提取文件的 static import 信息（仅静态 import 语句，跳过动态 import()）
// 剥注释（V1.9.4 #365 收口）：同源复用下方 lexImportSource(code).clean——识别正则字面量（含字符类、转义、flags），
//   剔掉 `//` 行注释与 `/* */` 块注释但等长补空格（保字符偏移与换行），字符串与正则原样保留。
//   为什么必须剥：注释里提一句某符号也会被当成使用（第 24 轮 core/06 等纯假阳性）。
//   为什么换同源实现：旧手写状态机只跟踪引号，遇 /['"]/ 或正则内 /* 会失步吞掉后续代码（约 20 处调用方受害）；
//   直接 import 公共 _lib 会改浏览器页面加载路径（第 151 轮挂账），故同文件内收口到既有 lexImportSource。
export function stripComments(code) {
    return lexImportSource(code).clean;
}

// 解构取值也算"已取得该符号"：`{ orig: local }` 记 local、跳 `...rest`、去掉默认值。
function addDestructuredNames(raw, imported) {
    String(raw).split(',').forEach(part => {
        let p = part.trim();
        if (!p || p.startsWith('...')) return;
        p = p.split('=')[0].trim();                       // 去掉默认值 `a = 1`
        const colon = p.indexOf(':');
        if (colon >= 0) p = p.slice(colon + 1).trim();    // `{ orig: local }` → local
        if (/^[A-Za-z_$][\w$]*$/.test(p)) imported.add(p);
    });
}
function collectBraceGroups(raw, imported) {
    const re = /\{([^{}]*)\}/g;
    let m;
    while ((m = re.exec(raw)) !== null) addDestructuredNames(m[1], imported);
}

// #337：为 import 解析生成两份同偏移副本——clean 去注释保字符串；masked 再把字符串/正则/注释全抹成空格。
//   clean 已直接供 stripComments 同源复用（#365）；正则起点按前一个有效 token 粗略判断（= ( , : return 等之后为正则；标识符/)/] 之后为除号）。
function lexImportSource(code) {
    const raw = String(code || '');
    let clean = '', masked = '', i = 0;
    let prevSig = '', prevPrevSig = '', lastWord = '', inWord = false, wordDot = false;
    const regexPunct = '(,=:[!&|?{};+-*%^<>~';
    const regexKeywords = new Set(['return', 'throw', 'case', 'delete', 'void', 'typeof', 'new', 'in', 'of', 'instanceof', 'yield', 'await', 'else', 'do']);
    const regexAllowed = () => {
        if (!prevSig) return true;
        if (prevSig === '>' && prevPrevSig === '=') return true;
        if (lastWord && !wordDot && regexKeywords.has(lastWord)) return true;
        return regexPunct.includes(prevSig);
    };
    const putChar = (c) => {
        if (/\s/.test(c)) { inWord = false; return; }
        if (/[A-Za-z0-9_$]/.test(c)) {
            if (!inWord) { wordDot = prevSig === '.'; lastWord = c; inWord = true; }
            else lastWord += c;
            prevPrevSig = prevSig; prevSig = c;
        } else {
            lastWord = ''; inWord = false; wordDot = false;
            prevPrevSig = prevSig; prevSig = c;
        }
    };
    const resetValue = () => { prevSig = 'x'; prevPrevSig = ''; lastWord = ''; inWord = false; wordDot = false; };
    const spacesOf = (s) => s.replace(/[^\n]/g, ' ');
    // 上下文栈：code 帧（brace=插值内嵌套花括号深度；inTemplateExpr=true 表示该 code 帧属于模板 ${}，masked 整段按字符串掩）
    //   与 template 帧（模板原文段）交替，遇到嵌套反引号压 template、遇 ${ 压 inTemplateExpr code、遇匹配 } 弹回 template。
    const stack = [{ kind: 'code', brace: 0, inTemplateExpr: false }];
    while (i < raw.length) {
        const top = stack[stack.length - 1];
        const c = raw[i], next = raw[i + 1];
        if (top.kind === 'template') {
            if (c === '\\') {
                const e = next || '';
                clean += c + e; masked += ' ' + (e === '\n' ? '\n' : ' ');
                i += 2; continue;
            }
            if (c === '`') {
                clean += c; masked += ' '; i++;
                stack.pop();
                resetValue();
                continue;
            }
            if (c === '$' && next === '{') {
                clean += '${'; masked += '  '; i += 2;
                stack.push({ kind: 'code', brace: 0, inTemplateExpr: true });
                prevSig = '('; prevPrevSig = ''; lastWord = ''; inWord = false; wordDot = false;
                continue;
            }
            clean += c; masked += c === '\n' ? '\n' : ' '; i++;
            continue;
        }
        const emit = (cOut, mOut) => { clean += cOut; masked += top.inTemplateExpr ? spacesOf(cOut) : mOut; };
        if (c === '"' || c === "'") {
            const q = c;
            let cOut = c, mOut = ' '; i++;
            while (i < raw.length) {
                const d = raw[i];
                if (d === '\\') {
                    const e = raw[i + 1] || '';
                    cOut += d + e; mOut += ' ' + (e === '\n' ? '\n' : ' ');
                    i += 2; continue;
                }
                cOut += d; mOut += d === '\n' ? '\n' : ' ';
                i++;
                if (d === q) break;
            }
            emit(cOut, mOut);
            resetValue();
            continue;
        }
        if (c === '`') {
            emit('`', ' '); i++;
            stack.push({ kind: 'template' });
            continue;
        }
        if (c === '/' && next === '/') {
            clean += '  '; masked += '  '; i += 2;
            while (i < raw.length && raw[i] !== '\n') { clean += ' '; masked += ' '; i++; }
            continue;
        }
        if (c === '/' && next === '*') {
            clean += '  '; masked += '  '; i += 2;
            while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) {
                const ch = raw[i] === '\n' ? '\n' : ' ';
                clean += ch; masked += ch; i++;
            }
            if (i < raw.length) { clean += '  '; masked += '  '; i += 2; }
            continue;
        }
        if (c === '/' && regexAllowed()) {
            let j = i + 1, inClass = false, ok = false;
            let cOut = '/', mOut = ' ';
            while (j < raw.length) {
                const d = raw[j];
                if (d === '\\') {
                    const e = raw[j + 1] || '';
                    cOut += d + e;
                    mOut += ' ' + (e === '\n' ? '\n' : ' ');
                    j += 2; continue;
                }
                if (d === '\n') break;
                cOut += d; mOut += ' ';
                j++;
                if (d === '[') inClass = true;
                else if (d === ']') inClass = false;
                else if (d === '/' && !inClass) { ok = true; break; }
            }
            if (ok) {
                clean += cOut;
                masked += top.inTemplateExpr ? spacesOf(cOut) : mOut;
                while (j < raw.length && /[A-Za-z]/.test(raw[j])) { clean += raw[j]; masked += top.inTemplateExpr ? ' ' : raw[j]; j++; }
                i = j; resetValue();
                continue;
            }
        }
        if (c === '{') top.brace++;
        else if (c === '}') {
            if (top.inTemplateExpr && top.brace === 0) {
                clean += '}'; masked += ' '; i++;
                stack.pop();
                resetValue();
                continue;
            }
            if (top.brace > 0) top.brace--;
        }
        emit(c, c);
        putChar(c);
        i++;
    }
    return { clean, masked };
}

function skipWs(src, i) {
    while (i < src.length && /\s/.test(src[i])) i++;
    return i;
}

// 从 clean 源码的 i 位置读一个单/双引号字符串字面量；不是字面量返回 null。
function readQuotedStringAt(src, i) {
    const q = src[i];
    if (q !== "'" && q !== '"') return null;
    let out = '', j = i + 1;
    while (j < src.length) {
        const c = src[j];
        if (c === '\\') { out += src[j + 1] || ''; j += 2; continue; }
        if (c === q) return { value: out, end: j + 1 };
        if (c === '\n') return null;
        out += c; j++;
    }
    return null;
}

function addNamedImportNames(raw, imported) {
    String(raw).split(',').forEach(s => {
        const parts = s.trim().split(/\s+as\s+/);
        const name = (parts[1] || parts[0] || '').trim();   // `B as C` 记本地绑定 C
        if (/^[A-Za-z_$][\w$]*$/.test(name)) imported.add(name);
    });
}

// #337：collectImports 只在「去注释 + 字符串掩码」副本上识别 import 语法，路径再从 clean 的对应偏移读回。
//   旧实现直接在原码跑正则：行/块注释里的示例 import、字符串字面量里的 "import { X } from './x.js'"
//   都会被当真实声明（#329 夹具假报 2 条的根因）；掩码后字符串/注释均为空白，不再命中。
//   fromPaths 仍保留副作用 import、静态 import、表驱动 `from: './x'` 与解构取值。
export function collectImports(code) {
    const { clean, masked } = lexImportSource(code);
    const imported = new Set();
    const fromPaths = [];

    // 1) import 声明：在 mask 副本上找语法，clean 同偏移读引号里的路径。
    const importKwRe = /import\b/g;
    let m;
    while ((m = importKwRe.exec(masked)) !== null) {
        const before = masked[m.index - 1] || '';
        if (/[\w$.]/.test(before)) continue;               // obj.import / 标识符尾部的 import 不算
        let i = skipWs(clean, m.index + 6);
        if (i >= clean.length) continue;
        // import 'x'（副作用导入）
        if (clean[i] === "'" || clean[i] === '"') {
            const lit = readQuotedStringAt(clean, i);
            if (lit) fromPaths.push(lit.value);
            continue;
        }
        const rest = masked.slice(i);
        let consumed = 0, mm;
        if ((mm = /^\{([^}]*)\}\s*from\b/.exec(rest))) {                       // import { a, b as c } from
            addNamedImportNames(mm[1], imported);
            consumed = mm[0].length;
        } else if ((mm = /^([A-Za-z_$][\w$]*)\s*,\s*\{([^}]*)\}\s*from\b/.exec(rest))) { // import d, { a } from
            imported.add(mm[1]);
            addNamedImportNames(mm[2], imported);
            consumed = mm[0].length;
        } else if ((mm = /^([A-Za-z_$][\w$]*)\s*,\s*\*\s*as\s+([A-Za-z_$][\w$]*)\s+from\b/.exec(rest))) { // import d, * as ns from
            imported.add(mm[1]); imported.add(mm[2]);
            consumed = mm[0].length;
        } else if ((mm = /^\*\s*as\s+([A-Za-z_$][\w$]*)\s+from\b/.exec(rest))) { // import * as ns from
            imported.add(mm[1]);
            consumed = mm[0].length;
        } else if ((mm = /^([A-Za-z_$][\w$]*)\s+from\b/.exec(rest))) {        // import d from
            imported.add(mm[1]);
            consumed = mm[0].length;
        }
        if (!consumed) continue;
        const pathPos = skipWs(clean, i + consumed);
        const lit = readQuotedStringAt(clean, pathPos);
        if (lit) fromPaths.push(lit.value);
    }

    // 2) 动态装载表 `from: './x'`：mask 上认键，clean 同偏移读路径（字符串里的 "from: './x'" 不命中）。
    const fromKeyRe = /\bfrom\s*:/g;
    while ((m = fromKeyRe.exec(masked)) !== null) {
        const p = skipWs(clean, m.index + m[0].length);
        const lit = readQuotedStringAt(clean, p);
        if (lit && lit.value.startsWith('.')) fromPaths.push(lit.value);
    }

    // 3) 解构取值同样算「已取得」：在 mask 上认声明/解构形态，避免字符串里 "const { X } =" 误收。
    const objDeclRe = /(?:const|let|var)\s*\{([^{}]*)\}\s*=/g;
    while ((m = objDeclRe.exec(masked)) !== null) addDestructuredNames(m[1], imported);
    const arrDeclRe = /(?:const|let|var)\s*\[([\s\S]*?)\]\s*=/g;
    while ((m = arrDeclRe.exec(masked)) !== null) collectBraceGroups(m[1], imported);
    return { imported, fromPaths };
}

// #337 自证：正样本（5 种静态 import + 表 from + 解构）全收；块注释/行注释/字符串内 3 反例全拒。
function selfCheckCollectImports() {
    const out = [];
    const pos = [
        "const QUOTE_RE = /['\"]/;",
        "import { A, B as C } from './real-a.js';",
        "import d from './real-b.js';",
        "import e, { F } from './real-c.js';",
        "import * as ns from './real-d.js';",
        "import './real-e.js';",
        "const TABLE = [\n    { from: './real-f.js' },\n];",
        "const { G } = mods;",
        "const [{ H }] = list;",
    ].join('\n');
    const r = collectImports(pos);
    for (const x of ['A', 'C', 'd', 'e', 'F', 'ns', 'G', 'H']) {
        if (!r.imported.has(x)) out.push('正样本漏取符号 ' + x);
    }
    const wantPaths = ['./real-a.js', './real-b.js', './real-c.js', './real-d.js', './real-e.js', './real-f.js'];
    for (const x of wantPaths) {
        if (!r.fromPaths.includes(x)) out.push('正样本漏取路径 ' + x);
    }
    const extra = r.fromPaths.filter(p => !wantPaths.includes(p));
    if (extra.length) out.push('正样本多取路径 ' + extra.join(','));
    const bads = [
        ['块注释', "/*\nimport { X } from './block.js';\nfrom: './block-from.js'\n*/\nexport const ok = 1;"],
        ['行注释', "// import { Y } from './line.js'\n// from: './line-from.js'\nexport const ok = 1;"],
        ['字符串内', "const s = \"import { Z } from './str.js'; from: './str-from.js'\";\nconst t = 'import { W } from './str2.js';';"],
    ];
    for (const [label, src] of bads) {
        const b = collectImports(src);
        if (b.imported.size || b.fromPaths.length) {
            out.push(`反例未拒（${label}）: imported=${[...b.imported].join(',')} paths=${b.fromPaths.join(',')}`);
        }
    }
    const mixed = "/* import { Fake } from './fake.js'; */\nimport { Real } from './real.js';\n// from: './fake-table.js'";
    const mx = collectImports(mixed);
    if (!mx.imported.has('Real') || mx.imported.has('Fake')) out.push('混合样例误判符号: ' + [...mx.imported].join(','));
    if (JSON.stringify(mx.fromPaths) !== JSON.stringify(['./real.js'])) out.push('混合样例误判路径: ' + mx.fromPaths.join(','));
    return out;
}

// #343 自证：maskStrings 走 lexImportSource 后必须等长保换行，掩掉字符串/注释/正则内容，
//   但保留正则之后的真代码与普通除法 a / b（防 /['"]/ 把后续全吞掉）。
function selfCheckMaskStrings() {
    const out = [];
    const check = (label, src, mustKeep, mustMask) => {
        const got = maskStrings(src);
        if (got.length !== src.length) out.push(`${label}: 掩码后长度变化 ${src.length}→${got.length}`);
        if ((got.match(/\n/g) || []).length !== (src.match(/\n/g) || []).length) out.push(`${label}: 掩码后换行数变化`);
        for (const s of mustKeep) if (!got.includes(s)) out.push(`${label}: 真代码被误掩 ${s}`);
        for (const s of mustMask) if (got.includes(s)) out.push(`${label}: 应掩内容未掩 ${s}`);
    };
    check('正则引号后真代码',
        "const RE = /['\"]/;\nconst ok = FACT_TYPES.X; // comment\n",
        ['FACT_TYPES.X'], ["['\"]", 'comment']);
    check('字符类/转义/flags 后继续',
        "const R = /[/*]'x\\/[\\\"y]/gi;\nconst ok = ROLE_TYPES.JAVELIN;\n",
        ['ROLE_TYPES.JAVELIN'], ["/[/*]'x", 'y]/gi']);
    check('箭头函数后正则',
        "const f = () => /['\"]/.test(s);\nconst ok = BUFF_TYPES.STUN;\n",
        ['BUFF_TYPES.STUN'], ["['\"]"]);
    check('普通除法不误当正则',
        "const q = a / b; // tail\nconst ok = EVENT_TYPES.HIT;\n",
        ['a / b', 'EVENT_TYPES.HIT'], ['tail']);
    check('字符串模板掩码',
        "const s = 'FACT_TYPES.X'; const t = `ROLE_TYPES.Y`; const ok = SIGNAL_TYPES.Z;\n",
        ['SIGNAL_TYPES.Z'], ['FACT_TYPES.X', 'ROLE_TYPES.Y']);
    check('正则内容不当作枚举使用',
        "const R = /FACT_TYPES.X/;\nconst ok = 1;\n",
        ['const ok = 1;'], ['FACT_TYPES.X']);
    return out;
}

// #365 自证：stripComments 走 lexImportSource.clean 后正则含引号/斜杠不吞后续真代码，
//   注释标记被剥净、字符串内 // 与 /* 不误伤、块注释保换行且长度与原文等长。
function selfCheckStripComments() {
    const out = [];
    const check = (label, src, mustKeep, mustDrop) => {
        const got = stripComments(src);
        if (typeof got !== 'string') out.push(`${label}: 返回非字符串`);
        if (got.length !== src.length) out.push(`${label}: 剥注释后长度变化 ${src.length}→${got.length}`);
        if ((got.match(/\n/g) || []).length !== (src.match(/\n/g) || []).length) out.push(`${label}: 换行数变化`);
        for (const s of mustKeep) if (!got.includes(s)) out.push(`${label}: 真代码被误吞/误剥 ${s}`);
        for (const s of mustDrop) if (got.includes(s)) out.push(`${label}: 注释内容未剥净 ${s}`);
    };
    check('正则含引号字符类后继续',
        "const R = /['\"]/g;\nconst keptA1 = 1;\n",
        ["const R = /['\"]/g;", 'const keptA1 = 1;'], []);
    check('正则含块注释符不吞全文',
        "const R = /[/*]/g;\nconst keptB2 = 2;\n",
        ['const R = /[/*]/g;', 'const keptB2 = 2;'], []);
    check('正则含转义斜杠不触发剥行',
        "const R = /https?:\\/\\//g;\nconst keptC3 = 3;\n",
        ['const keptC3 = 3;'], []);
    check('箭头函数后正则含引号',
        "const f = () => /['\"]/.test(s);\nconst keptD4 = 4;\n",
        ['const keptD4 = 4;'], []);
    check('普通除法不误当正则',
        "const q = a / b; // GHOST_COMMENT_LINE\nconst keptE5 = 5;\n",
        ['a / b', 'const keptE5 = 5;'], ['GHOST_COMMENT_LINE']);
    check('行注释提到标记剥净',
        "// GHOST_COMMENT_ROW\nconst keptF6 = 6;\n",
        ['const keptF6 = 6;'], ['GHOST_COMMENT_ROW']);
    check('块注释跨行剥净保行号',
        "/* GHOST_COMMENT_BLK\nGHOST_COMMENT_BLK2 */\nconst keptG7 = 7;\n",
        ['const keptG7 = 7;'], ['GHOST_COMMENT_BLK', 'GHOST_COMMENT_BLK2']);
    check('字符串内双斜杠与块注释符不误伤',
        "const url = 'http://example.com/a/*b';\nconst keptH8 = 8;\n",
        ["'http://example.com/a/*b'", 'const keptH8 = 8;'], []);
    const sep = stripComments('const v = GHOST_/* mid */TAIL;\n');
    if (sep.includes('GHOST_TAIL')) out.push('注释拼接防护: 注释两侧标识符被错误拼成一个 token');
    return out;
}

// #371 自证：模板栈状态机正确处理嵌套反引号、内层撇号/引号、${} 内注释/正则/花括号深度；
//   masked 中后续真代码不被吞、内层模板文本不泄漏，clean 对无注释模板逐字保留原文且全部样本等长保换行。
function selfCheckTemplateStack() {
    const out = [];
    const check = (label, src, maskedKeep, maskedDrop, cleanCheck) => {
        const r = lexImportSource(src);
        if (r.clean.length !== src.length || r.masked.length !== src.length) {
            out.push(`${label}: 长度不等 raw=${src.length} clean=${r.clean.length} masked=${r.masked.length}`);
        }
        const nl = (s) => (s.match(/\n/g) || []).length;
        if (nl(r.clean) !== nl(src) || nl(r.masked) !== nl(src)) out.push(`${label}: 换行数不一致`);
        for (const s of maskedKeep) if (!r.masked.includes(s)) out.push(`${label}: masked 吞掉真代码 ${s}`);
        for (const s of maskedDrop) if (r.masked.includes(s)) out.push(`${label}: 串内文本泄漏进 masked ${s}`);
        if (cleanCheck === 'EXACT' && r.clean !== src) out.push(`${label}: 无注释样本 clean 未逐字保原文`);
        else if (cleanCheck && cleanCheck !== 'EXACT') {
            for (const s of (cleanCheck.keep || [])) if (!r.clean.includes(s)) out.push(`${label}: clean 漏保留 ${s}`);
            for (const s of (cleanCheck.drop || [])) if (r.clean.includes(s)) out.push(`${label}: clean 未剥注释 ${s}`);
        }
    };
    check('嵌套模板内层撇号不吞后续枚举',
        "const s = `outer ${ `it's` } tail`;\nconst keptT1 = FACT_TYPES.X;\n",
        ['const keptT1 = FACT_TYPES.X;'], ["it's"], 'EXACT');
    check('内层模板文本不泄漏进代码面',
        'const s = `outer ${ `INNERTXT_MARK` } tail`;\nconst keptT2 = 2;\n',
        ['const keptT2 = 2;'], ['INNERTXT_MARK'], 'EXACT');
    check('插值内块注释含反引号不击穿',
        'const s = `a ${ /* ` tickMark */ val } b`;\nconst keptT3 = 3;\n',
        ['const keptT3 = 3;'], ['tickMark'], { keep: ['val'], drop: ['tickMark'] });
    check('插值内行注释含反引号换行后闭合',
        'const s = `a ${ alphaVal // ` tickRow\n + betaVal } b`;\nconst keptT4 = 4;\n',
        ['const keptT4 = 4;'], ['tickRow', 'alphaVal'], { keep: ['alphaVal', '+ betaVal'], drop: ['tickRow'] });
    check('插值内正则右括号与字符串花括号不提前闭合',
        "const s = `${ /}/.test(x) ? '}' : '{' }`;\nconst keptT5 = 5;\n",
        ['const keptT5 = 5;'], ['test(x)'], 'EXACT');
    check('插值内三元嵌套模板再含正则引号',
        'const s = `${ ok ? `innerMark ${ /[\'"]/.test(v) }` : \'no\' }`;\nconst keptT6 = 6;\n',
        ['const keptT6 = 6;'], ['innerMark'], 'EXACT');
    check('三层嵌套模板clean逐字保留',
        'const s = `a${ `b${ `c` }d` }e`;\nconst keptT7 = 7;\n',
        ['const keptT7 = 7;'], ['`'], 'EXACT');
    check('stripComments去模板外块注释保模板',
        '/* OUTER_BLOCK_MARK */\nconst t = `x${ `y` }z`;\nconst keptT8 = 8;\n',
        ['const keptT8 = 8;'], ['OUTER_BLOCK_MARK'], null);
    const sc = stripComments('/* OUTER_BLOCK_MARK */\nconst t = `x${ `y` }z`;\nconst keptT8 = 8;\n');
    if (sc.includes('OUTER_BLOCK_MARK') || !sc.includes('`x${ `y` }z`')) out.push('stripComments: 模板原文或外块注释处理不符');
    const rawUnclosed = 'const u = `a ${ `b ';
    const ru = lexImportSource(rawUnclosed);
    if (ru.clean.length !== rawUnclosed.length || ru.masked.length !== rawUnclosed.length) out.push('未闭合模板: 长度不等');
    return out;
}

// 检查 1：枚举 used-but-not-imported
export function scanEnumImport(code) {
    const { imported, fromPaths } = collectImports(code);
    // V1.6.6 #128：import 语句本身要保留原码（fromPaths 供断裂检查用），
    //   但"是否使用枚举"必须在字符串掩码副本上判——提示文案里的 FACT_TYPES.X 不是代码引用。
    const usageCode = maskStrings(code);
    const missing = [];
    for (const en of ENUM_NAMES) {
        if (imported.has(en)) continue;
        // 使用形式：ENUM.xxx / ENUM[xxx] / ENUM}（少见于解构结束时），不含裸提及
        const usageRe = new RegExp('\\b' + en + '\\s*[\\.\\[\\}]');
        if (usageRe.test(usageCode)) missing.push(en);
    }
    return { missing, imported, fromPaths };
}

// 检查 1.8：枚举成员引用完整性（引用的 ENUM.KEY 必须在 infra/56 里确有定义）
// 背景（2026-10-27 夜间第 140 轮 P0 取证）：上游 5818419a「小昭·姊身份职业改蝴蝶」在 ROLE_TYPES 里
//   用 BUTTERFLY:'蝴蝶' **顶掉**了 JAVELIN:'标枪'（是替换不是新增）⇒ ROLE_TYPES.JAVELIN 变 undefined
//   ⇒ core/07:85 `if (unit.role !== ROLE_TYPES.JAVELIN) return null;` 恒真（标枪专属选靶整条静默失效）、
//   core/10:151 标枪落位分支恒不进 —— 单元 role 仍是 '标枪'，与 undefined 永远不相等。
//   既有三类扫描一条都报不出：import 行好端端在，断的是"成员"不是"模块"，属于**覆盖面有洞**。
//   故补第四类。枚举表的键现场解析 infra/56 源码（唯一来源，不另抄一份清单 —— 第 124 轮通规）。
export function parseEnumMembers(code) {
    const clean = maskStrings(stripComments(code));
    const out = {};
    for (const name of ENUM_NAMES) {
        const headRe = new RegExp('export\\s+const\\s+' + name + '\\s*=\\s*Object\\.freeze\\(\\s*\\{');
        const hm = headRe.exec(clean);
        if (!hm) continue;
        const open = hm.index + hm[0].length - 1;
        let depth = 0;
        let blockStart = -1;
        const keys = [];
        for (let i = open; i < clean.length; i++) {
            const ch = clean[i];
            if (ch === '{') { depth++; if (depth === 1) blockStart = i; }
            else if (ch === '}') { depth--; if (depth === 0) break; }
            else if (ch === ':' && depth === 1 && blockStart >= 0) {
                const km = /([A-Za-z_$][\w$]*)\s*$/.exec(clean.slice(blockStart + 1, i));
                if (km) keys.push(km[1]);
            }
        }
        out[name] = keys;
    }
    return out;
}

// ENUM.x 位置上出现的非成员访问（对象/原型方法名），不算枚举成员引用
const ENUM_NON_MEMBER_KEYS = ['keys', 'values', 'entries', 'freeze', 'assign', 'hasOwnProperty',
    'length', 'name', 'prototype', 'toString', 'fromEntries'];
export function scanEnumMemberRefs(code, members) {
    const bad = [];
    for (const name of Object.keys(members)) {
        const set = new Set(members[name]);
        const re = new RegExp('(?<![\\w$.])\\b' + name + '\\.([A-Za-z_$][\\w$]*)', 'g');
        let m;
        while ((m = re.exec(code)) !== null) {
            const key = m[1];
            if (set.has(key)) continue;
            if (ENUM_NON_MEMBER_KEYS.indexOf(key) >= 0) continue;
            bad.push(name + '.' + key);
        }
    }
    return bad.filter((v, i, a) => a.indexOf(v) === i);
}

export function countEnumMemberRefs(code, members) {
    let n = 0;
    for (const name of Object.keys(members)) {
        const set = new Set(members[name]);
        const re = new RegExp('(?<![\\w$.])\\b' + name + '\\.([A-Za-z_$][\\w$]*)', 'g');
        let m;
        while ((m = re.exec(code)) !== null) {
            if (set.has(m[1]) || ENUM_NON_MEMBER_KEYS.indexOf(m[1]) >= 0) n++;
        }
    }
    return n;
}

// 自证断言（防本检查自身腐烂后恒绿 —— 解析不出成员表时必须报，不许静悄悄通过）：
//   ① 至少解析到 10 个枚举（ENUM_NAMES 共 13 个，个别非 freeze 写法可缺）；
//   ② ROLE_TYPES 成员不少于 5 种（战士/防战/远程/飞行 + 标枪/蝴蝶）；
//   ③ 全仓合法成员引用不少于 20 处（引用扫描器腐烂 ⇒ 第四类恒 0 条，与不跑同形）。
export function selfCheckEnumMembers(members, refCount) {
    const issues = [];
    const names = Object.keys(members);
    if (names.length < 10) issues.push('枚举成员表只解析到 ' + names.length + ' 个（下限 10）—— 抽取器已腐烂，第四类检查形同虚设');
    const roles = members.ROLE_TYPES || [];
    if (roles.length < 5) issues.push('ROLE_TYPES 只解析到 ' + roles.length + ' 个成员（下限 5）—— 抽取器已腐烂，标枪/蝴蝶类顶替事故将查不出');
    if (typeof refCount === 'number' && refCount < 20) {
        issues.push('全仓合法枚举成员引用只扫到 ' + refCount + ' 处（下限 20）—— 引用扫描器已腐烂，第四类恒 0 条与不跑同形');
    }
    return issues;
}

// 检查 1.5：共享符号 used-but-not-imported（eventBus/GlobalStore 等跨文件符号）
// 排除规则：a) 已 import；b) 本文件自导出/自定义；c) window.xxx 全局挂载引用
// 挂载缓存：window.X = 形式的全局挂载检测（当前仅 54-global-store 挂 GlobalStore）
let _mountsCache = null;
export async function detectWindowMounts() {
    if (_mountsCache) return _mountsCache;
    _mountsCache = {};
    const baseUrl = new URL('./', window.location.href).href;
    for (const rel of ['../infra/104-global-store.js', '../infra/101-event-bus.js']) {
        try {
            const resp = await fetch(new URL(rel, baseUrl).href + '?t=' + Date.now());
            if (!resp.ok) continue;
            const code = await resp.text();
            const re = /window\.(\w[\w$]*)\s*=/g;
            let m;
            while ((m = re.exec(code)) !== null) _mountsCache[m[1]] = true;
        } catch (e) { /* 网络失败按无挂载处理 */ }
    }
    return _mountsCache;
}

// ---- V1.4.0 形参作用域遮蔽三件套（修共享符号 4 条假红）----

// ① 掩码字符串/模板字面量、正则字面量与注释：内容换空格、保留换行（同偏移）。
//    两个用途：防串内括号把配平带偏；防串内 `eventBus.emit`/注释示例被当真使用。
//    #343：不再手写逐字符规则，直接复用 lexImportSource 的 masked 副本（识别正则 `/['"]/`、
//    字符类/转义/flags 与 `=>` 后正则，普通除法 `a / b` 不误判；输出长度与原码严格一致）。
export function maskStrings(code) {
    return lexImportSource(code).masked;
}

// ②a 解析形参绑定名：只取顶层逗号项里 `=` 之前的部分（不吞默认值表达式里的标识符），
//    简单参数名与解构 `{ a, b }`/`[x]` 内的名字都会收进 binds。
function parseParamBinds(paramSrc) {
    const binds = new Set();
    let depth = 0, item = '';
    const items = [];
    for (const ch of paramSrc) {
        if (ch === '(' || ch === '[' || ch === '{') depth++;
        else if (ch === ')' || ch === ']' || ch === '}') depth--;
        if (ch === ',' && depth === 0) { items.push(item); item = ''; }
        else item += ch;
    }
    items.push(item);
    for (let it of items) {
        const eq = it.indexOf('=');
        if (eq >= 0) it = it.slice(0, eq); // 截断默认值（解构体内 `=` 截断也无害：名字在 `=` 前）
        for (const m of it.matchAll(/[\w$]+/g)) binds.add(m[0]);
    }
    return binds;
}

// ②b 括号栈追踪「形参表 → 块体」区间：返回 [{ start, end, binds }]（start/end 为函数体 `{`..`}` 位置）。
//    排除 if/for/while/switch/catch/with 的控制语句括号（`if (eventBus)` 不是形参遮蔽）；
//    箭头表达式体（`=> expr` 非块体）不遮蔽 —— 宁误报不漏报。
export function collectParamScopes(code) {
    const scopes = [];
    const CTRL = new Set(['if', 'for', 'while', 'switch', 'catch', 'with']);
    for (let i = 0; i < code.length; i++) {
        if (code[i] !== '(') continue;
        // 找匹配 ')'
        let depth = 0, j = -1;
        for (let k = i; k < code.length; k++) {
            if (code[k] === '(') depth++;
            else if (code[k] === ')') { depth--; if (depth === 0) { j = k; break; } }
        }
        if (j < 0) return scopes; // 括号失衡（maskStrings 后已罕见），放弃后续
        // `)` 后跳空白；遇 `=>` 再跳箭头；之后必须是 `{` 才算函数体
        let k = j + 1;
        while (k < code.length && /\s/.test(code[k])) k++;
        if (code[k] === '=' && code[k + 1] === '>') {
            k += 2;
            while (k < code.length && /\s/.test(code[k])) k++;
        }
        if (code[k] !== '{') continue;
        // 控制语句排除：看 `(` 前最后一段标识符
        let p = i - 1;
        while (p >= 0 && /\s/.test(code[p])) p--;
        let e = p;
        while (e >= 0 && /[\w$]/.test(code[e])) e--;
        if (CTRL.has(code.slice(e + 1, p + 1))) continue;
        // 找匹配 '}'
        let bdepth = 0, end = -1;
        for (let t = k; t < code.length; t++) {
            if (code[t] === '{') bdepth++;
            else if (code[t] === '}') { bdepth--; if (bdepth === 0) { end = t; break; } }
        }
        if (end < 0) continue;
        const binds = parseParamBinds(code.slice(i + 1, j));
        if (binds.size) scopes.push({ start: k, end, binds });
    }
    return scopes;
}

export function scanSharedSymbolImport(code, mounts) {
    const { imported } = collectImports(code);
    const missing = [];
    // V1.4.0：usage 判定跑在掩码副本上，形参遮蔽区间内的命中不算"使用"
    const masked = maskStrings(code);
    const scopes = collectParamScopes(masked);
    for (const sym of SHARED_SYMBOLS) {
        if (imported.has(sym)) continue;
        // 本文件自定义/自导出该符号 → 不算缺失
        const defs = [
            '(?:^|\\n)\\s*export\\s+const\\s+' + sym + '\\b',
            '(?:^|\\n)\\s*(?:export\\s+)?function\\s+' + sym + '\\b',
            '(?:^|\\n)\\s*(?:export\\s+)?class\\s+' + sym + '\\b',
            '(?:^|\\n)\\s*(?:export\\s+)?(?:const|let|var)\\s+' + sym + '\\s*='
        ];
        if (defs.some(re => new RegExp(re, 'm').test(code))) continue;
        // 使用形式：仅成员访问(.)或调用(( )才算"需要import"；参数位/解构(后跟 , } )不算——
        // 引擎普遍 register(eventBus,...)/install({ eventBus }) 由调用方注入，无 import 也正确。
        // V1.4.0 起命中位置落在「绑定含该 sym 的函数体区间」内 = 形参遮蔽，不算缺失（修 4 条假红）。
        const usageRe = new RegExp('(?<![\\w$.])\\b' + sym + '\\s*[\\.\\(]', 'g');
        let m, unshadowed = false;
        while ((m = usageRe.exec(masked)) !== null) {
            const pos = m.index;
            const shadowed = scopes.some(s => s.binds.has(sym) && pos >= s.start && pos <= s.end);
            if (!shadowed) { unshadowed = true; break; }
        }
        if (unshadowed) missing.push({ sym, viaWindow: !!(mounts && mounts[sym]) });
    }
    return missing;
}

// 检查 2：import 相对路径存在性（resolve 到目标文件所在目录后 fetch）
export async function scanImportRefs(code, fileUrl) {
    const { fromPaths } = collectImports(code);
    const broken = [];
    for (const p of fromPaths) {
        if (!p.startsWith('.')) continue; // 非相对路径（包名/URL）跳过
        try {
            const target = new URL(p, fileUrl).href;
            const resp = await fetch(target, { method: 'GET' });
            if (!resp.ok) broken.push(p + ' (HTTP ' + resp.status + ')');
        } catch (e) {
            broken.push(p + ' (fetch失败 ' + (e.message || e) + ')');
        }
    }
    return broken;
}

// 检查 2.5（V1.7.5 #261）：import 相对路径大小写严格比对。
// 仅 Node 可列目录；浏览器无目录列表能力，返回空数组（不伪装报红，Node/手动 CLI 体检可见）。
export async function scanImportCaseMismatch(code, fileUrl) {
    if (!IS_NODE) return [];
    const nodeFs = await import('node:fs');
    const nodePath = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const { fromPaths } = collectImports(code);
    const startDir = nodePath.dirname(fileURLToPath(String(fileUrl).replace(/\?t=\d+$/, '')));
    const startParts = startDir.split(/[\\/]+/).filter(Boolean);
    const prefix = startDir.startsWith(nodePath.sep) ? nodePath.sep : '';
    const listDir = (parts) => {
        try { return nodeFs.readdirSync(prefix + nodePath.join(...parts)); } catch (e) { return null; }
    };
    const out = [];
    for (const p of fromPaths) {
        if (!p.startsWith('.')) continue;
        const diff = checkImportCase(p, startParts, listDir);
        if (diff) out.push(diff);
    }
    return out;
}

// 扫描面解析：主代码七个目录自动发现 + tests/ 显式登记项。
//   Node：fs 直接遍历（不依赖 manifest 新鲜度）；
//   浏览器：列不了目录，改读 manifest.json（全量文件唯一清单）再按同口径过滤。
//   发现失败不静默吞掉：把错误交给调用方报红，绝不用「扫不到」伪装成「全绿」。
export async function collectScanFiles(baseUrl) {
    const files = [];
    try {
        if (IS_NODE) {
            const nodeFs = await import('node:fs');
            const nodePath = await import('node:path');
            const { fileURLToPath } = await import('node:url');
            const root = nodePath.dirname(fileURLToPath(String(baseUrl)));
            for (const d of SCAN_DIRS) {
                const dp = nodePath.join(root, d);
                if (!nodeFs.existsSync(dp)) continue;
                (function walk(p) {
                    for (const f of nodeFs.readdirSync(p)) {
                        if (isExcludedSeg(f)) continue;
                        const fp = nodePath.join(p, f);
                        if (nodeFs.statSync(fp).isDirectory()) walk(fp);
                        else if (SCAN_EXT.test(f)) {
                            files.push('../' + nodePath.relative(root, fp).split(nodePath.sep).join('/'));
                        }
                    }
                })(dp);
            }
        } else {
            const resp = await fetch(new URL('../manifest.json', baseUrl).href + '?t=' + Date.now());
            if (!resp.ok) throw new Error('manifest.json HTTP ' + resp.status);
            const mf = await resp.json();
            for (const ent of (mf.files || [])) {
                const p = String(Array.isArray(ent) ? ent[0] : ent);
                if (!SCAN_EXT.test(p)) continue;
                const segs = p.split('/');
                if (!SCAN_DIRS.includes(segs[0])) continue;
                if (segs.some(isExcludedSeg)) continue;
                files.push('../' + p);
            }
        }
    } catch (e) {
        return { files: SCAN_FILES.slice(), error: '扫描面自动发现失败：' + (e.message || e) };
    }
    files.sort();
    // 去重：SCAN_FILES 里已登记的文件多半也会被自动发现，重复扫会重复报 issue
    return { files: [...new Set(files.concat(SCAN_FILES))], error: null };
}

// V1.6.7 #243：枚举源码取数——infra/106-battle-enums.js 已拆成聚合出口（export * from 114/115/116），
//   直接读 106 会拿到空壳 ⇒ parseEnumMembers 解析到 0 个枚举、第四类整类失明。
//   这里按 106 里的 export * 清单现场 fetch 各分片拼接（浏览器/Node CLI 同一套 fetch 垫片都可用）；
//   106 若未拆分（没有 export *）则返回自身全文，兼容旧结构。
export async function fetchEnumsSource(baseUrl, t0) {
    const rootResp = await fetch(new URL('../infra/106-battle-enums.js', baseUrl).href + '?t=' + t0);
    if (!rootResp.ok) return '';
    const rootText = await rootResp.text();
    const parts = [...rootText.matchAll(/export\s*\*\s*from\s*['"]\.\/([^'"]+)['"]/g)].map(m => m[1]);
    if (parts.length === 0) return rootText;
    let out = '';
    for (const f of parts) {
        try {
            const r = await fetch(new URL('../infra/' + f, baseUrl).href + '?t=' + t0);
            if (r.ok) out += await r.text() + '\n';
        } catch (e) { /* 缺片由 selfCheckEnumMembers 报红，不静默 */ }
    }
    return out;
}

// 一键静态扫描：返回结构化结果，供体检中心渲染
export async function runStaticScan() {
    const t0 = Date.now();
    const result = {
        files: 0,
        slots: {
            enumImport: { name: '枚举 import 缺失', issues: [] },
            sharedImport: { name: '共享符号 import 缺失', issues: [] },
            importRef: { name: 'import 引用断裂', issues: [] },
            enumMember: { name: '枚举成员未定义', issues: [] },
            deadFxAnchors: { name: '去锚定化残留 fxAnchors 字段', issues: [] },
            ruleTestShape: { name: '规则 test 返回形状', issues: [] },
            staleRuntimeRef: { name: '运行时消息里的悬空文件编号', issues: [] },
            forceSwitchDrift: { name: '体检登记的强制开关主代码没有', issues: [] },
            eventBusLiteral: { name: '事件总线信号名裸字符串', issues: [] },
            enumSubmoduleImport: { name: '绕过枚举聚合出口直连 114/115/116', issues: [] },
            ruleContract: { name: '规则文件契约字段缺失', issues: [] },
            fileVer: { name: '主代码文件缺少 export const VER', issues: [] },
            verPath: { name: '主代码文件 VER 常量文件名与实际路径不一致', issues: [] },
            ruleRegistryDup: { name: '121 规则表重复登记(local / from+export)', issues: [] },
            ruleNameDup: { name: '规则中文 name 重复', issues: [] },
            importCaseMismatch: { name: 'import 相对路径大小写不符', issues: [] },
            mainImportTests: { name: '主代码反向 import tests/', issues: [] },
            layerNumDup: { name: '主代码同层文件编号重复', issues: [] },
            ruleModuleFileMissing: { name: '121 RULE_MODULES.from 文件不存在', issues: [] },
            domainCode: { name: 'rule-domains 域码未在 domains.json 定义', issues: [] },
            ruleMultiExport: { name: 'health-rules 多导出存在未登记 121 的规则', issues: [] },
            packFileMissing: { name: '8007 打包清单 tests 文件不存在', issues: [] },
            domainFileMissing: { name: 'rule-domains 登记规则文件不存在', issues: [] },
            ruleExportMissing: { name: '121 RULE_MODULES export 名称不存在', issues: [] },
            packDup: { name: '8007 打包清单重复条目', issues: [] },
            scanFilesDup: { name: '9004 SCAN_FILES 重复条目', issues: [] },
            ruleUnregistered: { name: '规则文件未在 121 RULE_MODULES 登记', issues: [] }
        },
        enumRefCount: 0,
        elapsedMs: 0
    };
    for (const chk of EXTRA_STATIC_CHECKS) result.slots[chk.k] = { name: chk.name, issues: [] };
    const baseUrl = new URL('./', window.location.href).href; // tests/ 目录
    const mounts = await detectWindowMounts();
    // 扫描面先解析出来：自动发现失败必须报红（扫不到 ≠ 没问题）
    const scan = await collectScanFiles(baseUrl);
    if (scan.error) result.slots.importRef.issues.push(scan.error);
    // 第四类前置：先取 infra/56 源码解析枚举成员表（唯一来源），失败则自证报红而非静默跳过
    let enumMembers = {};
    try {
        enumMembers = parseEnumMembers(await fetchEnumsSource(baseUrl, t0));
    } catch (e) { /* 落空由 selfCheckEnumMembers 接管报红 */ }
    // 第七类前置：按扫描面文件名现算「每层实际存在哪些编号」，不另维护清单
    const layerNums = {};
    for (const rel of scan.files) {
        const mm = String(rel).replace(/^\.\.\//, '').match(/^([a-z]+)\/(\d{1,3})[^/]*$/);
        if (!mm) continue;
        const L = mm[1];
        if (!SCAN_DIRS.includes(L)) continue;
        (layerNums[L] || (layerNums[L] = new Set())).add(mm[2]);
    }
    // 第十四类前置：fetch 121 规则表（9002 RULE_MODULES）查重复登记（V1.7.3 #259）
    let ruleRegistrySrc = '';
    try {
        const reg = await fetch(new URL('./9002health-monitor.js', baseUrl).href + '?t=' + t0);
        if (reg.ok) ruleRegistrySrc = await reg.text();
    } catch (e) { /* 落空由 scanRuleModuleRegistryDuplicates 的「未找到」报红接管 */ }
    for (const it of scanRuleModuleRegistryDuplicates(ruleRegistrySrc)) {
        result.slots.ruleRegistryDup.issues.push(it);
    }
    // 第十八类：主代码七层同层文件编号重复（V1.7.7 #262）
    for (const it of scanDuplicateLayerNumbers(scan.files)) {
        result.slots.layerNumDup.issues.push(it);
    }
    // 第十九类：121 RULE_MODULES.from 指向文件存在性（V1.7.7 #263）
    const existingScanRels = new Set(scan.files);
    for (const it of scanRuleModuleMissingFiles(ruleRegistrySrc, existingScanRels)) {
        result.slots.ruleModuleFileMissing.issues.push(it);
    }
    // 第二十~二十七类前置：域注册 JSON / 8007 打包清单 / 9004 自身源码（V1.8.0 #266-#273）
    let domainsSrc = '', ruleDomainsSrc = '', packSrc = '', selfSrc = '';
    try {
        const [dr, rr2, pr, sr] = await Promise.all([
            fetch(new URL('./_registry/domains.json', baseUrl).href + '?t=' + t0),
            fetch(new URL('./_registry/rule-domains.json', baseUrl).href + '?t=' + t0),
            fetch(new URL('../tools/8007-ai-pack-config.js', baseUrl).href + '?t=' + t0),
            fetch(new URL('./9004static-scan.js', baseUrl).href + '?t=' + t0)
        ]);
        if (dr.ok) domainsSrc = await dr.text();
        if (rr2.ok) ruleDomainsSrc = await rr2.text();
        if (pr.ok) packSrc = await pr.text();
        if (sr.ok) selfSrc = await sr.text();
    } catch (e) { /* 落空由各槽解析失明/缺失报红接管 */ }
    for (const it of scanRuleDomainCodes(domainsSrc, ruleDomainsSrc)) result.slots.domainCode.issues.push(it);
    for (const it of scanRuleDomainFilesMissing(ruleDomainsSrc, new Set(scan.files.filter(r => /\/health-rules\//.test(r)).map(r => r.split('/').pop())))) result.slots.domainFileMissing.issues.push(it);
    for (const it of scanDuplicateScanFiles(selfSrc)) result.slots.scanFilesDup.issues.push(it);
    const packPaths = extractPackTestPaths(packSrc);
    const packExists = new Set();
    await Promise.all([...new Set(packPaths)].map(async (p) => {
        try {
            const resp = await fetch(new URL(p, baseUrl).href, { method: 'GET' });
            if (resp.ok) packExists.add(p);
        } catch (e) { /* 缺失在 scanPackMissingFiles 报 */ }
    }));
    for (const it of scanPackMissingFiles(packPaths, packExists)) result.slots.packFileMissing.issues.push(it);
    for (const it of scanPackDuplicatePaths(packPaths)) result.slots.packDup.issues.push(it);
    // 自证：抽取器腐烂时先把自己报红，否则本类恒绿＝假绿
    for (const it of selfCheckStaleRuntimeRefs()) {
        result.slots.staleRuntimeRef.issues.push('（自证）' + it);
    }
    // 第八类前置：fetch 体检配方 + 主代码初始化，做强制开关登记一致性对账
    let recipeSrc = '', initSrc = '';
    try {
        const rr = await fetch(new URL('./9005rule-recipes.js', baseUrl).href + '?t=' + t0);
        if (rr.ok) recipeSrc = await rr.text();
        const ir = await fetch(new URL('../modules/330-battle-init.js', baseUrl).href + '?t=' + t0);
        if (ir.ok) initSrc = await ir.text();
    } catch (e) { /* 落空由 scanForceSwitchDrift 的"检查未生效"报红接管 */ }
    for (const it of scanForceSwitchDrift(recipeSrc, initSrc)) {
        result.slots.forceSwitchDrift.issues.push(it);
    }
    for (const it of selfCheckForceSwitchDrift()) {
        result.slots.forceSwitchDrift.issues.push('（自证）' + it);
    }
    // 第 196 轮：文件缺失先攒着，收尾时与 import 侧合并判定（见循环内注释）
    const unreachable = [];
    const ruleNameEntries = [];
    for (const rel of scan.files) {
        const fileUrl = new URL(rel, baseUrl).href;
        let code;
        try {
            const resp = await fetch(fileUrl + '?t=' + t0);
            if (!resp.ok) {
                // 第 196 轮：缺文件的「文件读取 404」与「被谁 import 的 404」是同一条事实的两次播报。
                //   249~252 从未提交，此前各报一条（4+4=8 条），同一件事摊成 8 行，反倒让人以为是
                //   扫描器坏了。这里先记下缺口，等全仓扫完 import 侧再决定：有引用方 → 由引用方那条
                //   负责点名（写清被谁引），无人引用 → 才在此单报（真正游离的野登记项）。
                unreachable.push({ rel, why: '文件读取 HTTP ' + resp.status });
                continue;
            }
            code = await resp.text();
        } catch (e) {
            unreachable.push({ rel, why: '文件读取失败 ' + (e.message || e) });
            continue;
        }
        result.files++;
        // 三项检查统一跑在**剥掉注释**的副本上：注释里提一句枚举/符号不算"使用"（见 stripComments 注释）
        const scanCode = stripComments(code);
        // 检查 1：枚举 import 缺失（V1.6.6：函数内部已对 usage 做字符串掩码）
        const enumScan = scanEnumImport(scanCode);
        for (const en of enumScan.missing) {
            // 排除文件自身定义该常量（definitions 不算 usage）
            const selfDefRe = new RegExp('export\\s+const\\s+' + en + '\\b');
            if (selfDefRe.test(scanCode)) continue;
            result.slots.enumImport.issues.push(rel + '：使用 ' + en + ' 但未 import');
        }
        // 检查 1.5：共享符号 import 缺失（含 window 挂载的隐患级区分）
        for (const it of scanSharedSymbolImport(scanCode, mounts)) {
            result.slots.sharedImport.issues.push(rel + '：使用 ' + it.sym + ' 但未 import ' + (it.viaWindow ? '(走 window 挂载，隐患级)' : '(将运行时报错)'));
        }
        // 检查 2：import 引用断裂
        const broken = await scanImportRefs(scanCode, fileUrl);
        for (const b of broken) result.slots.importRef.issues.push(rel + ' → ' + b);
        // 检查 2.5：import 相对路径大小写与真实目录项不一致（V1.7.5 #261）
        for (const cm of await scanImportCaseMismatch(scanCode, fileUrl)) {
            result.slots.importCaseMismatch.issues.push(rel + ' → ' + cm);
        }
        // 检查 3：枚举成员引用完整性（ENUM.KEY 未在 infra/56 定义 ⇒ 恒 undefined 的静默死分支）
        //   V1.6.6 #128：同样在掩码副本上跑，字符串里的 FACT_TYPES.X 不算引用。
        const enumCode = maskStrings(scanCode);
        for (const bad of scanEnumMemberRefs(enumCode, enumMembers)) {
            result.slots.enumMember.issues.push(rel + '：引用 ' + bad + '，但 infra/56 未定义该成员'
                + '（运行时为 undefined，比较恒不等 ⇒ 分支静默失效）');
        }
        result.enumRefCount += countEnumMemberRefs(enumCode, enumMembers);
        // 检查 9：事件总线信号名裸字符串（V1.6.7 #243）
        for (const it of scanEventBusLiteral(scanCode)) {
            result.slots.eventBusLiteral.issues.push(rel + ' L' + it.line + '：eventBus.' + it.method
                + ' 首参为字符串字面量（应改用 SIGNAL_TYPES 枚举；裸串拼错/改名会静默永不触发）');
        }
        // 检查 10：绕过枚举聚合出口直连 114/115/116 子模块（V1.6.7 #243）
        for (const subPath of scanEnumSubmoduleImport(scanCode, rel)) {
            result.slots.enumSubmoduleImport.issues.push(rel + ' → ' + subPath
                + '（应经 ../infra/106-battle-enums.js 聚合出口 import）');
        }
        // 检查 17：主代码七层反向 import tests/（V1.7.6 #264）
        for (const badT of scanMainImportsTests(scanCode, rel)) {
            result.slots.mainImportTests.issues.push(rel + ' → ' + badT + '（主代码不得依赖体检代码，单向依赖红线）');
        }
        // 检查 12：主代码七层文件缺少 export const VER（V1.7.1 #255）
        if (/^\.\.\/(?:core|infra|modules|player|render|ui|fx)\//.test(rel) && !scanHasVer(code)) {
            result.slots.fileVer.issues.push(rel + '：缺少 export const VER（文件头规范要求版本常量；剥注释后仍未找到）');
        }
        // 检查 13：主代码七层文件 VER 常量文件名与真实路径不一致（V1.7.2 #258）
        if (/^\.\.\/(?:core|infra|modules|player|render|ui|fx)\//.test(rel)) {
            const badVer = scanVerPath(code, rel);
            if (badVer !== null) {
                result.slots.verPath.issues.push(rel + '：VER 声明的文件名与真实路径不一致（' + badVer + '，复制改名后漏改版本常量）');
            }
        }
        // 检查 5：运行时消息里的悬空文件编号（V1.6.0）
        //   为什么用原始 code 而非 scanCode：错误串就在字符串里，stripComments 会把它剥掉。
        for (const it of scanStaleRuntimeRefs(code, layerNums)) {
            result.slots.staleRuntimeRef.issues.push(rel + ' L' + it.line + '：运行时消息引用 ' + it.ref
                + '，但该层没有这个编号的文件（照着它去找必然找不到）—— ' + it.text);
        }
        // 检查 4：规则 test 返回形状（只对 health-rules/ 生效）
        //   失败返回普通字符串 ⇒ 回放器一律算 pass（229/227/228 假绿的根因），必须当场红。
        if (/\/health-rules\/[^/]+\.js$/.test(rel)) {
            ruleNameEntries.push({ rel, code });
            const shape = scanRuleTestShape(code);
            if (shape === null && isStandaloneCliGuard(code)) {
                // 独立 CLI 哨兵（929/930/931）：真退码通道，不经回放器，无需 test 函数
            } else if (shape === null) {
                result.slots.ruleTestShape.issues.push(rel + '：未找到 test 函数定义，静态守卫无法校验返回形状');
            } else {
                for (const it of shape) {
                    result.slots.ruleTestShape.issues.push(rel + ' L' + it.line + '：顶层 return 返回' + it.shape
                        + ' ' + it.text + ' —— 回放器只认 {fail:boolean,msg}，这种写法失败会被算成 pass（假绿）');
                }
            }
            if (!isStandaloneCliGuard(code)) {
                const missingContract = scanRuleContract(code);
                if (missingContract.length) {
                    result.slots.ruleContract.issues.push(rel + '：缺少契约字段 ' + missingContract.join(' / ')
                        + '（回放规则须导出 ruleNNN + group + 中文 name）');
                }
            }
        }
    }
    // 自证断言放收尾（引用总数要等全仓扫完才知道）—— 抽取器/扫描器任一腐烂，先把自己报红
    // 第 196 轮：合并「文件缺失」两处播报。规矩：
    //   ① 有引用方的缺失文件 → 只保留引用方那条（已写清「被谁引」），不再单报文件读取 404；
    //   ② 无人引用的缺失文件 → 单报一条，并点名「它只出现在 SCAN_FILES 登记里，全仓无人 import」；
    //   ③ 数量不变的原则：**没少报任何一个不可达目标**，只是同一目标不再报两遍。
    const uniq = [];
    for (const u of unreachable) {
        const rel = '../' + u.rel.replace(/^\.\//, '').replace(/^\.\.\//, '');
        const basename = rel.split('/').pop();
        const hasRef = result.slots.importRef.issues.some(line => line.includes(basename) && line.includes('→'));
        if (!hasRef) uniq.push(rel + ' (' + u.why + ')：它只出现在 SCAN_FILES 登记里，全仓无人 import');
    }
    for (const line of uniq) result.slots.importRef.issues.push(line);
    for (const it of selfCheckEnumMembers(enumMembers, result.enumRefCount)) {
        result.slots.enumMember.issues.push('（自证）' + it);
    }
    // 去锚定化防回归：专门扫历史持有 fxAnchors 的渲染/特效层（独立于 SCAN_FILES 的 3 项 import 检查）
    for (const rel of FX_ANCHOR_WATCH_FILES) {
        const fileUrl = new URL(rel, baseUrl).href;
        try {
            const resp = await fetch(fileUrl + '?t=' + t0);
            if (!resp.ok) { result.slots.deadFxAnchors.issues.push(rel + ' (文件读取 HTTP ' + resp.status + ')'); continue; }
            const code = await resp.text();
            if (scanDeadFxAnchors(code)) {
                result.slots.deadFxAnchors.issues.push(rel + '：检测到已废弃字段 fxAnchors（去锚定化后全仓清零，重新出现即回归）');
            }
        } catch (e) {
            result.slots.deadFxAnchors.issues.push(rel + ' (文件读取失败 ' + (e.message || e) + ')');
        }
    }
    for (const it of selfCheckCollectImports()) result.slots.enumImport.issues.push('（自证）' + it);
    for (const it of selfCheckMaskStrings()) result.slots.sharedImport.issues.push('（自证）' + it);
    for (const it of selfCheckStripComments()) result.slots.sharedImport.issues.push('（自证）' + it);
    for (const it of selfCheckTemplateStack()) result.slots.sharedImport.issues.push('（自证）' + it);
    for (const it of selfCheckEventBusLiteral()) result.slots.eventBusLiteral.issues.push('（自证）' + it);
    for (const it of selfCheckEnumSubmoduleImport()) result.slots.enumSubmoduleImport.issues.push('（自证）' + it);
    for (const it of selfCheckRuleContract()) result.slots.ruleContract.issues.push('（自证）' + it);
    for (const it of selfCheckHasVer()) result.slots.fileVer.issues.push('（自证）' + it);
    for (const it of selfCheckVerPath()) result.slots.verPath.issues.push('（自证）' + it);
    for (const it of selfCheckRuleRegistryDup()) result.slots.ruleRegistryDup.issues.push('（自证）' + it);
    for (const it of scanRuleNameDuplicates(ruleNameEntries)) result.slots.ruleNameDup.issues.push(it);
    for (const it of selfCheckRuleNameDuplicates()) result.slots.ruleNameDup.issues.push('（自证）' + it);
    for (const it of selfCheckImportCase()) result.slots.importCaseMismatch.issues.push('（自证）' + it);
    for (const it of selfCheckMainImportsTests()) result.slots.mainImportTests.issues.push('（自证）' + it);
    for (const it of selfCheckDuplicateLayerNumbers()) result.slots.layerNumDup.issues.push('（自证）' + it);
    for (const it of selfCheckRuleModuleMissingFiles()) result.slots.ruleModuleFileMissing.issues.push('（自证）' + it);
    for (const it of scanRuleMultiExports(ruleNameEntries, ruleRegistrySrc)) result.slots.ruleMultiExport.issues.push(it);
    for (const it of scanRuleModuleExports(ruleRegistrySrc, ruleNameEntries)) result.slots.ruleExportMissing.issues.push(it);
    for (const it of scanRuleUnregistered(ruleNameEntries, ruleRegistrySrc)) result.slots.ruleUnregistered.issues.push(it);
    for (const it of selfCheckRuleDomainCodes()) result.slots.domainCode.issues.push('（自证）' + it);
    for (const it of selfCheckRuleMultiExports()) result.slots.ruleMultiExport.issues.push('（自证）' + it);
    for (const it of selfCheckPackMissingFiles()) result.slots.packFileMissing.issues.push('（自证）' + it);
    for (const it of selfCheckRuleDomainFilesMissing()) result.slots.domainFileMissing.issues.push('（自证）' + it);
    for (const it of selfCheckRuleModuleExports()) result.slots.ruleExportMissing.issues.push('（自证）' + it);
    for (const it of selfCheckPackDuplicatePaths()) result.slots.packDup.issues.push('（自证）' + it);
    for (const it of selfCheckDuplicateScanFiles()) result.slots.scanFilesDup.issues.push('（自证）' + it);
    for (const it of selfCheckRuleUnregistered()) result.slots.ruleUnregistered.issues.push('（自证）' + it);
    // 第二十八~七十七类：50 项声明式静态契约检查（V1.9.0 #278-#327）
    const extraCtx = {
        domainsSrc, ruleDomainsSrc, recipesSrc: recipeSrc, packSrc, selfSrc,
        scanFiles: scan.files,
        ruleEntries: ruleNameEntries,
        ruleRows: parseRuleModuleRows(ruleRegistrySrc) || [],
        packPaths,
        healthFiles: scan.files.filter(r => /\/health-rules\//.test(r)).map(r => r.split('/').pop())
    };
    for (const chk of EXTRA_STATIC_CHECKS) {
        for (const it of chk.run(extraCtx)) result.slots[chk.k].issues.push(it);
        for (const it of extraSelfCheck(chk)) result.slots[chk.k].issues.push('（自证）' + it);
    }
    result.elapsedMs = Date.now() - t0;
    return result;
}

// --- Node CLI 自举（V1.2.0 补回）---
// 根因：本文件以往的 node 自举改动没并进 main（此处停在 V1.0.1，纯 export 无执行入口），
//   `node tests/9004static-scan.js` 什么都不跑却退出码 0 —— 是标准的"静默假绿"，比报红更危险。
// 修法：node 环境下垫两层浏览器依赖 ①file:// fetch（含去 `?t=` 缓存串）②window.location（指向
//   本文件所在 tests/ 目录，SCAN_FILES 的相对路径正是相对它解析），再跑全量扫描并打印。
//   **有 issue 必须退出码 1**，否则 CLI 形同虚设，等于换个姿势继续假绿。
// 浏览器侧不受影响：整段包在 isNode 分支内，并用 async IIFE 而非顶层 await，模块语义不变。
const isNode = IS_NODE;
if (isNode) {
    (async () => {
        const nodeFs = await import('node:fs');
        const { fileURLToPath } = await import('node:url');
        const toPath = (url) => fileURLToPath(String(url).replace(/\?t=\d+$/, ''));
        globalThis.window = globalThis;
        // baseUrl 由 runStaticScan 取 new URL('./', window.location.href)，故必须指向 tests/ 本身
        globalThis.window.location = { href: import.meta.url };
        globalThis.fetch = async (url) => {
            try {
                const text = nodeFs.readFileSync(toPath(url), 'utf8');
                return { ok: true, status: 200, text: async () => text, json: async () => JSON.parse(text) };
            } catch (e) {
                return { ok: false, status: 404, text: async () => '', json: async () => { throw e; } };
            }
        };
        const r = await runStaticScan();
        const slots = Object.values(r.slots);
        for (const s of slots) for (const it of s.issues) console.log('  ✗ [' + s.name + '] ' + it);
        const total = slots.reduce((n, s) => n + s.issues.length, 0);
        // 类数由 slots 现数，不写死——V1.6.0 加第七类时这里还印着「六类」，与实际不符。
        console.log(`静态快检：${r.files} 文件 / ${r.elapsedMs}ms / ${slots.length} 类 issue 合计 ${total} 条`);
        if (total > 0) process.exit(1);
    })();
}