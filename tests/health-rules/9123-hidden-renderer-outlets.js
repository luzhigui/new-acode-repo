export const VER = 'tests/health-rules/9123-hidden-renderer-outlets.js V1.0.2';
import { FACT_SPECS } from '../../infra/107-fact-contract.js';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
function isHidden(type) {
    var spec = FACT_SPECS[type];
    if (!spec) return false;
    if (spec.renderFn === null) return true;
    return typeof spec.renderFn === 'string' && /Hidden$/.test(spec.renderFn);
}
var HIDDEN_OUTLETS = {
    [FACT_TYPES.UNIT_DEATH]: '阵亡行由击杀/攻击组结算行呈现（renderKillLineFact）',
    [FACT_TYPES.BAGUA_ARRAY]: '八卦阵数值由 translateBaguaArray 的舞台动作呈现',
    [FACT_TYPES.RAGE_ON_HIT]: '受击激怒只改状态，数值行由属性变更入口统一出',
    [FACT_TYPES.LION_INSPIRE]: '狮吼报幕由 LION_GROW/技能报幕行呈现',
    [FACT_TYPES.STAT_CHANGE_APPLY]: '属性 apply 只记账，屏上由属性变更行出',
    [FACT_TYPES.AURA_APPLY]: '血雾光环只记账，光环效果由格子/buff 摘要呈现',
    [FACT_TYPES.HOLY_FLAME_APPLY]: '圣火百分比 apply 只记账，屏上由 BUFF_SUMMARY 摘要出',
    [FACT_TYPES.SOUL_DRAIN_APPLY]: '摄魂 apply 只记账，屏上由 BUFF_SUMMARY 摘要出',
    [FACT_TYPES.LAST_STAND_APPLY]: '背水 apply 只记账，屏上由 BUFF_SUMMARY 摘要出',
    [FACT_TYPES.UNITY_APPLY]: '同心 apply 只记账，屏上由 BUFF_SUMMARY 摘要出',
    [FACT_TYPES.TW_DASH_APPLY]: '唐文亮冲刺 apply 只记账，屏上由冲刺报幕/攻击组出',
    [FACT_TYPES.XIAO_ZHAO_CARRY_APPLY]: '小昭搬运 apply 只记账，屏上由 CARRY_APPLY 行出',
    [FACT_TYPES.WEI_DODGE_LEECH]: '韦一笑闪避吸血记账，屏上由 HEAL 行出',
    [FACT_TYPES.ABSORB_SUMMARY]: '吸星汇总只记账，屏上由同批 SKILL_ANNOUNCE 吸星行出（规则 267 对账）',
    [FACT_TYPES.SUMMON_DEAD]: '召唤物阵亡只记账（V1.0.1 补登），屏上由死亡态/清尸计时呈现，战报行由攻击组结算行承担',
    [FACT_TYPES.DESPERATE_APPLY]: '拼命弟子 apply 只记账（V1.0.1 补登），屏上由属性变更行/buff 摘要出',
    [FACT_TYPES.SECT_BOND]: 'M97 同门同心只记账（V1.0.2 补登），屏上由 modules/347 SKILL_ANNOUNCE 同门同心行出',
    [FACT_TYPES.TAIJI_PUSH_COUNTER]: 'M97 太极推手反击只记账（V1.0.2 补登），屏上由 modules/347 反击报幕与攻击组结算行出',
    [FACT_TYPES.TAIJI_PUSH_HEAL]: 'M97 太极推手回气只记账（V1.0.2 补登），屏上由 modules/347 SKILL_ANNOUNCE 太极推手回气+飘字出',
    [FACT_TYPES.SHAOLIN_YIJIN_HEAL]: 'M97 易筋经回血只记账（V1.0.2 补登），屏上由 modules/347 SKILL_ANNOUNCE 易筋经洗髓+飘字出',
    [FACT_TYPES.SHAOLIN_YIJIN_HARDEN]: 'M97 易筋经淬体只记账（V1.0.2 补登），屏上由 modules/347 SKILL_ANNOUNCE 易筋经洗髓+飘字出'
};
export const rule272 = {
    group: '战报与渲染一致性',
    name: '隐藏渲染器出口逐类登记',
    test: function() {
        var missing = [];
        var seen = 0;
        for (var type in FACT_SPECS) {
            if (!Object.prototype.hasOwnProperty.call(FACT_SPECS, type)) continue;
            if (isHidden(type)) {
                seen++;
                if (!HIDDEN_OUTLETS[type]) missing.push(type);
            }
        }
        if (missing.length > 0) {
            return { fail: true, msg: '隐藏渲染器未登记屏上出口：' + missing.join(', ') + '（新增 renderFn:null 必须写清谁替它出画面）' };
        }
        var stale = [];
        for (var t2 in HIDDEN_OUTLETS) {
            if (!Object.prototype.hasOwnProperty.call(HIDDEN_OUTLETS, t2)) continue;
            if (!FACT_SPECS[t2] || !isHidden(t2)) stale.push(t2);
        }
        if (stale.length > 0) {
            return { fail: true, msg: '隐藏渲染器登记已陈旧：' + stale.join(', ') + ' 现在有可见渲染器，请从白名单移除' };
        }
        return { fail: false, msg: '隐藏渲染器出口登记完整：' + seen + ' 类' };
    }
};
