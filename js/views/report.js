// REPORTS — a clean weekly / monthly report you can show your parents, export as PDF, and save to GitHub.
import { esc, today, addDays, fmt, iso, mean, toast, bindTips, hideTip, busy } from '../util.js';
import * as D from '../data.js';
import * as AI from '../ai.js';
import { lineChart, barChart } from './insights.js';

let period = 'month';
let personal = true;
const summaries = {};
export const unmount = hideTip;

function range(p) {
  const t = today(), now = new Date();
  const dow = (now.getDay() + 6) % 7; // Monday = 0
  if (p === 'week') return { from: addDays(t, -dow), to: addDays(t, 6 - dow), key: `week-${addDays(t, -dow)}`, title: 'Weekly report' };
  if (p === 'lastweek') return { from: addDays(t, -dow - 7), to: addDays(t, -dow - 1), key: `week-${addDays(t, -dow - 7)}`, title: 'Weekly report' };
  const m = p === 'month' ? 0 : -1;
  const a = new Date(now.getFullYear(), now.getMonth() + m, 1), b = new Date(now.getFullYear(), now.getMonth() + m + 1, 0);
  return { from: iso(a), to: iso(b), key: `month-${iso(a).slice(0, 7)}`, title: 'Monthly report' };
}

export async function render(el, ctx) {
  const [s, days, G, lg] = await Promise.all([D.settings(), D.months(3), D.goals(), D.logs()]);
  const r = range(period), t = today();
  const list = [];
  for (let d = r.from; d <= r.to && d <= t; d = addDays(d, 1)) list.push(d);
  const logged = list.filter((d) => D.logged(days[d]));
  const scores = logged.map((d) => D.score(days[d], s).total);
  const sessions = logged.flatMap((d) => days[d].sessions);
  const focusMin = sessions.reduce((a, x) => a + (x.actualMin || 0), 0);
  const tasks = G.goals.flatMap((g) => g.tasks.map((k) => ({ ...k, g: g.title })));
  const doneTasks = tasks.filter((k) => k.done && (k.doneAt || k.date) >= r.from && (k.doneAt || k.date) <= r.to);
  const plannedTasks = tasks.filter((k) => k.date >= r.from && k.date <= r.to && k.date <= t);
  const best = logged.length ? logged.reduce((a, d) => (D.score(days[d], s).total > D.score(days[a], s).total ? d : a)) : null;
  const habits = s.habits.map((h) => ({ name: h.name, pct: logged.length ? Math.round((logged.filter((d) => days[d].entry.checks?.[h.id]?.done).length / logged.length) * 100) : 0 })).sort((a, b) => b.pct - a.pct);
  const metrics = Object.entries(lg.series).map(([k, arr]) => {
    const v = arr.filter((x) => x.date >= r.from && x.date <= r.to).sort((a, b) => (a.date < b.date ? -1 : 1));
    return v.length ? { k, first: v[0].value, last: v.at(-1).value, n: v.length } : null;
  }).filter(Boolean);
  const wins = logged.filter((d) => days[d].entry.win).map((d) => [d, days[d].entry.win]);
  const lessons = logged.filter((d) => days[d].entry.lesson).map((d) => [d, days[d].entry.lesson]);
  const avgScore = Math.round(mean(scores));
  const avgFocus = Math.round(mean(sessions.map((x) => x.focus || 0)));
  const stats = {
    period: `${r.from} to ${r.to}`, daysLogged: logged.length, daysInPeriod: list.length, avgScore, bestDay: best && `${best} (${D.score(days[best], s).total})`,
    focusHours: +(focusMin / 60).toFixed(1), sessions: sessions.length, avgFocusScore: avgFocus,
    tasksDone: doneTasks.length, tasksPlanned: plannedTasks.length, habits, metrics, goals: G.goals.map((g) => g.title),
    wins: personal ? wins.map((w) => w[1]).slice(0, 8) : [],
  };

  el.innerHTML = `
  <div class="head no-print">
    <div><div class="label">Reports</div><h1 class="big md">Show your work</h1></div>
    <div class="row wrap">
      <div class="seg">${[['week', 'This week'], ['lastweek', 'Last week'], ['month', 'This month'], ['lastmonth', 'Last month']].map(([k, l]) => `<button class="${period === k ? 'on' : ''}" data-p="${k}">${l}</button>`).join('')}</div>
    </div>
  </div>
  <div class="row wrap no-print" style="margin-bottom:16px">
    <input id="rname" value="${esc(s.name)}" placeholder="Your name on the report" style="width:200px">
    <label class="chip" style="cursor:pointer"><input type="checkbox" id="personal" ${personal ? 'checked' : ''} style="width:auto;margin:0"> Include wins &amp; lessons</label>
    <span class="grow"></span>
    <button class="btn" data-action="ai">${summaries[r.key] ? 'Rewrite summary ✦' : 'Write summary with AI ✦'}</button>
    <button class="btn" data-action="save">Save to GitHub</button>
    <button class="btn primary" data-action="pdf">Export PDF</button>
  </div>

  <article class="report">
    <div class="row"><span class="label grow">${r.title}${s.name ? ' · ' + esc(s.name) : ''}</span><span class="brand" style="font-size:18px"><span class="brand-dot"></span>dot</span></div>
    <h2>${period.includes('week') ? `${fmt(r.from)} – ${fmt(r.to)}` : fmt(r.from, { month: 'long', year: 'numeric' })}</h2>
    ${summaries[r.key] ? `<p style="font-size:16px;line-height:1.6;margin-top:18px">${esc(summaries[r.key])}</p>` : ''}
    <div class="kpis">
      <div><span class="label">Avg day score</span><span class="num">${avgScore || '—'}</span></div>
      <div><span class="label">Days logged</span><span class="num">${logged.length}<span class="muted" style="font-size:20px">/${list.length}</span></span></div>
      <div><span class="label">Focus hours</span><span class="num">${(focusMin / 60).toFixed(1)}</span></div>
      <div><span class="label">Plan tasks done</span><span class="num">${doneTasks.length}<span class="muted" style="font-size:20px">/${plannedTasks.length}</span></span></div>
    </div>

    <h3 class="label">Day score</h3>
    ${lineChart(list.map((d) => { const v = D.logged(days[d]) ? D.score(days[d], s).total : null; return { v, tip: `${fmt(d)} · ${v ?? '—'}` }; }), { h: 130 })}

    <h3 class="label">Study time per day</h3>
    ${barChart(list.map((d) => ({ v: D.focusMin(days[d]), tip: `${fmt(d)} · ${D.focusMin(days[d])} min` })), { h: 90 })}
    <p class="mini">${sessions.length} focus sessions · average focus score ${avgFocus || '—'} / 100${best ? ` · best day ${fmt(best, { weekday: 'long', day: 'numeric', month: 'short' })}` : ''}</p>

    <h3 class="label">Habits · how often</h3>
    ${habits.map((h) => `<div class="hbar"><span>${esc(h.name)}</span><span class="track"><i style="width:${h.pct}%"></i></span><span class="v">${h.pct}%</span></div>`).join('')}

    ${G.goals.length ? `<h3 class="label">Goals</h3>${G.goals.map((g) => {
      const tot = g.tasks.length, dn = g.tasks.filter((k) => k.done).length;
      return `<div class="hbar"><span>${esc(g.title)}</span><span class="track"><i style="width:${tot ? Math.round((dn / tot) * 100) : 0}%"></i></span><span class="v">${dn}/${tot}</span></div>`;
    }).join('')}` : ''}

    ${metrics.length ? `<h3 class="label">Numbers</h3>${metrics.map((m) => `<div class="hbar"><span>${esc(m.k)}</span><span class="small muted">${m.n > 1 ? `${m.first} → <b style="color:var(--fg)">${m.last}</b>` : `<b style="color:var(--fg)">${m.last}</b>`}</span><span class="v">${m.n > 1 ? (m.last - m.first >= 0 ? '+' : '') + +(m.last - m.first).toFixed(2) : ''}</span></div>`).join('')}` : ''}

    ${personal && wins.length ? `<h3 class="label">Wins</h3>${wins.slice(0, 8).map(([d, w]) => `<div class="quote">${esc(w)} <span class="mini">· ${fmt(d)}</span></div>`).join('')}` : ''}
    ${personal && lessons.length ? `<h3 class="label">Lessons learned</h3>${lessons.slice(0, 6).map(([d, w]) => `<div class="quote">${esc(w)} <span class="mini">· ${fmt(d)}</span></div>`).join('')}` : ''}
    <p class="mini" style="margin-top:32px">Generated ${fmt(t, { day: 'numeric', month: 'long', year: 'numeric' })} from daily entries committed to GitHub — every day here is a real, timestamped commit.</p>
  </article>`;
  bindTips(el);

  el.addEventListener('change', async (e) => {
    if (e.target.id === 'personal') { personal = e.target.checked; ctx.refresh(); }
    if (e.target.id === 'rname') { s.name = e.target.value.trim(); ctx.refresh(); await D.saveSettings('settings: name'); }
  });
  el.addEventListener('click', async (ev) => {
    const p = ev.target.closest('[data-p]'); if (p) { period = p.dataset.p; ctx.refresh(); return; }
    const b = ev.target.closest('[data-action]'); if (!b) return;
    if (b.dataset.action === 'pdf') window.print();
    else if (b.dataset.action === 'ai') {
      busy(b, true);
      try {
        summaries[r.key] = await AI.chat([
          { role: 'system', content: 'You write short, honest progress summaries for a student to share with their parents. Warm, specific, never exaggerated. No headings, no lists, plain prose.' },
          { role: 'user', content: `Write a ~90-word summary of this ${r.title.toLowerCase()}. Mention 2 real strengths backed by numbers and 1 thing to improve, framed constructively. Write in first person as the student. Data: ${JSON.stringify(stats)}` },
        ], { maxTokens: 400, temperature: 0.6 });
        ctx.refresh();
      } catch (e) { toast(e.message, 'err'); busy(b, false); }
    } else if (b.dataset.action === 'save') {
      busy(b, true);
      const rep = await D.report(r.key);
      Object.assign(rep, { ...stats, title: r.title, summary: summaries[r.key] || '', savedAt: new Date().toISOString() });
      const ok = await D.saveReport(r.key, `report: ${r.key}`);
      busy(b, false);
      toast(ok ? `Saved reports/${r.key}.json to GitHub` : 'Saved on this device', 'ok');
    }
  });
}
