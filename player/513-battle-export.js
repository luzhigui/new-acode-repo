// player/513-battle-export.js — 战报录制 / 净化 / 增量瘦身 / 导出
// 预估字节数：约 14.6 KB（14900 字节）
// V1.7.1 | 2026-12-28 录制 meta 增加 lineup 开局阵容快照（供复制日志头部使用）
// V1.7.0 | 2026-12-25 战报编解码纯函数拆至 player/514-battle-report-codec.js
export const VER = 'player/513-battle-export.js V1.7.1';
console.log('[战报] 模块已加载:', VER);   // 版本指纹：调试时第一眼认出版本（缓存问题一眼定案）

// 抽签契约版本（单一真源在 modules/330-battle-init.js）
import { RNG_CONTRACT_VERSION } from '../modules/330-battle-init.js';

// ---- 收集（player/503 在开战时 startRecording、每步 feed、收尾 finish）----

let _recording = null;
let _lastReport = null;   // finishBattleRecording 封卷后留档，战报弹窗按钮从这里取

/** 开战时调用：开一条录制。重复调用会重置（新一局覆盖旧局）。 */
export function startBattleRecording(meta) {
    _recording = {
        meta: {
            startedAt: new Date().toISOString(),
            stage: (meta && meta.stage) || null,
            mode: (meta && meta.mode) || 'single',   // single | pvp-host | pvp-guest
            seed: (meta && meta.seed) != null ? meta.seed : null,
            // 本局抽签契约版本：回放/跑批据此判断战报与当前抽签规则是否同源（联机从机与房主已在入口校验一致）
            rngContractVersion: (meta && meta.rngContractVersion) || RNG_CONTRACT_VERSION,
            // 开局阵容快照（复制日志头部「初始阵容」用；老战报无此字段时导出层回退实时单位）
            lineup: (meta && Array.isArray(meta.lineup)) ? meta.lineup : null
        },
        steps: []
    };
}

/** 战报调试只读出口：本局已录制的完整步（未瘦身，未开局返回空数组）。 */
export function getLiveRecordedSteps() {
    return _recording ? _recording.steps : [];
}

/** 每一步喂进来（与联机 sendStep 同源：同一 step 对象，净化后再存）。 */
export function feedBattleStep(step, activeBuffs) {
    if (!_recording) return;
    _recording.steps.push(plainStep(step, activeBuffs));
}

/** 实际起播的语音台词写入当前战报步：voiceLines=[{name,kind,text,at,uid?,camp?,pos?}]，只进战报不进 fact 日志。 */
export function recordVoiceLine(entry) {
    if (!_recording || _recording.steps.length === 0) return;
    if (!entry || !entry.text) return;
    const step = _recording.steps[_recording.steps.length - 1];
    if (!Array.isArray(step.voiceLines)) step.voiceLines = [];
    const rec = {
        name: entry.name || '',
        kind: entry.kind || '',
        text: entry.text,
        at: entry.at || Date.now()
    };
    if (entry.uid != null) rec.uid = entry.uid;
    if (entry.camp != null) rec.camp = entry.camp;
    if (entry.pos != null) rec.pos = entry.pos;
    step.voiceLines.push(rec);
}

/** 收尾：封卷并留档。没开过录制返回旧档；winner 为空按「平局」记。 */
export function finishBattleRecording(winner) {
    if (!_recording) return _lastReport;
    const totalRounds = _recording.meta.rounds || countRounds(_recording.steps);
    _lastReport = {
        format: 'ming-battle-replay',
        version: 1,
        meta: { ..._recording.meta, endedAt: new Date().toISOString(), winner: winner || '平局', rounds: totalRounds },
        steps: _recording.steps
    };
    applyDelta(_lastReport);   // 瘦身：没变的单位只存首份，体积砍 70%+
    _recording = null;
    return _lastReport;
}

/** 战报弹窗取本局战报（GAMEOVER 后有值；新一局开打会先返回旧档，收尾时被覆盖）。 */
export function getBattleRecording() {
    return _lastReport;
}

/** 取当前战报录制 meta：战斗进行中取正在录的那一局，结束后取上一份定稿。 */
export function getBattleRecordingMeta() {
    if (_recording) return _recording.meta;
    return _lastReport ? _lastReport.meta : null;
}

import { countRounds, plainStep, applyDelta, makeFileName, rehydrateReport, migrateReport, CURRENT_REPORT_VERSION } from './514-battle-report-codec.js';
export { rehydrateReport, migrateReport, CURRENT_REPORT_VERSION } from './514-battle-report-codec.js';

