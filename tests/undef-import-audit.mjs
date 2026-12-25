// V1.0.0 | 2026-12-25 看板 #390：补版本常量 export const VER（本文件立项时无版本头/无 VER，ver-drift 断言⑩ 报无 VER；只补版本登记，扫描逻辑/判据未动）。
// undef-import-audit：跨模块漏 import 常驻审计（2026-12-25 isHorseUnit 雷立项）。
//   原理：全仓收集"模块导出名"清单 → 逐文件扫代码行引用了导出名但本文件没 import/没声明 → 红。
//   背景：缺 named import 的雷 node --check 全绿、加载期不炸（函数体引用运行期才炸）、
//         跑批不画 UI 层（425 isHorseUnit 在自动播放渲染路径才现形）。此脚本 2 秒机械挡死。
import fs from 'node:fs';
import path from 'node:path';

export const VER = 'tests/undef-import-audit.mjs V1.0.0';

const dirs = ['core', 'modules', 'render', 'ui', 'fx', 'infra', 'player'];
const BUILTINS = new Set(['document','window','console','JSON','Math','Object','Array','Set','Map','Promise','String','Number','Boolean','Date','Error','TypeError','RangeError','isNaN','parseInt','parseFloat','setTimeout','clearTimeout','setInterval','clearInterval','requestAnimationFrame','cancelAnimationFrame','performance','crypto','structuredClone','URL','fetch','globalThis','self','localStorage','navigator','AudioContext','webkitAudioContext','undefined','CSS','location','Blob','Event','CustomEvent','HTMLElement','URLSearchParams','getComputedStyle','matchMedia','history','postMessage','queueMicrotask','Uint8Array','ArrayBuffer','AbortController','Intl','encodeURIComponent','decodeURIComponent','alert','confirm','prompt','screen','innerWidth','innerHeight','devicePixelRatio','name','styles','arguments','super','this','if','for','while','switch','return','await','yield','new','typeof','instanceof','void','delete','throw','do','else','try','break','continue','default','case','export','import','from','function','const','let','var','class']);

function collect() {
  const exportsMap = new Map();   // name -> Set(files)
  const files = [];
  for (const d of dirs) {
    const dp = path.resolve(d);
    if (!fs.existsSync(dp)) continue;
    for (const f of fs.readdirSync(dp)) {
      if (!f.endsWith('.js')) continue;
      files.push(path.join(dp, f));
    }
  }
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) {
      for (let item of m[1].split(',')) {
        const parts = item.trim().split(/\s+as\s+/);
        const nm = (parts[parts.length - 1] || '').trim();
        if (/^[A-Za-z_$][\w$]*$/.test(nm)) exportsMap.set(nm, (exportsMap.get(nm) || new Set()).add(f));
      }
    }
    for (const m of src.matchAll(/export\s+(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g)) {
      exportsMap.set(m[1], (exportsMap.get(m[1]) || new Set()).add(f));
    }
  }
  return { files, exportsMap };
}

function stripStrings(l) {
  return l.replace(/'[^']*'|"[^"]*"|`[^`]*`/g, '');
}

function fileLocals(src) {
  const loc = new Set();
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from/g)) {
    for (let item of m[1].split(',')) {
      const parts = item.trim().split(/\s+as\s+/);
      const nm = (parts[parts.length - 1] || '').trim();
      if (nm) loc.add(nm);
    }
  }
  for (const m of src.matchAll(/\b(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g)) loc.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (let item of m[1].split(',')) {
      const parts = item.trim().split(/\s+as\s+/);
      const nm = (parts[parts.length - 1] || '').trim();
      if (nm) loc.add(nm);
    }
  }
  // 参数名（粗）
  for (const m of src.matchAll(/\(([^()]{0,400})\)\s*(?:=>|\{)/g)) {
    for (let nm of m[1].replace(/[{}]/g, '').split(',')) {
      nm = nm.trim().replace(/^\.\.\./, '').split('=')[0].trim();
      if (/^[A-Za-z_$][\w$]*$/.test(nm)) loc.add(nm);
    }
  }
  for (const m of src.matchAll(/catch\s*\((\w+)\)/g)) loc.add(m[1]);
  for (const m of src.matchAll(/([A-Za-z_$][\w$]*)\s*\([^()]{0,400}\)\s*\{/g)) loc.add(m[1]);
  for (const m of src.matchAll(/\bget\s+([A-Za-z_$][\w$]*)/g)) loc.add(m[1]);
  for (const m of src.matchAll(/\bset\s+([A-Za-z_$][\w$]*)/g)) loc.add(m[1]);
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from/g)) {
    for (let item of m[1].split(',')) {
      const p0 = item.trim().split(/\s+as\s+/)[0].trim();
      if (/^[A-Za-z_$][\w$]*$/.test(p0)) loc.add(p0);   // as 原名也当已声明（import 行不判）
    }
  }
  for (const m of src.matchAll(/(?:const|let|var)\s*\{([^}]+)\}\s*=/g)) {
    for (let nm of m[1].split(',')) {
      nm = nm.trim().split(':')[0].trim();
      if (/^[A-Za-z_$][\w$]*$/.test(nm)) loc.add(nm);
    }
  }
  for (const m of src.matchAll(/(?:const|let|var)\s*\[([^\]]+)\]\s*=/g)) {
    for (let nm of m[1].split(',')) {
      nm = nm.trim().replace(/^\[/, '').replace(/\]$/, '').trim();
      if (/^[A-Za-z_$][\w$]*$/.test(nm)) loc.add(nm);
    }
  }
  return loc;
}

const { files, exportsMap } = collect();
const reds = [];
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const loc = fileLocals(src);
  const lines = src.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const code = stripStrings(raw);
    // 去注释：// 之后全去；块注释行按行首 * 粗筛
    let l = code.split('//')[0];
    if (l.trim().startsWith('*') || l.trim().startsWith('/*')) continue;
    for (const [nm, defFiles] of exportsMap) {
      if (!nm || nm.length < 2) continue;
      if (defFiles.has(f)) continue;               // 自己导出的
      if (loc.has(nm) || BUILTINS.has(nm)) continue;
      // 属性访问排除：.nm / 'nm'
      // 对象键/对象方法/getter 定义行跳过
      if (new RegExp('(^|[\\s{,])' + nm + '\\s*:').test(l)) continue;
      if (new RegExp('\\b(get|set)\\s+' + nm + '\\s*\\(').test(l)) continue;
      // 函数参数/形参声明跳过（nm 出现在括号内且后随 ), => 或 ,）
      if (new RegExp('\\((?:[^()]*)\\b' + nm + '\\b(?:[^()]*)\\)\\s*(?:=>|\\{)').test(l) && !new RegExp('\\b' + nm + '\\(').test(l)) continue;
      const re = new RegExp('(?<![\\w$.])(?<!as\\s)' + nm + '\\b');
      if (re.test(l)) {
        reds.push(`${f}:L${i + 1} [${JSON.stringify(nm)}] ${l.trim().slice(0, 110)}`);
      }
    }
  }
}
if (reds.length) {
  console.error(`❌ undef-import-audit：${reds.length} 处疑似漏 import`);
  for (const r of reds.slice(0, 30)) console.error('  ' + r);
  process.exit(1);
} else {
  console.log('✅ undef-import-audit：全仓 0 处漏 import');
}
