// fx/626-ult-cutin.js — 能量奥义全屏角色出招动画（华丽面板「奥义·全屏动画」开关控制，默认打开）
// 预估字节数：约 51 KB
// V2.7.0 | 2026-12-30 接入第三批 6 位强精英奥义片源（宋青书/胖远桥/成昆/鹿杖客/鹤笔翁/寒离飒，走通用能量奥义、大字显示角色名）；
// V2.6.0 | 2026-12-30 接入后补 6 条奥义片源（小昭·姊/炎魔狮王/魔化谢逊/周芷若/灭绝师太/张三丰）并按成片动作校时；
//          删除 4 个从未生成的通用职业占位片源（gen-*.mp4，普通角色回落旧光环，不再每局 404）；
//          片子还没预载完时先插队并最多等 2s 再播，等不到才跳过（不再一刀切秒跳过）。
// V2.0.0 | 2026-12-29 重做：废除纯文字+通用光效假动画，改为「角色实际出招视频 + 角色主题技能叠加特效」。
//          专属角色用各自出招片段（绝不拿别的角色脸顶替）；视频播放完毕（或点击跳过 / 快进打断 / 超时）后才放行伤害演出。
export const VER = 'fx/626-ult-cutin.js V2.7.0';

import { GlobalStore } from '../infra/104-global-store.js';
import { getPerfParam } from '../core/223-perf-params.js';

