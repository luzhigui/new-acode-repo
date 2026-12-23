// modules/303-error-capture.js — 全局报错捕获挂载与 Bug 面板 UI（切片/数据逻辑已拆到 modules/361）
// 预估字节数：约 52 KB
// V6.7.0 | 2026-12-23 补规范 export const VER 版本头；数据/切片/报告逻辑拆到 modules/361-error-capture-data.js
export const VER = 'modules/303-error-capture.js V6.7.0';

import { GlobalStore } from '../infra/104-global-store.js';
import {
    bugRecords, REPORT_MAX_CHARS, MAX_SAVED, MAX_DETAIL_CHARS, LOG_CTX_BEFORE, LOG_CTX_AFTER, LOG_TAIL_LIMIT,
    nowIso, safeJson, fmtTime, fmtClock, summarizeError, loadSaved, persistSaved, captureLogTail,
    buildLogContext, enforceSliceBudget, collectBugContext, buildBugReport, formatArgs
} from './361-error-capture-data.js';

(function initErrorCapture() {
    function writeSaved(arr) {
        return persistSaved(arr, () => showToast('本地存储写入失败（空间可能已满）'));
    }
    // ---------- 创建面板（index.html <head> 内联段可能已因早期加载错误建过同名 panel：
    //            有则复用，避免双 id / 两条线写进两个面板）----------
    const errorPanel = document.getElementById('errorCapturePanel') || (() => {
        const p = document.createElement('div');
        p.id = 'errorCapturePanel';
        p.style.cssText =
            'position:fixed;bottom:0;left:0;right:0;max-height:25vh;overflow-y:auto;' +
            'background:rgba(20,0,0,0.92);color:#f88;font-size:10px;z-index:99999;' +
            'padding:4px 8px;font-family:monospace;display:none;';
        document.body.appendChild(p);
        return p;
    })();

    // ---------- 日志行点选：用户手指指定锚点（不靠猜） ----------
    // 点选态只加「可点光标 + 选中高亮」：行高／行距／字体与常态逐像素一致，不撑高。
    const LOG_PICK_CLASS = 'dsh-log-pick';
    let pickedLogEl = null;                     // 当前高亮的日志行 DOM；null = 未点选
    let anchorPickedHook = null;                // 面板开着时的回调：日志里点中一行 → 填锚点并弹回面板
    (function injectLogPickStyle() {
        if (document.getElementById('dshBugAnchorStyle')) return;
        const st = document.createElement('style');
        st.id = 'dshBugAnchorStyle';
        st.textContent =
            /* 只改光标与颜色，不碰 min-height / padding / line-height */
            'body.dsh-log-pick #log > div{cursor:pointer;}' +
            /* 高亮：金色左边条 + 背景，只作用在被点中的那一行（box-shadow 不占布局） */
            'body.dsh-log-pick #log > div.dsh-log-anchor{background:rgba(255,215,0,.22)!important;box-shadow:inset 3px 0 0 #ffd700;}' +
            'body.dsh-log-pick #log > div.dsh-log-anchor,body.dsh-log-pick #log > div.dsh-log-anchor *{color:#ffe9a8!important;}';
        document.head.appendChild(st);
    })();
    function setLogPickMode(on) {
        // 只切点选态的样式作用域；锚点数据保留（退出点选态只是不显示高亮，保存时仍以它为准）
        document.body.classList.toggle(LOG_PICK_CLASS, !!on);
    }
    function clearLogAnchor() {
        if (pickedLogEl) pickedLogEl.classList.remove('dsh-log-anchor');
        pickedLogEl = null;
    }
    function logLineEls() {
        const logEl = document.getElementById('log');
        if (!logEl) return { logEl: null, kids: [] };
        return { logEl: logEl, kids: Array.from(logEl.children).filter(el => String(el.textContent || '').trim()) };
    }
    function getLogAnchorInfo() {
        if (!pickedLogEl || !pickedLogEl.isConnected) return null;
        const { logEl, kids } = logLineEls();
        if (!logEl || pickedLogEl.parentElement !== logEl) return null;
        const i = kids.indexOf(pickedLogEl);
        if (i < 0) return null;
        return { el: pickedLogEl, lineNo: i + 1, index: i, total: kids.length };
    }
    function readDomAnchor() {
        const info = getLogAnchorInfo();
        if (!info) return null;
        const { kids } = logLineEls();
        const start = Math.max(0, info.index - LOG_CTX_BEFORE);
        const end = Math.min(kids.length - 1, info.index + LOG_CTX_AFTER);
        const lines = [];
        const nos = [];
        for (let k = start; k <= end; k++) {
            lines.push(String(kids[k].textContent || '').replace(/\s+/g, ' ').trim());
            nos.push(k);                        // 0 基，展示时 +1 = 日志区第 N 行
        }
        return { total: kids.length, from: start, anchor: info.index - start, nos: nos, lines: lines };
    }
    function setLogAnchor(el) {
        if (pickedLogEl === el) {               // 再点同一行 = 取消锚点
            clearLogAnchor();
            showToast('已取消锚点（记录时回到自动推测）');
            return;
        }
        clearLogAnchor();
        pickedLogEl = el;
        el.classList.add('dsh-log-anchor');
        const info = getLogAnchorInfo();
        showToast('已选锚点：日志第 ' + (info ? info.lineNo : '?') + ' 行（记 Bug 时以此行为中心）');
        if (anchorPickedHook) { try { anchorPickedHook(); } catch (e) { /* 面板已关则忽略 */ } }
    }
    // 捕获阶段拦点击：只有点选态（记 Bug 面板开着）才接管日志区点击；链接/按钮等交互元素不抢
    document.addEventListener('click', (e) => {
        if (!document.body.classList.contains(LOG_PICK_CLASS)) return;
        const logEl = document.getElementById('log');
        if (!logEl || !logEl.contains(e.target)) return;
        if (e.target.closest && e.target.closest('a,button,input,textarea,select')) return;
        let line = e.target;
        while (line && line.parentElement !== logEl) line = line.parentElement;
        if (!line || line === logEl) return;
        if (!String(line.textContent || '').trim()) return;
        if (e.stopPropagation) e.stopPropagation();
        setLogAnchor(line);
    }, true);

    function copyText(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
        }
        fallbackCopy(text);
        return Promise.resolve();
    }
    function fallbackCopy(text) {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
    }
    // 复制→成功提示→剪贴板不可用降级下载：单条复制与一键复制全部共用这一套
    function copyOrDownload(text, okMsg, fileName) {
        return copyText(text)
            .then(() => showToast(okMsg))
            .catch(() => {
                downloadText(text, fileName);
                showToast('剪贴板不可用，已下载 .txt');
            });
    }

    function downloadText(text, name) {
        const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
        const href = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = href; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 10000);
    }

    // ---------- 轻提示 ----------
    function showToast(msg) {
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

    // ---------- 弹层壳（复用 index.html 的 .modal-overlay 皮肤）----------
    function closePanels() {
        anchorPickedHook = null;
        setLogPickMode(false);                  // 关面板即退出点选态（点选态不是 overlay，是 body class）：日志行样式立刻还原
        clearLogAnchor();                       // 面板关了，锚点数据一并清掉（下次重来）
        // 两个 overlay：记录面板 / 已记录列表；点选态在上两行已单独收
        ['bugRecorderOverlay', 'bugListOverlay'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                try { if (el.__vvCleanup) el.__vvCleanup(); } catch (e) {}
                el.remove();
            }
        });
        document.body.classList.remove('dsh-bug-open');
        // 关面板 = 退出「在日志区翻找」的状态：日志滚回底部、0.5 倍速自动还原。
        //   否则点完锚点/保存后，日志还停在半路，必须手动点右下角下拉箭头才能恢复速度。
        try { const fn = GlobalStore.getUIHandler('scrollLogToBottom'); if (fn) fn(); } catch (e) {}
    }
    function makeOverlay(id) {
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
    function makeTitle(box, text) {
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
        close.onclick = closePanels;
        row.appendChild(h); row.appendChild(close);
        box.appendChild(row);
    }
    function makeBtn(text, primary) {
        const b = document.createElement('button');
        b.textContent = text;
        b.style.cssText =
            'min-height:38px;padding:7px 12px;border-radius:9px;font-size:13px;font-weight:bold;' +
            'cursor:pointer;' + (primary
                ? 'background:linear-gradient(135deg,#ffd700,#e3a21a);color:#3a2508;border:1px solid #ffd700;'
                : 'background:#2a1d10;color:#e8d9b5;border:1px solid #7a5c2e;');
        return b;
    }
    function makeSmallBtn(text) {
        const b = document.createElement('button');
        b.textContent = text;
        b.style.cssText =
            'padding:2px 8px;border-radius:6px;font-size:11px;cursor:pointer;' +
            'background:#2a1d10;color:#cbb98f;border:1px solid #5a4630;';
        return b;
    }

    // ---------- 记录面板：挑错误 + 写备注 + 保存 ----------
    function openRecorder() {
        closePanels();
        const { overlay, box } = makeOverlay('bugRecorderOverlay');
        makeTitle(box, '🐞 记录 Bug');
        const titleRow = box.firstElementChild;      // 收缩成顶部一条时只留标题行

        const candidates = bugRecords.filter(r => r.type === 'error' || r.type === 'warn');
        const chips = new Map();       // uid -> { btn, name }

        // 小标题 + 全选/全不选
        const sec = document.createElement('div');
        sec.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;';
        const secTitle = document.createElement('div');
        secTitle.textContent = '本次会话错误/告警（' + candidates.length + '）';
        secTitle.style.cssText = 'font-size:12px;color:#cbb98f;';
        const tools = document.createElement('div');
        const allBtn = makeSmallBtn('全选');
        const noneBtn = makeSmallBtn('全不选');
        tools.appendChild(allBtn); tools.appendChild(noneBtn);
        sec.appendChild(secTitle); sec.appendChild(tools);
        box.appendChild(sec);

        const listBox = document.createElement('div');
        listBox.style.cssText =
            'max-height:32vh;overflow-y:auto;-webkit-overflow-scrolling:touch;' +
            'border:1px solid #5a4630;border-radius:8px;background:#140f09;margin-bottom:10px;';
        box.appendChild(listBox);

        const picks = [];
        if (!candidates.length) {
            const empty = document.createElement('div');
            empty.textContent = '本次会话没有错误/告警，直接在下面写问题描述即可。';
            empty.style.cssText = 'padding:12px;font-size:12px;color:#9a8a6a;text-align:center;';
            listBox.appendChild(empty);
        } else {
            const defaultFrom = Math.max(0, candidates.length - 3);   // 默认勾最近 3 条
            candidates.forEach((rec, idx) => {
                const row = document.createElement('label');
                row.style.cssText =
                    'display:flex;align-items:flex-start;gap:9px;padding:9px 10px;cursor:pointer;' +
                    'border-bottom:1px solid #2a1f12;font-size:13px;';
                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.checked = idx >= defaultFrom;
                cb.style.cssText = 'width:18px;height:18px;margin-top:2px;flex:0 0 auto;accent-color:#ffd700;';
                const textWrap = document.createElement('div');
                textWrap.style.cssText = 'flex:1;min-width:0;';
                const sum = document.createElement('div');
                sum.textContent = (rec.type === 'warn' ? '⚠️ ' : '❌ ') + rec.summary;
                sum.style.cssText = 'word-break:break-word;color:' + (rec.type === 'warn' ? '#e8c26a' : '#ff9a8a') + ';';
                const tm = document.createElement('div');
                tm.textContent = fmtClock(rec.time);
                tm.style.cssText = 'font-size:10px;color:#7f735e;margin-top:2px;';
                textWrap.appendChild(sum); textWrap.appendChild(tm);
                row.appendChild(cb); row.appendChild(textWrap);
                listBox.appendChild(row);
                picks.push({ rec, input: cb });
            });
        }
        allBtn.onclick = () => picks.forEach(p => { p.input.checked = true; });
        noneBtn.onclick = () => picks.forEach(p => { p.input.checked = false; });

        // 补充描述（2026-11-19 老板拍板）：单框拆成三个带常驻小标题的框——输入后提示不会消失，照着填。
        const NOTE_FIELDS = [
            { key: '应该', label: '① 本来应该怎样', ph: '例：这个技能应该打敌方，不该打自己人' },
            { key: '步骤', label: '② 怎么复现', ph: '例：第7回合 · 暂停后点圣火令 · 拖到寒离飒 · 全自动模式' },
            { key: '实际', label: '③ 实际看到什么', ph: '例：寒离飒掉了 19 血，日志显示「受到 19 点伤害」' }
        ];
        const noteInputs = [];
        for (const f of NOTE_FIELDS) {
            const lb = document.createElement('div');
            lb.textContent = f.label;
            lb.style.cssText = 'font-size:12px;color:#cbb98f;margin:6px 0 4px;';
            box.appendChild(lb);
            const ta = document.createElement('textarea');
            ta.placeholder = f.ph;
            ta.style.cssText =
                'width:100%;height:34px;box-sizing:border-box;resize:none;' +
                'background:#0e0a06;border:1px solid #5a4630;color:#f2e6c9;border-radius:8px;' +
                'padding:7px 8px;font-size:14px;line-height:1.4;margin-bottom:2px;';
            // 随内容自动长高（手机没有 resize 把手）；超过屏幕 30% 转内部滚动
            const grow = () => {
                ta.style.height = 'auto';
                const cap = Math.round(window.innerHeight * 0.3);
                const h = Math.min(ta.scrollHeight + 2, cap);
                ta.style.height = h + 'px';
                ta.style.overflowY = ta.scrollHeight + 2 > h ? 'auto' : 'hidden';
            };
            ta.addEventListener('input', grow);
            box.appendChild(ta);
            noteInputs.push({ key: f.key, el: ta });
        }
        // 三段合并成一条备注（空段跳过），存取格式与旧版一致：仍是纯字符串
        const noteValue = () => noteInputs
            .map(x => ({ key: x.key, v: x.el.value.trim() }))
            .filter(x => x.v)
            .map(x => `【${x.key}】${x.v}`)
            .join('\n');
        const focusNote = () => {
            const first = noteInputs.find(x => !x.el.value.trim()) || noteInputs[0];
            try { first.el.focus(); } catch (e) { /* noop */ }
        };
        const gap = document.createElement('div');
        gap.style.cssText = 'height:8px;';
        box.appendChild(gap);

        // ---------- 锚点状态：日志区点过哪一行（点选在 #log 上完成，这里只显示/清除） ----------
        const anchorSec = document.createElement('div');
        anchorSec.style.cssText =
            'display:flex;align-items:center;justify-content:space-between;gap:8px;margin:-2px 0 10px;' +
            'padding:7px 9px;border:1px solid #5a4630;border-radius:8px;background:#140f09;';
        const anchorTip = document.createElement('div');
        anchorTip.style.cssText = 'font-size:11px;color:#cbb98f;flex:1;min-width:0;word-break:break-word;';
        const anchorClear = makeSmallBtn('清除锚点');
        anchorClear.onclick = (e) => { e.stopPropagation(); clearLogAnchor(); updateAnchorTip(); };
        // 一键收缩：面板整体贴到屏幕最顶部、缩成一条（标题 + 返回编辑 + 锚点提示），
        //   战斗区和日志区整块露出来可点可滚；再点一次恢复原位原高度。
        const pickModeBtn = makeSmallBtn('📌 去日志里点选锚点');
        pickModeBtn.style.flexShrink = '0';
        let mini = false;
        function setMini(on) {
            mini = !!on;
            if (mini) {
                // 除标题行与锚点栏外的内容先收起来，面板只剩一条
                for (const ch of box.children) {
                    if (ch === titleRow || ch === anchorSec) continue;
                    ch.dataset.dshMiniDisplay = ch.style.display;
                    ch.style.display = 'none';
                }
                overlay.style.top = '0';
                overlay.style.bottom = 'auto';
                overlay.style.height = 'auto';
                overlay.style.alignItems = 'flex-start';
                overlay.style.padding = '0 8px';
                overlay.style.background = 'transparent';   // 遮罩不压日志
                overlay.style.pointerEvents = 'none';       // 面板以外全部点击穿透到战斗区/日志
                box.style.pointerEvents = 'auto';
                box.style.maxHeight = 'none';
                box.style.width = '100%';
                box.style.padding = '8px 10px';
                box.style.borderRadius = '0 0 12px 12px';
                pickModeBtn.textContent = '↩ 返回编辑';
                setLogPickMode(true);
            } else {
                for (const ch of box.children) {
                    if (ch.dataset.dshMiniDisplay === undefined) continue;
                    ch.style.display = ch.dataset.dshMiniDisplay;
                    delete ch.dataset.dshMiniDisplay;
                }
                overlay.style.top = '0';
                overlay.style.bottom = '';
                overlay.style.height = '100%';
                overlay.style.alignItems = 'flex-start';
                overlay.style.padding = '6vh 8px 12px';
                overlay.style.background = 'rgba(0,0,0,.72)';
                overlay.style.pointerEvents = '';
                box.style.pointerEvents = '';
                box.style.maxHeight = '84vh';
                box.style.width = '';
                box.style.padding = '14px';
                box.style.borderRadius = '';
                pickModeBtn.textContent = '📌 去日志里点选锚点';
                // 锚点数据不丢：只撤点选态样式（高亮/光标），保存时仍用用户点的那一行
                setLogPickMode(false);
            }
            updateAnchorTip();
            anchorClear.style.display = (mini || !getLogAnchorInfo()) ? 'none' : '';
        }
        pickModeBtn.onclick = (e) => { e.stopPropagation(); setMini(!mini); };
        anchorSec.appendChild(anchorTip); anchorSec.appendChild(pickModeBtn); anchorSec.appendChild(anchorClear);
        // 点锚点那一栏也能收缩（手不用瞄准小按钮）
        anchorSec.onclick = () => { if (!mini) setMini(true); };
        box.appendChild(anchorSec);
        // 日志里点中一行 → 锚点写进面板 + 面板自动弹回原高度
        anchorPickedHook = () => {
            if (mini) setMini(false); else updateAnchorTip();
        };
        function updateAnchorTip() {
            const info = getLogAnchorInfo();
            anchorTip.textContent = info
                ? '锚点：日志第 ' + info.lineNo + ' 行（用户点选，取前 8 + 该行 + 后 2 行原文）'
                : '锚点：自动推测（未点选日志行；可在战斗日志区点一行指定）';
            anchorClear.style.display = info ? '' : 'none';
        }
        updateAnchorTip();

        // 手动记录：可选点一下涉及的角色（不点也行）
        const unitBar = document.createElement('div');
        unitBar.style.cssText = 'display:none;margin:-2px 0 10px;';
        const unitLabel = document.createElement('div');
        unitLabel.textContent = '涉及角色（可选，点一下选中）';
        unitLabel.style.cssText = 'font-size:12px;color:#cbb98f;margin-bottom:5px;';
        const chipWrap = document.createElement('div');
        chipWrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;';
        unitBar.appendChild(unitLabel); unitBar.appendChild(chipWrap);
        box.appendChild(unitBar);

        const buildUnitChips = () => {
            chipWrap.innerHTML = '';
            chips.clear();
            let list = [];
            try { list = (typeof window.__BUG_UNITS__ === 'function' ? window.__BUG_UNITS__() : []) || []; }
            catch (e) { list = []; }
            if (!list.length) {
                const none = document.createElement('div');
                none.textContent = '当前没有可点的角色（没开打也能直接写描述保存）';
                none.style.cssText = 'font-size:11px;color:#8d7d5f;';
                chipWrap.appendChild(none);
                return;
            }
            list.forEach(u => {
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = u.name;
                b.style.cssText =
                    'min-height:32px;padding:4px 10px;border-radius:16px;font-size:12px;cursor:pointer;' +
                    'background:#2a1d10;color:#e8d9b5;border:1px solid #7a5c2e;';
                b.onclick = () => {
                    const on = b.dataset.on === '1';
                    b.dataset.on = on ? '0' : '1';
                    b.style.background = on ? '#2a1d10' : '#6b4a12';
                    b.style.borderColor = on ? '#7a5c2e' : '#ffd700';
                    b.style.color = on ? '#e8d9b5' : '#ffe9a8';
                };
                b.title = (u.camp === 'ally' ? '明教' : '六大派') + ' · 站位 ' + (u.pos || '?');
                chipWrap.appendChild(b);
                chips.set(u.uid, { btn: b, name: u.name });
            });
        };

        // 0 报错时就是纯手动记录：顺手把「关联单位」候选露出来（有报错时不占高度）
        if (!candidates.length) {
            unitBar.style.display = 'block';
            buildUnitChips();
        }

        // 附带详细数据
        const detailRow = document.createElement('label');
        detailRow.style.cssText =
            'display:flex;align-items:center;gap:8px;font-size:12px;color:#cbb98f;' +
            'padding:8px;border:1px dashed #5a4630;border-radius:8px;margin-bottom:12px;cursor:pointer;';
        const detailCb = document.createElement('input');
        detailCb.type = 'checkbox';
        detailCb.checked = true;                    // 默认带：没有日志原文的切片没有排查价值
        detailCb.style.cssText = 'width:18px;height:18px;accent-color:#ffd700;flex:0 0 auto;';
        const detailTxt = document.createElement('span');
        detailTxt.textContent = '附带现场切片：报错点前后战斗日志原文（逐字，≤3KB）';
        detailRow.appendChild(detailCb); detailRow.appendChild(detailTxt);
        box.appendChild(detailRow);

        // 状态一行
        const status = document.createElement('div');
        status.style.cssText = 'font-size:11px;color:#ff9a8a;min-height:16px;margin-bottom:6px;';
        box.appendChild(status);

        // 底部按钮：sticky 贴住滚动容器底部，键盘弹出后仍可见可点，不用下滑
        const btnRow = document.createElement('div');
        btnRow.style.cssText =
            'display:flex;gap:8px;flex-wrap:wrap;position:sticky;bottom:-14px;z-index:2;' +
            'padding:8px 0 14px;margin-top:2px;background:#1d140c;border-top:1px solid #3a2a16;';
        const saveBtn = makeBtn('保存', true);
        saveBtn.style.flex = '1';
        const listBtn = makeBtn('打开列表');
        const closeBtn = makeBtn('关闭');
        btnRow.appendChild(saveBtn); btnRow.appendChild(listBtn); btnRow.appendChild(closeBtn);
        box.appendChild(btnRow);

        // 全量导出入口保留（收在面板底部，不放主操作区）
        const fullLink = makeSmallBtn('下载完整报告（全量 .md）');
        fullLink.style.cssText += 'margin-top:10px;width:100%;';
        fullLink.onclick = () => {
            downloadText(buildBugReport('手动导出', true), 'bug-report-' + Date.now() + '.md');
            showToast('已开始下载完整报告');
        };
        box.appendChild(fullLink);

        saveBtn.onclick = () => {
            const selected = picks.filter(p => p.input.checked).map(p => p.rec);
            const noteVal = noteValue();
            const mode = selected.length ? 'auto' : 'manual';
            if (mode === 'manual' && !noteVal) {
                status.textContent = '请至少填①②③中的一项（本来应该怎样 / 复现步骤 / 实际看到什么）';
                focusNote();
                return;
            }
            if (!selected.length && !noteVal) {
                status.textContent = '至少勾一条错误，或者直接在下面写清问题';
                return;
            }
            const unitNames = [];
            const unitUids = [];
            chips.forEach((v, uid) => {
                if (v.btn.dataset.on === '1') { unitUids.push(uid); unitNames.push(v.name); }
            });
            const rec = {
                id: String(Date.now()) + '-' + Math.floor(Math.random() * 1000),
                createdAt: nowIso(),
                mode,
                entries: selected.map(r => ({ time: r.time, type: r.type, summary: r.summary })),
                note: noteVal,
                units: unitNames,
                hasDetail: false
            };
            // 手动记录默认就抓现场切片；自动记录默认也带（现场日志原文是排查主证据）
            if (mode === 'manual' || detailCb.checked) {
                rec.hasDetail = true;
                try {
                    const hint = [selected.map(r => r.text).join('\n'), noteVal].filter(Boolean).join('\n');
                    const ctx = collectBugContext(false, { hint, mode, picked: unitUids });
                    // 自动报错优先用「报错当场」的日志快照，避免记录时日志已经跑远
                    const tail = mode === 'auto' && selected.length
                        ? (selected[selected.length - 1].logTail || null) : null;
                    // 用户在日志区点过哪一行，就以那行为锚；没点过才自动推测
                    const domAnchor = readDomAnchor();
                    const logCtx = buildLogContext(mode, hint, unitNames, tail, domAnchor);
                    if (logCtx) {
                        delete ctx.log;                  // 旧的 5 行 × 60 字精简档，换成逐字原文
                        ctx.logCtx = logCtx;
                    }
                    enforceSliceBudget(ctx);
                    rec.detail = ctx;
                    if (JSON.stringify(ctx).length > MAX_DETAIL_CHARS) {
                        rec.detail = {
                            capturedAt: ctx.capturedAt,
                            note: '详细数据超过 ' + Math.round(MAX_DETAIL_CHARS / 10000) + ' 万字符，已省略'
                        };
                    }
                    try { rec.detailBytes = new Blob([JSON.stringify(rec.detail)]).size; }
                    catch (e) { rec.detailBytes = JSON.stringify(rec.detail).length; }
                } catch (e) { rec.detail = { error: String(e) }; }
            }
            const arr = loadSaved();
            arr.push(rec);
            while (arr.length > MAX_SAVED) arr.shift();
            if (!writeSaved(arr)) return;
            closePanels();
            showToast('已保存' +
                (rec.hasDetail ? '（现场切片 ' + (rec.detailBytes / 1024).toFixed(1) + 'KB）' : '') +
                '，列表共 ' + arr.length + ' 条');
        };
        listBtn.onclick = openSavedList;
        closeBtn.onclick = closePanels;
    }

    // ---------- 已记录列表 ----------
    // 单条记录展开成文本行（整段复制 / 单条下载共用这一套格式，避免两处口径漂移）。
    //   logBudget 是本条可用的日志原文预算，返回本次实际消耗，由调用方扣减。
    function recordLines(r, idx, logBudget) {
        const lines = [];
        const t = fmtTime(r.createdAt);
        const manual = r.mode === 'manual';
        const sums = (r.entries || []).map(e => e.summary).filter(Boolean).join('；');
        if (manual) {
            lines.push((idx + 1) + '. ' + t + ' ｜ [手动] ' + (r.note || '（无描述）'));
            if ((r.units || []).length) lines.push('   角色：' + r.units.join('、'));
            if (sums) lines.push('   同时选中报错：' + sums);
        } else {
            lines.push((idx + 1) + '. ' + t + ' ｜ [自动] ' + (sums || r.note || '（无摘要）'));
            if (sums && r.note) lines.push('   备注：' + r.note);
        }
        // 日志原文：报错点前后逐字带出（▶ 为锚点行）
        const lc = r.detail && r.detail.logCtx;
        if (lc && Array.isArray(lc.log) && lc.log.length) {
            const block = [];
            const noAt = (k) => (Array.isArray(lc.nos) && typeof lc.nos[k] === 'number') ? lc.nos[k] + 1 : lc.from + k + 1;
            block.push('   ── 战斗日志原文（' + (lc.src === 'manual' ? '手动记录' : '自动抓取') +
                ' · 锚点来源：' + (lc.anchorSrc === 'user' ? '用户点选' : '自动推测（未点选）') +
                ' · 第 ' + noAt(0) + '~' + noAt(lc.log.length - 1) + ' 行 / 共 ' + lc.total +
                ' 行 · 出事单位：' + (lc.unit || '未识别') +
                ((lc.names || []).length > 1 ? ' · 出现：' + lc.names.join('、') : '') + '）');
            lc.log.forEach((txt, k) => {
                block.push('   ' + noAt(k) + ' │ ' + (k === lc.anchor ? '▶ ' : '  ') + txt);
            });
            const cost = block.join('\n').length;
            if (cost <= logBudget) { lines.push(...block); return { lines, cost }; }
            lines.push('   （本条日志原文见列表「详情」）');
        }
        return { lines, cost: 0 };
    }

    function buildSavedCopyText(list) {
        const lines = ['【Bug 记录】共 ' + list.length + ' 条', ''];
        let logBudget = 16000;                       // 复制档总量封顶，避免几十条把剪贴板撑爆
        list.forEach((r, i) => {
            const res = recordLines(r, i, logBudget);
            lines.push(...res.lines);
            logBudget -= res.cost;
        });
        return lines.join('\n');
    }

    // 单条复制/下载：这一条（标题行 + 角色 + 锚点 + 日志原文 + 现场切片 JSON，与列表详情框同源）
    function buildSingleRecordText(r) {
        const res = recordLines(r, 0, 16000);
        const lines = ['【Bug 记录】1 条', ''].concat(res.lines);
        if (r.hasDetail && r.detail) {
            lines.push('');
            lines.push('── 现场切片' + (r.detailBytes ? '（' + (r.detailBytes / 1024).toFixed(1) + 'KB）' : ''));
            try { lines.push(JSON.stringify(r.detail, null, 2)); }
            catch (e) { lines.push(String(r.detail)); }
        }
        return lines.join('\n');
    }

    // 删除单条后要重建整个列表（closePanels + makeOverlay），旧 DOM 一拆 scrollTop 就归零。
    //   把重建前的滚动位置暂存这里，重建完再还原——否则删除一条就跳回顶部，几十条时根本找不回原位置。
    let _savedListScroll = null;

    function openSavedList() {
        const keep = _savedListScroll;
        _savedListScroll = null;
        closePanels();
        const list = loadSaved();
        const { box } = makeOverlay('bugListOverlay');
        makeTitle(box, '🐞 已记录 ' + list.length + ' 条');

        const listBox = document.createElement('div');
        listBox.style.cssText = 'max-height:46vh;overflow-y:auto;-webkit-overflow-scrolling:touch;margin-bottom:10px;';
        box.appendChild(listBox);

        if (keep) {
            requestAnimationFrame(() => {
                box.scrollTop = keep.box;
                listBox.scrollTop = keep.list;
            });
        }

        if (!list.length) {
            const empty = document.createElement('div');
            empty.textContent = '还没有记录。点「继续记录」，勾一条错误或在描述里直接写问题。';
            empty.style.cssText = 'padding:18px;font-size:12px;color:#9a8a6a;text-align:center;';
            listBox.appendChild(empty);
        } else {
            // 新的排前面
            list.slice().reverse().forEach((rec) => {
                const card = document.createElement('div');
                card.style.cssText =
                    'border:1px solid #5a4630;border-radius:9px;background:#140f09;' +
                    'padding:9px 10px;margin-bottom:8px;';
                const head = document.createElement('div');
                const manual = rec.mode === 'manual';
                const errCount = (rec.entries || []).length;
                head.textContent = fmtTime(rec.createdAt) +
                    ' ｜ ' + (manual ? '手动记录' : (errCount + ' 条错误')) +
                    (rec.hasDetail && rec.detailBytes ? ' · 切片 ' + (rec.detailBytes / 1024).toFixed(1) + 'KB' : '');
                head.style.cssText = 'font-size:11px;color:#8d7d5f;margin-bottom:5px;';
                card.appendChild(head);

                if (manual) {
                    const n = document.createElement('div');
                    n.textContent = (rec.note || '（无描述）');
                    n.style.cssText = 'font-size:13px;color:#ffcf7a;word-break:break-word;margin-bottom:3px;';
                    card.appendChild(n);
                    if ((rec.units || []).length) {
                        const u = document.createElement('div');
                        u.textContent = '角色：' + rec.units.join('、');
                        u.style.cssText = 'font-size:12px;color:#cbb98f;margin-bottom:3px;';
                        card.appendChild(u);
                    }
                }

                if ((rec.entries || []).length) {
                    const ul = document.createElement('div');
                    (rec.entries || []).forEach(e => {
                        const line = document.createElement('div');
                        line.textContent = (e.type === 'warn' ? '⚠️ ' : '❌ ') + e.summary;
                        line.style.cssText = 'font-size:13px;color:#e8d9b5;word-break:break-word;margin-bottom:2px;';
                        ul.appendChild(line);
                    });
                    card.appendChild(ul);
                }
                if (!manual && rec.note) {
                    const n = document.createElement('div');
                    n.textContent = '备注：' + rec.note;
                    n.style.cssText = 'font-size:12px;color:#b8d48a;word-break:break-word;margin-top:4px;';
                    card.appendChild(n);
                }

                // 详情（默认收起）
                const detailBox = document.createElement('pre');
                detailBox.style.cssText =
                    'display:none;max-height:30vh;overflow:auto;background:#0b0803;' +
                    'border:1px solid #3a2c1a;border-radius:6px;padding:8px;margin-top:8px;' +
                    'font-size:10px;line-height:1.35;color:#b8ad96;white-space:pre-wrap;word-break:break-all;';
                if (rec.hasDetail && rec.detail) {
                    try { detailBox.textContent = JSON.stringify(rec.detail, null, 2); }
                    catch (e) { detailBox.textContent = String(rec.detail); }
                } else {
                    detailBox.textContent = '（保存时未勾选详细数据）';
                }
                card.appendChild(detailBox);

                const ops = document.createElement('div');
                ops.style.cssText = 'display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;';
                const detailBtn = makeSmallBtn('详情');
                detailBtn.onclick = () => {
                    const open = detailBox.style.display !== 'none';
                    detailBox.style.display = open ? 'none' : 'block';
                    detailBtn.textContent = open ? '详情' : '收起';
                };
                const copyOneBtn = makeSmallBtn('复制这一条');
                copyOneBtn.onclick = () => {
                    const stamp = String(rec.createdAt || rec.id || Date.now()).replace(/[:.]/g, '-');
                    copyOrDownload(buildSingleRecordText(rec), '已复制这一条', 'bug-' + stamp + '.txt');
                };
                const editBtn = makeSmallBtn('✎ 编辑');
                editBtn.onclick = () => {
                    const mask = document.createElement('div');
                    // 层级：Bug 面板/已记录列表 overlay 是 100060、toast 100080 —— 编辑框必须压在面板之上、
                    //   又低于 toast（保存后的「已更新这一条」要能看见），故取 100070。
                    //   原 99999 < 100060，编辑框被面板整块盖住（老板 2026-11-29 报「点编辑看不到窗口」）。
                    mask.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.62);z-index:100070;display:flex;align-items:center;justify-content:center;padding:16px;';
                    const boxEl = document.createElement('div');
                    boxEl.style.cssText = 'width:100%;max-width:560px;max-height:80vh;display:flex;flex-direction:column;gap:8px;background:#241c12;border:1px solid #3a2c1a;border-radius:8px;padding:12px;';
                    const title = document.createElement('div');
                    title.textContent = '编辑 Bug 记录（保存后覆盖原条目）';
                    title.style.cssText = 'font-size:12px;color:#e0d6c0;';
                    const ta = document.createElement('textarea');
                    ta.value = rec.note != null ? String(rec.note) : (rec.text != null ? String(rec.text) : '');
                    ta.style.cssText = 'flex:1;min-height:200px;background:#151009;color:#d8cdb4;border:1px solid #3a2c1a;border-radius:6px;padding:8px;font-size:12px;line-height:1.5;';
                    const row = document.createElement('div');
                    row.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;';
                    const cancel = makeSmallBtn('取消');
                    const saveBtn = makeSmallBtn('保存修改');
                    saveBtn.style.color = '#8adf8a';
                    cancel.onclick = () => mask.remove();
                    saveBtn.onclick = () => {
                        const arr = loadSaved();
                        const idx = arr.findIndex(x => x.id === rec.id);
                        if (idx < 0) { mask.remove(); return; }
                        arr[idx].note = ta.value;
                        arr[idx].updatedAt = new Date().toISOString();
                        if (!writeSaved(arr)) return;
                        mask.remove();
                        showToast('已更新这一条');
                        _savedListScroll = { box: box.scrollTop, list: listBox.scrollTop };
                        openSavedList();
                    };
                    mask.onclick = (e) => { if (e.target === mask) mask.remove(); };
                    row.appendChild(cancel); row.appendChild(saveBtn);
                    boxEl.appendChild(title); boxEl.appendChild(ta); boxEl.appendChild(row);
                    mask.appendChild(boxEl);
                    document.body.appendChild(mask);
                };
                const delBtn = makeSmallBtn('删除');
                delBtn.style.color = '#ff9a8a';
                delBtn.onclick = () => {
                    const arr = loadSaved().filter(x => x.id !== rec.id);
                    if (!writeSaved(arr)) return;
                    showToast('已删除，剩 ' + arr.length + ' 条');
                    // 记住当前位置再重建列表：删完停在原处，不跳回顶部
                    _savedListScroll = { box: box.scrollTop, list: listBox.scrollTop };
                    openSavedList();
                };
                ops.appendChild(detailBtn); ops.appendChild(copyOneBtn); ops.appendChild(editBtn); ops.appendChild(delBtn);
                card.appendChild(ops);
                listBox.appendChild(card);
            });
        }

        const btnRow = document.createElement('div');
        btnRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';
        const copyAll = makeBtn('一键复制全部', true);
        copyAll.style.flex = '1';
        const addBtn = makeBtn('继续记录');
        const closeBtn = makeBtn('关闭');
        btnRow.appendChild(copyAll); btnRow.appendChild(addBtn); btnRow.appendChild(closeBtn);
        box.appendChild(btnRow);

        const secondRow = document.createElement('div');
        secondRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;';
        const fullBtn = makeSmallBtn('下载完整报告（全量）');
        const clearBtn = makeSmallBtn('清空历史');
        clearBtn.style.color = '#ff9a8a';
        secondRow.appendChild(fullBtn); secondRow.appendChild(clearBtn);
        box.appendChild(secondRow);

        copyAll.onclick = () => {
            const arr = loadSaved();
            if (!arr.length) { showToast('列表还是空的'); return; }
            copyOrDownload(buildSavedCopyText(arr), '已复制 ' + arr.length + ' 条记录', 'bug-records-' + Date.now() + '.txt');
        };
        addBtn.onclick = openRecorder;
        closeBtn.onclick = closePanels;
        fullBtn.onclick = () => {
            downloadText(buildBugReport('手动导出', true), 'bug-report-' + Date.now() + '.md');
            showToast('已开始下载完整报告');
        };
        clearBtn.onclick = () => {
            if (!list.length) { showToast('列表已经是空的'); return; }
            if (!window.confirm('确定清空全部 Bug 历史记录？此操作不可恢复。')) return;
            if (!writeSaved([])) return;
            showToast('已清空历史');
            openSavedList();
        };
    }

    // ---------- 底部按钮栏（原始日志面板旁）----------
    const btnBar = document.createElement('div');
    btnBar.style.cssText = 'position:fixed;bottom:25vh;right:4px;z-index:99999;display:none;';
    const copyAllBtn = document.createElement('button');
    copyAllBtn.textContent = '复制原文';
    copyAllBtn.title = '复制上方原始日志（体积可能很大，慎用）';
    copyAllBtn.style.cssText = 'font-size:10px;padding:2px 6px;margin-right:4px;';
    copyAllBtn.onclick = () => {
        const text = errorPanel.innerText;
        navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    };
    const recordBtn = document.createElement('button');
    recordBtn.textContent = '记录Bug';
    recordBtn.title = '弹出面板，挑本次会话的错误并保存';
    recordBtn.style.cssText = 'font-size:10px;padding:2px 6px;margin-right:4px;';
    recordBtn.onclick = openRecorder;
    const downloadReportBtn = document.createElement('button');
    downloadReportBtn.textContent = '下载完整报告';
    downloadReportBtn.title = '完整版（不截断，适合存档后自己挑重点）';
    downloadReportBtn.style.cssText = 'font-size:10px;padding:2px 6px;margin-right:4px;';
    downloadReportBtn.onclick = () => downloadText(buildBugReport('手动导出', true), 'bug-report-' + Date.now() + '.md');
    const clearBtn = document.createElement('button');
    clearBtn.textContent = '清空';
    clearBtn.style.cssText = 'font-size:10px;padding:2px 6px;';
    clearBtn.onclick = () => {
        errorPanel.innerHTML = '';
        errorPanel.style.display = 'none';
        btnBar.style.display = 'none';
        bugRecords.length = 0;
    };
    btnBar.appendChild(copyAllBtn);
    btnBar.appendChild(recordBtn);
    btnBar.appendChild(downloadReportBtn);
    btnBar.appendChild(clearBtn);
    document.body.appendChild(btnBar);

    // ---------- 🐞 快捷记录按钮：只在「暂停」时出现 ----------
    // 2026-11-05 用户反馈：常驻在右下角一直挂着不好看，而且平时也不该误点。
    // 改成跟 isPaused 联动：暂停（含面板暂停）时才显形，继续游戏就自动隐藏。
    // 2026-11-07 点击不再直接复制，改为弹出挑选面板。
    const bugQuickBtn = document.createElement('button');
    bugQuickBtn.id = 'dshBugQuickBtn';                    // 固定 id：重复执行 init 时先清旧的，免得多颗
    bugQuickBtn.textContent = '🐞 记录Bug';
    bugQuickBtn.title = '弹出面板，挑本次会话的错误并保存到本地列表';
    bugQuickBtn.style.cssText =
        'position:fixed;right:8px;bottom:32vh;z-index:99999;' +
        'display:none;padding:6px 12px;border-radius:18px;' +
        'border:1px solid #ffd700;background:rgba(30,20,10,.9);color:#ffd700;' +
        'font-size:12px;line-height:1;cursor:pointer;' +
        'box-shadow:0 2px 8px rgba(0,0,0,.4);';
    bugQuickBtn.onclick = openRecorder;

    // 重复执行 init 时先清掉上一颗（开发热重载 / SPA 重进都会再跑一遍）
    try {
        const old = document.getElementById('dshBugQuickBtn');
        if (old && old !== bugQuickBtn) old.remove();
    } catch (e) { /* 忽略 */ }
    document.body.appendChild(bugQuickBtn);

    // 外部悬浮的「📌 选锚点」按钮已删除：点选态入口全部收拢在记录面板内部

    function syncBugBtn() {
        // 直接读 store：比 window.GlobalStore 可靠（ES module 里 window 上不一定挂）
        let paused = false;
        try { paused = !!GlobalStore.get('isPaused'); } catch (e) { paused = false; }
        bugQuickBtn.style.display = paused ? 'block' : 'none';
        // 继续游戏就退出点选态，日志立刻恢复正常行距
        if (!paused && document.body.classList.contains(LOG_PICK_CLASS)) setLogPickMode(false);
    }

    // 跟 GlobalStore.isPaused 联动（含面板暂停：719 的 syncPauseState 会把它一起置位）
    try { GlobalStore.on('isPaused', syncBugBtn); } catch (e) { /* 轮询兜底 */ }
    syncBugBtn();
    // 兜底轮询：SPA 重绘 / 事件漏触发时也能跟上。只读一个布尔，代价可忽略。
    // 存到 window 上，同页面重跑 init 时先把旧的清掉，避免越积越多。
    try {
        if (window.__dshBugBtnTimer) clearInterval(window.__dshBugBtnTimer);
        window.__dshBugBtnTimer = setInterval(syncBugBtn, 1000);
    } catch (e) { setInterval(syncBugBtn, 1000); }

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
        //   记录时日志往往已经跑远几十步，只用「保存那一刻」的日志会丢现场。
        bugRecords.push({
            time: nowIso(), type: type || 'info', text,
            summary: summarizeError(text, type),
            logTail: captureLogTail(LOG_TAIL_LIMIT)
        });
        if (bugRecords.length > 200) bugRecords.shift();
        errorPanel.appendChild(line);
        errorPanel.style.display = 'block';
        btnBar.style.display = 'block';
        errorPanel.scrollTop = errorPanel.scrollHeight;
    }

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
})();
