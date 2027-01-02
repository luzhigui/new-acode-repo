// core/263-effect-instance-catalog.js — core/248 效果实例统一登记目录（P1 机器可读单一真源）
// 预估字节数：约 27.6 KB
// V1.2.0 | 2027-01-01 第十六批：新增 4 种效果实例登记 xiaoSpiderLedger / spiderRemaining / pendingZhouPos / ownTargetRule（84 → 88）
// V1.1.0 | 2027-01-01 T-UI-1：补格子徽章激活规则 EFFECT_CELL_BADGE_RULES（430 改读本表）；spiderEggState 补徽章 🥚；sanDuLedger 补 badgeParts
// V1.0.0 | 2027-01-01 P1：为 84 种效果实例登记归属、关键字段、持续/清理时机与格子显示徽章；8054 --effects 优先读本表。
export const VER = 'core/263-effect-instance-catalog.js V1.3.2';
// V1.3.2 | 2027-01-02 第十九批：新增 flightState 登记（蝶附身/蛛飞形态统一载体，92 → 93）
// V1.3.1 | 2027-01-02 第十八批：新增 hlsCharging / butterflyHost 登记并迁移两项格子徽章规则（90 → 92）
// V1.3.0 | 2027-01-01 第十七批 + P0 第四批：新增 duanChuiMaxHpLock / huQingNiuField；kongJianShield / bagTrap owner 去除核心点名（88 → 90）

/**
 * 效果实例 kind -> 元数据。
 * 字段约定：
 *   owner     归属（模块文件 / 核心原语；多个用 + 连接）
 *   fields    负载关键字段（不含通用信封 owner/label/kind）
 *   lifecycle 持续与清理时机
 *   badge     格子显示徽章（无则 null）
 *   summary   一句话语义
 * 说明：核心只保留通用原语；角色机制的效果实例由对应模块注册与维护。
 */