// ── 奥义片源与演出配置 ──
// win: [起播秒, 收势秒]（裁掉生成片头尾多余静止段）；rateMul: 叠在倍速表上的速率；
// titleMode: 'skill' 大字显示招式名（专属）；'name' 大字显示角色名（通用奥义，避免通用名与片源动作错位）；
// fx: 以「视频时间秒」为锚点的叠加特效（slash 月牙斩 / ring 冲击环 / beam 天降光柱 / web 蛛网 / butterfly 灵蝶 / roar 咆哮声波 / flame 火柱）。
const ULT_CUTIN_SPECS = {
    zhang: {
        file: 'zhangwuji.mp4', titleMode: 'skill', fallbackTitle: '九阳大成', label: '张无忌 · 奥义',
        win: [0.05, 3.78], rateMul: 1, titleAt: 2.52,
        palette: { c1: '#ffd76a', c2: '#7dd3fc', flash: '255,244,210' },
        fx: [
            { kind: 'slash', at: 0.56, dur: 0.42, angle: -2.62, sweep: 1.8, radius: 370, thick: 30, dir: 1, color: '#aaefff' },
            { kind: 'slash', at: 1.22, dur: 0.42, angle: 0.30, sweep: 1.6, radius: 390, thick: 26, dir: -1, color: '#ffe296' },
            { kind: 'slash', at: 1.98, dur: 0.46, angle: -1.10, sweep: 3.1, radius: 430, thick: 34, dir: 1, color: '#96e4ff' },
            { kind: 'slash', at: 2.50, dur: 0.48, angle: -0.18, sweep: 3.32, radius: 455, thick: 38, dir: 1, color: '#ffe696' },
            { kind: 'ring', at: 0.62, dur: 0.62, maxR: 330, color: '#c8ecff' },
            { kind: 'ring', at: 2.05, dur: 0.62, maxR: 400, color: '#aae4ff' },
            { kind: 'ring', at: 2.55, dur: 0.62, maxR: 600, color: '#ffda78' },
            { kind: 'ring', at: 2.68, dur: 0.62, maxR: 430, color: '#8cdcff' },
            { kind: 'flash', at: 0.62, dur: 0.36, alpha: 0.28, color: '255,255,255' },
            { kind: 'flash', at: 2.05, dur: 0.30, alpha: 0.30, color: '210,240,255' },
            { kind: 'flash', at: 2.55, dur: 0.36, alpha: 0.72, color: '255,244,210' }
        ],
        shake: [[0.62, 14], [1.28, 7], [2.05, 12], [2.55, 16]],
        slow: [2.35, 3.10, 0.74]
    },
    wei: {
        file: 'weiyixiao.mp4', titleMode: 'skill', fallbackTitle: '青翼幻影', label: '韦一笑 · 奥义',
        win: [0.05, 4.25], rateMul: 1.05, titleAt: 2.62,
        palette: { c1: '#c4b5fd', c2: '#67e8f9', flash: '205,190,255' },
        fx: [
            { kind: 'slash', at: 1.20, dur: 0.34, angle: -2.5, sweep: 1.6, radius: 340, thick: 22, dir: 1, color: '#c4b5fd' },
            { kind: 'slash', at: 1.86, dur: 0.32, angle: -0.5, sweep: 1.7, radius: 390, thick: 20, dir: -1, color: '#67e8f9' },
            { kind: 'slash', at: 2.55, dur: 0.44, angle: -2.8, sweep: 3.2, radius: 440, thick: 32, dir: 1, color: '#a78bfa' },
            { kind: 'slash', at: 2.72, dur: 0.46, angle: 0.2, sweep: 2.9, radius: 430, thick: 26, dir: -1, color: '#67e8f9' },
            { kind: 'ring', at: 2.62, dur: 0.65, maxR: 540, color: '#c4b5fd' },
            { kind: 'ring', at: 2.98, dur: 0.6, maxR: 430, color: '#67e8f9' },
            { kind: 'flash', at: 2.62, dur: 0.34, alpha: 0.5, color: '216,190,255' }
        ],
        shake: [[1.2, 8], [2.62, 14], [3.0, 12]],
        slow: [2.45, 3.25, 0.78]
    },
    sis: {
        file: 'xiaozhao-sister.mp4', titleMode: 'skill', fallbackTitle: '蝶附·双飞', label: '小昭·姊 · 奥义',
        win: [0.05, 4.55], rateMul: 1, titleAt: 3.02,
        palette: { c1: '#ffaad4', c2: '#a5f3fc', flash: '255,220,240' },
        fx: [
            { kind: 'butterfly', at: 1.35, dur: 2.9, count: 22 },
            { kind: 'ring', at: 1.55, dur: 0.75, maxR: 280, color: '#ffaad4' },
            { kind: 'butterfly', at: 2.85, dur: 1.65, count: 32 },
            { kind: 'ring', at: 2.98, dur: 0.75, maxR: 580, color: '#ffaad4' },
            { kind: 'ring', at: 3.30, dur: 0.8, maxR: 480, color: '#a5f3fc' },
            { kind: 'flash', at: 2.98, dur: 0.46, alpha: 0.55, color: '255,225,245' }
        ],
        shake: [[2.98, 12], [3.35, 9]],
        slow: [2.85, 3.55, 0.78]
    },
    mei: {
        file: 'xiaozhao-brother.mp4', titleMode: 'skill', fallbackTitle: '天罗地网', label: '小昭·妹 · 奥义',
        win: [0.05, 4.35], rateMul: 1.05, titleAt: 2.92,
        palette: { c1: '#fb7185', c2: '#f8fafc', flash: '255,195,205' },
        fx: [
            { kind: 'slash', at: 1.05, dur: 0.32, angle: -2.4, sweep: 1.5, radius: 350, thick: 18, dir: 1, color: '#fb7185' },
            { kind: 'slash', at: 1.52, dur: 0.32, angle: -0.4, sweep: 1.5, radius: 370, thick: 18, dir: -1, color: '#f8fafc' },
            { kind: 'web', at: 2.72, dur: 1.25, c1: '#fb7185', c2: '#ffe4e6' },
            { kind: 'slash', at: 2.92, dur: 0.44, angle: -2.7, sweep: 3.2, radius: 440, thick: 24, dir: 1, color: '#fb7185' },
            { kind: 'slash', at: 3.10, dur: 0.44, angle: 0.3, sweep: 3.0, radius: 430, thick: 22, dir: -1, color: '#fda4af' },
            { kind: 'ring', at: 2.92, dur: 0.65, maxR: 540, color: '#fb7185' },
            { kind: 'flash', at: 2.88, dur: 0.30, alpha: 0.34, color: '255,185,198' }
        ],
        shake: [[1.05, 7], [2.8, 9], [2.95, 15]],
        slow: [2.72, 3.55, 0.78]
    },
    kongzhi: {
        file: 'kongzhi.mp4', titleMode: 'skill', fallbackTitle: '醍醐灌顶', label: '空智 · 奥义',
        win: [0.05, 4.40], rateMul: 1.0, titleAt: 2.58,
        palette: { c1: '#ffe08a', c2: '#ffb347', flash: '255,240,185' },
        fx: [
            { kind: 'ring', at: 1.45, dur: 0.9, maxR: 300, color: '#ffe08a' },
            { kind: 'beam', at: 2.30, dur: 1.5, x: 0.30, width: 44, color: '#ffe08a' },
            { kind: 'beam', at: 2.46, dur: 1.5, x: 0.50, width: 70, color: '#fff2b2' },
            { kind: 'beam', at: 2.62, dur: 1.5, x: 0.70, width: 44, color: '#ffb347' },
            { kind: 'ring', at: 2.52, dur: 0.85, maxR: 560, color: '#ffe08a' },
            { kind: 'ring', at: 2.92, dur: 0.85, maxR: 480, color: '#ffb347' },
            { kind: 'flash', at: 2.50, dur: 0.5, alpha: 0.46, color: '255,244,200' }
        ],
        shake: [[2.45, 9], [2.95, 11]],
        slow: [2.28, 3.15, 0.82]
    },
    blaze: {
        file: 'blaze-lion.mp4', titleMode: 'skill', fallbackTitle: '炎爆·过载', label: '炎魔狮王 · 奥义',
        win: [0.05, 4.45], rateMul: 1, titleAt: 2.96,
        palette: { c1: '#ff7a18', c2: '#ffd166', flash: '255,205,110' },
        fx: [
            { kind: 'slash', at: 1.45, dur: 0.42, angle: -2.6, sweep: 2.0, radius: 410, thick: 44, dir: 1, color: '#ff7a18' },
            { kind: 'roar', at: 2.02, dur: 0.85, maxR: 500 },
            { kind: 'flame', at: 2.00, dur: 1.5, count: 9 },
            { kind: 'ring', at: 2.98, dur: 0.7, maxR: 600, color: '#ff7a18' },
            { kind: 'ring', at: 3.20, dur: 0.7, maxR: 500, color: '#ffd166' },
            { kind: 'ring', at: 3.42, dur: 0.7, maxR: 640, color: '#ff5500' },
            { kind: 'flash', at: 2.96, dur: 0.42, alpha: 0.68, color: '255,190,90' },
            { kind: 'flash', at: 3.40, dur: 0.35, alpha: 0.45, color: '255,160,60' }
        ],
        shake: [[1.48, 12], [2.05, 21], [2.98, 16], [3.42, 12]],
        slow: [2.82, 3.50, 0.76]
    },
    demon: {
        file: 'demon-xiexun.mp4', titleMode: 'skill', fallbackTitle: '魔化狂潮', label: '魔化谢逊 · 奥义',
        win: [0.05, 4.35], rateMul: 1, titleAt: 2.58,
        palette: { c1: '#c084fc', c2: '#f43f5e', flash: '224,175,255' },
        fx: [
            { kind: 'roar', at: 0.95, dur: 0.9, maxR: 460 },
            { kind: 'slash', at: 1.45, dur: 0.36, angle: -2.5, sweep: 1.8, radius: 390, thick: 32, dir: 1, color: '#c084fc' },
            { kind: 'slash', at: 1.85, dur: 0.36, angle: -0.5, sweep: 1.8, radius: 410, thick: 32, dir: -1, color: '#f43f5e' },
            { kind: 'roar', at: 2.52, dur: 1.15, maxR: 680 },
            { kind: 'ring', at: 2.55, dur: 0.7, maxR: 580, color: '#f43f5e' },
            { kind: 'flash', at: 2.52, dur: 0.4, alpha: 0.58, color: '215,160,255' }
        ],
        shake: [[0.95, 12], [1.45, 10], [2.52, 20], [2.75, 14]],
        slow: [2.45, 3.15, 0.78]
    },
    // ── 三大精英（走通用能量奥义「职业精进/固守」但也配专属出招片，大字显示角色名）──
    zhouzhiruo: {
        file: 'zhouzhiruo.mp4', titleMode: 'name', label: '周芷若 · 奥义',
        win: [0.05, 4.55], rateMul: 1, titleAt: 3.0,
        palette: { c1: '#5eead4', c2: '#d1fae5', flash: '205,255,240' },
        fx: [
            { kind: 'slash', at: 0.55, dur: 0.36, angle: -2.5, sweep: 1.7, radius: 360, thick: 20, dir: 1, color: '#5eead4' },
            { kind: 'slash', at: 1.02, dur: 0.40, angle: -1.2, sweep: 2.6, radius: 420, thick: 26, dir: 1, color: '#a7f3d0' },
            { kind: 'web', at: 1.35, dur: 1.8, c1: '#34d399', c2: '#ecfdf5' },
            { kind: 'slash', at: 2.15, dur: 0.40, angle: -0.4, sweep: 2.6, radius: 430, thick: 26, dir: -1, color: '#5eead4' },
            { kind: 'ring', at: 2.95, dur: 0.7, maxR: 580, color: '#5eead4' },
            { kind: 'ring', at: 3.25, dur: 0.7, maxR: 440, color: '#a7f3d0' },
            { kind: 'flash', at: 2.95, dur: 0.42, alpha: 0.5, color: '205,255,240' }
        ],
        shake: [[1.02, 8], [2.15, 10], [2.95, 15]],
        slow: [2.75, 3.50, 0.8]
    },
    miejue: {
        file: 'miejue.mp4', titleMode: 'name', label: '灭绝师太 · 奥义',
        win: [0.05, 3.55], rateMul: 1.05, titleAt: 2.45,
        palette: { c1: '#e2e8f0', c2: '#93c5fd', flash: '235,245,255' },
        fx: [
            { kind: 'slash', at: 0.50, dur: 0.30, angle: -1.55, sweep: 1.5, radius: 350, thick: 14, dir: 1, color: '#e2e8f0' },
            { kind: 'slash', at: 1.35, dur: 0.34, angle: -2.7, sweep: 2.2, radius: 410, thick: 20, dir: 1, color: '#bfdbfe' },
            { kind: 'beam', at: 1.95, dur: 1.2, x: 0.5, width: 56, color: '#e2e8f0' },
            { kind: 'slash', at: 2.40, dur: 0.44, angle: -1.57, sweep: 3.1, radius: 450, thick: 30, dir: 1, color: '#e2e8f0' },
            { kind: 'ring', at: 2.45, dur: 0.7, maxR: 580, color: '#e2e8f0' },
            { kind: 'ring', at: 2.62, dur: 0.65, maxR: 460, color: '#93c5fd' },
            { kind: 'flash', at: 2.42, dur: 0.42, alpha: 0.5, color: '235,245,255' }
        ],
        shake: [[1.35, 8], [2.42, 18], [2.65, 10]],
        slow: [2.25, 2.95, 0.78]
    },
    zhangsanfeng: {
        file: 'zhangsanfeng.mp4', titleMode: 'name', label: '张三丰 · 奥义',
        win: [0.05, 4.50], rateMul: 1, titleAt: 2.52,
        palette: { c1: '#fcd34d', c2: '#67e8f9', flash: '255,245,210' },
        fx: [
            { kind: 'ring', at: 1.20, dur: 0.8, maxR: 300, color: '#fcd34d' },
            { kind: 'ring', at: 1.85, dur: 0.8, maxR: 440, color: '#fcd34d' },
            { kind: 'beam', at: 2.40, dur: 1.2, x: 0.5, width: 60, color: '#e0f2fe' },
            { kind: 'ring', at: 2.52, dur: 0.8, maxR: 600, color: '#fcd34d' },
            { kind: 'ring', at: 3.02, dur: 0.8, maxR: 520, color: '#67e8f9' },
            { kind: 'flash', at: 2.48, dur: 0.42, alpha: 0.55, color: '255,245,210' }
        ],
        shake: [[1.25, 6], [2.48, 13], [3.02, 10]],
        slow: [2.30, 3.10, 0.78]
    },
    xiexun: {
        file: 'xiexun-roar.mp4', titleMode: 'name', label: '金毛狮王 · 奥义',
        win: [0.10, 4.20], rateMul: 1, titleAt: 2.65,
        palette: { c1: '#ffd166', c2: '#fb923c', flash: '255,225,150' },
        fx: [
            { kind: 'roar', at: 1.20, dur: 1.1, maxR: 560 },
            { kind: 'roar', at: 2.30, dur: 1.1, maxR: 660 },
            { kind: 'ring', at: 2.60, dur: 0.7, maxR: 560, color: '#ffd166' },
            { kind: 'flash', at: 2.30, dur: 0.38, alpha: 0.5, color: '255,230,160' }
        ],
        shake: [[1.20, 12], [2.30, 18]],
        slow: [2.20, 2.95, 0.8]
    },
    // ── 第三批强精英（走通用能量奥义「职业精进/固守/凌空/追击」也配专属出招片，大字显示角色名）──
    songqingshu: {
        file: 'songqingshu.mp4', titleMode: 'name', label: '宋青书 · 奥义',
        win: [0.05, 4.55], rateMul: 1, titleAt: 2.95,
        palette: { c1: '#dbeafe', c2: '#7dd3fc', flash: '225,245,255' },
        fx: [
            { kind: 'slash', at: 1.48, dur: 0.36, angle: -2.5, sweep: 1.7, radius: 360, thick: 22, dir: 1, color: '#e0f2fe' },
            { kind: 'slash', at: 1.95, dur: 0.40, angle: -1.1, sweep: 2.6, radius: 420, thick: 26, dir: 1, color: '#bae6fd' },
            { kind: 'web', at: 2.35, dur: 1.5, c1: '#7dd3fc', c2: '#f0f9ff' },
            { kind: 'slash', at: 2.95, dur: 0.44, angle: -0.3, sweep: 2.8, radius: 440, thick: 30, dir: -1, color: '#e0f2fe' },
            { kind: 'ring', at: 2.0, dur: 0.65, maxR: 420, color: '#bae6fd' },
            { kind: 'ring', at: 3.0, dur: 0.7, maxR: 580, color: '#e0f2fe' },
            { kind: 'flash', at: 2.98, dur: 0.42, alpha: 0.5, color: '225,245,255' }
        ],
        shake: [[1.98, 10], [3.0, 15]],
        slow: [2.8, 3.5, 0.8]
    },
    pangyuanqiao: {
        file: 'pangyuanqiao.mp4', titleMode: 'name', label: '胖远桥 · 奥义',
        win: [0.05, 4.55], rateMul: 1, titleAt: 2.5,
        palette: { c1: '#fbbf24', c2: '#b45309', flash: '255,228,170' },
        fx: [
            { kind: 'beam', at: 1.05, dur: 0.7, x: 0.5, width: 64, color: '#fde68a' },
            { kind: 'ring', at: 1.45, dur: 0.65, maxR: 430, color: '#fbbf24' },
            { kind: 'flash', at: 1.45, dur: 0.34, alpha: 0.42, color: '255,232,180' },
            { kind: 'ring', at: 2.55, dur: 0.75, maxR: 620, color: '#fbbf24' },
            { kind: 'ring', at: 2.8, dur: 0.7, maxR: 500, color: '#f59e0b' },
            { kind: 'flash', at: 2.55, dur: 0.42, alpha: 0.62, color: '255,225,165' }
        ],
        shake: [[1.45, 14], [2.55, 20], [2.82, 12]],
        slow: [2.35, 3.05, 0.78]
    },
    chengkun: {
        file: 'chengkun.mp4', titleMode: 'name', label: '成昆 · 奥义',
        win: [0.05, 4.45], rateMul: 1, titleAt: 2.95,
        palette: { c1: '#c084fc', c2: '#fbbf24', flash: '225,190,255' },
        fx: [
            { kind: 'ring', at: 2.0, dur: 0.6, maxR: 260, color: '#c084fc' },
            { kind: 'flash', at: 2.0, dur: 0.3, alpha: 0.3, color: '225,190,255' },
            { kind: 'beam', at: 2.95, dur: 0.9, x: 0.5, width: 56, color: '#c084fc' },
            { kind: 'ring', at: 2.95, dur: 0.7, maxR: 600, color: '#c084fc' },
            { kind: 'ring', at: 3.18, dur: 0.7, maxR: 480, color: '#fbbf24' },
            { kind: 'flash', at: 2.95, dur: 0.42, alpha: 0.6, color: '225,190,255' }
        ],
        shake: [[2.0, 8], [2.95, 18], [3.2, 10]],
        slow: [2.78, 3.45, 0.8]
    },
    luzhangke: {
        file: 'luzhangke.mp4', titleMode: 'name', label: '鹿杖客 · 奥义',
        win: [0.05, 4.55], rateMul: 1.05, titleAt: 3.35,
        palette: { c1: '#7dd3fc', c2: '#bfdbfe', flash: '215,240,255' },
        fx: [
            { kind: 'ring', at: 2.15, dur: 0.75, maxR: 300, color: '#7dd3fc' },
            { kind: 'beam', at: 3.35, dur: 0.9, x: 0.5, width: 58, color: '#bfdbfe' },
            { kind: 'ring', at: 3.45, dur: 0.75, maxR: 600, color: '#7dd3fc' },
            { kind: 'ring', at: 3.65, dur: 0.7, maxR: 470, color: '#bae6fd' },
            { kind: 'flash', at: 3.42, dur: 0.42, alpha: 0.55, color: '215,240,255' }
        ],
        shake: [[2.15, 8], [3.42, 16], [3.68, 10]],
        slow: [3.2, 3.85, 0.78]
    },
    hebiweng: {
        file: 'hebiweng.mp4', titleMode: 'name', label: '鹤笔翁 · 奥义',
        win: [0.05, 4.55], rateMul: 1, titleAt: 3.55,
        palette: { c1: '#7dd3fc', c2: '#fbbf24', flash: '220,240,255' },
        fx: [
            { kind: 'ring', at: 2.0, dur: 0.7, maxR: 280, color: '#fbbf24' },
            { kind: 'flash', at: 3.5, dur: 0.36, alpha: 0.4, color: '220,240,255' },
            { kind: 'ring', at: 3.5, dur: 0.7, maxR: 520, color: '#7dd3fc' },
            { kind: 'ring', at: 3.95, dur: 0.75, maxR: 620, color: '#bfdbfe' },
            { kind: 'flash', at: 3.92, dur: 0.42, alpha: 0.58, color: '220,240,255' }
        ],
        shake: [[3.5, 12], [3.95, 17]],
        slow: [3.35, 4.0, 0.8]
    },
    hanlisa: {
        file: 'hanlisa.mp4', titleMode: 'name', label: '寒离飒 · 奥义',
        win: [0.05, 4.25], rateMul: 1, titleAt: 2.55,
        palette: { c1: '#ffd36e', c2: '#bfe4ff', flash: '255,240,210' },
        fx: [
            { kind: 'slash', at: 0.95, dur: 0.36, angle: -2.4, sweep: 1.8, radius: 380, thick: 28, dir: 1, color: '#ffd36e' },
            { kind: 'slash', at: 1.42, dur: 0.36, angle: -0.5, sweep: 1.8, radius: 390, thick: 26, dir: -1, color: '#bfe4ff' },
            { kind: 'ring', at: 2.1, dur: 0.7, maxR: 380, color: '#ffd36e' },
            { kind: 'ring', at: 2.55, dur: 0.75, maxR: 560, color: '#bfe4ff' },
            { kind: 'ring', at: 2.95, dur: 0.8, maxR: 640, color: '#ffd36e' },
            { kind: 'flash', at: 2.55, dur: 0.4, alpha: 0.5, color: '255,240,210' },
            { kind: 'flash', at: 2.96, dur: 0.36, alpha: 0.42, color: '235,245,255' }
        ],
        shake: [[0.95, 8], [2.55, 14], [2.96, 16]],
        slow: [2.75, 3.4, 0.8]
    },

};

