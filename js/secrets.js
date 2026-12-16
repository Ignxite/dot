// Keys and tokens live ONLY in this browser's storage — never in the GitHub repo.
const K = 'dot:secret:';
export const secrets = {
  get: (k) => localStorage.getItem(K + k) || '',
  set: (k, v) => (v && String(v).trim() ? localStorage.setItem(K + k, String(v).trim()) : localStorage.removeItem(K + k)),
};