export const EFFECT_INSTANCE_CATALOG = Object.freeze({
    doubleFaceDisguise: { owner: 'modules/338-elite-mingjiao-pengyingyu.js', fields: ['rounds'], lifecycle: '回合递减，归零自动褪装移除', badge: '👗', summary: '彭莹玉·双面观音女装形态' },
    xuanmingPoison: { owner: 'modules/307-elite-imperial.js + core/216-skill-mechanisms.js', fields: ['remaining', 'dotPercents', 'stacks'], lifecycle: '回合递减并毒发，remaining 归零移除', badge: '❄️', summary: '玄冥毒持续伤害负载' },
    extraAction: { owner: 'core/210-battle-round.js（通用原语）', fields: ['charges'], lifecycle: '额外行动消耗配额，耗尽后移除', badge: null, summary: '额外行动配额（通用原语）' },
    kongJianLedger: { owner: 'modules/316-elite-sixsects-kongjian.js', fields: ['used', 'pending', 'flags', 'upgraded', 'salvationSnapshot'], lifecycle: '整场累计，不自动过期', badge: null, summary: '空见·渡人渡己账本' },
    sectBondLedger: { owner: 'modules/347-elite-sixsects-m97.js + modules/381-effect-blocks.js', fields: ['applied', 'allyGiven', 'stacks'], lifecycle: '整场持续，按开局/互惠事件更新', badge: null, summary: '同门同心账本' },
    bengHanDu: { owner: 'modules/339-elite-mingjiao-zhangzhong.js', fields: ['remaining', 'dotPercents', 'stacks'], lifecycle: '回合递减并毒发，remaining 归零移除', badge: '❄️', summary: '蹦蹦寒毒持续伤害负载' },
    kongJianShield: { owner: 'modules/316-elite-sixsects-kongjian.js', fields: ['sourceUid', 'sourceName'], lifecycle: '被正规攻击或溅射消耗一次后移除', badge: '🔔', summary: '空见·金刚不坏护罩' },
    huiChun: { owner: 'modules/305-elite-helpers.js + modules/315-elite-sixsects-tangwenliang.js', fields: ['stacks'], lifecycle: '行动后按层回血并递减，层清空后移除', badge: '🌿', summary: '唐文亮/崆峒回春术层数' },
    crazyState: { owner: 'modules/333-elite-mingjiao-crazy.js', fields: ['sources'], lifecycle: '整场持续，来源清空即移除', badge: '🤪', summary: '周颠·癫多来源状态' },
    lastStand: { owner: 'modules/355-team-hex-bonuses.js + modules/337-elite-mingjiao-zhuangzheng.js', fields: ['triggered', 'takenMul', 'leechRatio'], lifecycle: '整场触发后保留，不自动清除', badge: '🩸', summary: '背水一战账本（易伤/吸血）' },
    hlsHanDu: { owner: 'modules/319-elite-mingjiao-hanlisa.js', fields: ['remaining', 'dotPercents', 'stacks'], lifecycle: '回合递减并毒发，remaining 归零移除', badge: '❄️', summary: '寒离飒寒冰神掌寒毒' },
    energyFlyer: { owner: 'modules/373-energy-ult.js + modules/315-elite-sixsects-tangwenliang.js', fields: ['charges'], lifecycle: '被攻击消耗次数，归零后移除', badge: null, summary: '飞行·凌空闪避次数' },
    duanChuiForm: { owner: 'modules/337-elite-mingjiao-zhuangzheng.js', fields: ['keepHp', 'cap', 'selfCost', 'n', 'm'], lifecycle: '整场持续，形态行为驱动成长', badge: null, summary: '庄铮·断锤三式形态' },
    zhiQuNote: { owner: 'modules/343-common-shield-steal.js + modules/356-last-stand.js', fields: ['text'], lifecycle: '智取回血后写 fact 即清', badge: null, summary: '张松溪智取后缀便签' },
    bagTrap: { owner: 'modules/325-elite-mingjiao-shuobude.js', fields: ['targetUid', 'mode', 'casterUid', 'casterName', 'ready'], lifecycle: '装袋期间持续，释放/死亡时移除', badge: '🧳', summary: '说不得·布袋装袋状态' },
    brotherLastStandUsed: { owner: 'modules/324-elite-mingjiao-brother-laststand.js + modules/379-elite-shared-effects.js', fields: [], lifecycle: '整场一次，实例存在即已触发', badge: '🩸', summary: '小昭·妹背水已触发锁' },
    heMark: { owner: 'modules/314-elite-sixsects-hetaichong.js', fields: ['rounds'], lifecycle: '回合递减，归零移除', badge: '🎯', summary: '何太冲箭靶标记' },
    zhangSanFengLedger: { owner: 'modules/311-elite-sixsects-zhangsanfeng.js', fields: ['fortifyRoundCount', 'tenRoundFired'], lifecycle: '整场累计，不自动清除', badge: '🛡️', summary: '张三丰严阵以待账本' },
    pangClumsyStrike: { owner: 'modules/312-elite-sixsects-pangyuanqiao.js', fields: ['mult'], lifecycle: '单次攻击内有效，消费即清', badge: null, summary: '胖远桥·莽撞失手与倍率' },
    qiShangDamage: { owner: 'modules/315-elite-sixsects-tangwenliang.js', fields: ['count'], lifecycle: '整场累计，7 档循环', badge: '计数角标1/7', summary: '唐文亮七伤自损计数' },
    deathKiller: { owner: 'modules/379-elite-shared-effects.js + modules/333-elite-mingjiao-crazy.js + modules/339-elite-mingjiao-zhangzhong.js', fields: ['killerUid'], lifecycle: '死亡结算写入，整场保留', badge: null, summary: '致命击杀归因' },
    jinMai: { owner: 'modules/327-elite-mingjiao-yangxiao.js + modules/349-generic-mechanics.js', fields: ['rounds', 'ratio'], lifecycle: '回合递减，归零移除', badge: '❌', summary: '杨逍截脉禁疗' },
    yangxiaoToken: { owner: 'modules/352-hex-hooks-registry.js + modules/327-elite-mingjiao-yangxiao.js', fields: ['count'], lifecycle: '回合开始按令牌加成更新或清零', badge: null, summary: '杨逍左使令牌数' },
    duJiPoison: { owner: 'modules/344-common-mech-poison-monk.js', fields: ['defDown', 'atkDown'], lifecycle: '两层各自回合递减，均归零后移除', badge: '🦠', summary: '班淑娴妒心奇毒' },
    sanDuLedger: { owner: 'modules/342-elite-sixsects-san-du.js', fields: ['fortify', 'warriorBonus', 'doubleStrike', 'liuYun'], lifecycle: '整场持续，按站位每回合重写', badge: '🛡️💨⚡', badgeParts: { fortify: '🛡️', liuYun: '💨', doubleStrike: '⚡' }, summary: '三渡阵位账本' },
    kongTongQiShang: { owner: 'modules/347-elite-sixsects-m97.js', fields: ['stacks', 'hcGiven'], lifecycle: '整场累计，不自动清除', badge: null, summary: '崆峒七伤拳叠层' },
    reflectJinMai: { owner: 'modules/349-generic-mechanics.js', fields: ['rounds', 'ratio'], lifecycle: '回合递减，归零移除', badge: null, summary: '反伤弟子抑疗' },
    kuaiLe: { owner: 'modules/374-songqingshu-handlers.js', fields: ['stacks'], lifecycle: '新婚叠层，逐层回血推进', badge: '💖', summary: '周芷若·快乐层数' },
    liangyiLink: { owner: 'modules/314-elite-sixsects-hetaichong.js', fields: ['partnerUid', 'dualSchools'], lifecycle: '整场保持，搭档阵亡视为断连', badge: '☯', summary: '何太冲两仪连接与双修职业' },
    hlsTakenWindow: { owner: 'modules/319-elite-mingjiao-hanlisa.js', fields: ['items'], lifecycle: '每回合滚动，保留最近三回合桶', badge: null, summary: '寒离飒承伤窗口' },
    spiderTierFlags: { owner: 'modules/380-xiaozhao-brother-helpers.js', fields: ['triggered70', 'triggered40', 'triggeredDeath'], lifecycle: '整场布尔递增，不自动清除', badge: null, summary: '小昭·妹飞天三档已触发旗' },
    fanYaoLurk: { owner: 'modules/345-common-mech-ming-three.js', fields: ['feudCount', 'revealed', 'stolenBy'], lifecycle: '潜伏到现形或仇怨达阈值；现形后保留标记', badge: null, summary: '范遥·毁容潜伏' },
    xieXunBetray: { owner: 'modules/350-single-buff-effects.js', fields: ['rounds', 'summonUid', 'hpSnapshot'], lifecycle: '回合递减归零触发反噬并清理', badge: null, summary: '成昆召唤谢逊反噬计时' },
    blazeCharged: { owner: 'modules/367-elite-sixsects-blaze-lion.js', fields: [], lifecycle: '回合收尾炎爆后移除', badge: null, summary: '炎魔狮王蓄力待发' },
    phantomTarget: { owner: 'modules/307-elite-imperial.js', fields: ['targetUid'], lifecycle: '伪装持续，目标失效或解除时移除', badge: '🎭', summary: '成昆幻影目标' },
    miejueAttackCount: { owner: 'modules/313-elite-sixsects-miejueshitai.js', fields: ['count'], lifecycle: '整场累计，3 档循环', badge: '计数角标1/3', summary: '灭绝师太出手计数' },
    selfDamageDebt: { owner: 'modules/315-elite-sixsects-tangwenliang.js', fields: ['amount'], lifecycle: '回合开始转护盾后清零移除', badge: null, summary: '唐文亮上回合自损累计' },
    hlsLedger: { owner: 'modules/319-elite-mingjiao-hanlisa.js', fields: ['taunt', 'trueAbsorb', 'jiuYangDone', 'hanBingDone'], lifecycle: '整场/回合旗，按拳谱进度更新', badge: null, summary: '寒离飒拳谱账本' },
    lionOwner: { owner: 'modules/326-elite-mingjiao-xiexun.js', fields: ['ownerUid'], lifecycle: '整场保持', badge: null, summary: '谢逊幼狮归属' },
    dianXueCd: { owner: 'modules/327-elite-mingjiao-yangxiao.js', fields: ['rounds'], lifecycle: '回合递减，归零移除', badge: null, summary: '杨逍点脉冷却' },
    yuanZhenReveal: { owner: 'modules/336-elite-sixsects-yuanzhen.js', fields: [], lifecycle: '整场持续，实例存在即已现形', badge: null, summary: '圆真现原形标记' },
    antiPoisonCredits: { owner: 'modules/340-common-mech-disciples.js', fields: ['count'], lifecycle: '整场/回合累计，按拦毒结算', badge: null, summary: '防化弟子拦毒转奶次数' },
    soulDrain: { owner: 'modules/355-team-hex-bonuses.js + modules/352-hex-hooks-registry.js', fields: ['rounds'], lifecycle: '回合递减，归零移除', badge: '🔻', summary: '摄魂点名剩余回合' },
    demonCharged: { owner: 'modules/368-elite-sixsects-demon-xiexun.js', fields: [], lifecycle: '蓄力循环到爆发时移除', badge: null, summary: '魔化谢逊蓄力待发' },
    xingFenPenalty: { owner: 'modules/374-songqingshu-handlers.js', fields: ['count'], lifecycle: '整场累计', badge: null, summary: '宋青书性奋代价累计' },
    spiderEggState: { owner: 'modules/380-xiaozhao-brother-helpers.js', fields: ['inEgg', 'rounds', 'used', 'hatch'], lifecycle: '卵期计满孵化/破茧后状态更新', badge: '🥚', summary: '小昭·妹蜘蛛卵状态' },
    manualTarget: { owner: 'core/210-battle-round.js + player/512-battle-flow.js', fields: ['targetUid'], lifecycle: '回合收尾清空或切换目标时移除', badge: null, summary: '张无忌手动指定目标' },
    puppetBetrayal: { owner: 'modules/309-elite-sixsects-zhouzhiruo.js', fields: ['originalCamp', 'betrayedBy'], lifecycle: '傀儡存活期间保持，消散清理', badge: null, summary: '周芷若掌门傀儡策反账本' },
    puppetTimer: { owner: 'modules/309-elite-sixsects-zhouzhiruo.js', fields: ['rounds'], lifecycle: '回合递减，归零消散', badge: null, summary: '掌门傀儡剩余回合' },
    songTrainCost: { owner: 'modules/310-elite-sixsects-songqingshu.js', fields: ['cost'], lifecycle: '本回合第二击前扣血后清理', badge: null, summary: '宋青书苦练成痴待扣血' },
    hlsChargeBonus: { owner: 'modules/376-hanlisa-burst.js', fields: ['amount'], lifecycle: '蓄力爆发结算后清零移除', badge: null, summary: '寒离飒蓄力额外基数' },
    hlsCharging: { owner: 'modules/319-elite-mingjiao-hanlisa.js + modules/376-hanlisa-burst.js', fields: ['phase'], lifecycle: '起手写入相位 1，强化/跳过更新 2/3，爆发或阵亡清理时移除', badge: '⏳', summary: '寒离飒蓄意轰拳蓄力相位 0~3' },
    butterflyHost: { owner: 'modules/322-elite-mingjiao-xiaozhao-sister.js', fields: ['hostUid'], lifecycle: '附身成功写入宿主 uid，飞回或宿主死亡清理时移除', badge: null, summary: '小昭·姊蝶变附身宿主关系' },
    flightState: { owner: 'modules/305-elite-helpers.js + modules/322-elite-mingjiao-xiaozhao-sister.js + modules/323-elite-mingjiao-xiaozhao-brother.js + modules/302-elite-skills.js', fields: ['mode', 'spiderFlying'], lifecycle: '蝶附身/蛛飞进入时写入，飞回/落地/宿主死亡清理时移除', badge: null, summary: '飞行/附身形态（旧 _flyMode / _spiderFlying 统一载体）' },
    energyDodge: { owner: 'modules/321-elite-mingjiao-weiyixiao.js + modules/373-energy-ult.js', fields: ['value'], lifecycle: '整场累计，不自动清除', badge: null, summary: '韦一笑奥义永久闪避' },
    xieSummonPity: { owner: 'modules/326-elite-mingjiao-xiexun.js', fields: ['count'], lifecycle: '整场累计，成功召唤后清零移除', badge: null, summary: '谢逊幼狮召唤保底计数' },
    yinCounterBonus: { owner: 'modules/328-elite-mingjiao-yintianzheng.js', fields: ['probBonus'], lifecycle: '整场累计', badge: null, summary: '殷天正反击率成长' },
    desperateStacks: { owner: 'modules/340-common-mech-disciples.js', fields: ['stacks'], lifecycle: '随已损生命重算更新', badge: null, summary: '拼命弟子已损层数' },
    woodenDummyConverted: { owner: 'modules/340-common-mech-disciples.js + modules/381-effect-blocks.js', fields: [], lifecycle: '整场一次，实例存在即已转换', badge: null, summary: '木桩弟子面板转换' },
    wuChiBonus: { owner: 'modules/341-common-mech-kongzhi.js', fields: ['hit', 'dodge'], lifecycle: '整场累计，不自动清除', badge: null, summary: '空智武痴命中/闪避成长' },
    lengQianDodge: { owner: 'modules/345-common-mech-ming-three.js', fields: ['value'], lifecycle: '整场累计', badge: null, summary: '冷谦闪避成长' },
    emeiSwordDodge: { owner: 'modules/347-elite-sixsects-m97.js', fields: ['value'], lifecycle: '整场累计', badge: null, summary: '峨眉剑意闪避成长' },
    noRestMark: { owner: 'modules/368-elite-sixsects-demon-xiexun.js', fields: [], lifecycle: '整场持续，实例存在即隐藏休息图标', badge: '😴(隐藏)', summary: '魔化谢逊不显休息标记' },
    flyerKill: { owner: 'modules/379-elite-shared-effects.js', fields: ['count'], lifecycle: '整场累计', badge: null, summary: '飞行·猎杀击杀计数' },
    timedShields: { owner: 'core/229-battle-shield-ops.js', fields: ['items'], lifecycle: '定时护盾到期逐项移除', badge: null, summary: '小昭·姊定时护盾队列' },
    extraShieldPool: { owner: 'core/229-battle-shield-ops.js', fields: ['amount'], lifecycle: '随攻击消耗，爆发时清零移除', badge: null, summary: '寒离飒强化独立盾池' },
    spiderLand: { owner: 'modules/302-elite-skills.js + modules/323-elite-mingjiao-xiaozhao-brother.js', fields: ['tier'], lifecycle: '落地回血判定后更新/移除', badge: null, summary: '小昭·妹飞天落地档位' },
    summonedZhou: { owner: 'modules/313-elite-sixsects-miejueshitai.js', fields: [], lifecycle: '整场一次，实例存在即已召唤', badge: null, summary: '灭绝师太已召唤周芷若旗' },
    redBloodUsed: { owner: 'modules/314-elite-sixsects-hetaichong.js', fields: [], lifecycle: '整场一次，实例存在即已用额度', badge: null, summary: '何太冲红血额度已用旗' },
    zhangWuJiLedger: { owner: 'modules/320-elite-mingjiao-zhangwuji.js', fields: ['switched', 'nearTauntDone'], lifecycle: '整场持续', badge: null, summary: '张无忌形态账本' },
    xiaoCarryDeaths: { owner: 'modules/323-elite-mingjiao-xiaozhao-brother.js', fields: ['cur', 'r1', 'r2'], lifecycle: '整场累计并按回合滚动', badge: null, summary: '小昭·妹 carry 阵亡计数' },
    noFlyNoEgg: { owner: 'modules/323-elite-mingjiao-xiaozhao-brother.js + modules/324-elite-mingjiao-brother-laststand.js', fields: [], lifecycle: '整场持续，实例存在即禁飞天禁变卵', badge: null, summary: '小昭·妹背水后禁飞天禁变卵' },
    xiaoHolyFlame: { owner: 'modules/358-hex-effect-impls.js', fields: ['cols', 'rows'], lifecycle: '每回合初重新掷骰更新', badge: null, summary: '小昭·妹圣火令命中行列' },
    hotBloodCount: { owner: 'modules/350-single-buff-effects.js', fields: ['count'], lifecycle: '整场累计', badge: null, summary: '热血奋战计数' },
    demonOpened: { owner: 'modules/368-elite-sixsects-demon-xiexun.js', fields: [], lifecycle: '整场一次，实例存在即已触发', badge: null, summary: '魔化谢逊开局轰已触发旗' },
    baiGuHanDu: { owner: 'modules/374-songqingshu-handlers.js + modules/340-common-mech-disciples.js', fields: ['remaining', 'dotPercents', 'stacks'], lifecycle: '回合递减并毒发，remaining 归零移除', badge: '❄️', summary: '白骨爪寒毒持续伤害负载' },
    alwaysDodge: { owner: 'modules/321-elite-mingjiao-weiyixiao.js', fields: [], lifecycle: '整场持续，实例存在即生效', badge: null, summary: '韦一笑行动后仍可闪避旗' },
    hlsPowerUsed: { owner: 'modules/319-elite-mingjiao-hanlisa.js', fields: [], lifecycle: '整场一次，实例存在即已触发', badge: null, summary: '寒离飒强化已触发旗' },
    butterflyEverAttached: { owner: 'modules/322-elite-mingjiao-xiaozhao-sister.js', fields: [], lifecycle: '整场持续，实例存在即曾附身', badge: null, summary: '小昭·姊曾附身旗' },
    brotherLastStandLeech: { owner: 'modules/324-elite-mingjiao-brother-laststand.js', fields: ['ratio'], lifecycle: '整场持续', badge: null, summary: '小昭·妹背水吸血率' },
    brotherLastStandGrow: { owner: 'modules/324-elite-mingjiao-brother-laststand.js', fields: ['n'], lifecycle: '整场累计', badge: null, summary: '小昭·妹背水成长次数' },
    yuanZhenOpenRoll: { owner: 'modules/336-elite-sixsects-yuanzhen.js', fields: [], lifecycle: '整场一次，实例存在即已掷骰', badge: null, summary: '圆真开场掷骰锁' },
    healBan: { owner: 'modules/340-common-mech-disciples.js', fields: [], lifecycle: '整场持续，实例存在即禁疗', badge: null, summary: '拼命弟子禁疗旗' },
    kongWenLedger: { owner: 'modules/344-common-mech-poison-monk.js', fields: ['yeHuoCount', 'awakened', 'lv6', 'lv9', 'lv20', 'wangShengCount', 'masteryCount', 'masteryLayers'], lifecycle: '整场累计，不自动清除', badge: null, summary: '空闻业火轮回账本' },
    daDuOwner: { owner: 'modules/344-common-mech-poison-monk.js', fields: ['ownerUid'], lifecycle: '整场保持', badge: null, summary: '班淑娴大度召唤归属' },
    huQingNiuAnnounced: { owner: 'modules/345-common-mech-ming-three.js', fields: [], lifecycle: '整场一次，实例存在即已公告', badge: null, summary: '胡青牛坐诊已公告旗' },
    holyFireLedger: { owner: 'modules/357-holy-fire-revive.js + core/227-battle-round-prep.js', fields: ['teamMark', 'selfMark', 'uses', 'revives'], lifecycle: '整场跨回合保留', badge: null, summary: '圣火不熄复活账本' },
    xiaoSpiderLedger: { owner: 'modules/302-elite-skills.js + modules/380-xiaozhao-brother-helpers.js', fields: ['masteredRoles', 'roleCounts'], lifecycle: '整场累计，随蛛变/背水精通更新，不自动清除', badge: null, summary: '小昭·妹蛛变职业账本（已掌握职业与抽中次数）' },
    spiderRemaining: { owner: 'modules/323-elite-mingjiao-xiaozhao-brother.js + modules/380-xiaozhao-brother-helpers.js', fields: ['count'], lifecycle: '整场计数，飞天消耗一次、孵化归零，不自动移除', badge: null, summary: '小昭·妹飞天剩余触发次数' },
    pendingZhouPos: { owner: 'modules/313-elite-sixsects-miejueshitai.js', fields: ['pos'], lifecycle: '阵亡当帧记位，落位召唤时移除；跨回合保留至消费', badge: null, summary: '灭绝师太待召唤周芷若落位' },
    ownTargetRule: { owner: 'modules/327-elite-mingjiao-yangxiao.js + modules/333-elite-mingjiao-crazy.js', fields: [], lifecycle: '技能卡安装后整场存在，不自动清除', badge: null, summary: '杨逍自带选敌规则标记（优先于癫）' },
    duanChuiMaxHpLock: { owner: 'modules/337-elite-mingjiao-zhuangzheng.js', fields: ['value'], lifecycle: '断锤保命触发时写入并锁血，整场保留不自动清除', badge: null, summary: '庄铮·断锤三式锁血上限' },
    huQingNiuField: { owner: 'modules/345-common-mech-ming-three.js', fields: [], lifecycle: '每次胡青牛坐诊结算重建：存活单位挂载，阵亡/坐诊失效即移除', badge: null, summary: '胡青牛·见死不救全场减疗场' }
});

