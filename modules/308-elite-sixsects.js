// modules/308-elite-sixsects.js — 六大派精英注册入口（组件实现拆在 26elite-sixsects-*.js）
export const VER = 'modules/308-elite-sixsects.js V6.27.0';
import { registerElite, registerLinkPartners } from '../core/208-registry-elite.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { MECHANIC_TYPES } from '../infra/106-battle-enums.js';
import { createSongQingshuComponent, chainClawHandler, kuLianHandler, xinHunHandler, xingFenHandler } from './310-elite-sixsects-songqingshu.js';
import { createZhouZhiruoComponent } from './309-elite-sixsects-zhouzhiruo.js';
import { createZhangSanfengComponent } from './311-elite-sixsects-zhangsanfeng.js';
import { createPangYuanQiaoComponent } from './312-elite-sixsects-pangyuanqiao.js';
import { createMieJueShiTaiComponent, followAttackHandler } from './313-elite-sixsects-miejueshitai.js';
import { createHeTaichongComponent } from './314-elite-sixsects-hetaichong.js';
// 空见（少林·防战·弱精英 m104）：金刚不坏护罩 / 逗你玩升级 —— 2026-12-25 迁成技能卡（316 自注册），不再走 registerElite
import './316-elite-sixsects-kongjian.js';
// 唐文亮（崆峒·战士·精英 m107）：七伤拳自损增伤 / 同归于尽反噬
import { createTangWenLiangComponent } from './315-elite-sixsects-tangwenliang.js';
import { createZongWeiXiaComponent } from './348-elite-sixsects-zongweixia.js';
// 少林圆真（少林 m100，职业每局随机摇）：现原形 → 变成成昆本人（名字/职业/面板/M 值全换），完整继承混元霹雳劲+幻影伪装+坚盾增幅（2026-12-06 老板拍板，旧「坚盾不继承」作废）
import { yuanzhenRevealHandler } from './336-elite-sixsects-yuanzhen.js';

// ========== 机制 handler 集中注册（core/219 注册表；handler 对象实现分别在各角色文件） ==========
registerMechanicHandler(MECHANIC_TYPES.CHAIN_CLAW, chainClawHandler);
registerMechanicHandler(MECHANIC_TYPES.KU_LIAN, kuLianHandler);
registerMechanicHandler(MECHANIC_TYPES.XIN_HUN, xinHunHandler);
registerMechanicHandler(MECHANIC_TYPES.XING_FEN, xingFenHandler);
// core/15 迁移：跟随攻击（灭绝师太）改走注册表
registerMechanicHandler(MECHANIC_TYPES.FOLLOW_ATTACK, followAttackHandler);
registerMechanicHandler(MECHANIC_TYPES.YUANZHEN_REVEAL, yuanzhenRevealHandler);

// ========== 精英组件集中注册（core/208 注册表） ==========
registerElite('宋青书', createSongQingshuComponent);
registerElite('周芷若', createZhouZhiruoComponent);
// 搭档连线注册（core/210 特判收口）：白骨爪连锁配对知识住在英雄家
registerLinkPartners('宋青书', '周芷若');
registerElite('张三丰', createZhangSanfengComponent);
registerElite('胖远桥', createPangYuanQiaoComponent);
registerElite('灭绝师太', createMieJueShiTaiComponent);
registerElite('何太冲', createHeTaichongComponent);
// 空见 2026-12-25 迁成技能卡 kongJian.jinGangBuHuai（modules/316 自注册，core/247 安装器接管）
// 唐文亮（崆峒·战士·精英 m107）
registerElite('唐文亮', createTangWenLiangComponent);
registerElite('宗维侠', createZongWeiXiaComponent);
