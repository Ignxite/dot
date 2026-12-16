// Local-first store: everything is kept on this device instantly, then committed to GitHub.
// If you're offline, changes wait in a queue and get pushed next time.
import * as gh from './github.js';

const P = 'dot:file:';
const cache = new Map();          // path -> { data, sha }
const inflight = new Map();
const pending = new Set(JSON.parse(localStorage.getItem('dot:pending') || '[]'));
const savePending = () => localStorage.setItem('dot:pending', JSON.stringify([...pending]));
const listeners = new Set();

export const status = { state: 'local', detail: '' };
export function onStatus(f) { listeners.add(f); f(status); }
export function setStatus(state, detail = '') { Object.assign(status, { state, detail }); listeners.forEach((f) => f(status)); }

const readLocal = (p) => { try { return JSON.parse(localStorage.getItem(P + p)); } catch { return null; } };
const writeLocal = (p, rec) => { try { localStorage.setItem(P + p, JSON.stringify(rec)); } catch (e) { console.warn('Local storage full', e); } };

export async function load(path, fallback) {
  if (cache.has(path)) return cache.get(path).data;
  if (inflight.has(path)) return inflight.get(path);
  const job = (async () => {
    let rec = readLocal(path);
    if (gh.configured() && !pending.has(path)) {
      try {
        const remote = await gh.getFile(path);
        if (remote) rec = remote;
        else if (rec) { pending.add(path); savePending(); } // exists here, not on GitHub yet
        if (status.state !== 'syncing') setStatus('synced');
      } catch (e) { setStatus('offline', e.message); }
    }
    const r = { data: rec?.data ?? structuredClone(fallback), sha: rec?.sha };
    cache.set(path, r);
    if (rec) writeLocal(path, r);
    return r.data;
  })();
  inflight.set(path, job);
  try { return await job; } finally { inflight.delete(path); }
}

// Keep a draft on this device (no commit yet).
export function touch(path) {
  const r = cache.get(path); if (!r) return;
  writeLocal(path, r); pending.add(path); savePending();
}

let chain = Promise.resolve();
// Save + commit. Resolves true if it reached GitHub.
export function save(path, message) {
  touch(path);
  const run = chain.then(() => push(path, message));
  chain = run.catch(() => {});
  return run;
}

async function push(path, message) {
  if (!gh.configured()) { setStatus('local'); return false; }
  const r = cache.get(path) || readLocal(path); if (!r) return false;
  setStatus('syncing');
  try {
    try { r.sha = await gh.putFile(path, r.data, message, r.sha); }
    catch (e) {
      if (e.status === 409 || e.status === 422) { const remote = await gh.getFile(path); r.sha = await gh.putFile(path, r.data, message, remote?.sha); }
      else throw e;
    }
    writeLocal(path, r); pending.delete(path); savePending();
    setStatus('synced');
    document.dispatchEvent(new Event('dot:pulse'));
    return true;
  } catch (e) { setStatus('offline', e.message); return false; }
}

export async function syncPending() {
  if (!gh.configured()) { setStatus('local'); return 0; }
  let n = 0;
  for (const p of [...pending]) {
    if (!cache.has(p)) { const rec = readLocal(p); if (!rec) { pending.delete(p); continue; } cache.set(p, rec); }
    const run = chain.then(() => push(p, `sync: ${p}`)); chain = run.catch(() => {});
    if (await run) n++;
  }
  savePending();
  return n;
}
export const pendingCount = () => pending.size;
export function forget() { cache.clear(); }

export function exportAll() {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith(P)) out[k.slice(P.length)] = JSON.parse(localStorage.getItem(k)).data;
  }
  for (const [p, r] of cache) out[p] = r.data;
  return out;
}
