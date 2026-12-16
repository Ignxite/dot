// FOCUS — timer + breaks, honest attention tracking, real resources, and a quiz at the end.
import { $, esc, today, addDays, uid, toast, clamp, chime, dots, pad2, busy, editBtn, debounce } from '../util.js';
const saveLen = debounce(() => D.saveSettings('settings: focus length'), 1500);
import * as D from '../data.js';
import * as AI from '../ai.js';

const fresh = () => ({
  phase: 'idle', running: false, endAt: 0, left: 0, total: 0, cycles: 0, focusMs: 0, lastTick: 0,
  pauses: 0, switches: 0, awayMs: 0, awaySince: 0, startedAt: null, goalId: null, taskId: null, topic: '', queries: [], wrap: null, intent: '', parked: [],
});
const S = fresh();
let st = null;   // settings
let ui = null;   // mounted view refs
let ctxRef = null;
let editT = false;

// Brown noise: a deep, steady sound that masks distractions. Generated live, nothing to download.
const noise = { on: false };
function toggleNoise() {
  if (noise.on) { noise.gain.gain.setTargetAtTime(0, noise.ctx.currentTime, 0.3); noise.on = false; return; }
  if (!noise.ctx) {
    const c = new (window.AudioContext || window.webkitAudioContext)();
    const buf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const gain = c.createGain(); gain.gain.value = 0;
    src.connect(gain).connect(c.destination); src.start();
    Object.assign(noise, { ctx: c, gain });
  }
  noise.ctx.resume(); noise.gain.gain.setTargetAtTime(0.35, noise.ctx.currentTime, 0.5); noise.on = true;
}

// Attention: leaving the window during a focus block counts as a switch, and the time away is measured.
addEventListener('blur', () => { if (S.running && S.phase === 'focus' && !S.awaySince) { S.switches++; S.awaySince = Date.now(); } });
addEventListener('focus', () => { if (S.awaySince) { S.awayMs += Date.now() - S.awaySince; S.awaySince = 0; } });

setInterval(() => {
  if (!S.running) return;
  const now = Date.now();
  if (S.phase === 'focus') S.focusMs += now - S.lastTick;
  S.lastTick = now;
  S.left = Math.max(0, S.endAt - now);
  if (S.left === 0) phaseDone();
  paint();
}, 250);

function notify(text) {
  chime();
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification('Dot', { body: text, silent: true });
}

function phaseDone() {
  if (S.phase === 'focus') {
    S.cycles++;
    const m = S.cycles % 4 === 0 ? st.longBreakMin : st.breakMin;
    if (S.awaySince) { S.awayMs += Date.now() - S.awaySince; S.awaySince = 0; }
    Object.assign(S, { phase: 'break', total: m * 6e4, left: m * 6e4, endAt: Date.now() + m * 6e4, lastTick: Date.now(), running: true });
    notify(`Block ${S.cycles} done. ${m}-minute break.`);
  } else {
    Object.assign(S, { phase: 'focus', running: false, total: st.focusMin * 6e4, left: st.focusMin * 6e4 });
    notify('Break over. Ready for the next block?');
  }
  if (ui) ctxRef.refresh();
}

