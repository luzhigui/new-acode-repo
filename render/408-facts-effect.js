// render/408-facts-effect.js — 效果域 fact 渲染器入口（装配 + 出口）
// 预估字节数：约 0.6 KB（632 字节）
export const VER = 'render/408-facts-effect.js V7.0.0';

// 副作用导入：四族文件在模块顶层调 registerFactRenderer 完成注册
import './410-facts-heal.js';
import './409-facts-control.js';
import './412-facts-stat.js';
import './411-facts-misc.js';

// 对外出口（保持与拆分前一致，外部若有具名 import 不断）
export * from './410-facts-heal.js';
export * from './409-facts-control.js';
export * from './412-facts-stat.js';
export * from './411-facts-misc.js';