function _normName(name) {
    return String(name || '').replace(/\s+/g, '');
}

// 按单位身份 / 招式名解析片源（身份判断与 modules/373 及各专属奥义注册判据同源）
export function resolveUltCutinKey(unitOrName, skillName) {
    const u = (unitOrName && typeof unitOrName === 'object') ? unitOrName : null;
    const name = _normName(u ? u.name : unitOrName);
    const skill = String(skillName || '');
    const flag = (k) => {
        try { return !!(u && (u[k] || (u.state && u.state[k]))); } catch (e) { return false; }
    };

    if (skill.includes('九阳大成') || name.includes('张无忌') || flag('isZhang')) return 'zhang';
    if (skill.includes('青翼幻影') || name.includes('韦一笑') || flag('isWei')) return 'wei';
    if (skill.includes('天罗地网') || name.includes('小昭·妹') || name.includes('小昭妹') || flag('isXiaoZhaoBrother')) return 'mei';
    if (skill.includes('蝶附') || name.includes('小昭·姊') || name.includes('小昭姊') || flag('isXiaoZhaoSister')) return 'sis';
    if (skill.includes('醍醐灌顶') || name.includes('空智') || flag('isKongZhi')) return 'kongzhi';
    if (skill.includes('炎爆') || name === '炎魔狮王') return 'blaze';
    if (skill.includes('魔化狂潮') || name === '魔化谢逊') return 'demon';
    if (name === '金毛狮王谢逊' || name === '金毛狮王') return 'xiexun';
    // 第三批强精英走通用能量奥义（职业精进/固守/凌空/追击）时也出各自专属出招片（按身份判，不认招式名）
    // 注：宋青书也有「九阴白骨爪」，必须先按身份认人，避免被下方周芷若的招式名判断抢走
    if (name.includes('宋青书') || flag('isSongQingshu')) return 'songqingshu';
    if (name.includes('胖远桥') || flag('isPangYuanQiao')) return 'pangyuanqiao';
    if (name.includes('成昆') || flag('isChengKun')) return 'chengkun';
    if (name.includes('鹿杖客') || flag('isLuZhangKe')) return 'luzhangke';
    if (name.includes('鹤笔翁') || flag('isHeBiWeng')) return 'hebiweng';
    if (name.includes('寒离飒') || flag('isHanLiSa')) return 'hanlisa';
    // 三大精英走通用能量奥义（职业精进/固守等）时也出各自专属出招片（按身份判，不认招式名）
    if ((skill.includes('九阴白骨爪') && !name) || name.includes('周芷若') || flag('isZhouZhiruo')) return 'zhouzhiruo';
    if (skill.includes('灭绝') || name.includes('灭绝师太') || flag('isMieJueShiTai')) return 'miejue';
    if (skill.includes('太极') || name.includes('张三丰') || flag('isZhangSanfeng')) return 'zhangsanfeng';

    // 其余角色无专属片源 → null（showUltCutin 直接返回 false，回落旧的光环/横幅演出）
    return null;
}

