// Free online AI with automatic fallback: if one provider fails or hits its limit, the next one answers.
import { secrets } from './secrets.js';

export const PROVIDERS = [
  { id: 'claude', name: 'Claude', model: 'claude-opus-5-5', keyUrl: 'https://console.anthropic.com/settings/keys', note: 'Best quality · paid API credits' },
  { id: 'gemini', name: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-flash-latest', keyUrl: 'https://aistudio.google.com/apikey', note: 'Most generous free tier' },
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
export let lastSwitch = '';

// Providers retire model names every few months. When that happens we look at the provider's
// current list and pick the best general-purpose model automatically.
const retired = (e) => e.status === 404 || (e.status === 400 && /model/i.test(e.raw || '') && /(not (found|exist|supported|available)|no longer|deprecat|decommission|invalid)/i.test(e.raw || ''));
const ver = (id) => (id.match(/\d+(\.\d+)?/g) || ['0']).map(Number);
const newer = (a, b) => { const x = ver(a), y = ver(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0); } return 0; };
const AVOID = /(embed|tts|audio|image|vision-only|whisper|guard|moderation|realtime|live|transcri|speech|rerank|lite|nano|thinking|exp|-\d{4}$)/i;
export function pickModel(id, ids) {
  const ok = ids.filter((m) => !AVOID.test(m));
  const prefer = {
    claude: [/^claude-opus-\d+(-\d+)?$/, /^claude-sonnet-\d+(-\d+)?$/],
    gemini: [/flash-latest$/, /^gemini-[\d.]+-flash$/, /flash/],
    groq: [/versatile/, /gpt-oss-120b/, /70b|120b/],
    openrouter: [/:free$/],
    github: [/gpt-[\d.]+-mini$/, /mini/],
  }[id] || [/.*/];
  for (const re of prefer) {
    let c = ok.filter((m) => re.test(m));
    if (id === 'openrouter') c = c.filter((m) => /(70b|120b|405b|large|pro|qwen3|deepseek|gpt-oss)/i.test(m)).concat(c);
    const stable = c.filter((m) => !/preview/i.test(m));
    const pool = stable.length ? stable : c;
    if (pool.length) return [...pool].sort(newer)[0];
  }
  return null;
}

// ── Claude, through Anthropic's official SDK (loaded only when Claude is used) ──
const SDK_URL = 'https://esm.sh/@anthropic-ai/sdk@1.21.0';
let sdk = null;
async function claudeClient() {
  sdk ||= (await import(SDK_URL)).default;
  // Your own key, in your own browser: the SDK needs this flag to run outside a server.
  return new sdk({ apiKey: keyOf('claude'), dangerouslyAllowBrowser: true, maxRetries: 1 });
}
async function callClaude(messages, { maxTokens }) {
  const client = await claudeClient();
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const turns = messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: m.content }));
  try {
    const r = await client.beta.messages.create({
      model: modelOf('claude'),
      // Thinking is always on for current Claude models, so leave room for it on top of the answer.
      max_tokens: Math.min(16000, Math.max(4000, maxTokens * 3)),
      ...(system ? { system } : {}),
      messages: turns,
      output_config: { effort: 'low' }, // quick answers for planning, quizzes and chat
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',             // if a safety check declines, the API retries on a fallback model
    });
    if (r.stop_reason === 'refusal') { const e = new Error('declined this request'); e.status = 200; throw e; }
    const text = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    if (!text) throw new Error('empty reply');
    return text;
  } catch (e) {
    if (e.status === 200) throw e;
    const err = new Error(`${e.status || ''} ${String(e.error?.error?.message || e.message).slice(0, 160)}`.trim());
    err.status = e.status; err.raw = String(e.error?.error?.message || e.message); throw err;
  }
}

async function call(p, messages, opts) {
  if (p.id === 'claude') return callClaude(messages, opts);
  const { temperature, maxTokens } = opts;
  const h = { 'Content-Type': 'application/json', Authorization: `Bearer ${keyOf(p.id)}` };
  if (p.id === 'openrouter') { h['HTTP-Referer'] = location.origin; h['X-Title'] = 'Dot'; }
  const r = await fetch(`${p.base}/chat/completions`, {
    method: 'POST', headers: h,
    // Thinking models (e.g. Gemini) spend hidden tokens before replying, so give them room.
    body: JSON.stringify({ model: modelOf(p.id), messages, temperature, max_tokens: p.id === 'gemini' ? Math.max(maxTokens * 4, 4096) : maxTokens }),
  });
  if (!r.ok) {
    let m = r.statusText; try { const j = await r.json(); m = j.error?.message || j[0]?.error?.message || m; } catch {}
    const e = new Error(`${r.status} ${String(m).slice(0, 160)}`); e.status = r.status; e.raw = String(m); throw e;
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
      let text;
      try { text = await call(p, messages, { temperature, maxTokens }); }
      catch (e) {
        if (!retired(e)) throw e;
        const fresh = pickModel(id, await listModels(id).catch(() => []));
        if (!fresh || fresh === modelOf(id)) throw e;
        const old = modelOf(id);
        secrets.set(`ai:${id}:model`, fresh);
        lastSwitch = `${p.name}: ${old} was retired, switched to ${fresh}`;
        text = await call(p, messages, { temperature, maxTokens });
      }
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
  if (id === 'claude') {
    const client = await claudeClient(), ids = [];
    for await (const m of client.models.list()) ids.push(m.id);
    return ids.sort();
  }
  const p = PROVIDERS.find((x) => x.id === id);
  const url = id === 'github' ? 'https://models.github.ai/catalog/models' : `${p.base}/models`;
  const r = await fetch(url, { headers: keyOf(id) ? { Authorization: `Bearer ${keyOf(id)}` } : {} });
  if (!r.ok) throw new Error(`${r.status}`);
  const j = await r.json();
  const arr = Array.isArray(j) ? j : j.data || j.models || [];
  return arr.map((m) => (m.id || m.name || '').replace(/^models\//, '')).filter(Boolean).sort();
}
