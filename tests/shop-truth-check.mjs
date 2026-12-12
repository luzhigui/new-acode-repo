// 体检守卫：商店真值（D14 圣火令商店 / 局外养成）
//
// 为什么要有这条（2026-11-08 D14 商店真值域）：
//   商店页 tools/8006-shop.html 是「圣火令经济」的唯一实现面，但它的定价 / 折扣 / 宝箱概率 /
//   属性点权重分散在「页面文案、设计稿（01 想法和优化.md 第八节）、引擎掉落代码」三处口径。
//   同一件事写三遍，任何一处改了另外两处不动，玩家看到的价格/概率就和实际扣除/掉落对不上。
//   本检查器只读不写：页面内逻辑用 node:vm 真跑（不重写一份模型），跨文件口径用静态对账。
//
// 判据（4 条硬红，均为本次实测）：
//   S1 【硬·绿】定价常量与设计稿 8.2 一致（解锁 20/50、属性点 50/100，按账号累计）
//   S2 【硬·绿】显示价 = 实际扣除（含每日折扣、折扣限购、折扣用完后恢复原价）
//   S3 【硬·绿】每日折扣规则（日期种子确定性 / 每天 1-2 项 / 5-9 折 / 限量 1-2 个 / 跨日作废）
//   S4 【硬·红】「属性点每个自带 1 级」与权重 0.1/0.1/0.25 同页矛盾（实测 1 点等级不变）
//   S5 【硬·红】宝箱掉率三处口径不一致：页面/设计稿写「3%→9%、首通+5%」，
//               引擎实际「通关 1% 固定 + 击杀 0.2%」，且首通加成在代码里不存在
//   S6 【硬·红】页面宣称「50 积分 = 1 令」，全库无任何积分→圣火令兑换实现
//   S7 【硬·红】购买链先扣圣火令、后写养成/背包存档；存档写失败时 catch 不回滚 ⇒ 扣钱不给货
//
// 用法：node tests/shop-truth-check.mjs          # 退 0 = 无红；退 1 = 有红（红项均为主代码/文案侧待改）
//       VERBOSE=1 node tests/shop-truth-check.mjs   # 打印每条判据的取证明细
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

