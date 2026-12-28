// tools/8045-arch-queue.mjs — 架构续做队列进度机（统计执行计划 `## 完成记录` 之前的全部任务勾选框；全清返回 0，仍有剩余返回 1）
// V1.1.0 | 2026-12-28 修复「只读常驻续做队列子段、顶部批次未勾却报 10/10」漏洞：全计划任务勾选统一计数
// 用法：node tools/8045-arch-queue.mjs            # 打印剩余项，有剩余 exit 1
//       node tools/8045-arch-queue.mjs --next     # 只打印队列中第一个未完成项
import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const plan = path.join(root, '文件汇总20260730', '主代码架构统一演进执行计划-20261226.md');
const text = fs.readFileSync(plan, 'utf8');
const lines = text.split(/\r?\n/);
const endIdx = lines.findIndex(l => l.startsWith('## 完成记录'));
const scopeLines = endIdx >= 0 ? lines.slice(0, endIdx) : lines;
const items = [];
let section = '';
for (const l of scopeLines) {
  if (/^#{2,3}\s/.test(l)) section = l.replace(/^#+\s*/, '').trim();
  const m = l.match(/^\s*-\s*\[( |x|X)\]\s*(.+)$/);
  if (m) items.push({ done: m[1].toLowerCase() === 'x', text: m[2].trim(), section });
}
const remaining = items.filter(i => !i.done);
console.log(`架构任务总清单：${items.length - remaining.length}/${items.length} 完成，剩余 ${remaining.length} 项`);
remaining.forEach((it, idx) => console.log(`${idx + 1}. [${it.section}] ${it.text}`));
if (process.argv.includes('--next')) { console.log(remaining[0] ? `\n下一项：[${remaining[0].section}] ${remaining[0].text}` : '\n队列已清空'); }
process.exit(remaining.length === 0 ? 0 : 1);
