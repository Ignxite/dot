// Local-first store with live, two-way sync to ONE private GitHub repo.
//  · Every change is kept on this device instantly, then committed.
//  · Every 20 s (and when you come back to the app) we check the repo for changes from your other devices.
//  · If two devices changed the same file, a 3-way merge keeps both sides' edits, field by field.
import * as gh from './github.js';

const P = 'dot:file:';
const cache = new Map();          // path -> { data, sha, base }   base = last version both sides agreed on
const inflight = new Map();
const pending = new Set(JSON.parse(localStorage.getItem('dot:pending') || '[]'));
const savePending = () => localStorage.setItem('dot:pending', JSON.stringify([...pending]));
const listeners = new Set();

export const status = { state: 'local', detail: '', at: 0 };
export function onStatus(f) { listeners.add(f); f(status); }
export function setStatus(state, detail = '') { Object.assign(status, { state, detail, at: state === 'synced' ? Date.now() : status.at }); listeners.forEach((f) => f(status)); }

const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const keyOf = (x) => (isObj(x) && x.id != null ? 'id:' + x.id : 'v:' + JSON.stringify(x));

const readLocal = (p) => { try { return JSON.parse(localStorage.getItem(P + p)); } catch { return null; } };
const writeLocal = (p, rec) => { try { localStorage.setItem(P + p, JSON.stringify(rec)); } catch (e) { console.warn('Local storage full', e); } };

// ── 3-way merge, in place (so open screens keep pointing at the same objects) ──
// t = this device, r = remote, b = common base. A side "changed" something if it differs from base.
function mergeArr(t, r, b) {
  const kb = new Map((Array.isArray(b) ? b : []).map((x) => [keyOf(x), x]));
  const kt = new Map(t.map((x) => [keyOf(x), x]));
  const out = [], seen = new Set();
  for (const x of r) {
    const k = keyOf(x); seen.add(k);
    if (kt.has(k)) { const cur = kt.get(k); if (isObj(cur) && isObj(x)) merge3(cur, x, isObj(kb.get(k)) ? kb.get(k) : undefined); out.push(cur); }
    else if (kb.has(k)) { if (!same(x, kb.get(k))) out.push(clone(x)); } // deleted here; keep only if remote changed it since
    else out.push(clone(x));                                              // new on remote
  }
  for (const [k, x] of kt) {
    if (seen.has(k)) continue;
    if (kb.has(k)) { if (!same(x, kb.get(k))) out.push(x); }              // deleted on remote; keep only if edited here
    else out.push(x);                                                      // new here
  }
  t.splice(0, t.length, ...out);
}
export function merge3(t, r, b) {
  const hasB = isObj(b);
  for (const k of Object.keys(r)) {
    const a = t[k], v = r[k], inB = hasB && k in b, o = inB ? b[k] : undefined;
    if (isObj(a) && isObj(v)) merge3(a, v, isObj(o) ? o : undefined);
    else if (Array.isArray(a) && Array.isArray(v)) mergeArr(a, v, Array.isArray(o) ? o : undefined);
    else if (!(k in t)) { if (!inB || !same(v, o)) t[k] = clone(v); }     // added remotely (or deleted here but changed remotely)
    else if (inB && same(a, o)) t[k] = clone(v);                           // unchanged here → take remote
    // otherwise this device changed it → keep ours
  }
  for (const k of Object.keys(t)) {
    if (!(k in r) && hasB && k in b && same(t[k], b[k])) delete t[k];      // deleted remotely, untouched here
  }
  return t;
}

export async function load(path, fallback) {
  if (cache.has(path)) return cache.get(path).data;
  if (inflight.has(path)) return inflight.get(path);
  const job = (async () => {
    let rec = readLocal(path);
    if (gh.configured()) {
      try {
        const remote = await gh.getFile(path);
        if (remote) {
          if (rec && pending.has(path)) { merge3(rec.data, remote.data, rec.base); Object.assign(rec, { sha: remote.sha, base: remote.data }); }
          else rec = { data: remote.data, sha: remote.sha, base: clone(remote.data) };
        } else if (rec) { pending.add(path); savePending(); } // exists here, not on GitHub yet
        if (status.state !== 'syncing') setStatus('synced');
      } catch (e) { setStatus('offline', e.message); }
    }
    const r = rec || { data: clone(fallback) };
    cache.set(path, r);
    if (rec) writeLocal(path, r);
    return r.data;
  })();
  inflight.set(path, job);
  try { return await job; } finally { inflight.delete(path); }
}

// Keep a draft on this device (committed on the next save or sync).
export function touch(path) {
  const r = cache.get(path); if (!r) return;
  writeLocal(path, r); pending.add(path); savePending();
}

let chain = Promise.resolve();
export function save(path, message) {
  touch(path);
  const run = chain.then(() => push(path, message));
  chain = run.catch(() => {});
  return run;
}

async function push(path, message) {
  if (!gh.configured()) { setStatus('local'); return false; }
  let r = cache.get(path);
  if (!r) { r = readLocal(path); if (!r) return false; cache.set(path, r); }
  setStatus('syncing');
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await gh.putFile(path, r.data, message, r.sha);
        r.sha = res.sha; r.base = clone(r.data);
        break;
      } catch (e) {
        if ((e.status === 409 || e.status === 422) && attempt < 3) {
          // Another device saved this file first: merge its changes in, then try again.
          const remote = await gh.getFile(path);
          if (remote) { merge3(r.data, remote.data, r.base); r.sha = remote.sha; r.base = remote.data; document.dispatchEvent(new CustomEvent('dot:remote', { detail: [path] })); }
          else r.sha = undefined;
          continue;
        }
        throw e;
      }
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

// ── Live pull: bring in what your other devices committed ──
let head = localStorage.getItem('dot:head') || '';
let pulling = null;
export function pull() { return (pulling ||= _pull().finally(() => { pulling = null; })); }
async function _pull() {
  if (!gh.configured() || !navigator.onLine) return 0;
  let h;
  try { h = await gh.headSha(); } catch (e) { setStatus('offline', e.message); return 0; }
  if (!h) return 0;
  if (h === head) { if (status.state !== 'syncing') setStatus('synced'); return 0; }
  let paths = null;
  if (head) { try { paths = await gh.changed(head, h); } catch {} }
  const out = [];
  for (const p of [...cache.keys()]) {
    if (paths && !paths.includes(p)) continue;
    let remote;
    try { remote = await gh.getFile(p, h); } catch { continue; }
    const r = cache.get(p);
    if (!remote || remote.sha === r.sha) continue;
    merge3(r.data, remote.data, pending.has(p) ? r.base : clone(r.data));
    r.sha = remote.sha; r.base = clone(remote.data);
    writeLocal(p, r);
    if (!same(r.data, remote.data)) { pending.add(p); savePending(); }
    out.push(p);
  }
  head = h; localStorage.setItem('dot:head', h);
  setStatus('synced');
  if (out.length) document.dispatchEvent(new CustomEvent('dot:remote', { detail: out }));
  if (pending.size) syncPending();
  return out.length;
}

export const pendingCount = () => pending.size;
export function forget() { cache.clear(); head = ''; localStorage.removeItem('dot:head'); }

export function exportAll() {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith(P)) out[k.slice(P.length)] = JSON.parse(localStorage.getItem(k)).data;
  }
  for (const [p, r] of cache) out[p] = r.data;
  return out;
}
