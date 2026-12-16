export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const z = (n) => String(n).padStart(2, '0');
export const iso = (d = new Date()) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
export const today = () => iso();
export const parse = (s) => new Date(s + 'T12:00:00');
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const minISO = (a, b) => (a < b ? a : b);
export const uid = () => Math.random().toString(36).slice(2, 10);
export const fmt = (s, opts = { day: 'numeric', month: 'short' }) => parse(s).toLocaleDateString(undefined, opts);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
export const pad2 = z;
export const debounce = (fn, ms = 400) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

export function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  $('#toasts').append(el);
  setTimeout(() => el.classList.add('out'), 3800);
  setTimeout(() => el.remove(), 4300);
}

// Tiny, safe markdown for AI replies.
export function md(t) {
  return esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])\*(?!\s)([^*\n]+?)\*/g, '$1<i>$2</i>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/^#{1,4} (.+)$/gm, '<b>$1</b>')
    .replace(/^\s*[-•*] (.+)$/gm, '· $1')
    .replace(/\n/g, '<br>');
}

export function dots(value, max = 5, action = '') {
  let h = '';
  for (let i = 1; i <= max; i++) h += `<button class="rdot ${i <= value ? 'on' : ''}" data-action="${action}" data-v="${i}" aria-label="${i} of ${max}"></button>`;
  return `<span class="rating">${h}</span>`;
}

export function busy(btn, on) { if (!btn) return; btn.classList.toggle('busy', on); btn.disabled = on; }

let audio;
export function chime() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const c = audio;
    [0, 0.16, 0.32].forEach((t, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = [660, 880, 1320][i];
      g.gain.setValueAtTime(0.0001, c.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.12, c.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t + 0.4);
      o.connect(g).connect(c.destination); o.start(c.currentTime + t); o.stop(c.currentTime + t + 0.45);
    });
  } catch {}
}

// Shared hover tooltip for charts: any element with data-tip.
let tipEl;
export function bindTips(root) {
  tipEl ||= Object.assign(document.createElement('div'), { className: 'tip' });
  if (!tipEl.isConnected) document.body.append(tipEl);
  root.addEventListener('pointerover', (e) => {
    const t = e.target.closest('[data-tip]'); if (!t) return;
    tipEl.textContent = t.dataset.tip; tipEl.classList.add('on');
  });
  root.addEventListener('pointermove', (e) => {
    if (!e.target.closest('[data-tip]')) { tipEl.classList.remove('on'); return; }
    const w = tipEl.offsetWidth;
    tipEl.style.left = Math.min(innerWidth - w - 8, e.clientX + 14) + 'px';
    tipEl.style.top = e.clientY - 38 + 'px';
  });
  root.addEventListener('pointerleave', () => tipEl.classList.remove('on'));
}
export const hideTip = () => tipEl?.classList.remove('on');

const PENCIL = '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4Z"/></svg>';
export const editBtn = (on, action = 'edit', label = 'Edit') => `<button class="edit-btn ${on ? 'on' : ''}" data-action="${action}">${on ? 'Done' : PENCIL + label}</button>`;
export const typing = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
