// PLAN — big aim → AI interview → week focus → today's sessions.
import { $, esc, today, addDays, daysBetween, minISO, fmt, uid, toast, clamp, busy, editBtn } from '../util.js';
import * as D from '../data.js';
import * as AI from '../ai.js';

let sel = null;
let W = null; // wizard state while creating a goal
let editTask = null, editGoal = null, editEvent = null;
let R = null; // active recall quiz

const BASE_Q = [
  'When are you usually free? (e.g. weekdays 7–9 pm, weekend mornings)',
  'How many hours a day can you honestly give this?',
  'What resources do you already have? (course link, books, notes, playlists)',
  'What do you already know about it? Rate yourself 0–10 and explain in a line.',
  'Which prerequisites do you think it needs — and which do you already have?',
  'How do you learn best? (videos, reading, practice problems, building things)',
];

const goalProgress = (g) => {
  const tot = g.tasks.reduce((a, k) => a + k.minutes, 0);
  return tot ? g.tasks.filter((k) => k.done).reduce((a, k) => a + k.minutes, 0) / tot : 0;
};

const taskEditor = (k, g) => `
  <div class="editor" data-goal="${g.id}" data-task="${k.id}">
    <input data-e="title" value="${esc(k.title)}" placeholder="What exactly will you do?" aria-label="Task">
    <input data-e="date" type="date" value="${k.date}" aria-label="Date">
    <input data-e="minutes" type="number" min="5" max="300" value="${k.minutes}" aria-label="Minutes" title="Minutes">
    <div class="row"><button class="ghost sm" data-action="task-del">Delete</button><button class="btn sm" data-action="task-cancel">Cancel</button><button class="btn primary sm" data-action="task-save">Save</button></div>
  </div>`;

const taskRow = (k, g, showGoal) => {
  const t = today();
  if (editTask === k.id) return taskEditor(k, g);
  return `<div class="task ${k.done ? 'done' : ''} ${!k.done && k.date < t ? 'missed' : ''}" data-goal="${g.id}" data-task="${k.id}">
    <button class="check" data-action="task-done" aria-pressed="${!!k.done}" aria-label="Mark done"></button>
    <div class="grow">
      <div class="task-title">${esc(k.title)}</div>
      <div class="mini">${k.minutes} min${k.topic ? ' · ' + esc(k.topic) : ''}${showGoal ? ' · ' + esc(g.title) : ''}${k.moved ? ' · moved' : ''}</div>
    </div>
    <button class="icon-btn" data-action="task-edit" aria-label="Edit task" title="Edit">✎</button>
    ${k.done ? '' : '<button class="btn sm" data-action="start">Start</button>'}
  </div>`;
};