function _rgba(hex, a) {
    const h = String(hex || '#ffd76a').replace('#', '');
    const full = h.length === 3 ? h.split('').map(x => x + x).join('') : h;
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return `rgba(255,215,106,${a})`;
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);

function _drawSlash(ctx, W, H, f, vt, c2) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    const cx = W * 0.5, cy = H * 0.52;
    const visible = f.sweep * easeOut(clamp(p * 2.1));
    const fade = clamp(1 - (p - 0.58) / 0.42);
    const a0 = f.angle, a1 = a0 + visible, N = 42, outer = [], inner = [];
    for (let i = 0; i <= N; i++) {
        const u = i / N, a = a0 + (a1 - a0) * u;
        const taper = Math.sin(Math.PI * clamp((u - 0.03) / 0.94));
        const th = f.thick * Math.pow(Math.max(0, taper), 0.65);
        const rr = f.radius + Math.sin(u * Math.PI) * 12 * (f.dir || 1);
        outer.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
        inner.push([cx + Math.cos(a) * (rr - th), cy + Math.sin(a) * (rr - th)]);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade;
    const g = ctx.createLinearGradient(cx - f.radius, cy - f.radius, cx + f.radius, cy + f.radius);
    g.addColorStop(0, 'rgba(255,255,255,.98)');
    g.addColorStop(0.38, f.color || c2);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.shadowColor = f.color || c2;
    ctx.shadowBlur = 30;
    ctx.beginPath();
    outer.forEach((pt, i) => (i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
    for (let i = inner.length - 1; i >= 0; i--) ctx.lineTo(inner[i][0], inner[i][1]);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = fade * 0.9;
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.lineWidth = 1.6;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
        const u = i / N, a = a0 + (a1 - a0) * u;
        const rr = f.radius + Math.sin(u * Math.PI) * 12 * (f.dir || 1) - f.thick * 0.34 * Math.sin(Math.PI * clamp((u - 0.03) / 0.94));
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
}

function _drawRing(ctx, W, H, f, vt) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - p) * 0.85;
    ctx.strokeStyle = f.color || '#ffffff';
    ctx.lineWidth = lerp(11, 1.5, p);
    ctx.shadowColor = f.color || '#ffffff';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.5, f.maxR * easeOut(p), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
}

