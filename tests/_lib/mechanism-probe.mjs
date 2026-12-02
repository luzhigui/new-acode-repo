// tests/_lib/mechanism-probe.mjs
// 预估字节数：约 7.8 KB
// 版本：V1.0.0（2026-12-02）
//
// ⚠️⚠️⚠️ 仅测试态，禁止 import 进 core / modules / render / player / ui ⚠️⚠️⚠️
//   本件是 monkey-patch 探针：它会在原函数外面套一层计数壳。生产代码引用会导致行为不可预期
//   （包装体、Proxy 词条容器都会改变调用栈与对象身份），只允许 tests/ 下的跑批脚本动态 import。
//
// 设计原则：只包不改 ——
//   ① 保存原函数引用；
//   ② 包装体里**先原样调用原函数**；
//   ③ 拿到返回值后记一笔计数；
//   ④ 最后原样返回。
//   uninstall() 把每一处都还原成 install() 之前的原始引用。
//
// 三处被包的出口（先读代码确认过导出方式）：
//   1) addMod —— core/214-battle-shared.js 的普通 export function，被各模块 `import { addMod }` 静态绑定，
//      ESM 命名空间只读、无法替换绑定。故改为**包词条容器**：wrap Unit.prototype.clone / init，
//      把 clone 出来的 unit._mods 换成计数 Proxy，addMod 的 push 一定经过它。
//      ⇒ 计数口径 = 每次 addMod 落一条词条就 +1，按 mod.source 归类。
//   2) installMechanicByType —— core/219 的普通 export，同样无法替换绑定；
//      改为逐个包住注册表里 handler.install（installMechanicByType 内部就是调它），按 mechanic type 计数。
//   3) effectHandler 调用出口 —— core/217 的 registerEffectHandler 是普通 export，可以再次调用它覆盖 Map 条目，
//      从而把每个 effectType 的 handler 换成「先调原 handler、再计数」的包装体。
//
// 不可观测项（诚实标注）：
//   · buff 键 ↔ addMod source 之间没有一一映射（source 是「吸血 / 破防 / 流星溅射成长」这类文案标签），
//     所以「某个 buff 生效了几次」无法由 addMod 反推，只能观测「各 source 落了多少条词条」。
//   · 运行期动态新建、且不经过 clone/init 的单位，其早期 addMod 可能漏计（onStep 补挂只覆盖后续）。

export const VER = 'tests/_lib/mechanism-probe.mjs V1.0.0';

import { Unit } from '../../core/202-unit.js';
import { MECHANIC_TYPES } from '../../infra/106-battle-enums.js';
import { EFFECT_TYPES } from '../../infra/101-event-bus.js';
import { getMechanicHandler } from '../../core/219-mechanic-registry.js';
import {
    EFFECT_HANDLER_CONTRACTS,
    getEffectHandler,
    hasEffectHandler,
    registerEffectHandler
} from '../../core/217-effect-handlers.js';

const addModCounts = new Map();       // source -> 次数
const mechanicInstalls = new Map();   // mechanic type -> 次数
const effectSettles = new Map();      // effectType -> 次数

let installed = false;

// ── 1) addMod：包词条容器 ──
const _instrumentedUnits = new WeakSet();

function wrapModArray(arr) {
    return new Proxy(arr, {
        get(target, prop, receiver) {
            if (prop === 'push') {
                return function (...mods) {
                    for (const m of mods) {
                        const src = (m && m.source != null) ? String(m.source) : '(无source)';
                        addModCounts.set(src, (addModCounts.get(src) || 0) + 1);
                    }
                    return Array.prototype.push.apply(target, mods);
                };
            }
            return Reflect.get(target, prop, receiver);
        }
    });
}

function wrapModsContainer(container) {
    const arrayProxies = new WeakMap();
    return new Proxy(container, {
        get(target, prop, receiver) {
            const v = Reflect.get(target, prop, receiver);
            if (Array.isArray(v)) {
                let p = arrayProxies.get(v);
                if (!p) { p = wrapModArray(v); arrayProxies.set(v, p); }
                return p;
            }
            return v;
        }
    });
}

