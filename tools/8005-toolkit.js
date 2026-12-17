export const VER = 'tools/8005-toolkit.js V6.5.2';
// V6.5.2 | 2026-12-17 修「第 2/3/4 包超 6.5 万被网页端 DeepSeek 截断」：
//           根因是打包只拿文件正文合计卡 65000，实际 fullPayload 还要加清单+包裹提示语+每文件头+空行，
//           正文卡线的包真实载荷变 65.5~68 KB。现抽出 buildBatchPayload() 逐包量真实载荷字节数，
//           超限就拆尾部文件到新包，单文件仍超则按差值切片（splitLargeFile，超长单行也按字节切开）。
// V6.5.1 | 2026-12-17 第 1 个包自动带「网页端协议 + 技术规范」（04 / 09 / 08 / 12 共约 30 KB），
//           生成复制包后直接从这里开始粘，不用再手动点「复制网页端协议」；包名「协议与规范」。
// V6.5.0 | 2026-12-17 单次复制上限改「字节」口径（默认 65000，与 mkpacks 同步）：
//           旧版按字符算，中文注释多的大文件（infra/106 枚举 108 KB 字节 / 字符数仅约 6 万）
//           不触发切片、整包超限被截断，表现为「前几包超、后面不超」。
//           现在读取 / 切片 / 装包 / 合并判定一律按 UTF-8 字节；charCount 字段语义同步为字节。
// V6.4.2 | 2026-11-16 上限默认 160000 → 70000（配 804 V6.4.9，跟随 DeepSeek 单条上限下调）。
// V6.4.0 | 2026-11-13 ① 新增「按序号复制单文件」输入框（803 / 803,806 / 808-hex，tools/ 优先，内容现读不缓存）；
//           ② 存档组下面新增「📚 文档（汇总·不进复制包）」组：50 份 .md 一次性连路径复制，
//              给网页端判断哪份该删该留；名单在 806 的 DOC_FILES，与「全选」隔离（全选不勾文档组）。
//              只收项目文档与 文件汇总20260730/，体检（tests/、体检条目.md）与工具（tools/）文档不收。
// V6.3.0 | 2026-11-11 tools/8040-battle-log-analyze.js（主代码走势分析下线后搬进工具箱的分析模块）
//           按老板要求归「📦 存档（不随包）」组：分组与目录索引都加 ARCHIVE_ONLY 覆盖，
//           否则会被「../tools/」前缀先命中、落进「工具」组。只覆盖这一个文件，其余分组规则不动。
// V6.2.9 | 2026-11-10 配合 archive/ 存档层：① 分组渲染给每组打 data-group 标记；
//           ② 「全选」按钮跳过存档组（archive/），防止一键把所有下线存档件误勾进复制包——
//              老板明确这些「不随包」，只允许在它自己那组里手动勾。
//           ③ 全不选不受影响（存档组本来就不勾，清掉无害）。
// V6.2.8 | 2026-10-31 单次复制上限默认 8 万 → 16 万（老板拍板），并把上限公式收成「填多少就是多少」：
//           旧 min(charLimit*1.5, 90000) 在默认 8 万时产出 9 万包、填 16 万也被夹回 9 万（V6.2.6 只改了一半）。
//           HARD_LIMIT = charLimit、HUGE_THRESHOLD = charLimit：>16 万的文件独占一包并按字符上限切片。
// V6.2.7 | 2026-10-31 配 106 V6.0.54「剔纯演出层」：目录索引（buildRepoInfo）与「完整文件路径清单」附录
//           对被 AI_EXCLUDE 剔出的文件打 ⊘ 标记，头部计数改「随包 N / 剔除 M」，并在索引纪律与发文件规则里
//           写明「⊘ 的缺失属预期，不必追问补发」——否则网页端会把包内 import 指向缺失文件当成 bug 反复追问。
// V6.2.6 | 2026-10-30 HARD_LIMIT 去 90k 硬顶（真根因修复）：原公式让上限框 ≥6 万时恒封顶 9 万，
//           填 20 万无效；改 max(charLimit, min(charLimit*1.5, 90000)) 后默认 80000 行为逐字节不变、
//           填 20 万硬顶真到 20 万（配 102 V6.4.4 解锁 max）。
// V6.2.5 | 2026-10-30 上限框 max 100000 → 200000（102 V6.4.4，仅解锁输入范围）；默认值与 JS 兜底 80000 均不动。

import { AI_EXCLUDE, ALL_PROJECT_FILES, FILE_GROUPS, GROUP_PROMPTS, AI_INTERFACE_NOTE, DOC_FILES } from './8007-ai-pack-config.js';

// UTF-8 字节数：DeepSeek 单条上限按字节算（中文 1 字≈3 字节），按字符算会超发。
//   charCount 字段名保留，语义已改为字节（2026-12-17）。
const _enc = new TextEncoder();
const byteLen = s => _enc.encode(s).length;

// 标签页切换
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        btn.classList.add('active');
        const target = document.getElementById(btn.dataset.tab);
        if (target) target.classList.add('active');
    });
});

