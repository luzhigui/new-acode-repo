// core/232-unit-kind.js — 单位形态标记统一访问层（拒马/幼狮/小昭·妹），兼容旧序列化字段
// 预估字节数：约 2.9 KB（2953 字节）
// V1.2.0 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V1.2.0，此前漏写日志行；本次仅补日志、逻辑零改）
// V1.1.0 | 2026-12-24 收编 isSisterHexEnhanced（原 core/214 的姐强化判定，源码未变）
// V1.0.0 | 2026-12-24 形态判定收口到 helper；isHorse/isLionCub/isXiaoZhaoBrother 旧字段保持可枚举写入，golden 快照不变
export const VER = 'core/232-unit-kind.js V1.2.0';
import { ROLE_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';

export const UNIT_KINDS = Object.freeze({
    NORMAL: 'normal',
    HORSE: 'horse',
    LION_CUB: 'lionCub',
    XIAO_ZHAO_BROTHER: 'xiaoZhaoBrother'
});

// 快照兼容：读取与写入都落回旧布尔字段，不新增 state key，不改变翻译层输出
export function getUnitKind(unit) {
    if (!unit) return UNIT_KINDS.NORMAL;
    if (unit.isHorse) return UNIT_KINDS.HORSE;
    if (unit.isLionCub) return UNIT_KINDS.LION_CUB;
    if (unit.isXiaoZhaoBrother) return UNIT_KINDS.XIAO_ZHAO_BROTHER;
    return UNIT_KINDS.NORMAL;
}
export function isHorseUnit(unit) { return !!(unit && unit.isHorse); }
export function isLionCubUnit(unit) { return !!(unit && unit.isLionCub); }
export function isXiaoZhaoBrotherUnit(unit) { return !!(unit && unit.isXiaoZhaoBrother); }
export function isSummonUnit(unit) { return !!(unit && unit.isSummon); }
export function markSummon(unit, on = true) { if (unit) unit.isSummon = on !== false; return unit; }
export function setUnitKind(unit, kind) {
    if (!unit) return unit;
    unit.isHorse = kind === UNIT_KINDS.HORSE;
    unit.isLionCub = kind === UNIT_KINDS.LION_CUB;
    unit.isXiaoZhaoBrother = kind === UNIT_KINDS.XIAO_ZHAO_BROTHER;
    return unit;
}

// 「姐姐强化」判定统一入口（2026-12-04）：
//   语义 = 这支队伍当前享有小昭·姊级强化。两种来源：
//     ① 队伍里有存活的小昭·姊；
//     ② 队伍里有存活的小昭·妹，且该队的 _activeBuffs 里有姊影（她自己靠 buff 到期/阵亡自动失效）。
//   ablation 放在入口内部：任何消费点走它即自动继承降级语义。
//   必须按队伍判定，不能全局判断，否则跨阵营串味。
//   注意：team 必须是 A/B 原数组（带 _activeBuffs）；filter 副本在妹妹分支会恒 false。
export function isSisterHexEnhanced(team) {
    if (globalThis.MING_ABLATION?.noSisterHex) return false;
    if (!Array.isArray(team)) return false;
    if (team.some(u => u && u.alive && u.role === ROLE_TYPES.BUTTERFLY)) return true;
    if (!team.some(u => u && u.alive && isXiaoZhaoBrotherUnit(u))) return false;
    return (/** @type {any} */ (team)._activeBuffs || []).some(b => b && b.key === BUFF_TYPES.SISTER_SHADOW);
}