export async function render(el, ctx) {
  const G = await D.goals();
  if (W) return wizard(el, ctx, G);
  const t = today();
  G.events ??= [];
  sel = G.goals.find((g) => g.id === sel)?.id || G.goals[0]?.id || null;
  const g = G.goals.find((x) => x.id === sel);
  const todays = G.goals.flatMap((go) => go.tasks.filter((k) => k.date === t).map((k) => [k, go]));
  const events = G.events.filter((e) => e.date >= t).sort((a, b) => (a.date < b.date ? -1 : 1));
  const RV = await D.reviews();
  const due = RV.items.filter((x) => x.due <= t);

  el.innerHTML = `
  <div class="head">
    <div><div class="label">Plan</div><h1 class="big">The map</h1><div class="sub">Big aims, broken down into today.</div></div>
    <button class="btn primary" data-action="new">New goal</button>
  </div>
  <div class="grid2 wide-left">
    <div class="stack">
      <section class="card">
        <div class="card-h"><span class="label">Today's sessions</span><span class="label">${todays.filter(([k]) => k.done).length} / ${todays.length}</span></div>
        ${todays.length ? todays.map(([k, go]) => taskRow(k, go, true)).join('') : `<div class="empty"><span class="num">0</span>${G.goals.length ? 'Nothing planned today. Rest, or start a free focus session.' : 'Create your first goal and the AI will break it down.'}</div>`}
      </section>
      ${due.length || R ? recallCard(due) : ''}
      ${g ? goalDetail(g, t) : ''}
    </div>
    <div class="stack">
      <section class="card">
        <span class="label">Goals</span>
        ${G.goals.map((go) => {
          const left = daysBetween(t, go.deadline);
          return `<button class="goal ${go.id === sel ? 'on' : ''}" data-action="select" data-goal="${go.id}">
            <div class="row"><span class="goal-t grow">${esc(go.title)}</span><span class="mini">${left >= 0 ? left + 'd left' : 'ended'}</span></div>
            <div class="bar"><i style="width:${Math.round(goalProgress(go) * 100)}%"></i></div>
          </button>`;
        }).join('') || '<p class="muted small">No goals yet.</p>'}
      </section>
      <section class="card">
        <span class="label">Coming up</span>
        ${events.map((e) => editEvent === e.id
          ? `<div class="editor" data-ev="${e.id}" style="grid-template-columns:1fr 150px"><input data-e="title" value="${esc(e.title)}" aria-label="Event"><input data-e="date" type="date" value="${e.date}" aria-label="Date"><div class="row"><button class="ghost sm" data-action="del-event" data-id="${e.id}">Delete</button><button class="btn primary sm" data-action="ev-save">Save</button></div></div>`
          : `<div class="event"><span class="num">${daysBetween(t, e.date)}</span><div class="grow"><div>${esc(e.title)}</div><div class="mini">${fmt(e.date, { weekday: 'short', day: 'numeric', month: 'short' })} · days left</div></div><button class="icon-btn" data-action="ev-edit" data-id="${e.id}" aria-label="Edit">✎</button></div>`).join('') || '<p class="muted small">Exams, deadlines, events — add them here.</p>'}
        <div class="row" style="margin-top:12px"><input id="ev-t" class="grow" placeholder="Physics exam"><input id="ev-d" type="date" style="width:150px" min="${t}"><button class="btn sm" data-action="add-event">Add</button></div>
      </section>
    </div>
  </div>`;

  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-action]'); if (!b) return;
    const a = b.dataset.action;
    const row = b.closest('[data-task]');
    const go = row && G.goals.find((x) => x.id === row.dataset.goal);
    const k = go?.tasks.find((x) => x.id === row.dataset.task);
    if (a === 'task-edit') { editTask = k.id; await ctx.refresh(); document.querySelector('.editor [data-e=title]')?.select(); return; }
    if (a === 'task-cancel') { if (k && !k.title) go.tasks = go.tasks.filter((x) => x !== k); editTask = null; ctx.refresh(); return; }
    if (a === 'task-save') {
      const v = (f) => row.querySelector(`[data-e=${f}]`).value;
      if (!v('title').trim()) return toast('Give the task a name');
      Object.assign(k, { title: v('title').trim(), date: v('date') || k.date, minutes: clamp(+v('minutes') || 30, 5, 300) });
      editTask = null; ctx.refresh();
      return D.saveGoals(`plan: edited · ${k.title}`);
    }
    if (a === 'task-del') { go.tasks = go.tasks.filter((x) => x !== k); editTask = null; ctx.refresh(); return D.saveGoals('plan: removed a task'); }
    if (a === 'task-add') { const nk = { id: uid(), date: t, title: '', minutes: 45, topic: '', queries: [], done: false }; g.tasks.push(nk); editTask = nk.id; await ctx.refresh(); document.querySelector('.editor [data-e=title]')?.select(); return; }
    if (a === 'goal-edit') {
      if (editGoal) {
        const v = (f) => el.querySelector(`[data-g=${f}]`).value;
        if (v('title').trim()) g.title = v('title').trim();
        if (v('deadline')) g.deadline = v('deadline');
        g.details = v('details');
        editGoal = null; ctx.refresh(); return D.saveGoals(`plan: edited goal · ${g.title}`);
      }
      editGoal = g.id; ctx.refresh(); return;
    }
    if (a === 'ev-edit') { editEvent = b.dataset.id; ctx.refresh(); return; }
    if (a === 'ev-save') {
      const r = b.closest('[data-ev]'), e = G.events.find((x) => x.id === r.dataset.ev);
      e.title = r.querySelector('[data-e=title]').value.trim() || e.title; e.date = r.querySelector('[data-e=date]').value || e.date;
      editEvent = null; ctx.refresh(); return D.saveGoals(`plan: edited · ${e.title}`);
    }
    if (a === 'recall') {
      const it = RV.items.find((x) => x.id === b.dataset.id);
      busy(b, true);
      try { R = { id: it.id, topic: it.topic, qs: await quiz(it.topic), picks: {} }; ctx.refresh(); }
      catch (e) { toast(e.message, 'err'); busy(b, false); }
      return;
    }
    if (a === 'r-pick') {
      R.picks[b.dataset.q] = +b.dataset.o;
      if (Object.keys(R.picks).length === R.qs.length) {
        const right = R.qs.filter((q, i) => R.picks[i] === q.answer).length, it = RV.items.find((x) => x.id === R.id);
        it.step = right >= Math.ceil(R.qs.length * 0.66) ? Math.min(D.INTERVALS.length - 1, (it.step || 0) + 1) : 0;
        it.due = addDays(t, D.INTERVALS[it.step]); it.last = { date: t, right, total: R.qs.length };
        R.result = right;
        D.saveReviews(`recall: ${it.topic} · ${right}/${R.qs.length} · next ${it.due}`);
      }
      ctx.refresh(); return;
    }
    if (a === 'r-close') { R = null; ctx.refresh(); return; }
    if (a === 'r-drop') { RV.items = RV.items.filter((x) => x.id !== b.dataset.id); ctx.refresh(); return D.saveReviews('recall: removed a topic'); }
    if (a === 'new') { W = { step: 1, title: '', deadline: addDays(t, 30), details: '', extra: [], answers: {} }; ctx.refresh(); }
    else if (a === 'select') { sel = b.dataset.goal; ctx.refresh(); }
    else if (a === 'start') ctx.go('focus', { goalId: go.id, taskId: k.id });
    else if (a === 'task-done') {
      k.done = !k.done; k.doneAt = k.done ? t : undefined;
      ctx.refresh();
      await D.saveGoals(`plan: ${k.done ? 'done' : 'undo'} · ${k.title}`);
    } else if (a === 'replan') {
      const n = replan(g); ctx.refresh();
      toast(`Moved ${n} missed task${n === 1 ? '' : 's'} into the next days`, 'ok');
      await D.saveGoals(`plan: re-planned ${n} missed tasks · ${g.title}`);
    } else if (a === 'extend') {
      busy(b, true);
      try {
        const from = addDays(g.plannedUntil, 1) > t ? addDays(g.plannedUntil, 1) : t;
        const done = g.tasks.filter((x) => x.done).slice(-12).map((x) => x.title).join('; ');
        const p = await planChunk(g, from, `Already planned/covered so far: ${g.weeks.map((w) => w.focus).join(' | ')}. Recently finished: ${done || 'nothing yet'}. Continue from there.`);
        g.tasks.push(...p.tasks); g.weeks.push(...p.weeks.map((w, i) => ({ ...w, label: `Week ${g.weeks.length + i + 1}` }))); g.plannedUntil = p.until;
        await D.saveGoals(`plan: extended ${g.title} to ${p.until}`);
        ctx.refresh();
      } catch (e) { toast(e.message, 'err'); busy(b, false); }
    } else if (a === 'delete') {
      if (!confirm(`Delete the goal "${g.title}" and its plan? (It stays in your GitHub history.)`)) return;
      G.goals = G.goals.filter((x) => x.id !== g.id); sel = null; ctx.refresh();
      await D.saveGoals(`plan: removed goal ${g.title}`);
    } else if (a === 'add-event') {
      const title = $('#ev-t', el).value.trim(), date = $('#ev-d', el).value;
      if (!title || !date) return toast('Add a name and a date');
      G.events.push({ id: uid(), title, date }); ctx.refresh();
      await D.saveGoals(`plan: + ${title} on ${date}`);
    } else if (a === 'del-event') {
      G.events = G.events.filter((e) => e.id !== b.dataset.id); editEvent = null; ctx.refresh();
      await D.saveGoals('plan: removed an event');
    }
  });
}

