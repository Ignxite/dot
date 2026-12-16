// Free online AI with automatic fallback: if one provider fails or hits its limit, the next one answers.
import { secrets } from './secrets.js';

export const PROVIDERS = [
  { id: 'gemini', name: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', keyUrl: 'https://aistudio.google.com/apikey', note: 'Most generous free tier' },
  { id: 'groq', name: 'Groq', base: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', keyUrl: 'https://console.groq.com/keys', note: 'Very fast' },
  { id: 'openrouter', name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.3-70b-instruct:free', keyUrl: 'https://openrouter.ai/settings/keys', note: 'Many free models (":free")' },
  { id: 'github', name: 'GitHub Models', base: 'https://models.github.ai/inference', model: 'openai/gpt-4.1-mini', keyUrl: 'https://github.com/settings/personal-access-tokens/new', note: 'Token with "Models: read"' },
];

export const keyOf = (id) => secrets.get(`ai:${id}:key`);
export const modelOf = (id) => secrets.get(`ai:${id}:model`) || PROVIDERS.find((p) => p.id === id).model;
export function order() {
  const saved = (secrets.get('ai:order') || '').split(',').filter((id) => PROVIDERS.some((p) => p.id === id));
  return [...saved, ...PROVIDERS.map((p) => p.id).filter((id) => !saved.includes(id))];
}
export const setOrder = (ids) => secrets.set('ai:order', ids.join(','));
export const ready = () => order().some((id) => keyOf(id));
export let lastProvider = '';

async function call(p, messages, { temperature, maxTokens }) {
  const h = { 'Content-Type': 'application/json', Authorization: `Bearer ${keyOf(p.id)}` };
  if (p.id === 'openrouter') { h['HTTP-Referer'] = location.origin; h['X-Title'] = 'Dot'; }
  const r = await fetch(`${p.base}/chat/completions`, {
    method: 'POST', headers: h,
    body: JSON.stringify({ model: modelOf(p.id), messages, temperature, max_tokens: maxTokens }),
  });
  if (!r.ok) {
    let m = r.statusText; try { const j = await r.json(); m = j.error?.message || j[0]?.error?.message || m; } catch {}
    throw new Error(`${r.status} ${String(m).slice(0, 120)}`);
  }
  const j = await r.json();
  const text = j.choices?.[0]?.message?.content;
  if (!text) throw new Error('empty reply');
  return text;
}

export async function chat(messages, { json = false, temperature = 0.7, maxTokens = 1200, only } = {}) {
  const errors = [];
  const ids = only ? [only] : order();
  for (const id of ids) {
    const p = PROVIDERS.find((x) => x.id === id);
    if (!keyOf(id)) continue;
    try {
      const text = await call(p, messages, { temperature, maxTokens });
      lastProvider = p.name;
      return json ? parseJSON(text) : text.trim();
    } catch (e) { errors.push(`${p.name}: ${e.message}`); }
  }
  if (!errors.length) throw new Error('No AI key yet — add a free one in Settings → AI.');
  throw new Error('AI unavailable — ' + errors.join(' · '));
}

export function parseJSON(t) {
  const fenced = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  let s = fenced ? fenced[1] : t;
  const i = s.search(/[[{]/);
  const j = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
  if (i < 0 || j < i) throw new Error('AI did not return JSON');
  s = s.slice(i, j + 1);
  try { return JSON.parse(s); }
  catch { return JSON.parse(s.replace(/,\s*([}\]])/g, '$1')); } // tolerate trailing commas
}

export async function listModels(id) {
  const p = PROVIDERS.find((x) => x.id === id);
  const url = id === 'github' ? 'https://models.github.ai/catalog/models' : `${p.base}/models`;
  const r = await fetch(url, { headers: keyOf(id) ? { Authorization: `Bearer ${keyOf(id)}` } : {} });
  if (!r.ok) throw new Error(`${r.status}`);
  const j = await r.json();
  const arr = Array.isArray(j) ? j : j.data || j.models || [];
  return arr.map((m) => (m.id || m.name || '').replace(/^models\//, '')).filter(Boolean).sort();
}
