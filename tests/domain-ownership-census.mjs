#!/usr/bin/env node
// tests/domain-ownership-census.mjs | V1.0.0 | 2026-12-15（看板 #192）
// 咬什么：体检规则的「号段账本」和「归属账本」是两套各自维护的真源——
//   domains.json 按槽位号（229-334 + 若干盲段）声明 15 个机制域的边界，
//   rule-domains.json 按文件名声明每条规则属于哪个域。
//   两者从没做过机器对账：槽位是否有重叠、规则号是否落在自己登记的那个域、
//   域表自称几个域、某域实际登记数是否超过它的槽位容量——全靠人肉看。
//
// ★ 为什么不判红：这套账本是「登记纪律」，不是判据。真去改它（重划槽位/重登记归属）
//   属于会改账本口径的事，且 domains.json 的 note 已明确写「173–228 按实际内容登记，
//   不再按号段校验」⇒ 号段本身就不是强约束。故本件只报结构事实，不进 --enforce、不改退码。
//
// 六项可机器确证的查法：
//   ① 号段重叠：两个域声明了同一槽位号（归属天生二义）
//   ② 号段外规则：规则号 ≥ claimFrom 却不在任何槽位里（新规则没按号段认领）
//   ③ 归属冲突：规则号落在 A 域槽位，rule-domains 却登记成 B 域
//   ④ 归属缺失 / 登记幽灵：磁盘有没登记、登记了没文件
//   ⑤ 域表自称数：note 里「N 大机制域」vs 实际最大 D 号
//   ⑥ 超容：某域登记规则数 > 它所有槽位加起来能装的数量
//   另附结构性统计：前号段（< legacyRange）规则数、legacy 段规则数、空槽数——
//   这些不是错，是让读报告的人知道「号段校验实际覆盖了几条」。
//
// 自证：七组离线夹具验六查正反路径 + 咬牙把一条归属改错 ⇒ 必显形。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VER = 'tests/domain-ownership-census.mjs V1.0.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

// 文件名 → 规则号。四位段 9024 → 24；旧三位段 24-x.js → 24；无号 → null。
export function ruleNoOf(name) {
    const m = String(name || '').match(/^(\d{3,4})[-_]/);
    if (!m) return null;
    const n = Number(m[1]);
    if (m[1].length === 4 && n >= 9000) return n - 9000;
    return n;
}

// 域表 → 槽位图。返回 { map: {号: 域id}, overlaps: [{slot, a, b}] }
export function buildSlots(domainsJson) {
    const map = Object.create(null);
    const overlaps = [];
    for (const d of (domainsJson && domainsJson.domains) || []) {
        const ranges = [];
        if (Array.isArray(d.slots) && d.slots.length === 2) ranges.push(d.slots);
        for (const r of d.extraSlots || []) if (Array.isArray(r) && r.length === 2) ranges.push(r);
        for (const [a, b] of ranges) {
            for (let n = a; n <= b; n++) {
                if (map[n]) overlaps.push({ slot: n, a: map[n], b: d.id });
                else map[n] = d.id;
            }
        }
    }
    return { map, overlaps };
}

// 某域槽位总容量
export function capacityOf(d) {
    const ranges = [];
    if (Array.isArray(d.slots) && d.slots.length === 2) ranges.push(d.slots);
    for (const r of d.extraSlots || []) if (Array.isArray(r) && r.length === 2) ranges.push(r);
    return ranges.reduce((s, [a, b]) => s + Math.max(0, b - a + 1), 0);
}