function _drawFlash(ctx, W, H, f, vt) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(${f.color || '255,255,255'},${(Math.sin(p * Math.PI) * (f.alpha || 0.5)).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
}

function _drawBeam(ctx, W, H, f, vt, c1) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    const a = Math.sin(Math.PI * clamp(p * 1.25)) * clamp(1 - p * 0.4);
    const x = W * f.x, w = f.width * (0.6 + 0.4 * easeOut(clamp(p * 3)));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a;
    const g = ctx.createLinearGradient(x - w * 2.2, 0, x + w * 2.2, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.35, f.color || c1);
    g.addColorStop(0.5, '#ffffff');
    g.addColorStop(0.65, f.color || c1);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.shadowColor = f.color || c1;
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.45, 0);
    ctx.lineTo(x + w * 0.45, 0);
    ctx.lineTo(x + w * 1.7, H * 0.68);
    ctx.lineTo(x - w * 1.7, H * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function _drawWeb(ctx, W, H, f, vt, c1, c2) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    const cx = W * 0.5, cy = H * 0.48;
    const grow = easeOut(clamp(p * 2.2));
    const alpha = clamp(1 - Math.pow(p, 2.4));
    const spokes = 14;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = c2;
    ctx.shadowColor = c1;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * Math.PI * 2 + 0.13;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * 900 * grow, cy + Math.sin(a) * 900 * grow);
    }
    ctx.stroke();
    ctx.strokeStyle = c1;
    for (let ring = 1; ring <= 7; ring++) {
        const rr = (ring / 7) * 640 * grow;
        ctx.beginPath();
        for (let i = 0; i <= spokes; i++) {
            const a = ((i % spokes) / spokes) * Math.PI * 2 + 0.13;
            const nextA = (((i + 1) % spokes) / spokes) * Math.PI * 2 + 0.13;
            const rNext = rr * (0.88 + 0.12 * Math.sin(i * 2.7 + ring));
            const x0 = cx + Math.cos(a) * rr, y0 = cy + Math.sin(a) * rr;
            const xm = cx + Math.cos((a + nextA) / 2) * rr * 0.86, ym = cy + Math.sin((a + nextA) / 2) * rr * 0.86;
            const x1 = cx + Math.cos(nextA) * rNext, y1 = cy + Math.sin(nextA) * rNext;
            if (i === 0) ctx.moveTo(x0, y0);
            ctx.quadraticCurveTo(xm, ym, x1, y1);
        }
        ctx.stroke();
    }
    ctx.restore();
}