function goalDetail(g, t) {
  const wk = g.weeks[clamp(Math.floor(daysBetween(g.created, t) / 7), 0, g.weeks.length - 1)];
  const todays = g.tasks.filter((k) => k.date === t);
  const missed = g.tasks.filter((k) => k.date < t && !k.done).length;
  const upcoming = g.tasks.filter((k) => k.date > t && k.date <= addDays(t, 7));
  const byDay = {};
  upcoming.forEach((k) => (byDay[k.date] ??= []).push(k));
  return `
  <section class="card">
    <div class="card-h"><span class="label">${Math.round(goalProgress(g) * 100)}% done</span>${editBtn(editGoal === g.id, 'goal-edit', 'Edit goal')}</div>
    ${editGoal === g.id ? `
      <label class="field"><span class="label">Aim</span><input data-g="title" value="${esc(g.title)}"></label>
      <label class="field"><span class="label">Deadline</span><input data-g="deadline" type="date" value="${g.deadline}" style="max-width:200px"></label>
      <label class="field"><span class="label">Details</span><textarea data-g="details" rows="3">${esc(g.details)}</textarea></label>` : ''}
    <div class="ladder">
      <div><span class="label">Aim</span><div><b>${esc(g.title)}</b> <span class="muted">by ${fmt(g.deadline, { day: 'numeric', month: 'long' })}</span>${g.summary ? `<div class="small muted" style="margin-top:4px">${esc(g.summary)}</div>` : ''}</div></div>
      ${wk ? `<div><span class="label">This week</span><div>${esc(wk.focus)}</div></div>` : ''}
      <div><span class="label">Today</span><div>${todays.length ? todays.map((k) => esc(k.title)).join(' · ') : '<span class="muted">Free day</span>'}</div></div>
    </div>
    ${g.prerequisites?.length ? `<div class="row wrap" style="margin:10px 0 4px"><span class="label">Prerequisites</span>${g.prerequisites.map((p) => `<span class="chip">${esc(p)}</span>`).join('')}</div>` : ''}
    ${g.tasks.filter((k) => k.date < t && !k.done).length ? `<div class="label day-h" style="margin-top:18px">Missed</div>${g.tasks.filter((k) => k.date < t && !k.done).map((k) => taskRow(k, g)).join('')}` : ''}
    ${Object.keys(byDay).length ? '<div class="label day-h" style="margin-top:18px">Next 7 days</div>' : ''}
    ${Object.entries(byDay).map(([d, ks]) => `<div class="mini day-h">${fmt(d, { weekday: 'long', day: 'numeric', month: 'short' })}</div>${ks.map((k) => taskRow(k, g)).join('')}`).join('')}
    <div class="row wrap" style="margin-top:18px">
      <button class="btn sm" data-action="task-add">+ Add task</button>
      ${missed ? `<button class="btn sm" data-action="replan">Re-plan ${missed} missed</button>` : ''}
      ${g.plannedUntil < g.deadline ? `<button class="btn sm" data-action="extend">Plan next weeks with AI</button>` : ''}
      <span class="grow"></span>
      <button class="ghost sm" data-action="delete">Delete goal</button>
    </div>
  </section>`;
}

