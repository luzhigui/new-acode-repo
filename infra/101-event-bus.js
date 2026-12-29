// V6.9.19 | 2026-12-25 触发作用域包装多传 signal（供 core/247 判被动信号）+ 新增 inTriggerScope()（core/216 存量搬家避免重复包偷学单）
// V6.9.18 | 2026-12-23 补版本日志行（VER 早已抬到 6.9.18，日志只到 6.9.17，ver-drift 断言②判 VER 领先）。本轮不改逻辑，具体改动以抬升时的提交为准。
// V6.9.17 | 2026-12-15 新增 BEFORE_DAMAGE_CALC.LION_VOW_SHARE(23)：谢逊·群狮血誓让三狮按 ×0.5 承伤
// 预估字节数：约 19.8 KB（20248 字节）
export const VER = 'infra/101-event-bus.js V6.9.19';




// 战报归组作用域（113 规范）：emit 进出自动置位，播报出口据此判定"是否独立成段"
import { beginSignalScope, endSignalScope } from './113-report-scope.js';

class EventBus {
    constructor() {
        this._listeners = {};
        // 运行时监听器错误追踪（DOM 无关）：页面端有 ui/730 劫持 console.error 的错误面板，
        // 但 worker 跑批无 DOM、那条链路整段断掉。这里另维护可读计数，体检/批量工具每局读取、重置。
        this._errorCount = 0;
        this._lastError = null;
        this._recentErrors = [];
        // 技能卡出招账本（core/247）安装作用域：安装偷学技能/效果卡期间注册的钩子自动包进出招单
        this._triggerWrap = null;
        this._triggerScopes = [];
    }

    setTriggerWrapper(fn) { this._triggerWrap = typeof fn === 'function' ? fn : null; }
    pushTriggerScope(scope) { this._triggerScopes.push(scope); }
    popTriggerScope() { this._triggerScopes.pop(); }
    inTriggerScope() { return this._triggerScopes.length > 0; }

    // key（可选）：钩子身份键。逐条声明注册的钩子（同一安装器 + 同优先级）闭包源码完全同形，
    //   只比 toString() 会把第 2 条起全部误判重复静默丢弃（V6.9.7 修：玄冥联动 鹤笔翁→鹿杖客 方向失效之根因）。
    //   规则：任一带 key → 按 key 判重（保住每回合重复安装去重）；都无 key → 回退源码文本比较。
    on(signal, priority, callback, key) {
        if (!this._listeners[signal]) {
            this._listeners[signal] = [];
        }
        const isDup = this._listeners[signal].some(l => {
            if (l.priority !== priority) return false;
            if (l.key || key) return l.key === key;
            // 判重按「函数引用」而不是 callback.toString()：
            //   旧口径比源码文本，两个不同闭包只要源码一字不差就被当成重复——registerDoubleStrike
            //   对 A/B 两队各调一次，第二次的闭包带着另一队的 uid 数组，却被静默丢弃，
            //   表现为「有 ⚡ 但连击既不成功也不失败」。
            return (l.raw || l.callback) === callback;
        });
        if (isDup) return;
        // 安装作用域（core/247 账本）：偷学技能安装期间注册的钩子自动套上出招单，回调里发生的状态变更都记到账上
        const scopes = this._triggerScopes;
        const wrapped = (scopes.length && this._triggerWrap) ? this._triggerWrap(scopes[scopes.length - 1], callback, signal) : callback;
        this._listeners[signal].push({ priority, callback: wrapped, raw: callback, key });
        this._listeners[signal].sort((a, b) => a.priority - b.priority);
    }

