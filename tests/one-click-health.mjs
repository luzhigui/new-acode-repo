// V1.6.6 | 2026-12-26 能量机制后续优化：MEANING 补「能量机制回归自证」文案（新挂 OBSERVES，保持新增未覆盖不扩大；只补呈现文案、不改判据/退码）。
// V1.6.5 | 2026-12-23（看板 #369）：MEANING 补 1 条——本轮新挂的「公共clean口径等价性对拍」观察项补中文文案，
//   保持「新增未覆盖=0」棘轮。只补文案、不改判据/退码。
// V1.6.4 | 2026-12-16（看板 #201）：MEANING 补 7 条——本轮新挂的「妹继承资格×整局时长轴对账 / 两轴自证」2 条，
//   + 夜间 370/371/372/373 四个观察桶 case 与「B类精英相位表可校验模板」5 条（并行会话挂载时漏配文案，
//   普查报「相对基线新增未覆盖 5 条」）。只补文案、未覆盖回 0，死 key 0；不改判据/退码。
// V1.6.3 | 2026-12-16（看板 #201）：随判据①收窄（A′）新挂的两个检查名补 MEANING 文案（保持「新增未覆盖=0」棘轮）。
// V1.6.2 | 2026-12-16（看板 #196）：MEANING 补齐剩余 36 条人话文案——104/104 全配、未覆盖 0、死 key 0；
//   基线 meaning-coverage-baseline.json 由 36 收缩到 0（只减）；每条文案读对应脚本头部实写 q/why/act，不写空话。
// V1.6.1 | 2026-12-15（看板 #194）：新挂 6 条守门同步补 MEANING 文案，保持「新增未覆盖=0」的棘轮。
// V1.6.0 | 2026-12-15（看板 #193）：MEANING 补 21 条文案——普查坐实 97 条检查名里 57 条无翻译、
//   真红一律落「其他」（用户看到的全是"详见原始输出"）。本轮先按脚本名即语义补读得准的 21 条，
//   其余进基线只报不判红（新件 tests/meaning-coverage-census.mjs）。纯呈现，不动判据/退码。
// V1.5.0 | 2026-12-15（看板 #187）：报告加「参数说明表漂移」单列区——读 param-read-guard 主判据 stdout
//   的 14 项真漂移（键/字段/类别），此前只活在命令行、用户点一键报告看不见。纯呈现，不动判据/退码/分母/tools/8025。
//   自证 17→20（S18 解析真调用 / S19 HTML 插值 / S20 spawn 主判据非 --selftest）。
// V1.4.3 | 2026-12-04 第95轮 #143：观察项渲染前把 hard:true（确定型守门·建议升 CHECKS）置顶，组内保持原序——20 条里 7 条最该看的散在中间。纯呈现，selfcheck 16→17（S17 真调排序）。退码/判据不动。
// V1.4.2 | 2026-12-04 第95轮 #142：观察项明细复用 humanLine(name) 的"这项在查什么" + kindOf({raw:key}) 语义标签——#140 只是让 20 条机器输出现形，用户仍看不懂。纯呈现，selfcheck 15→16（S16 真调两函数）。退码/判据不动。
// V1.4.1 | 2026-12-04 第95轮 #141：观察项区区分「有段且零失败」与「压根没段」——后者不得说"全部退出0"（没数据≠全绿，同 #130 教训）。加 hasObserveSection 真判定，selfcheck 14→15 证（S15 真调用三态）。纯呈现，退码/判据不动。
// V1.4.0 | 2026-12-04 第95轮 #140：报告加「观察项（供研判，不计退码）」单列区——#139 把观察项❌剔出红卡后它们彻底隐身（第94轮实跑18项失败一个都看不到）。改用公共件 extractObserveFails 读 run-all 末尾汇总段，纯呈现不改退码/判据；selfcheck 13→14 证（S14 真调解析器+钉住HTML插值/CSS）。
// one-click-health.mjs V1.0.0 | 2026-11-17 第25轮
// 傻瓜式深度体检：跑 node 侧全套守门，把机器输出翻成"人话报告"并写成 HTML，双击 bat 后自动打开。
// 为什么需要它：浏览器"全能体检"只查战中当场出错；账本对账/判据空转/基线回归这类问题
//   打一百局也看不出来，只能靠 node 全套守门。浏览器按钮跑不了 node，故做本地双击入口。
// 红线：只读跑现有测试，不改任何判据/阈值/基线/主代码；本报告纯呈现，不参与任何判定。
// V1.1.2 | 2026-11-26 第193轮：递归断链——调 run-all 时下发 HEALTH_ONECLICK_DEPTH=1（让嵌套的翻译自检
//   跳过动态段，不再二次 spawn 本脚本）；同时本脚本见到该变量直接早退，防任何路径上被套娃拉起建树。
// V1.3.7 | 2026-12-04 第93轮 #137续：kindOf 补认「回放器抛出异常」→工具没活·数据链断（此前错落"取证前提失效"）；
//        | 加 S13 真调 kindOf 验证 coverage 三类输出分类正确。纯呈现，不改退码/判据。
// V1.3.6 | 2026-12-03 #136：纠正 #130 的半边判断——coverage-report 有两种 ❌：
//   :43「没解析到任何规则结果」=数据链断/工具没活；:69「全程未触发N条」=真0触发空转。
//   第91轮实跑恰好命中前者，证明旧文案把它误讲成"0触发"、旧 S8 断言还把"数据链断"当禁词钉死。
//   修文案+S8(两种语义都要写清)+kindOf加"工具没活·数据链断"标签；#134 顺带补本轮唯一翻"其他"的对照器守卫自检。
// V1.3.5 | 2026-12-03 #135：报告卡给三类"非业务红"加显眼标签（故意反向样本/取证前提失效/不可判），
//   raw 特征识别、纯呈现——仍是红卡仍计退码，不改"这条算不算红"。selfcheck 10证→12证补 S11(标签在报告里)/S12(多key抢占禁令)。
// V1.3.4 | 2026-12-03 #132续：本轮 run-all --quick 实跑 15 条真实红里 14 条仍翻「其他」——按真实红逐条补 MEANING，
//   文案点出"工具没活/取证前提失效/不可判(退2)"与真业务红的区别；S10 MUST_HAVE 6→20 条。纯呈现，判据/阈值/退码未动。
// V1.3.3 | 2026-12-03 #132：高频红项补人话——历史报告 4 条翻「其他」的真实红项(主代码陈旧引用/规则绑定键漂移/D12规则自检/D12扫描器定向用例)
//   + 夜间固定红项(分层依赖方向/翻译层golden对照)共 6 条补 MEANING，D12扫描器文案点明"守卫前提失效=故意反向样本，不是工具坏"。
//   selfcheck 9证→10证补 S10：这 6 条高频红项必须有文案防掉回「其他」。纯呈现，判据/阈值/退码未动。
// V1.3.2 | 2026-12-03 #131：MEANING 死 key 清零——「版本漂移」(与"版本常量漂移"文案重复)删除、「静态快检」改名「静态扫描」
//   (命中 run-all 真实名)。selfcheck 8证→9证补 S9：每个 MEANING key 必须至少命中一条 run-all 检查名，防死 key 回潮。
//   12 条文案逐条核对真实脚本头部语义，语义无误；纯呈现，判据/阈值/退码未动。
// V1.3.1 | 2026-12-03 #130：MEANING 表人话解释对齐真实语义——「覆盖率/空转红线」旧文案写"没解析到规则结果=数据链断了"，
//   但 coverage-report 的 ❌ 实为"某规则全程触发0次=等价恒空转，退码1"，不是解析失败；「判据分支」由"整条规则死代码"
//   收准为"分支级空转"。selfcheck 6证→8证，补 S8 两条钉死该文案不再回潮。纯呈现，判据/阈值/退码未动。
// V1.3.0 | 2026-12-02 第84轮 #127：bugCandidates无数据时显式说「未产出」而非静默不显示。
//   根因：coverage-report 的 ❌ 已是「触发率0」语义，不再是「规则fail」，parseBugCandidates 旧格式前提失效；
//   不能改正则把"没跑到"误报成bug。纯呈现，判据/退码不动。
// V1.2.0 | 2026-12-01 第77轮 #119：selfcheck 4证→6证，补 HTML 大标题分母/红数呈现契约（防 #116 式误判）。
// V1.1.1 | 2026-11-25 第55轮：加 --selfcheck 早退分支（S6 四证），防参数被忽略导致递归建树（当晚实踩4棵残留）。
// V1.1.0 | 2026-11-22 第44轮：陈旧 worktree 注册从只打印 console 升级为写进 HTML 报告显著提示（只报告不自动删，防误伤别的会话）。
// V1.0.0 | 2026-11-21 第36轮：补 VER 常量与版本日志行（原文件无 VER，ver-drift 断言⑩判为无版本孤儿）。
export const VER = 'tests/one-click-health.mjs V1.6.6';

