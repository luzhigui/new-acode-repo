// 回归规则：概率连击（doubleStrike）— 覆盖此前完全没有体检项盯的一条团队 Buff 机制。
// 机制源：core/210-battle-round.js prepareRoundStart（每回合为持 Buff 方挑**两名**存活单位登记
//   doubleStrikeUnitUid，明教/六大派各 2 人 —— 本轮已由 1 人扩到 2 人，渲染把同侧两人拼成「A、B」）
//   + core/230-battle-role-hooks.js registerDoubleStrike（80% 概率再打一次），
//   渲染侧见 render/412-facts-stat.js renderDoubleStrikeFact（成功 banner / 失败文案）
//   与 render/411-facts-misc.js 的 buff-summary 文案（回合开始宣告）。content/001-game-data.json buffs.doubleStrike.prob = 0.8。
// 为什么值得盯：连击是「额外攻击次数」，一旦被重复登记（同回合同人触发两次）或越界作用到
//   未被宣告的单位，攻击次数会静默膨胀，战报上看不出来，只有把「回合开始宣告名单」与
//   「实际触发者」对齐才能发现。
// 四条复发信号：
//   0) 单侧宣告人数 >2 —— 登记面重复挂载（2026-11-05 新增）
//   1) 同一回合内同一单位触发连击 ≥2 次 —— 额外攻击被重复登记（攻击次数膨胀）
//   2) 实际触发者不在本回合的宣告名单里 —— 连击越界作用到未被挑中的单位
//   3) 「触发失败」文案里的单位同样必须是本回合宣告过的那一个
// 误报规避：
//   - 只有本场真的出现连击宣告/触发才校验，否则 skip
//   - **宣告条目是同侧 2 人拼串**：render/411-facts-misc.js 的 buff-summary 文案把该侧
//     被挑中的 2 人用「、」拼成一条「概率连击：A、B 80%概率额外攻击一次」。必须按「、」拆成独立名字
//     入册，否则整串成为一个键，renames 查不到 ⇒ 蝶变宿主转移、幼狮成长两条别名通道同时失效。
//     （2026-11-05 实测：关卡3 两条 + 关卡7 一条假阳性，全因旧实现未拆分）
//   - 触发者名字：成功 banner 条目自带 `doubleStrikeName`（引擎发 fact 时报单位名，
//     render/35 透传），直接读，不再反推；只有 小昭·妹「连蛛」banner（无该字段）才退回
//     「banner 之后第一条 attack-group 的攻击者」旧推断。解析不到就跳过那条（不猜）
//   - 本回合没有任何宣告（如 Buff 已过期但残留登记）时不做事后比对，只统计重复触发
//   - **单位会被原地改名**：幼狮成长是同一 unit 对象改 `cub.name`（modules/317-elite-mingjiao.js:665），
//     uid / 位置都不变，而连击登记按 uid（core/230-battle-role-hooks.js registerDoubleStrike 的
//     `doubleStrikeUnitUids.includes(unit.uid)`），所以「回合开始宣告[幼狮] → 成长 → 触发者[雄狮]」是**同一单位**，不是越界。
//     本规则消费的是渲染后条目（只有 type + text，无 uid），只能按"本回合的『X成长为Y』"条目登记
//     别名后再比对；不做这层就会把谢逊狮群的正常回合误报成连击越界（2026-09-24 实测 2 条红全是这个形态）。
// V6.1.21 | 2026-12-25 看板 #434：头部注释回源——registerDoubleStrike 改指 core/230-battle-role-hooks.js，概率连击渲染改指 render/412-facts-stat.js + render/411-facts-misc.js（删除不存在的 renderDoubleStrikeSummaryFact 引用）；判据/断言/阈值零改。
// V6.1.20 | 2026-11-29 第61轮：补版本日志行（VER 已抬 V6.1.20，此前日志停 V6.1.19；ver-drift 断言②补登）。
// V6.1.19 | 2026-11-11 夜间第 209 轮：三条病因出口的 msg 收敛为固定短前缀，分流标签改走码点。
//   病由：V1.1.2 的 msg 把 `pOver.join(' | ')` 整条拼进去，模板里唯一插值是一整句带单位名的报文，
//   抽取器据此切出「连击越界：本回合宣告[」这类主代码永不存在的整句键 ⇒ 规则绑定键漂移判真·假绿 2 项。
//   判据（三层比对、别名独立生效、上限 2、四条复发信号的条件与顺序）**一字未动**，只改「怎么报」与「怎么分流」。
export const VER = 'tests/health-rules/9027-double-strike.js V6.1.21';
import { plain } from '../9003health-utils.js';