    emit(signal, data) {
        const listeners = this._listeners[signal];
        if (!listeners || listeners.length === 0) return Promise.resolve();
        const promises = [];
        const scopeToken = beginSignalScope(signal);
        try {
        // 必须先拍快照再遍历：监听器执行中可能给同一信号追加新的监听器
        //   （空智偷学 → installMechanicByType → 被偷机制的 install 又 registerSettlementHook(ON_ROUND_START)）。
        //   直接 for..of 活数组会让迭代器看到追加项而永不终止 —— 实机表现为整场战斗卡死
        //   （816 跑批 180s 无响应，栈停在 modules/305 pushSkillAnnounce）。
        for (const { callback } of listeners.slice()) {
            try {
                const result = callback(data);
                // 异步监听器（返回 Promise）会被收集并等待；reject 也要进 _recordError，
                // 否则 Promise.all 只把拒绝抛给调用方，无 DOM 跑批读不到这条错误
                if (result && typeof result.then === 'function') {
                    promises.push(result.catch(err => {
                        this._recordError(signal, err);
                        console.error(`[EventBus] 信号 "${signal}" 的异步监听器执行出错:`, err);
                        throw err;
                    }));
                }
            } catch (e) {
                this._recordError(signal, e);
                console.error(`[EventBus] 信号 "${signal}" 的监听器执行出错:`, e);
            }
        }
        return Promise.all(promises);
        } finally {
            endSignalScope(scopeToken);
        }
    }

    /** 记录一次监听器运行时错误（计数 + 最近 20 条明细，供无 DOM 环境读取） */
    _recordError(signal, e) {
        this._errorCount++;
        const entry = { signal, message: (e && e.message) ? e.message : String(e), time: Date.now() };
        this._lastError = entry;
        this._recentErrors.push(entry);
        if (this._recentErrors.length > 20) this._recentErrors.shift();
    }

    /** 本进程累计的监听器错误数（跑批每局开局可 resetErrorTracker 后读增量） */
    getErrorCount() { return this._errorCount; }
    getLastError() { return this._lastError; }
    getRecentErrors() { return this._recentErrors.slice(); }
    resetErrorTracker() {
        this._errorCount = 0;
        this._lastError = null;
        this._recentErrors = [];
    }

    clear(signal) {
        delete this._listeners[signal];
    }

    clearAll() {
        // fx: 前缀为页面级信号，不随回合清空
        for (const signal of Object.keys(this._listeners)) {
            if (signal.startsWith('fx:')) continue;
            delete this._listeners[signal];
        }
    }
}

export const eventBus = new EventBus();

/**
 * 相位表（执行时序约定）：
 * - priority 数值越小越先执行（升序）
 * - 同一 phase 内所有监听器按 priority 升序同步串行，
 *   前一个（含 await 完成）完成后才执行下一个
 * - 监听器不得在异步回调里修改战斗状态（会跨相位逃逸），
 *   状态写入必须在本监听器主流程内完成
 */
