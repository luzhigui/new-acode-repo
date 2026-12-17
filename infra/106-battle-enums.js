// infra/106-battle-enums.js — 战斗枚举总出口（V1.18.0 起只做聚合，实体按层拆到 114/115/116）
// 预估字节数：约 0.7 KB
// 拆分原因：原单文件 109KB / 1526 行，光 MECHANIC_META 就 769 行，改一条机制要在千行里找。
//   层序即依赖序：114（基础类型）← 115（机制元表）← 116（信号与状态），无循环。
// 纪律：全仓只认这个出口（import '../infra/106-battle-enums.js'），新代码不得直接 import 114/115/116。
export const VER = 'infra/106-battle-enums.js V1.18.0';

export * from './114-enums-core-types.js';
export * from './115-enums-mechanic-meta.js';
export * from './116-enums-signals.js';