// Move missed tasks onto the lightest days in the coming week (no AI needed, always works).
function replan(g) {
  const t = today();
  const end = g.deadline < t ? addDays(t, 6) : minISO(g.deadline, addDays(t, 6));
  const days = [];
  for (let d = t; d <= end; d = addDays(d, 1)) days.push(d);
  const load = (d) => g.tasks.filter((k) => k.date === d && !k.done).reduce((a, k) => a + k.minutes, 0);
  const missed = g.tasks.filter((k) => k.date < t && !k.done).sort((a, b) => (a.date < b.date ? -1 : 1));
  missed.forEach((k) => { k.date = days.reduce((best, d) => (load(d) < load(best) ? d : best), days[0]); k.moved = (k.moved || 0) + 1; });
  return missed.length;
}

async function planChunk(g, from, context = '') {
  const until = minISO(g.deadline, addDays(from, 34));
  const qa = g.answers.map((x) => `Q: ${x.q}\nA: ${x.a || '(skipped)'}`).join('\n');
  const r = await AI.chat([
    { role: 'system', content: 'You are an expert study planner and learning coach. You build realistic, specific plans for a student. Reply with JSON only — no prose.' },
    { role: 'user', content:
`Today is ${today()}. Plan from ${from} to ${until} (inclusive). Final deadline: ${g.deadline}.
GOAL: ${g.title}
DETAILS / SYLLABUS: ${g.details || '(none given)'}
STUDENT'S ANSWERS:
${qa}
${context}

Rules:
- Respect their free time and daily hours. Never overload a day.
- Fix missing prerequisites first.
- Every task is concrete with an output, e.g. "Watch lecture 3 on TCP handshake + write a 5-line summary", not "Study networking".
- Tasks are 25–120 minutes; 1–3 tasks per day; leave ~1 lighter catch-up day per week.
- Mix learning, practice and self-testing. If the deadline is inside this window, the last days are revision + a mock test.
- For each task give 1–2 short web search phrases to find good free videos/articles. Search phrases only, never URLs.

Return JSON:
{"summary":"2 sentences on the strategy","prerequisites":["..."],"weeks":[{"label":"Week 1","focus":"..."}],"tasks":[{"date":"YYYY-MM-DD","title":"...","minutes":45,"topic":"2-5 word topic","queries":["..."]}]}` },
  ], { json: true, maxTokens: 8000, temperature: 0.4 });
  const tasks = (r.tasks || [])
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k.date) && k.date >= from && k.date <= until)
    .map((k) => ({ id: uid(), date: k.date, title: String(k.title || 'Study'), minutes: clamp(Math.round(+k.minutes || 45), 15, 180), topic: String(k.topic || ''), queries: (k.queries || []).slice(0, 3).map(String), done: false }));
  if (!tasks.length) throw new Error('The AI returned an empty plan — try again, or try another provider.');
  return { summary: String(r.summary || ''), prerequisites: (r.prerequisites || []).map(String), weeks: (r.weeks || []).map((w) => ({ label: String(w.label || ''), focus: String(w.focus || '') })), tasks, until };
}