// 递归断链（第193轮）：本脚本一旦被"自己拉起的 run-all"再调起来，就会在上一棵树旁边再建一棵，无限套娃
//   （2026-11-26 实测 6 层嵌套 / ≈4.0 GB）。带该变量进来 = 处在这个套娃链路里，直接早退、不建树。
if (process.env.HEALTH_ONECLICK_DEPTH) {
    console.log('[早退] 检测到 HEALTH_ONECLICK_DEPTH：当前是嵌套调用，不再建工作树（递归断链），退出。');
    process.exit(3);
}

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { extractRedLines, parseBugCandidates, extractObserveFails, parseParamDrift } from './_lib/health-report-parse.mjs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
// 报告是产物，按用户红线①也放仓库外（与临时树同一父目录）
const OUTER_BASE = path.resolve(ROOT, '..', '_仓库外产物');
const OUT = path.join(OUTER_BASE, 'one-click-health-report.html');

// 每项红的人话解释：查的是什么 / 红了大概意味着 / 要不要管
//   —— 只做"翻译"，不替判据下结论；红线见上。
const MEANING = {
    '胜负基线闸门': { q: '拿当前战斗结果和历史存档比，看平衡有没有跑偏', why: '胜率/回合数跟存档对不上，可能是平衡改动，也可能是战斗跑歪了', act: '要管：找负责人确认是有意改平衡还是真回归（基线不能随便重录）' },
    '规则回放': { q: '把战斗重放一遍，逐条跑体检规则看有没有判失败', why: '有规则在回放里判了失败，说明某条机制的实际表现不符合预期', act: '要管：看报告里具体哪条规则、什么失败' },
    '账本对照': { q: '把"声称发出多少伤害/治疗"和"账本实际记了多少"对账', why: '声明和落地对不上，数值就没准', act: '要管：对不上的那条契约就是线索' },
    '判据分支': { q: '检查规则内部的判据分支有没有掉牙——哪个出口从没被走到', why: '分支级空转=规则整体在跑，但其中某个判据分支一次都没触发，那个分支等于没判（假绿）', act: '要管：补能打到该分支的样本，或确认该分支已冗余' },
    '静态扫描': { q: '扫源码找 import 断裂、枚举没定义这类静态问题', why: '这类问题通常要等运行时才炸', act: '要管：都是硬错误' },
    '锚点': { q: '检查变异测试用的锚点还找得到吗', why: '锚点失效=变异牙齿咬空，测试白跑', act: '要管：更新锚点' },
    '契约': { q: '核对事实契约有没有缺字段、脏契约', why: '契约脏=事实数据不可信', act: '要管：补字段或修口径' },
    // 第25轮实跑补充：首版报告 10 条红里 6 条翻成"其他"，下面是实际命中的项目名
    '蓄意轰拳': { q: '对账"蓄意轰拳"这个技能的伤害数值和写法口径', why: '结算块抽取失败，等于这条技能数值没人核对', act: '要管：抽取器口径要修' },
    '版本号遗忘抬升': { q: '检查改了代码有没有同步抬版本号', why: '版本没抬=追溯不到改动，别人以为没变', act: '小问题：补抬版本号' },
    '版本常量漂移': { q: '核对文件头注释的版本号和代码里的版本号对不对得上', why: '对不上说明谁改了没登记，追溯会乱', act: '小问题：补一行版本登记' },
    '精英注册一致性': { q: '核对精英单位在体检侧和主代码两侧登记是否一致', why: '登记缺失=体检漏查这类精英', act: '要管：体检侧补登记' },
    '恒空转自检': { q: '检查规则有没有变成"永远跳过"的死规则', why: '恒空转=规则看着在跑其实啥也不判', act: '要管：要么补样本要么撤规则' },
    '牙口证据链': { q: '核对变异测试的"牙齿"是否真能咬住问题', why: '证据链断了=变异测试白跑', act: '要管：补证据链' },
    '覆盖率/空转红线': { q: '逐条看规则在回放里到底被触发了几次，有没有哪条从头到尾一次都没跑到', why: '两种❌含义完全不同，看原始输出第一行：写"没解析到任何规则结果"=回放器崩了或输出格式变了，数据链断、工具没活，结论不作数；写"全程未触发N条"=规则真的0次触发，等于白挂着（真·空转）', act: '先分辨：数据链断就修回放输出格式、别当业务红；真0触发才补样本或撤规则' },
    // 第89轮 #132：历史报告里真实翻成"其他"的红项 + 每轮固定红项，逐条补人话（语义读自对应脚本头部）。
    '主代码陈旧引用扫描': { q: '扫主代码里"还引用着已删编号文件"的陈旧注释/引用，存量有棘轮不许悄悄洗大', why: '扫描发现基线外新增的陈旧引用——注释指向的目标文件已不存在，照着查会扑空', act: '要管：修掉这些陈旧引用；别用 --update 把新增的洗成存量' },
    '规则绑定键漂移自检': { q: '查规则认领战报用的字面量键，在主代码里是否还在', why: '规则靠某个字面量认领战报，主代码文案改名/撤除后该键零命中 ⇒ 那条判据恒不触发（假绿）', act: '要管：把判据键跟主代码现用文案对齐' },
    'D12规则自检': { q: '给两条"守门人自检"规则喂合成源码，正反样本各验一遍', why: '有判据不成立——注意这类是拿假代码测判据本身，红说明"守门人的守门人"出问题，结论一律不作数', act: '要管：查是哪条判据的反向/正向样本没咬住' },
    'D12扫描器定向用例': { q: '用13个夹具验扫描器六类反例，并故意断掉 acorn 验守卫会不会老实报"工具没活"', why: '报"守卫前提失效：acorn 缺失"多半是**故意拦掉 acorn 的反向样本在跑**（设计内红），不是扫描器坏了；真坏了是对端正向样本红', act: '先分辨：raw 里写"守卫前提失效"=预期内，别当工具坏；正向样本红才要管' },
    '分层依赖方向': { q: '查代码的层级依赖有没有反过来（低层引用高层）', why: '分层方向被破坏会让底层依赖上层，架构约束失效', act: '要管：多为跨线分叉的历史欠账，需负责人确认后再动' },
    '翻译层golden对照': { q: '拿翻译器的输出跟存档的 golden 样本逐字对照', why: '翻译层输出与存档首差字节对不上——可能是有意改了文案没重录，也可能是翻译器真跑偏', act: '要管：先确认是有意改文案（核实后可重录）还是翻译器回归' },
    // 第90轮 #132续：本轮 run-all 实跑真实红的 15 条里，14 条仍翻「其他」——按真实红补文案（语义读自对应脚本头部）。
    '沙箱易碎地基普查': { q: '查沙箱里体检依赖的地基文件（公共件/清单）缺不缺、能不能移植', why: '地基缺失会让一堆检查同时跑不起来，这是工具层故障不是业务红', act: '要管：补齐沙箱地基文件后重跑' },
    '第二份快照普查': { q: '查仓库里有没有换个名字重写一遍的第二份真相', why: '同一份事实被两处各存一份，改一处另一处陈旧，报告自己跟自己打架', act: '要管：收敛到唯一来源，删掉或改读' },
    '提交声称vs落盘对账': { q: '核对提交信息里声称的改动和实际落盘的文件对不对得上', why: '说改了没改、或改了没说，追溯链就断了', act: '要管：核实是哪笔提交不一致' },
    '守门人的守门人': { q: '查各个守门脚本本身有没有被架空（删了判据还照样绿）', why: '守门失效=它盯的那块从此没人管，比业务红更危险', act: '要管：查是哪条守门的判据被摘掉' },
    '输出标签耦合守门': { q: '查检查脚本打印的关键行格式，跟消费者用的解析正则还对不对得上', why: '生产者改了文案格式、消费者正则没跟上，解析 0 行结果被静默吞掉', act: '要管：对齐输出骨架与解析正则' },
    '清单新鲜度自检': { q: '查代码改了/加了之后，预装清单和指纹有没有同步更新', why: '清单陈旧=新文件不在体检视野里、或指纹对不上白跑', act: '要管：重生成清单；基线越棘轮须负责人确认' },
    '编排器自身完整性守门': { q: '查 run-all 自己的挂载清单是否自洽（重复挂载/同名异绑/hard 口径分裂）', why: '编排器自身有重复或矛盾声明，它报的通过数本身不可信', act: '要管：修挂载清单的重复或矛盾' },
    '机制装配收口守门': { q: '查体检侧机制装配是不是都走生产唯一总入口，没有手抄清单', why: '手抄装配会漏新机制，导致检查覆盖不到新玩法', act: '要管：改走唯一总入口' },
    '夜间成果合入守门': { q: '查夜检做的成果有没有合进主线', why: 'TRIP 表示有夜间成果没进主线，别把没合入误读成昨夜没干活', act: '要管：核对未合入清单，逐条融合' },
    '入口路径强制': { q: '查有没有代码绕过规定入口直接引用底层模块', why: '新增绕行入口会让统一守门被旁路', act: '要管：改回唯一入口；存量欠账按棘轮只减不增' },
    '转交块交付守门': { q: '查要主代码配合的话有没有同时附上可复制的代码块', why: '说要配合却不给块=空头话，问题永远没人接', act: '要管：补上转交块；基线不许当调节阀放宽' },
    'fact 覆盖交叉自检': { q: '查引擎发射的每种事实，体检侧是不是都有对应的消费规则', why: '有发射没消费=这类事实没人判，是永久盲区；脏树上结论作废', act: '要管：干净树重跑确认；真缺口则补消费规则' },
    '蛛袭死目标定向取证': { q: '用定向样本验蛛袭打已死目标这条收尾帧竞态分支', why: '静态自证没通过=取证前提失效，这条分支的结论暂不可信', act: '要管：前提失效先修取证，别当业务回归' },
    '两本账口径自检': { q: '把回放落的规则和账本产物两本账按同一口径对账', why: '读不出回放产物=不可判（退2），不是业务红；读出来对不上才是真缺口', act: '先补回放产物再判；不可判别当红' },
    // 第91轮 #134：本轮 run-all 实跑 15 条红里唯一翻「其他」的一条，按真实红补文案。
    '对照器守卫自检': { q: '用合成源码验对照器的契约行解析判据本身，防列名一改就解析出0条、脏契约变恒绿', why: '干净树上报"契约命中>0"=对照器自己检出脏契约，属真红；若来自脏树则结论作废', act: '要管：干净树重跑确认，再按报出的契约键查' },
    // 第193轮 #193：新普查坐实 97 条检查名里 57 条无文案、真红一律翻「其他」。先按「脚本名即语义」
    //   补 21 条读得准的，其余仍留「其他」并进基线（meaning-coverage-census 只报缺口，不判红）。
    '主代码编号守门': { q: '查主代码七个层里的文件编号有没有撞号、有没有文件漏了编号', why: '两个文件同号=引用必错；漏编号=引用无处可指', act: '要管：改号并同步引用' },
    '打包清单完整性(自动补全106)': { q: '检查打包清单有没有漏登 tests/ 里的文件', why: '磁盘有、清单没登记，打进包后那个规则或脚本直接不见（静默丢件）', act: '要管：让脚本自动补登，或手工补 106 清单' },
    '读参漂移守卫·抽取器自证': { q: '验「读参漂移守卫」的抽取器本身能不能正确读出参数读点', why: '抽取器自证失败=取样口径坏了，它报的漂移数一律不可信', act: '要管：先修抽取器，再谈漂移结论' },
    '顶层台词池键普查': { q: '把顶层台词池的键逐键分类，看有没有写了却永不取用的死键', why: '死键=文案白写，或键名跟主代码取用点对不上', act: '看 raw 分类结果再决定改文案还是改键' },
    '规则号段/归属对账': { q: '把 domains.json 的号段和 rule-domains.json 的归属对账', why: '两份账本自相矛盾，新规则查空号/查归属会被误导', act: '小问题：按 raw 差异重定基（改账本口径须人拍板）' },
    '文案实物漂移普查': { q: '核对文档/注释里写的版本号、域数、规则条数与实物是否一致', why: '文案落后于实物，照注释读代码的人会被误导', act: '小问题：改文案或注记' },
    '载荷死字段普查': { q: '查 fact 载荷里声明了却从没人读的字段', why: '死字段=契约写着有、实际无人消费，改它没人会发现', act: '要管：确认是冗余，还是消费点漏接' },
    '结构不可达分支扫描': { q: '查代码里结构上走不到的分支（静态层级错位、条件恒假）', why: '不可达=那段逻辑等于不存在，规则可能少判一半', act: '要管：删死分支或修条件' },
    '孤儿自检普查(不在清单里的)': { q: '把磁盘上有、run-all 清单里没有的 tests 脚本逐个跑一遍', why: '跑红了却没人盯=盲区', act: '要管：红了要么修，要么挂进清单' },
    'XIN_HUN_DEATH定向用例': { q: '用定向样本验「心魂/死亡」这条链在指定场景下的表现', why: '定向用例红=该场景的结算与预期不符（不是随机波动）', act: '要管：按 raw 的断言点查对应能力' },
    '变异树新鲜度绊线': { q: '查变异测试用的树是不是落后主线太多', why: '树陈旧=变异结论不可信，白跑一遍', act: '要管：按四步重刷，别在旧树上取证' },
    '强制开关登记漂移守门': { q: '核对体检侧登记的强制开关与主代码真实开关是否一致', why: '登记了主代码没有的开关=静默失效，勾了也不强制上场', act: '要管：对齐开关名' },
    '语义陈旧引用扫描': { q: '扫注释里指向已不存在编号文件的旧引用', why: '照注释去查会扑空', act: '要管：改成真实路径（存量按棘轮只减不增）' },
    '看板 open 计数守门': { q: '查共享看板是否始终留着 ≥3 个 open 任务', why: 'open 不够=下一个会话没活可领，流程断档', act: '要管：补任务格' },
    '体检报告解析自证': { q: '验体检报告解析器能不能正确读出红行和字段', why: '解析器哑火=后续统计全空，看着像全绿', act: '要管：修解析器' },
    '并行接力漂移守门': { q: '查并行会话接力时有没有把别人的改动带丢或带歪', why: '漂移=接力链断了，两边结论对不上', act: '要管：核对 raw 指出的文件' },
    '转交队列出口守门': { q: '查"要主代码配合"的转交项有没有出口（已落地或已撤销）', why: '只进不出=队列积压，问题永远悬着', act: '要管：给每条转交项一个状态' },
    '多会话文件所有权守门': { q: '查多个会话同时改同一文件有没有互相覆盖', why: '共享单工作树，覆盖=别人的活白干', act: '要管：按 raw 指出的文件协调' },
    '静态入口解耦守门': { q: '查静态快检入口有没有反向依赖游戏运行时', why: '耦合=静态检理想跑不起来', act: '要管：解耦' },
    '覆盖率语义自检': { q: '验覆盖率报告两种 ❌ 的语义有没有被混淆', why: '语义混了会把"数据链断"当成"规则空转"', act: '要管：对齐两种语义的判定' },
    '一键报告翻译覆盖度自检': { q: '查一键报告里还有多少红项会翻成「其他」', why: '翻译表缺文案，用户看到的是"详见原始输出"，等于没翻译', act: '小问题：补 MEANING 文案' },
    // 第194轮 #194：新挂进 run-all 观察区的 6 条，同步补文案（挂载普查的新增未覆盖必须为 0）。
    '顶层脚本挂载决策普查': { q: '把 tests 顶层脚本里没挂 run-all 的逐个归类：公共件/独立入口/一次性取证/疑似漏挂', why: '疑似漏挂=那个脚本永远不跑，它盯的问题没人知道；有自测开关却闲置也是浪费', act: '看 raw 的「疑似漏挂」清单，决定挂上去还是登记为故意不挂' },
    '词条钩子顺序守门': { q: '查词条/加成的钩子注册顺序有没有颠倒', why: '顺序反了会让先算后算结果不同，数值对不上', act: '要管：按 raw 指出的顺序点调整' },
    '回合结算顺序守门': { q: '查回合内各结算阶段的先后顺序有没有被改动', why: '结算顺序变了，同一份阵容的结果就会漂', act: '要管：确认是有意改序还是回归' },
    '商店真值守门': { q: '核对商店页面宣称的规则和实际实现是否一致（积分兑换/扣令与存档）', why: '页面写了但没实现=骗玩家；先扣钱后存档失败不回滚=扣钱不给货', act: '要管：按 raw 指出的条目对齐文案或实现' },
    '渲染断言骨架自检': { q: '验渲染断言骨架的正向装配能不能跑通', why: '骨架不通=渲染层的断言整体失效，画面问题查不出来', act: '要管：修骨架装配' },
    'hit机制迁移提醒': { q: '统计还有多少「命中」类机制没迁到统一信号上', why: '没迁完=新旧两套信号并存，同一事件可能触发两次或都不触发', act: '小问题：按迁移清单逐条迁，迁完数应下降' },
    '一键报告翻译覆盖率普查': { q: '统计 run-all 的检查名里还有多少条没有中文人话文案（真红会翻成「其他」）', why: '未覆盖=用户看到"详见原始输出"，等于没翻译；相对基线新增说明新挂的检查忘了配文案', act: '小问题：按 raw 的未覆盖清单补 MEANING 文案，补完把基线收缩' },
    'MECHANIC_META 覆盖守门': { q: '扫 MECHANIC_META 的覆盖、字段枚举和两栏真消费方登记是否齐全', why: '有机制元数据没登记或登记成没人消费，规则就认不出该机制', act: '要管：按 raw 指出的项补登记或对齐消费方' },
    'isDead修复回归护栏(蛛袭/寒毒)': { q: '盯住蛛袭/寒毒导致的死亡标记修复，防改动后 isDead 回归', why: '死亡标记又坏了=击杀播报和特效跟着错，战报自相矛盾', act: '要管：按 raw 的失败栈定位回归点' },
    '一键报告selfcheck': { q: '验一键报告自己没坏——文案表有没有死 key、HTML 插值有没有接上', why: 'selfcheck 红=报告呈现层自身失真，看到的结论不可信', act: '要管：修 one-click 的 selfcheck 断言' },
    '上游落地预演': { q: '在干净树上把上游改动叠进 tests 预演，看会不会冒出新失败或假绿', why: '预演红了=上游直接合进来会翻车，不能盲合', act: '要管：按 --evidence 看新增失败逐条归因' },
    '中央登记簿交叉对账': { q: '交叉核对几张中央登记簿之间的名字/字段是否对得上', why: '登记簿互相对不上=有一边漏登，体检会漏查或误判', act: '要管：对齐 raw 点名的登记项' },
    '九阴白骨爪三值同源取证': { q: '取证白骨爪的声明值/账本值/显示值是不是同一份来源', why: '三值不同源=伤害或斩杀数字看着对、实际算错', act: '要管：按取证数字查哪一路另抄了值' },
    '体检模块语法扫描守门': { q: '对 tests/ 下所有 js/mjs 跑 node --check 做语法扫描', why: '有脚本语法坏了=这个守门根本跑不起来，静默失效', act: '要管：修对应脚本的语法错误' },
    '信号通道守门(探针/fact藏匿点)': { q: '验证探针真的接到要盯的信号通道，没接错或藏错地方', why: '探针自己没接上却报零触发=把通道不通错判成机制没触发', act: '要管：按 raw 查探针注册点' },
    '值/名分离自证(离线断言)': { q: '自证表面命中/同源共享状态/同源同值这些读数只认代码真值、不认名字巧合', why: '自证红=读数口径坏了，报告分档数全不可信', act: '要管：修取样口径（剥注释/剥赋值左值）' },
    '兄分支惑心定向取证': { q: '用定向样本验兄分支惑心的四道前置是否挡住不该触发的情况', why: '取证红=惑心在兄分支上触发条件不对，可能出现不该有的魅惑', act: '要管：按 raw 的前置断言查' },
    '共享标志位撤销越界普查(离线断言)': { q: '普查共享布尔标志位被多机制共写、撤销时有没有一刀切清零别人的标志', why: '撤销越界=一个机制结束把另一个机制的标志也清了，状态串味', act: '要管：按候选写点/出口补独立撤销' },
    '共享识别词/命中落点自证(离线断言)': { q: '自证共享识别词、本名占比、命中落点这些读数的抽取口径', why: '自证红=读数瞎了（如中文分词吞名字），报告结论全错', act: '要管：修抽取口径再复跑' },
    '具名精英登记点普查(离线断言)': { q: '逐名列出具名精英的组件/注册/import/名单/台词六项登记点有无', why: '这项只报不判红；红多为缺项待人工核，不是硬缺陷', act: '看一眼：结构事实里缺多项的精英要不要补登记' },
    '双海克斯效应哨兵': { q: '验双海克斯下敌方补选次数和身上生效回合数有没有被真正记录', why: '指纹行零命中=STATS 探针可能被改坏或回放没跑起来，海克斯效果没人盯', act: '要管：查探针指纹和回放是否真跑了' },
    '变异指纹换行等价自证': { q: '自证变异指纹对 CRLF/LF 换行等价，别因换行不同误判指纹变了', why: '自证红=跨平台换行会把指纹判漂移，变异牙齿白咬', act: '要管：修换行归一口径' },
    '同源共享状态分档自证(离线断言)': { q: '自证同源共享状态按谁写谁读分档的读数准确', why: '自证红=分档口径坏了，共享状态观察结论不可信', act: '要管：修取样口径再复跑' },
    '地基可携化': { q: '查公共地基件在不同目录/环境能不能照常加载，不依赖真路径形态', why: '地基不可携=换环境就炸，自证探针写真形态还会污染真值', act: '要管：按 raw 修可携化口径' },
    '大样本fuzz(300seed×7关)': { q: '跑 300 种子×7 关的大样本，查崩溃/NaN/同格/越界/胜负矛盾', why: '大样本红=小样本没撞到的极端组合露馅了', act: '要管：按 raw 的种子和关卡复现' },
    '小昭命名指称守门': { q: '核对登记文案和规则里小昭·姊/妹的指称有没有记反', why: '指记反=规则盯错对象，sister/brother 机制判反', act: '要管：按 raw 点名的文案改正指称' },
    '巨马/carry定向取证': { q: '用定向样本取证巨马和 carry 加成，含白名单自证', why: '取证红=carry 的加成归属或白名单口径不对', act: '要管：按取证数字查加成来源' },
    '强制开关复位形态自检': { q: '自检用完强制开关后有没有复位干净，不让上一场污染下一场', why: '漏复位=下一场被上一场的 force 标志带歪，结论失真', act: '要管：补清场或修复位点' },
    '无出口状态键自证(离线断言)': { q: '自证无出口状态键（写了没有任何读取出口）这份读数的抽取', why: '自证红=清单口径坏了，写了没人读的键报不准', act: '要管：修取样口径再复跑' },
    '无出口键消费点分档自证(离线断言)': { q: '自证给无出口键补的谁在读分档读数准确', why: '自证红=分档瞎了，会把组外真有读点的键误报成死键', act: '要管：修分档口径' },
    '无头冒烟': { q: '真跑引擎做无头冒烟，不靠语法通过糊弄，含事件总线被吞异常陷阱', why: '冒烟红=引擎真跑有异常或数据卫生不达标，机制可能静默没跑', act: '要管：按 raw 的 console.error 栈查' },
    '流星成长渲染判据自检(离线断言)': { q: '自证流星成长这条渲染判据能真咬住错误，不是恒绿', why: '自检红=判据写松了，成长数值显示错了也报不出来', act: '要管：补能咬住的反向样本' },
    '海克斯分库启动链守门': { q: '验小昭 hexEnhance 迁到 002 分库后，启动链是否两条数据都加载', why: '启动链断了=带海克斯的局全崩，错误还被误读成别的原因', act: '要管：按 raw 补 load 调用' },
    '海克斯强化接线守门': { q: '验海克斯配置键到消费方的接线路径拼写正确、真读到了', why: '接线路径写错=护栏从来没真正检查过，假绿', act: '要管：修正 import/路径拼写' },
    '海克斯逐键双档覆盖': { q: '逐键检查海克斯在双海克斯开关下两个档位都有覆盖', why: '逐键红=某键只有一个档位被验，另一档静默漏', act: '要管：按 raw 点名的键补档位覆盖' },
    '海克斯配置三边闭环': { q: '验海克斯配置键→消费方→实际生效值三边闭环，防另抄硬编码', why: '三边红=改了配置但消费侧另有写死的值，改了不生效', act: '要管：按 raw 找硬编码副本' },
    '看板 open 数自动补格': { q: '当看板 open<3 时按口径算出该补哪几个占位任务', why: '这项只报告不写文件；红=看板快没活可领了', act: '看一眼：按 raw 建议补任务格' },
    '结论行挑选口径守门': { q: '验一键报告挑红项代表行的口径没被人重构时改坏', why: '口径坏=报告挑错行，人话解释对不上真红', act: '要管：修 pickKeyLine 的参数/口径' },
    '蝶血分支定向用例(妹永久嗜血)': { q: '用定向样本验妹形态永久嗜血这条分支的结算', why: '用例红=嗜血叠层或结算与预期不符', act: '要管：按 raw 的断言点查' },
    '观测值文案跟随自证(离线断言)': { q: '自证快照数字重录后，头注释牙清单里的观测值有没有跟着改', why: '自证红=判据绿但文档说谎，读文档的人被旧数字误导', act: '要管：同步头注释里的观测值' },
    '静默位移判据自检(离线断言)': { q: '自证静默位移判据能真咬住位移数值错误，不是恒绿', why: '自检红=判据写松，位移算错了也报不出来', act: '要管：补咬牙样本' },
    '韦一笑吸血额度判据自检(离线断言)': { q: '自证韦一笑吸血额度自洽链（heal≤nominal≤actual）能咬住越界', why: '自检红=额度链判据松了，吸血超额度也放过', act: '要管：补越界反向样本' },
    '飞天三档跨档判定守卫': { q: '验蜘蛛飞天 70/40/death 三档的跨档判定没有串档或漏档', why: '守卫红=蜘蛛在错误的血量档触发飞天/结卵，机制时序错', act: '要管：按 raw 的档位断言查' },
    '妹继承资格×整局时长轴对账': { q: '查妹的永久海克斯白名单：每个键都得真能进选池、真能写进妹的永久账本', why: '白名单键拿不到或写不进账本=妹该有的永久效果没生效', act: '要管：按 raw 指出的键逐个查白名单与实现' },
    '妹继承资格×整局时长轴两轴自证': { q: '把海克斯按「整局生效」和「妹可继承」两条轴分档，看两轴有没有被混着用', why: '两轴混用会把英雄专属被动误报成漏登记，也会把真漏登记放过去', act: '看 raw 的分档表，确认被动型海克斯确实不该被继承' },
    '登记表扫描面自证370': { q: '查机制登记键的扫描面是不是只扫了五个目录、漏了 player/fx/tools', why: '漏扫目录=有人真在读那个键也算成孤儿，覆盖率与登记结论全错', act: '要管：按 raw 指出的漏扫目录补扫' },
    '消费点补充面自证371': { q: '查消费点扫描是不是只按五个目录读、没把 player/fx/tools 算进来', why: '漏算消费点=机制看着没人用，其实有人在用', act: '要管：按 raw 的复核名单对齐扫描口径' },
    '断链旁证面自证372': { q: '查「无出口状态键」的旁证点名是不是漏扫了 player/fx/tools 三个目录', why: '旁证漏扫=键其实有出口，却被判成断链，机制白改', act: '要管：按 raw 指出的键核对真实读写点' },
    '命中落点面自证373': { q: '查"本模块零命中"的 12 项到底缺在坐标失效、目录坐标、共享文件还是专属文件', why: '零命中的性质不同：坐标写废要改坐标，共享文件要换扫描词，缺专属文件才要补规则', act: '看 raw 的四档与逐项落点，按档位处理' },
    '能量机制回归自证': { q: '查能量条回能规则、五专属与四通用奥义、满能待发、奥义公告渲染、--no-energy 开关是否仍符合约定', why: '能量是跨角色通用系统，规则漂移会影响全部角色强度与战报呈现', act: '看 raw 的 K373 失败项，按条修复对应模块/渲染/工具' },
    'B类精英相位表可校验模板': { q: '查 B 类精英手写状态机的相位表有没有可导出的机器可校验版本', why: '相位表写错只 console.warn、槽位名拼错也静默，错误要到特定场合才炸', act: '要管：按 raw 的提示补可导出/可校验的相位表' },
    '公共clean口径等价性对拍': { q: '查两份并存的公共「剥注释」口径（公共词法内核 vs static-truth-slice）在真树源码上是不是逐字等价', why: '两份口径不一致=同一份源码在两处体检里被读成两样，结论会互相打架却没人知道', act: '看 raw 的差异清单：若差异只落在注释文本上可忽略；若落在真代码上必须先统一口径' },
};

