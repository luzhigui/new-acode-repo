// render/420-actions-defs.js — 舞台动作演出定义聚合入口（演出域）
// 预估字节数：约 2.0 KB（2050 字节）
// V1.8.0 | 2026-12-24 STAGE_ACTION_DEFS 按动作族拆至 render/423~427，本文件只做聚合 + holdMs 注入
export const VER = 'render/420-actions-defs.js V1.8.0';

import { STAGE_ACTION_TYPES } from '../infra/106-battle-enums.js';
import { COMBAT_ACTION_DEFS } from './423-actions-combat.js';
import { POSITION_ACTION_DEFS } from './424-actions-position.js';
import { STATUS_ACTION_DEFS } from './425-actions-status.js';
import { SPECIAL_ACTION_DEFS } from './426-actions-special.js';
import { TAIL_ACTION_DEFS } from './427-actions-tail.js';

// 舞台动作唯一调度表；新增 stageAction 只需在对应动作族分片登记 + 31 翻译器产出
export const STAGE_ACTION_DEFS = {
    ...COMBAT_ACTION_DEFS,
    ...POSITION_ACTION_DEFS,
    ...STATUS_ACTION_DEFS,
    ...SPECIAL_ACTION_DEFS,
    ...TAIL_ACTION_DEFS
};

// ── 步末等待时长（老板 2026-12-02：动画没播完，不许下一个攻击组上来）──
//   只登记「fx 发完信号就返回、不自己 await」的长动作；普攻/闪避/横幅/换位/击退/重型 cue
//   已经在各自的 fx 里 await 播完，不在这里重复，避免叠加拖慢。
const STAGE_HOLD_MS = {
    [STAGE_ACTION_TYPES.HANLISA_BURST]: 1200,
    [STAGE_ACTION_TYPES.TRANSFORM]: 800,
    [STAGE_ACTION_TYPES.SUMMON]: 600,
    [STAGE_ACTION_TYPES.DESTROY]: 600,
    [STAGE_ACTION_TYPES.POS_SWAP]: 600,
    [STAGE_ACTION_TYPES.MIND_SWAP]: 600,
    [STAGE_ACTION_TYPES.JAVELIN_MOVE]: 600,
    [STAGE_ACTION_TYPES.SPLASH]: 500,
    [STAGE_ACTION_TYPES.SPIDER_STRIKE]: 500,
    [STAGE_ACTION_TYPES.HP_PCT_DANMAKU]: 700,
    [STAGE_ACTION_TYPES.EXECUTE]: 600,
    [STAGE_ACTION_TYPES.DEATH]: 400,
    [STAGE_ACTION_TYPES.IMMUNE]: 400,
    [STAGE_ACTION_TYPES.BURN_FIELD]: 1450,
    [STAGE_ACTION_TYPES.FAN_YAO_REVEAL]: 900,
    [STAGE_ACTION_TYPES.XIE_XUN_BETRAY]: 1650
};
for (const [kind, ms] of Object.entries(STAGE_HOLD_MS)) {
    if (STAGE_ACTION_DEFS[kind]) STAGE_ACTION_DEFS[kind].holdMs = ms;
}