// 纯函数：全量对账。input = { files, registry, domainsJson, note }
export function reconcile(input) {
    const files = input.files || [];
    const registry = input.registry || {};
    const domJson = input.domainsJson || {};
    const note = input.note != null ? input.note : (domJson.note || '');
    const claimFrom = Number(domJson.claimFrom || 0);
    const legacy = Array.isArray(domJson.legacyRange) ? domJson.legacyRange : [0, 0];

    const { map, overlaps } = buildSlots(domJson);
    const findings = [];
    const stats = { total: files.length, inSlot: 0, legacy: 0, pre: 0, outOfRange: 0, emptySlots: 0 };

    for (const f of files) {
        const no = ruleNoOf(f);
        const own = registry[f];
        if (!own) findings.push({ key: '归属缺失', item: f, detail: 'health-rules 里有这个文件，rule-domains.json 没登记归属' });
        if (no == null) continue;
        const slotDom = map[no];
        if (slotDom) {
            stats.inSlot++;
            if (own && slotDom !== own) findings.push({ key: '归属冲突', item: f, detail: `号 ${no} 落在 ${slotDom} 的槽位，却登记成 ${own}` });
        } else if (no >= claimFrom) {
            stats.outOfRange++;
            findings.push({ key: '号段外规则', item: f, detail: `号 ${no} ≥ claimFrom ${claimFrom}，但不在任何域槽位里` });
        } else if (no >= legacy[0] && no <= legacy[1]) {
            stats.legacy++;
        } else {
            stats.pre++;
        }
    }

    for (const f of Object.keys(registry)) {
        if (!files.includes(f)) findings.push({ key: '登记幽灵', item: f, detail: 'rule-domains.json 登记了，磁盘上没这个规则文件' });
    }

    const ids = new Set(((domJson.domains) || []).map(d => String(d.id || '')));
    for (const [f, dom] of Object.entries(registry)) {
        if (!ids.has(String(dom))) findings.push({ key: '未定义域引用', item: f, detail: `登记为 ${dom}，但 domains.json 里没有这个域` });
    }

    for (const o of overlaps) {
        findings.push({ key: '号段重叠', item: `槽 ${o.slot}`, detail: `${o.a} 与 ${o.b} 都声明了这个号` });
    }

    // 域表自称数
    let stated = null;
    const m = String(note).match(/(\d+)\s*大机制域/);
    if (m) stated = Number(m[1]);
    let maxId = 0;
    for (const id of ids) {
        const mm = String(id).match(/^D(\d+)$/);
        if (mm) maxId = Math.max(maxId, Number(mm[1]));
    }
    if (stated !== null && stated !== maxId) {
        findings.push({ key: '域表自称数', item: 'domains.json note', detail: `note 称「${stated} 大机制域」，实际到 D${maxId}` });
    }
    stats.domainStated = stated;
    stats.domainActual = maxId;

    // 超容
    const byDom = Object.create(null);
    for (const dom of Object.values(registry)) byDom[dom] = (byDom[dom] || 0) + 1;
    for (const d of (domJson.domains) || []) {
        const n = byDom[d.id] || 0;
        const cap = capacityOf(d);
        if (n > cap) findings.push({ key: '超容', item: d.id, detail: `登记 ${n} 条规则，槽位只能装 ${cap} 个（超 ${n - cap}）` });
    }

    // 空槽：claimFrom 起、域表覆盖到的最大号之间的未落地槽位
    let maxSlot = 0;
    for (const k of Object.keys(map)) maxSlot = Math.max(maxSlot, Number(k));
    if (claimFrom > 0) {
        for (let n = claimFrom; n <= maxSlot; n++) {
            if (!map[n]) continue;
            const hit = files.some(f => ruleNoOf(f) === n);
            if (!hit) stats.emptySlots++;
        }
    }
    return { findings, stats, overlaps };
}

