export const VER = 'tests/shop-truth-check.mjs V1.0.0';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const SHOP_HTML = join(REPO, 'tools', '8006-shop.html');
const SPEC_DOC = join(REPO, '文件汇总20260730', '10 待办事项和想法优化', '01 想法和优化.md');
const VERBOSE = process.env.VERBOSE === '1';
const SHOP_SRC = readFileSync(SHOP_HTML, 'utf8');
const SPEC_SRC = existsSync(SPEC_DOC) ? readFileSync(SPEC_DOC, 'utf8') : '';
const SCRIPT = [...SHOP_SRC.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
    .map(m => m[1]).join('\n');
function makeEl() {
    const el = {
        style: {}, dataset: {}, value: '', textContent: '', innerHTML: '', className: '',
        classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} },
        addEventListener() {}, removeEventListener() {},
        appendChild() {}, removeChild() {}, remove() {}, select() {}, focus() {}, click() {},
    };
    el.querySelector = () => makeEl();
    el.querySelectorAll = () => [];
    return el;
}
function makeDocument() {
    const byId = new Map();
    const doc = {
        getElementById(id) {
            if (!byId.has(id)) byId.set(id, makeEl());
            return byId.get(id);
        },
        createElement() { return makeEl(); },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        body: makeEl(),
    };
    return doc;
}
function makeStore(init) {
    const m = new Map(Object.entries(init || {}));
    return {
        getItem(k) { return m.has(k) ? m.get(k) : null; },
        setItem(k, v) { m.set(k, String(v)); },
        removeItem(k) { m.delete(k); },
        clear() { m.clear(); },
        _dump() { return Object.fromEntries(m); },
    };
}
function makeFakeDate(dateStr) {
    const RealDate = Date;
    const fixed = new RealDate(dateStr + 'T12:00:00+08:00').getTime();
    class FakeDate extends RealDate {
        constructor(...args) { if (args.length === 0) super(fixed); else super(...args); }
        static now() { return fixed; }
    }
    return FakeDate;
}
const API_EXPORT = `
;globalThis.__shop = {
    PRICE_UNLOCK_FIRST, PRICE_UNLOCK_NEXT, PRICE_POINT_FIRST, PRICE_POINT_NEXT,
    FREE_POINT_VALUE, DEFAULT_HEROES,
    unlockPrice, pointPrice, finalPrice, priceHtml, getDailyDiscount,
    normalizeShop, normalizeCultivated, expNeed, lvDisplay, heroTotalM, todayStr,
    buyHero, buyPoint, allocatePoint, allocateFree, useExpPool, openChest,
    getToken, setToken, getChests, setChests, expState, findEntry,
    getShop: () => shopData, getCultivated: () => cultivated, rebuildState,
};`;
function boot(dateStr, store) {
    const docObj = makeDocument();
    docObj.baseURI = 'file:///' + SHOP_HTML.replace(/\\/g, '/').replace(/ /g, '%20');
    function fileFetch(u) {
        try {
            const p = fileURLToPath(u instanceof URL ? u : new URL(String(u)));
            const body = readFileSync(p, 'utf8');
            return Promise.resolve({
                ok: true, status: 200, url: String(u),
                text: async () => body,
                json: async () => JSON.parse(body),
            });
        } catch (e) {
            return Promise.resolve({
                ok: false, status: 404, url: String(u),
                text: async () => '',
                json: async () => ({ __fetchError: String(e && e.message || e) }),
            });
        }
    }
    const ctxObj = {
        console, Math, Date: makeFakeDate(dateStr), localStorage: store || makeStore(),
        document: docObj, navigator: {}, window: {},
        URL, URLSearchParams, fetch: fileFetch,
        setTimeout: () => 0, clearTimeout: () => {},
        confirm: () => true,
        btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
        atob: (s) => Buffer.from(s, 'base64').toString('binary'),
        encodeURIComponent, decodeURIComponent, escape, unescape,
    };
    vm.createContext(ctxObj);
    vm.runInContext(SCRIPT + API_EXPORT, ctxObj, { filename: '8006-shop.html' });
    return ctxObj.__shop;
}
const rows = [];
class CheckFail extends Error {}
function check(id, title, fn) {
    let pass = false, note = '';
    const details = [];
    try {
        const r = fn(details);
        pass = !!(r && r.pass);
        note = (r && r.note) || '';
    } catch (e) {
        pass = false;
        note = (e instanceof CheckFail)
            ? String(e.message || '')
            : '检查器异常：' + (e && e.message ? e.message : String(e));
        details.push(String(e && e.stack || e));
    }
    rows.push({ id, title, pass, note, details });
    return pass;
}
function ok(cond, msg, details) {
    if (!cond) throw new CheckFail('未达标：' + msg);
    details.push('✓ ' + msg);
}
check('S1', '定价常量与设计稿 8.2 一致（解锁 20/50、属性点 50/100）', (d) => {
    const api = boot('2026-11-08');
    ok(api.PRICE_UNLOCK_FIRST === 20, `解锁首价 = 20（实际 ${api.PRICE_UNLOCK_FIRST}）`, d);
    ok(api.PRICE_UNLOCK_NEXT === 50, `解锁后续 = 50（实际 ${api.PRICE_UNLOCK_NEXT}）`, d);
    ok(api.PRICE_POINT_FIRST === 50, `属性点首价 = 50（实际 ${api.PRICE_POINT_FIRST}）`, d);
    ok(api.PRICE_POINT_NEXT === 100, `属性点后续 = 100（实际 ${api.PRICE_POINT_NEXT}）`, d);
    api.setToken(1000);
    const firstUnlock = api.unlockPrice();
    api.buyHero('张无忌');
    ok(api.unlockPrice() === 50, `解锁 1 个后价格切到 50（实际 ${api.unlockPrice()}）`, d);
    ok(api.getShop().bought.heroes === 1, '购买计数 heroes 累加到 1', d);
    const firstPoint = api.pointPrice();
    api.buyPoint({ id: 'pointAtk', key: 'atk', name: '攻击点' });
    ok(firstPoint === 50, `首个属性点报价 50（实际 ${firstPoint}）`, d);
    ok(api.pointPrice() === 100, `买 1 个属性点后价格切到 100（实际 ${api.pointPrice()}）`, d);
    return { pass: true, note: '常量与设计稿逐字一致，行为切换正常' };
});
function findDateWithDiscount(itemId, from) {
    const api = boot('2026-11-08');
    const start = new Date(from + 'T12:00:00+08:00').getTime();
    for (let i = 0; i < 400; i++) {
        const dt = new Date(start + i * 86400000);
        const s = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' +
            String(dt.getDate()).padStart(2, '0');
        const dd = api.getDailyDiscount(s);
        if (dd[itemId]) return s;
    }
    return null;
}
check('S2', '显示价 = 实际扣除（含折扣、折扣限量、折扣用完后恢复原价）', (d) => {
    const plainDate = '2026-11-08';
    {
        const api = boot(plainDate);
        const dd = api.getDailyDiscount(plainDate);
        if (dd.unlock) { d.push(`（${plainDate} 恰好有解锁折扣，2a 跳过该项）`); }
        else {
            api.setToken(1000);
            const shown = api.finalPrice(api.unlockPrice(), 'unlock');
            const before = api.getToken();
            api.buyHero('宋青书');
            ok(before - api.getToken() === shown, `无折扣日解锁：显示 ${shown} 令，实扣 ${before - api.getToken()} 令`, d);
        }
    }
    const dUnlock = findDateWithDiscount('unlock', '2026-01-01');
    const dPoint = findDateWithDiscount('pointAtk', '2026-01-01');
    ok(!!dUnlock && !!dPoint, '能在 400 天里各找到一天有解锁/攻击点折扣（日期种子可复现）', d);
    {
        const api = boot(dUnlock);
        const dd = api.getDailyDiscount(dUnlock)['unlock'];
        api.setToken(5000);
        const names = ['张无忌', '韦一笑', '小昭·姊'];
        const seen = [];
        for (let i = 0; i < dd.quota + 1; i++) {
            const base = api.unlockPrice();
            const shown = api.finalPrice(base, 'unlock');
            const before = api.getToken();
            api.buyHero(names[i]);
            const delta = before - api.getToken();
            seen.push({ base, shown, delta });
            ok(delta === shown, `折扣第 ${i + 1} 次：显示 ${shown}、实扣 ${delta}（base ${base}）`, d);
        }
        const last = seen[seen.length - 1];
        ok(last.delta === last.base, `限量 ${dd.quota} 个买满后按原价 ${last.base} 扣除（实际 ${last.delta}）`, d);
    }
    {
        const api = boot(dPoint);
        const dd = api.getDailyDiscount(dPoint)['pointAtk'];
        api.setToken(5000);
        for (let i = 0; i < dd.quota + 1; i++) {
            const base = api.pointPrice();
            const shown = api.finalPrice(base, 'pointAtk');
            const before = api.getToken();
            api.buyPoint({ id: 'pointAtk', key: 'atk', name: '攻击点' });
            const delta = before - api.getToken();
            ok(delta === shown, `属性点折扣第 ${i + 1} 次：显示 ${shown}、实扣 ${delta}（base ${base}）`, d);
        }
    }
    {
        const api = boot(dPoint);
        for (const t of [{ id: 'pointAtk', key: 'atk' }, { id: 'pointDef', key: 'def' }, { id: 'pointHp', key: 'hp' }]) {
            const html = api.priceHtml(api.pointPrice(), t.id);
            const nums = [...html.matchAll(/class="price-now">(\d+)/g)].map(m => Number(m[1]));
            ok(nums.length === 1 && nums[0] === api.finalPrice(api.pointPrice(), t.id),
                `${t.key} 页面现价 ${nums[0]} = finalPrice ${api.finalPrice(api.pointPrice(), t.id)}`, d);
        }
    }
    return { pass: true, note: '显示价与扣款逐次对账一致，折扣限量后恢复原价' };
});
check('S3', '每日折扣：日期种子确定性 / 每天 1-2 项 / 5-9 折 / 限量 1-2 / 跨日作废', (d) => {
    const api = boot('2026-11-08');
    const dates = [];
    const base = new Date('2026-01-01T12:00:00+08:00').getTime();
    for (let i = 0; i < 60; i++) {
        const dt = new Date(base + i * 86400000);
        dates.push(dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0'));
    }
    let signatures = 0;
    for (const s of dates) {
        const a = api.getDailyDiscount(s);
        const b = api.getDailyDiscount(s);
        ok(JSON.stringify(a) === JSON.stringify(b), `${s} 同一天两次结果一致`, d);
        const ids = Object.keys(a);
        ok(ids.length >= 1 && ids.length <= 2, `${s} 折扣项数 ${ids.length} ∈ [1,2]`, d);
        for (const id of ids) {
            ok(a[id].rate >= 5 && a[id].rate <= 9, `${s} ${id} 折扣 ${a[id].rate} 折 ∈ [5,9]`, d);
            ok(a[id].quota >= 1 && a[id].quota <= 2, `${s} ${id} 限量 ${a[id].quota} ∈ [1,2]`, d);
        }
        signatures += JSON.stringify(a).length;
    }
    const distinct = new Set(dates.map(s => JSON.stringify(api.getDailyDiscount(s)))).size;
    ok(distinct > 4, `60 天出现 ${distinct} 种折扣结果（非恒定）`, d);
    const shop = api.normalizeShop({
        bought: { heroes: 1, points: 1 },
        bag: { atk: 2, def: 0, hp: 0, free: 0, exp: 0 },
        discountUsed: { '2026-11-07|unlock': 2, '2026-11-08|unlock': 1 },
        exp: {},
    });
    ok(!('2026-11-07|unlock' in shop.discountUsed), '昨天(11-07)的折扣已购计数被丢弃', d);
    ok(shop.discountUsed['2026-11-08|unlock'] === 1, '今天(11-08)的折扣已购计数保留', d);
    return { pass: true, note: '折扣规则 60 天全量合规，跨日计数正确作废' };
});
check('S4', '属性点权重单一真源：页面文案 = 代码常量（0.1/0.1/0.25），1 点不足以升级', (d) => {
    const api = boot('2026-11-08');
    ok(!SHOP_SRC.includes('每个自带 1 级'), '商店页已无「每个自带 1 级」这句旧文案', d);
    ok(/统一权重：攻 \/ 防 \+0\.1 · 血 \+0\.25/.test(SHOP_SRC), '同页加点区写着「攻/防 +0.1 · 血 +0.25」', d);
    ok(api.FREE_POINT_VALUE.atk === 0.1 && api.FREE_POINT_VALUE.def === 0.1 && api.FREE_POINT_VALUE.hp === 0.25,
        `代码权重 = 攻 ${api.FREE_POINT_VALUE.atk} / 防 ${api.FREE_POINT_VALUE.def} / 血 ${api.FREE_POINT_VALUE.hp}`, d);
    const shop = api.getShop();
    shop.bag.atk = 5;
    const entry = api.findEntry('小昭·妹');
    ok(!!entry, '默认角色 小昭·妹 已解锁（可做实测）', d);
    const before = { atk: entry.points.atk, lv: api.lvDisplay(entry), m: api.heroTotalM(entry) };
    api.allocatePoint('小昭·妹', 'atk');
    const after = { atk: entry.points.atk, lv: api.lvDisplay(entry), m: api.heroTotalM(entry) };
    ok(Math.abs((after.atk - before.atk) - 0.1) < 1e-9, `分配 1 点：攻 ${before.atk} → ${after.atk}（+0.1）`, d);
    ok(Math.abs((after.m - before.m) - 0.1) < 1e-9, `总 M ${before.m} → ${after.m}（+0.1，不是 +1）`, d);
    ok(after.lv === before.lv, `等级显示 Lv${before.lv} → Lv${after.lv}（0.1 点不足以升 1 级）`, d);
    shop.bag.atk += 9;
    for (let i = 0; i < 9; i++) api.allocatePoint('小昭·妹', 'atk');
    ok(api.lvDisplay(entry) === before.lv + 1, `再补 9 点（共 10 点）才 Lv${before.lv} → Lv${api.lvDisplay(entry)}`, d);
    return {
        pass: true,
        note: '1 点 = 攻/防 +0.1、血 +0.25，凑满 +1 M 才升 1 级；页面文案与常量一致，旧「自带 1 级」已删。',
    };
});
function readIf(p) { return existsSync(p) ? readFileSync(p, 'utf8') : ''; }
check('S5', '宝箱掉率单源：dropRates 表 → CONFIG → 511/212/页面同源', (d) => {
    ok(/属性点 40% \/ 经验 40% \/ 圣火令 20%/.test(SHOP_SRC), '商店页写「属性点40% / 经验40% / 圣火令20%」（设计稿已下线，不再比对）', d);
    ok(/if \(r < 0\.4\)/.test(SCRIPT) && /else if \(r < 0\.8\)/.test(SCRIPT), '开箱代码阈值 0.4 / 0.8（=40% / 40% / 剩余20%）', d);
    ok(/const gain = 8 \+ Math\.floor\(Math\.random\(\) \* 8\)/.test(SCRIPT), '经验单次 8-15 与设计稿一致', d);
    ok(/不出售 · 宝箱专属（单次 8-15 点）/.test(SHOP_SRC), '商店页经验包文案写 8-15', d);
    ok(!/第 1 关 3% → 第 7 关 9%/.test(SHOP_SRC.replace(/\/\/.*$/gm, '')), '商店页代码里没有写死「3%→9%」', d);
    ok(/loadDropRates/.test(SHOP_SRC) && /content\/001-game-data\.json/.test(SHOP_SRC), '商店页掉率文案走 loadDropRates 读 content/001-game-data.json', d);
    const report = readIf(join(REPO, 'player', '511-battle-report.js'));
    const config = readIf(join(REPO, 'core', '201-config-5v5.js'));
    const chain = readIf(join(REPO, 'core', '212-battle-attack-chain.js'));
    const data = JSON.parse(readIf(join(REPO, 'content', '001-game-data.json')));
    const dr = data.dropRates || {};
    ok(Array.isArray(dr.chestClearByStage) && dr.chestClearByStage.length > 1, `dropRates 表有分关掉率（${(dr.chestClearByStage || []).join('/')}）`, d);
    ok(typeof dr.chestKill === 'number' && typeof dr.chestFirstClearBonus === 'number', 'dropRates 表有 chestKill 与 chestFirstClearBonus', d);
    ok(/CONFIG\.CHEST_CLEAR_RATES/.test(config) && /CONFIG\.CHEST_FIRST_CLEAR_BONUS/.test(config) && /CONFIG\.CHEST_DROP_RATE/.test(config),
        'core/201 applyDropRates 把三项都合并进 CONFIG', d);
    ok(/CONFIG\.CHEST_CLEAR_RATES/.test(report) && /CONFIG\.CHEST_FIRST_CLEAR_BONUS/.test(report),
        'player/511 通关掉率读 CONFIG.CHEST_CLEAR_RATES + 首通加成', d);
    ok(/(?:CONFIG|C)\.CHEST_DROP_RATE\s*\/\s*100/.test(chain), 'core/212 击杀掉箱按 CONFIG.CHEST_DROP_RATE/100 换算', d);
    ok(!/chestClearRate\s*=\s*\d+\s*\/\s*100/.test(report), 'player/511 里没有写死的通关掉率数字', d);
    ok(!/首通|firstClear|first_clear/.test(chain), 'core/212 不自己实现首通加成（统一由 511 的 CONFIG 口径出）', d);
    return {
        pass: true,
        note: `掉率单源：dropRates（${(dr.chestClearByStage || []).slice(1).join('/')}% + 首通 ${dr.chestFirstClearBonus}%、击杀 ${dr.chestKill}%）` +
            '→ core/201 合并进 CONFIG → 511/212 只读 CONFIG，页面文案也读同一张表。',
    };
});
check('S6', '页面不许宣称未实现的「50 积分 = 1 令」（没兑换入口就不写）', (d) => {
    ok(!/50\s*积分[^\n]{0,12}(=|＝|→)\s*1\s*令/.test(SHOP_SRC), '商店页没有「50 积分 = 1 令」这句文案', d);
    ok(!/50\s*积分[^\n]{0,12}(=|＝|→)\s*1\s*令/.test(SPEC_SRC), '设计稿里也没有这句（已下线）', d);
    const files = [];
    for (const dir of ['ui', 'player', 'core', 'infra', 'tools']) {
        const abs = join(REPO, dir);
        if (!existsSync(abs)) continue;
        for (const name of readdirSync(abs)) {
            if (/\.(js|html)$/.test(name)) files.push(join(abs, name));
        }
    }
    const hits = [];
    for (const f of files) {
        const src = readFileSync(f, 'utf8');
        if (f.endsWith('8006-shop.html')) continue;   // 页面文案本身
        const hasScoreRead = /ming_vote_score|getScore|voteScore/.test(src);
        const hasTokenWrite = /ming_holy_token|setToken|holyToken/.test(src);
        if (hasScoreRead && hasTokenWrite) hits.push(f.replace(REPO + '\\', '').replace(REPO + '/', ''));
    }
    d.push(hits.length ? '候选同时读写积分/圣火令的文件：' + hits.join('、') : '没有任何文件同时读写积分与圣火令');
    let exchange = false;
    for (const f of files) {
        if (f.endsWith('8006-shop.html')) continue;
        const src = readFileSync(f, 'utf8');
        if (/(score|积分)[^\n]{0,40}(-|－)\s*50/.test(src) && /(token|圣火令)[^\n]{0,20}\+\s*1|setToken\([^\n]*\+\s*1/.test(src)) {
            exchange = true;
            d.push('疑似兑换实现：' + f);
        }
    }
    ok(!exchange, '没有任何「扣 50 积分 → 加 1 圣火令」的实现', d);
    return {
        pass: true,
        note: '页面与设计稿都不再宣称积分换令；全库也确实没有兑换实现——文案与代码一致（都不做）。',
    };
});
check('S7', '购买链先扣圣火令、后写存档；存档写失败 catch 不回滚 ⇒ 扣钱不给货', (d) => {
    const heroBody = (SHOP_SRC.match(/function buyHero[\s\S]*?\n\}\r?\n/) || [''])[0];
    const pointBody = (SHOP_SRC.match(/function buyPoint[\s\S]*?\n\}\r?\n/) || [''])[0];
    ok(!!heroBody && !!pointBody, '能定位 buyHero / buyPoint 函数体', d);
    for (const [name, body] of [['buyHero', heroBody], ['buyPoint', pointBody]]) {
        const iToken = body.indexOf('setToken(token - price)');
        const iSave = body.indexOf(name === 'buyHero' ? 'saveCultivated()' : 'saveShop()');
        ok(iToken >= 0 && iSave >= 0 && iSave < iToken, `${name}：先落货并存档、成功后才扣圣火令`, d);
        const catchPart = body.slice(body.indexOf('catch'));
        ok(/setToken\s*\(\s*snapToken\s*\)/.test(catchPart), `${name}：catch 回滚到 snapToken`, d);
    }
    const chestBody = (SHOP_SRC.match(/function openChest[\s\S]*?\n\}\r?\n/) || [''])[0];
    const iChest = chestBody.indexOf('setChests(c - 1)');
    const iChestSave = chestBody.indexOf('saveShop()');
    ok(iChest >= 0 && iChestSave >= 0 && iChestSave < iChest, 'openChest：先存档成功、后扣宝箱', d);
    const chestCatch = chestBody.slice(chestBody.indexOf('catch'));
    ok(/setChests\s*\(\s*c\s*\)|setChests\s*\(\s*snapChest\s*\)/.test(chestCatch), 'openChest：catch 归还宝箱', d);
    return { pass: true, note: '三条购买链均为「先落货/存档、后扣币」，catch 回滚到快照。' };
});
const reds = rows.filter(r => !r.pass);
console.log(`${VER}`);
console.log(`商店真值检查：${rows.length} 条判据，绿 ${rows.length - reds.length}，红 ${reds.length}`);
for (const r of rows) {
    console.log(`  ${r.pass ? 'PASS' : 'RED '} ${r.id} ${r.title}`);
    if (!r.pass) console.log(`       → ${r.note}`);
    if (VERBOSE) for (const line of r.details) console.log(`       ${line}`);
}
if (reds.length) {
    console.log('\n红项均为 tools/8006-shop.html（主代码）或设计稿/文案侧问题，按体检纪律转交，不在本检查器内改。');
    console.log('转交块见 tests/known-transfers.md（D14 商店真值）。');
}
process.exit(reds.length ? 1 : 0);