export const EXECUTION_LAYER = {
    ROUND_START:      {
        SONG_TRAIN: 5,
        // 防化弟子·拦毒补给（上回合拦下的毒兑成回奶）/ 清掉敌方身上的毒：都必须早于玄冥毒结算（10），
        //   故落在 9 之前；收编自 modules/340 的 `XUANMING_POISON - 3 / - 2` 偏移，值不变（modules/340:178/189）
        ANTI_POISON_XUANMING_3: 7,
        ANTI_POISON_XUANMING_2: 8,
        // 防化弟子·免疫毒：必须早于玄冥毒结算（10），本回合开始前把免疫挂上（modules/340）
        ANTI_POISON_IMMUNE: 9,
        SPIDER_TRANSFORM: 10, XUANMING_POISON: 10, XINGFEN_GRANT: 10, KULIAN_BUFF: 10,
        LION_GROW: 15,
        XIE_SUMMON: 16,
        BAG_TRAP_READY: 20,
        // 崆峒弟子·七伤拳·回春：回合开头重置「本回合已回血」闸，早于金脉回血（35）（modules/347）
        KONGTONG_HUI_CHUN: 33,
        JIN_MAI: 35,
        HOLY_FIRE: 40,
        ZHANG_AURA: 46,
        // 空智·武痴：押到全场最后，回合开始的群体加成（吸星/生生不息等）全都结算完再判定（modules/341）
        WU_CHI: 900
    },
    ROUND_END:        { SPIDER_EGG: 5, BUTTERFLY_RETURN: 10, SPIDER_RETURN: 10, HANLISA_BURST: 15, BAG_TRAP_RELEASE: 20, PUPPET_DISSIPATE: 25 },
    BEFORE_ACTION:    { BUTTERFLY_SKIP: 10, SPIDER_SKIP: 10, KULIAN_PRIORITY: 10, YANGXIAO_JUMP: 11 },
    BEFORE_ATTACK:     {},
    BEFORE_SELECT_TARGET: { PANG_CLUMSY: 15, PANG_TAUNT_FORCE: 18, PHANTOM_CLEAR: 25, DISGUISE: 30, REBEL: 20, PERMANENT_MIND_CONTROL: 40 },
    AFTER_SELECT_TARGET: { PANG_DECLARE: 10, DOUBLE_FACE_RETARGET: 20 },
    BEFORE_DAMAGE_CALC: { WARRIOR_BREAK: 10, ZHANG_PO_ZHANG: 12, MIEJUE_NORMAL_MULT: 14, MIEJUE_THIRD_MULT: 15, PANG_YOUNG_MULT: 16, YANGXIAO_ALL_ACTED: 17, PHANTOM_REVEAL_MULT: 18, QISHANG: 20, HE_TAICHONG_MARK: 22, LION_VOW_SHARE: 23, TRUE_DMG: 30 },
    BEFORE_DAMAGE_APPLY: {
        SPIDER_IMMUNE: 100,
        // 庄铮·断锤三式：首击保命（先把血收到 keepHp 再挂单次上限），必须晚于蜘蛛免疫（100）（modules/337）
        DUAN_CHUI_LAST_STAND: 101
    },
    ON_DODGE:          {},
    ON_UNIT_ACTED:     {
        YANGXIAO_TOKEN: 20,
        HE_TAICHONG_RED_BLOOD: 30,
        // 班淑娴·妒心奇毒：行动组末结算毒发残余；收编自 modules/344 的裸 56，值不变
        BAN_SHU_XIAN_POISON: 56,
        // 空智·武痴：行动组末就结算，否则积压到下一名攻击者（modules/341）
        WU_CHI: 900
    },
    // 打中确认层（2026-12-13 阶段 A 占位；2026-12-15 信号即语义：hit 依赖的效果统一挂本层）
    //   排在 AFTER_DAMAGE_APPLIED 之前，数值沿用原 AFTER_DAMAGE_APPLIED 层同名档位，相对顺序不变。
    HIT_CONFIRMED: {
        CRAZY_CONTAGION: 1,     // 癫：本击最先处理（传染），与原 AFTER_DAMAGE_APPLIED 同值
        MIEJUE_COUNTER: 15,     // 灭绝反击 / 峨眉守望（modules/313）
        YIN_COUNTER: 16,        // 殷天正·鹰爪功反击（modules/328）
        TAIJI_COUNTER: 16,      // 武当弟子·太极推手反击（modules/347）
        MIEJUE_CHASE: 17,       // 灭绝追击（modules/313）
        YIN_PRESSURE: 18,       // 殷天正·鹰王威压（modules/328）
        HE_TAICHONG_MARK: 19,   // 何太冲·箭靶标记（modules/314）
        HE_TAICHONG_LINK: 20,    // 何太冲·两仪同心（modules/314，原 HE_TAICHONG_MARK+1）
        EMEI_SWORD_INTENT: 20,  // 峨眉弟子·峨眉剑意（modules/347）
        SHAOLIN_YI_JIN: 20,     // 少林弟子·易筋经洗髓·被击淬体（modules/347）
        YIN_GROW: 21,           // 殷天正·老当益壮（modules/328）
        PANG_RAGE: 22,          // 胖远桥·莽撞（modules/312）
        LION_INSPIRE: 23,       // 雄狮·振奋（modules/326）
        LION_FOLLOW: 24,        // 雄狮随动（modules/326）
        EAGLE_RESTORE: 27,      // 雄鹰振翅·恢复行动力（modules/318）
        KONG_XING_CLAW: 27,     // 空性·以武会友（modules/346）
        DIAN_XUE: 28,           // 羊晓·点穴/截脉（modules/327）
        KONG_XING_CLAW_GROW: 29,// 空性·金刚怒目（modules/346）
        REBOUND: 35,
        KONGTONG_QI_SHANG: 36,  // 崆峒弟子·七伤拳被击叠层
        ON_HIT: 40,             // core/216 installOnHitEffects（上毒/九阳回血/吸血）
        DISGUISE: 40,           // 幻影伪装
        XINGFEN: 40,
        LEECH: 40,
        ZWJ_JIUYANG: 40,        // 张无忌·九阳真诀（modules/320）
        SONG_LICKER_ATK: 41,    // 宋青书·舔狗②命中加攻（modules/310）
        SONG_LICKER_GUARD: 42,  // 宋青书·舔狗③护主反击（modules/310）
        PANG_CLUMSY_LOG: 42,    // 胖远桥·年轻气盛命中后击退（modules/312）
        HLS_JIUYANG: 42,        // 寒离飒·普攻命中后九阳/寒毒（modules/319）
        BAG_TRAP_ARM: 43,       // 布袋：命中即装袋
        BAGUA_ARRAY: 45,        // 张三丰·八卦阵（modules/311）
        ZWJ_JIUYANG_RANGED: 45, // 张无忌·远程九阳（modules/320）
        HEAL_ALLY_ON_HIT: 45,   // 素问·妙手回春
        YUANZHEN_REVEAL: 46,    // 圆真·现原形
        TANG_SELF_LOSS: 55,     // 唐文亮·七伤拳自损量搬进攻击组（modules/315）
        LION_VOW_FEED: 56,      // 鹤笔翁喂毒（modules/307）
        LION_VOW_BURST: 57,     // 鹿杖客毒爆（modules/307）
        TANG_HUI_CHUN: 60,      // 唐文亮·回春（modules/315）
        PANG_HIT_HEAL: 60,      // 胖远桥·出手蓄力命中回血（modules/312）
        ZONG_HEAL_ON_HIT: 60,   // 宗薇霞·命中后回血（modules/348）
        XIAN_JI_FREE: 95        // 羊晓·先机免行动力（modules/327）
    },
    // 技能发动层（2026-12-13 阶段 B）：旧称「谁手动喊一声」，由 modules/305 emitSkillActivated 手动推；
    //   2026-12-25 起由统一技能卡账本 core/247 的 ABILITY_EXECUTED 取代（本层仅留历史兼容，冷谦已不再订阅）。
    SKILL_ACTIVATED: {},
    // 技能卡出招账单结算层（2026-12-25）：账本关闭一张「实际改变了状态」的出招单后广播，冷谦挂这里
    ABILITY_EXECUTED: { LENG_QIAN_COUNTER: 10 },
    AFTER_DAMAGE_APPLIED: {
        // 周颠·癫：本击最先处理（先落狂性成长、再传染），免得结算中途死人（modules/333）
        CRAZY_CONTAGION: 1,
        BLOODTHIRST: 20,
        // 斩杀挪到 45：升序执行，必须晚于 JIUYANG=40 的融会 BONUS_DMG 声明（以及 PANG_CLUMSY_LOG=42），斩杀才能把融会伤害计入有效血量
        WARRIOR_EXECUTE: 45,
        MIEJUE_COUNTER: 15,
        YIN_COUNTER: 16,        // 殷天正·鹰爪功反击（modules/328）
        MIEJUE_CHASE: 17,
        YIN_PRESSURE: 18,       // 殷天正·鹰王威压：命中后永久削目标攻防（modules/328）
        HE_TAICHONG_MARK: 19,
        YIN_GROW: 21,           // 殷天正·老当益壮：每次命中后自身永久成长 + 反击概率累计（modules/328）
        PANG_RAGE: 22,
        LION_INSPIRE: 23,
        LION_FOLLOW: 24,
        MIEJUE_THIRD_LEECH: 26,
        EAGLE_RESTORE: 27,
        DIAN_XUE: 28,
        // 崆峒弟子·以武会友：排在点穴（28）之后成长，读得到本次点穴结果；收编自 modules/346 的 `DIAN_XUE + 1`，值不变
        KONG_XING_CLAW_GROW: 29,
        HOT_BLOOD: 25,
        WIND_ASSAULT: 25,
        METEOR_SHOWER: 25,
        RANGED_GROWTH: 20,
        SHIELD_DEFEND: 30,
        // 张中·召唤蹦蹦：本击双方任一是蹦蹦 → 给对方叠寒毒，落在 30~35 的空档（modules/339）
        BENG_COLD_POISON: 31,
        REBOUND: 35,
        KONGTONG_QI_SHANG: 36,  // 崆峒弟子·七伤拳被击叠层（排在反弹之后，读得到本击实扣）
        DISGUISE: 40,
        XINGFEN: 40,
        LEECH: 40,
        JIUYANG: 40,
        PANG_CLUMSY_LOG: 42,
        // 说不得·布袋：命中即装袋，排在嗜血/九阳（40）与打歪日志（42）之后、斩杀（45）之前（modules/325）
        BAG_TRAP_ARM: 43,
        LION_VOW_SHARE: 55,     // 谢逊·群狮血誓：三狮受伤由谢逊分担 1/2（2026-12-06，排在冷面寒铁反噬之前）
        LENG_QIAN_COUNTER: 60   // 冷谦·冷面寒铁反噬（排在嗜血/热血/流星之后，读得到它们 push 的 dmgCalc）
    },
    AFTER_ATTACK: {
        YIN_COUNTER_FIRE: 25,   // 殷天正·鹰爪功反击出手（modules/328）：把 AFTER_DAMAGE_APPLIED 暂存的反击转成本次出手的额外攻击
        PHANTOM_REROLL: 20,
        SHIELD_ATTACK: 30,
        PANG_TAUNT: 35,
        XINGFEN_EXTRA: 40,
        CLAW: 40,
        FOLLOW_ATTACK: 45,
        XUANMING_LINK: 10,
        DOUBLE_STRIKE: 40,
        MIND_CONTROL: 40
    },
    // 本击被免疫（飞天）：core/209 免疫分支的专用广播（不牵连 AFTER_ATTACK 下十余条监听）
    AFTER_ATTACK_IMMUNE: { XINGFEN_EXTRA: 40 },
    AFTER_MISS: {
        PHANTOM_REROLL: 20,
        PANG_CLEAR: 30,
        XINGFEN_RETRY: 50,
        PERMANENT_DOUBLE_RETRY: 60
    },
    ON_BEFORE_DEATH: { SPIDER_EGG: 10 },
    // 白骨爪连锁逐爪广播：CLAW_CHAIN 处理器每结算一爪发一次（爪击不走伤害计算管线）
    CLAW_HIT_APPLIED: { XIAOZHAO_QIAN_KUN: 10 },
    ON_UNIT_DEATH: {
        MIEJUE_RECORD: 20,
        TONG_GUI: 25,
        XIAO_CARRY_COUNT: 30,
        // 范遥·毁容潜伏：己方阵亡累血仇，满层/独存即现身（本层最早，先定能不能现身）（modules/345）
        FAN_YAO_FEUD: 32,
        // 胡青牛·见死不救：任一角色阵亡 → 明教存活者上护盾（晚于血仇判定，读得到最新战绩）（modules/345）
        HU_QING_NIU_SHIELD: 33,
        // 周颠·癫：死亡传递，本层最先处理（先把死者身上的癫搬走，后续阵亡结算再读就不打架）（modules/333）
        CRAZY_INHERIT: 1,
        HOLY_FIRE: 40,
        // 张中·召唤蹦蹦：圣火复活判定之后，被救回的蹦蹦不算死；收编自 modules/339 的 `HOLY_FIRE + 1`，值不变
        BENG_SUMMON: 41
    },
    BEFORE_STATE_TRANSITION: { MIEJUE_SUMMON: 20, HOLY_FIRE: 30 }
};