/**
 * 导出战报文件。返回 'fs'|'shared'|'download'|'clipboard'|'manual'|'cancel'|'empty'|null。
 * v1.1 教训：dataURL 大文件在安卓常静默失败、剪贴板在 APK WebView 不存在——所以分享排在下载前、手动复制垫底。
 */
export async function exportBattleReport(report) {
    if (!report || !report.steps || report.steps.length === 0) return 'empty';
    let text;
    try {
        text = JSON.stringify(report);
    } catch (e) {
        console.error('[战报] JSON 序列化失败:', e);
        return null;
    }
    const name = makeFileName(report);

    // 手机端跳过原生 API（极易被系统拦截或谎报 AbortError），改在点击同步栈里直接原生下载
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    if (isMobile) {
        // 手机端直接在点击事件同步触发下载，绝不卡手势，也绝不弹卡死的文本框
        try {
            const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
            const href = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = href;
            a.download = name;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(href), 10000);
            return 'download';
        } catch (e) {
            console.error('[战报] 手机原生下载失败，走手动弹窗');
        }
    }

    // ① File System Access API（桌面 Chrome / 安卓新 Chrome；手机端已在上方直接跳过）
    // v1.1.3：AbortError 不再终止——安卓 Chrome 也带 showSaveFilePicker（此前误判手机没有），
    //   且部分机型弹窗不显示秒抛 AbortError（与 canShare 同款谎报）。用户取消和环境谎报浏览器层无法分辨，
    //   统一降级到下载层；真想取消的用户在系统下载框里再取消一次。这是「已取消」病历的第一站，最后一块病灶。
    if (typeof window !== 'undefined' && window.showSaveFilePicker) {
        try {
            const handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: '战报文件', accept: { 'application/json': ['.json'] } }] });
            const w = await handle.createWritable();
            await w.write(text);
            await w.close();
            return 'fs';
        } catch (e) {
            // 用户主动取消（AbortError）：picker 根本没选路径，降级到后续层没有意义，直接收口
            if (e && e.name === 'AbortError') return 'cancel';
            // picker 已弹出、handle 已拿到、只是写流被拒（权限/上下文/扩展）：真错误，不再降级 ——
            //   用户刚在系统框里选完路径，再弹第二个下载框必然困惑（「为啥出俩」）
            console.error('[战报] 写入被拒（非取消），检查浏览器权限/扩展/是否在 iframe 内:', e);
            return null;
        }
    }

    // ② 系统分享（手机浏览器）：弹原生面板，可直接「保存到文件」或发微信
    // v1.1.2：AbortError 不再终止——部分 WebView canShare 谎报 true，
    //   share 面板根本没弹就秒抛 AbortError（被误读成「用户取消」＝点击没反应的真相）。
    //   现在取消/失败一律降级到下载层；只有下载层结果才算数（真取消的用户在系统下载框里再取消一次即可）。
    try {
        const file = new File([text], name, { type: 'application/json' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('share-timeout')), 5000));
            await Promise.race([navigator.share({ files: [file], title: name }), timeout]);
            return 'shared';
        }
    } catch (e) {
        // 不区分 AbortError：真取消还是假取消在浏览器层无法分辨，统一降级（见上注）
        console.error('[战报] 分享层未成（用户取消或环境谎报支持），降级到下载层:', e && e.message ? e.message : e);
    }

    // ③ 手机端绝境：异步后的 a.click() 会被拦截，改由弹窗让用户主动点击（真实手势）
    try {
        showManualCopyDialog(text, name);
        return 'manual';
    } catch (e) {
        console.error('[战报] 手动弹窗失败:', e);
    }

    // ④ 剪贴板（APK WebView 里 navigator.clipboard 常不存在，必须先判存在）
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return 'clipboard';
        } catch (e) {
            console.error('[战报] 剪贴板失败，降级:', e);
        }
    }

    // ⑤ 手动复制弹窗：永远可用的兜底
    try {
        showManualCopyDialog(text, name);
        return 'manual';
    } catch (e) {
        console.error('[战报] 手动复制弹窗失败:', e);
    }
    return null;
}

