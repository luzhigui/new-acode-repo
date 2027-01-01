// fx/627-ult-cutin-specs.js — 能量奥义片源/演出配置表 + 片源 key 解析（从 fx/626 按职责拆出）
// 预估字节数：约 15 KB
// V1.1.0 | 2027-01-01 T-UI-1 合并第三批：把远端 626 新增的 6 条强精英片源配置与 resolveUltCutinKey 判据并入 627
// V1.0.0 | 2027-01-01 T-UI-1：从 fx/626 拆出片源配置与 resolveUltCutinKey，626 及外部调用方经 re-export 保持原 API
export const VER = 'fx/627-ult-cutin-specs.js V1.1.0';
// ── 奥义片源与演出配置 ──
// win: [起播秒, 收势秒]（裁掉生成片头尾多余静止段）；rateMul: 叠在倍速表上的速率；
// titleMode: 'skill' 大字显示招式名（专属）；'name' 大字显示角色名（通用奥义，避免通用名与片源动作错位）；
// fx: 以「视频时间秒」为锚点的叠加特效（slash 月牙斩 / ring 冲击环 / beam 天降光柱 / web 蛛网 / butterfly 灵蝶 / roar 咆哮声波 / flame 火柱）。
export const ULT_CUTIN_SPECS = {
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
// 供预览/调试页或工具页直接列出全部片源配置（与旧 fx/626 的 getUltCutinSpecMap 同一对象）
export function getUltCutinSpecMap() {
    return ULT_CUTIN_SPECS;
}