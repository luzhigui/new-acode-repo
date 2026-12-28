export const VER = 'tests/health-rules/9153-damage-rounding-granularity.js V1.0.0';
import { collectNodes, plain } from '../9003health-utils.js';
const PATTERNS = [
    /造成\s*(-?\d+(?:\.\d+)?)\s*(?:点)?伤害/g,
    /伤害被护盾全部抵挡（(\d+(?:\.\d+)?)\s*点）/g,
    /护盾抵挡\s*(\d+(?:\.\d+)?)\s*点/g,
    /(?:溅射|波及)[^0-9]{0,60}?(?:各)?-(\d+(?:\.\d+)?)/g,
    /融会贯通额外\s*[+\-＋－]?\s*(\d+(?:\.\d+)?)/g,
    /反弹\s*(\d+(?:\.\d+)?)\s*点/g,
    /受到\s*(\d+(?:\.\d+)?)\s*点反伤/g
];
export const rule306 = {
    group: '伤害数值与取整',
    name: '伤害数字取整颗粒度统一(回归)',
    test: function (ctx, log) {
        const nodes = collectNodes(log);
        if (nodes.length === 0) return 'skip';
        let saw = 0;
        const fails = [];
        const seen = new Set();
        for (const n of nodes) {
            const text = plain(n && n.text);
            if (!text || !/伤害|溅射|波及|反伤|融会贯通/.test(text)) continue;
            for (const re of PATTERNS) {
                re.lastIndex = 0;
                let m;
                while ((m = re.exec(text)) !== null) {
                    const raw = m[1];
                    const v = Math.abs(Number(raw));
                    saw++;
                    const key = raw + '@' + (m.index || 0);
                    if (seen.has(key)) continue;
                    seen.add(key);
                    if (/\.\d{2,}/.test(raw)) {
                        fails.push(`伤害数字「${raw}」带两位以上小数（未经 fmtNum 洗尾）`);
                        continue;
                    }
                    if (raw.indexOf('.') !== -1 && v >= 10) {
                        fails.push(`伤害数字「${raw}」≥10 仍带小数（fmtNum 应取整）`);
                        continue;
                    }
                    if (Math.abs(v) < 10 && raw.split('.')[1] && raw.split('.')[1].length > 1) {
                        fails.push(`伤害数字「${raw}」<10 小数位超过 1（fmtNum 口径一位）`);
                    }
                }
            }
        }
        if (saw === 0) return 'skip';
        if (fails.length) return { fail: true, msg: fails.slice(0, 4).join('；') };
        return 'pass';
    }
};
