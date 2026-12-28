export const VER = 'tests/health-rules/9046-miejue-redesign.js V1.1.0';
import { getSkillParams } from '../../core/201-config-5v5.js';
import { plain } from '../9003health-utils.js';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const rule112 = {
    group: '数值回归',
    name: '灭绝重设计行为数值(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        const counter = getSkillParams('灭绝师太', 'counterAttack');
        const third = getSkillParams('灭绝师太', 'thirdStrike');
        let triggered = false;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || f.factType !== FACT_TYPES.SUMMON_UNIT || !f.data) continue;
            if (f.data.byName !== '灭绝师太') continue;
            triggered = true;
            if (typeof f.data.pos !== 'number' || f.data.pos < 1 || f.data.pos > 9) {
                return { fail: true, msg: '灭绝召唤周芷若落点 pos=' + f.data.pos + '（合法 1~9）' };
            }
            if (f.data.summonName && !/周芷若/.test(f.data.summonName)) {
                return { fail: true, msg: '灭绝召唤对象异常: ' + f.data.summonName + '（预期周芷若）' };
            }
        }
        const texts = [];
        const collectText = (e) => {
            if (!e) return;
            if (typeof e.text === 'string' && e.text) texts.push(e.text);
            if (Array.isArray(e.entries)) e.entries.forEach(collectText);
        };
        (Array.isArray(log) ? log : []).forEach(collectText);
        const logText = texts.map(t => plain(t)).join('\n');
        if (counter && counter.dmgRatio != null) {
            const gr = /🗡 灭绝师太反击 .*（伤害×([0-9.]+)）/g;
            let gm;
            while ((gm = gr.exec(logText)) !== null) {
                triggered = true;
                const r = parseFloat(gm[1]);
                if (!(r >= 0) || Math.abs(r - counter.dmgRatio) > 1e-6) {
                    return { fail: true, msg: '灭绝反击系数渲染=' + r + ' 与配置 counterAttack.dmgRatio=' + counter.dmgRatio + ' 不符' };
                }
            }
        }
        if (third && third.leechRatio != null) {
            const gr = /🩸 灭绝三击：第 \d+ 次出手，回复 (\d+) 点(?:（治疗被削减）)?，生命 (\d+) → (\d+)/g;
            let gm;
            while ((gm = gr.exec(logText)) !== null) {
                triggered = true;
                const k = parseInt(gm[1], 10);
                const h1 = parseInt(gm[2], 10);
                const h2 = parseInt(gm[3], 10);
                if (!(k >= 0)) {
                    return { fail: true, msg: '灭绝三击回血量 K=' + k + ' 非负校验失败' };
                }
                if (Math.abs(h2 - (h1 + k)) > 1) {
                    return { fail: true, msg: '灭绝三击回复 ' + k + ' 与血线 ' + h1 + '→' + h2 + ' 不一致（回血没写进血量）' };
                }
            }
        }
        if (!triggered) return 'skip';
        return 'pass';
    }
};
