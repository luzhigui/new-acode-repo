export const VER = 'tests/health-rules/9124-rewind-progress-boundary.js V1.1.0';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enterReview, exitReview, startPlay, resumePlay, pausePlay, prevStep, nextStep, prevCue, nextCue, fastForward } from '../../tools/839-rewind/8002-rewind-core.js';
import { locateExportDeclBlock } from '../_lib/js-lex-core.js';
import { SCAN_DIRS } from '../_lib/health-scan-dirs.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
function walkJs(dir, out = []) {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, ent.name);
        if (ent.isDirectory()) walkJs(abs, out);
        else if (ent.isFile() && ent.name.endsWith('.js')) out.push(abs);
    }
    return out;
}
function locateExportSource(symbol, dirs) {
    for (const dir of dirs) {
        const absDir = path.join(ROOT, dir);
        if (!existsSync(absDir)) continue;
        for (const abs of walkJs(absDir)) {
            const raw = readFileSync(abs, 'utf8');
            const block = locateExportDeclBlock(raw, symbol);
            if (block) return { raw, block: block.text, abs };
        }
    }
    return null;
}
export const rule273 = {
    group: '战报与渲染一致性',
    name: '进度跳转边界(步拨/段拨/快进不越界)',
    test: function(ctx, log) {
        let file = '';
        try {
            const f = locateExportSource('enterReview', ['tools']) || locateExportSource('enterReview', SCAN_DIRS);
            file = f ? f.raw : '';
        } catch (e) { file = ''; }
        if (!file) return { fail: true, msg: '读不到倒针核心源码：未按导出符号 enterReview 定位到文件' };
        const srcs = {
            enterReview: String(enterReview), exitReview: String(exitReview), startPlay: String(startPlay),
            resumePlay: String(resumePlay), pausePlay: String(pausePlay),
            prevStep: String(prevStep), nextStep: String(nextStep),
            prevCue: String(prevCue), nextCue: String(nextCue), fastForward: String(fastForward)
        };
        for (const k of ['exitReview', 'startPlay', 'resumePlay', 'pausePlay', 'prevStep', 'nextStep', 'prevCue', 'nextCue', 'fastForward']) {
            if (!/!S\.active/.test(srcs[k])) return { fail: true, msg: k + ' 缺 S.active 守卫：未进回看时点击会改状态' };
        }
        if (!/Math\.max\(0,\s*S\.stepIdx - 1\)/.test(srcs.prevStep)) return { fail: true, msg: 'prevStep 未夹 0：第 0 步点「上一步」会读 S.steps[-1]' };
        if (!/Math\.min\(S\.steps\.length - 1,\s*S\.stepIdx \+ 1\)/.test(srcs.nextStep)) return { fail: true, msg: 'nextStep 未夹末步：末步点「下一步」会读 S.steps[length]' };
        if (!/S\.cueIdx > 0/.test(srcs.prevCue) || !/S\.stepIdx > 0/.test(srcs.prevCue)) {
            return { fail: true, msg: 'prevCue 两端分支不全：段 0 必须回退到上一步末段，且第 0 步不再回绕（否则负索引）' };
        }
        if (!/S\.cueIdx < n - 1/.test(srcs.nextCue) || !/S\.stepIdx < S\.steps\.length - 1/.test(srcs.nextCue)) {
            return { fail: true, msg: 'nextCue 两端分支不全：末段必须前进到下一步第 0 段，末步不再前进' };
        }
        if (!/Math\.min\(cueIdx,\s*cues\.length - 1\)/.test(file) || !/if\s*\(upto < -1\)\s*upto = -1/.test(file)) {
            return { fail: true, msg: 'paintAt 缺 cueIdx 双向夹取（上界 cues.length-1 / 下界 -1 基底态）' };
        }
        if (!/function paintAt\(stepIdx, cueIdx, opts = \{\}\) \{[\s\S]{0,120}if\s*\(!step\)\s*return;/m.test(file)) {
            return { fail: true, msg: 'paintAt 缺 step 缺失即返回：越界步号会连锁 TypeError' };
        }
        if (!/Math\.max\(0,\s*Math\.min\(cueIdx,\s*cues\.length - 1\)\)/.test(file)) {
            return { fail: true, msg: 'scrubToCue 缺 cueIdx 夹取：段拨可能读到 cues[-1]' };
        }
        if (!/async function scrubToCue\(stepIdx, cueIdx\) \{[\s\S]{0,160}if\s*\(!step\)\s*return;/m.test(file)) {
            return { fail: true, msg: 'scrubToCue 缺 step 缺失即返回' };
        }
        if (!/const last = S\.steps\.length - 1/.test(srcs.fastForward)) return { fail: true, msg: 'fastForward 未以末步为上界' };
        if (!/const stride = Math\.max\(1,\s*Math\.ceil\(span \/ 60\)\)/.test(srcs.fastForward)) return { fail: true, msg: 'fastForward stride 未夹 ≥1：span 为 0 时步长 0 会死循环' };
        if (!/for \(let i = from; i <= last; i \+= stride\)/.test(srcs.fastForward)) return { fail: true, msg: 'fastForward 循环上界不闭合（i <= last）' };
        if (!/const from = S\.stepIdx/.test(srcs.fastForward)) return { fail: true, msg: 'fastForward 未从当前步起算' };
        if (!/steps\.length === 0/.test(srcs.enterReview) || !/!c\.store/.test(srcs.enterReview)) {
            return { fail: true, msg: 'enterReview 缺「未开局 / 零步」保护：会进入无内容回看' };
        }
        return { fail: false, msg: '进度跳转边界 8 项齐备（守卫/步拨/段拨/paintAt/scrub/快进/零步保护）' };
    }
};
