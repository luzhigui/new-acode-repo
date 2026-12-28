// modules/317-elite-mingjiao.js — 明教精英注册入口（barrel；组件实现在 27elite-mingjiao-*.js）
// 预估字节数：约 6.1 KB（6263 字节）
// V7.7.0 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V7.7.0，此前漏写日志行；本次仅补日志、逻辑零改）
// V7.6.0 | 2026-12-27 线A：雄鹰迁技能卡 eagle.zhenChi
export const VER = 'modules/317-elite-mingjiao.js V7.7.0';

import { registerBuffRoundTransformer, registerStateTransition, registerHolyFlameEnhancer } from '../core/208-registry-elite.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
import { isSisterHexEnhanced } from '../core/214-battle-shared.js';

import { BUFF_TYPES, CAMP_TYPES, MECHANIC_TYPES, STATE_TRANSITION_TYPES } from '../infra/106-battle-enums.js';
import './318-elite-mingjiao-eagle.js';
import './320-elite-mingjiao-zhangwuji.js';
import './321-elite-mingjiao-weiyixiao.js';
import { createXiaoZhaoSisterComponent } from './322-elite-mingjiao-xiaozhao-sister.js';
import { createXiaoZhaoBrotherComponent } from './323-elite-mingjiao-xiaozhao-brother.js';
// 杨逍 / 殷天正 2026-12-25 迁成技能卡（327 / 328 自注册，core/247 安装器接管），不再走 registerElite
import './327-elite-mingjiao-yangxiao.js';
import './328-elite-mingjiao-yintianzheng.js';
import './326-elite-mingjiao-xiexun.js';
import './319-elite-mingjiao-hanlisa.js';
import { bagTrapHandler } from './325-elite-mingjiao-shuobude.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { requireSkillParams } from './305-elite-helpers.js';
import { isControlled } from '../core/218-state-keys.js';

// ========== 精英组件集中注册（core/208 注册表；逐字搬自原文件末尾，顺序严格保持） ==========
// 雄鹰 2026-12-27 迁成技能卡 eagle.zhenChi（modules/318 自注册，core/247 安装器接管）
// 张无忌 2026-12-27 挂技能卡 zhangWuJi.legacyWrap（modules/320 自注册）
// 韦一笑 2026-12-27 迁成技能卡 weiYiXiao.qingYiFuWang（modules/321 自注册）
// 金毛狮王谢逊 2026-12-26 迁成技能卡 xieXun.shiHou（modules/326 自注册，core/247 安装器接管）
// 杨逍（弹指神通/先机/左使令牌）与殷天正（鹰爪功反击三段）2026-12-25 迁成技能卡（core/247）
// 寒离飒（明教·战士·弱精英 M107，与韦一笑同池）：九阳/寒冰神掌/蓄力
// 寒离飒 2026-12-27 挂技能卡 hanLiSa.legacyWrap（modules/319 自注册）

// 说不得·布袋：普通兵数据驱动机制（MECHANIC_TYPES.BAG_TRAP），注册进 core/219 注册表
registerMechanicHandler(MECHANIC_TYPES.BAG_TRAP, bagTrapHandler);

// 杨逍·选敌：2026-11-20 上移到 core/207 的分层策略（①未行动且点穴/截脉不在冷却 ②已行动但冷却中 ③飞行通用），
//   原 pool-filter 只保留「未行动且未被控」一档，会把 ② 直接筛没，已删除。

// ——V7.5.13 回合钩子注册（core/210 特判收口）：小昭的知识搬回小昭家 ——
// 回合组件：姊/妹工厂产的是带相位方法的组件（onFirstAllyTurn/executeAttach/executeFly…），
// 主循环工厂循环按此标记保留实例调度（原 core/11 小昭特判分支的泛化）
registerAbilityCard({
    id: 'xiaoZhao.butterflySpider',
    owner: '小昭',
    label: '小昭·蝶蛛双形',
    roundComponents: [
        { factoryName: '小昭·姊', camp: CAMP_TYPES.ALLY, factory: createXiaoZhaoSisterComponent },
        { factoryName: '小昭·妹', camp: CAMP_TYPES.ALLY, factory: createXiaoZhaoBrotherComponent }
    ]
});

// 圣火令增强判定（数值加成消费，applyHolyFlameBonus 第三参）：姊在场即增强——
//   原 core/11 hasSisterForHolyFlame 变量的泛化，与下行行列重画同一语义
registerHolyFlameEnhancer(A => isSisterHexEnhanced(A));

// 圣火令增强：姊在场时每回合重画覆盖行列（原 core/11 hexEnhance 内联版逐字迁移；
// 同位置同条件画 rng，序不变——140 基线二分保障）
registerBuffRoundTransformer(BUFF_TYPES.HOLY_FLAME, (buff, rng, A, B) => {
    if (!(buff.target === CAMP_TYPES.ALLY || !buff.target)) return buff;
    const hasSisterForHolyFlame = isSisterHexEnhanced(A);
    const hexEnhanceParams = requireSkillParams('小昭', 'hexEnhance');
    const holyFlameEnhance = hasSisterForHolyFlame ? hexEnhanceParams.holyFlame : null;
    if (hasSisterForHolyFlame && !holyFlameEnhance) throw new Error('002-hex-enhance.json 缺 sister.holyFlame');
    const holyColCount = holyFlameEnhance ? holyFlameEnhance.atkCols : 1;
    const holyRowCount = holyFlameEnhance ? holyFlameEnhance.defRows : 2;
    const cols = [];
    while (cols.length < holyColCount) { const c = rng.nextInt(1, 3); if (!cols.includes(c)) cols.push(c); }
    cols.sort((a, b) => a - b);
    const rows = [];
    while (rows.length < holyRowCount) { const r = rng.nextInt(1, 3); if (!rows.includes(r)) rows.push(r); }
    rows.sort((a, b) => a - b);
    return { ...buff, cols, rows };
});

// 状态迁移声明的通用分发（原 core/11 的 sisterComp/brotherComp if-else 链；
// dispatch 闭包适配各方法签名，deferred=攒到下回合/回合末）
registerStateTransition(STATE_TRANSITION_TYPES.BUTTERFLY_ATTACH, { deferred: false, dispatch(comps, decl, A, B, log) { for (const c of comps) if (typeof c.executeAttach === 'function') { c.executeAttach(A, log); return; } } });
registerStateTransition(STATE_TRANSITION_TYPES.BUTTERFLY_RETURN, { deferred: true, dispatch(comps, decl, A, B, log) { for (const c of comps) if (typeof c.executeReturn === 'function') { c.executeReturn(decl.sister, A, log); return; } } });
registerStateTransition(STATE_TRANSITION_TYPES.SPIDER_FLY, { deferred: false, dispatch(comps, decl, A, B, log) { for (const c of comps) if (typeof c.executeFly === 'function') { c.executeFly(decl.unit, decl.incomingDmg, A, log); return; } } });
registerStateTransition(STATE_TRANSITION_TYPES.SPIDER_DESCEND, { deferred: true, dispatch(comps, decl, A, B, log) { for (const c of comps) if (typeof c.executeDescend === 'function') { c.executeDescend(decl.unit, A, B, log); return; } } });