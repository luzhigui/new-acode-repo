export const VER = 'tests/health-rules/9037-desc-truth-drift.js V1.2.0';
import { getSkillDesc, resolveDescValue, DESC_TRUTH, getGameData } from '../../core/201-config-5v5.js';
export function checkDescTruth() {
    const problems = [];
    for (const skillKey of Object.keys(DESC_TRUTH)) {
        const entry = DESC_TRUTH[skillKey];
        const character = entry.character;
        const desc = getSkillDesc(character, skillKey);
        if (!desc) { problems.push('取不到技能说明：' + character + '.' + skillKey + '（gameData 未加载或键名有误）'); continue; }
        for (const key of Object.keys(entry.fields)) {
            const truth = resolveDescValue(character, skillKey, key);
            if (truth === undefined) {
                problems.push('真值缺失：' + character + '.' + skillKey + '.{' + key + '}（mechanics 里查不到对应字段）');
                continue;
            }
            if (desc.indexOf(truth) === -1) {
                problems.push('说明与真值不符：' + character + '.' + skillKey + ' 说明里应含「' + truth
                    + '」（来自 mechanics），实为「' + desc + '」');
            }
        }
    }
    return problems;
}
const RESIDUAL_PLACEHOLDER = /\{[^}\s]*\}/;
const SMALL_PCT = /(?<![\d.])(\d*\.\d+)\s*%/g;
const SMALL_HP = /(?<![\d.])(\d*\.\d+)\s*(?:血|生命|生命值|上限)/g;
export function checkDescHygiene() {
    const problems = [];
    const gd = getGameData();
    if (!gd || !gd.characters) return ['取不到 gameData.characters（gameData 未加载，无法扫描技能说明）'];
    for (const characterName of Object.keys(gd.characters)) {
        const skills = gd.characters[characterName].skills || {};
        for (const skillKey of Object.keys(skills)) {
            const skill = skills[skillKey];
            if (!skill || !skill.desc) continue;
            const jealousLevels = skill.descJealous2 ? [0, 1, 2] : (skill.descJealous ? [0, 1] : [0]);
            for (const jealous of jealousLevels) {
                const text = getSkillDesc(characterName, skillKey, jealous);
                if (!text) continue;
                const tag = characterName + '.' + skillKey + (jealous === 2 ? '(嫉妒2档)' : (jealous ? '(强化档)' : ''));
                const rm = text.match(RESIDUAL_PLACEHOLDER);
                if (rm) problems.push('未替换占位符：' + tag + ' 残留 ' + rm[0]);
                SMALL_PCT.lastIndex = 0;
                let pm;
                while ((pm = SMALL_PCT.exec(text)) !== null) {
                    if (!(parseFloat(pm[1]) < 1)) continue;
                    problems.push('百分数未换算：' + tag + ' 出现 ' + pm[0].replace(/\s+/g, ''));
                }
                SMALL_HP.lastIndex = 0;
                let hm;
                while ((hm = SMALL_HP.exec(text)) !== null) {
                    if (!(parseFloat(hm[1]) < 1)) continue;
                    problems.push('血量比未换算：' + tag + ' 出现 ' + hm[0].replace(/\s+/g, '')
                        + '（<1 小数后直接跟血量词 ⇒ 疑漏 % 号 / 未进 PCT_PARAM_KEYS，应渲染为百分数）');
                }
            }
        }
    }
    return problems;
}
export const rule156 = {
    group: '数值回归',
    name: '技能说明数字==引擎真值(单源守卫)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        const problems = checkDescTruth().concat(checkDescHygiene());
        if (problems.length === 0) return { fail: false };
        return { fail: true, msg: '复发：技能说明数字与引擎真值不符：' + problems[0] };
    }
};
