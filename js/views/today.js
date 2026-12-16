// TONIGHT — the 2-minute nightly entry. "Save & post" commits it, and today's square turns green.
import { $, esc, today, addDays, fmt, dots, debounce, toast, pad2, busy, editBtn, uid, typing } from '../util.js';
import * as D from '../data.js';

let date = null;
let editing = false;
let keyHandler = null;
export function unmount() { if (keyHandler) removeEventListener('keydown', keyHandler); }

const habitRow = (h, c = {}, i = 0, missedY = false) => `
  <div class="habit ${c.done ? 'done' : ''}" data-id="${esc(h.id)}">
    <button class="check" data-action="toggle" aria-pressed="${!!c.done}" aria-label="${esc(h.name)}"></button>
    <div class="habit-main">
      <div class="habit-name">${esc(h.name)}${i < 9 ? `<span class="kbd">${i + 1}</span>` : ''}</div>
      ${missedY && !c.done ? '<div class="nudge">missed yesterday · never miss twice</div>' : ''}
      <input class="gave" value="${esc(c.gave)}" placeholder="What did it give you?">
    </div>
    <span class="tag">${esc(h.cat)} · ${h.weight}</span>
  </div>`;

const logsFor = (lg, d) => {
  const items = Object.entries(lg.series).flatMap(([k, arr]) => arr.filter((x) => x.date === d).map((x) => `${esc(k)} <b>${x.value}</b>`));
  return items.length ? 'Logged: ' + items.join(' · ') : '';
};

