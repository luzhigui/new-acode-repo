export const VER = 'infra/105-fx-signals.js V6.1.8';

// 特效信号：player 只 emit，fx/610 订阅；fx: 前缀与战斗信号隔离
export const FX_SIGNALS = {
    // 通用派发，内部含快进判断
    TRIGGER: 'fx:trigger',
    // 横幅与飘字
    BANNER: 'fx:banner',                 // Buff 横幅
    CRITICAL_BANNER: 'fx:criticalBanner',// 暴击/闪避反击横幅
    DAMAGE_FLOAT: 'fx:damageFloat',      // 伤害飘字
    HEAL_FLOAT: 'fx:healFloat',          // 治疗飘字（快进跳过）
    ATK_BUFF_FLOAT: 'fx:atkBuffFloat',   // 攻击加成飘字
    DODGE_BUBBLE: 'fx:dodgeBubble',      // 闪避/未命中气泡
    // 单位状态特效
    DANMAKU: 'fx:danmaku',               // 弹幕
    HEART_EFFECT: 'fx:heartEffect',      // 爱心
    PINK_FLASH: 'fx:pinkFlash',          // 粉红闪屏
    KULIAN: 'fx:kulian',                 // 苦练蓄力
    WIND_CLAW: 'fx:windClaw',            // 风爪
    BONE_CLAW: 'fx:boneClaw',            // 白骨爪
    // 攻击演出
    SPLASH_ARROWS: 'fx:splashArrows',    // 流星箭雨
    BRUSH_EFFECT: 'fx:brushEffect',      // 死亡画笔渐隐
    HORSE_DISSOLVE: 'fx:horseDissolve',  // 拒马沙化消散
    METEOR_RAIN: 'fx:meteorRain',        // 飞箭雨·全屏箭雨（快进跳过）
    DEF_BUFF_FLOAT: 'fx:defBuffFloat',   // 防御加成飘字（钢蓝🛡，与攻击飘字镜像位）
    // 位移动画
    PUSH_SWAP: 'fx:pushSwap',            // 推挤换位
    PUSH_BACK: 'fx:pushBack',            // 击退
    // 蝶变/蛛变
    BUTTERFLY_FLY_OUT: 'fx:butterflyFlyOut',   // 蝶变飞出
    BUTTERFLY_FLY_BACK: 'fx:butterflyFlyBack', // 蝶变飞回
    SPIDER_ASCEND: 'fx:spiderAscend',    // 蛛变升空
    SPIDER_DESCEND: 'fx:spiderDescend',  // 蛛变降落
    SPIDER_STRIKE: 'fx:spiderStrike',    // 蛛袭扑击（快进跳过）
    MEDITATE: 'fx:meditate',             // 生生不息太极印（三处触发共用，视觉层去抖）
    BAGUA_UNITY: 'fx:baguaUnity',        // 太极归一·众生平等全屏演出：黑幕 + 巨大八卦升起（快进跳过）
    LION_ROAR: 'fx:lionRoar',            // 雄狮振奋咆哮（快进跳过）
    MIEJUE_COUNT: 'fx:miejueCount',      // 灭绝师太出手计数飘字（快进跳过）
    // 胖远桥（六大派精英）
    PANG_TAUNT: 'fx:pangTaunt',          // 正义国字脸：扇形金锥 + 台词气泡 + 被嘲讽者红闪（快进跳过）
    PANG_CLUMSY: 'fx:pangClumsy',        // 年轻气盛：出手前侧倾甩歪 + 😵（快进跳过）
    SKILL_FLOAT: 'fx:skillFloat',
    ULT_CUTIN: 'fx:ultCutin',           // 奥义·全屏出招动画（render 经信号请 fx 播放，emit 返回 Promise.all 可 await 播完；跨层合规通道）
    ULT_PRELOAD_PRIO: 'fx:ultPreloadPrio', // 奥义片源预载优先级（modules 开战时传参战名单，fx 按序串行下载）
    SKILL_FLOAT: 'fx:skillFloat',        // 何太冲技能任意文本头顶飘字（破甲箭🛡-N% / 昆仑合击🎯×N；快进跳过）
    HANLISA_BURST: 'fx:hanlisaBurst',    // 寒离飒蓄力轰拳爆发：扇形冲击波 + 真伤碎冰 + 半伤冲击（快进跳过）
    // 渲染完成通知：render/403 在两网格都渲完后 emit，fx/610 订阅转给 fx/612 重算寒离飒蓄力扇形。
    //   为什么需要这条「渲染层 → 表现层」的信号：扇形要读刚渲好的格子坐标（geometryOf），
    //   所以触发点必须留在 renderGrid 之后；若改成 fx 自己订阅 store，多个订阅者的回调顺序
    //   不保证渲染先完成 ⇒ 拿到 null 坐标。走信号则方向变为 render → infra ← fx，不再反向依赖。
    GRID_RENDERED: 'fx:gridRendered',
    // 定点气泡：钉在指定阵营某个格子正上方、不飘不位移的小气泡。
    //   与 DANMAKU 的区别：DANMAKU 绑单位、带飘动动画（danmakuPop）；本信号只给「阵营+格子号」，
    //   拿格子 rect 算好位置后原地淡入停留淡出，位置固定。
    //   用途：六大派选海克斯提示——原来绑「第一个存活单位」位置随机（5/8/几号都有可能），
    //   改成钉在敌方 8 号位上方（后排中央），一眼知道是六大派的选择。
    PINNED_BUBBLE: 'fx:pinnedBubble',
    // 轻量技能演出（吸星连线 / 现形换脸 / 断锤数字 / 双面观音变装 / 蹦蹦挪位）：
    //   统一一条信号，按载荷 kind 分派到 fx/619；一条 cue 只有一个演出者，只表现不改结算。
    SKILL_CUE: 'fx:skillCue',
    // 重置对象池：ui/715 跨局/跨战斗重置时发，fx/610 订阅后调 fx/601 的清理函数。
    //   以前 ui 层直接 import fx/601 的 resetDanmakuPool / resetFloatTables——ui 引 fx 功能函数，
    //   反向依赖。改成发信号后，ui 只依赖 infra，fx/601 退回纯订阅者。
    RESET_FX_POOLS: 'fx:resetPools'
};
