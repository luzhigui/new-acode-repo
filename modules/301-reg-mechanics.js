// modules/301-reg-mechanics.js — 机制模块统一装配入口（有序清单 + 顺序动态装载）
// 预估字节数：约 1.8 KB
// V2.0.0 | 2026-12-26 阶段 3.1：静态 import 长列表改为显式有序清单 REGISTER_MODULES；
//   顺序与原静态 import 完全一致（RNG/优先级依赖），新增模块只改清单，由 tools/8035 校验清单闭环。
// 注意：tests/health-rules/157 是有意的最小装配（只对账 registry handler 组），不走本入口，勿改。
export const REGISTER_MODULES = [
    './307-elite-imperial.js',
    './308-elite-sixsects.js',
    './312-elite-sixsects-pangyuanqiao.js', // 胖远桥·莽撞/正义国字脸/年轻气盛（2026-12-26 迁技能卡，自注册）
    './314-elite-sixsects-hetaichong.js',   // 何太冲·两仪双修/箭靶标记/红血（2026-12-26 迁技能卡，自注册）
    './317-elite-mingjiao.js',
    './331-custom-effects.js',
    './324-elite-mingjiao-brother-laststand.js',
    './333-elite-mingjiao-crazy.js',
    './334-common-absorb.js',
    './335-common-heal-ally.js',
    './337-elite-mingjiao-zhuangzheng.js',
    './338-elite-mingjiao-pengyingyu.js',
    './339-elite-mingjiao-zhangzhong.js',
    './340-common-mech-disciples.js',   // M97 机制弟子：拼命 / 防化
    './341-common-mech-kongzhi.js',     // 空智：武痴 / 偷学绝技
    './342-elite-sixsects-san-du.js',   // 第6关：少林三渡 / 炎魔狮王
    './344-common-mech-poison-monk.js', // 空闻·业火轮回 / 班淑娴·妒心奇毒（M104 弱精英混入）
    './345-common-mech-ming-three.js',  // 范遥·毁容潜伏 / 冷谦·冷面寒铁 / 胡青牛·见死不救
    './346-elite-sixsects-kongxing.js',
    './347-elite-sixsects-m97.js',      // 空性·少林龙爪手（M100 六大派普通兵）
    './348-elite-sixsects-zongweixia.js', // 宗维侠·起势（M100 崆峒具名精英）
    './302-elite-skills.js',            // 飞行·猎杀成长：模块顶层 registerRoundHook，必须由本入口装载一次
    './365-nine-yang-guard.js',         // 张无忌九阳援护：承伤代挡钩子（core/214 迁出）
    './373-energy-ult.js',              // 能量条 + 自动奥义（出手+10 / 受击随机 3~6 / 满 100 自动释放）
    './381-effect-blocks.js'            // 参数化效果积木实现集（core/248 registerEffectBlock 默认积木）
];

// 顺序装载：保持与原静态 import 一致的执行顺序与副作用时序
for (const _mod of REGISTER_MODULES) {
    await import(_mod);
}

export const VER = 'modules/301-reg-mechanics.js V2.0.0';