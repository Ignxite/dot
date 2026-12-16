// First run: what Dot is, the ideas behind it, and the 2-minute setup.
import * as AI from '../ai.js';
import * as gh from '../github.js';
import { applySetup } from '../secrets.js';
import { toast } from '../util.js';

const PRINCIPLES = [
  ['Small, daily, honest.', 'Two minutes every night beats a perfect system you abandon in a week.'],
  ['Decide tomorrow tonight.', 'Your top 3 is waiting when you wake up. No morning decisions.'],
  ['One thing at a time.', 'A single topic and a single timer. Stray thoughts get parked, not followed.'],
  ['Recall beats re-reading.', 'Short quizzes, spaced over days, are how things actually stick.'],
  ['Rest is part of the work.', 'Breaks are for thinking about something else, not for scrolling.'],
  ['Your data, your repo.', 'Everything is plain files in your own private GitHub repo. No accounts, no servers.'],
];

export async function render(el, ctx) {
  const done = (to) => { localStorage.setItem('dot:welcomed', '1'); ctx.go(to); };
  el.innerHTML = `
  <div class="welcome">
    <div class="label">Welcome</div>
    <h1 class="big">dot<span class="dotp accent" style="background:var(--accent)"></span></h1>
    <p class="principle" style="font-size:19px;max-width:560px">A quiet place to plan your studies, focus deeply, and look back on every day. Free, private, and yours.</p>
    <div class="spacer"></div>
    <section class="card">
      <div class="wstep"><span class="num">1</span><div><h3>Add a free AI key ${AI.ready() ? '<span class="ok-text">✓</span>' : ''}</h3><p>Plans, quizzes and the break room use free AI. Google Gemini takes 1 minute: open aistudio.google.com/apikey, create a key, and paste it in Settings.</p></div></div>
      <div class="wstep"><span class="num">2</span><div><h3>Connect a private GitHub repo <span class="muted small">· optional</span> ${gh.configured() ? '<span class="ok-text">✓</span>' : ''}</h3><p>Every saved night and session becomes a commit, so your contribution graph turns green, your data is backed up, and it follows you to any computer. Without it, Dot keeps everything in this browser.</p></div></div>
      <div class="wstep"><span class="num">3</span><div><h3>Put it in your Dock</h3><p>Mac Safari: File → Add to Dock. Chrome or Edge: the install icon in the address bar. iPhone: Share → Add to Home Screen. Android: ⋮ → Install app.</p></div></div>
      <div class="wstep" style="grid-template-columns:1fr"><div><h3>Already use Dot on another device?</h3><p>Paste the setup code from Settings → Your devices on that device.</p>
        <div class="row" style="margin-top:10px"><input id="code" class="grow" placeholder="DOT1.…" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn sm" data-link>Link</button></div></div></div>
      <div class="actions"><button class="ghost" data-go="today">Just look around</button><button class="btn primary" data-go="settings">Set up · 2 min</button></div>
    </section>
    <div class="spacer"></div>
    <section class="card">
      <span class="label">The ideas behind it</span>
      ${PRINCIPLES.map(([h, p]) => `<div class="wstep" style="grid-template-columns:1fr"><div><h3>${h}</h3><p>${p}</p></div></div>`).join('')}
    </section>
  </div>`;
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-link]')) {
      try { applySetup(el.querySelector('#code').value); localStorage.setItem('dot:welcomed', '1'); toast('Linked. Loading your data…', 'ok'); setTimeout(() => { location.hash = 'today'; location.reload(); }, 600); }
      catch (err) { toast(err.message, 'err'); }
      return;
    }
    const b = e.target.closest('[data-go]'); if (b) done(b.dataset.go);
  });
}
