// Talks to your PRIVATE GitHub repo. Every save = one commit = one green square.
import { secrets } from './secrets.js';

const API = 'https://api.github.com';
export const repo = () => secrets.get('ghRepo').replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
export const configured = () => !!(secrets.get('ghToken') && /^[\w.-]+\/[\w.-]+$/.test(repo()));

const headers = () => ({
  Authorization: `Bearer ${secrets.get('ghToken')}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
});
const enc = (s) => {
  const b = new TextEncoder().encode(s); let x = '';
  for (let i = 0; i < b.length; i += 0x8000) x += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(x);
};
const dec = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

async function req(path, opts = {}) {
  const r = await fetch(API + path, { cache: 'no-store', ...opts, headers: { ...headers(), ...(opts.headers || {}) } });
  if (r.status === 404) return null;
  if (!r.ok) {
    let m = r.statusText;
    try { m = (await r.json()).message || m; } catch {}
    const e = new Error(`GitHub ${r.status}: ${m}`); e.status = r.status; throw e;
  }
  return r.status === 204 ? {} : r.json();
}

export async function getFile(path, ref) {
  const j = await req(`/repos/${repo()}/contents/${path}${ref ? `?ref=${ref}` : ''}`);
  if (!j || Array.isArray(j)) return null;
  return { data: JSON.parse(dec(j.content)), sha: j.sha };
}

export async function putFile(path, data, message, sha) {
  const j = await req(`/repos/${repo()}/contents/${path}`, {
    method: 'PUT',
    body: JSON.stringify({ message, content: enc(JSON.stringify(data, null, 2) + '\n'), ...(sha ? { sha } : {}) }),
  });
  if (!j) { const e = new Error(`GitHub: repo ${repo()} not found or token can't write to it`); e.status = 404; throw e; }
  return { sha: j.content.sha, commit: j.commit?.sha };
}

// Latest commit on the default branch — a cheap "did anything change?" check.
export async function headSha() {
  try { const j = await req(`/repos/${repo()}/commits?per_page=1`); return j?.[0]?.sha || null; }
  catch (e) { if (e.status === 409) return null; throw e; } // empty repo
}
// Which files changed between two commits.
export async function changed(base, head) {
  const j = await req(`/repos/${repo()}/compare/${base}...${head}`);
  return j ? (j.files || []).map((f) => f.filename) : null;
}

export async function test() {
  const u = await req('/user');
  const r = await req(`/repos/${repo()}`);
  if (!r) throw new Error(`Repo "${repo()}" not found. Create it (private) first, and give the token access to it.`);
  return { login: u?.login, private: r.private, branch: r.default_branch, canPush: r.permissions ? r.permissions.push : true };
}