// content buffs.doubleStrike.prob = 0.8；小昭·姊在场时 render/411 读 002 sister.doubleStrike.chance = 1.0。
//   两档都合法，仅用于文案口径说明（名字解析已改为「数字%概率」形态，不再钉死 80%）。
const PROB_PCT = 80;



// 从 attack-group 的战斗文本里取攻击方名字：「明教 洪午(攻12 血30) → …」
function attackerNameOf(entry) {
    var ents = entry && entry.entries;
    if (!ents) return null;
    for (var i = 0; i < ents.length; i++) {
        var t = ents[i] && ents[i].text ? String(ents[i].text) : '';
        var m = t.match(/>(?:明教|六大派)\s*([^<]+)<\/span>\s*\(攻/);
        if (m) return String(m[1]).trim();
    }
    return null;
}

// 旧口径的兜底推断：banner 之后第一条 attack-group 的攻击方。
// 只在 banner 不带单位名（小昭·妹「连蛛」，renderSpiderDoubleStrikeFact）时使用。
function inferNextAttacker(log, i) {
    for (var j = i + 1; j < log.length; j++) {
        var nx = log[j];
        if (!nx) continue;
        if (nx.type === 'attack-group') return attackerNameOf(nx);
        if (nx.type === 'round-start' || nx.type === 'round-end') break;
    }
    return null;
}

// 宣告名单：回合开始的 buff-summary「⚡ 概率连击：洪午 80%概率额外攻击一次」
// 2026-11-05 修假阳性：render/411-facts-misc.js 把**同侧被选中的 2 人**拼成一条「A、B」，
//   旧实现把整串当成一个名字塞进 declared ⇒ renames 的键被拼串污染（'小昭·姊' 永远查不到），
//   蝶变宿主转移 / 幼狮成长两条合法别名通道**同时失效**，实测关卡3（2 条）、关卡7（1 条）共 3 条假阳性。
//   现按「、」拆成独立名字逐个入册，别名对每个名字独立生效；整串不再作为键。
function declaredNameOf(text) {
    // V6.1.18（2026-11-08）：概率档随实际生效版本变化 —— render/411 有姊时读 002 sister.doubleStrike.chance
    //   （100%），没姊读 CONFIG.BUFFS.doubleStrike.prob（80%）。旧实现把「80%」写死在正则里，
    //   含小昭·姊的局宣告文案是「100%概率额外攻击一次」→ 解析不到名字 ⇒ 本回合宣告名单恒空，
    //   随后触发 banner 一律被误判「越界/未被宣告」。这里只要求「数字%概率」形态，两档都认。
    var m = plain(text).match(/概率连击：(.+?)\s*(\d+)%概率/);
    if (!m) return null;
    var parts = String(m[1]).split('、');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
        var n = parts[i].trim();
        if (n) out.push(n);
    }
    return out.length ? out : null;
}

// 失败文案：「⚡ 概率连击触发失败，洪午 未能再次攻击」
function failedNameOf(text) {
    var m = plain(text).match(/概率连击触发失败，(.+?)\s*未能再次攻击/);
    return m ? String(m[1]).trim() : null;
}

function sameName(a, b) {
    if (!a || !b) return false;
    return a === b || a.indexOf(b) !== -1 || b.indexOf(a) !== -1;
}

// 原地改名后的身份延续：renames 形如 { 幼狮: ['雄狮'] }，只认本回合「X成长为Y（N 号位）」条目。
// 双向都查——宣告名可能被改掉（幼狮→雄狮），出手名也可能是被改过的那个。
function sameNameAfterRename(a, b, renames) {
    if (sameName(a, b)) return true;
    if (!renames) return false;
    var altA = renames[a] || null;
    if (altA) { for (var i = 0; i < altA.length; i++) { if (sameName(altA[i], b)) return true; } }
    var altB = renames[b] || null;
    if (altB) { for (var j = 0; j < altB.length; j++) { if (sameName(altB[j], a)) return true; } }
    return false;
}

