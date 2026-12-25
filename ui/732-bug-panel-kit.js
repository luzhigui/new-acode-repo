// ui/732-bug-panel-kit.js — Bug 面板通用 UI 零件（复制/下载/轻提示/弹层/标题/按钮，从 ui/730 拆出）
// 预估字节数：约 5.7 KB（5842 字节）
// V1.0.0 | 2026-12-25 从 ui/730-error-capture.js 拆出无业务状态的 DOM 与剪贴板工具，供报错面板/未来对话框复用
// V1.0.1 | 2026-12-25 导出 fallbackCopy（730 的复制按钮与 745 的报错列表仍按旧同文件作用域裸引用）
export const VER = 'ui/732-bug-panel-kit.js V1.0.1';

export function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    fallbackCopy(text);
    return Promise.resolve();
}
export function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
}
// 复制→成功提示→剪贴板不可用降级下载：单条复制与一键复制全部共用这一套
export function copyOrDownload(text, okMsg, fileName) {
    return copyText(text)
        .then(() => showToast(okMsg))
        .catch(() => {
            downloadText(text, fileName);
            showToast('剪贴板不可用，已下载 .txt');
        });
}

export function downloadText(text, name) {
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10000);
}

// ---------- 轻提示 ----------
export function showToast(msg) {
    let el = document.getElementById('dshBugToast');
    if (!el) {
        el = document.createElement('div');
        el.id = 'dshBugToast';
        el.style.cssText =
            'position:fixed;left:50%;bottom:14vh;transform:translateX(-50%);z-index:100080;' +
            'background:rgba(30,20,10,.95);border:1px solid #ffd700;border-radius:10px;' +
            'color:#ffd700;font-size:13px;padding:8px 14px;max-width:80vw;text-align:center;' +
            'display:none;box-shadow:0 4px 16px rgba(0,0,0,.5);';
        document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.display = 'block';
    try {
        if (window.__dshBugToastTimer) clearTimeout(window.__dshBugToastTimer);
        window.__dshBugToastTimer = setTimeout(() => { el.style.display = 'none'; }, 2000);
    } catch (e) {}
}

export function makeOverlay(id) {
    const overlay = document.createElement('div');
    overlay.id = id;
    overlay.className = 'modal-overlay';
    overlay.style.cssText =
        'position:fixed;top:0;left:0;width:100%;height:100%;box-sizing:border-box;' +
        'display:flex;justify-content:center;align-items:flex-start;' +
        'background:rgba(0,0,0,.72);padding:6vh 8px 12px;z-index:100060;';
    const box = document.createElement('div');
    box.style.cssText =
        'background:#1d140c;border:2px solid #ffd700;border-radius:14px;color:#f2e6c9;' +
        'width:min(94vw,430px);max-height:84vh;overflow-y:auto;-webkit-overflow-scrolling:touch;' +
        'padding:14px;box-sizing:border-box;text-align:left;font-size:14px;line-height:1.5;' +
        'box-shadow:0 8px 28px rgba(0,0,0,.7);position:relative;';
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    document.body.classList.add('dsh-bug-open');
    // 手机软键盘弹出时 layout viewport 不变、只有 visualViewport 变矮：
    //   不跟着收缩，底部「保存」就被键盘盖住，必须先下滑才能点到。
    const vv = window.visualViewport;
    if (vv) {
        const sync = () => {
            const shrunk = vv.height < window.innerHeight - 120;
            overlay.style.height = vv.height + 'px';
            overlay.style.top = vv.offsetTop + 'px';
            overlay.style.paddingTop = shrunk ? '8px' : '6vh';
            box.style.maxHeight = Math.max(220, vv.height - (shrunk ? 20 : 40)) + 'px';
        };
        vv.addEventListener('resize', sync);
        vv.addEventListener('scroll', sync);
        overlay.__vvCleanup = () => {
            vv.removeEventListener('resize', sync);
            vv.removeEventListener('scroll', sync);
        };
        sync();
    }
    return { overlay, box };
}
export function makeTitle(box, text, onClose) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;';
    const h = document.createElement('div');
    h.textContent = text;
    h.style.cssText = 'font-size:16px;font-weight:bold;color:#ffd700;';
    const close = document.createElement('button');
    close.textContent = '✕';
    close.title = '关闭';
    close.style.cssText =
        'width:36px;height:36px;border-radius:50%;border:1px solid #7a5c2e;' +
        'background:#2a1d10;color:#d8c08a;font-size:16px;line-height:1;cursor:pointer;';
    close.onclick = onClose;
    row.appendChild(h); row.appendChild(close);
    box.appendChild(row);
}
export function makeBtn(text, primary) {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText =
        'min-height:38px;padding:7px 12px;border-radius:9px;font-size:13px;font-weight:bold;' +
        'cursor:pointer;' + (primary
            ? 'background:linear-gradient(135deg,#ffd700,#e3a21a);color:#3a2508;border:1px solid #ffd700;'
            : 'background:#2a1d10;color:#e8d9b5;border:1px solid #7a5c2e;');
    return b;
}
export function makeSmallBtn(text) {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText =
        'padding:2px 8px;border-radius:6px;font-size:11px;cursor:pointer;' +
        'background:#2a1d10;color:#cbb98f;border:1px solid #5a4630;';
    return b;
}
