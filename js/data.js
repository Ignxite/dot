// What lives in your private repo:
//   data/settings.json       habits, targets
//   data/days/YYYY-MM.json   diary entries + focus sessions, one file per month
//   data/goals.json          goals, AI study plans, upcoming dates
//   data/logs.json           numbers you track (test scores, push-ups…)
//   data/learning.json       what you explored in the break room (the AI's memory)
//   reports/*.json           saved weekly / monthly reports
import { load, save, touch } from './store.js';
import { iso } from './util.js';

export const DEFAULT_SETTINGS = {
  name: '',
  studyTargetMin: 120,
  focusMin: 45,
  breakMin: 10,
  longBreakMin: 20,
  cats: ['Body', 'Mind', 'Work', 'Life'],
  habits: [
    { id: 'wake', name: 'Up before 7', weight: 10, cat: 'Body' },
    { id: 'move', name: 'Exercise · 30 min', weight: 15, cat: 'Body' },
    { id: 'deep', name: 'Deep study · 2 h', weight: 25, cat: 'Mind' },
    { id: 'read', name: 'Read 10 pages', weight: 10, cat: 'Mind' },
    { id: 'build', name: 'Built or coded something', weight: 15, cat: 'Work' },
    { id: 'phone', name: 'No phone after 11 pm', weight: 10, cat: 'Life' },
    { id: 'water', name: '2 L water', weight: 5, cat: 'Body' },
    { id: 'people', name: 'Real talk with family / a friend', weight: 10, cat: 'Life' },
  ],
};

export async function settings() {
  const s = await load('data/settings.json', DEFAULT_SETTINGS);
  for (const k in DEFAULT_SETTINGS) if (s[k] === undefined) s[k] = structuredClone(DEFAULT_SETTINGS[k]);
  return s;
}
export const saveSettings = (msg = 'settings: update') => save('data/settings.json', msg);

export const monthPath = (d) => `data/days/${d.slice(0, 7)}.json`;
export const month = (d) => load(monthPath(d), { days: {} });
export async function day(d) {
  const m = await month(d);
  const x = (m.days[d] ??= {});
  x.entry ??= {}; x.entry.checks ??= {}; x.sessions ??= [];
  return x;
}
export const touchDay = (d) => touch(monthPath(d));
export const saveDay = (d, msg) => save(monthPath(d), msg);

// All days from the last n months, merged into one { 'YYYY-MM-DD': day } map.
export async function months(n = 12) {
  const now = new Date(), keys = [];
  for (let i = n - 1; i >= 0; i--) keys.push(iso(new Date(now.getFullYear(), now.getMonth() - i, 15)));
  const all = await Promise.all(keys.map((k) => month(k)));
  return Object.assign({}, ...all.map((m) => m.days));
}

export const goals = () => load('data/goals.json', { goals: [], events: [] });
export const saveGoals = (msg) => save('data/goals.json', msg);
export const logs = () => load('data/logs.json', { series: {} });
export const saveLogs = (msg) => save('data/logs.json', msg);
export const learning = () => load('data/learning.json', { threads: {} });
export const saveLearning = (msg) => save('data/learning.json', msg);
// Spaced recall: topics come back after 1, 3, 7, 16, 35 days — the forgetting curve, beaten.
export const INTERVALS = [1, 3, 7, 16, 35];
export const reviews = () => load('data/reviews.json', { items: [] });
export const saveReviews = (msg) => save('data/reviews.json', msg);
export const report = (key) => load(`reports/${key}.json`, {});
export const saveReport = (key, msg) => save(`reports/${key}.json`, msg);

export const logged = (dy) => !!(dy && (dy.entry?.savedAt || dy.sessions?.length));
export const focusMin = (dy) => (dy?.sessions || []).reduce((a, x) => a + (x.actualMin || 0), 0);

// Score out of 100 = 70 habits (weighted) + 20 focus time vs target + 10 mood & energy.
export function score(dy, s) {
  const e = dy?.entry || {};
  const tw = s.habits.reduce((a, h) => a + (+h.weight || 0), 0);
  const dw = s.habits.reduce((a, h) => a + (e.checks?.[h.id]?.done ? +h.weight || 0 : 0), 0);
  const habit = tw ? dw / tw : 0;
  const fm = focusMin(dy);
  const focus = Math.min(1, fm / (s.studyTargetMin || 120));
  const feel = ((e.mood || 0) + (e.energy || 0)) / 10;
  return { total: Math.round(70 * habit + 20 * focus + 10 * feel), habit, focus, feel, focusMin: fm };
}