const mmss = (ms) => { const s = Math.ceil(ms / 1000); return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`; };

function ringSVG() {
  let c = '';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    c += `<circle data-i="${i}" cx="${(170 + Math.cos(a) * 150).toFixed(1)}" cy="${(170 + Math.sin(a) * 150).toFixed(1)}" r="${i % 5 ? 3.2 : 4.6}"/>`;
  }
  return `<svg class="ring" viewBox="0 0 340 340" aria-hidden="true">${c}</svg>`;
}

// Keep the phone screen on while the timer runs.
let lock = null, locking = false;
async function wake(on) {
  if (locking || !('wakeLock' in navigator)) return;
  locking = true;
  try {
    if (on && !lock && !document.hidden) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    else if (!on && lock) { await lock.release(); lock = null; }
  } catch {} finally { locking = false; }
}

function paint() {
  if (S.running !== !!lock) wake(S.running);
  document.body.classList.toggle('deep', !!ui && S.running && S.phase === 'focus');
  if (!ui) return;
  ui.t.textContent = mmss(S.left);
  const filled = S.total ? Math.round((1 - S.left / S.total) * 60) : 0;
  ui.dots.forEach((d, i) => { d.style.fill = i < filled ? 'var(--accent)' : 'var(--dot-off)'; });
  ui.stats.innerHTML = `<span>focused <b>${Math.floor(S.focusMs / 6e4)}m</b></span><span>pauses <b>${S.pauses}</b></span><span>app switches <b>${S.switches}</b></span><span>away <b>${Math.round((S.awayMs + (S.awaySince ? Date.now() - S.awaySince : 0)) / 6e4)}m</b></span>`;
  document.title = S.running ? `${mmss(S.left)} · ${S.phase === 'focus' ? 'Focus' : 'Break'}` : 'Focus · Dot';
}

export function unmount() { ui = null; document.body.classList.remove('deep'); }

export async function render(el, ctx) {
  ctxRef = ctx;
  st = await D.settings();
  const G = await D.goals();
  const t = today();

  // Arriving from Plan → "Start"
  if (ctx.params.taskId && S.phase === 'idle') {
    const g = G.goals.find((x) => x.id === ctx.params.goalId), k = g?.tasks.find((x) => x.id === ctx.params.taskId);
    if (k) Object.assign(S, { goalId: g.id, taskId: k.id, topic: k.title, queries: k.queries?.length ? k.queries : [k.topic || k.title] });
    ctx.params = {};
  }
  if (S.wrap) return wrapUp(el, ctx, G);
  if (S.phase === 'idle' && !S.total) { S.total = S.left = st.focusMin * 6e4; }

  const todays = G.goals.flatMap((g) => g.tasks.filter((k) => k.date === t && !k.done).map((k) => [k, g]));
  const idle = S.phase === 'idle';

  el.innerHTML = `
  <div class="head">
    <div><div class="label">Focus</div><h1 class="big md">${S.topic ? esc(S.topic) : 'Pick what to work on'}</h1>
    <div class="sub">${st.focusMin} min focus · ${st.breakMin} min break · ${st.longBreakMin} min every 4th ${editBtn(editT, 't-edit', 'Edit timer')}</div>
    ${editT ? `<div class="row wrap" style="margin-top:14px">${[['focusMin', 'Focus'], ['breakMin', 'Break'], ['longBreakMin', 'Long break'], ['studyTargetMin', 'Daily target']].map(([k, l]) => `<label class="field" style="width:120px;margin:0"><span class="label">${l} · min</span><input type="number" min="1" max="600" data-st="${k}" value="${st[k]}"></label>`).join('')}</div>` : ''}
    </div>
  </div>
  <div class="grid2">
    <section class="card">
      <div class="timer-wrap"><div class="timer-center">${ringSVG()}
        <div class="readout"><div class="t" id="t">${mmss(S.left)}</div>${S.intent && !idle ? `<div class="label p" style="max-width:220px">${esc(S.intent)}</div>` : ''}<div class="label p">${idle ? 'ready' : S.phase === 'focus' ? (S.running ? `block ${S.cycles + 1} · focus` : 'paused') : (S.running ? 'break · breathe' : 'break paused')}</div></div>
      </div></div>
      ${idle ? `<div class="toggle-row len" role="group" aria-label="Focus length">
        <button class="chip" data-action="len" data-d="-5" aria-label="5 minutes less">−</button>
        ${[25, 45, 60, 90].map((m) => `<button class="chip ${st.focusMin === m ? 'on' : ''}" data-action="len" data-m="${m}">${m}</button>`).join('')}
        <button class="chip" data-action="len" data-d="5" aria-label="5 minutes more">+</button>
      </div>` : ''}
      ${idle ? `<input id="intent" class="intent" style="display:block;text-align:center" value="${esc(S.intent)}" placeholder="By the end of this block, I will have…">` : ''}
      <div class="controls">
        ${idle ? '<button class="btn primary" data-action="start">Start focus</button>'
          : `<button class="btn primary" data-action="toggle">${S.running ? 'Pause' : 'Resume'}</button>
             <button class="btn" data-action="skip">${S.phase === 'focus' ? 'End block' : 'Skip break'}</button>
             <button class="btn" data-action="finish">Finish session</button>`}
      </div>
      <div class="stats-line" id="stats"></div>
      <div class="toggle-row"><button class="chip ${noise.on ? 'on' : ''}" data-action="noise">${noise.on ? '◉' : '○'} Brown noise</button></div>
      ${!idle && S.phase === 'focus' ? `<div class="park"><input id="park" class="grow" placeholder="A thought popped up? Park it here and keep going"><button class="btn sm" data-action="park">Park</button></div>` : ''}
      ${S.parked.length ? `<ul class="parked">${S.parked.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${S.phase === 'break' ? `<div class="actions" style="justify-content:center"><button class="btn" data-action="break-room">Open the break room →</button></div>` : ''}
    </section>
    <div class="stack">
      ${idle ? `<section class="card dimmable">
        <span class="label">What are you working on?</span>
        ${todays.map(([k, g]) => `<button class="goal ${S.taskId === k.id ? 'on' : ''}" data-action="pick" data-goal="${g.id}" data-task="${k.id}"><div class="goal-t">${esc(k.title)}</div><div class="mini">${k.minutes} min · ${esc(g.title)}</div></button>`).join('')}
        <div class="row" style="margin-top:12px"><input id="free" class="grow" placeholder="…or type any topic" value="${S.taskId ? '' : esc(S.topic)}"><button class="btn sm" data-action="free">Use</button></div>
      </section>` : ''}
      <section class="card dimmable">
        <div class="card-h"><span class="label">Resources</span>${S.topic ? '<button class="ghost sm" data-action="smarter">Smarter searches ✦</button>' : ''}</div>
        <div id="res">${S.topic ? '' : '<p class="muted small">Pick a topic to see videos and articles.</p>'}</div>
      </section>
      <section class="card dimmable">
        <span class="label">How attention is measured</span>
        <p class="small muted" style="margin:0">Pauses, switching away from this window, and time away are counted while a focus block runs. At the end you rate yourself and can take a 3-question quiz. Studying from a PDF or another app? Tick “I was studying elsewhere” at the end — no penalty.</p>
      </section>
    </div>
  </div>`;

  ui = { t: $('#t', el), dots: [...el.querySelectorAll('.ring circle')], stats: $('#stats', el) };
  paint();
  if (S.topic) resources($('#res', el));

  el.addEventListener('input', (ev) => {
    if (ev.target.id === 'intent') S.intent = ev.target.value;
    if (ev.target.dataset.st) st[ev.target.dataset.st] = clamp(+ev.target.value || 1, 1, 600);
  });
  el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.id === 'park') { ev.preventDefault(); el.querySelector('[data-action=park]').click(); } });
  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-action]'); if (!b) return;
    const a = b.dataset.action, now = Date.now();
    if (a === 't-edit') {
      if (editT) { if (S.phase === 'idle') S.total = S.left = st.focusMin * 6e4; const ok = await D.saveSettings('settings: timer'); toast(ok ? 'Timer saved' : 'Timer saved on this device', 'ok'); }
      editT = !editT; ctx.refresh();
    } else if (a === 'len') {
      st.focusMin = clamp(b.dataset.m ? +b.dataset.m : st.focusMin + +b.dataset.d, 5, 180);
      S.total = S.left = st.focusMin * 6e4;
      await ctx.refresh(); saveLen();
    } else if (a === 'noise') { toggleNoise(); ctx.refresh(); }
    else if (a === 'park') {
      const i = $('#park', el), v = i.value.trim(); if (!v) return;
      S.parked.push(v); i.value = '';
      const ul = el.querySelector('.parked') || Object.assign(document.createElement('ul'), { className: 'parked' });
      ul.insertAdjacentHTML('beforeend', `<li>${esc(v)}</li>`); if (!ul.isConnected) el.querySelector('.park').after(ul);
      i.focus();
    } else if (a === 'pick') {
      const g = G.goals.find((x) => x.id === b.dataset.goal), k = g.tasks.find((x) => x.id === b.dataset.task);
      Object.assign(S, { goalId: g.id, taskId: k.id, topic: k.title, queries: k.queries?.length ? k.queries : [k.topic || k.title] });
      ctx.refresh();
    } else if (a === 'free') {
      const v = $('#free', el).value.trim(); if (!v) return;
      Object.assign(S, { goalId: null, taskId: null, topic: v, queries: [v] }); ctx.refresh();
    } else if (a === 'start') {
      if (!S.topic) { const v = $('#free', el)?.value.trim(); if (!v) return toast('Pick a task or type a topic first'); Object.assign(S, { topic: v, queries: [v] }); }
      if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
      Object.assign(S, { phase: 'focus', running: true, startedAt: new Date().toISOString(), total: st.focusMin * 6e4, left: st.focusMin * 6e4, endAt: now + st.focusMin * 6e4, lastTick: now });
      ctx.refresh();
    } else if (a === 'toggle') {
      if (S.running) { S.running = false; S.left = Math.max(0, S.endAt - now); if (S.phase === 'focus') S.pauses++; }
      else { S.running = true; S.endAt = now + S.left; S.lastTick = now; }
      ctx.refresh();
    } else if (a === 'skip') { phaseDone(); }
    else if (a === 'finish') {
      S.running = false;
      if (S.awaySince) { S.awayMs += now - S.awaySince; S.awaySince = 0; }
      S.wrap = { self: 0, elsewhere: false, markDone: !!S.taskId, quizQs: null, picks: {} };
      ctx.refresh();
    } else if (a === 'break-room') ctx.go('break', { minutes: S.cycles % 4 === 0 ? st.longBreakMin : st.breakMin });
    else if (a === 'smarter') {
      busy(b, true);
      try {
        const r = await AI.chat([{ role: 'system', content: 'Reply with JSON only.' }, { role: 'user', content: `A student is studying: "${S.topic}". Give 3 precise web search phrases that would find the best free beginner-friendly explanations (one for a video, one for an article, one for practice problems). Search phrases only, no URLs. JSON: {"queries":["...","...","..."]}` }], { json: true, maxTokens: 300 });
        S.queries = (r.queries || []).slice(0, 3).map(String);
        resources($('#res', el));
      } catch (e) { toast(e.message, 'err'); }
      busy(b, false);
    }
  });
}