function _drawButterfly(ctx, x, y, size, rot, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.ellipse(-size * 0.48, -size * 0.25, size * 0.5, size * 0.32, -0.5, 0, Math.PI * 2);
    ctx.ellipse(size * 0.48, -size * 0.25, size * 0.5, size * 0.32, 0.5, 0, Math.PI * 2);
    ctx.ellipse(-size * 0.32, size * 0.28, size * 0.3, size * 0.22, 0.5, 0, Math.PI * 2);
    ctx.ellipse(size * 0.32, size * 0.28, size * 0.3, size * 0.22, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function _drawButterflies(ctx, W, H, f, vt, c1, c2) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const count = f.count || 22;
    for (let i = 0; i < count; i++) {
        const ph = (p * 1.15 + (i * 0.137) % 1) % 1;
        const life = Math.sin(ph * Math.PI);
        const a = i * 2.399 + ph * 2.6;
        const rad = 50 + ph * (260 + (i % 5) * 45);
        const x = W * 0.5 + Math.cos(a) * rad;
        const y = H * 0.52 + Math.sin(a) * rad * 0.72 - ph * 160;
        const flap = 0.55 + 0.45 * Math.abs(Math.sin(vt * 14 + i));
        _drawButterfly(ctx, x, y, (12 + (i % 4) * 5) * flap, Math.sin(a) * 0.5, i % 2 ? c1 : c2, life * 0.9);
    }
    ctx.restore();
}

function _drawRoar(ctx, W, H, f, vt, c1, c2) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    const cx = W * 0.5, cy = H * 0.5;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4; k++) {
        const q = (p + k * 0.22) % 1;
        const r = f.maxR * easeOut(q) * 0.85 + 20;
        ctx.globalAlpha = (1 - q) * (1 - p) * 0.85;
        ctx.strokeStyle = k % 2 ? c2 : c1;
        ctx.lineWidth = lerp(16, 3, q);
        ctx.shadowColor = c1;
        ctx.shadowBlur = 24;
        ctx.beginPath();
        for (let i = 0; i <= 64; i++) {
            const a = (i / 64) * Math.PI * 2;
            const jag = 1 + 0.035 * Math.sin(a * 9 + k * 3);
            const x = cx + Math.cos(a) * r * jag, y = cy + Math.sin(a) * r * jag * 0.92;
            i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
    }
    ctx.restore();
}

function _drawFlames(ctx, W, H, f, vt, c1, c2) {
    const p = seg(vt, f.at, f.at + f.dur);
    if (p <= 0 || p >= 1) return;
    const count = f.count || 9;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < count; i++) {
        const delay = (i % 3) * 0.12;
        const q = seg(p, delay, Math.min(1, delay + 0.62));
        if (q <= 0 || q >= 1) continue;
        const x = ((i + 0.5) / count) * W + Math.sin(i * 7) * 16;
        const h = (H * 0.55 + (i % 4) * 60) * Math.sin(q * Math.PI);
        const w = 28 + (i % 3) * 14;
        const g = ctx.createLinearGradient(0, H, 0, H - h);
        g.addColorStop(0, c1);
        g.addColorStop(0.55, c2);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = 0.78 * (1 - q);
        ctx.fillStyle = g;
        ctx.shadowColor = c1;
        ctx.shadowBlur = 28;
        ctx.beginPath();
        ctx.moveTo(x - w, H);
        ctx.quadraticCurveTo(x - w * 1.2, H - h * 0.55, x + Math.sin(vt * 20 + i) * 14, H - h);
        ctx.quadraticCurveTo(x + w * 1.2, H - h * 0.55, x + w, H);
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();
}

function _drawSpeedLines(ctx, W, H, t, dur, c1, c2) {
    const u = t / dur;
    const a = Math.max(seg(u, 0, 0.08) * (1 - seg(u, 0.16, 0.28)), 0.7 * seg(u, 0.64, 0.7) * (1 - seg(u, 0.76, 0.88)));
    if (a <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 30; i++) {
        const ang = (i / 30) * Math.PI * 2 + Math.sin(i * 3.7) * 0.14;
        const r0 = 175 + ((i * 47) % 110), len = (110 + ((i * 31) % 160)) * (0.6 + a * 0.6);
        const x0 = W * 0.5 + Math.cos(ang) * r0, y0 = H * 0.49 + Math.sin(ang) * r0 * 0.85;
        const x1 = W * 0.5 + Math.cos(ang) * (r0 + len), y1 = H * 0.49 + Math.sin(ang) * (r0 + len) * 0.85;
        ctx.strokeStyle = i % 3 === 0 ? _rgba(c1, a * 0.45) : _rgba(c2, a * 0.35);
        ctx.lineWidth = i % 4 === 0 ? 2.2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
    }
    ctx.restore();
}