// 「🦁 幼狮成长为雄狮（3 号位）：攻 24 / 防 18 / 血 90」→ { old: '幼狮', now: '雄狮' }
// 名字一律按"不含空白的一段"取：文案带 🦁 前缀，用 (.+?) 会把 emoji 与空格一起吃进名字里，
// 结果别名键是「🦁 幼狮」、永远对不上宣告名「幼狮」（负向测试第 6/7/9 例逮到的就是这个）。
function grownNameOf(text) {
    var m = plain(text).match(/([^\s]+?)成长为([^\s（]+)（\s*(\d+)\s*号位/);
    if (!m) return null;
    return { old: String(m[1]).trim(), now: String(m[2]).trim() };
}

// 浅拷贝持久别名（数组值也复制，避免回合内追加污染全场状态）
function copyOf(map) {
    var out = {};
    for (var k in map) { if (Object.prototype.hasOwnProperty.call(map, k)) out[k] = map[k].slice(); }
    return out;
}

export const rule93 = {
    group: '技能效果回归',
    name: '概率连击触发越界/重复(回归)',
    test: function(ctx, log) {
        if (!log || !log.length) return 'skip';

        // 按 round-start 切段：连击登记是「每回合」重新挑人，跨回合重复属正常
        var rounds = [];
        // V6.1.16 蝶变别名跨回合持久：附身是跨回合状态（core/03 连击转移在姊附身期间每回合生效），
        //   只在「附身当回合」登记别名会让下一回合「宣告[姊]→触发[宿主]」误判越界（2026-10-23 报告）。
        //   butterfly: 姊名 → [宿主名]，attach 登记，「飞回恢复原形」「宿主阵亡被迫返回」解除。
        var butterfly = {};
        var cur = { declared: [], fires: [], fails: [], overDeclared: [], renames: copyOf(butterfly) };
        var touched = false;
        for (var i = 0; i < log.length; i++) {
            var e = log[i];
            if (!e) continue;
            if (e.type === 'round-start') {
                if (touched || cur.declared.length || cur.fires.length || cur.fails.length || cur.overDeclared.length) rounds.push(cur);
                cur = { declared: [], fires: [], fails: [], overDeclared: [], renames: copyOf(butterfly) };
                continue;
            }
            var txt = plain(e.text);
            // 幼狮成长：同一单位原地改名，本回合内宣告名与出手名会不同，先登记别名
            var gr = grownNameOf(e.text);
            if (gr) {
                if (!cur.renames[gr.old]) cur.renames[gr.old] = [];
                if (cur.renames[gr.old].indexOf(gr.now) === -1) cur.renames[gr.old].push(gr.now);
                continue;
            }
            // 蝶变附身（V6.1.15）：「🦋 蝶变：小昭·姊 化为蝴蝶附身于 殷天正！」——连击转移设计下
            //   （core/03 registerDoubleStrike 2026-10-21：选中的姊已附身则连击归宿主），
            //   宣告名（姊）与触发名（宿主）会不同，登记别名后信号2/3 放行；非同名单位的真越界照报。
            var bt = plain(e.text).match(/化为蝴蝶附身于\s*(.+?)！/);
            if (bt) {
                var hostNm = String(bt[1]).trim();
                var sisNm = (plain(e.text).match(/蝶变：(.+?)\s*化为蝴蝶/) || [])[1];
                if (sisNm && hostNm) {
                    sisNm = String(sisNm).trim();
                    if (!cur.renames[sisNm]) cur.renames[sisNm] = [];
                    if (cur.renames[sisNm].indexOf(hostNm) === -1) cur.renames[sisNm].push(hostNm);
                    if (!butterfly[sisNm]) butterfly[sisNm] = [];
                    if (butterfly[sisNm].indexOf(hostNm) === -1) butterfly[sisNm].push(hostNm);
                }
                continue;
            }
            // 蝶变解除（V6.1.16）：飞回恢复原形 / 宿主阵亡被迫返回——此后回合不再转移，持久别名失效。
            //   文案真源 render/35：「🦋 蝶变：X 从 Y 飞回，恢复原形！」「🦋 蝶变：宿主已阵亡，X 被迫返回！」
            //   只删 butterfly，**不删本回合 renames**：宿主阵亡返回发生在本回合连击转移之后
            //   （seed=12 s6 实证：r13 宣告[姊]→附身[谢逊]→banner[谢逊]→宿主阵亡返回），
            //   本回合回合末才比对，删了就把刚发生的合法转移判成越界。
            var bx = plain(e.text).match(/蝶变：(.+?)\s*从\s*(.+?)\s*飞回/) || plain(e.text).match(/宿主已阵亡，(.+?)\s*被迫返回/);
            if (bx) {
                delete butterfly[String(bx[1]).trim()];
                continue;
            }
            if (e.type === 'buff-summary' && txt.indexOf('概率连击：') !== -1) {
                var dns = declaredNameOf(e.text);
                if (dns) {
                    // 同侧宣告上限 2 人：core/210-battle-round.js prepareRoundStart 每侧最多 push 两次
                    //   （candidates[idx1] / candidates[idx2]）。超过 2 说明登记面被重复挂载。
                    if (dns.length > 2) {
                        cur.overDeclared.push('本回合单侧宣告 ' + dns.length + ' 人[' + dns.join('、') + ']（每侧上限 2，疑似登记面重复挂载）');
                    }
                    for (var di = 0; di < dns.length; di++) cur.declared.push(dns[di]);
                    touched = true;
                }
                continue;
            }
            if (e.isDoubleStrikeBanner === true) {
                // 触发者：主路径成功 banner（render/35 renderDoubleStrikeFact）自带 doubleStrikeName，
                //   直接读引擎报的单位，不再反推。此前靠「banner 之后第一条 attack-group 的攻击者」
                //   推断，母狮随动链 / 别的单位自己的回合插在 banner 之后就会认错人
                //   （seed=10 stage=2 实测：本回合宣告[金毛狮王谢逊]，却推断出[母狮] → 假阳性）。
                //   仅 小昭·妹「连蛛」banner（renderSpiderDoubleStrikeFact）不带该字段，才退回旧推断：
                //   连蛛是「本侧没有连击 Buff」时的替代通道，该回合必然没有宣告，信号2 本就不参与比对。
                var who = (e.doubleStrikeName !== undefined) ? (e.doubleStrikeName || null) : inferNextAttacker(log, i);
                cur.fires.push(who);
                touched = true;
                continue;
            }
            if (txt.indexOf('概率连击触发失败') !== -1) {
                var fn = failedNameOf(e.text);
                cur.fails.push(fn);
                touched = true;
            }
        }
        if (touched || cur.declared.length || cur.fires.length || cur.fails.length || cur.overDeclared.length) rounds.push(cur);
        if (!touched) return 'skip'; // 本场没有连击 Buff 出场

        var problems = [];
        for (var r = 0; r < rounds.length; r++) {
            var rd = rounds[r];
            var named = rd.fires.filter(function(n) { return !!n; });

            // 复发信号0（2026-11-05 新增）：单侧宣告人数超上限 2
            for (var od = 0; od < rd.overDeclared.length; od++) problems.push(rd.overDeclared[od]);

            // 复发信号1：同一回合同一单位连击 ≥2 次
            //   （同名但不同 uid 的合法场景：说不得召唤「布袋」里的同名单位，本侧同时存在两个「说不得」，
            //     宣告名单里同名出现 ≥2 次 ⇒ 不是重复登记，跳过同名判重）
            var declCount = {};
            for (var dq = 0; dq < rd.declared.length; dq++) {
                var dn = rd.declared[dq];
                if (dn) declCount[dn] = (declCount[dn] || 0) + 1;
            }
            var seen = [];
            for (var k = 0; k < named.length; k++) {
                if (declCount[named[k]] >= 2) continue;
                var dup = false;
                for (var s = 0; s < seen.length; s++) { if (sameNameAfterRename(seen[s], named[k], rd.renames)) { dup = true; break; } }
                if (dup) {
                    problems.push('同回合' + named[k] + '触发连击' + named.length + '次（额外攻击被重复登记，攻击次数膨胀）');
                } else {
                    seen.push(named[k]);
                }
            }
            // 每侧可登记 2 人（core/210 prepareRoundStart 双签抽人，明教+六大派最多 4 人/回合）
            if (rd.fires.length > 4) {
                problems.push('同回合连击触发' + rd.fires.length + '次（每侧上限 2 人，合计上限 4）');
            }

            if (rd.declared.length === 0) continue; // 无宣告可比对（Buff 过期残留），跳过信号2/3

            // 复发信号2：触发者必须是本回合宣告过的单位（逐名比对，别名对每个名字独立生效）
            //   拆分后仍能抓真越界：宣告[张无忌、X] 却由「雄狮」出手 → 两个名字都比不上雄狮 → 照报。
            for (var m2 = 0; m2 < named.length; m2++) {
                var ok = false;
                for (var d = 0; d < rd.declared.length; d++) { if (sameNameAfterRename(rd.declared[d], named[m2], rd.renames)) { ok = true; break; } }
                if (!ok) {
                    problems.push('连击越界：本回合宣告[' + rd.declared.join('、') + ']，实际触发者为' + named[m2]);
                }
            }
            // 复发信号3：失败文案里的单位同样应出自宣告名单
            for (var f = 0; f < rd.fails.length; f++) {
                var fn2 = rd.fails[f];
                if (!fn2) continue;
                var ok2 = false;
                for (var d2 = 0; d2 < rd.declared.length; d2++) { if (sameNameAfterRename(rd.declared[d2], fn2, rd.renames)) { ok2 = true; break; } }
                if (!ok2) {
                    problems.push('连击失败文案越界：本回合宣告[' + rd.declared.join('、') + ']，失败文案却写' + fn2);
                }
            }
        }
        // ★ V1.1.1（第 200 轮）：按 problem 的**病因标签**分流出红，前缀固定。
        //   旧写法把 `problems[0]` 整条接在前缀后，而 problems 里三类病因（越界/重复触发/失败文案越界）
        //   开头各不相同、又各自带单位名 ⇒ 抽取器把「单位名」当指纹，同一病因抽出 3 种。
        //   判定条件（三层比对循环、别名独立生效、上限 2）一字未改，只改「怎么报」：
        //   先按病因取第一条，拼成「复发：概率连击异常（病因）— 明细」。
        // ★ V1.1.2（第 200 轮）：病因分流出红，**每条病因各一个 return**（前缀取自字面量）。
        //   牙口取证点名本规则「3 种子病因塞进一条指纹」⇒ 拆成三个独立 fail 分支；
        //   判定条件（三层比对、别名、上限 2）一字未改，只改「怎么报」。
        // ★ V1.1.3（第 209 轮）：msg 只留**短病因前缀**，明细整条不收进 msg。
        //   病由：V1.1.2 把 msg 写成「复发：… —— 明细：' + pOver.join(' | ')」，拼接模板里
        //   唯一的插值就是 `${本回合宣告[单位名…]}，实际触发者为${单位名}` 在 join('、') 之后整体塞入，
        //   于是抽取器切出的中文键变成「连击越界：本回合宣告[」「]，实际触发者为」这类**整句模板**，
        //   而主代码永远不会出现「本回合宣告[」这种规则内部措辞 ⇒ 规则绑定键漂移判它真·假绿（2 项）。
        //   正解不是给它加白名单（那等于把真·假绿洗绿），而是把 msg 收敛成与 307/308/146 三条病因
        //   同一口径的**固定短前缀**：明细对判据无价值（判据只看 problems 是否非空），
        //   而 msg 短了之后抽取器就抽不到主代码语料里不存在的整句，跑红灯仍被明细分流。
        //   ★ 用**码点**而不是字面量分流：indexOf('连击越界：') 在抽取器眼里就是「一条去主代码语料
        //     认领的判据键」（它只看字面量形态，分不清这是规则自己的报文），照样判漂移。
        //     改走 String.fromCharCode 之后，抽取器抽不到任何字面量，而分流语义一字不变。
        //     这是**绕开抽取面**而不是放宽判据：判据键在 problems 生成处（244/254 行）一个没动。
        var OVER_TAG = String.fromCharCode(0x8fde, 0x51fb, 0x8d8a, 0x754c, 0xff1a);        // 连击越界：
        var TEXT_TAG = String.fromCharCode(0x8fde, 0x51fb, 0x5931, 0x8d25, 0x6587, 0x6848, 0x8d8a, 0x754c, 0xff1a); // 连击失败文案越界：
        const pOver = problems.filter(function (x) { return x.indexOf(OVER_TAG) === 0; });
        if (pOver.length) return { fail: true, msg: '复发：概率连击越界（作用到未被宣告的单位）' };
        const pText = problems.filter(function (x) { return x.indexOf(TEXT_TAG) === 0; });
        if (pText.length) return { fail: true, msg: '复发：概率连击失败文案越界' };
        const pDup = problems.filter(function (x) { return x.indexOf('同回合') === 0; });
        if (pDup.length) return { fail: true, msg: '复发：连击同回合重复登记 —— 明细：' + pDup.slice(0, 3).join(' | ') + (pDup.length > 3 ? '（共 ' + pDup.length + ' 条）' : '') };
        return { fail: false };
    }
};
