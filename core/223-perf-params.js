// core/223-perf-params.js — 表现参数表（倍速表现统一配置）
// 所有「时间相关的表现参数」集中在此，各模块读这里，不再各写各的。
// 每项 × 每档：值 = 毫秒。档位 key = 该档位对应的 speed 值（与 ui/77speed-controls 一致）。
//   '800' = 0.5x 按钮 · '400' = 1 倍速（按钮全不亮）· '300' = 2x 按钮 · '150' = 4x 按钮 · '50' = 8x 按钮
export const VER = 'core/223-perf-params.js V1.6.2';

// 档位 key（按 speed 值升序 → 速度升序）
export const SPEED_TIER_KEYS = Object.freeze(['800', '400', '300', '150', '50']);

// 档位 → 按钮上的显示文字。唯一真源，UI 只读这里、不再各自硬编码。
//   本表的 key 是参数表的列名（'800'/'300'…），值是界面按钮上的文案（'0.5x'/'2x'…）——
//   两套名字长期以来对不上（'300' 是 2x 按钮、'150' 是 4x 按钮），每次读代码都要换算一次。
//   '400' 这一档没按钮：它是「取消所有倍速高亮」时的落点（比 2x 慢 1.33 倍）。
export const SPEED_TIER_LABELS = Object.freeze({
    '800': '0.5x',
    '400': '1x（无按钮）',
    '300': '2x',
    '150': '4x',
    '50':  '8x',
});

const DEFAULTS = {
  // ① 逐字文字（每字多少毫秒）。各档整体减半——同样倍速下打字速度是原来的两倍（老板 2026-11-04）。
  //   其他 17 项参数不动。面板的 applyStop 以 '300' 列当基准，基准自动变 9，慢/快/极快跟着按倍率缩放。
  charMs:        { '800': 20,   '400': 13,   '300': 9,   '150': 5,   '50': 3 },
  // ② 普通行行间隔（波动/计算/破防这类，玩家基本不看，压短）
  lineGap:       { '800': 70,   '400': 42,   '300': 30,   '150': 18,   '50': 10 },
  // ②-a 系统提示行停留（回合开始/系统大段机制说明，瞬间出完整行，停留时间独立）
  lineGapSys:    { '800': 250,  '400': 180,  '300': 120,  '150': 80,   '50': 50 },
  // ②-b 攻击效果行停留（带 fx 的攻击组内效果：回血/加攻/乾坤/三击吸血等，玩家要看清楚，拉长）
  lineGapFx:     { '800': 800,  '400': 600,  '300': 450,  '150': 250,  '50': 150 },
  // ③ 飘字存活（💥❤⚔🛡）
  floatLife:     { '800': 2600, '400': 1820, '300': 1300, '150': 650,  '50': 455 },
  // ④ 气泡 / 弹幕存活
  bubbleLife:    { '800': 2800, '400': 1960, '300': 1400, '150': 840,  '50': 560 },
  // ⑤ 位移总时长 / 起手
  moveDur:       { '800': 1000, '400': 700,  '300': 500,  '150': 350,  '50': 230 },
  moveStart:     { '800': 170,  '400': 140,  '300': 120,  '150': 90,   '50': 70 },
  // ⑤-b 位移速度（px/ms，越大越快）
  crashSpeed:    { '800': 0.22, '400': 0.33, '300': 0.45, '150': 0.70, '50': 0.92 },
  arrowSpeed:    { '800': 0.80, '400': 1.20, '300': 1.60, '150': 2.60, '50': 4.00 },
  meteorSpeed:   { '800': 0.65, '400': 0.98, '300': 1.30, '150': 1.95, '50': 2.60 },
  clawSpeed:     { '800': 0.65, '400': 0.98, '300': 1.30, '150': 1.95, '50': 2.60 },
  // ⑤-c 白骨爪起手
  clawStart:     { '800': 200,  '400': 160,  '300': 120,  '150': 96,   '50': 80 },
  // ⑤-d 近战贴身图标（同格/相邻格）
  closeHitDur:   { '800': 1400, '400': 1050, '300': 700,  '150': 470,  '50': 320 },
  // ⑥ 重点演出
  dashDur:       { '800': 2200, '400': 1950, '300': 3000, '150': 1450, '50': 1200 },
  // 五档跨度拉开到 3 倍：8x 面板滑块取自这几列，原值跨度仅 1.46 倍，滑块几乎调不动
  //   '300' 档 2300 → 4000：轰拳爆发分档多、伤害数字多，2.3 秒太赶（老板 2026-11-04）。
  //   注意 BT() 的 BURST_BASE 仍是 2300，各段按 burstDur/2300 等比缩放——4000 时整体放大约 1.74 倍。
  burstDur:      { '800': 3000, '400': 2650, '300': 4000, '150': 1900, '50': 1500 },
  bulletDur:     { '800': 3900, '400': 3450, '300': 6000, '150': 2500, '50': 2000 },
  // ⑦ 倒计时 / 清尸（2026-11-25 老板：死亡特效只维持一两秒就得消失，原 3000/2800/2100 太拖）
  countdownTick: { '800': 640,  '400': 520,  '300': 400,  '150': 320,  '50': 260 },
  corpseDelay:   { '800': 1200, '400': 1100, '300': 900,  '150': 700,  '50': 500 },
  // ⑧ 空闻·业火火浪时长（真实毫秒，CSS 动画不吃 clock 倍速）。
  //    消费点 render/420 BURN_FIELD：写进 --burn-dur；倍速越高节奏越快，这里给足绝对时长免得被吞掉。
  burnDur:       { '800': 2300, '400': 2000, '300': 1700, '150': 1500, '50': 1300 },
};

