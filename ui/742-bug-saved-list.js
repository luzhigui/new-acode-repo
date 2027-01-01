// ui/742-bug-saved-list.js — Bug 已记录列表弹层（查看/复制/编辑/删除/清空，从 ui/730 拆出）
// 预估字节数：约 11.9 KB（12205 字节）
// V1.1.1 | 2026-01-01 编辑保存后重算 signature 并归一化状态，避免改完描述仍带旧签名导致去重/导出误判
// V1.1.0 | 2026-12-28 记录卡显示生命周期状态标签，可在游戏内逐条切状态（待处理/已确认/已修复/已加守门/不在射程/预期）
// V1.0.0 | 2026-12-25 从 ui/730-error-capture.js 拆出已记录列表业务，通过工厂注入读写与弹层零件
export const VER = 'ui/742-bug-saved-list.js V1.1.1';

import { bugStatusLabel, BUG_STATUSES, bugSignature, normalizeBugStatus } from '../modules/361-error-capture-data.js';

export function createBugSavedList(deps) {
    const { loadSaved, fmtTime, buildBugReport, makeOverlay, makeTitle, makeBtn, makeSmallBtn, showToast, copyOrDownload, downloadText, buildSavedCopyText, buildSingleRecordText, writeSaved, openRecorder, closePanels } = deps;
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
                ' ｜ 【' + bugStatusLabel(rec.status) + '】' + (manual ? '手动记录' : (errCount + ' 条错误')) +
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
            const statusBtn = makeSmallBtn('状态：' + bugStatusLabel(rec.status));
            statusBtn.onclick = () => {
                const keys = BUG_STATUSES.map(x => x.key);
                const cur = keys.indexOf(rec.status) >= 0 ? keys.indexOf(rec.status) : 0;
                const next = keys[(cur + 1) % keys.length];
                const arr = loadSaved();
                const idx = arr.findIndex(x => x.id === rec.id);
                if (idx < 0) return;
                arr[idx].status = next;
                arr[idx].updatedAt = new Date().toISOString();
                if (!writeSaved(arr)) return;
                showToast('状态已改为：' + bugStatusLabel(next));
                _savedListScroll = { box: box.scrollTop, list: listBox.scrollTop };
                openSavedList();
            };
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
                    arr[idx].signature = bugSignature(arr[idx]);
                    arr[idx] = normalizeBugStatus(arr[idx]);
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
            ops.appendChild(statusBtn); ops.appendChild(detailBtn); ops.appendChild(copyOneBtn); ops.appendChild(editBtn); ops.appendChild(delBtn);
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

    return { openSavedList };
}
