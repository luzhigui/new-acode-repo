// ui/730-error-capture.js — 全局报错捕获挂载与 Bug 面板 UI（数据/切片逻辑在 modules/361）
// 预估字节数：约 32.5 KB（33279 字节）
// V1.0.0 | 2026-12-24 从旧 modules 层迁入 ui 层：DOM 面板归 UI，不再混在模块机制层
// V1.1.0 | 2026-12-25 复制/下载/轻提示与弹层/按钮零件拆至 ui/732-bug-panel-kit.js，本文件只保留捕获流程与记录面板业务
// V1.2.0 | 2026-12-25 日志点选锚点状态机拆至 ui/733-log-anchor-controller.js
// V1.3.0 | 2026-12-25 记录文本格式函数拆至 ui/739-bug-record-format.js
// V1.4.0 | 2026-12-25 已记录列表弹层拆至 ui/742-bug-saved-list.js
// V1.6.2 | 2026-01-01 切片锚点快照保留「邻近行近似」来源标记（approx/requestedLogNo/approxDelta/snapLogNo）
// V1.6.1 | 2026-12-28 架构守门⑧：飘字轨迹订阅从裸 eventBus.on 改走 subscribeSignal（infra/101）
// V1.6.0 | 2026-12-28 切片证据链升级：锚点文案修正、浮动显示事件轨迹、锚点快照/完整 fact/重复检测、记录默认带生命周期标签与签名
// V1.5.1 | 2026-12-25 补 import fallbackCopy（732 拆出后未导入，复制原文按钮点击即 ReferenceError）
export const VER = 'ui/730-error-capture.js V1.6.2';

import { GlobalStore } from '../infra/104-global-store.js';
import { eventBus, subscribeSignal } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import {
    bugRecords, REPORT_MAX_CHARS, MAX_SAVED, MAX_DETAIL_CHARS, LOG_CTX_BEFORE, LOG_CTX_AFTER, LOG_TAIL_LIMIT, SLICE_MAX_BYTES,
    nowIso, safeJson, fmtTime, fmtClock, summarizeError, loadSaved, persistSaved, captureLogTail,
    buildLogContext, enforceSliceBudget, collectBugContext, buildBugReport, formatArgs, recordUiTrace, bugSignature
} from '../modules/361-error-capture-data.js';
import { copyText, copyOrDownload, downloadText, showToast, makeOverlay, makeTitle as makeTitleKit, makeBtn, makeSmallBtn, fallbackCopy } from './732-bug-panel-kit.js';
import { createLogAnchorController } from './733-log-anchor-controller.js';
import { recordLines, buildSavedCopyText, buildSingleRecordText } from './739-bug-record-format.js';
import { createBugSavedList } from './742-bug-saved-list.js';
import { renderUnitChips } from './744-bug-unit-chips.js';
import { createErrorList } from './745-bug-error-list.js';