function selfCheck() {
    const rows = [];
    const add = (label, ok, detail) => rows.push({ label, ok: !!ok, detail: detail || '' });

    add('① 四位段取号', ruleNoOf('9024-jiuyang-heal-pct.js') === 24, String(ruleNoOf('9024-jiuyang-heal-pct.js')));
    add('① 三位段取号', ruleNoOf('143-xx.js') === 143, '');
    add('① 无号返回 null', ruleNoOf('helper.js') === null, '');

    const dom = {
        claimFrom: 229, legacyRange: [173, 228],
        note: '体检 9 大机制域的唯一边界表',
        domains: [
            { id: 'D1', slots: [229, 231], extraSlots: [] },
            { id: 'D2', slots: [232, 234], extraSlots: [[230, 230]] }
        ]
    };
    const { overlaps } = buildSlots(dom);
    add('② 号段重叠显形', overlaps.length === 1 && overlaps[0].slot === 230, JSON.stringify(overlaps));
    add('② 无重叠时为空', buildSlots({ domains: [{ id: 'D1', slots: [1, 2] }] }).overlaps.length === 0, '');
    add('② 容量按多段累加', capacityOf(dom.domains[1]) === 4, String(capacityOf(dom.domains[1])));

    const ok = reconcile({ files: ['9229-a.js'], registry: { '9229-a.js': 'D1' }, domainsJson: dom });
    add('③ 干净样本：无冲突', !ok.findings.some(f => f.key === '归属冲突' || f.key === '号段外规则'), JSON.stringify(ok.findings));
    add('③ 域表自称数显形', ok.findings.some(f => f.key === '域表自称数'), '');

    const bad = reconcile({
        files: ['9229-a.js', '9230-b.js', '9400-c.js', '005-old.js'],
        registry: { '9229-a.js': 'D2', '9230-b.js': 'D1', '9400-c.js': 'D1', 'ghost.js': 'D9' },
        domainsJson: dom
    });
    add('④ 归属冲突抓到 D2', bad.findings.some(f => f.key === '归属冲突' && f.item === '9229-a.js'), '');
    add('④ 号段外规则抓到', bad.findings.some(f => f.key === '号段外规则' && f.item === '9400-c.js'), '');
    add('④ 归属缺失抓到', bad.findings.some(f => f.key === '归属缺失' && f.item === '005-old.js'), '');
    add('④ 登记幽灵抓到', bad.findings.some(f => f.key === '登记幽灵' && f.item === 'ghost.js'), '');
    add('④ 未定义域引用抓到', bad.findings.some(f => f.key === '未定义域引用' && f.item === 'ghost.js'), '');
    add('④ 前号段不计错只统计', bad.stats.pre === 1 && !bad.findings.some(f => f.item === '005-old.js' && f.key === '号段外规则'), '');

    // 咬牙：把唯一一条正确归属改错，必须显形（不是恒绿装饰）
    const bite = reconcile({ files: ['9229-a.js'], registry: { '9229-a.js': 'D2' }, domainsJson: dom });
    add('⑤ 咬牙：改错归属必显形', bite.findings.some(f => f.key === '归属冲突'), JSON.stringify(bite.findings));

    const over = reconcile({
        files: ['9229-a.js', '9230-b.js', '9231-c.js', '9232-d.js'],
        registry: { '9229-a.js': 'D1', '9230-b.js': 'D1', '9231-c.js': 'D1', '9232-d.js': 'D1' },
        domainsJson: dom
    });
    add('⑥ 超容显形(D1 3槽4条)', over.findings.some(f => f.key === '超容' && f.item === 'D1'), JSON.stringify(over.findings));

    const bad2 = rows.filter(r => !r.ok);
    if (bad2.length) {
        console.error('❌ domain-ownership-census 自证失败：' + bad2.map(r => r.label + ' ' + r.detail).join('；'));
        process.exit(1);
    }
    console.log(`✅ domain-ownership-census 自证 ${rows.length}/${rows.length} PASS（VER ${VER}；含咬牙错归属显形）`);
}

function main() {
    const readJ = rel => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
    const domJson = readJ('tests/_registry/domains.json');
    const rdRaw = readJ('tests/_registry/rule-domains.json');
    const registry = rdRaw.files || {};
    const files = fs.readdirSync(path.join(ROOT, 'tests', 'health-rules')).filter(f => f.endsWith('.js')).sort();

    const { findings, stats } = reconcile({ files, registry, domainsJson: domJson });

    console.log('=== 体检规则号段/归属双向对账 V1.0.0 ===');
    console.log(`规则文件 ${stats.total} 个｜落在域槽位内 ${stats.inSlot}｜legacy(${domJson.legacyRange[0]}-${domJson.legacyRange[1]}) ${stats.legacy}｜前号段(未纳入槽位制) ${stats.pre}｜号段外 ${stats.outOfRange}`);
    console.log(`域表：note 称 ${stats.domainStated == null ? '无' : stats.domainStated} 域，实际 D${stats.domainActual}；claimFrom ${domJson.claimFrom}；空槽 ${stats.emptySlots} 个`);

    const byKey = Object.create(null);
    for (const f of findings) (byKey[f.key] = byKey[f.key] || []).push(f);
    if (!findings.length) {
        console.log('✅ 六项对账均无差异');
    } else {
        console.log(`⚠ 发现 ${findings.length} 处账本差异（只报不判红，改账本由人决定）：`);
        for (const [key, arr] of Object.entries(byKey)) {
            console.log(`  【${key}】${arr.length} 处`);
            for (const f of arr.slice(0, 8)) console.log(`    · ${f.item}：${f.detail}`);
            if (arr.length > 8) console.log(`    · …另有 ${arr.length - 8} 处同类`);
        }
    }
    console.log('本件只报结构事实、不判红、不进 --enforce；号段/归属口径变更须人工拍板。');
}

if (process.argv.includes('--selftest')) selfCheck();
else main();