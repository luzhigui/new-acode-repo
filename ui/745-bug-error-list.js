// ui/745-bug-error-list.js — Bug 面板错误记录行 + 全局错误/Promise/console 捕获挂载（从 ui/730 拆出）
// 预估字节数：约 4.9 KB（5000 字节）
export const VER = 'ui/745-bug-error-list.js V1.0.0';

export function createErrorList({ errorPanel, getBtnBar, bugRecords, fallbackCopy, nowIso, summarizeError, captureLogTail, formatArgs, LOG_TAIL_LIMIT }) {
    // ---------- 添加一行错误到面板 ----------
    function addLine(text, type) {
        const line = document.createElement('div');
        line.style.marginBottom = '4px';
        line.style.padding = '4px';
        line.style.borderRadius = '4px';
        line.style.position = 'relative';

        // 颜色和背景
        if (type === 'error') {
            line.style.color = '#f55';
            line.style.background = 'rgba(255,50,50,0.15)';
            line.style.borderLeft = '3px solid #f55';
        } else if (type === 'warn') {
            line.style.color = '#fa0';
            line.style.background = 'rgba(255,170,0,0.1)';
            line.style.borderLeft = '3px solid #fa0';
        } else {
            line.style.color = '#ccc';
            line.style.background = 'rgba(255,255,255,0.05)';
            line.style.borderLeft = '3px solid #888';
        }

        const pre = document.createElement('pre');
        pre.textContent = text;
        pre.style.margin = '0';
        pre.style.whiteSpace = 'pre-wrap';
        pre.style.wordBreak = 'break-all';
        pre.style.fontSize = '10px';
        line.appendChild(pre);

        // 单条复制按钮
        const copyBtn = document.createElement('button');
        copyBtn.textContent = '复制';
        copyBtn.style.cssText =
            'position:absolute;top:4px;right:4px;font-size:9px;padding:0 4px;' +
            'background:#333;color:#ccc;border:1px solid #555;border-radius:2px;cursor:pointer;';
        copyBtn.onclick = (e) => {
            e.stopPropagation();
            navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
        };
        line.appendChild(copyBtn);

        // logTail：报错当场的日志末尾快照（只在内存里，跟着这条错误走）。
        bugRecords.push({
            time: nowIso(), type: type || 'info', text,
            summary: summarizeError(text, type),
            logTail: captureLogTail(LOG_TAIL_LIMIT)
        });
        if (bugRecords.length > 200) bugRecords.shift();
        errorPanel.appendChild(line);
        errorPanel.style.display = 'block';
        const btnBar = getBtnBar();
        if (btnBar) btnBar.style.display = 'block';
        errorPanel.scrollTop = errorPanel.scrollHeight;
    }

    function installCaptureHooks() {
        // ---------- 全局错误 ----------
        window.addEventListener('error', function(e) {
            const loc = e.filename ? `${e.filename}:${e.lineno}` : '';
            const msg = e.error && e.error.stack
                ? loc + '\n' + e.error.stack
                : (e.message ? loc + ' ' + e.message : loc);
            addLine(msg, 'error');
        });
        // ---------- Promise 拒绝 ----------
        window.addEventListener('unhandledrejection', function(e) {
            const reason = e.reason;
            const msg = reason && reason.stack
                ? reason.stack
                : (reason ? (reason.message || JSON.stringify(reason)) : '未处理的 Promise 拒绝');
            addLine(msg, 'error');
        });
        // ---------- 增强 console.error ----------
        const origError = console.error;
        console.error = function(...args) {
            const msg = formatArgs(args);
            addLine(msg, 'error');
            origError.apply(console, args);
        };
        // ---------- 增强 console.warn ----------
        const origWarn = console.warn;
        console.warn = function(...args) {
            const msg = formatArgs(args);
            addLine(msg, 'warn');
            origWarn.apply(console, args);
        };
        // 注意：不拦截 console.log，保持原生性能
    }

    return { addLine, installCaptureHooks };
}