// 工具函数
function escapeHtml(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// 文件复制器
(function() {
    // 用户可勾选的文件列表（不含 assets/ 和 .md 等不可 fetch 的文件，排除文件名带空格的；精简模式跳过 AI_EXCLUDE）
    // .mjs：node 直跑的 ESM 脚本（tools/118），浏览器 fetch 与 .js 无差别
    const FILES = ALL_PROJECT_FILES.filter(f => (f.endsWith('.js') || f.endsWith('.mjs') || f.endsWith('.html') || f.endsWith('.cjs') || f.endsWith('.md') || f.endsWith('.json')) && !f.includes(' ') && !AI_EXCLUDE.has(f));

    // 分组整理
    FILE_GROUPS.forEach(g => g.files = []);
    // 2026-11-11：这是个「物理在 tools/、逻辑归存档」的例外——前缀会被「工具」组先命中，故单列覆盖
    const ARCHIVE_ONLY = new Set(['../tools/8040-battle-log-analyze.js']);
    // 分组匹配（2026-11-16）：低频组是 exact 精确路径，必须优先判定，
    //   否则会被排在前面的 ../modules/、../ui/ 等目录前缀抢走（分组已改成高频 1/2/3、低频 4/5/6）。
    const matchGroup = (f) => {
        const ex = FILE_GROUPS.find(g => g.exact && g.prefixes && g.prefixes.includes(f));
        if (ex) return ex;
        return FILE_GROUPS.find(g => !g.exact && g.prefixes && g.prefixes.some(p => f.startsWith(p))) || null;
    };
    FILES.forEach(f => {
        if (ARCHIVE_ONLY.has(f)) {
            const ag = FILE_GROUPS.find(g => g.name === 'archive');
            if (ag) { ag.files.push(f); return; }
        }
        const g = matchGroup(f);
        if (g) { g.files.push(f); return; }
        FILE_GROUPS[0].files.push(f); // 兜底：未匹配分组的文件归入第一组（引擎）
    });

    const fileGroupsDiv = document.getElementById('fcFileGroups');
    const batchesDiv = document.getElementById('fcBatches');
    const statusDiv = document.getElementById('fcStatus');

    function buildCheckbox(fileName, isAdded) {
        const label = document.createElement('label');
        label.className = 'file-item' + (isAdded ? ' added' : '');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = fileName;
        if (isAdded) cb.checked = true;
        label.appendChild(cb);
        label.appendChild(document.createTextNode(fileName));
        return label;
    }

    FILE_GROUPS.forEach(group => {
        if (group.files.length === 0) return;
        const groupDiv = document.createElement('div');
        groupDiv.className = 'file-group';
        groupDiv.dataset.group = group.name;   // 2026-11-10：供「全选」识别存档组（archive）并跳过
        const header = document.createElement('div');
        header.className = 'group-header';
        header.innerHTML = `<span class="group-arrow">▶</span><span class="group-name">📁 ${group.displayName}</span><span class="group-count">${group.files.length} 个文件</span><button class="group-select-all-btn">全选组</button><button class="group-deselect-btn">全不选组</button>`;
        const filesDiv = document.createElement('div');
        filesDiv.className = 'group-files';
        group.files.forEach(file => filesDiv.appendChild(buildCheckbox(file, false)));
        groupDiv.appendChild(header);
        groupDiv.appendChild(filesDiv);
        fileGroupsDiv.appendChild(groupDiv);

        header.addEventListener('click', (e) => {
            if (e.target.classList.contains('group-select-all-btn') || e.target.classList.contains('group-deselect-btn')) return;
            groupDiv.classList.toggle('open');
        });
        const selectBtn = header.querySelector('.group-select-all-btn');
        selectBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            filesDiv.querySelectorAll('input[type=checkbox]').forEach(cb => cb.checked = true);
            selectBtn.textContent = '已全选';
            selectBtn.classList.add('selected');
        });
        header.querySelector('.group-deselect-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            filesDiv.querySelectorAll('input[type=checkbox]').forEach(cb => cb.checked = false);
            selectBtn.textContent = '全选组';
            selectBtn.classList.remove('selected');
            groupDiv.classList.add('open'); // 展开文件夹方便逐个取消
        });
    });

    // 2026-11-13：📚 文档组——不进 AI 复制包，只当「文档汇总」用。
    //   勾「全选组」后点复制/批量发送，每段都带 `// ===== 路径 =====`，扔给网页端判断该删该留。
    function appendGroupCard(groupName, title, files) {
        const gd = document.createElement('div');
        gd.className = 'file-group';
        gd.dataset.group = groupName;
        const header = document.createElement('div');
        header.className = 'group-header';
        header.innerHTML = `<span class="group-arrow">▶</span><span class="group-name">📁 ${title}</span><span class="group-count">${files.length} 个文件</span><button class="group-select-all-btn">全选组</button><button class="group-deselect-btn">全不选组</button>`;
        const filesDiv = document.createElement('div');
        filesDiv.className = 'group-files';
        files.forEach(f => filesDiv.appendChild(buildCheckbox(f, false)));
        gd.appendChild(header);
        gd.appendChild(filesDiv);
        fileGroupsDiv.appendChild(gd);

        const selectBtn = header.querySelector('.group-select-all-btn');
        header.addEventListener('click', (e) => {
            if (e.target.classList.contains('group-select-all-btn') || e.target.classList.contains('group-deselect-btn')) return;
            gd.classList.toggle('open');
        });
        selectBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            filesDiv.querySelectorAll('input[type=checkbox]').forEach(cb => cb.checked = true);
            selectBtn.textContent = '已全选';
            selectBtn.classList.add('selected');
        });
        header.querySelector('.group-deselect-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            filesDiv.querySelectorAll('input[type=checkbox]').forEach(cb => cb.checked = false);
            selectBtn.textContent = '全选组';
            selectBtn.classList.remove('selected');
            gd.classList.add('open');
        });
        return gd;
    }

    // 文档排在「📦 存档」后面
    if (DOC_FILES && DOC_FILES.length) appendGroupCard('docs', '文档（汇总·不进复制包）', DOC_FILES.slice());

    document.getElementById('fcBtnAddFile').addEventListener('click', () => {
        const input = document.getElementById('fcCustomFileInput');
        const raw = input.value.trim();
        if (!raw) return;
        const names = raw.split(',').map(s => s.trim()).filter(Boolean);
        names.forEach(name => {
            const existing = document.querySelector(`#tab-file-copier input[value="${CSS.escape(name)}"]`);
            if (!existing) {
                const toolsGroup = Array.from(fileGroupsDiv.querySelectorAll('.file-group'))
                    .find(el => el.querySelector('.group-name')?.textContent.includes('工具'));
                if (toolsGroup) {
                    toolsGroup.querySelector('.group-files').appendChild(buildCheckbox(name, true));
                    const countEl = toolsGroup.querySelector('.group-count');
                    countEl.textContent = (parseInt(countEl.textContent) || 0) + 1 + ' 个文件';
                }
            } else {
                existing.checked = true;
            }
        });
        input.value = '';
        statusDiv.textContent = '✅ 已添加：' + names.join(', ');
    });

    document.getElementById('fcCustomFileInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') document.getElementById('fcBtnAddFile').click();
    });

    // ===== 按序号单文件复制（2026-11-13）：输 803 / 803,806 / 808-hex，回车直接复制该文件全文 =====
    // 清单来自 806 的 ALL_PROJECT_FILES（含已剔出复制包的文件）；内容每次点都现读磁盘，不吃缓存。
    const byNumberInput = document.getElementById('fcByNumberInput');
    const byNumberBtn = document.getElementById('fcBtnCopyByNumber');

    // 同名序号会跨目录撞（infra/102、tools/102、tests/126…），所以 tools/ 优先：
    //   tools 里唯一命中就直接用；tools 里多个或没有，再退回全清单判断唯一性。
    function matchByKey(key) {
        const k = key.trim().toLowerCase();
        if (!k) return [];
        const isNum = /^\d+$/.test(k);
        const all = ALL_PROJECT_FILES.filter(f => {
            const base = f.replace(/^\.\//, '').split('/').pop().toLowerCase();
            if (isNum) {
                const num = (base.match(/^(\d+)/) || [])[1];
                return !!num && num.startsWith(k);
            }
            return base.includes(k);
        });
        const inTools = all.filter(f => f.includes('/tools/'));
        return inTools.length ? inTools : all;
    }

    async function copyFileByNumber() {
        const raw = (byNumberInput.value || '').trim();
        if (!raw) { statusDiv.textContent = '⚠️ 先输入序号'; return; }
        const keys = raw.split(/[,，\s]+/).map(s => s.trim()).filter(Boolean);
        const picked = [], miss = [], multi = [];
        for (const key of keys) {
            const hits = matchByKey(key);
            if (!hits.length) { miss.push(key); continue; }
            if (hits.length > 1) {
                multi.push(`${key} → ${hits.slice(0, 6).map(h => h.replace(/^\.\.\//, '')).join(' / ')}${hits.length > 6 ? ' …' : ''}`);
                continue;
            }
            if (!picked.includes(hits[0])) picked.push(hits[0]);
        }
        if (!picked.length) {
            statusDiv.textContent = '❌ ' + (multi.length ? '序号不唯一，请补全名字：' + multi.join('；') : '清单里没有：' + miss.join(', '));
            return;
        }
        const BACK = byNumberBtn.textContent;
        byNumberBtn.disabled = true; byNumberBtn.textContent = '⏳ 读取中...';
        const chunks = [], errs = [];
        for (const f of picked) {
            const r = await readLocalText(f);
            if (r.error) { errs.push(`${f.replace(/^\.\.\//, '')}（${r.error}）`); continue; }
            chunks.push(`// ===== ${f.replace(/^\.\.\//, '')} =====\n${r.content}`);
        }
        byNumberBtn.disabled = false; byNumberBtn.textContent = BACK;
        let msg = '';
        if (chunks.length) {
            const text = chunks.join('\n\n');
            const ok = await copyText(text);
            msg = ok
                ? `✅ 已复制 ${picked.length} 个文件（${text.length} 字符）：${picked.map(f => f.replace(/^\.\.\//, '')).join(', ')}`
                : `⚠️ 读取成功但写剪贴板失败（${text.length} 字符），请手动复制`;
        }
        if (errs.length) msg += `｜❌ ${errs.join('、')}`;
        if (multi.length) msg += `｜⚠️ 未处理（不唯一）：${multi.join('；')}`;
        if (miss.length) msg += `｜⚠️ 清单无此文件：${miss.join(', ')}`;
        statusDiv.textContent = msg;
    }

    byNumberBtn.addEventListener('click', copyFileByNumber);
    byNumberInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') copyFileByNumber(); });

    // ===== 独立复制：04 网页端协议 / 仓库网址 + 目录索引（2026-10-25 新增，均不随包发送）=====
    async function copyText(text) {
        try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* 回退 execCommand */ }
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select();
            const ok = document.execCommand('copy');
            ta.remove();
            return ok;
        } catch (e) { return false; }
    }

    // 读单个本地文件（10s 超时，中文/空格路径交 encodeURI 处理）
    async function readLocalText(path) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        try {
            const res = await fetch(encodeURI(path), { signal: controller.signal });
            clearTimeout(timer);
            if (!res.ok) return { error: 'HTTP ' + res.status };
            return { content: await res.text() };
        } catch (e) {
            clearTimeout(timer);
            return { error: (e && e.name === 'AbortError') ? '读取超时(10s)' : (e && e.message) || '读取失败' };
        }
    }

    // 04 网页端协议：优先仓库根，失败回退文件汇总目录（两处内容同步维护，取先读到的那份）
    const PROTOCOL_PATHS = ['../04 网页端协议.md', '../文件汇总20260730/12 协议与准则/04 网页端协议.md'];
    document.getElementById('fcBtnCopyProtocol').addEventListener('click', async () => {
        const btn = document.getElementById('fcBtnCopyProtocol');
        const BACK = '📋 复制 04 网页端协议';
        btn.disabled = true; btn.textContent = '⏳ 读取中...';
        let lastErr = '';
        for (const path of PROTOCOL_PATHS) {
            const r = await readLocalText(path);
            if (!r.error) {
                const ok = await copyText(r.content);
                const shown = path.replace('../', '');
                statusDiv.textContent = ok
                    ? `✅ 已复制《04 网页端协议》（${shown}，${r.content.length} 字符）—— 粘到网页端会话开头即可`
                    : `❌ 剪贴板写入失败。请直接打开 ${shown} 手动复制`;
                btn.textContent = ok ? '✅ 已复制' : '❌ 复制失败';
                setTimeout(() => { btn.textContent = BACK; btn.disabled = false; }, 2000);
                return;
            }
            lastErr = `${path.replace('../', '')}：${r.error}`;
        }
        statusDiv.textContent = `❌ 读不到 04 网页端协议（${lastErr}）。请用 tools/启动工具箱.bat 从 http://localhost 打开（file:// 下浏览器禁止 fetch 本地文件）。`;
        btn.textContent = '❌ 读取失败';
        setTimeout(() => { btn.textContent = BACK; btn.disabled = false; }, 2000);
    });

    // 仓库网址 + 目录索引：地址 / 两套 raw 模板 / ALL_PROJECT_FILES 分组清单（与复制包同源）
    function buildRepoInfo() {
        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        const ts = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
        const L = [];
        L.push('// ============================================================');
        L.push('// 光明顶5v5 · 仓库地址与目录索引');
        L.push(`// 生成时间：${ts}（本地）｜清单文件数：${ALL_PROJECT_FILES.length}（随包 ${ALL_PROJECT_FILES.length - AI_EXCLUDE.size} / 已剔除 ${AI_EXCLUDE.size}）`);
        L.push('// ============================================================');
        L.push('');
        L.push('## 一、仓库地址');
        L.push('GitHub：https://github.com/luzhigui/new-acode-repo');
        L.push('Gitee ：https://gitee.com/luzhigui/new-acode-repo');
        L.push('');
        L.push('## 二、源码直读（raw）');
        L.push('GitHub raw 模板：https://raw.githubusercontent.com/luzhigui/new-acode-repo/main/<路径>');
        L.push('Gitee  raw 模板：https://gitee.com/luzhigui/new-acode-repo/raw/main/<路径>');
        L.push('注意：中文/空格路径要 encodeURIComponent（空格变 %20）；按需单读，禁止全量拉取。');
        L.push('main 会随每次 push 变化；需要固定版本时以当次提交的 commit SHA 替换 main。');
        L.push('');
        L.push(`## 三、目录索引（与复制包同源，共 ${ALL_PROJECT_FILES.length} 个文件；⊘ = 已剔出复制包，需要时按 raw 单读）`);
        const buckets = FILE_GROUPS.map(g => ({ label: g.displayName, files: [] }));
        // 2026-11-11：与复制器分组同口径——tools/845 与「../tools/」前缀的归属冲突，按存档组算
        const ARCHIVE_ONLY = new Set(['../tools/8040-battle-log-analyze.js']);
        const archiveIdx = FILE_GROUPS.findIndex(g => g.name === 'archive');
        ALL_PROJECT_FILES.forEach(f => {
            let idx = 0;
            if (ARCHIVE_ONLY.has(f) && archiveIdx >= 0) {
                idx = archiveIdx;
            } else {
                // 与复制器同口径：exact 组优先，再按目录前缀
                const ex = FILE_GROUPS.findIndex(g => g.exact && g.prefixes && g.prefixes.includes(f));
                if (ex >= 0) { idx = ex; } else {
                    for (let i = 0; i < FILE_GROUPS.length; i++) {
                        const g = FILE_GROUPS[i];
                        if (!g.exact && g.prefixes && g.prefixes.some(p => f.startsWith(p))) { idx = i; break; }
                    }
                }
            }
            buckets[idx].files.push((AI_EXCLUDE.has(f) ? '⊘ ' : '  ') + f.replace(/^\.\.\//, ''));
        });
        buckets.forEach(b => {
            if (!b.files.length) return;
            L.push('');
            L.push(`【${b.label}】${b.files.length} 个`);
            b.files.forEach(f => L.push('  ' + f));
        });
        L.push('');
        L.push('## 四、纪律');
        L.push('- 清单唯一真源 = tools/8007-ai-pack-config.js 的 ALL_PROJECT_FILES，与复制包同源；索引里没有的文件视为不随包。');
        // 2026-11-10：这段原先硬编码「新手引导 / 开场CG / 角色名片·图鉴 / 海克斯手选弹窗」四个文件名，
        //   但四件已全部撤出（3 件搬 archive/、角色名片与手选弹窗经核对是误判已加回）→ 文案会变成假话。
        //   改为跟着 AI_EXCLUDE 现算：集合空时说明「无剔除」，非空时自动列名单（与 AI_INTERFACE_NOTE 同口径）。
        if (AI_EXCLUDE.size === 0) {
            L.push('- 本包**无剔除文件**：清单里登记的每一个文件都在包内，import 目标不会缺失。');
        } else {
            L.push(`- ⊘ 标记的 ${AI_EXCLUDE.size} 个文件已按用户要求剔出复制包（${[...AI_EXCLUDE].map(f => f.replace(/^\.\.\//, '')).join('、')}）；`);
            L.push('  主控源码里的 import 仍指向它们 → 包内「找不到该文件」属预期，不要当成 bug，也不要追问补发。');
        }
        L.push('- 下线存档件（新手引导/开场CG/精英图鉴等）不在本包，清单见 archive/README.md。');
        L.push('- 改动前按 raw 读原文，禁止凭索引摘写改代码。');
        return L.join('\n');
    }
    document.getElementById('fcBtnCopyRepoInfo').addEventListener('click', async () => {
        const btn = document.getElementById('fcBtnCopyRepoInfo');
        const BACK = '🔗 仓库网址 + 目录索引';
        const text = buildRepoInfo();
        const ok = await copyText(text);
        statusDiv.textContent = ok
            ? `✅ 已复制仓库网址 + 目录索引（${text.length} 字符，随包 ${ALL_PROJECT_FILES.length - AI_EXCLUDE.size} 个 / 剔除 ${AI_EXCLUDE.size} 个）—— 粘在复制包前面用`
            : '❌ 剪贴板写入失败，请重试';
        btn.textContent = ok ? '✅ 已复制' : '❌ 复制失败';
        setTimeout(() => { btn.textContent = BACK; }, 2000);
    });

    // 2026-11-10：存档组（archive/）永不参与「全选」。
    //   老板的原话是「这些备用的不该进复制器/不该进包」，若「全选」一按就把存档也带上，
    //   等于留了个一不留神的口子。要发存档只能在它那一组里手动勾。
    // 2026-11-13：文档组（docs）同理跳过——8 MB 的 md 全塞进主包没有意义，
    //   它是「单独发给网页端做文档取舍」用的，只能在自己组里手动勾。
    const isArchiveGroup = (groupDiv) => groupDiv.dataset.group === 'archive' || groupDiv.dataset.group === 'docs';

    document.getElementById('fcBtnSelectAll').addEventListener('click', () => {
        document.querySelectorAll('#tab-file-copier .file-group').forEach(groupDiv => {
            if (isArchiveGroup(groupDiv)) return;   // 存档组跳过，保持不勾
            groupDiv.querySelectorAll('input[type=checkbox]').forEach(cb => cb.checked = true);
        });
        // 除存档组外，各组"全选组"按钮变为蓝色"已全选"
        document.querySelectorAll('.group-select-all-btn').forEach(btn => {
            if (btn.closest('.file-group') && isArchiveGroup(btn.closest('.file-group'))) return;
            btn.textContent = '已全选';
            btn.classList.add('selected');
        });
    });
    document.getElementById('fcBtnDeselectAll').addEventListener('click', () => {
        document.querySelectorAll('#tab-file-copier input[type=checkbox]').forEach(cb => cb.checked = false);
        document.querySelectorAll('.group-select-all-btn').forEach(btn => {
            btn.textContent = '全选组';
            btn.classList.remove('selected');
        });
    });

    function splitLargeFile(fileName, content, charLimit) {
        const lines = content.split('\n');
        const chunks = [];
        let current = '';
        let curBytes = 0;
        for (const line of lines) {
            const l = line + '\n';
            const lb = byteLen(l);
            if (lb > charLimit) {
                if (current) { chunks.push(current); current = ''; curBytes = 0; }
                // V6.5.2：超长单行（如压缩成一行的 JSON）按字节上限逐段切开，不再整行硬塞成超限包
                let rest = line;
                while (rest.length > 0) {
                    let lo = 1, hi = rest.length, best = 1;
                    while (lo <= hi) {
                        const mid = (lo + hi) >> 1;
                        if (byteLen(rest.slice(0, mid)) <= charLimit) { best = mid; lo = mid + 1; } else { hi = mid - 1; }
                    }
                    chunks.push(rest.slice(0, best));
                    rest = rest.slice(best);
                }
                continue;
            }
            if (curBytes + lb > charLimit) {
                chunks.push(current);
                current = l;
                curBytes = lb;
            } else {
                current += l;
                curBytes += lb;
            }
        }
        if (current) chunks.push(current);
        const total = chunks.length;
        return chunks.map((chunk, idx) => ({
            fileName,
            content: chunk,
            partIndex: idx + 1,
            partTotal: total,
            charCount: byteLen(chunk),
            lineCount: chunk.split('\n').length - 1
        }));
    }

    document.getElementById('fcBtnGenerate').addEventListener('click', async () => {
        const charLimit = parseInt(document.getElementById('fcCharLimit').value) || 65000;
        const SOFT_LIMIT = charLimit;
        // V6.2.8：上限就是上限——去掉 1.5 倍余量与 90k 硬顶，填多少就切多少的包
        //   （>上限的巨型文件由 splitLargeFile 按字符上限切片，不再依赖「独占一包」的额外余量）
        // V6.4.9（2026-11-16）：默认值 16 万 → 7 万，跟随 DeepSeek 单条读取上限下调（老板拍板）
        const HARD_LIMIT = charLimit;
        const HUGE_THRESHOLD = charLimit;

        const selectedFiles = Array.from(
            document.querySelectorAll('#tab-file-copier input[type=checkbox]:checked')
        ).map(cb => cb.value);

        if (selectedFiles.length === 0) {
            statusDiv.textContent = '⚠️ 请至少勾选一个文件';
            return;
        }

        statusDiv.textContent = '正在读取文件...';
        batchesDiv.innerHTML = '';

        const fileData = [];
        const FETCH_TIMEOUT = 10000; // 单个文件读取超时（毫秒），避免某个文件卡住导致整批无结果

        // 读取单个文件（成功返回 {fileName,content,charCount,lineCount}，失败返回 {fileName,error}）
        async function readFileOnce(file) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
            let res;
            try {
                res = await fetch(encodeURI(file), { signal: controller.signal });
            } catch (e) {
                clearTimeout(timer);
                return { fileName: file, content: null, charCount: 0, lineCount: 0, error: (e && e.name === 'AbortError') ? '读取超时(10s)' : (e && e.message) || '读取失败' };
            }
            clearTimeout(timer);
            if (res.ok) {
                const content = await res.text();
                return { fileName: file, content, charCount: byteLen(content), chars: content.length, lineCount: content.split('\n').length };
            }
            return { fileName: file, content: null, charCount: 0, lineCount: 0, error: 'HTTP ' + res.status };
        }

        // 首轮串行读取全部勾选文件
        for (let i = 0; i < selectedFiles.length; i++) {
            statusDiv.textContent = `正在读取文件 (${i + 1}/${selectedFiles.length}) ${selectedFiles[i]}...`;
            fileData.push(await readFileOnce(selectedFiles[i]));
        }

        // 补读一轮：acode 内置浏览器连续 fetch 到约第 60 个时偶发断连，逐一对失败文件重读一次（每文件仅补 1 次，非死循环）
        const firstFailures = fileData.filter(f => f.error);
        if (firstFailures.length > 0) {
            for (let i = 0; i < firstFailures.length; i++) {
                const f = firstFailures[i];
                statusDiv.textContent = `补读失败文件 (${i + 1}/${firstFailures.length}) ${f.fileName}...`;
                const retry = await readFileOnce(f.fileName);
                const idx = fileData.indexOf(f);
                if (idx !== -1) fileData[idx] = retry;
            }
        }

        // 按主题分组打包
        const batches = [];
        const errors = fileData.filter(f => f.error);
        const okFiles = fileData.filter(f => !f.error);

        errors.forEach(f => {
            batches.push({ files: [f], totalChars: 0, hasFailures: true, groupName: '读取失败' });
        });

        // 将文件按 FILE_GROUPS 归类
        const filesByGroup = {};
        for (const g of FILE_GROUPS) {
            filesByGroup[g.name] = { displayName: g.displayName, files: [] };
        }
        for (const f of okFiles) {
            let matched = false;
            for (const g of FILE_GROUPS) {
                if (g.prefixes && g.prefixes.some(p => f.fileName.startsWith(p))) {
                    filesByGroup[g.name].files.push(f);
                    matched = true;
                    break;
                }
            }
            if (!matched) {
                filesByGroup[FILE_GROUPS[0].name].files.push(f); // 兜底：未匹配分组归入引擎
            }
        }

        // 逐组打包（按 FILE_GROUPS 顺序：引擎核心 → 引擎扩展 → 播放器 → UI 与特效 → 工具 → 体检）
        for (const g of FILE_GROUPS) {
            const group = filesByGroup[g.name];
            if (!group || group.files.length === 0) continue;

            const groupFiles = group.files;
            const sorted = [...groupFiles].sort((a, b) => b.charCount - a.charCount);
            const used = new Set();

            for (const big of sorted) {
                if (used.has(big.fileName)) continue;
                if (big.charCount > HUGE_THRESHOLD) {
                    batches.push({ files: [big], totalChars: big.charCount, hasFailures: false, groupName: group.displayName });
                    used.add(big.fileName);
                    continue;
                }
                const pack = { files: [big], totalChars: big.charCount, hasFailures: false, groupName: group.displayName };
                used.add(big.fileName);
                const remaining = sorted.filter(f => !used.has(f.fileName)).sort((a, b) => a.charCount - b.charCount);
                for (const small of remaining) {
                    if (pack.totalChars + small.charCount <= HARD_LIMIT) {
                        pack.files.push(small);
                        pack.totalChars += small.charCount;
                        used.add(small.fileName);
                    } else if (pack.totalChars < SOFT_LIMIT && pack.totalChars + small.charCount <= HUGE_THRESHOLD) {
                        pack.files.push(small);
                        pack.totalChars += small.charCount;
                        used.add(small.fileName);
                    }
                    if (pack.totalChars >= HARD_LIMIT) break;
                }
                batches.push(pack);
            }
        }

        // 合并孤立小包：跨组就近并入前面的包，主题用 + 拼成混合标题
        // 强化：从最近的前包往前扫描，找第一个放得下的并入；25531 这类装不进的尾包仍独立成包
        const mergedBatches = [];
        for (const batch of batches) {
            if (batch.hasFailures) {
                mergedBatches.push(batch);
                continue;
            }
            let didMerge = false;
            for (let i = mergedBatches.length - 1; i >= 0; i--) {
                const target = mergedBatches[i];
                if (target.hasFailures || target.isFileList) continue;
                if (target.totalChars + batch.totalChars <= HARD_LIMIT) {
                    const mergedGroups = new Set([target.groupName, batch.groupName].filter(g => g && g !== '其他' && g !== '读取失败'));
                    target.groupName = mergedGroups.size > 0 ? [...mergedGroups].join('+') : (target.groupName || '其他');
                    target.files.push(...batch.files);
                    target.totalChars += batch.totalChars;
                    didMerge = true;
                    break;
                }
            }
            if (!didMerge) mergedBatches.push(batch);
        }

        // 2026-12-17：第 1 个包自动带「网页端协议 + 技术规范」，不用再手动点「复制网页端协议」。
        //   4 份合计约 30 KB，单包放得下；打 isRulesPack 标记，不参与后面的合并逻辑。
        statusDiv.textContent = '正在读取协议与规范...';
        const CORE_DOCS = [
            ['04 网页端协议.md', '../04 网页端协议.md'],
            ['09 架构铁律13条.md', '../文件汇总20260730/12 协议与准则/09 架构铁律13条.md'],
            ['08 文件协议.md', '../文件汇总20260730/12 协议与准则/08 文件协议.md'],
            ['12 网页端交付规范.md', '../文件汇总20260730/12 协议与准则/12 网页端交付规范.md']
        ];
        const coreParts = [];
        for (const [docName, rel] of CORE_DOCS) {
            const r = await readFileOnce(rel);
            if (r.error) { console.warn('[复制器] 规范读取失败', docName, r.error); continue; }
            coreParts.push(`// ===== ${docName} =====\n${r.content}`);
        }
        if (coreParts.length) {
            const coreContent = coreParts.join('\n\n');
            const coreBytes = byteLen(coreContent);
            mergedBatches.unshift({
                files: [{
                    fileName: '【第 1 条·必发】网页端协议 + 技术规范',
                    content: coreContent,
                    charCount: coreBytes,
                    lineCount: coreContent.split('\n').length,
                    isRulesPack: true
                }],
                totalChars: coreBytes,
                isRulesPack: true,
                groupName: '协议与规范'
            });
        }

        // 生成路径清单（全项目文件 + 规则提示）
        const ruleHint = [
            '// ============================================================',
            '// ⚠️ 发送代码时请严格遵守以下规则（网页端协作准则 V8.1.1）：',
            '//',
            '// 1. 发前后对比：',
            '//    小改默认发 3 组「一组一旧一新」，最少 2 组、最多 5 组；超过 5 组先问用户。',
            '//    ✅ 旧A → 新A，旧B → 新B（每组各自独立代码块，标明旧/新）',
            '//    ❌ 旧A + 旧B → 新A + 新B（不得多旧拼多新）',
            '//',
            '// 2. 一处改动 = 一组：同一文件的不同位置也是独立组，不是一个文件算一处。',
            '//',
            '// 3. 发完整文件：',
            '//    单个文件改动超过 5 组时，发完整文件替换，发之前先问用户确认，严禁省略或截断。',
            '//',
            '// 4. 收到文件后，请自动分析是否有缺失；但下方清单里标 ⊘ 的演出层文件本就剔出了包，',
            '//    它们的缺失属预期，不要追问补发。',
            '// ============================================================'
        ].join('\n');
        const fileListContent = ruleHint + '\n\n' + ALL_PROJECT_FILES.map(f => `// ${AI_EXCLUDE.has(f) ? '⊘ [已剔出复制包·纯演出层] ' : ''}${f}`).join('\n');

        // 尝试追加到最后一个包，放不下就独立成包
        const lastBatch = mergedBatches[mergedBatches.length - 1];
        if (lastBatch && lastBatch.totalChars + byteLen(fileListContent) <= SOFT_LIMIT) {
            lastBatch.files.push({
                fileName: '[附录] 完整文件路径清单',
                content: fileListContent,
                charCount: byteLen(fileListContent),
                lineCount: fileListContent.split('\n').length,
                isFileList: true
            });
            lastBatch.totalChars += byteLen(fileListContent);
        } else {
            mergedBatches.push({
                files: [{
                    fileName: '[附录] 完整文件路径清单',
                    content: fileListContent,
                    charCount: byteLen(fileListContent),
                    lineCount: fileListContent.split('\n').length,
                    isFileList: true
                }],
                totalChars: byteLen(fileListContent),
                isFileList: true
            });
        }

        // 如果追加后最后一个包太小，再与倒数第二个包合并
        if (mergedBatches.length >= 2) {
            const finalBatch = mergedBatches[mergedBatches.length - 1];
            const prevBatch = mergedBatches[mergedBatches.length - 2];
            if (finalBatch.totalChars < 18000 && prevBatch.totalChars + finalBatch.totalChars <= 52000) {
                prevBatch.files.push(...finalBatch.files);
                prevBatch.totalChars += finalBatch.totalChars;
                mergedBatches.pop();
            }
        }

        // ===== V6.5.2：按「真实复制载荷」复核每包字节数 =====
        //   旧版只拿文件正文合计（totalChars）去卡 65000，但实际粘给网页端的 fullPayload 还包含：
        //   包裹前/后提示语 + 清单 manifest + 每个文件的 `// ===== 文件名 =====` 头 + 文件间空行；
        //   这笔开销让「正文刚好卡线」的包实际变成 65.5~68 KB，网页端 DeepSeek 到上限就截断。
        //   这里用与渲染完全同一个 buildBatchPayload() 逐包量真实载荷；超限就把尾部文件挪去新包，
        //   单文件仍超就按差值切片（splitLargeFile），直到每包 fullPayload <= charLimit。
        function assignGroupMeta(list) {
            const counts = {};
            list.forEach(b => { const gn = b.groupName || '其他'; counts[gn] = (counts[gn] || 0) + 1; });
            const seen = {};
            return list.map((b, idx) => {
                const gn = b.groupName || '其他';
                seen[gn] = (seen[gn] || 0) + 1;
                return { batch: b, index: idx, groupBatchIndex: seen[gn], groupBatchTotal: counts[gn], globalTotal: list.length };
            });
        }

        function buildBatchPayload(batch, index, groupBatchIndex, groupBatchTotal, globalTotal) {
            const gn = batch.groupName || '其他';
            const manifestLines = batch.files.map(f => {
                const fn = f.fileName || '';
                const charInfo = `${f.charCount} 字节`;
                const lineInfo = f.lineCount ? `${f.lineCount} 行` : '';
                if (f.error) return `⚠️ ${fn}（读取失败: ${f.error}）`;
                if (f.partTotal && f.partTotal > 1) return `📄 ${fn} [第 ${f.partIndex}/${f.partTotal} 片·${charInfo}]`;
                if (f.isFileList) return `📋 ${fn}（${charInfo}）`;
                return `📄 ${fn}（${lineInfo}，${charInfo}）`;
            });
            const partLabel = batch.isSplit ? '（文件分片）' : '';
            const failLabel = batch.hasFailures ? ' ⚠️ 含读取失败' : '';
            const groupLabel = gn && gn !== '读取失败' ? `【${gn}】` : '';
            const manifest = `📦 ${groupLabel} 包 ${groupBatchIndex}/${groupBatchTotal}${partLabel}${failLabel}（共 ${batch.files.length} 个文件，合计 ${batch.totalChars} 字节）\n${manifestLines.join('\n')}`;

            let fullCode = batch.files.map(f => {
                const fn = f.fileName || '';
                if (f.error) return `// ===== ${fn} [读取失败: ${f.error}] =====`;
                if (f.partTotal && f.partTotal > 1) {
                    return `// ===== ${fn} [第 ${f.partIndex}/${f.partTotal} 片·共 ${f.charCount} 字符] =====\n${f.content}`;
                }
                return `// ===== ${fn} =====\n${f.content}`;
            }).join('\n\n');

            // 第一包开头注入 AI 上下文契约
            if (index === 0) {
                fullCode = AI_INTERFACE_NOTE + '\n\n' + fullCode;
            }

            const totalBytes = byteLen(fullCode);
            const prompts = GROUP_PROMPTS[gn] || { before: '', after: '' };
            const globalIndex = index + 1;
            const beforePrompt = groupBatchIndex === 1 && prompts.before
                ? `（⚠️ 全局 ${globalIndex}/${globalTotal} · ${gn} 开始，共 ${groupBatchTotal} 包。\n${prompts.before}）\n\n`
                : `（⚠️ 全局 ${globalIndex}/${globalTotal} · ${gn} 包 ${groupBatchIndex}/${groupBatchTotal} 开始，本包共 ${totalBytes} 字节。请回复"收到，${gn} 包 ${groupBatchIndex}"。）\n\n`;
            const afterPrompt = groupBatchIndex === groupBatchTotal && prompts.after
                ? `\n\n（⚠️ 全局 ${globalIndex}/${globalTotal} · ${gn} 包 ${groupBatchIndex}/${groupBatchTotal} 结束。${prompts.after}）`
                : `\n\n（⚠️ 全局 ${globalIndex}/${globalTotal} · ${gn} 包 ${groupBatchIndex}/${groupBatchTotal} 结束，请回复"收到，${gn} 包 ${groupBatchIndex} 已完成"。）`;
            const fullPayload = beforePrompt + manifest + '\n\n--- 代码开始 ---\n\n' + fullCode + afterPrompt;
            return { gn, groupLabel, partLabel, failLabel, manifest, fullCode, totalBytes, fullPayload };
        }

        // 复核循环：每轮量所有包真实载荷；第一只超限包 → 拆（尾部挪一文件 / 单文件切片）
        for (let pass = 0; pass < 200; pass++) {
            const metas = assignGroupMeta(mergedBatches);
            let bad = null;
            for (const m of metas) {
                const p = buildBatchPayload(m.batch, m.index, m.groupBatchIndex, m.groupBatchTotal, m.globalTotal);
                const bytes = byteLen(p.fullPayload);
                if (bytes > charLimit) { bad = { meta: m, bytes }; break; }
            }
            if (!bad) break;
            const b = bad.meta.batch;
            if (b.hasFailures) break;
            if (b.files.length > 1) {
                const moved = b.files.pop();
                b.totalChars -= moved.charCount;
                mergedBatches.splice(bad.meta.index + 1, 0, { files: [moved], totalChars: moved.charCount, hasFailures: false, groupName: b.groupName });
            } else {
                const f = b.files[0];
                if (!f.content) break;
                const over = bad.bytes - charLimit;
                const targetChunk = Math.max(2000, f.charCount - over - 512);
                const parts = splitLargeFile(f.fileName, f.content, targetChunk);
                if (parts.length <= 1) break;
                mergedBatches.splice(bad.meta.index, 1, ...parts.map(p => ({ files: [p], totalChars: p.charCount, hasFailures: false, groupName: b.groupName })));
            }
        }

        // 预计算：每组有多少个包
        const groupBatchCounts = {};
        mergedBatches.forEach(b => {
            const gn = b.groupName || '其他';
            groupBatchCounts[gn] = (groupBatchCounts[gn] || 0) + 1;
        });

        let currentGroup = null, groupBatchIndex = 0, groupBatchTotal = 0;

        // 渲染
        batchesDiv.innerHTML = '';
        mergedBatches.forEach((batch, index) => {
            const gn = batch.groupName || '其他';
            if (gn !== currentGroup) { currentGroup = gn; groupBatchIndex = 0; groupBatchTotal = groupBatchCounts[gn] || 1; }
            groupBatchIndex++;
            const card = document.createElement('div');
            card.className = 'batch-card';
            if (batch.hasFailures) card.classList.add('read-fail');

            const built = buildBatchPayload(batch, index, groupBatchIndex, groupBatchTotal, mergedBatches.length);
            const { groupLabel, partLabel, failLabel, manifest, fullCode, fullPayload } = built;

            card.innerHTML = `
                <div class="batch-header">
                    <span>📦 ${groupLabel} 包 ${groupBatchIndex}/${groupBatchTotal}${partLabel}${failLabel}（${batch.files.length} 文件 / ${batch.totalChars} 字符）</span>
                    <div class="header-btns">
                        <button class="download-batch-btn">📥 下载</button>
                        <button class="copy-batch-btn">📋 复制</button>
                    </div>
                </div>
                <div class="batch-manifest">${manifest.replace(/\n/g, '<br>')}</div>
                <div class="batch-code">${escapeHtml(fullPayload)}</div>
            `;

            card.dataset.batchCode = fullCode; // 供"选目录直写"复用纯代码内容（与单包下载一致）
            const copyBtn = card.querySelector('.copy-batch-btn');
            copyBtn.addEventListener('click', async () => {
                if (copyBtn.classList.contains('copied')) return;
                try {
                    await navigator.clipboard.writeText(fullPayload);
                    copyBtn.textContent = '已复制 ✓';
                    copyBtn.classList.add('copied');
                    card.classList.add('copied');
                    statusDiv.textContent = `✅ 已复制 ${gn} 包 ${groupBatchIndex}`;
                } catch (e) {
                    statusDiv.textContent = '❌ 复制失败，请重试';
                }
            });

            const downloadBtn = card.querySelector('.download-batch-btn');
            downloadBtn.addEventListener('click', () => {
                const blob = new Blob([fullCode], { type: 'text/plain;charset=utf-8' });
                const reader = new FileReader();
                reader.onload = () => {
                    const a = document.createElement('a');
                    a.href = reader.result;
                    a.download = `batch-${index + 1}.txt`;
                    a.click();
                };
                reader.readAsDataURL(blob);
                statusDiv.textContent = `✅ 已下载包 #${index + 1}`;
            });

            batchesDiv.appendChild(card);
        });

        statusDiv.textContent = `✅ 已生成 ${mergedBatches.length} 个复制包（按主题分组）`;
        document.getElementById('fcBtnAutoSend').style.display = 'inline-block';
        document.getElementById('fcBtnDownloadAll').style.display = 'inline-block';
    });

    // 一键全下：优先用 File System Access API 选目录直写（只弹一次，无逐包保存框）；浏览器不支持或用户取消目录选择时回退到逐个触发下载
    const downloadAllBtn = document.getElementById('fcBtnDownloadAll');
    let downloadingAll = false;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    downloadAllBtn.addEventListener('click', async () => {
        if (downloadingAll) return;
        const cards = Array.from(document.querySelectorAll('#fcBatches .batch-card'));
        const targets = cards.filter(c => !c.classList.contains('read-fail')); // 含读取失败的包无真实内容，跳过
        if (targets.length === 0) { alert('没有可下载的包'); return; }
        downloadingAll = true;
        downloadAllBtn.disabled = true;
        const originalText = downloadAllBtn.textContent;
        // file:// 下无 showDirectoryPicker，逐个下载必然弹框且默认下载文件夹。给明确指引而非直接失败。
        if (window.location && window.location.protocol === 'file:') {
            statusDiv.textContent = '⚠️ file:// 下无法指定下载位置。请双击 tools/启动工具箱.bat，用 http://localhost 打开后再点此按钮';
            downloadAllBtn.textContent = originalText;
            downloadAllBtn.disabled = false;
            downloadingAll = false;
            return;
        }
        try {
            // 方案A：选目录直写（Chrome/Edge 桌面支持，手机 Acode 一般不支持）
            if (window.showDirectoryPicker) {
                let dir;
                try {
                    dir = await window.showDirectoryPicker({ mode: 'readwrite' });
                } catch (pickerErr) {
                    // 手机 WebView 的 showDirectoryPicker 即使选中目录也可能误抛 AbortError，
                    // 不能当"用户取消"直接结束，否则"一键全下"没产物。统一走回退逐个下载。
                    throw new Error((pickerErr && pickerErr.name === 'AbortError') ? '目录选择未完成，已切换为逐个下载' : ((pickerErr && pickerErr.message) || '目录直写不可用'));
                }
                for (let i = 0; i < targets.length; i++) {
                    const fileName = `batch-${i + 1}.txt`;
                    const content = targets[i].dataset.batchCode || getBatchText(targets[i]);
                    downloadAllBtn.textContent = `写入 ${i + 1}/${targets.length}...`;
                    statusDiv.textContent = `📥 正在写入 ${fileName}`;
                    const handle = await dir.getFileHandle(fileName, { create: true });
                    const writable = await handle.createWritable();
                    await writable.write(content);
                    await writable.close();
                }
                const skipped = cards.length - targets.length;
                statusDiv.textContent = `✅ 已写入 ${targets.length} 个包到所选目录` + (skipped > 0 ? `（跳过 ${skipped} 个含读取失败的包）` : '');
                downloadAllBtn.textContent = originalText;
                downloadAllBtn.disabled = false;
                downloadingAll = false;
                return;
            }
        } catch (e) {
            statusDiv.textContent = `目录直写失败（${(e && e.message) || e}），回退为逐个下载`;
        }
        // 方案B（回退）：串行触发各分包下载按钮，间隔 500ms 规避浏览器多文件拦截
        downloadAllBtn.textContent = originalText;
        for (let i = 0; i < targets.length; i++) {
            downloadAllBtn.textContent = `下载中 ${i + 1}/${targets.length}...`;
            statusDiv.textContent = `📥 正在下载包 ${i + 1}/${targets.length}（弹出保存框请确认）`;
            targets[i].querySelector('.download-batch-btn').click();
            if (i < targets.length - 1) await sleep(500);
        }
        const skipped = cards.length - targets.length;
        statusDiv.textContent = `✅ 已触发 ${targets.length} 个包下载` + (skipped > 0 ? `（跳过 ${skipped} 个含读取失败的包）` : '');
        downloadAllBtn.textContent = originalText;
        downloadAllBtn.disabled = false;
        downloadingAll = false;
    });

    // 序列发送器（使用GROUP_PROMPTS）
    const sendBtn = document.getElementById('fcBtnAutoSend');
    let senderBar = null, sendIndex = 0, sendCancelled = false, sendBatches = [], senderKeyHandler = null;

    function getBatchText(card) {
        const codeBlock = card.querySelector('.batch-code');
        return codeBlock ? codeBlock.textContent : '';
    }

    // 从batch-header提取groupName和包序号
    function getGroupInfoFromCard(card) {
        const headerSpan = card.querySelector('.batch-header span');
        if (!headerSpan) return { gn: '其他', groupBatchIndex: 1, groupBatchTotal: 1 };
        const text = headerSpan.textContent || '';
        // 格式：📦 【引擎】 包 1/3（...
        const match = text.match(/【(.+?)】 包 (\d+)\/(\d+)/);
        if (match) {
            return { gn: match[1], groupBatchIndex: parseInt(match[2]), groupBatchTotal: parseInt(match[3]) };
        }
        // 格式：📦 包 1/5（... （无groupName）
        const match2 = text.match(/包 (\d+)\/(\d+)/);
        if (match2) {
            return { gn: '其他', groupBatchIndex: parseInt(match2[1]), groupBatchTotal: parseInt(match2[2]) };
        }
        return { gn: '其他', groupBatchIndex: 1, groupBatchTotal: 1 };
    }

    function renderSenderBar(showIndex, status) {
        if (!senderBar) return;
        const total = sendBatches.length;
        if (sendCancelled) {
            senderBar.innerHTML = '<span style="color:#f44336;">⏹ 已取消</span>';
            setTimeout(() => { if (senderBar?.parentNode) senderBar.remove(); }, 1000);
            return;
        }
        if (sendIndex >= total) {
            senderBar.innerHTML = `<span style="color:#4caf50;">✅ 全部完成！共发送 ${total} 包</span>
                <button style="background:#444;color:#fff;border:none;padding:4px 12px;border-radius:4px;cursor:pointer;font-size:12px;" id="senderCloseBtn">关闭</button>`;
            document.getElementById('senderCloseBtn').onclick = () => {
                senderBar?.remove(); senderBar = null; removeSenderKeyListener();
            };
            return;
        }
        const actualIndex = showIndex ?? sendIndex;
        const { gn, groupBatchIndex, groupBatchTotal } = getGroupInfoFromCard(sendBatches[actualIndex]);
        const chars = getBatchText(sendBatches[actualIndex]).length;
        const displayIndex = actualIndex + 1;
        const totalBatches = sendBatches.length;

        if (status === 'copyfail') {
            senderBar.innerHTML = `<span style="color:#f44336;">❌ 复制失败（浏览器拦截剪贴板），当前包未发出。请手动点该包『复制』按钮，或按 Enter 重试</span>
                <div style="display:flex;gap:8px;">
                    <button id="senderNextBtn" style="background:#ffd700;color:#1a1a2e;border:none;padding:6px 16px;border-radius:4px;cursor:pointer;font-weight:bold;font-size:12px;">重试当前包</button>
                    <button id="senderCancelBtn" style="background:#f44336;color:#fff;border:none;padding:6px 12px;border-radius:4px;cursor:pointer;font-size:12px;">取消</button>
                </div>`;
            document.getElementById('senderNextBtn').onclick = nextBatch;
            document.getElementById('senderCancelBtn').onclick = () => { sendCancelled = true; renderSenderBar(); };
            return;
        }
        if (status === 'copied') {
            if (sendIndex + 1 < sendBatches.length) {
                senderBar.innerHTML = `<span style="color:#4caf50;">✅ 已复制 全局 ${displayIndex}/${totalBatches} · 【${gn}】 组内 ${groupBatchIndex}/${groupBatchTotal}，按 <b>Enter</b> 复制下一包</span>
                    <div style="display:flex;gap:8px;">
                        <button id="senderNextBtn" style="background:#ffd700;color:#1a1a2e;border:none;padding:6px 16px;border-radius:4px;cursor:pointer;font-weight:bold;font-size:12px;">复制下一包 →</button>
                        <button id="senderCancelBtn" style="background:#f44336;color:#fff;border:none;padding:6px 12px;border-radius:4px;cursor:pointer;font-size:12px;">取消</button>
                    </div>`;
                document.getElementById('senderNextBtn').onclick = nextBatch;
                document.getElementById('senderCancelBtn').onclick = () => { sendCancelled = true; renderSenderBar(); };
            } else {
                senderBar.innerHTML = `<span style="color:#4caf50;">✅ 已复制 全局 ${displayIndex}/${totalBatches} · 【${gn}】 组内 ${groupBatchIndex}/${groupBatchTotal}，全部完成</span>`;
            }
        } else {
            senderBar.innerHTML = `<span>📦 全局 ${displayIndex}/${totalBatches} · 【${gn}】 组内 ${groupBatchIndex}/${groupBatchTotal}（${chars} 字符）→ 按 <b>Enter</b> 复制当前包</span>
                <div style="display:flex;gap:8px;">
                    <button id="senderNextBtn" style="background:#ffd700;color:#1a1a2e;border:none;padding:6px 16px;border-radius:4px;cursor:pointer;font-weight:bold;font-size:12px;">复制下一包 →</button>
                    <button id="senderCancelBtn" style="background:#f44336;color:#fff;border:none;padding:6px 12px;border-radius:4px;cursor:pointer;font-size:12px;">取消</button>
                </div>`;
            document.getElementById('senderNextBtn').onclick = nextBatch;
            document.getElementById('senderCancelBtn').onclick = () => { sendCancelled = true; renderSenderBar(); };
        }
    }

    async function nextBatch() {
        if (sendCancelled || sendIndex >= sendBatches.length) return;
        // 复制当前包
        const fullText = getBatchText(sendBatches[sendIndex]);
        let ok = true;
        try { await navigator.clipboard.writeText(fullText); } catch (e) { ok = false; }
        if (!ok) {
            // 复制失败：不推进 sendIndex，明确提示用户重试或手动复制
            renderSenderBar(sendIndex, 'copyfail');
            return;
        }
        // 显示"已复制当前包"，sendIndex 不变，确保显示的是当前刚复制的包
        renderSenderBar(sendIndex, 'copied');
        sendIndex++;
    }

    function addSenderKeyListener() {
        if (senderKeyHandler) return;
        senderKeyHandler = (e) => {
            if (e.key === 'Enter' && !sendCancelled && sendIndex < sendBatches.length && senderBar?.parentNode) {
                e.preventDefault(); nextBatch();
            }
            if (e.key === 'Escape' && senderBar?.parentNode) { sendCancelled = true; renderSenderBar(); }
        };
        document.addEventListener('keydown', senderKeyHandler);
    }

    function renderSenderBarForWait() {
        // 显示等待状态：下一个要复制的包
        renderSenderBar(sendIndex);
    }

    function removeSenderKeyListener() {
        if (senderKeyHandler) { document.removeEventListener('keydown', senderKeyHandler); senderKeyHandler = null; }
    }

    sendBtn.addEventListener('click', () => {
        const cards = document.querySelectorAll('#fcBatches .batch-card');
        if (!cards.length) { alert('请先生成复制包'); return; }
        sendBatches = Array.from(cards); sendIndex = 0; sendCancelled = false;
        senderBar?.remove();
        senderBar = document.createElement('div');
        senderBar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#1a1a2e;border-bottom:2px solid #ffd700;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;font-family:monospace;font-size:13px;color:#eee;';
        document.body.appendChild(senderBar);
        addSenderKeyListener();
        // 直接复制第一个包并显示已复制，无需用户再点一次
        setTimeout(() => nextBatch(), 100);
    });
})();