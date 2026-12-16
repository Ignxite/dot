// INSIGHTS — your year in dots, trends, habit streaks and the numbers you track.
import { $, esc, today, addDays, fmt, iso, mean, toast, bindTips, hideTip, editBtn } from '../util.js';
let editLogs = false;
import * as D from '../data.js';

export const unmount = hideTip;

// Single-series line with recessive dotted grid and per-point hover targets.
export function lineChart(points, { h = 150, max = 100 } = {}) {
  const W = 640, P = 10, n = points.length;
  const x = (i) => P + (i * (W - 2 * P)) / Math.max(1, n - 1), y = (v) => h - P - (v / max) * (h - 2 * P);
  const pts = points.map((p, i) => ({ ...p, X: x(i), Y: p.v == null ? null : y(p.v) })).filter((p) => p.Y != null);
  const grid = [0.25, 0.5, 0.75].map((f) => `<line class="grid" x1="${P}" x2="${W - P}" y1="${y(max * f)}" y2="${y(max * f)}"/>`).join('');
  if (!pts.length) return `<svg class="chart" viewBox="0 0 ${W} ${h}">${grid}<text class="axis" x="${W / 2}" y="${h / 2}" text-anchor="middle">No data yet</text></svg>`;
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p.X.toFixed(1)},${p.Y.toFixed(1)}`).join('');
  const area = `${d}L${pts.at(-1).X},${h - P}L${pts[0].X},${h - P}Z`;
  const hits = pts.map((p) => `<rect class="hit" x="${p.X - 10}" y="0" width="20" height="${h}" data-tip="${esc(p.tip)}"/><circle class="pt hl" cx="${p.X}" cy="${p.Y}" r="5"/>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${h}">${grid}<path class="area" d="${area}"/><path class="ln" d="${d}"/>${pts.length < 2 ? `<circle class="pt" cx="${pts[0].X}" cy="${pts[0].Y}" r="5"/>` : ''}${hits}</svg>`;
}

export function barChart(points, { h = 110 } = {}) {
  const W = 640, P = 4, n = points.length, max = Math.max(1, ...points.map((p) => p.v));
  const bw = (W - 2 * P) / n;
  return `<svg class="chart" viewBox="0 0 ${W} ${h}"><line class="grid" x1="0" x2="${W}" y1="${h - 1}" y2="${h - 1}"/>${points.map((p, i) => {
    const bh = p.v ? Math.max(3, (p.v / max) * (h - 12)) : 0;
    const bx = P + i * bw + 2;
    return `<rect class="hit" x="${bx - 1}" y="0" width="${bw}" height="${h}" data-tip="${esc(p.tip)}"/>${bh ? `<rect class="bar-r" x="${bx}" y="${h - bh}" width="${Math.max(2, bw - 4)}" height="${bh}" rx="${Math.min(3, (bw - 4) / 2)}" pointer-events="none"/>` : ''}`;
  }).join('')}</svg>`;
}

