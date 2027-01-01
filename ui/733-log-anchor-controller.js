// ui/733-log-anchor-controller.js — 日志行点选锚点控制器（从 ui/730 拆出：点选样式/高亮/点击拦截/锚点读取）
// 预估字节数：约 7.4 KB（7587 字节）
// V1.1.1 | 2026-01-01 旧 DOM 节点（无 data-bug-log-no）不再拿 DOM 下标当 battleLog 下标回填/补位，避免与快照串号
// V1.1.0 | 2026-12-28 锚点修复：分隔线不选/自动吸附最近正文行；锚点读取附带 player/510 的 battleLog 下标，不再 DOM 下标与 battleLog 下标混用
// V1.0.0 | 2026-12-25 从 ui/730-error-capture.js 拆出日志锚点状态机；730 只消费返回 API，不再持有 DOM 点选细节
export const VER = 'ui/733-log-anchor-controller.js V1.1.1';

export function createLogAnchorController({ logCtxBefore, logCtxAfter, showToast }) {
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
    function isSeparatorEl(el) {
        if (!el) return false;
        if (el.querySelector && el.querySelector('.separator')) return true;
        const t = String(el.textContent || '').replace(/\s+/g, ' ').trim();
        return /^[-\s]+$/.test(t) || /^-(\s*-\s*)+$/.test(t);
    }
    function isContentEl(el) {
        return !!el && String(el.textContent || '').trim() && !isSeparatorEl(el);
    }
    function logLineEls() {
        const logEl = document.getElementById('log');
        if (!logEl) return { logEl: null, kids: [] };
        return { logEl: logEl, kids: Array.from(logEl.children).filter(isContentEl) };
    }
    function logNoOf(el) {
        if (!el || !el.dataset) return null;
        const raw = el.dataset.bugLogNo;
        if (raw == null || raw === '') return null;
        const n = Number(raw);
        return Number.isFinite(n) ? n : null;
    }
    function getLogAnchorInfo() {
        if (!pickedLogEl || !pickedLogEl.isConnected) return null;
        const { logEl, kids } = logLineEls();
        if (!logEl || pickedLogEl.parentElement !== logEl) return null;
        const i = kids.indexOf(pickedLogEl);
        if (i < 0) return null;
        return { el: pickedLogEl, lineNo: i + 1, index: i, total: kids.length, logNo: logNoOf(pickedLogEl) };
    }
    function readDomAnchor() {
        const info = getLogAnchorInfo();
        if (!info) return null;
        const { kids } = logLineEls();
        const start = Math.max(0, info.index - logCtxBefore);
        const end = Math.min(kids.length - 1, info.index + logCtxAfter);
        let hasBattleNo = false;
        for (let k = start; k <= end; k++) {
            if (logNoOf(kids[k]) != null) { hasBattleNo = true; break; }
        }
        const lines = [];
        const nos = [];
        let firstBattleNo = null;
        for (let k = start; k <= end; k++) {
            lines.push(String(kids[k].textContent || '').replace(/\s+/g, ' ').trim());
            const bn = logNoOf(kids[k]);
            // battleLog 口径：缺 data-bug-log-no 的旧节点留 null，不拿 DOM 下标补位（会与真实日志下标串号）；
            // 整段都没有 battleLog 下标时才退回日志区序（indexBasis='dom'），下游不会拿它匹配快照。
            if (hasBattleNo) {
                nos.push(bn != null ? bn : null);
                if (firstBattleNo == null && bn != null) firstBattleNo = bn;
            } else {
                nos.push(k);
            }
        }
        const anchorLogNo = hasBattleNo ? logNoOf(kids[info.index]) : null;
        return {
            total: kids.length,
            from: hasBattleNo ? (firstBattleNo != null ? firstBattleNo : start) : (nos.length ? nos[0] : start),
            anchor: info.index - start,
            nos: nos,
            lines: lines,
            indexBasis: hasBattleNo ? 'battleLog' : 'dom',
            logNo: anchorLogNo,
            lineNo: info.lineNo
        };
    }
    function setLogAnchor(el) {
        if (!isContentEl(el)) return;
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
        // 点到分隔线/空行：吸附到上方最近正文行，上方没有再看下方，不把「- - - - -」当锚点
        if (!isContentEl(line)) {
            const all = Array.from(logEl.children);
            let i = all.indexOf(line);
            let hit = null;
            for (let k = i - 1; k >= 0; k--) { if (isContentEl(all[k])) { hit = all[k]; break; } }
            if (!hit) for (let k = i + 1; k < all.length; k++) { if (isContentEl(all[k])) { hit = all[k]; break; } }
            if (!hit) return;
            line = hit;
        }
        if (e.stopPropagation) e.stopPropagation();
        setLogAnchor(line);
    }, true);
    return {
        setLogPickMode,
        clearLogAnchor,
        getLogAnchorInfo,
        readDomAnchor,
        setLogAnchor,
        isPickMode: () => document.body.classList.contains(LOG_PICK_CLASS),
        setAnchorPickedHook: (fn) => { anchorPickedHook = fn; }
    };
}