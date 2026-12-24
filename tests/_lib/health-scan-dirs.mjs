// tests/_lib/health-scan-dirs.mjs | V1.0.0 | 2026-12-24 看板 #380
// 干什么：主代码七个扫描目录清单（core / infra / modules / player / render / ui / fx）的唯一来源。
// 为什么：second-source-scan 公共件自证点名 auditSharedLiteralSets 单族清单被复制到 9 份（> 8）——
//   9 个脚本原先各自写了一字不差的 7 目录数组，收口到本件；调用方改为 import（保留各自原变量名）。
// 依赖：零 import（纯字符串字面量），可被浏览器双用链路 9004static-scan.js 安全 import。
export const VER = 'tests/_lib/health-scan-dirs.mjs V1.0.0';

export const SCAN_DIRS = ['core', 'infra', 'modules', 'player', 'render', 'ui', 'fx'];
