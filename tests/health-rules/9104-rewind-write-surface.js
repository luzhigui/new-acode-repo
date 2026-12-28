export const VER = 'tests/health-rules/9104-rewind-write-surface.js V1.1.0';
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
function count(s, re) { return (s.match(re) || []).length; }
export const rule253 = {
    group: '战报与渲染一致性',
    name: '回放写入面唯一入口(进场清空/退出按引用还原)',
    test: function(ctx, log) {
        const f727 = locateExportSource('enterReview', ['tools']);
        const f504 = locateExportSource('playStepInterleaved', SCAN_DIRS);
        const exitBlock = f727 ? locateExportDeclBlock(f727.raw, 'exitReview') : null;
        if (!f727 || !f504 || !exitBlock) {
            return { fail: true, msg: '读不到 ui/727 或 player/504 源码：未按导出符号定位到 enterReview / exitReview / playStepInterleaved' };
        }
        const src727 = f727.raw;
        const src504 = f504.raw;
        const SET_LOG = /GlobalStore\.set\('battleLog'/g;
        const SET_FACTS = /GlobalStore\.set\('battleFacts'/g;
        const nLog = count(src727, SET_LOG);
        const nFacts = count(src727, SET_FACTS);
        if (nLog !== 2 || nFacts !== 2) {
            return { fail: true, msg: '727 账本写入面应为 2+2（进场清空/退出还原），实际 battleLog=' + nLog + ' battleFacts=' + nFacts + ' —— 回看路径上多出/少了换账本入口' };
        }
        const enter = f727.block;
        const exitS = exitBlock.text;
        const others = {
            startPlay: String(startPlay), resumePlay: String(resumePlay), pausePlay: String(pausePlay),
            prevStep: String(prevStep), nextStep: String(nextStep),
            prevCue: String(prevCue), nextCue: String(nextCue), fastForward: String(fastForward)
        };
        const enterWrites = count(enter, SET_LOG) + count(enter, SET_FACTS);
        const exitWrites = count(exitS, SET_LOG) + count(exitS, SET_FACTS);
        if (enterWrites !== 2 || exitWrites !== 2) {
            return { fail: true, msg: '写入面位置不对：enterReview 内 ' + enterWrites + ' 处、exitReview 内 ' + exitWrites + ' 处（各应为 2）' };
        }
        for (const k of Object.keys(others)) {
            if (SET_LOG.test(others[k])) { SET_LOG.lastIndex = 0; return { fail: true, msg: k + ' 里出现 GlobalStore.set(\'battleLog\')：回看动作会改写真实账本' }; }
            SET_LOG.lastIndex = 0;
            if (SET_FACTS.test(others[k])) { SET_FACTS.lastIndex = 0; return { fail: true, msg: k + ' 里出现 GlobalStore.set(\'battleFacts\')：回看动作会改写真实事实账本' }; }
            SET_FACTS.lastIndex = 0;
        }
        const iClear = enter.indexOf("GlobalStore.set('battleFacts', [])");
        const iPaint = enter.indexOf('paintAt(');
        if (iClear < 0 || iPaint < 0 || iClear > iPaint) {
            return { fail: true, msg: 'enterReview 未在 paintAt 之前换临时空数组：首屏会拿真实账本画日志' };
        }
        if (!/GlobalStore\.set\('battleLog',\s*S\.snap\.battleLog\)/.test(exitS)) {
            return { fail: true, msg: 'exitReview 还原 battleLog 不是快照引用（S.snap.battleLog）—— 拷贝副本会让真账本轮为死对象' };
        }
        if (!/GlobalStore\.set\('battleFacts',\s*S\.snap\.battleFacts\)/.test(exitS)) {
            return { fail: true, msg: 'exitReview 还原 battleFacts 不是快照引用（S.snap.battleFacts）' };
        }
        if (/GlobalStore\.set\('battleLog'/.test(src504) || /GlobalStore\.set\('battleFacts'/.test(src504)) {
            return { fail: true, msg: '504 播放层直接 set 账本：回看/真播切换时账本会被播放层接管' };
        }
        if (!/const\s+_battleLog\s*=\s*GlobalStore\.get\('battleLog'\)/.test(src504) || !/_battleLog\.push\(/.test(src504)) {
            return { fail: true, msg: '504 的日志 push 通道缺失或未从当前账本取引用（零写入锚点丢失）' };
        }
        if (!/const\s+_bf\s*=\s*GlobalStore\.get\('battleFacts'\)/.test(src504) || !/_bf\.push\(/.test(src504)) {
            return { fail: true, msg: '504 的事实 push 通道缺失或未从当前账本取引用（零写入锚点丢失）' };
        }
        return { fail: false, msg: '写入面收口：727 仅进场/退出各 2 处，504 只 push 当前账本引用' };
    }
};