/**
 * 执行顺序不变量：显式声明「谁必须排在谁之后」。
 *   格式：[EXECUTION_LAYER 的层名, 先执行的键, 后执行的键]
 * 以前这些关系只写在注释里（如 WARRIOR_EXECUTE 注释「必须晚于 JIUYANG=40」），
 * 改任何一个裸数字破坏顺序都不会报错；现在加载期校验，破坏即炸，不许静默跑错。
 */
export const EXECUTION_LAYER_INVARIANTS = Object.freeze([
    // 斩杀（45）必须晚于九阳/融会 BONUS_DMG 声明（40）：斩杀要把融会伤害计入有效血量
    ['AFTER_DAMAGE_APPLIED', 'JIUYANG', 'WARRIOR_EXECUTE'],
    // 斩杀（45）必须晚于胖远桥打歪日志（42）：同一条攻击组内先记打歪、再判斩杀
    ['AFTER_DAMAGE_APPLIED', 'PANG_CLUMSY_LOG', 'WARRIOR_EXECUTE'],
    // 幼狮成长（15）必须早于召唤（16）：否则刚召出的幼狮会在同一次回合开始立刻长大
    ['ROUND_START', 'LION_GROW', 'XIE_SUMMON']
]);

/**
 * 加载期自检：逐条校验 EXECUTION_LAYER_INVARIANTS 的「先执行 < 后执行」。
 *   数字相等或顺序反了立即抛错——顺序依赖不允许静默破坏。
 *   只校验显式声明的不变量，未声明的依赖不受影响（零行为变化）。
 */