/**
 * 九宫格单位标签的徽章激活规则（展示侧元数据登记，供 render/430 统一读取）。
 * 约定：
 *   - kind 指定时，图标优先从 EFFECT_INSTANCE_CATALOG[kind].badge / badgeParts 读取；
 *   - icon 仅用于没有效果实例 kind 的派生展示（如蓄力 ⏳ / 防化脉动 🧪 / 蝶附 🦋）；
 *   - when 是纯数据条件描述，由 render/430 的通用求值器解释，避免展示层按 kind 写分支；
 *   - 顺序即展示优先级（elitePriority 取首个命中，其余按数组顺序追加）。
 */
export const EFFECT_CELL_BADGE_RULES = Object.freeze({
    buffAppend: Object.freeze([
        {
            id: 'sanDuLedger', kind: 'sanDuLedger', requireAliveState: true,
            items: Object.freeze([
                { iconKey: 'fortify', when: { type: 'fieldTruthy', field: 'fortify' }, skipIfBuffIcon: true },
                { iconKey: 'liuYun', when: { type: 'fieldTruthy', field: 'liuYun' }, skipIfBuffIcon: true },
                { iconKey: 'doubleStrike', when: { type: 'fieldTruthy', field: 'doubleStrike' }, skipIfBuffIcon: true }
            ])
        }
    ]),
    elitePriority: Object.freeze([
        { id: 'kuaiLe', kind: 'kuaiLe', requireFlag: 'isZhouZhiruo', when: { type: 'arrayNonEmpty', field: 'stacks' } },
        { id: 'xingFen', icon: '💗', requireFlag: 'isSongQingshu', when: { type: 'viewFlag', key: '_hasXingFen' } },
        { id: 'zhangSanFengLedger', kind: 'zhangSanFengLedger', requireFlag: 'isZhangSanfeng', requireAlive: true, when: { type: 'fieldTruthy', field: 'tenRoundFired' }, skipIfBuffIcon: true },
        { id: 'hlsCharging', kind: 'hlsCharging', icon: '⏳', requireFlag: 'isHanLiSa', when: { type: 'fieldNumberGt', field: 'phase', value: 0 } }
    ]),
    eliteFallback: Object.freeze([
        { id: 'sisterHost', icon: '🦋', when: { type: 'allySisterHost', sisterFlag: 'isXiaoZhaoSister', hostEffectKind: 'butterflyHost', hostField: 'hostUid' } }
    ]),
    eliteAppend: Object.freeze([
        { id: 'phantomTarget', kind: 'phantomTarget', requireFlag: 'isChengKun', when: { type: 'present' } },
        { id: 'xuanmingPoison', kind: 'xuanmingPoison', when: { type: 'poisonRemaining', stateKey: '_xuanmingPoison' }, dedupeGroup: 'poison' },
        { id: 'hlsHanDu', kind: 'hlsHanDu', when: { type: 'poisonRemaining', stateKey: '_hlsHanDu' }, dedupeGroup: 'poison' },
        { id: 'bengHanDu', kind: 'bengHanDu', when: { type: 'poisonRemaining', stateKey: '_bengHanDu' }, dedupeGroup: 'poison' },
        { id: 'baiGuHanDu', kind: 'baiGuHanDu', when: { type: 'poisonRemaining', stateKey: '_baiGuHanDu' }, dedupeGroup: 'poison' },
        { id: 'antiPoisonAura', icon: '🧪', when: { type: 'flagOrName', flag: 'isAntiPoisonDisciple', name: '防化弟子', requireAlive: true } },
        { id: 'antiPoisonPulse', icon: '🧪', when: { type: 'stateRecentMs', key: '_antiPoisonPulse', windowMs: 1000 } },
        { id: 'duJiPoison', kind: 'duJiPoison', when: { type: 'nestedRoundsGtZero', fields: ['defDown', 'atkDown'], frozenKey: 'duJiActive' } },
        { id: 'huiChun', kind: 'huiChun', requireAnyFlags: ['isTangWenLiang', 'isKongtongDisciple'], when: { type: 'arrayNonEmpty', field: 'stacks', frozenKey: 'hasHcStacks' } },
        { id: 'doubleFaceDisguise', kind: 'doubleFaceDisguise', when: { type: 'presentLive', frozenKey: 'crossdress' } }
    ]),
    logoPriority: Object.freeze([
        { id: 'kongJianShield', kind: 'kongJianShield', when: { type: 'present' } },
        { id: 'crazyState', kind: 'crazyState', when: { type: 'present', repeatCountFrom: 'sources' } }
    ]),
    logoMid: Object.freeze([
        { id: 'lastStand', kind: 'lastStand', when: { type: 'fieldTruthy', field: 'triggered' }, buffIconKey: 'lastStand', fallbackIcon: '🩸', dedupeGroup: 'lastStand' },
        { id: 'brotherLastStandUsed', kind: 'brotherLastStandUsed', when: { type: 'present' }, buffIconKey: 'lastStand', fallbackIcon: '🩸', dedupeGroup: 'lastStand' }
    ]),
    logoTail: Object.freeze([
        { id: 'heMark', kind: 'heMark', when: { type: 'fieldNumberGt', field: 'rounds', value: 0 } },
        { id: 'liangyiLink', kind: 'liangyiLink', when: { type: 'partnerAlive', field: 'partnerUid' } },
        { id: 'soulDrain', kind: 'soulDrain', when: { type: 'modGroup', stat: 'atk', group: 'soulDrain' } },
        { id: 'jinMai', kind: 'jinMai', when: { type: 'fieldNumberGt', field: 'rounds', value: 0 } }
    ])
});

export function getEffectCatalogEntry(kind) {
    return EFFECT_INSTANCE_CATALOG[kind] || null;
}

export function listEffectCatalogKinds() {
    return Object.keys(EFFECT_INSTANCE_CATALOG);
}

/** 检查给定 kind 列表的登记覆盖：只报缺口，不抛错（供架构工具出告警） */
export function checkEffectCatalog(kinds) {
    const list = Array.isArray(kinds) ? kinds : [];
    const missing = list.filter(kind => !EFFECT_INSTANCE_CATALOG[kind]);
    const extra = Object.keys(EFFECT_INSTANCE_CATALOG).filter(kind => !list.includes(kind));
    return { total: list.length, registered: list.length - missing.length, missing, extra };
}