function wizard(el, ctx, G) {
  const t = today();
  const qs = [...BASE_Q, ...W.extra];
  const steps = `<div class="steps">${[1, 2, 3].map((i) => `<i class="${i <= W.step ? 'on' : ''}"></i>`).join('')}</div>`;
  let body = '';
  if (W.step === 1) body = `
    <label class="field"><span class="label">What do you want to achieve?</span><input data-w="title" value="${esc(W.title)}" placeholder="Finish the Computer Networks course"></label>
    <label class="field"><span class="label">By when?</span><input type="date" data-w="deadline" value="${W.deadline}" min="${addDays(t, 1)}" style="max-width:200px"></label>
    <label class="field"><span class="label">Details · subjects · syllabus</span><textarea data-w="details" rows="5" placeholder="Paste the syllabus, list the chapters, or describe it in your own words.">${esc(W.details)}</textarea></label>
    <div class="actions"><button class="ghost" data-action="w-cancel">Cancel</button><button class="btn primary" data-action="w-next">Next — the AI asks you a few things</button></div>`;
  else if (W.step === 2) body = `
    <p class="muted small" style="margin-top:0">Honest answers make a plan you'll actually follow. Skip any you're unsure about.</p>
    ${qs.map((q, i) => `<div class="qa"><div class="q">${esc(q)}</div><textarea rows="2" data-q="${i}">${esc(W.answers[i])}</textarea></div>`).join('')}
    <div class="actions"><button class="ghost" data-action="w-back">Back</button><button class="btn" data-action="w-manual">I'll add tasks myself</button><button class="btn primary" data-action="w-build">Build my plan with AI</button></div>`;
  else {
    const p = W.plan;
    const days = new Set(p.tasks.map((k) => k.date)).size, mins = p.tasks.reduce((a, k) => a + k.minutes, 0);
    body = `
    <p>${esc(p.summary)}</p>
    <div class="grid3" style="margin:18px 0">
      <div><div class="label">Tasks</div><div class="num" style="font-size:40px">${p.tasks.length}</div></div>
      <div><div class="label">Study days</div><div class="num" style="font-size:40px">${days}</div></div>
      <div><div class="label">Hours</div><div class="num" style="font-size:40px">${Math.round(mins / 60)}</div></div>
    </div>
    ${p.prerequisites.length ? `<div class="row wrap" style="margin-bottom:14px"><span class="label">Prerequisites</span>${p.prerequisites.map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</div>` : ''}
    <div class="ladder">${p.weeks.map((w) => `<div><span class="label">${esc(w.label)}</span><div>${esc(w.focus)}</div></div>`).join('')}</div>
    <div class="label day-h">First days</div>
    ${p.tasks.slice(0, 6).map((k) => `<div class="task"><div class="grow"><div class="task-title">${esc(k.title)}</div><div class="mini">${fmt(k.date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${k.minutes} min</div></div></div>`).join('')}
    ${p.until < W.deadline ? `<p class="mini">Planned in detail until ${fmt(p.until)}. You can extend it later in one click — plans work better when they adapt to how the first weeks go.</p>` : ''}
    <div class="actions"><button class="ghost" data-action="w-back">Change answers</button><button class="btn" data-action="w-build">Regenerate</button><button class="btn primary" data-action="w-save">Looks good — save</button></div>`;
  }
  el.innerHTML = `
  <div class="head"><div><div class="label">New goal</div><h1 class="big md">${W.step === 1 ? 'Name the aim' : W.step === 2 ? 'A few questions' : 'Your plan'}</h1>${steps}</div></div>
  <section class="card" style="max-width:760px">${body}</section>`;

  el.addEventListener('input', (ev) => {
    const x = ev.target;
    if (x.dataset.w) W[x.dataset.w] = x.value;
    if (x.dataset.q !== undefined) W.answers[x.dataset.q] = x.value;
  });
  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-action]'); if (!b) return;
    const a = b.dataset.action;
    if (a === 'w-cancel') { W = null; ctx.refresh(); }
    else if (a === 'w-back') { W.step--; ctx.refresh(); }
    else if (a === 'w-next') {
      if (!W.title.trim() || !W.deadline) return toast('Give the goal a name and a deadline');
      busy(b, true);
      try {
        const r = await AI.chat([
          { role: 'system', content: 'You are a precise study planner. Reply with JSON only.' },
          { role: 'user', content: `Goal: ${W.title}\nDeadline: ${W.deadline} (today is ${t})\nDetails: ${W.details || '(none)'}\nThe student will already answer these:\n- ${BASE_Q.join('\n- ')}\nAsk up to 4 EXTRA short, specific questions that would really change the plan (e.g. about particular subtopics, exam format, past exposure, tools they have). Don't repeat the ones above.\nJSON: {"questions":["..."]}` },
        ], { json: true, maxTokens: 600 });
        W.extra = (r.questions || []).slice(0, 4).map(String);
      } catch (e) { W.extra = []; toast(e.message, 'err'); }
      W.step = 2; ctx.refresh();
    } else if (a === 'w-build') {
      busy(b, true);
      W.goal = { id: uid(), title: W.title.trim(), deadline: W.deadline, details: W.details, created: t, answers: qs.map((q, i) => ({ q, a: W.answers[i] || '' })) };
      try { W.plan = await planChunk(W.goal, t); W.step = 3; ctx.refresh(); }
      catch (e) { toast(e.message, 'err'); busy(b, false); }
    } else if (a === 'w-manual') {
      const g = { id: uid(), title: W.title.trim(), deadline: W.deadline, details: W.details, created: t, answers: qs.map((q, i) => ({ q, a: W.answers[i] || '' })), summary: '', prerequisites: [], weeks: [], tasks: [], plannedUntil: W.deadline };
      G.goals.push(g); sel = g.id; W = null; ctx.refresh();
      await D.saveGoals(`goal: ${g.title}`);
      toast('Goal created · use “+ Add task” to fill in your plan', 'ok');
    } else if (a === 'w-save') {
      const g = { ...W.goal, ...W.plan, plannedUntil: W.plan.until };
      delete g.until;
      G.goals.push(g); sel = g.id; W = null; ctx.refresh();
      const ok = await D.saveGoals(`goal: ${g.title} · ${g.tasks.length} tasks until ${g.plannedUntil}`);
      toast(ok ? 'Plan saved to GitHub' : 'Plan saved on this device', 'ok');
    }
  });
}

