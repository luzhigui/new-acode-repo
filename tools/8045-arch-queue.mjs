// tools/8045-arch-queue.mjs — 架构续做队列进度机（解析执行计划里的「常驻续做队列」，列出未完成项；全清返回 0，仍有剩余返回 1）
// 用法：node tools/8045-arch-queue.mjs            # 打印剩余项，有剩余 exit 1
//       node tools/8045-arch-queue.mjs --next     # 只打印队列中第一个未完成项
import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const plan = path.join(root, '文件汇总20260730', '主代码架构统一演进执行计划-20261226.md');
const text = fs.readFileSync(plan, 'utf8');
const lines = text.split(/\r?\n/);
const start = lines.findIndex(l => l.startsWith('## 常驻续做队列'));
if (start < 0) { console.error('未找到常驻续做队列'); process.exit(2); }
const items = [];
for (let i = start + 1; i < lines.length; i++) {
  const l = lines[i];
  if (/^##\s/.test(l)) break;
  const m = l.match(/^\s*-\s*\[( |x|X)\]\s*(.+)$/);
  if (m) items.push({ done: m[1].toLowerCase() === 'x', text: m[2].trim() });
}
const remaining = items.filter(i => !i.done);
console.log(`架构续做队列：${items.length - remaining.length}/${items.length} 完成，剩余 ${remaining.length} 项`);
remaining.forEach((it, idx) => console.log(`${idx + 1}. ${it.text}`));
if (process.argv.includes('--next')) { console.log(remaining[0] ? `\n下一项：${remaining[0].text}` : '\n队列已清空'); }
process.exit(remaining.length === 0 ? 0 : 1);