export function instrumentUnit(unit) {
    if (!unit || typeof unit !== 'object') return unit;
    if (_instrumentedUnits.has(unit)) return unit;
    _instrumentedUnits.add(unit);
    if (unit._mods && typeof unit._mods === 'object') {
        unit._mods = wrapModsContainer(unit._mods);
    }
    return unit;
}

let _origClone = null;
let _origInit = null;
const _pairs = [];   // { obj, key, orig } 统一还原

function patchMethod(obj, key, makeWrapper) {
    const orig = obj[key];
    if (typeof orig !== 'function') return;
    _pairs.push({ obj, key, orig });
    obj[key] = makeWrapper(orig);
}

// ── 2) mechanic install：包每个 handler.install ──
const _mechanicPatched = [];   // { handler, origInstall }

function patchMechanicHandlers() {
    for (const type of Object.values(MECHANIC_TYPES)) {
        const handler = getMechanicHandler(type);
        if (!handler || typeof handler.install !== 'function') continue;
        const origInstall = handler.install;
        _mechanicPatched.push({ handler, origInstall });
        handler.install = function (ctx) {
            // 先原样调用，拿到返回值后再计数
            const ret = origInstall.call(this, ctx);
            mechanicInstalls.set(type, (mechanicInstalls.get(type) || 0) + 1);
            return ret;
        };
    }
}

// ── 3) effect handler：重注册包装体 ──
const _effectPatched = [];   // { type, orig }

function patchEffectHandlers() {
    const types = new Set(Object.keys(EFFECT_HANDLER_CONTRACTS));
    if (EFFECT_TYPES.ROUND_STAT_GRANT) types.add(EFFECT_TYPES.ROUND_STAT_GRANT);
    for (const type of types) {
        if (!hasEffectHandler(type)) continue;
        const orig = getEffectHandler(type);
        if (typeof orig !== 'function') continue;
        _effectPatched.push({ type, orig });
        registerEffectHandler(type, function (ctx) {
            // 先原样调用，拿到返回值后再计数
            const ret = orig.call(this, ctx);
            effectSettles.set(type, (effectSettles.get(type) || 0) + 1);
            return ret;
        });
    }
}

export function install() {
    if (installed) return;
    installed = true;

    // addMod 路径：clone / init 出来的单位统一挂计数容器
    patchMethod(Unit.prototype, 'clone', (orig) => function () {
        const c = orig.call(this);
        return instrumentUnit(c);
    });
    patchMethod(Unit.prototype, 'init', (orig) => function (rng) {
        const r = orig.call(this, rng);
        instrumentUnit(this);
        return r;
    });

    patchMechanicHandlers();
    patchEffectHandlers();
}

export function uninstall() {
    if (!installed) return;
    // 逆序还原
    for (let i = _pairs.length - 1; i >= 0; i--) {
        const { obj, key, orig } = _pairs[i];
        obj[key] = orig;
    }
    _pairs.length = 0;
    for (let i = _mechanicPatched.length - 1; i >= 0; i--) {
        const { handler, origInstall } = _mechanicPatched[i];
        handler.install = origInstall;
    }
    _mechanicPatched.length = 0;
    for (let i = _effectPatched.length - 1; i >= 0; i--) {
        const { type, orig } = _effectPatched[i];
        registerEffectHandler(type, orig);
    }
    _effectPatched.length = 0;
    installed = false;
}

export function reset() {
    addModCounts.clear();
    mechanicInstalls.clear();
    effectSettles.clear();
}

export function snapshot() {
    return {
        addModBySource: Object.fromEntries(addModCounts),
        mechanicInstalls: Object.fromEntries(mechanicInstalls),
        effectSettles: Object.fromEntries(effectSettles)
    };
}