// #141：run-all 输出里到底有没有观察项段？没有就绝不能说"全部退出 0"——
//   那跟 #130「没数据≠全绿」是同一款谎：脚本中途崩、老版本 run-all、参数裁掉观察项，
//   都会让 extractObserveFails 返回空数组，但空数组 ≠ 全绿。
function hasObserveSection(output) {
    return /观察项（取证类探针|⚠ 观察项 \d+ 项退出非 0/.test(String(output || ''));
}

// #143：确定型守门（hard:true）置顶，稳定排序保持组内原序——用户第一眼该看到"建议升 CHECKS"的项。
function sortObserveFails(list) {
    return [...list].sort((a, b) => Number(!!b.hard) - Number(!!a.hard));
}

function humanLine(raw) {
    const line = String(raw || '').trim();
    for (const [key, m] of Object.entries(MEANING)) {
        if (line.includes(key)) return { key, ...m, raw: line };
    }
    return { key: '其他', q: '这项守门在查一个问题', why: '详见原始输出', act: '看原始输出判断', raw: line };
}

// #135：exit=1 的三种语义在报告卡上分开标注 —— 纯呈现，不碰退码/判定口径。
//   它仍然是一张红卡、仍计入 reds（"这条算不算红"由各脚本自己决定，这里不改），
//   只是多一枚标签：让人一眼分清"真业务红 / 工具没活 / 故意反向样本 / 不可判"。
//   判据：只认 raw 里的特征字样，不凭 key 猜——同一脚本换样本可能落不同语义。
function kindOf(x) {
    const raw = String(x.raw || '');
    if (/没解析到任何规则结果|回放器输出格式可能变了|回放器抛出异常/.test(raw)) return { label: '工具没活·数据链断', cls: 'kind-tool' };
    if (/守卫前提失效|acorn 缺失/.test(raw)) return { label: '故意反向样本', cls: 'kind-sample' };
    if (/不可判|读不出回放产物|exit\s*=\s*2/.test(raw)) return { label: '不可判·非业务红', cls: 'kind-tool' };
    if (/脏树|结论作废|工具没活|前提失效/.test(raw)) return { label: '取证前提失效', cls: 'kind-tool' };
    return null;  // 没特征 = 真业务红，不加标签（原样呈现）
}