export async function quiz(topic) {
  const r = await AI.chat([{ role: 'system', content: 'You write short, fair recall quizzes. JSON only.' }, { role: 'user', content: `The student studied "${topic}" some days ago. Write 3 multiple-choice questions that test whether they still remember and understand the core ideas (not trivia). Vary which option is correct. JSON: {"questions":[{"q":"...","options":["...","...","...","..."],"answer":0,"why":"one-line explanation"}]}` }], { json: true, maxTokens: 900, temperature: 0.5 });
  const qs = (r.questions || []).slice(0, 3).filter((q) => Array.isArray(q.options)).map((q) => ({ ...q, answer: +q.answer }));
  if (!qs.length) throw new Error('No quiz came back — try again');
  return qs;
}

function recallCard(due) {
  if (R) {
    const done = Object.keys(R.picks).length === R.qs.length;
    return `<section class="card">
      <div class="card-h"><span class="label">Recall · ${esc(R.topic)}</span>${done ? `<span class="label accent">${R.result} / ${R.qs.length}</span>` : ''}</div>
      ${R.qs.map((q, i) => `<div class="quiz-q">${i + 1}. ${esc(q.q)}</div>${q.options.map((o, j) => {
        const p = R.picks[i];
        const cls = p === undefined ? '' : j === q.answer ? 'right' : j === p ? 'wrong' : '';
        return `<button class="opt ${cls}" data-action="r-pick" data-q="${i}" data-o="${j}" ${p !== undefined ? 'disabled' : ''}>${esc(o)}</button>`;
      }).join('')}${R.picks[i] !== undefined && q.why ? `<div class="why">${esc(q.why)}</div>` : ''}`).join('')}
      ${done ? `<p class="small muted">${R.result >= 2 ? 'Remembered. It comes back later, at a longer gap.' : 'Forgotten a bit, and that\'s normal. It comes back tomorrow.'}</p><button class="btn sm" data-action="r-close">Done</button>` : ''}
    </section>`;
  }
  return `<section class="card">
    <div class="card-h"><span class="label">Recall today · ${due.length}</span><span class="mini">2 min each · beats re-reading</span></div>
    ${due.map((x) => `<div class="review"><span class="lvl">${D.INTERVALS.map((_, i) => `<i class="${i < (x.step || 0) ? 'on' : ''}"></i>`).join('')}</span><span class="grow">${esc(x.topic)}</span><button class="icon-btn" data-action="r-drop" data-id="${x.id}" title="Stop reviewing" aria-label="Stop reviewing">×</button><button class="btn sm" data-action="recall" data-id="${x.id}">Recall</button></div>`).join('')}
  </section>`;
}
