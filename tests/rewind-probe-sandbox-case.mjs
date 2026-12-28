export const VER = 'tests/rewind-probe-sandbox-case.mjs V1.0.1';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REWIND_SRC = path.join(REPO, 'tools', '839-rewind', '8002-rewind-core.js');
export function installFileFetchShim() {
    if (globalThis.__hcFileFetchShim) return false;
    const orig = globalThis.fetch;
    globalThis.fetch = async function (input, init) {
        const url = typeof input === 'string' ? input : String((input && input.href) || (input && input.url) || input);
        if (/^file:/i.test(url)) {
            const body = fs.readFileSync(fileURLToPath(url), 'utf8');
            return { ok: true, status: 200, url, json: async () => JSON.parse(body), text: async () => body };
        }
        if (typeof orig === 'function') return orig(input, init);
        throw new Error('fetch 不可用（无 file:// 垫片，且环境无原生 fetch）：' + url);
    };
    globalThis.__hcFileFetchShim = true;
    return true;
}
export function installDom() {
    installFileFetchShim();
    function fakeEl(id) {
        return {
            id: id || '', innerHTML: '', children: [], scrollTop: 0, scrollHeight: 0,
            lastElementChild: null, style: {},
            classList: { add() { }, remove() { }, contains() { return false; } },
            appendChild(c) { this.children.push(c); this.lastElementChild = c; return c; },
            remove() { }, addEventListener() { }, removeEventListener() { }
        };
    }
    const logEl = fakeEl('log');
    globalThis.document = {
        readyState: 'complete',
        body: { classList: { add() { }, remove() { }, contains() { return false; } }, appendChild() { } },
        head: { appendChild() { } },
        getElementById(id) { return id === 'log' ? logEl : null; },
        createElement() { return fakeEl(); },
        querySelector() { return null; }, querySelectorAll() { return []; },
        addEventListener() { }
    };
    globalThis.window = { addEventListener() { }, updateBuffSlots() { }, setTimeout, clearTimeout, setInterval, clearInterval };
    globalThis.localStorage = { getItem() { return null; }, setItem() { }, removeItem() { } };
    globalThis.location = { search: '' };
    return logEl;
}
export function makeFakeStore() {
    return {
        _state: { units: [], round: 1 },
        dispatch(a) {
            if (!a) return;
            const st = this._state;
            if (a.type === 'SET_UNITS') st.units = a.units || [];
            else if (a.type === 'SET_ROUND') st.round = a.round;
            else if (a.type === 'REMOVE_UNIT') st.units = st.units.filter(u => u.uid !== a.uid);
            else if (a.type === 'SET_FLASH' || a.type === 'SET_VISUAL') {
                const u = st.units.find(x => x.uid === a.uid);
                if (u) { if (a.type === 'SET_FLASH') u._flash = a.flash; else u[a.uid ? '_visual' : '_x'] = a.value; }
            } else if (a.type === 'CLEAR_UNIT_FLASH') {
                const u = st.units.find(x => x.uid === a.uid);
                if (u) u._flash = null;
            }
        },
        getState() { return this._state; },
        subscribe() { return () => { }; },
        setState(s) { this._state = Object.assign({}, this._state, s); }
    };
}
export function mkUnit(uid, alive) {
    return { uid, alive: alive !== false, hp: 100, maxHp: 100, atk: 10, def: 5, pos: 1, role: 'warrior', name: uid, _mods: { atk: [], def: [], maxHp: [] } };
}
export function mkStep(allyUids, opts) {
    const o = opts || {};
    return {
        log: o.log || [], events: [],
        ally: (allyUids || []).map(u => mkUnit(u, true)),
        enemy: (o.enemy || []).map(u => mkUnit(u, true)),
        winner: null, done: false, doubleStrikeUid: null,
        stageActions: o.stageActions || [], frozenValues: {}
    };
}
export function makeMutantFile(mutName, mutations) {
    const fn = mutations[mutName];
    if (!fn) throw new Error('未知变异名 ' + mutName + '（可用：' + Object.keys(mutations).join('/') + '）');
    const src = fs.readFileSync(REWIND_SRC, 'utf8').replace(/\r\n/g, '\n');
    const out = fn(src);
    if (out === src) throw new Error('变异 ' + mutName + ' 没改到任何字符 ⇒ 反向样本无效（打空了）');
    const srcDir = path.dirname(REWIND_SRC);
    const rewritten = out.replace(/from\s+(['"])((?:\.\.\/)+[^'"]+)\1/g, (_m, q, rel) => {
        const abs = path.resolve(srcDir, rel);
        return 'from ' + q + pathToFileURL(abs).href + q;
    });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-rewind-probe-'));
    const file = path.join(dir, '727-mutant-' + mutName.replace(/[^\w-]/g, '_') + '.mjs');
    fs.writeFileSync(file, rewritten, 'utf8');
    return { file, dir, cleanup() { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* ignore */ } } };
}
export async function loadRewind(mutName, mutations) {
    if (!mutName) return await import(pathToFileURL(REWIND_SRC).href);
    const m = makeMutantFile(mutName, mutations);
    try { return await import(pathToFileURL(m.file).href); }
    finally { m.cleanup(); }
}
export function runMutantChild(selfPath, mutName) {
    const r = spawnSync(process.execPath, [selfPath], {
        cwd: REPO, encoding: 'utf8', timeout: 120000,
        env: Object.assign({}, process.env, { HC_PROBE_MUT: mutName })
    });
    return { code: typeof r.status === 'number' ? r.status : 1, out: (r.stdout || '') + (r.stderr || '') };
}
export function check(list, name, cond, detail) {
    list.push({ name, ok: !!cond, detail: detail || '' });
    console.log((cond ? '  ✓ ' : '  ✗ ') + name + (detail ? ' — ' + detail : ''));
}
export function summarize(list, label) {
    const bad = list.filter(x => !x.ok);
    if (bad.length) {
        console.log('RESULT: FAIL (' + bad.length + '/' + list.length + ' 条断言失败)');
        process.exitCode = 1;
        return false;
    }
    console.log('RESULT: PASS (' + list.length + ' 条断言全过) · ' + (label || ''));
    return true;
}
export const ENV_SKIP_REASON = '守卫前提失效：环境不允许起子进程';
export const SPAWN_ENV_FAIL_CODES = new Set([
    'EPERM', 'ENOENT', 'EACCES', 'EAGAIN', 'EBUSY', 'EIO', 'EMFILE', 'ENFILE',
    'ENOMEM', 'ENOSPC', 'ENOSYS', 'ENOTDIR', 'EFAULT', 'EINVAL', 'EPIPE', 'EDEADLK'
]);
export function isSpawnEnvFailure(err) {
    if (!err || typeof err !== 'object') return false;
    if (typeof err.status === 'number') return false;
    const code = err.code || err.errno;
    if (typeof code === 'string' && SPAWN_ENV_FAIL_CODES.has(code)) return true;
    if (err.syscall === 'spawn' || err.syscall === 'spawnSync') return true;
    return false;
}
export function envSkipMarker(reason) {
    return 'RESULT: SKIP-ENV (' + (reason || ENV_SKIP_REASON) + ')';
}
export function isEnvSkipOutput(out) {
    return /RESULT:\s*SKIP-ENV/.test(String(out || ''));
}
export function runChildWithEnv(selfPath, env, timeoutMs) {
    const r = spawnSync(process.execPath, [selfPath], {
        cwd: REPO, encoding: 'utf8', timeout: timeoutMs || 180000,
        env: Object.assign({}, process.env, env || {})
    });
    return {
        code: typeof r.status === 'number' ? r.status : 1,
        out: (r.stdout || '') + (r.stderr || ''),
        spawnError: r.error ? (r.error.code || r.error.message || 'SPAWN_FAILED') : null
    };
}
export async function installClockShim() {
    globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
    globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
    const { clock } = await import('../infra/103-clock.js');
    clock.start();
    return clock;
}
export function upgradeLogDomFidelity() {
    const el = globalThis.document && globalThis.document.getElementById('log');
    if (!el) return false;
    let html = el.innerHTML || '';
    Object.defineProperty(el, 'innerHTML', {
        configurable: true,
        get() { return html; },
        set(v) {
            html = String(v);
            el.children = html ? [{ tag: 'div', innerHTML: html }] : [];
            el.lastElementChild = html ? el.children[0] : null;
        }
    });
    return true;
}
