import { runStaticScan, SCAN_FILES } from './9004static-scan.js';
export const VER = 'tests/9180static-entry.js V1.1.0';
const STATIC_TITLE = '⚡ 快速静态体检（不跑游戏）';
export function renderStaticReport(result, title, reportArea) {
    if (!reportArea) return;
    reportArea.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'report-group';
    head.style.color = '#2196f3';
    head.textContent = title + ' — ' + result.files + '个文件 ' + result.elapsedMs + 'ms';
    reportArea.appendChild(head);
    const slots = result.slots ? Object.values(result.slots) : [];
    let total = 0;
    for (const slot of slots) {
        const issues = (slot && slot.issues) || [];
        total += issues.length;
        const g = document.createElement('div');
        g.className = 'report-group';
        g.textContent = '▪ ' + (slot.name || '未命名槽位') + '（' + issues.length + '）';
        reportArea.appendChild(g);
        if (!issues.length) {
            const pass = document.createElement('div');
            pass.className = 'report-line report-pass';
            pass.textContent = '✅ 通过';
            reportArea.appendChild(pass);
        } else {
            for (const msg of issues) {
                const line = document.createElement('div');
                line.className = 'report-line report-fail';
                line.textContent = '❌ ' + msg;
                reportArea.appendChild(line);
            }
        }
    }
    const back = document.getElementById('btnBackToGame');
    if (back) back.style.display = 'inline-block';
    reportArea.scrollTop = 0;
    return total;
}
export async function runQuickStatic(opts = {}) {
    const doc = globalThis.document;
    const reportArea = opts.reportArea || (doc && doc.getElementById('reportArea'));
    const statusLine = opts.statusLine || (doc && doc.getElementById('statusLine'));
    const gameArea = opts.gameArea || (doc && doc.getElementById('gameArea'));
    const backBtn = opts.backBtn || (doc && doc.getElementById('btnBackToGame'));
    const totalFiles = Array.isArray(SCAN_FILES) ? SCAN_FILES.length : 0;
    const overlay = doc && doc.getElementById('healthModeOverlay');
    if (overlay) overlay.style.display = 'none';
    if (reportArea) {
        reportArea.classList.add('active');
        reportArea.innerHTML = '<div class="report-group" style="color:#2196f3;">'
            + STATIC_TITLE + ' 扫描中…（待扫 ' + totalFiles + ' 个文件）</div>';
        reportArea.scrollTop = 0;
    }
    if (gameArea) gameArea.classList.remove('active');
    if (backBtn) backBtn.style.display = 'inline-block';
    const say = (text) => { if (statusLine) statusLine.textContent = text; };
    say('静态体检扫描中…（0s / 共 ' + totalFiles + ' 个文件）');
    let waited = 0;
    const tickMs = opts.tickMs || 2000;
    const timer = setInterval(() => {
        waited += tickMs / 1000;
        say('静态体检扫描中…（已等 ' + Math.round(waited) + 's / 共 ' + totalFiles + ' 个文件）');
    }, tickMs);
    try {
        const result = await runStaticScan();
        const total = renderStaticReport(result, STATIC_TITLE, reportArea) || 0;
        if (total > 0) say('静态体检完成 ❌ 发现 ' + total + ' 条问题（' + result.files + '个文件 ' + result.elapsedMs + 'ms）');
        else say('静态体检完成 ✅ ' + result.files + '个文件 ' + result.elapsedMs + 'ms');
        return result;
    } catch (e) {
        const msg = String((e && e.message) || e);
        const hint = /Failed to fetch|NetworkError|TypeError/i.test(msg)
            ? '（若用 file:// 直接打开页面，浏览器会禁用 fetch；请改成本地服务器或在线链接）'
            : '';
        if (reportArea) {
            reportArea.innerHTML = '<div class="report-group report-fail">静态体检异常：' + msg + hint + '</div>';
        }
        say('静态体检失败：' + msg);
        return { error: msg };
    } finally {
        clearInterval(timer);
    }
}