(function initErrorCapture() {
    // 显示事件轨迹：订阅飘字类 fx 信号，记下「哪条飘字、给谁、文本是什么、日志出到第几行」。
    //   不修改任何渲染/机制文件；只做只读旁路，用于 Bug 切片判断是 fact 重复、监听重复还是渲染重复。
    try {
        const traceSignals = [
            ['damageFloat', FX_SIGNALS.DAMAGE_FLOAT],
            ['healFloat', FX_SIGNALS.HEAL_FLOAT],
            ['atkBuffFloat', FX_SIGNALS.ATK_BUFF_FLOAT],
            ['defBuffFloat', FX_SIGNALS.DEF_BUFF_FLOAT],
            ['skillFloat', FX_SIGNALS.SKILL_FLOAT]
        ];
        traceSignals.forEach(([kind, sig]) => {
            if (!sig) return;
            subscribeSignal(eventBus, sig, 0, (data) => {
                try {
                    const u = data && (data.unit || data.target) || null;
                    const val = data && (data.amount != null ? data.amount : (data.dmg != null ? data.dmg : (data.gain != null ? data.gain : (data.value != null ? data.value : null))));
                    const text = (data && (data.text || data.floatText || data.label)) || (val != null ? String(val) : '');
                    const bl = GlobalStore.get('battleLog');
                    const logEl = document.getElementById('log');
                    recordUiTrace({
                        kind: kind,
                        uid: (data && (data.unitUid || data.floatUid)) || (u && u.uid) || null,
                        name: (data && data.unitName) || (u && u.name) || null,
                        text: text,
                        value: typeof val === 'number' || typeof val === 'string' ? val : null,
                        logNo: Array.isArray(bl) ? bl.length : null,
                        domLines: logEl ? logEl.children.length : null
                    });
                } catch (e) { /* 轨迹失败不影响游戏 */ }
            }, 'bug-trace-' + kind);
        });
    } catch (e) { /* ignore */ }
    const logAnchor = createLogAnchorController({ logCtxBefore: LOG_CTX_BEFORE, logCtxAfter: LOG_CTX_AFTER, showToast });
    const { setLogPickMode, clearLogAnchor, getLogAnchorInfo, readDomAnchor, setLogAnchor, isPickMode } = logAnchor;
    function makeTitle(box, text) { return makeTitleKit(box, text, closePanels); }
    function writeSaved(arr) {
        return persistSaved(arr, () => showToast('本地存储写入失败（空间可能已满）'));
    }

    const { openSavedList } = createBugSavedList({
        loadSaved, fmtTime, buildBugReport, makeOverlay, makeTitle, makeBtn, makeSmallBtn, showToast,
        copyOrDownload, downloadText, buildSavedCopyText, buildSingleRecordText, writeSaved, openRecorder, closePanels
    });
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

    // ---------- 弹层壳（复用 index.html 的 .modal-overlay 皮肤）----------
    function closePanels() {
        logAnchor.setAnchorPickedHook(null);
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
        logAnchor.setAnchorPickedHook(() => {
            if (mini) setMini(false); else updateAnchorTip();
        });
        function updateAnchorTip() {
            const info = getLogAnchorInfo();
            anchorTip.textContent = info
                ? '锚点：日志第 ' + info.lineNo + ' 行（用户点选，取前 ' + LOG_CTX_BEFORE + ' + 该行 + 后 ' + LOG_CTX_AFTER + ' 行原文）'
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

        const buildUnitChips = () => renderUnitChips({ chipWrap, chips });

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
        detailTxt.textContent = '附带现场切片：日志原文 + 锚点时刻快照 + 显示轨迹（≤' + Math.round(SLICE_MAX_BYTES / 1024) + 'KB）';
        detailRow.appendChild(detailCb); detailRow.appendChild(detailTxt);
        box.appendChild(detailRow);

        // 状态一行
        const status = document.createElement('div');
        status.style.cssText = 'font-size:11px;color:#ff9a8a;min-height:16px;margin-bottom:6px;';
        box.appendChild(status);

        // 底部按钮：sticky 贴住滚动容器底部，键盘弹出后仍可见可点，不用下滑
        // 2026-12-28 C 方案两行四键：主动作行（保存/保存并复制）金边等宽；次动作行（列表/关闭）降级小按钮。
        //   手机窄屏每键宽度从 1/3 变 1/2 更好按，总高度与旧三键行+下载行持平。
        const btnWrap = document.createElement('div');
        btnWrap.style.cssText =
            'position:sticky;bottom:-14px;z-index:2;' +
            'padding:8px 0 14px;margin-top:2px;background:#1d140c;border-top:1px solid #3a2a16;';
        const btnRow = document.createElement('div');
        btnRow.style.cssText = 'display:flex;gap:8px;';
        const btnRow2 = document.createElement('div');
        btnRow2.style.cssText = 'display:flex;gap:8px;margin-top:8px;';
        const saveBtn = makeBtn('保存', true);
        saveBtn.style.flex = '1';
        const copySaveBtn = makeBtn('📋 保存并复制', true);
        copySaveBtn.style.flex = '1';
        const listBtn = makeBtn('打开列表');
        listBtn.style.flex = '1';
        const closeBtn = makeBtn('关闭');
        closeBtn.style.flex = '1';
        btnRow.appendChild(saveBtn); btnRow.appendChild(copySaveBtn);
        btnRow2.appendChild(listBtn); btnRow2.appendChild(closeBtn);
        btnWrap.appendChild(btnRow); btnWrap.appendChild(btnRow2);
        box.appendChild(btnWrap);

        // 全量导出入口保留（收在面板底部，不放主操作区）
        const fullLink = makeSmallBtn('下载完整报告（全量 .md）');
        fullLink.style.cssText += 'margin-top:10px;width:100%;';
        fullLink.onclick = () => {
            downloadText(buildBugReport('手动导出', true), 'bug-report-' + Date.now() + '.md');
            showToast('已开始下载完整报告');
        };
        box.appendChild(fullLink);

        // 保存动作公共体（校验/组装/写入），两个按钮共用，失败时内部已提示并返回 null
        function buildAndSaveRecord() {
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
                status: 'open',
                hasDetail: false
            };
            rec.signature = bugSignature(rec);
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
                        // 锚点步完整 fact 作为 actions 主证据；无锚点快照时退回最近 fact 结构精简
                        if (Array.isArray(logCtx.anchorFacts) && logCtx.anchorFacts.length) {
                            ctx.actions = logCtx.anchorFacts;
                        }
                        if (logCtx.anchorSnapshot) {
                            ctx.anchorSnapshot = {
                                source: 'anchor',
                                logNo: logCtx.anchorLogNo,
                                approx: !!logCtx.anchorSnapshot.approx,
                                requestedLogNo: logCtx.anchorSnapshot.requestedLogNo != null ? logCtx.anchorSnapshot.requestedLogNo : logCtx.anchorLogNo,
                                approxDelta: logCtx.anchorSnapshot.approxDelta || 0,
                                snapLogNo: logCtx.anchorSnapshot.logNo,
                                round: logCtx.anchorSnapshot.round,
                                factType: logCtx.anchorSnapshot.factType
                            };
                        }
                        // 锚点行覆盖「最近一条日志」，便于一眼看到出事那行
                        const anchorLine = logCtx.log && logCtx.log[logCtx.anchor];
                        if (anchorLine) {
                            ctx.where = ctx.where || {};
                            ctx.where.lastAction = anchorLine;
                            ctx.where.anchorLine = anchorLine;
                            ctx.where.anchorSource = logCtx.anchorSrc;
                        }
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
            if (!writeSaved(arr)) return null;
            return { rec, arr };
        }
        saveBtn.onclick = () => {
            const saved = buildAndSaveRecord();
            if (!saved) return;
            closePanels();
            showToast('已保存' +
                (saved.rec.hasDetail ? '（现场切片 ' + (saved.rec.detailBytes / 1024).toFixed(1) + 'KB）' : '') +
                '，列表共 ' + saved.arr.length + ' 条');
        };
        copySaveBtn.onclick = () => {
            const saved = buildAndSaveRecord();
            if (!saved) return;
            try { copyText(buildSingleRecordText(saved.rec)); } catch (e) { /* 复制失败不阻断保存结果提示 */ }
            closePanels();
            showToast('已保存并复制 ✅' +
                (saved.rec.hasDetail ? '（现场切片 ' + (saved.rec.detailBytes / 1024).toFixed(1) + 'KB）' : '') +
                '，列表共 ' + saved.arr.length + ' 条');
        };
        listBtn.onclick = openSavedList;
        closeBtn.onclick = closePanels;
    }

    // ---------- 已记录列表 ----------
    // 单条记录展开成文本行（整段复制 / 单条下载共用这一套格式，避免两处口径漂移）。
    //   logBudget 是本条可用的日志原文预算，返回本次实际消耗，由调用方扣减。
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
        if (!paused && isPickMode()) setLogPickMode(false);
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

    const { addLine, installCaptureHooks } = createErrorList({
        errorPanel, getBtnBar: () => btnBar, bugRecords, fallbackCopy, nowIso, summarizeError, captureLogTail, formatArgs, LOG_TAIL_LIMIT
    });
    installCaptureHooks();
})();
