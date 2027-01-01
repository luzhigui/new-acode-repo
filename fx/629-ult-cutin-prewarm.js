// fx/629-ult-cutin-prewarm.js — 能量奥义片源预载队列（串行 + 参战优先，从 fx/626 按职责拆出）
// 预估字节数：约 5 KB
// V1.0.0 | 2027-01-01 T-UI-1：从 fx/626 拆出预载队列/等待者/setUltPreloadPriorities；三态语义与初始化副作用保持不变
export const VER = 'fx/629-ult-cutin-prewarm.js V1.0.0';
import { ULT_CUTIN_SPECS, resolveUltCutinKey } from './627-ult-cutin-specs.js';
const _prewarmed = new Map();   // file -> blobURL|null（null=占位进行中；失败删除走现拉兜底）
// V2.5.0 | 2026-12-30 预载改「串行+参战优先」队列（老板点破：从开打到能量满有几分钟，够缓一个
//   1.5MB——之前 6 个并发抢同一条 42KB/s 带宽，每个都慢成 7KB/s，谁也赶不上第一波奥义）。
//   现在：一次只下一个、独占带宽（~36s/个）；开战时 modules 经 fx:ultPreloadPrio 信号传参战
//   名单，队列重排——参战且有片源的角色最先下。其余片源（预览页等）排尾部慢慢补。
let _prewarmQueue = [];
let _prewarmRunning = false;
function _enqueueAll() {
    for (const spec of Object.values(ULT_CUTIN_SPECS)) {
        if (!spec || !spec.file) continue;
        if (_prewarmed.has(spec.file)) continue;
        _prewarmed.set(spec.file, null);   // 占位：进行中/排队中
        _prewarmQueue.push(spec.file);
    }
}
// 预载等待者：showUltCutin 碰到片源还没好时挂一个等待，预载成功/失败即唤醒（最多等 timeoutMs）
const _ultWaiters = new Map();   // file -> [{ resolve, timer }]
function _notifyPrewarm(file) {
    const list = _ultWaiters.get(file);
    if (!list) return;
    _ultWaiters.delete(file);
    const url = _prewarmed.get(file);
    for (const w of list) { clearTimeout(w.timer); w.resolve(typeof url === 'string' ? url : null); }
}
export function waitPrewarmed(file, timeoutMs) {
    return new Promise((resolve) => {
        const cur = _prewarmed.get(file);
        if (typeof cur === 'string') { resolve(cur); return; }
        if (cur === undefined) {   // 曾失败/没入队 → 补占位重试，并排到队首
            _prewarmed.set(file, null);
            _prewarmQueue.unshift(file);
        } else {                   // 排队中 → 提到队首（正在下的本来就在队首，不动）
            const idx = _prewarmQueue.indexOf(file);
            if (idx > 0) { _prewarmQueue.splice(idx, 1); _prewarmQueue.unshift(file); }
        }
        _pumpQueue();
        const list = _ultWaiters.get(file) || [];
        const w = { resolve, timer: 0 };
        w.timer = setTimeout(() => {
            const arr = _ultWaiters.get(file);
            if (arr) { const i = arr.indexOf(w); if (i >= 0) arr.splice(i, 1); if (!arr.length) _ultWaiters.delete(file); }
            resolve(null);
        }, timeoutMs);
        list.push(w);
        _ultWaiters.set(file, list);
    });
}
function _pumpQueue() {
    if (_prewarmRunning) return;
    const next = _prewarmQueue.shift();
    if (!next) return;
    _prewarmRunning = true;
    fetch(new URL(`../assets/ult/${next}`, import.meta.url).href)
        .then(r => r.ok ? r.blob() : Promise.reject(new Error('HTTP ' + r.status)))
        .then(b => { _prewarmed.set(next, URL.createObjectURL(b)); _notifyPrewarm(next); })
        .catch(() => { _prewarmed.delete(next); _notifyPrewarm(next); })
        .finally(() => { _prewarmRunning = false; _pumpQueue(); });
}
// 参战优先：战斗开始时按参战名单重排队列（名单外的排尾部）。
//   匹配走 resolveUltCutinKey（角色名→key→spec.file），与播放时同一套判据，保证「本局真会放的片源」一定排在最前。
export function setUltPreloadPriorities(unitNames) {
    _enqueueAll();
    const activeFiles = new Set();
    for (const n of (unitNames || [])) {
        const spec = ULT_CUTIN_SPECS[resolveUltCutinKey(n)];
        if (spec && spec.file) activeFiles.add(spec.file);
    }
    _prewarmQueue.sort((a, b) => (activeFiles.has(a) ? 0 : 1) - (activeFiles.has(b) ? 0 : 1));
    _pumpQueue();
}
_enqueueAll();
_pumpQueue();
// 读取片源预载三态：undefined=未入队/失败可重试 · null=排队或下载中 · string=可用 blobURL
export function getPrewarmedUrl(file) {
    return _prewarmed.get(file);
}