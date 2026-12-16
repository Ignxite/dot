// Keys and tokens live ONLY in this browser's storage — never in the GitHub repo.
const K = 'dot:secret:';
export const secrets = {
  get: (k) => localStorage.getItem(K + k) || '',
  set: (k, v) => (v && String(v).trim() ? localStorage.setItem(K + k, String(v).trim()) : localStorage.removeItem(K + k)),
};

// A "setup code" moves your repo, token and AI keys to another device in one paste.
// It contains secrets: only paste it on your own devices.
export function setupCode() {
  const all = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(K)) all[k.slice(K.length)] = localStorage.getItem(k); }
  const bytes = new TextEncoder().encode(JSON.stringify(all));
  return 'DOT1.' + btoa(String.fromCharCode(...bytes));
}
export function applySetup(code) {
  const m = String(code).trim().match(/^DOT1\.([A-Za-z0-9+/=\s]+)$/);
  if (!m) throw new Error("That doesn't look like a Dot setup code");
  const all = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/\s/g, '')), (c) => c.charCodeAt(0))));
  for (const [k, v] of Object.entries(all)) secrets.set(k, v);
  return Object.keys(all).length;
}