// 未进表的演出统一倍率（第 B 类：蝶变/换位/击退等走 clock.animate 的）。
//   只在「自定义档（8x，speed=50）」下生效——其余四档照旧走 600/speed。
//   四档可选：0.5 慢 / 1 原速 / 2 快 / 4 极快。出厂默认 2（快）。
let _noTableScale = 2;
export function getNoTableScale() { return _noTableScale; }
export function setNoTableScale(v) {
    const n = Number(v);
    if (n > 0 && isFinite(n)) _noTableScale = n;
}
export function resetNoTableScale() { _noTableScale = 2; }

let _params = JSON.parse(JSON.stringify(DEFAULTS));

// 缺配置告警去重：getPerfParam 在热路径上被每个演出调用，同一个 key 只喊一次，
//   避免「新演出忘了配时长」这类问题在控制台刷屏，同时保证一喊就能看见。
const _warnedMissingPerfKeys = new Set();

// 取某项在某档位的毫秒值。tierKey 传 speed 值（300/150/50/800），
//   传不进（未匹配/undefined）自动回落到 '300'（标准档），保证不返回 NaN。
export function getPerfParam(key, tierKey) {
  const row = _params[key];
  if (!row) {
    // A4 护栏：整项参数不存在时不再静默返回 0。
    //   以前「新演出忘了在 DEFAULTS 里加一项」会得到 0ms 时长 → 动画瞬间播完、
    //   玩家什么都看不见、控制台一片安静。现在第一次命中就喊一声，只喊一次，
    //   调用方自带的 `|| 兜底` 照常生效，行为不变，只是把静默换成了可见。
    if (!_warnedMissingPerfKeys.has(key)) {
      _warnedMissingPerfKeys.add(key);
      console.warn(
        `[core/223-perf-params] 参数未配置: key='${key}'。` +
        `调用方会用自带兜底值，但这个演出的时长参数没进表——` +
        `检查是不是新增演出忘了在 DEFAULTS 里加一项。`
      );
    }
    return 0;
  }
  const v = row[String(tierKey)];
  if (typeof v === 'number') return v;
  const fallback = row['300'];
  if (typeof fallback === 'number') return fallback;
  // 项存在但连标准档 '300' 都取不到：多半是 setPerfParams 导入的外部 JSON 缺了这一列，
  //   同样不能静默——否则整项演出所有档位都变 0ms。
  if (!_warnedMissingPerfKeys.has(key + '#300')) {
    _warnedMissingPerfKeys.add(key + '#300');
    console.warn(
      `[core/223-perf-params] 参数缺标准档: key='${key}' 的 '300' 列不是数字` +
      `（可能被 setPerfParams 导入的 JSON 覆盖掉了）。`
    );
  }
  return 0;
}

// 取全部参数（供参数面板展示 / 导出）
export function getPerfParams() { return _params; }

// 覆盖参数（供导入 / 面板保存）：只认已知 key + 数字值
export function setPerfParams(obj) {
  if (!obj || typeof obj !== 'object') return;
  for (const k of Object.keys(_params)) {
    if (!obj[k] || typeof obj[k] !== 'object') continue;
    for (const tier of SPEED_TIER_KEYS) {
      if (typeof obj[k][tier] === 'number') _params[k][tier] = obj[k][tier];
    }
  }
}

// 恢复默认
export function resetPerfParams() {
  _params = JSON.parse(JSON.stringify(DEFAULTS));
}