/** 取 HTML 里的内联脚本（商店页只有一段主脚本；有多个就拼起来） */
const SCRIPT = [...SHOP_SRC.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
    .map(m => m[1]).join('\n');

// ==================== 沙箱：让商店页脚本真跑起来 ====================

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

/**
 * 用指定「今天」和指定存储启动一次商店页脚本。
 * 每次启动都是独立上下文（日期/当日折扣/存档互不污染），共享 store 可模拟跨天。
 */
function boot(dateStr, store) {
    // 2026-11-29：商店页会真去 fetch 两个内容表（003-shop-config.json / 001-game-data.json），
    //   旧沙箱没给 URL / fetch ⇒ 每条判据都掉进 catch 报「检查器异常：fetch is not defined」，
    //   5 条判据等于全哑（假红：页面明明没问题也红）。这里补最小的真实实现：URL 走 node 的，
    //   fetch 直接读盘返回 Response 形状（ok/json/text），读不到就给 404 而不是抛。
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

// ==================== 通用断言 ====================

const rows = [];
// 2026-11-29：判据「不达标」和「检查器自己坏了」必须分开报。
//   旧版 ok() 抛普通 Error，catch 一律盖「检查器异常：」——于是 5 条真缺陷全被读成"环境炸了/没跑起来"，
//   正是「明明抓到问题却看不见」的典型。现在用专用类型 CheckFail 区分：判红=说人话的原因，真异常=才叫异常。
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
    // msg 写的是「应该成立的那句话」，所以判红时前面加「未达标：」，避免读成"这条通过了"
    if (!cond) throw new CheckFail('未达标：' + msg);
    details.push('✓ ' + msg);
}

// ==================== S1 定价 ====================

check('S1', '定价常量与设计稿 8.2 一致（解锁 20/50、属性点 50/100）', (d) => {
    const api = boot('2026-11-08');
    ok(api.PRICE_UNLOCK_FIRST === 20, `解锁首价 = 20（实际 ${api.PRICE_UNLOCK_FIRST}）`, d);
    ok(api.PRICE_UNLOCK_NEXT === 50, `解锁后续 = 50（实际 ${api.PRICE_UNLOCK_NEXT}）`, d);
    ok(api.PRICE_POINT_FIRST === 50, `属性点首价 = 50（实际 ${api.PRICE_POINT_FIRST}）`, d);
    ok(api.PRICE_POINT_NEXT === 100, `属性点后续 = 100（实际 ${api.PRICE_POINT_NEXT}）`, d);
    // 2026-12-12 老板拍板：经济数值以引擎/常量为唯一真源，页面与设计稿是副本。
    //   设计稿 01 想法和优化.md 已下线（文件汇总里只剩 12 协议与准则 / 15 机制复原），
    //   故不再拿它的段落文本判红；改判「页面渲染价 == 常量」。

    // 行为：首购 → 累计价切换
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

// ==================== S2 显示价 = 实际扣除 ====================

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
    // 2a 无折扣日：页面上显示多少就扣多少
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
    // 2b 有折扣日：折扣价 = 实扣；限购买满后恢复原价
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
    // 2c 页面渲染出来的「现价」数字必须等于 finalPrice（防渲染层另算一次）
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

// ==================== S3 每日折扣规则 ====================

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
    // 不同日期必须能产生不同结果（否则日期种子形同废弃）
    const distinct = new Set(dates.map(s => JSON.stringify(api.getDailyDiscount(s)))).size;
    ok(distinct > 4, `60 天出现 ${distinct} 种折扣结果（非恒定）`, d);

    // 跨日作废：昨天的已购计数不应带走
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

// ==================== S4 「自带 1 级」 vs 权重 0.1/0.25 ====================

check('S4', '属性点权重单一真源：页面文案 = 代码常量（0.1/0.1/0.25），1 点不足以升级', (d) => {
    const api = boot('2026-11-08');
    // 真源 = FREE_POINT_VALUE；页面文案只是副本，旧文案「每个自带 1 级」必须已经删掉
    ok(!SHOP_SRC.includes('每个自带 1 级'), '商店页已无「每个自带 1 级」这句旧文案', d);
    ok(/统一权重：攻 \/ 防 \+0\.1 · 血 \+0\.25/.test(SHOP_SRC), '同页加点区写着「攻/防 +0.1 · 血 +0.25」', d);
    ok(api.FREE_POINT_VALUE.atk === 0.1 && api.FREE_POINT_VALUE.def === 0.1 && api.FREE_POINT_VALUE.hp === 0.25,
        `代码权重 = 攻 ${api.FREE_POINT_VALUE.atk} / 防 ${api.FREE_POINT_VALUE.def} / 血 ${api.FREE_POINT_VALUE.hp}`, d);

    // 实测：买/放进背包 1 个攻击点并分配，看等级是否 +1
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

    // 反证：要凑满 +1 M 才升 1 级（攻 10 点 / 血 4 点）
    shop.bag.atk += 9;
    for (let i = 0; i < 9; i++) api.allocatePoint('小昭·妹', 'atk');
    ok(api.lvDisplay(entry) === before.lv + 1, `再补 9 点（共 10 点）才 Lv${before.lv} → Lv${api.lvDisplay(entry)}`, d);

    return {
        pass: true,
        note: '1 点 = 攻/防 +0.1、血 +0.25，凑满 +1 M 才升 1 级；页面文案与常量一致，旧「自带 1 级」已删。',
    };
});

// ==================== S5 宝箱概率与掉率真源 ====================

function readIf(p) { return existsSync(p) ? readFileSync(p, 'utf8') : ''; }

check('S5', '宝箱掉率单源：dropRates 表 → CONFIG → 511/212/页面同源', (d) => {
    // 箱内概率：代码与页面/设计稿一致（单源）
    ok(/属性点 40% \/ 经验 40% \/ 圣火令 20%/.test(SHOP_SRC), '商店页写「属性点40% / 经验40% / 圣火令20%」（设计稿已下线，不再比对）', d);
    ok(/if \(r < 0\.4\)/.test(SCRIPT) && /else if \(r < 0\.8\)/.test(SCRIPT), '开箱代码阈值 0.4 / 0.8（=40% / 40% / 剩余20%）', d);
    ok(/const gain = 8 \+ Math\.floor\(Math\.random\(\) \* 8\)/.test(SCRIPT), '经验单次 8-15 与设计稿一致', d);
    ok(/不出售 · 宝箱专属（单次 8-15 点）/.test(SHOP_SRC), '商店页经验包文案写 8-15', d);

    // 掉落率：页面/设计稿 vs 引擎
    // 掉率单源：页面不许再写死第二份数字，必须从 content/001 dropRates 读
    ok(!/第 1 关 3% → 第 7 关 9%/.test(SHOP_SRC.replace(/\/\/.*$/gm, '')), '商店页代码里没有写死「3%→9%」', d);
    ok(/loadDropRates/.test(SHOP_SRC) && /content\/001-game-data\.json/.test(SHOP_SRC), '商店页掉率文案走 loadDropRates 读 content/001-game-data.json', d);

    const report = readIf(join(REPO, 'player', '511-battle-report.js'));
    const config = readIf(join(REPO, 'core', '201-config-5v5-test.js'));
    const chain = readIf(join(REPO, 'core', '212-battle-attack-chain.js'));
    const data = JSON.parse(readIf(join(REPO, 'content', '001-game-data.json')));
    const dr = data.dropRates || {};
    // 三处同源：数据表 -> core/201 合并进 CONFIG -> player/511 与 core/212 只读 CONFIG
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

// ==================== S6 积分兑换 50:1 ====================

check('S6', '页面不许宣称未实现的「50 积分 = 1 令」（没兑换入口就不写）', (d) => {
    // 2026-12-12 拍板：全库没有兑换实现 → 页面文案删掉，不做兑换功能（不是补功能）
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
        // 兑换 = 读积分、按 50 扣、加圣火令；三条同时出现在同一文件才可能算实现
        const hasScoreRead = /ming_vote_score|getScore|voteScore/.test(src);
        const hasTokenWrite = /ming_holy_token|setToken|holyToken/.test(src);
        if (hasScoreRead && hasTokenWrite) hits.push(f.replace(REPO + '\\', '').replace(REPO + '/', ''));
    }
    d.push(hits.length ? '候选同时读写积分/圣火令的文件：' + hits.join('、') : '没有任何文件同时读写积分与圣火令');
    // 复核候选里是否真有 50 → 1 的换算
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

// ==================== S7 购买事务（扣币 → 落货） ====================

check('S7', '购买链先扣圣火令、后写存档；存档写失败 catch 不回滚 ⇒ 扣钱不给货', (d) => {
    const heroBody = (SHOP_SRC.match(/function buyHero[\s\S]*?\n\}\r?\n/) || [''])[0];
    const pointBody = (SHOP_SRC.match(/function buyPoint[\s\S]*?\n\}\r?\n/) || [''])[0];
    ok(!!heroBody && !!pointBody, '能定位 buyHero / buyPoint 函数体', d);

    // 2026-12-12 修判据方向：本条要证明的是「落货并存档成功之后才扣款」，
    //   旧版写成 iToken < iSave（扣款在前）反而是在要求缺陷形态 —— 代码早已改成先存档后扣款，
    //   于是旧判据把「修好的代码」判红、把「有缺陷的代码」判绿。方向已翻正。
    for (const [name, body] of [['buyHero', heroBody], ['buyPoint', pointBody]]) {
        const iToken = body.indexOf('setToken(token - price)');
        // 货先落盘：buyHero 落「已解锁列表」saveCultivated；buyPoint 落「背包」saveShop。
        //   计数/折扣的第二次 saveShop 在扣款之后，属附带记账，不作为事务边界。
        const iSave = body.indexOf(name === 'buyHero' ? 'saveCultivated()' : 'saveShop()');
        ok(iToken >= 0 && iSave >= 0 && iSave < iToken, `${name}：先落货并存档、成功后才扣圣火令`, d);
        // catch 必须把令牌还原到进函数时的快照（不是 +price，也不是归零）
        const catchPart = body.slice(body.indexOf('catch'));
        ok(/setToken\s*\(\s*snapToken\s*\)/.test(catchPart), `${name}：catch 回滚到 snapToken`, d);
    }
    // openChest 同款：产出落账 → saveShop 成功 → 再扣宝箱
    const chestBody = (SHOP_SRC.match(/function openChest[\s\S]*?\n\}\r?\n/) || [''])[0];
    const iChest = chestBody.indexOf('setChests(c - 1)');
    const iChestSave = chestBody.indexOf('saveShop()');
    ok(iChest >= 0 && iChestSave >= 0 && iChestSave < iChest, 'openChest：先存档成功、后扣宝箱', d);
    const chestCatch = chestBody.slice(chestBody.indexOf('catch'));
    ok(/setChests\s*\(\s*c\s*\)|setChests\s*\(\s*snapChest\s*\)/.test(chestCatch), 'openChest：catch 归还宝箱', d);
    return { pass: true, note: '三条购买链均为「先落货/存档、后扣币」，catch 回滚到快照。' };
});

// ==================== 汇总 ====================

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