function _drawMotes(ctx, W, H, u, dur, c1, c2) {
    const a = seg(u, 0.02, 0.15) * (1 - seg(u, 0.88, 1));
    if (a <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 54; i++) {
        const m1 = ((i * 73) % 97) / 97, m2 = ((i * 41) % 89) / 89;
        const ph = ((m1 + u * (0.5 + m2)) % 1);
        const rad = (60 + m2 * 260) * (0.45 + ph * 0.6);
        const ang = m1 * Math.PI * 2 + ph * 1.5;
        const x = W * 0.5 + Math.cos(ang) * rad;
        const y = H * 0.52 + Math.sin(ang) * rad * 0.7 - ph * 200;
        const life = Math.sin(ph * Math.PI);
        ctx.fillStyle = _rgba(i % 2 ? c1 : c2, a * 0.8 * life);
        ctx.shadowColor = c1;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(x, y, (0.9 + m1 * 2) * (0.5 + life * 0.7), 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

function _drawTitle(ctx, W, H, u, titleAtU, spec, text) {
    if (u < titleAtU) return;
    const p = seg(u, titleAtU, titleAtU + 0.1);
    const out = 1 - seg(u, 0.94, 1.0);
    const alpha = easeOut(p) * out;
    if (alpha <= 0.01) return;

    const cy = H * 0.84;
    const grad = ctx.createLinearGradient(0, cy - 150, 0, H);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.35, 'rgba(2,4,10,.58)');
    grad.addColorStop(1, 'rgba(0,0,0,.88)');
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = grad;
    ctx.fillRect(0, cy - 150, W, 170);

    ctx.translate(W * 0.5, cy);
    const sc = lerp(1.7, 1, easeOut(p));
    ctx.scale(sc, sc);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const bw = 420 * easeOut(p);
    const lg = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0)');
    lg.addColorStop(0.2, _rgba(spec.palette.c1, 0.85));
    lg.addColorStop(0.5, 'rgba(255,248,225,.95)');
    lg.addColorStop(0.8, _rgba(spec.palette.c1, 0.85));
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(-bw / 2, -58, bw, 1.5);
    ctx.fillRect(-bw / 2, 50, bw, 1.2);

    const label = spec.titleMode === 'skill' ? spec.label : '奥 义';
    ctx.font = '600 19px "STKaiti","KaiTi","Songti SC",serif';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(2,8,20,.9)';
    ctx.lineWidth = 5;
    ctx.strokeText(label, 0, -80);
    ctx.fillStyle = 'rgba(240,246,255,.98)';
    ctx.fillText(label, 0, -80);

    const chars = [...text];
    const fs = chars.length <= 4 ? 82 : (chars.length === 5 ? 70 : 60);
    const gap = 4;
    const total = chars.length * fs + (chars.length - 1) * gap;
    let x = -total / 2 + fs / 2;
    for (const ch of chars) {
        ctx.save();
        ctx.translate(x, 0);
        ctx.font = `900 ${fs}px "STKaiti","KaiTi","Songti SC","Noto Serif SC",serif`;
        ctx.strokeStyle = 'rgba(4,10,22,.95)';
        ctx.lineWidth = 11;
        ctx.strokeText(ch, 0, 4);
        ctx.strokeStyle = _rgba(spec.palette.c2, 0.9);
        ctx.lineWidth = 2.8;
        ctx.strokeText(ch, 0, 2);
        const tg = ctx.createLinearGradient(0, -fs * 0.55, 0, fs * 0.55);
        tg.addColorStop(0, '#fffdf0');
        tg.addColorStop(0.38, '#ffe68f');
        tg.addColorStop(0.7, '#ffb630');
        tg.addColorStop(1, '#f26b0c');
        ctx.fillStyle = tg;
        ctx.shadowColor = _rgba(spec.palette.c1, 0.9);
        ctx.shadowBlur = 22;
        ctx.fillText(ch, 0, 0);
        ctx.restore();
        x += fs + gap;
    }
    ctx.restore();
}

let _activeSession = null;

// 播放奥义全屏动画。返回 Promise<boolean>：true=本次播放完成（含手动跳过）；false=未播放（开关关/快进/片源不可用）。
export function showUltCutin(unitOrName, skillName, options = {}) {
    if (typeof document === 'undefined' || !document.body) return Promise.resolve(false);
    if (!GlobalStore.get('fxUltAnim')) return Promise.resolve(false);
    if (GlobalStore.get('fastForwardActive')) return Promise.resolve(false);
    if (typeof options.isCancelled === 'function' && options.isCancelled()) return Promise.resolve(false);

    // 同一时刻只留一层：新奥义先收掉旧层并结清旧 Promise，避免舞台队列卡住
    if (_activeSession) {
        try { _activeSession.finish(true); } catch (e) {}
        _activeSession = null;
    }

    const key = resolveUltCutinKey(unitOrName, skillName);
    const spec = ULT_CUTIN_SPECS[key];
    if (!spec) return Promise.resolve(false);
    const unitName = String((unitOrName && unitOrName.name) || unitOrName || '侠客').trim() || '侠客';
    const shortSkill = String(skillName || spec.fallbackTitle || '奥义')
        .replace(/^奥义\s*[·:：\-—]?\s*/, '').trim() || (spec.fallbackTitle || '奥义');
    const title = spec.titleMode === 'name' ? unitName : (shortSkill !== '奥义' ? shortSkill : spec.fallbackTitle);

    const speed = GlobalStore.get('speed') || 300;
    const baseRate = Math.max(0.5, getPerfParam('ultCutinRate', speed) || 1.35) * (spec.rateMul || 1);

    // V2.6.0 | 2026-12-30 未预载完不再秒跳过：把它插到预载队首、最多等 2s（多半正在收尾）——
    //   等到了照常播；等不到/失败才返回 false 不阻塞战斗（后台继续下，下次放奥义就能出）。
    const prewarmed = _prewarmed.get(spec.file);
    if (typeof prewarmed !== 'string') {
        return _waitPrewarmed(spec.file, 2000).then((url) => {
            if (!url) return false;
            if (GlobalStore.get('fastForwardActive')) return false;
            if (typeof options.isCancelled === 'function' && options.isCancelled()) return false;
            return showUltCutin(unitOrName, skillName, options);
        });
    }
    const videoUrl = prewarmed;   // blob URL：零请求秒开（V2.3.0）
    // 画布按播放入口层实际视口尺寸建（层宽上限 520 居中），避免把 520×900 拉伸成窄屏椭圆
    const W = Math.min(window.innerWidth || 390, 520), H = window.innerHeight || 844;

    return new Promise((resolve) => {
        // V2.4.0 慢网跳过：blob 未就绪（null=预加载进行中/undefined=失败）→ 不现拉不黑屏，战斗不阻塞。
        //   42KB/s 下现拉 1.5MB 要 36s>15s 兜底必被掐——跳过比黑屏 15 秒观感好；预加载完成后同片源秒出。
        if (!prewarmed) { resolve(false); return; }
        let done = false, raf = 0, loadTimer = 0, hardTimer = 0;
        const layer = document.createElement('div');
        layer.id = 'ultCutinLayer';
        layer.style.cssText = [
            'position:fixed', 'left:50%', 'top:0', 'transform:translateX(-50%)',
            'width:min(100vw,520px)', 'height:100vh', 'height:100dvh',
            'z-index:100060', 'overflow:hidden', 'background:#030305',
            'opacity:0', 'transition:opacity .18s ease-out', 'cursor:pointer'
        ].join(';');

        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:absolute;inset:0;will-change:transform;';
        const video = document.createElement('video');
        video.muted = true;
        video.defaultMuted = true;
        video.setAttribute('playsinline', '');
        video.setAttribute('webkit-playsinline', '');
        video.preload = 'auto';
        video.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
        wrap.appendChild(video);

        const cv = document.createElement('canvas');
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
        cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
        const ctx = cv.getContext('2d');

        const skipTip = document.createElement('div');
        skipTip.textContent = '轻触跳过';
        skipTip.style.cssText = 'position:absolute;right:14px;top:12px;z-index:4;color:rgba(255,235,200,.55);font-size:11px;letter-spacing:2px;padding:3px 8px;border:1px solid rgba(255,235,200,.18);border-radius:999px;background:rgba(0,0,0,.3);pointer-events:none;';

        layer.appendChild(wrap);
        layer.appendChild(cv);
        layer.appendChild(skipTip);

        const session = {
            finish: (played) => {
                if (done) return;
                done = true;
                if (_activeSession === session) _activeSession = null;
                cancelAnimationFrame(raf);
                clearTimeout(loadTimer);
                clearTimeout(hardTimer);
                try { video.pause(); } catch (e) {}
                layer.style.opacity = '0';
                setTimeout(() => {
                    layer.remove();
                    try { video.removeAttribute('src'); video.load(); } catch (e) {}
                }, 190);
                resolve(!!played);
            }
        };
        _activeSession = session;

        let started = false;
        const startPlayback = () => {
            if (started || done) return;
            started = true;
            clearTimeout(loadTimer);
            document.body.appendChild(layer);
            // 确保 layer 首次样式已应用再触发淡入
            requestAnimationFrame(() => { if (!done) layer.style.opacity = '1'; });

            const startT = spec.win[0], endT = spec.win[1];
            const wallDur = ((endT - startT) / baseRate) * 1000;
            hardTimer = setTimeout(() => session.finish(true), wallDur + 1800);

            const onReadyPlay = () => {
                if (done) return;
                try {
                    if (video.currentTime < startT || video.currentTime > endT) video.currentTime = startT;
                    video.playbackRate = baseRate;
                    const p = video.play();
                    // V2.2.0：慢网下元数据先到、数据流未跟上时 play() 会拒绝（readyState<2）——
                    //   旧版直接 finish(false) 掐掉整段动画（老板报「刚加载出来就被跳过」）。
                    //   现改为等数据就绪后重试，重试期间 loadTimer/hardTimer 照常兜底。
                    if (p && p.catch) p.catch(() => {
                        if (video.readyState >= 2) { session.finish(false); return; }
                        setTimeout(onReadyPlay, 250);
                    });
                } catch (e) { session.finish(false); }
            };
            if (video.readyState >= 1) onReadyPlay();
            else video.addEventListener('loadedmetadata', onReadyPlay, { once: true });

            const renderLoop = () => {
                if (done) return;
                if (GlobalStore.get('fastForwardActive') || (typeof options.isCancelled === 'function' && options.isCancelled())) {
                    session.finish(true);
                    return;
                }
                // 战斗暂停时同步暂停奥义动画，继续后原处接着播
                try {
                    if (GlobalStore.get('isPaused')) { if (!video.paused) video.pause(); }
                    else if (started && video.paused && !video.ended && (video.currentTime || 0) < endT && video.readyState >= 2) video.play().catch(() => {});
                } catch (e) {}
                if (!video.paused && !video.ended) {
                    const vt = video.currentTime || startT;
                    const dur = Math.max(0.4, endT - startT);
                    const t = clamp(vt - startT, 0, dur);
                    const u = clamp(t / dur);

                    // 倍速 + 招式爆发段慢放
                    let rate = baseRate;
                    if (spec.slow && vt >= spec.slow[0] && vt <= spec.slow[1]) rate = Math.max(0.45, baseRate * spec.slow[2]);
                    if (Math.abs(video.playbackRate - rate) > 0.03) {
                        try { video.playbackRate = rate; } catch (e) {}
                    }

                    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                    ctx.clearRect(0, 0, W, H);

                    // 镜头推近 + 震动
                    let zoom = 1.03 + 0.025 * Math.sin(seg(u, 0.05, 0.45) * Math.PI);
                    let shx = 0, shy = 0;
                    for (const [st, amp] of (spec.shake || [])) {
                        const q = seg(vt, st, st + 0.42);
                        if (q > 0 && q < 1) {
                            const a = amp * (1 - q) / baseRate;
                            shx += Math.sin(vt * 85) * a;
                            shy += Math.cos(vt * 71) * a * 0.8;
                        }
                    }
                    wrap.style.transform = `translate(${shx.toFixed(1)}px,${shy.toFixed(1)}px) scale(${zoom.toFixed(4)})`;

                    // 暗角压边，让叠加特效与角色都更突出
                    const vg = ctx.createRadialGradient(W * 0.5, H * 0.47, W * 0.38, W * 0.5, H * 0.5, H * 0.62);
                    vg.addColorStop(0, 'rgba(0,0,0,0)');
                    vg.addColorStop(0.72, 'rgba(0,0,0,.20)');
                    vg.addColorStop(1, 'rgba(0,0,0,.66)');
                    ctx.fillStyle = vg;
                    ctx.fillRect(0, 0, W, H);

                    _drawSpeedLines(ctx, W, H, t, dur, spec.palette.c1, spec.palette.c2);
                    _drawMotes(ctx, W, H, u, dur, spec.palette.c1, spec.palette.c2);

                    for (const f of spec.fx) {
                        if (f.kind === 'slash') _drawSlash(ctx, W, H, f, vt, spec.palette.c2);
                        else if (f.kind === 'ring') _drawRing(ctx, W, H, f, vt);
                        else if (f.kind === 'flash') _drawFlash(ctx, W, H, f, vt);
                        else if (f.kind === 'beam') _drawBeam(ctx, W, H, f, vt, spec.palette.c1);
                        else if (f.kind === 'web') _drawWeb(ctx, W, H, f, vt, spec.palette.c1, spec.palette.c2);
                        else if (f.kind === 'butterfly') _drawButterflies(ctx, W, H, f, vt, spec.palette.c1, spec.palette.c2);
                        else if (f.kind === 'roar') _drawRoar(ctx, W, H, f, vt, spec.palette.c1, spec.palette.c2);
                        else if (f.kind === 'flame') _drawFlames(ctx, W, H, f, vt, spec.palette.c1, spec.palette.c2);
                    }

                    _drawTitle(ctx, W, H, u, titleAtU(spec, dur, startT), spec, title);

                    if (video.ended || vt >= endT) {
                        session.finish(true);
                        return;
                    }
                }
                raf = requestAnimationFrame(renderLoop);
            };
            raf = requestAnimationFrame(renderLoop);
        };

        layer.addEventListener('click', () => session.finish(true));
        video.addEventListener('error', () => session.finish(false), { once: true });
        video.addEventListener('stalled', () => {
            // 长时间 stalled 才放弃，交给 hardTimer 兜底
        });

        // 本地相对路径加载，缓存命中几十毫秒内可播；慢网兜底 15s（预加载未完成时触发，
        //   1.5MB@122KB/s 需 ~12s——旧 3.5s 常被掐，老板报「加载不出来」。预加载 V2.1.0 后正常到不了这里）
        loadTimer = setTimeout(() => session.finish(false), 15000);
        video.addEventListener('loadeddata', startPlayback, { once: true });
        video.src = videoUrl;
        try { video.load(); } catch (e) { session.finish(false); }
    });
}

function titleAtU(spec, dur, startT) {
    const at = typeof spec.titleAt === 'number' ? spec.titleAt : (startT + dur * 0.7);
    return clamp((at - startT) / dur, 0.05, 0.85);
}

// 供预览/调试页或工具页直接列出全部片源配置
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
function _waitPrewarmed(file, timeoutMs) {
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

export function getUltCutinSpecMap() {
    return ULT_CUTIN_SPECS;
}