export async function render(el, ctx) {
  date ||= today();
  const [s, dy, prev, lg] = await Promise.all([D.settings(), D.day(date), D.day(addDays(date, -1)), D.logs()]);
  const e = dy.entry;
  const planned = (prev.entry?.tomorrow || []).filter(Boolean);
  const isToday = date === today();
  const d = new Date(date + 'T12:00');
  const posted = (iso) => `Posted ${new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

  el.innerHTML = `
  <div class="head">
    <div>
      <div class="label">${isToday ? 'Tonight' : 'Looking back'}</div>
      <h1 class="big">${pad2(d.getDate())}<span class="muted"><span class="dotp"></span>${pad2(d.getMonth() + 1)}</span></h1>
      <div class="sub">${fmt(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        <span class="pager">
          <button class="ghost sm" data-action="prev" aria-label="Previous day">‹</button>
          ${isToday ? '' : '<button class="ghost sm" data-action="today">Today</button>'}
          <button class="ghost sm" data-action="next" ${isToday ? 'disabled' : ''} aria-label="Next day">›</button>
        </span>
      </div>
    </div>
    <div class="scorebox">
      <div class="label">Day score</div>
      <div class="big num" id="score">0</div>
      <div class="mini" id="breakdown"></div>
    </div>
  </div>

  ${planned.length ? `<div class="card strip"><span class="label">You planned</span>${planned.map((t, i) => `<span class="chip"><b>${i + 1}</b>${esc(t)}</span>`).join('')}</div>` : ''}

  <div class="grid2">
    <section class="card">
      <div class="card-h"><span class="label">Checklist <span id="count"></span></span>${editBtn(editing)}</div>
      ${editing ? `<div id="hed">${s.habits.map((h, i) => `
        <div class="hedit-inline" data-i="${i}">
          <input data-h="name" value="${esc(h.name)}" aria-label="Habit">
          <select data-h="cat" aria-label="Category">${s.cats.map((c) => `<option ${c === h.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          <input data-h="weight" type="number" min="0" max="100" value="${h.weight}" aria-label="Weight" title="Weight (how much it counts)">
          <span class="row"><button class="ghost sm" data-action="h-up" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button class="ghost sm" data-action="h-del" aria-label="Remove">×</button></span>
        </div>`).join('')}</div>
        <div class="row" style="margin-top:12px"><button class="btn sm" data-action="h-add">+ Add habit</button><span class="grow"></span><span class="mini">weight = how much it counts</span></div>`
      : `<div>${s.habits.map((h, i) => habitRow(h, e.checks[h.id], i, D.logged(prev) && !prev.entry.checks?.[h.id]?.done)).join('') || '<p class="muted">Press Edit to add habits.</p>'}</div>`}
    </section>

    <div class="stack">
      <section class="card">
        <div class="pair"><span class="label">Mood</span><span data-rating="mood">${dots(e.mood || 0, 5, 'mood')}</span></div>
        <div class="pair"><span class="label">Energy</span><span data-rating="energy">${dots(e.energy || 0, 5, 'energy')}</span></div>
      </section>
      <section class="card">
        <label class="field"><span class="label">Today's win</span><input data-f="win" value="${esc(e.win)}" placeholder="One thing that went right"></label>
        <label class="field"><span class="label">Lesson</span><input data-f="lesson" value="${esc(e.lesson)}" placeholder="What would you do differently?"></label>
        ${d.getDay() === 0 ? `<label class="field"><span class="label accent">Sunday · this week in one line</span><input data-f="week" value="${esc(e.week)}" placeholder="What will you remember about this week?"></label>` : ''}
        <label class="field"><span class="label">Note to self</span><textarea data-f="note" rows="2" placeholder="Anything else on your mind">${esc(e.note)}</textarea></label>
      </section>
      <section class="card">
        <span class="label">Tomorrow · top 3</span>
        ${[0, 1, 2].map((i) => `<label class="num-input"><b>${i + 1}</b><input data-t="${i}" value="${esc(e.tomorrow?.[i])}" placeholder="${['The one thing that matters most', 'Second', 'Third'][i]}"></label>`).join('')}
      </section>
      <section class="card">
        <span class="label">Quick log</span>
        <div class="row">
          <input list="series-list" id="lg-name" class="grow" placeholder="Push-ups, Maths mock, Weight…">
          <input id="lg-val" type="number" step="any" class="w90" placeholder="Value">
          <button class="btn sm" data-action="log">Add</button>
        </div>
        <datalist id="series-list">${Object.keys(lg.series).map((k) => `<option value="${esc(k)}">`).join('')}</datalist>
        <div class="mini" id="lg-today" style="margin-top:10px">${logsFor(lg, date)}</div>
      </section>
    </div>
  </div>

  <div class="actions">
    <span class="mini" id="saved">${e.savedAt ? posted(e.savedAt) : 'Not posted yet'}</span>
    <button class="btn primary" data-action="post">Save &amp; post <span class="kbd" style="color:inherit;border-color:currentColor;opacity:.7">⌘↵</span></button>
  </div>`;

  const upd = () => {
    const sc = D.score(dy, s);
    $('#score', el).textContent = sc.total;
    $('#breakdown', el).textContent = `habits ${Math.round(sc.habit * 100)}% · focus ${sc.focusMin}/${s.studyTargetMin}m · feel ${Math.round(sc.feel * 100)}%`;
    $('#count', el).textContent = `· ${s.habits.filter((h) => e.checks[h.id]?.done).length} / ${s.habits.length}`;
  };
  upd();
  const draft = debounce(() => D.touchDay(date), 400);

  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-action]'); if (!b) return;
    const a = b.dataset.action;
    if (a === 'edit') {
      if (editing) { s.habits = s.habits.filter((h) => h.name.trim()); const ok = await D.saveSettings('settings: checklist'); toast(ok ? 'Checklist saved' : 'Checklist saved on this device', 'ok'); }
      editing = !editing; ctx.refresh();
    } else if (a === 'h-add') { s.habits.push({ id: uid(), name: '', weight: 10, cat: s.cats[0] }); await ctx.refresh(); [...document.querySelectorAll('#hed input[data-h=name]')].at(-1)?.focus(); }
    else if (a === 'h-del') { s.habits.splice(+b.closest('[data-i]').dataset.i, 1); ctx.refresh(); }
    else if (a === 'h-up') { const i = +b.closest('[data-i]').dataset.i; [s.habits[i - 1], s.habits[i]] = [s.habits[i], s.habits[i - 1]]; ctx.refresh(); }
    else if (a === 'toggle') {
      const row = b.closest('.habit'), c = (e.checks[row.dataset.id] ??= {});
      c.done = !c.done;
      row.classList.toggle('done', c.done);
      b.setAttribute('aria-pressed', c.done);
      upd(); draft();
    } else if (a === 'mood' || a === 'energy') {
      e[a] = e[a] === +b.dataset.v ? 0 : +b.dataset.v;
      b.closest('[data-rating]').innerHTML = dots(e[a], 5, a);
      upd(); draft();
    } else if (a === 'prev' || a === 'next') { date = addDays(date, a === 'prev' ? -1 : 1); ctx.refresh(); }
    else if (a === 'today') { date = today(); ctx.refresh(); }
    else if (a === 'log') {
      const name = $('#lg-name', el).value.trim(), v = parseFloat($('#lg-val', el).value);
      if (!name || Number.isNaN(v)) return toast('Give it a name and a number');
      (lg.series[name] ??= []).push({ date, value: v });
      $('#lg-today', el).innerHTML = logsFor(lg, date);
      $('#lg-val', el).value = '';
      const ok = await D.saveLogs(`log: ${name} = ${v} (${date})`);
      toast(ok ? `Logged ${name}: ${v}` : `Logged ${name} on this device`, ok ? 'ok' : '');
    } else if (a === 'post') {
      busy(b, true);
      e.savedAt = new Date().toISOString();
      const sc = D.score(dy, s); e.score = sc.total;
      const ok = await D.saveDay(date, `diary: ${date} · score ${sc.total}`);
      busy(b, false);
      $('#saved', el).textContent = posted(e.savedAt);
      toast(ok ? 'Posted to GitHub · today is green' : 'Saved on this device · connect GitHub in Settings to post', ok ? 'ok' : '');
    }
  });

  el.addEventListener('change', (ev) => { const t = ev.target, r = t.closest('[data-i]'); if (r && t.dataset.h === 'cat') s.habits[r.dataset.i].cat = t.value; });
  el.addEventListener('input', (ev) => {
    const t = ev.target;
    const hr = t.closest('.hedit-inline');
    if (hr && t.dataset.h) { s.habits[hr.dataset.i][t.dataset.h] = t.dataset.h === 'weight' ? Math.max(0, +t.value || 0) : t.value; return; }
    if (t.dataset.f) e[t.dataset.f] = t.value;
    else if (t.dataset.t !== undefined) (e.tomorrow ??= ['', '', ''])[+t.dataset.t] = t.value;
    else if (t.classList.contains('gave')) (e.checks[t.closest('.habit').dataset.id] ??= {}).gave = t.value;
    else return;
    draft();
  });

  // Keyboard: 1–9 toggles habits, ⌘↵ posts. Fewer clicks = more nights you actually do it.
  if (keyHandler) removeEventListener('keydown', keyHandler);
  keyHandler = (ev) => {
    if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') { ev.preventDefault(); el.querySelector('[data-action=post]')?.click(); return; }
    if (editing || typing(ev) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const n = +ev.key;
    if (n >= 1 && n <= 9) el.querySelectorAll('.habit [data-action=toggle]')[n - 1]?.click();
  };
  addEventListener('keydown', keyHandler);
}