/** 兜底弹窗：大文本框 + 全选复制按钮。所有现代路径全挂时它还能用。 */
function showManualCopyDialog(text, name) {
    const old = document.getElementById('battleExportManualOverlay');
    if (old) old.remove();
    const overlay = document.createElement('div');
    overlay.id = 'battleExportManualOverlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:99999;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding-bottom:env(safe-area-inset-bottom,0px);';
    const box = document.createElement('div');
    box.style.cssText = 'background:#1a1a2e;border:2px solid #ffd700;border-radius:12px;padding:16px;width:min(560px,92vw);max-height:80vh;max-height:80dvh;display:flex;flex-direction:column;gap:10px;box-sizing:border-box;';
    const title = document.createElement('div');
    title.textContent = '📌 自动保存都失败了，请手动复制（' + name + '）';
    title.style.cssText = 'color:#ffd700;font-weight:bold;font-size:14px;';
    const ta = document.createElement('textarea');
    // 防卡死：如果是超大文本，不要塞进框里让浏览器渲染
    ta.value = text.length > 300000 ? '【战报过大，请直接点击下方下载按钮保存】' : text;
    ta.readOnly = true;
    ta.style.cssText = 'width:100%;height:100px;box-sizing:border-box;background:#111;color:#ccc;border:1px solid #444;border-radius:8px;font-size:10px;font-family:monospace;';
    ta.onclick = () => ta.select();
    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;';

    // 真正安全的下载链接：用户主动点击，手机绝对不会拦截
    // blob URL 不 revoke：用户可能在弹窗停留几分钟后才点下载，提前回收会让链接失效
    const dlBtn = document.createElement('a');
    dlBtn.textContent = '💾 点击下载文件';
    dlBtn.style.cssText = 'background:#1565c0;color:#fff;padding:8px 16px;border-radius:6px;cursor:pointer;font-weight:bold;text-decoration:none;display:flex;align-items:center;';
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    dlBtn.href = URL.createObjectURL(blob);
    dlBtn.download = name;

    const copyBtn = document.createElement('button');
    copyBtn.textContent = '📋 全选复制';
    copyBtn.style.cssText = 'background:#4caf50;color:#fff;border:none;padding:8px 16px;border-radius:6px;cursor:pointer;font-weight:bold;';
    copyBtn.onclick = async () => {
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { }
        if (!ok && navigator.clipboard && navigator.clipboard.writeText) {
            try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { }
        }
        copyBtn.textContent = ok ? '✅ 已复制' : '请长按文本手动复制';
    };
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '关闭';
    closeBtn.style.cssText = 'background:#666;color:#fff;border:none;padding:8px 16px;border-radius:6px;cursor:pointer;';
    closeBtn.onclick = () => overlay.remove();

    btnRow.appendChild(dlBtn); btnRow.appendChild(copyBtn); btnRow.appendChild(closeBtn);
    box.appendChild(title); box.appendChild(ta); box.appendChild(btnRow);
    overlay.appendChild(box);
    overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
    document.body.appendChild(overlay);
}

// ---- 战报弹窗按钮挂载（ui/705 调用）----

/**
 * 在战报弹窗按钮区加「保存录像」按钮。
 * reportProvider：点按时现取战报对象。按钮话术分结果，失败去控制台看 [战报] 前缀日志。
 */
export function attachSaveBattleReportButton(btnDiv, reportProvider) {
    if (!btnDiv) return;
    const btn = document.createElement('button');
    btn.textContent = '🎬 保存录像';
    btn.style.cssText = 'background:#6a1b9a;color:#fff;border:none;padding:8px 16px;border-radius:4px;cursor:pointer;font-weight:bold;';
    const reset = (msg, ms) => { btn.disabled = false; btn.textContent = msg; if (ms) setTimeout(() => { btn.textContent = '🎬 保存录像'; }, ms); };
    btn.onclick = async () => {
        try {
            const report = typeof reportProvider === 'function' ? reportProvider() : reportProvider;
            if (!report) return reset('⚠️ 本局无战报', 2000);
            btn.disabled = true;
            btn.textContent = '⏳ 保存中…';
            const way = await exportBattleReport(report);
            if (way === 'fs' || way === 'download') reset('✅ 已保存', 3000);
            else if (way === 'shared') reset('✅ 已分享/保存', 3000);
            else if (way === 'clipboard') reset('📋 已复制，粘贴给好友', 4000);
            else if (way === 'manual') reset('📋 已弹出手动复制', 4000);
            else if (way === 'cancel') reset('已取消', 1500);   // v1.1.1：取消也要可见，别让用户以为没点上
            else if (way === 'empty') reset('⚠️ 战报是空的', 2500);
            else reset('❌ 保存失败(详情看控制台)', 4000);
        } catch (e) {
            console.error('[战报] 保存按钮异常:', e);
            reset('❌ 保存失败(详情看控制台)', 4000);
        }
    };
    btnDiv.appendChild(btn);
    return btn;
}
