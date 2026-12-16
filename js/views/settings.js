// SETTINGS — GitHub sync, free AI keys, habits, timer, look.
import { $, esc, toast, uid, busy } from '../util.js';
import * as D from '../data.js';
import * as AI from '../ai.js';
import * as gh from '../github.js';
import { secrets, setupCode, applySetup } from '../secrets.js';
import { syncPending, pendingCount, exportAll, forget } from '../store.js';
import { ACCENTS, getLook, setLook } from '../look.js';

export async function render(el, ctx) {
  const s = await D.settings();
  const L = getLook();
  const ord = AI.order();

  el.innerHTML = `
  <div class="head"><div><div class="label">Settings</div><h1 class="big md">Make it yours</h1></div></div>

  <section class="card set-sec">
    <h3>GitHub · your private log</h3>
    <p>Everything is saved as small files in a private repo. Every save is a commit, so you get a green square, and on any new computer you just sign in and everything comes back.</p>
    <ol class="steps-list">
      <li>Create a <b>private</b> repo, e.g. <code>life-log</code> — <a href="https://github.com/new" target="_blank" rel="noopener">github.com/new</a> (tick “Add a README”).</li>
      <li>Create a <b>fine-grained token</b> — <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">here</a>. Repository access: <i>Only select repositories → life-log</i>. Permissions → <i>Contents: Read and write</i>.</li>
      <li>Paste both below. In your GitHub profile settings, turn on <b>“Include private contributions on my profile”</b>.</li>
    </ol>
    <div class="spacer"></div>
    <div class="grid2">
      <label class="field"><span class="label">Repo (username/repo)</span><input id="gh-repo" value="${esc(secrets.get('ghRepo'))}" placeholder="yourname/life-log" autocomplete="off"></label>
      <label class="field"><span class="label">Token</span><input id="gh-token" type="password" value="${esc(secrets.get('ghToken'))}" placeholder="github_pat_…" autocomplete="off"></label>
    </div>
    <div class="row wrap"><button class="btn primary" data-action="gh-save">Save &amp; test</button><button class="btn" data-action="sync">Sync now${pendingCount() ? ` (${pendingCount()} waiting)` : ''}</button><span id="gh-out" class="small"></span></div>
  </section>

  <section class="card set-sec">
    <h3>Your devices · phone + laptop</h3>
    <p>All your devices share the same private repo, so there's one copy of your data. Dot checks for changes every 20 seconds and whenever you open it, and merges edits made on two devices instead of overwriting them.</p>
    <ol class="steps-list">
      <li>On a device that's already set up, press <b>Copy setup code</b>. It holds your repo, token and AI keys, so never share it with anyone.</li>
      <li>On the new device, open Dot, paste the code below (or on the welcome screen), and press <b>Link</b>. On a Mac and iPhone with the same Apple ID, you can copy on one and paste on the other.</li>
      <li>Add Dot to the home screen. iPhone (Safari or Chrome): Share → <b>Add to Home Screen</b>. Android Chrome: ⋮ → <b>Install app</b>.</li>
    </ol>
    <div class="spacer"></div>
    <div class="row wrap"><button class="btn" data-action="copy-code" ${secrets.get('ghToken') || AI.ready() ? '' : 'disabled'}>Copy setup code</button></div>
    <div class="row" style="margin-top:10px"><input id="code-in" class="grow" placeholder="Paste a setup code (DOT1.…)" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn primary sm" data-action="link">Link</button></div>
  </section>

  <section class="card set-sec">
    <h3>AI · free providers</h3>
    <p>Add one or more free keys. Dot tries them top to bottom: if one is down or out of free quota, the next answers. Model names change over time — press “Models” to pick a current one.</p>
    ${ord.map((id, i) => {
      const p = AI.PROVIDERS.find((x) => x.id === id);
      return `<div class="prov" data-p="${id}">
        <div><div><b>${i + 1}.</b> ${p.name}</div><div class="mini">${p.note} · <a href="${p.keyUrl}" target="_blank" rel="noopener">get key</a></div></div>
        <input type="password" data-k="key" value="${esc(AI.keyOf(id))}" placeholder="API key" autocomplete="off">
        <input data-k="model" value="${esc(AI.modelOf(id))}" list="models-${id}" placeholder="model"><datalist id="models-${id}"></datalist>
        <div class="row"><button class="ghost sm" data-action="up" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button class="ghost sm" data-action="models">Models</button><button class="btn sm" data-action="ai-test">Test</button></div>
      </div>`;
    }).join('')}
    <div id="ai-out" class="small" style="margin-top:8px"></div>
  </section>

  <section class="card set-sec">
    <h3>Daily checklist</h3>
    <p>Weight = how much a habit counts toward your 70 habit points. Keep it to 5–8 things you'd be proud to do every day.</p>
    <div id="habits">${s.habits.map((h, i) => `
      <div class="hedit" data-i="${i}">
        <input data-h="name" value="${esc(h.name)}">
        <select data-h="cat">${s.cats.map((c) => `<option ${c === h.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        <input data-h="weight" type="number" min="0" max="100" value="${h.weight}">
        <div class="row"><button class="ghost sm" data-action="h-up" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button class="ghost sm" data-action="h-del" aria-label="Remove">×</button></div>
      </div>`).join('')}</div>
    <div class="row" style="margin-top:12px"><button class="btn sm" data-action="h-add">+ Add habit</button><span class="grow"></span><button class="btn primary sm" data-action="h-save">Save checklist</button></div>
  </section>

  <div class="grid2">
    <section class="card set-sec">
      <h3>Timer &amp; targets</h3>
      <div class="grid2">
        <label class="field"><span class="label">Focus block (min)</span><input type="number" data-n="focusMin" value="${s.focusMin}" min="5" max="180"></label>
        <label class="field"><span class="label">Break (min)</span><input type="number" data-n="breakMin" value="${s.breakMin}" min="1" max="60"></label>
        <label class="field"><span class="label">Long break (min)</span><input type="number" data-n="longBreakMin" value="${s.longBreakMin}" min="1" max="90"></label>
        <label class="field"><span class="label">Daily study target (min)</span><input type="number" data-n="studyTargetMin" value="${s.studyTargetMin}" min="10" max="900"></label>
      </div>
      <label class="field"><span class="label">Your name (for reports)</span><input data-n="name" value="${esc(s.name)}" placeholder="Your name"></label>
      <button class="btn sm" data-action="n-save">Save</button>
    </section>
    <section class="card set-sec">
      <h3>Look</h3>
      <div class="field"><span class="label">Theme</span><div class="seg">${['auto', 'light', 'dark'].map((t) => `<button class="${L.theme === t ? 'on' : ''}" data-theme-set="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></div>
      <div class="field"><span class="label">Accent</span><div class="swatches">${ACCENTS.map(([n, c]) => `<button class="sw ${L.accent === c ? 'on' : ''}" data-accent="${c}" title="${n}" aria-label="${n}" style="background:${c === 'mono' ? 'linear-gradient(135deg,var(--fg) 50%,var(--bg) 50%)' : c}"></button>`).join('')}</div></div>
      <label class="pair" style="cursor:pointer"><span>Living dot background</span><input type="checkbox" id="bg-on" ${L.bg ? 'checked' : ''} style="width:auto"></label>
      <div class="spacer"></div>
      <h3>Install as an app</h3>
      <p class="small muted" style="margin:4px 0 14px">Safari: <b>File → Add to Dock</b>. Chrome or Edge: the install icon at the right of the address bar. Dot then opens in its own window with its own Dock icon.</p>
      <h3>Data</h3>
      <p class="small muted" style="margin:4px 0 10px">Your real backup is the GitHub repo. This downloads a copy of everything as one file too.</p>
      <div class="row wrap"><button class="btn sm" data-action="export">Download backup</button><button class="ghost sm" data-action="reload">Reload from GitHub</button></div>
    </section>
  </div>`;

  const out = (id, html, ok) => { const o = $(id, el); o.innerHTML = html; o.className = 'small ' + (ok ? 'ok-text' : 'err-text'); };

  el.addEventListener('input', (e) => {
    const t = e.target, row = t.closest('[data-p]');
    if (row && t.dataset.k) secrets.set(`ai:${row.dataset.p}:${t.dataset.k}`, t.value);
    const hr = t.closest('.hedit');
    if (hr && t.dataset.h) s.habits[hr.dataset.i][t.dataset.h] = t.dataset.h === 'weight' ? +t.value : t.value;
  });
  el.addEventListener('change', (e) => {
    if (e.target.id === 'bg-on') setLook({ bg: e.target.checked });
    const hr = e.target.closest('.hedit');
    if (hr && e.target.dataset.h === 'cat') s.habits[hr.dataset.i].cat = e.target.value;
  });

  el.addEventListener('click', async (ev) => {
    const th = ev.target.closest('[data-theme-set]'); if (th) { setLook({ theme: th.dataset.themeSet }); ctx.refresh(); return; }
    const ac = ev.target.closest('[data-accent]'); if (ac) { setLook({ accent: ac.dataset.accent }); ctx.refresh(); return; }
    const b = ev.target.closest('[data-action]'); if (!b) return;
    const a = b.dataset.action, pid = b.closest('[data-p]')?.dataset.p;

    if (a === 'copy-code') {
      try { await navigator.clipboard.writeText(setupCode()); toast('Setup code copied. Paste it on your other device.', 'ok'); }
      catch { prompt('Copy this setup code:', setupCode()); }
      return;
    }
    if (a === 'link') {
      try { const n = applySetup($('#code-in', el).value); toast(`Linked: ${n} settings imported. Loading your data…`, 'ok'); localStorage.setItem('dot:welcomed', '1'); forget(); setTimeout(() => { location.hash = 'today'; location.reload(); }, 700); }
      catch (e) { toast(e.message, 'err'); }
      return;
    }
    if (a === 'gh-save') {
      secrets.set('ghRepo', $('#gh-repo', el).value); secrets.set('ghToken', $('#gh-token', el).value);
      busy(b, true);
      try {
        const r = await gh.test();
        out('#gh-out', `Connected as <b>${esc(r.login)}</b> · ${r.private ? 'private ✓' : '⚠ this repo is PUBLIC — make it private'} · ${r.canPush ? 'can write ✓' : '⚠ token cannot write'}`, r.private && r.canPush);
        forget();
        const n = await syncPending();
        if (n) toast(`Posted ${n} waiting change${n > 1 ? 's' : ''}`, 'ok');
      } catch (e) { out('#gh-out', esc(e.message), false); }
      busy(b, false);
    } else if (a === 'sync') {
      busy(b, true); const n = await syncPending(); busy(b, false);
      toast(n ? `Posted ${n} change${n > 1 ? 's' : ''}` : gh.configured() ? 'Everything is up to date' : 'Connect GitHub first', n ? 'ok' : '');
    } else if (a === 'up') {
      const o = AI.order(), i = o.indexOf(pid); [o[i - 1], o[i]] = [o[i], o[i - 1]]; AI.setOrder(o); ctx.refresh();
    } else if (a === 'models') {
      busy(b, true);
      try { const ms = await AI.listModels(pid); $(`#models-${pid}`, el).innerHTML = ms.map((m) => `<option value="${esc(m)}">`).join(''); toast(`${ms.length} models — click the model box to pick`, 'ok'); }
      catch (e) { toast(`Couldn't list models (${e.message}). Add the key first.`, 'err'); }
      busy(b, false);
    } else if (a === 'ai-test') {
      busy(b, true);
      const p = AI.PROVIDERS.find((x) => x.id === pid);
      try {
        const before = AI.modelOf(pid);
        const r = await AI.chat([{ role: 'user', content: 'Reply with exactly: ready' }], { only: pid, maxTokens: 50, temperature: 0 });
        const switched = AI.modelOf(pid) !== before;
        out('#ai-out', `${switched ? `Old model was retired, so Dot switched to <b>${esc(AI.modelOf(pid))}</b>. ` : ''}${p.name} · ${esc(AI.modelOf(pid))} answered: “${esc(r.slice(0, 40))}” ✓`, true);
        if (switched) { const i = b.closest('[data-p]').querySelector('[data-k=model]'); if (i) i.value = AI.modelOf(pid); }
      } catch (e) { out('#ai-out', esc(e.message), false); }
      busy(b, false);
    } else if (a === 'h-add') {
      s.habits.push({ id: uid(), name: 'New habit', weight: 10, cat: s.cats[0] }); ctx.refresh();
    } else if (a === 'h-del') {
      const i = +b.closest('.hedit').dataset.i; s.habits.splice(i, 1); ctx.refresh();
    } else if (a === 'h-up') {
      const i = +b.closest('.hedit').dataset.i; [s.habits[i - 1], s.habits[i]] = [s.habits[i], s.habits[i - 1]]; ctx.refresh();
    } else if (a === 'h-save') {
      busy(b, true); const ok = await D.saveSettings('settings: checklist'); busy(b, false);
      toast(ok ? 'Checklist saved to GitHub' : 'Checklist saved on this device', 'ok');
    } else if (a === 'n-save') {
      el.querySelectorAll('[data-n]').forEach((i) => { s[i.dataset.n] = i.type === 'number' ? Math.max(1, +i.value || 1) : i.value.trim(); });
      busy(b, true); const ok = await D.saveSettings('settings: timer & targets'); busy(b, false);
      toast(ok ? 'Saved' : 'Saved on this device', 'ok');
    } else if (a === 'export') {
      const blob = new Blob([JSON.stringify(exportAll(), null, 2)], { type: 'application/json' });
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `dot-backup-${new Date().toISOString().slice(0, 10)}.json` });
      link.click(); URL.revokeObjectURL(link.href);
    } else if (a === 'reload') { forget(); toast('Reloaded from GitHub'); ctx.refresh(); }
  });
}
