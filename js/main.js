import { $, esc, toast } from './util.js';
import { onStatus, syncPending, pull } from './store.js';
import { startBg } from './bg.js';
import { applyLook } from './look.js';
import * as tonight from './views/today.js';
import * as plan from './views/plan.js';
import * as focus from './views/focus.js';
import * as brk from './views/break.js';
import * as insights from './views/insights.js';
import * as report from './views/report.js';
import * as settings from './views/settings.js';
import * as welcome from './views/welcome.js';
import * as AI from './ai.js';
import * as gh from './github.js';

const I = {
  today: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/></svg>',
  plan: '<svg viewBox="0 0 24 24"><path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4Z"/><path d="M9 4v13.5M15 6.5V20"/></svg>',
  focus: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M10 2h4"/></svg>',
  break: '<svg viewBox="0 0 24 24"><path d="M4 9h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6V9Z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 2.5c-.6 1 .6 2 0 3M12 2.5c-.6 1 .6 2 0 3"/></svg>',
  insights: '<svg viewBox="0 0 24 24"><circle cx="5" cy="17" r="1.4"/><circle cx="10" cy="11" r="1.4"/><circle cx="14.5" cy="14" r="1.4"/><circle cx="19.5" cy="6" r="1.4"/><path d="m6 16 3-4m2 0 2.4 1.5m2-1.2 3-4.8"/></svg>',
  report: '<svg viewBox="0 0 24 24"><path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v5h5M9 17v-3M12 17v-5M15 17v-2"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>',
};

const VIEWS = [
  ['today', 'Tonight', tonight], ['plan', 'Plan', plan], ['focus', 'Focus', focus], ['break', 'Break room', brk],
  ['insights', 'Insights', insights], ['report', 'Reports', report], ['settings', 'Settings', settings],
];

let current = null;
export const ctx = {
  params: {},
  go(id, params = {}) { ctx.params = params; if (location.hash === '#' + id) route(); else location.hash = id; },
  refresh() { return route(true); },
};

async function route(soft = false) {
  const id = location.hash.slice(1) || 'today';
  const v = id === 'welcome' ? ['welcome', 'Welcome', welcome] : VIEWS.find((x) => x[0] === id) || VIEWS[0];
  document.querySelectorAll('.dock a').forEach((a) => a.classList.toggle('on', a.dataset.id === v[0]));
  document.title = `${v[1]} · Dot`;
  current?.unmount?.();
  current = v[2];
  const y = scrollY;
  const sec = document.createElement('section');
  if (soft) sec.classList.add('soft');
  else sec.innerHTML = '<div class="loading">· · ·</div>';
  if (!soft) $('#view').replaceChildren(sec);
  try {
    const fresh = soft ? document.createElement('section') : sec;
    if (soft) fresh.classList.add('soft');
    await v[2].render(fresh, ctx);
    if (soft) { $('#view').replaceChildren(fresh); scrollTo(0, y); }
  } catch (e) {
    console.error(e);
    sec.innerHTML = `<div class="card"><div class="label">Something went wrong</div><p>${esc(e.message)}</p></div>`;
    $('#view').replaceChildren(sec);
  }
  if (!soft) scrollTo(0, 0);
}

function dock() {
  $('#dock').innerHTML = VIEWS.map(([id, label], i) =>
    `${i === 4 ? '<span class="sep"></span>' : ''}<a href="#${id}" data-id="${id}" aria-label="${label}">${I[id]}<span class="tip-l">${label} <span class="muted">⌘${i + 1}</span></span></a>`
  ).join('');
}

function syncBadge() {
  const b = $('#sync');
  const text = { local: 'on this device', synced: 'live', syncing: 'saving…', offline: 'offline · queued' };
  onStatus((s) => { b.dataset.state = s.state; $('.sync-text', b).textContent = text[s.state]; b.title = s.detail || (s.at ? `Synced with GitHub at ${new Date(s.at).toLocaleTimeString()}` : 'Sync status'); });
  b.addEventListener('click', () => ctx.go('settings'));
}

addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
  const n = +e.key;
  if (n >= 1 && n <= VIEWS.length) { e.preventDefault(); ctx.go(VIEWS[n - 1][0]); }
});
addEventListener('hashchange', () => route());
// Live sync: check the repo every 20 s while visible, and right away when you come back to the app.
const typingInView = () => { const a = document.activeElement; return a && $('#view').contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName); };
let staleView = false;
document.addEventListener('dot:remote', () => {
  if (location.hash === '#welcome') return;
  if (typingInView()) { staleView = true; return; } // never yank the screen while you're typing
  ctx.refresh(); toast('↻ Updated from your other device');
});
document.addEventListener('focusout', () => setTimeout(() => { if (staleView && !typingInView()) { staleView = false; ctx.refresh(); toast('↻ Updated from your other device'); } }, 150));
let lastPull = 0;
const tryPull = () => { if (document.hidden || Date.now() - lastPull < 4000) return; lastPull = Date.now(); pull(); };
setInterval(tryPull, 20000);
document.addEventListener('visibilitychange', tryPull);
addEventListener('focus', tryPull);
addEventListener('pageshow', tryPull);
addEventListener('online', () => syncPending().then((n) => n && toast(`Back online · ${n} change${n > 1 ? 's' : ''} posted`, 'ok')));

applyLook();
dock();
if (!localStorage.getItem('dot:welcomed') && !AI.ready() && !gh.configured()) history.replaceState(null, '', '#welcome');
syncBadge();
startBg($('#bg'));
route();
syncPending().then(() => setTimeout(tryPull, 1500));
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
