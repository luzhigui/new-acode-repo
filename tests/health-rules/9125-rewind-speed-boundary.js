export const VER = 'tests/health-rules/9125-rewind-speed-boundary.js V1.1.0';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startPlay, resumePlay, fastForward } from '../../tools/839-rewind/8002-rewind-core.js';
import { setSpeed, restoreSpeedFromScroll } from '../../ui/718-speed-controls.js';
import { locateExportDeclBlock } from '../_lib/js-lex-core.js';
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
export const rule274 = {
    group: '战报与渲染一致性',
    name: '倍速切换边界(进场快照/退出无条件还原)',
    test: function(ctx, log) {
        const f727 = locateExportSource('enterReview', ['tools']);
        const exitBlock = f727 ? locateExportDeclBlock(f727.raw, 'exitReview') : null;
        if (!f727 || !exitBlock) {
            return { fail: true, msg: '读不到 ui/727 源码：未按导出符号定位到 enterReview / exitReview' };
        }
        const file727 = f727.raw;
        const enter = f727.block;
        const exitS = exitBlock.text;
        if (!/speed:\s*GlobalStore\.get\('speed'\)/.test(enter)) {
            return { fail: true, msg: 'enterReview 未快照 speed：退出时无法还原用户进来前的倍速' };
        }
        const nSet = (file727.match(/GlobalStore\.set\('speed'/g) || []).length;
        if (nSet !== 1) {
            return { fail: true, msg: '727 对 speed 的写入应为 1 处（仅退出还原），实际 ' + nSet + ' 处 —— 回看动作会改倍速' };
        }
        if (!/GlobalStore\.set\('speed',\s*S\.snap\.speed\)/.test(exitS)) {
            return { fail: true, msg: 'exitReview 未按快照还原 speed' };
        }
        const iRestore = exitS.indexOf("GlobalStore.set('speed', S.snap.speed)");
        const iResume = exitS.indexOf('if (resume)');
        if (iResume >= 0 && iRestore > iResume) {
            return { fail: true, msg: 'exitReview 的 speed 还原写在 resume 分支之后：停泊态退出会漏还原倍速' };
        }
        const sSet = String(setSpeed);
        const sRestore = String(restoreSpeedFromScroll);
        if (!/setState\.speed\(/.test(sSet)) return { fail: true, msg: '718 setSpeed 未走 setState.speed：倍速值变了但按钮高亮不刷新' };
        if (!/setState\.speed\(/.test(sRestore)) return { fail: true, msg: '718 restoreSpeedFromScroll 未走 setState.speed' };
        if (/GlobalStore\.set\('speed'/.test(sSet) || /GlobalStore\.set\('speed'/.test(sRestore)) {
            return { fail: true, msg: "718 存在裸 GlobalStore.set('speed')：绕过了按钮高亮刷新" };
        }
        for (const [k, src] of [['startPlay', String(startPlay)], ['resumePlay', String(resumePlay)], ['fastForward', String(fastForward)]]) {
            if (/set\('speed'|setState\.speed\(/.test(src)) {
                return { fail: true, msg: k + ' 里出现倍速写入：回看期间会改战场倍速' };
            }
        }
        return { fail: false, msg: '倍速边界收口：进场快照 / 退出无条件还原 / 回看动作零写 / 718 统一走 setState.speed' };
    }
};
