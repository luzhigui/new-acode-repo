// modules/301-reg-mechanics.js — 机制模块统一装配入口
// 预估字节数：约 1.7 KB
// 注意：tests/health-rules/157 是有意的最小装配（只对账 registry handler 组），不走本入口，勿改。
import './307-elite-imperial.js';
import './308-elite-sixsects.js';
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
import './345-common-mech-ming-three.js'; // 范遥·毁容潜伏 / 冷谦·冷面寒铁 / 胡青牛·见死不救
import './346-elite-sixsects-kongxing.js';
import './347-elite-sixsects-m97.js'; // 空性·少林龙爪手（M100 六大派普通兵）
import './348-elite-sixsects-zongweixia.js'; // 宗维侠·起势（M100 崆峒具名精英）
import './302-elite-skills.js';   // 飞行·猎杀成长：模块顶层 registerRoundHook，必须由本入口装载一次
import './365-nine-yang-guard.js'; // 张无忌九阳援护：承伤代挡钩子（core/214 迁出）
import './373-energy-ult.js'; // 能量条 + 自动奥义（出手+10 / 受击随机 3~6 / 满 100 自动释放）
export const VER = 'modules/301-reg-mechanics.js V1.2.1';