// Real links only: search pages + live Wikipedia results. The AI suggests WHAT to search, never invents URLs.
async function resources(box) {
  const qs = (S.queries.length ? S.queries : [S.topic]).slice(0, 3);
  const u = encodeURIComponent;
  box.innerHTML = qs.map((q) => `<div class="res"><div class="small">${esc(q)}</div><div class="res-links">
      <a target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${u(q)}">▶ YouTube</a>
      <a target="_blank" rel="noopener" href="https://www.google.com/search?q=${u(q)}">Web</a>
      <a target="_blank" rel="noopener" href="https://www.khanacademy.org/search?page_search_query=${u(q)}">Khan Academy</a>
      <a target="_blank" rel="noopener" href="https://www.google.com/search?q=${u(q + ' practice problems')}">Practice</a>
    </div></div>`).join('') + '<div id="wiki" style="margin-top:8px"></div>';
  try {
    const r = await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${u(qs[0])}&format=json&origin=*&srlimit=3`);
    const j = await r.json();
    const items = j.query?.search || [];
    if (items.length) box.querySelector('#wiki').innerHTML = '<span class="label">Read</span>' + items.map((a) =>
      `<a class="wiki" target="_blank" rel="noopener" href="https://en.wikipedia.org/wiki/${u(a.title.replace(/ /g, '_'))}"><b>${esc(a.title)}</b><span>${esc(new DOMParser().parseFromString(a.snippet, 'text/html').body.textContent)}</span></a>`).join('');
  } catch {}
}

function focusScore(w, awayMin) {
  const base = clamp(100 - S.pauses * 6 - (w.elsewhere ? 0 : S.switches * 3 + awayMin * 2), 0, 100);
  const parts = [[base, 2]];
  if (w.self) parts.push([w.self * 20, 1]);
  if (w.quiz?.total) parts.push([(w.quiz.right / w.quiz.total) * 100, 1]);
  if (w.intentDone) parts.push([{ yes: 100, partly: 60, no: 20 }[w.intentDone], 1]);
  return Math.round(parts.reduce((a, [v, k]) => a + v * k, 0) / parts.reduce((a, [, k]) => a + k, 0));
}

function wrapUp(el, ctx, G) {
  const w = S.wrap;
  const mins = Math.round(S.focusMs / 6e4), awayMin = Math.round(S.awayMs / 6e4);
  const answered = w.quizQs ? Object.keys(w.picks).length : 0;
  if (w.quizQs && answered === w.quizQs.length) w.quiz = { right: w.quizQs.filter((q, i) => w.picks[i] === q.answer).length, total: w.quizQs.length };
  el.innerHTML = `
  <div class="head"><div><div class="label">Session done</div><h1 class="big md">${esc(S.topic)}</h1>
    <div class="sub">${mins} min focused · ${S.cycles} block${S.cycles === 1 ? '' : 's'} · ${S.pauses} pauses · ${S.switches} switches · ${awayMin}m away</div></div>
    <div class="scorebox"><div class="label">Focus score</div><div class="big num" id="fs">${focusScore(w, awayMin)}</div></div>
  </div>
  <div class="grid2">
    <section class="card">
      ${S.intent ? `<div class="pair"><span>You aimed for: <b>${esc(S.intent)}</b></span><span class="row">${['yes', 'partly', 'no'].map((x) => `<button class="chip ${w.intentDone === x ? 'on' : ''}" data-action="intent-done" data-v="${x}">${x}</button>`).join('')}</span></div>` : ''}
      <div class="pair"><span>How focused were you, honestly?</span><span data-rating>${dots(w.self, 5, 'self')}</span></div>
      <label class="pair" style="cursor:pointer"><span>I was studying in another app (PDF, IDE…)</span><input type="checkbox" data-action="elsewhere" ${w.elsewhere ? 'checked' : ''} style="width:auto"></label>
      ${S.taskId ? `<label class="pair" style="cursor:pointer"><span>Mark the planned task as done</span><input type="checkbox" data-action="markdone" ${w.markDone ? 'checked' : ''} style="width:auto"></label>` : ''}
      ${S.parked.length ? `<div class="label" style="margin-top:14px">Parked thoughts · deal with them now, or move them to tomorrow</div><ul class="parked">${S.parked.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <div class="actions"><button class="ghost" data-action="discard">Discard</button><button class="btn primary" data-action="save">Save &amp; post</button></div>
    </section>
    <section class="card">
      <div class="card-h"><span class="label">Did it stick? · quick quiz</span>${w.quiz ? `<span class="label accent">${w.quiz.right} / ${w.quiz.total}</span>` : ''}</div>
      ${w.quizQs ? w.quizQs.map((q, i) => `<div class="quiz-q">${i + 1}. ${esc(q.q)}</div>${(q.options || []).map((o, j) => {
        const picked = w.picks[i];
        const cls = picked === undefined ? '' : j === q.answer ? 'right' : j === picked ? 'wrong' : '';
        return `<button class="opt ${cls}" data-action="pick" data-q="${i}" data-o="${j}" ${picked !== undefined ? 'disabled' : ''}>${esc(o)}</button>`;
      }).join('')}${w.picks[i] !== undefined && q.why ? `<div class="why">${esc(q.why)}</div>` : ''}`).join('')
        : `<p class="muted small" style="margin-top:0">3 questions on what you just studied. It's the most honest test of attention.</p><button class="btn" data-action="quiz">Quiz me</button>`}
    </section>
  </div>`;

  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-action]'); if (!b) return;
    const a = b.dataset.action;
    if (a === 'self') { w.self = w.self === +b.dataset.v ? 0 : +b.dataset.v; ctx.refresh(); }
    else if (a === 'intent-done') { w.intentDone = w.intentDone === b.dataset.v ? null : b.dataset.v; ctx.refresh(); }
    else if (a === 'elsewhere') { w.elsewhere = b.checked; ctx.refresh(); }
    else if (a === 'markdone') { w.markDone = b.checked; }
    else if (a === 'pick') { w.picks[b.dataset.q] = +b.dataset.o; ctx.refresh(); }
    else if (a === 'quiz') {
      busy(b, true);
      try {
        const r = await AI.chat([{ role: 'system', content: 'You write short, fair recall quizzes. JSON only.' }, { role: 'user', content: `The student just studied: "${S.topic}". Write 3 multiple-choice questions on the core ideas a learner at this stage should now know. Vary which option is correct. JSON: {"questions":[{"q":"...","options":["...","...","...","..."],"answer":0,"why":"one-line explanation"}]}` }], { json: true, maxTokens: 900, temperature: 0.5 });
        w.quizQs = (r.questions || []).slice(0, 3).filter((q) => Array.isArray(q.options)).map((q) => ({ ...q, answer: +q.answer }));
        if (!w.quizQs.length) throw new Error('No quiz came back — try again');
        ctx.refresh();
      } catch (e) { toast(e.message, 'err'); busy(b, false); }
    } else if (a === 'discard') {
      if (!confirm('Discard this session without saving?')) return;
      Object.assign(S, fresh()); ctx.refresh();
    } else if (a === 'save') {
      busy(b, true);
      const sess = {
        id: uid(), start: S.startedAt, end: new Date().toISOString(), topic: S.topic, goalId: S.goalId, taskId: S.taskId,
        actualMin: mins, cycles: S.cycles, pauses: S.pauses, switches: S.switches, awayMin, elsewhere: w.elsewhere,
        self: w.self || null, quiz: w.quiz || null, focus: focusScore(w, awayMin),
        intent: S.intent || null, intentDone: w.intentDone || null, parked: S.parked,
      };
      const d = today();
      (await D.day(d)).sessions.push(sess);
      const ok = await D.saveDay(d, `focus: ${S.topic} · ${mins} min · focus ${sess.focus}`);
      if (w.markDone && S.taskId) {
        const k = G.goals.find((g) => g.id === S.goalId)?.tasks.find((x) => x.id === S.taskId);
        if (k) { k.done = true; k.doneAt = d; await D.saveGoals(`plan: done · ${k.title}`); }
      }
      if (mins >= 10) {
        // Schedule this topic for spaced recall, starting tomorrow.
        const RV = await D.reviews(), key = S.topic.trim().toLowerCase();
        if (!RV.items.some((x) => x.topic.trim().toLowerCase() === key)) {
          RV.items.push({ id: uid(), topic: S.topic.trim(), step: 0, due: addDays(d, 1), added: d });
          D.saveReviews(`recall: + ${S.topic.trim()}`);
        }
      }
      Object.assign(S, fresh());
      toast(ok ? `Session posted · ${mins} min, focus ${sess.focus}` : 'Session saved on this device', 'ok');
      ctx.refresh();
    }
  });
}