// ★ 必须在干净树上跑：共享主树常年有并行会话 WIP，规则回放会崩/失真，
//   报出来的"脏树警告"是假红，不能给用户当结论（skill §1.5 铁律）。
//   做法：从当前 HEAD 建一个临时 detached worktree，在里面跑，跑完即删。
// ★ 三条红线（用户 2026-11-18 明确）：
//   ① 临时产物一律放【仓库外】——用户指定 D 盘 new-acode-repo 的同级 `_仓库外产物/` 下；
//      放 ROOT 内会被 git worktree 复制进去层层嵌套（第27轮踩过5层、跑批劣化到18分钟卡死）。
//   ② 不在临时目录 git init / git clone —— 本脚本只用 `git worktree add --detach`（由主仓注册、
//      临时树里只有一个 .git 指针文件，不是独立仓库），且路径在仓库外，主仓目录树里不会出现嵌套 .git。
//   ③ 不设任何 ACL；所有 spawn 均 spawnSync 同步等待，脚本退出前子进程必已结束，不留句柄占目录。
const WORKTREE = path.join(OUTER_BASE, '.tmp-oneclick-health');
// 硬断言：临时树绝不能落在主仓目录树内（防嵌套/误跟踪）
if (WORKTREE === ROOT || WORKTREE.startsWith(ROOT + path.sep)) {
    console.error('[红线] 临时目录必须在仓库外，当前=' + WORKTREE + ' 主仓=' + ROOT);
    process.exit(2);
}
fs.mkdirSync(OUTER_BASE, { recursive: true });
// 第44轮：陈旧 worktree 注册收集——原来只 console.error，一键报告页看不到（用户只看 HTML）。
//   只报告、不自动删（自动删有误伤别的会话的风险），把清单带进报告显著提示。
const STALE_WORKTREES = [];
function cleanWorktree() {
    spawnSync('git', ['worktree', 'remove', '--force', WORKTREE], { cwd: ROOT, encoding: 'utf8' });
    spawnSync('git', ['worktree', 'prune'], { cwd: ROOT, encoding: 'utf8' });
    try { fs.rmSync(WORKTREE, { recursive: true, force: true }); } catch (e) {}
    // 不静默吞失败：目录还在 = 有子进程占句柄（用户红线③），明确报错 + 给手动清理命令
    if (fs.existsSync(WORKTREE)) {
        console.error('[清理失败] 临时目录仍被占用：' + WORKTREE);
        console.error('  可能原因：体检子进程未退出（红线③）。请确认无 node 进程后再删：');
        console.error('  rmdir /s /q "' + WORKTREE + '"');
    }
    // 陈旧 worktree 注册检测：同名 worktree 若注册多于1条 = 历史嵌套残留。
    //   不自动删 .git/worktrees/*（危险、可能碰别人），只报错让人处理（第27轮踩过5条陈旧注册）。
    const wl = spawnSync('git', ['worktree', 'list', '--porcelain'], { cwd: ROOT, encoding: 'utf8' });
    const paths = String(wl.stdout || '').split(/\r?\n/).filter(l => l.startsWith('worktree ') && l.includes('oneclick-health'));
    if (paths.length > 1) {
        console.error('[陈旧注册] 检测到 ' + paths.length + ' 条 oneclick worktree 注册（应为0~1）：');
        paths.forEach(l => console.error('  ' + l));
        console.error('  请人工清理 .git/worktrees/-tmp-oneclick-health* 后重跑（脚本不自动删，防误伤）。');
        STALE_WORKTREES.length = 0;
        STALE_WORKTREES.push(...paths);
    }
}
// ── S6 自证（第55轮）：防「--selfcheck 被静默忽略 → 直接跑完整体检 → 递归建树」事故 ──
//   纯读自身源码、不建树不跑子进程，秒级。任何一项不成立即退 1。
if (process.argv.includes('--selfcheck')) {
    const src = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
    const errs = [];
    if (!/const STALE_WORKTREES = \[\]/.test(src)) errs.push('S6 缺 STALE_WORKTREES 收集数组');
    if (!/STALE_WORKTREES\.push\(\.\.\.paths\)/.test(src)) errs.push('S6 警示数据未被填充');
    if (!/\$\{STALE_WORKTREES\.length \?/.test(src)) errs.push('S6 HTML 模板缺插值（警示块没进报告）');
    if (!/if \(process\.argv\.includes\('--selfcheck'\)\)/.test(src)) errs.push('S6 自证早退分支自身丢失');
    // S7 #119：HTML 大标题必须同时含分母(passCount)和红数(reds.length)——防 #116 式误判
    //   （第71轮我 grep 错格式就以为报告缺分母，实则一直在；这里把呈现契约钉死）。
    if (!/class="big"[^>]*>\$\{passCount/.test(src)) errs.push('S7 HTML 大标题缺分母 passCount');
    if (!/\$\{reds\.length\} 项红/.test(src)) errs.push('S7 HTML 大标题缺红数 reds.length');
    // S8 #130 立、#136 纠正：coverage-report 实际有两种 ❌（源码 :43 解析失败 / :69 全程未触发）。
    //   #130 只看到"0触发"一种，还把"数据链断"写成禁词钉死——第91轮实跑恰好命中解析失败那种，
    //   证明旧断言把正确语义判成回潮。改为两种语义都必须写清，防再次只说一半。
    if (!/没解析到任何规则结果/.test(MEANING['覆盖率/空转红线'].why)) errs.push('S8 覆盖率/空转红线 why 缺"数据链断/工具没活"语义');
    if (!/全程未触发/.test(MEANING['覆盖率/空转红线'].why)) errs.push('S8 覆盖率/空转红线 why 缺"0触发空转"语义');
    // S9 #131：MEANING 表不许有"死 key"——每个 key 必须至少命中一条 run-all 的 CHECK/OBSERVE 名，
    //   否则 humanLine 永远走不到它，是白维护的翻译项（#28 首版就埋了「版本漂移」「静态快检」两条死 key）。
    const raSrc = fs.readFileSync(path.join(HERE, 'run-all.mjs'), 'utf8');
    const checkNames = [...raSrc.matchAll(/name: '([^']+)'/g)].map(m => m[1]);
    for (const k of Object.keys(MEANING)) {
        if (!checkNames.some(n => n.includes(k))) errs.push('S9 MEANING 死 key「' + k + '」：命中不了任何 run-all 检查名，永远不会被翻译');
    }
    // S10 #132：历史报告里真实出现过的红项 + 每轮固定红项，必须有人话文案，不许掉回"其他"。
    //   取证：12-02 报告里 4 条红翻成「其他」；夜间 305-309 红名单固定含「分层依赖方向」「翻译层golden对照」。
    const MUST_HAVE = ['主代码陈旧引用扫描', '规则绑定键漂移自检', 'D12规则自检', 'D12扫描器定向用例', '分层依赖方向', '翻译层golden对照',
        '沙箱易碎地基普查', '第二份快照普查', '提交声称vs落盘对账', '守门人的守门人', '输出标签耦合守门', '清单新鲜度自检',
        '编排器自身完整性守门', '机制装配收口守门', '夜间成果合入守门', '入口路径强制', '转交块交付守门', 'fact 覆盖交叉自检',
        '蛛袭死目标定向取证', '两本账口径自检', '对照器守卫自检'];
    for (const k of MUST_HAVE) {
        if (!MEANING[k]) errs.push('S10 高频红项「' + k + '」缺 MEANING 文案，会翻成"其他"');
    }
    // S11 #135：三类"非业务红"的显眼标签必须真在报告里——只管呈现，不改"这条算不算红"。
    if (!/function kindOf\(/.test(src)) errs.push('S11 缺 kindOf 语义分类器');
    if (!/\$\{kind \?/.test(src)) errs.push('S11 HTML 卡片缺 kind 标签插值');
    if (!/\.kind-tool\{/.test(src) || !/\.kind-sample\{/.test(src)) errs.push('S11 缺 kind 标签 CSS');
    // 只查 kindOf 函数体，不查全文件——否则把标签写进本断言的数组里就能骗过自己（同 #129「自检零调用」教训）。
    const kindBody = (src.match(/function kindOf\(x\) \{[\s\S]*?\n\}/) || [''])[0];
    for (const lbl of ['故意反向样本', '取证前提失效', '不可判·非业务红', '工具没活·数据链断']) {
        if (!kindBody.includes(lbl)) errs.push('S11 kindOf 缺语义标签「' + lbl + '」');
    }
    // S12 #135续：humanLine 按表顺序取首个命中 key——一条检查名若命中多个 key，后面那些永远走不到（抢占）。
    for (const n of checkNames) {
        const hits = Object.keys(MEANING).filter(k => n.includes(k));
        if (hits.length > 1) errs.push('S12 检查名「' + n + '」同时命中 ' + hits.length + ' 个 key [' + hits.join(' | ') + ']，后者被抢占');
    }
    // S13 #137：coverage 三类输出的语义标签必须真分类正确（真调 kindOf，不是查字符串）。
    //   第93轮踩坑：脚本加了「回放器抛出异常」标签，但 kindOf 没认→落到"取证前提失效"关键词，两层语义打架。
    const covCases = [
        ['覆盖率/空转红线 ❌ [语义:工具没活/数据链断] 没解析到任何规则结果', '工具没活·数据链断'],
        ['覆盖率/空转红线 ❌ [语义:工具没活/回放器异常] 回放器抛出异常', '工具没活·数据链断'],
        ['覆盖率/空转红线 ❌ [语义:真0触发/空转] 全程未触发 3 条', null],
    ];
    for (const [raw, want] of covCases) {
        const got = kindOf({ raw })?.label || null;
        if (got !== want) errs.push('S13 coverage 语义标签错配：期望「' + want + '」实得「' + got + '」← ' + raw.slice(0, 30));
    }
    // S14 #140：观察项单列区不能"写了没接上"——真调解析器 + 钉住主流程调用与 HTML 插值/CSS。
    const obsRaw = [
        '结果：13/28 通过',
        '⚠ 观察项 1 项退出非 0（按现行 OBSERVES 口径不计退码，待人工研判）：',
        '   · [确定型守门·建议升 CHECKS 开红] 清单新鲜度自检  exit=1  RESULT: 指纹过期',
    ].join('\n');
    const parsedObs = extractObserveFails(obsRaw);
    if (parsedObs.length !== 1 || parsedObs[0].name !== '清单新鲜度自检' || parsedObs[0].hard !== true)
        errs.push('S14 extractObserveFails 真调用失败（汇总段没解出观察项）');
    if (!/const observeFails = extractObserveFails\(out\)/.test(src)) errs.push('S14 主流程没真调 extractObserveFails');
    if (!/const observeRows = /.test(src) || !/\$\{observeRows\}/.test(src)) errs.push('S14 观察项区块没接进 HTML 模板');
    if (!/\.observes\{/.test(src)) errs.push('S14 缺观察项区块 CSS');
    // S15 #141：有段/汇总段/无段三态必须真调 hasObserveSection，不许用 src.includes 自证自己。
    const obsSectionCases = [
        ['结果：13/28 通过\n观察项（取证类探针，结果供人工研判、不计退码）：\n  🔎 全绿项 12ms', true],
        ['结果：13/28 通过\n⚠ 观察项 1 项退出非 0（按现行 OBSERVES 口径不计退码，待人工研判）：\n   · 名 exit=1 key', true],
        ['结果：13/28 通过，耗时 1s', false],
    ];
    for (const [s, want] of obsSectionCases) {
        if (hasObserveSection(s) !== want) errs.push('S15 观察项段判定错：期望 ' + want + ' ← ' + s.slice(0, 24));
    }
    if (!/const observeSection = hasObserveSection\(out\)/.test(src)) errs.push('S15 主流程没真调 hasObserveSection');
    if (!/\$\{observeTitle\}/.test(src)) errs.push('S15 HTML 标题没接三态结果');
    if (!/结论不可判/.test(src)) errs.push('S15 缺「无段不可判」文案');
    // S16 #142：观察项明细的人话与语义标签必须真调 humanLine/kindOf（不是摆两个字符串骗自己）。
    const obsHuman = humanLine('清单新鲜度自检');
    if (obsHuman.key === '其他' || !obsHuman.q) errs.push('S16 humanLine 没认出已知观察项名');
    const obsKind = kindOf({ raw: '守卫前提失效：acorn 缺失' });
    if (!obsKind || obsKind.label !== '故意反向样本') errs.push('S16 kindOf 没给观察项 key 打语义标签');
    if (!/const m = humanLine\(f\.name\)/.test(src) || !/kindOf\(\{ raw: f\.key \}\)/.test(src)) errs.push('S16 观察项渲染没真调 humanLine/kindOf');
    if (!/\$\{esc\(m\.q\)\}/.test(src) || !/\$\{esc\(kind\.label\)\}/.test(src)) errs.push('S16 观察项 HTML 没接人话/标签');
    // S17 #143：确定型守门置顶要真调排序函数，且组内保持原序（不许连带把非 hard 打乱）。
    const ordered = sortObserveFails([
        { name: 'A', hard: false }, { name: 'B', hard: true },
        { name: 'C', hard: false }, { name: 'D', hard: true },
    ]);
    if (ordered.map(x => x.name).join(',') !== 'B,D,A,C') errs.push('S17 hard项未置顶或组内乱序：' + ordered.map(x => x.name).join(','));
    if (!/sortObserveFails\(observeFails\)/.test(src)) errs.push('S17 主流程没真调 sortObserveFails');
    // S18 #187：漂移区必须真调 parseParamDrift（公共件），不能摆字符串骗自己。
    const driftS = parseParamDrift('  ✗ [表陈旧（源码已不读该技能键）] eagleEye\n  ✗ [表遗漏（源码读了，表未登记）] redBlood 字段「swapHealPct」');
    if (driftS.length !== 2 || driftS[1].field !== 'swapHealPct') errs.push('S18 parseParamDrift 没真解析出2条');
    if (!/const paramDrift = parseParamDrift\(driftOut\)/.test(src)) errs.push('S18 主流程没真调 parseParamDrift');
    // S19 HTML 必须真插值漂移区，否则解析了也不显示（#28/#140 老坑）。
    if (!/\$\{paramDrift\.length \?/.test(src)) errs.push('S19 HTML 模板缺漂移区插值');
    if (!/paramDrift\.map\(d =>/.test(src)) errs.push('S19 HTML 没渲染漂移明细行');
    // S20 必须 spawn 主判据（无 --selftest），否则拿不到 14 项明细——这正是 #187 的根因。
    const spawnLine = src.split(/\r?\n/).find(l => /spawnSync\(process\.execPath.*param-read-guard\.mjs/.test(l)) || '';
    if (!spawnLine) errs.push('S20 没单独 spawn param-read-guard 主判据');
    if (spawnLine && /--selftest/.test(spawnLine)) errs.push('S20 漂移spawn误用--selftest(拿不到明细)');
    if (!/let r, out, exit, driftOut = '';/.test(src)) errs.push('S20 driftOut 未声明');
    if (errs.length) { errs.forEach(e => console.log('❌ ' + e)); process.exit(1); }
    console.log('RESULT: PASS —— 一键体检 selfcheck 20/20（警示块4证 + HTML大标题分母/红数2证 + MEANING语义2证 + 死key 1证 + 高频红项1证 + 三类语义标签1证 + 多key抢占1证 + coverage语义分类1证 + 观察项单列区真调用1证 + 观察项段三态1证 + 观察项人话/语义真调用1证 + 确定型守门置顶1证 + 漂移区真调用/HTML插值/主判据spawn 3证）');
    process.exit(0);
}

cleanWorktree();  // 清理上次残留
const wt = spawnSync('git', ['worktree', 'add', '--detach', WORKTREE, 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
if (wt.status !== 0) {
    console.error('建干净工作树失败：' + (wt.stderr || wt.stdout || ''));
    process.exit(2);
}
console.log('已在干净树上开跑（避免脏树假红）…');
const t0 = Date.now();
let r, out, exit, driftOut = '';
try {
    r = spawnSync(process.execPath, [path.join(WORKTREE, 'tests', 'run-all.mjs'), '--quick', '--jobs', '4'], {
        cwd: WORKTREE, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
        // 递归断链：把"我在一键体检里"这个事实下发给子进程，嵌套的翻译自检据此跳过二次 spawn
        env: { ...process.env, HEALTH_ONECLICK_DEPTH: '1' },
    });
    out = (r.stdout || '') + (r.stderr || '');
    exit = r.status;
    // #187：单独跑 param-read-guard 主判据（非 --selftest）拿 14 项漂移明细。
    //   run-all 挂的是它的 --selftest，主判据输出不进上面的 out，故单独 spawn 一次。
    const dr = spawnSync(process.execPath, [path.join(WORKTREE, 'tests', 'param-read-guard.mjs')], {
        cwd: WORKTREE, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
        env: { ...process.env, HEALTH_ONECLICK_DEPTH: '1' },
    });
    driftOut = (dr.stdout || '') + (dr.stderr || '');
} finally {
    // 无论成败都清临时树，别留垃圾
    cleanWorktree();
}
const elapsed = ((Date.now() - t0) / 1000).toFixed(0);

// 从汇总表里抓 "  ❌ xxx" 行（按原顺序的汇总，不含并发打印前缀）
const redLines = extractRedLines(out);
const rawResult = out.split(/\r?\n/).find(l => /^结果：/.test(l)) || '（未找到结果行）';
// run-all 原文形如「结果：13/23 通过，耗时 22.1s，X 10 项红…」——"结果："重复、X 是它的字面符号
const resultLine = rawResult.replace(/^结果：/, '').replace(/，X (\d+) 项红/, '，$1 项红');
const passCount = (resultLine.match(/(\d+)\/(\d+)\s*通过/) || []).slice(1);
const reds = redLines.map(humanLine);

// ★ 真实 bug 候选：从 run-all 已抓的 coverage 关键行抓「规则 fail>0」（不再单独 spawn，%TEMP%下模块解析失败）。
//   这些原本挂在"覆盖率/空转红线"名字下、只显形不计退码，用户和我都当噪声放过了——
//   但它们才是"一茬茬 bug 没被抓到"的真相（例：伤害印数 fail=85，差 15-16 点=护盾口径不同源）。
//   格式（coverage-report.mjs）：`  156  100.0% 71/85/0   ❌ 伤害印数与血条实落同源`
// ★ 真实 bug 候选：用公共件解析（--selftest 7/7 可离线验证）
const bugCandidates = parseBugCandidates(redLines);
// #187：参数说明表漂移清单（单独 spawn 的主判据输出，非 run-all 的 --selftest）
const paramDrift = parseParamDrift(driftOut);

// 生成人话 HTML 报告（纯呈现）
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// #140：观察项单列——#139 把它们从 CHECKS 红卡剔出去后必须另给一块地方呈现，否则 18 项失败全隐身。
//   只呈现 run-all 已经报出来的退出非0项，不改它们的退码口径、不进"X 项红"分母。
const observeFails = extractObserveFails(out);
const observeSection = hasObserveSection(out);
const observeTitle = !observeSection ? '数据缺失，不可判（不是全绿）' : (observeFails.length + ' 项退出非 0');
const observeRows = !observeSection
  ? '<div class="item">本轮输出里没有观察项段，<b>结论不可判</b>。<span class="note">（脚本可能中途退出或版本过旧——这不是"全部通过"。）</span></div>'
  : (observeFails.length
    ? sortObserveFails(observeFails).map(f => {
      const m = humanLine(f.name);
      const kind = kindOf({ raw: f.key });
      return `<div class="item">${f.hard ? '<span class="hard">确定型守门·建议升 CHECKS</span> ' : ''}<b>${esc(f.name)}</b>${kind ? `<span class="kind ${kind.cls}">${esc(kind.label)}</span>` : ''} <span class="code">exit=${f.code}</span><div class="q">这项在查什么：${esc(m.q)}</div><div class="raw">原始：${esc(String(f.key || '').slice(0, 160))}</div></div>`;
    }).join('')
    : '<div class="item">本轮观察项全部退出 0。<span class="note">（这不等于没问题——只说明这些探针这次没报出东西。）</span></div>');
const rows = reds.length ? reds.map((x, i) => {
  const kind = kindOf(x);
  return `
  <div class="card">
    <div class="num">${i + 1}</div>
    <div class="body">
      <div class="title">${esc(x.key)} <span class="badge">${esc(x.act.split('：')[0])}</span>${kind ? `<span class="kind ${kind.cls}">${esc(kind.label)}</span>` : ''}</div>
      <div class="q">这项在查什么：${esc(x.q)}</div>
      <div class="why">红了大概意味：${esc(x.why)}</div>
      <div class="act">${esc(x.act)}</div>
      <div class="raw">原始：${esc(x.raw.slice(0, 160))}</div>
    </div>
  </div>`; }).join('') : '<div class="allgreen">这次全套守门没有报红。<br><span>注意：这不等于"主代码没毛病"，只等于"这些检查项这次没抓到"。</span></div>';

const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>深度体检报告</title>
<style>
body{font-family:system-ui,-apple-system,"Microsoft YaHei",sans-serif;background:#f5f6f8;color:#1a1a2e;margin:0;padding:24px;}
.wrap{max-width:840px;margin:auto;}
h1{font-size:20px;margin:0 0 6px;} .meta{color:#666;font-size:13px;margin-bottom:18px;}
.summary{background:#fff;border:1px solid #e2e4e9;border-radius:10px;padding:16px 18px;margin-bottom:16px;}
.summary .big{font-size:17px;font-weight:600;} .summary .sub{color:#666;font-size:13px;margin-top:6px;line-height:1.7;}
.card{display:flex;gap:14px;background:#fff;border:1px solid #e2e4e9;border-radius:10px;padding:14px 16px;margin-bottom:10px;}
.num{flex:0 0 28px;height:28px;border-radius:50%;background:#d85a30;color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600;}
.body{flex:1;font-size:13px;line-height:1.7;} .title{font-size:14px;font-weight:600;margin-bottom:4px;}
.badge{font-size:12px;color:#993c1d;background:#faece7;border-radius:6px;padding:1px 8px;font-weight:400;}
.kind{font-size:11px;border-radius:6px;padding:1px 7px;font-weight:400;margin-left:6px;border:1px solid;}
.kind-tool{color:#0f6e56;background:#e1f5ee;border-color:#9fe1cb;}
.kind-sample{color:#185fa5;background:#e6f1fb;border-color:#b5d4f4;}
.q,.why,.act{color:#333;} .act{color:#993c1d;} .raw{color:#999;font-size:11px;margin-top:6px;word-break:break-all;}
.allgreen{background:#e1f5ee;border:1px solid #9fe1cb;border-radius:10px;padding:24px;font-size:15px;}
.allgreen span{font-size:13px;color:#0f6e56;}
.bugs{background:#fff4f2;border:1px solid #f5c4b3;border-radius:10px;padding:16px 18px;margin-bottom:16px;}
.bugs h2{font-size:15px;margin:0 0 6px;color:#993c1d;}
.bugs .lead{font-size:12px;color:#712b13;line-height:1.7;margin-bottom:10px;}
.bugs .item{font-size:13px;padding:7px 0;border-top:1px solid #f5c4b3;line-height:1.6;}
.bugs .item b{color:#993c1d;} .bugs .item .n{color:#d85a30;font-weight:600;}
.bugs .hint{font-size:12px;color:#712b13;margin-top:10px;}
.drifts{background:#fff8e7;border:1px solid #f0d9a0;border-radius:10px;padding:16px 18px;margin-bottom:16px;}
.drifts h2{font-size:15px;margin:0 0 6px;color:#8a5a00;}
.drifts .lead{font-size:12px;color:#6b4a00;line-height:1.7;margin-bottom:10px;}
.drifts .item{font-size:13px;padding:7px 0;border-top:1px solid #f0d9a0;line-height:1.6;}
.drifts .item b{color:#8a5a00;} .drifts .item .kind{font-size:11px;color:#6b4a00;background:#fbeec2;border-radius:6px;padding:1px 7px;}
.drifts .hint{font-size:12px;color:#6b4a00;margin-top:10px;}
.observes{background:#f7f9fc;border:1px solid #cdd8e8;border-radius:10px;padding:16px 18px;margin-bottom:16px;}
.observes h2{font-size:15px;margin:0 0 6px;color:#185fa5;}
.observes .lead{font-size:12px;color:#455a75;line-height:1.7;margin-bottom:10px;}
.observes .item{font-size:13px;padding:7px 0;border-top:1px solid #dde5f1;line-height:1.6;}
.observes .item b{color:#185fa5;} .observes .item .code{color:#993c1d;font-weight:600;}
.observes .item .note{color:#666;font-size:12px;}
.observes .hard{color:#712b13;background:#faece7;border-radius:6px;padding:1px 7px;font-size:11px;}
.observes .hint{font-size:12px;color:#666;margin-top:10px;}
.foot{color:#888;font-size:12px;margin-top:20px;line-height:1.7;}
</style></head><body><div class="wrap">
<h1>深度体检报告</h1>
<div class="meta">跑完于 ${new Date().toLocaleString('zh-CN')} · 耗时 ${elapsed} 秒 · 退出码 ${exit}（1=有红项）</div>
<div class="summary">
  <div class="big">${passCount.length === 2 ? passCount[0] + ' / ' + passCount[1] + ' 项通过' : esc(resultLine)} · ${reds.length} 项红</div>
  <div class="sub">这份是"深度体检"——它不打开游戏，直接读代码、对账本、扫判据，查的是全能体检（边打边抓现行）查不到的那类问题。<br>
  每项红下面都写了：这项在查什么、红了大概意味着什么、要不要管。看不懂原始输出没关系，看这三行就行。</div>
</div>
${bugCandidates.length ? `
<div class="bugs">
  <h2>真实 bug 候选（${bugCandidates.length} 条规则在回放里判了失败）</h2>
  <div class="lead">这些是<div style="display:inline">规则回放</div>里真正判fail的问题——之前挂在「覆盖率」这个名字下、只显形不计红，容易被当成"覆盖不够"放过。<b>它们才可能是你记得的那一茬茬 bug。</b></div>
  ${bugCandidates.map(b => `<div class="item"><b>${esc(b.name)}</b> <span class="n">${b.fail} 个失败</span>（通过 ${b.pass} / 跳过 ${b.skip}）</div>`).join('')}
  <div class="hint">注意：判 fail 不等于确认是 bug——也可能是规则判据没跟上新机制。需要逐条定性（看回放明细里每个 seed/stage 的具体数字），不要直接当成主代码缺陷改，也不要直接放宽规则放过。</div>
</div>` : `
<div class="bugs">
  <h2>逐规则 bug 候选：本轮未产出</h2>
  <div class="lead">这一段<b>不是"没有问题"</b>，而是本次 run-all 输出里没有「pass/fail/skip ❌ 规则名」这种逐规则失败明细——覆盖率报告现已改用「触发率」口径，它的 ❌ 表示"全程没跑到"，跟"规则判失败"不是一回事，<b>不能拿来冒充 bug 候选</b>。</div>
  <div class="hint">要看规则级失败请直接跑 <b>node tests/rules-replay.mjs</b>，读它的红项规则名清单（已按已知口径/元规则假红/待诊断四类打标）。"这段没数据"≠"规则全绿"。</div>
</div>`}
${paramDrift.length ? `
<div class="drifts">
  <h2>参数说明表漂移（${paramDrift.length} 处，表与代码对不上）</h2>
  <div class="lead">参数说明表是<b>手写的快照</b>，引擎改了读取它不会自动跟。下面这些是<b>机器比对源码实测出来的不一致</b>——此前只在命令行输出，一键报告看不到。按「真实bug候选」同款呈现。</div>
  ${paramDrift.map(d => `<div class="item"><b>${esc(d.key)}</b>${d.field ? ` · 字段「${esc(d.field)}」` : ' · 整键'} <span class="kind">${esc(d.kind)}</span></div>`).join('')}
  <div class="hint">判法是双向的：表说读了源码没读＝表陈旧；源码读了表没登记＝表遗漏。这是<b>说明表与代码对不上</b>，不等于游戏出 bug，但会误导人跳过有效旋钮或改错参数。同步表属 tools/8025 红线外，需授权。</div>
</div>` : ''}
${rows}
<div class="observes">
  <h2>观察项（供研判，不计退码）：${observeTitle}</h2>
  <div class="lead">这些是取证类探针——它们退出非 0 <b>不改变上面的通过数/红数，也不改退出码</b>，但值得人工看一眼。此前观察项被剔出红卡后彻底隐身（第94轮实测 18 项失败一个都看不到），现在单列在这里。</div>
  ${observeRows}
  <div class="hint">别把这里的退出非 0 直接当业务红：不少是"故意反向样本""取证前提失效"或待拍板的确定型守门（已标记）。要动判据得先拍板。</div>
</div>
${STALE_WORKTREES.length ? `
<div class="bugs">
  <h2>⚠ 陈旧 worktree 注册 ${STALE_WORKTREES.length} 条（不影响本次结果，但会越积越多）</h2>
  <div class="lead">这些是<b>历史遗留的嵌套临时树</b>——老版本脚本在仓库外反复套目录留下的，全锁在旧提交上。
  当前脚本有硬断言不会再造新的；脚本也<b>不会自动删它们</b>（共享工作区，自动删有误伤别的会话的风险）。</div>
  ${STALE_WORKTREES.map(l => `<div class="item">${esc(l.replace('worktree ', ''))}</div>`).join('')}
  <div class="hint">要清就在主仓执行 <b>git worktree prune</b>，或逐条 <b>git worktree remove --force &lt;路径&gt;</b>（确认没有节点进程占用后）。本次体检结果不受影响。</div>
</div>` : ''}
<div class="foot">本报告由 tests/one-click-health.mjs 自动生成，纯呈现、不改任何判据/阈值/基线/主代码。<br>
"没报红"不等于"主代码没毛病"，只等于这次这些检查项没抓到——不同检查项查的是不同东西。</div>
</div></body></html>`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html, 'utf8');
console.log(`报告已生成：${OUT}`);
console.log(`结果：${resultLine} · ${reds.length} 项红 · 退出码 ${exit}`);
// 不把红项当脚本失败——报告已如实呈现，双击入口 shouldn't 弹错误窗
process.exit(0);