const spark = (vals) => {
  if (vals.length < 2) return '<span class="mini">—</span>';
  const W = 120, H = 32, mn = Math.min(...vals), mx = Math.max(...vals), r = mx - mn || 1;
  const d = vals.map((v, i) => `${i ? 'L' : 'M'}${((i / (vals.length - 1)) * (W - 4) + 2).toFixed(1)},${(H - 3 - ((v - mn) / r) * (H - 6)).toFixed(1)}`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" style="width:120px"><path class="ln" d="${d}"/></svg>`;
};

export async function render(el, ctx) {
  const [s, days, lg] = await Promise.all([D.settings(), D.months(13), D.logs()]);
  const t = today();
  const has = (d) => D.logged(days[d]);
  const sc = (d) => (has(d) ? D.score(days[d], s).total : null);
  const now = new Date();
  const mk = t.slice(0, 7), pk = iso(new Date(now.getFullYear(), now.getMonth() - 1, 15)).slice(0, 7);
  const inMonth = (k) => Object.keys(days).filter((d) => d.startsWith(k) && has(d));
  const avgOf = (k) => Math.round(mean(inMonth(k).map(sc)));
  const thisAvg = avgOf(mk), prevAvg = avgOf(pk);
  const focusH = inMonth(mk).reduce((a, d) => a + D.focusMin(days[d]), 0) / 60;
  let streak = 0; for (let d = has(t) ? t : addDays(t, -1); has(d); d = addDays(d, -1)) streak++;
  const sessions = inMonth(mk).flatMap((d) => days[d].sessions);
  const avgFocus = Math.round(mean(sessions.map((x) => x.focus || 0)));

  // Year grid: 53 weeks, Sunday-first like GitHub
  const start = addDays(t, -(52 * 7) - now.getDay());
  let cells = '';
  for (let d = start; d <= t; d = addDays(d, 1)) {
    const v = sc(d);
    cells += `<i class="${v != null ? 'l' : ''} ${d === t ? 'today' : ''}" style="${v != null ? `opacity:${(0.25 + 0.75 * v / 100).toFixed(2)}` : ''}" data-tip="${fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })} · ${v != null ? 'score ' + v : 'no entry'}"></i>`;
  }

  const last30 = Array.from({ length: 30 }, (_, i) => addDays(t, i - 29));
  const habitStats = s.habits.map((h) => {
    const done = (d) => !!days[d]?.entry?.checks?.[h.id]?.done;
    const loggedM = inMonth(mk);
    let hs = 0; for (let d = done(t) ? t : addDays(t, -1); done(d); d = addDays(d, -1)) hs++;
    const row = last30.slice(-21).map((d) => `<i class="${done(d) ? 'on' : has(d) ? 'miss' : ''}" data-tip="${fmt(d)} · ${done(d) ? 'done' : has(d) ? 'missed' : 'no entry'}"></i>`).join('');
    return { h, row, pct: loggedM.length ? Math.round((loggedM.filter(done).length / loggedM.length) * 100) : 0, hs };
  });
  const moodAvg = mean(inMonth(mk).map((d) => days[d].entry.mood).filter(Boolean));
  const energyAvg = mean(inMonth(mk).map((d) => days[d].entry.energy).filter(Boolean));
  const wins = Object.keys(days).filter((d) => days[d].entry?.win).sort().reverse().slice(0, 6);
  const delta = thisAvg && prevAvg ? thisAvg - prevAvg : null;

  el.innerHTML = `
  <div class="head"><div><div class="label">Insights</div><h1 class="big">Your year</h1><div class="sub">${Object.keys(days).filter(has).length} days logged in the last 12 months</div></div></div>
  <div class="grid4">
    <div class="card tile"><span class="label">Avg score · ${fmt(t, { month: 'short' })}</span><span class="num">${thisAvg || '—'}</span><div class="delta">${delta == null ? 'vs last month: —' : `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)} vs last month`}</div></div>
    <div class="card tile"><span class="label">Focus hours · month</span><span class="num">${focusH.toFixed(1)}</span><div class="delta">${sessions.length} sessions · avg focus ${avgFocus || '—'}</div></div>
    <div class="card tile"><span class="label">Streak</span><span class="num">${streak}</span><div class="delta">days in a row logged</div></div>
    <div class="card tile"><span class="label">Mood · Energy</span><span class="num">${moodAvg ? moodAvg.toFixed(1) : '—'}<span class="muted">·</span>${energyAvg ? energyAvg.toFixed(1) : '—'}</span><div class="delta">average of 5, this month</div></div>
  </div>
  <div class="spacer"></div>
  <section class="card"><div class="card-h"><span class="label">Last 12 months</span><span class="mini">darker = better day</span></div><div class="year">${cells}</div></section>
  <div class="spacer"></div>
  <div class="grid2">
    <section class="card"><div class="card-h"><span class="label">Day score · 30 days</span><span class="mini">out of 100</span></div>
      ${lineChart(last30.map((d) => ({ v: sc(d), tip: `${fmt(d)} · ${sc(d) ?? '—'}` })))}</section>
    <section class="card"><div class="card-h"><span class="label">Focus minutes · 30 days</span><span class="mini">target ${s.studyTargetMin}/day</span></div>
      ${barChart(last30.map((d) => ({ v: D.focusMin(days[d]), tip: `${fmt(d)} · ${D.focusMin(days[d])} min` })))}</section>
  </div>
  <div class="spacer"></div>
  <div class="grid2">
    <section class="card">
      <div class="hrow" style="border:0;padding-top:0"><span class="label">Habit · last 21 days <a href="#today" class="mini" style="margin-left:6px">edit in Tonight</a></span><span></span><span class="label" style="text-align:right">Month</span><span class="label" style="text-align:right">Streak</span></div>
      ${habitStats.map((x) => `<div class="hrow"><span class="small">${esc(x.h.name)}</span><span class="hdots">${x.row}</span><span class="num">${x.pct}<span class="mini">%</span></span><span class="num">${x.hs}</span></div>`).join('')}
    </section>
    <div class="stack">
      <section class="card">
        <div class="card-h"><span class="label">Tracked numbers</span>${Object.keys(lg.series).length ? editBtn(editLogs) : ''}</div>
        ${editLogs ? Object.entries(lg.series).map(([k, arr]) => `<div class="series" style="grid-template-columns:1fr auto" data-k="${esc(k)}">
            <div><input data-rename value="${esc(k)}" aria-label="Name"><div class="row wrap" style="margin-top:8px">${arr.map((x, i) => `<span class="chip">${x.date.slice(5)} · <b style="color:var(--fg)">${x.value}</b><button class="ghost sm" data-action="del-pt" data-i="${i}" aria-label="Delete entry">×</button></span>`).join('')}</div></div>
            <button class="ghost sm" data-action="del-series">Delete</button></div>`).join('') : Object.entries(lg.series).map(([k, arr]) => {
          const v = [...arr].sort((a, b) => (a.date < b.date ? -1 : 1)).map((x) => x.value);
          const ch = v.length > 1 ? v.at(-1) - v[0] : null;
          return `<div class="series"><div><div>${esc(k)}</div><div class="mini">${v.length} entries${ch != null ? ` · ${ch >= 0 ? '+' : ''}${+ch.toFixed(2)} since first` : ''}</div></div>${spark(v)}<span class="num" style="font-size:24px;text-align:right">${v.at(-1)}</span></div>`;
        }).join('') || '<p class="muted small">Log numbers from Tonight → Quick log (test scores, push-ups, weight…).</p>'}
      </section>
      <section class="card">
        <span class="label">Recent wins</span>
        ${wins.length ? `<ul class="list-plain">${wins.map((d) => `<li><span class="mini">${fmt(d)}</span> · ${esc(days[d].entry.win)}</li>`).join('')}</ul>` : '<p class="muted small">Your wins will collect here.</p>'}
      </section>
    </div>
  </div>`;
  bindTips(el);
  requestAnimationFrame(() => { const y = el.querySelector('.year'); if (y) y.scrollLeft = y.scrollWidth; });
  el.addEventListener('change', (ev) => {
    const r = ev.target.closest('[data-k]'); if (!r || !ev.target.hasAttribute('data-rename')) return;
    const nk = ev.target.value.trim(), ok = r.dataset.k;
    if (nk && nk !== ok && !lg.series[nk]) { lg.series[nk] = lg.series[ok]; delete lg.series[ok]; r.dataset.k = nk; }
  });
  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-action]'); if (!b) return;
    const r = b.closest('[data-k]');
    if (b.dataset.action === 'edit') { if (editLogs) await D.saveLogs('log: edited tracked numbers'); editLogs = !editLogs; ctx.refresh(); }
    else if (b.dataset.action === 'del-pt') { lg.series[r.dataset.k].splice(+b.dataset.i, 1); ctx.refresh(); }
    else if (b.dataset.action === 'del-series') { if (confirm(`Delete "${r.dataset.k}" and all its numbers?`)) { delete lg.series[r.dataset.k]; ctx.refresh(); } }
  });
}
