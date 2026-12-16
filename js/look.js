const KEY = 'dot:look';
export const ACCENTS = [
  ['Nothing red', '#D71921', '#fff'],
  ['Signal green', '#1FCB64', '#04140a'],
  ['Electric blue', '#2F6BFF', '#fff'],
  ['Amber', '#FFB020', '#1a1200'],
  ['Violet', '#8B5CF6', '#fff'],
  ['Pink', '#FF4FA3', '#fff'],
  ['Mono', 'mono', ''],
];
const DEF = { theme: 'auto', accent: '#D71921', bg: true };
export function getLook() { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEF }; } }
export function setLook(patch) { localStorage.setItem(KEY, JSON.stringify({ ...getLook(), ...patch })); applyLook(); }
export function applyLook() {
  const l = getLook(), r = document.documentElement;
  let t = l.theme;
  if (t === 'auto') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  r.dataset.theme = t;
  const a = ACCENTS.find((x) => x[1] === l.accent) || ACCENTS[0];
  if (a[1] === 'mono') { r.style.setProperty('--accent', 'var(--fg)'); r.style.setProperty('--on-accent', 'var(--bg)'); }
  else { r.style.setProperty('--accent', a[1]); r.style.setProperty('--on-accent', a[2]); }
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#0a0a0a' : '#f1f1ee');
  document.dispatchEvent(new Event('look'));
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => getLook().theme === 'auto' && applyLook());
