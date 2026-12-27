// modules/301-reg-mechanics.js — 机制模块统一装配入口（静态 import 有序装载）
// 预估字节数：约 2.3 KB
// V2.1.0 | 2026-12-26 恢复静态 import 装载：V2.0.0 的顶层 await 循环会让 DOMContentLoaded 提前触发，
//   主入口 748 注册的初始化监听落在事件之后永不执行（封面开始/双海克斯按钮全部失效）。
//   REGISTER_MODULES 保留为同一顺序的清单镜像，由 tools/8036 强制校验「静态 import 与清单一致 + 禁止顶层 await」。
// 注意：tests/health-rules/157 是有意的最小装配（只对账 registry handler 组），不走本入口，勿改。
import './307-elite-imperial.js';
import './308-elite-sixsects.js';
import './312-elite-sixsects-pangyuanqiao.js'; // 胖远桥·莽撞/正义国字脸/年轻气盛（2026-12-26 迁技能卡，自注册）
import './314-elite-sixsects-hetaichong.js';   // 何太冲·两仪双修/箭靶标记/红血（2026-12-26 迁技能卡，自注册）
import './315-elite-sixsects-tangwenliang.js'; // 唐文亮·七伤拳/回春术/冲刺/同归于尽（2026-12-27 迁技能卡，自注册）
import './317-elite-mingjiao.js';
import './331-custom-effects.js';
import './324-elite-mingjiao-brother-laststand.js';
import './333-elite-mingjiao-crazy.js';
import './334-common-absorb.js';
import './335-common-heal-ally.js';
import './337-elite-mingjiao-zhuangzheng.js';
import './338-elite-mingjiao-pengyingyu.js';
import './339-elite-mingjiao-zhangzhong.js';
import './340-common-mech-disciples.js';   // M97 机制弟子：拼命 / 防化
import './341-common-mech-kongzhi.js';     // 空智：武痴 / 偷学绝技
import './342-elite-sixsects-san-du.js';   // 第6关：少林三渡 / 炎魔狮王
import './344-common-mech-poison-monk.js'; // 空闻·业火轮回 / 班淑娴·妒心奇毒（M104 弱精英混入）
import './345-common-mech-ming-three.js';  // 范遥·毁容潜伏 / 冷谦·冷面寒铁 / 胡青牛·见死不救
import './346-elite-sixsects-kongxing.js';
import './347-elite-sixsects-m97.js';      // 空性·少林龙爪手（M100 六大派普通兵）
import './348-elite-sixsects-zongweixia.js'; // 宗维侠·起势（M100 崆峒具名精英）
import './302-elite-skills.js';            // 飞行·猎杀成长：模块顶层 registerRoundHook，必须由本入口装载一次
import './365-nine-yang-guard.js';         // 张无忌九阳援护：承伤代挡钩子（core/214 迁出）
import './373-energy-ult.js';              // 能量条 + 自动奥义（出手+10 / 受击随机 3~6 / 满 100 自动释放）
import './381-effect-blocks.js';           // 参数化效果积木实现集（core/248 registerEffectBlock 默认积木）

// 有序清单镜像（与上方静态 import 一一对应；8036 负责闭环校验，新增模块必须两处同步）
export const REGISTER_MODULES = [
    './307-elite-imperial.js',
    './308-elite-sixsects.js',
    './312-elite-sixsects-pangyuanqiao.js',
    './314-elite-sixsects-hetaichong.js',
    './315-elite-sixsects-tangwenliang.js',
    './317-elite-mingjiao.js',
    './331-custom-effects.js',
    './324-elite-mingjiao-brother-laststand.js',
    './333-elite-mingjiao-crazy.js',
    './334-common-absorb.js',
    './335-common-heal-ally.js',
    './337-elite-mingjiao-zhuangzheng.js',
    './338-elite-mingjiao-pengyingyu.js',
    './339-elite-mingjiao-zhangzhong.js',
    './340-common-mech-disciples.js',
    './341-common-mech-kongzhi.js',
    './342-elite-sixsects-san-du.js',
    './344-common-mech-poison-monk.js',
    './345-common-mech-ming-three.js',
    './346-elite-sixsects-kongxing.js',
    './347-elite-sixsects-m97.js',
    './348-elite-sixsects-zongweixia.js',
    './302-elite-skills.js',
    './365-nine-yang-guard.js',
    './373-energy-ult.js',
    './381-effect-blocks.js'
];

export const VER = 'modules/301-reg-mechanics.js V2.1.0';