export function validateExecutionLayer() {
    const problems = [];
    for (const [layerKey, earlyKey, lateKey] of EXECUTION_LAYER_INVARIANTS) {
        const layer = EXECUTION_LAYER[layerKey];
        if (!layer) { problems.push(`未知层 ${layerKey}`); continue; }
        const e = layer[earlyKey];
        const l = layer[lateKey];
        if (typeof e !== 'number') { problems.push(`${layerKey}.${earlyKey} 不存在`); continue; }
        if (typeof l !== 'number') { problems.push(`${layerKey}.${lateKey} 不存在`); continue; }
        if (!(e < l)) problems.push(`${layerKey}: ${earlyKey}=${e} 必须小于 ${lateKey}=${l}（实际 ${e} ≥ ${l}）`);
    }
    if (problems.length > 0) {
        throw new Error('[EXECUTION_LAYER] 执行顺序不变量被破坏：\n' + problems.join('\n'));
    }
}

/**
 * 结算时机注册入口：统一替代手写 eventBus.on(signal, L.X, fn)。
 * 内部透传 eventBus.on，行为零变化。
 * @param {{ when: string, priority: number, handler: Function, key?: string }} hook
 */
export function registerSettlementHook({ when, priority, handler, key }) {
    eventBus.on(when, priority, handler, key);
}

// 业务信号订阅统一入口：业务文件不得直接 eventBus.on，统一从这里登记，便于审计与后续迁到技能卡触发器。
export function subscribeSignal(bus, signal, priority, handler, key) {
    if (!bus || typeof bus.on !== 'function') return;
    return bus.on(signal, priority, handler, key);
}

// 加载期跑一次自检：顺序依赖被破坏必须在启动时就炸，不许静默跑错
validateExecutionLayer();

export const EFFECT_TYPES = {
    BONUS_DMG: 'bonusDmg',
    LEECH: 'leech',
    HEAL: 'heal',
    SPLASH: 'splash',
    REBOUND: 'rebound',
    STAT_CHANGE: 'statChange',
    EXECUTE: 'execute',
    STUN: 'stun',
    WEI_HEAL: 'weiHeal',
    BREAK_DEF: 'breakDef',
    IGNORE_DEF: 'ignoreDef',
    DMG_MULTIPLIER: 'dmgMultiplier',
    DMG_REDUCTION: 'dmgReduction',
    CLAW_CHAIN: 'clawChain',
    ROUND_STAT_GRANT: 'roundStatGrant'
};