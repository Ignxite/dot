// BREAK ROOM — short conversations that make you more interesting: philosophy, psychology, creative skills…
// It remembers what you've explored, so every break builds on the last one.
import { $, esc, today, toast, md, pad2, busy, editBtn } from '../util.js';
let editMem = false;
import * as D from '../data.js';
import * as AI from '../ai.js';

const MODES = {
  philosophy: { g: '?', label: 'Philosophy', hint: 'One big question, argued out', sys: 'Theme: philosophy. Open with ONE striking question or thought experiment (ethics, mind, free will, knowledge, meaning, society). Name the thinker or tradition it comes from. Be Socratic: push back on their answer and offer the strongest opposing view.' },
  psychology: { g: '◎', label: 'Psychology', hint: 'How your mind actually works', sys: 'Theme: psychology. Open with ONE fascinating idea about how minds work (biases, memory, motivation, habits, emotions, attention). Name the researcher only if you are sure. Connect it to the student\'s own life with a tiny self-experiment.' },
  creative: { g: '✦', label: 'Creative', hint: 'A small skill, learned by doing', sys: 'Theme: a creative skill. Teach ONE tiny lesson from a creative field (drawing, music theory, writing, photography, design, film, cooking…). If the break is 30+ minutes, make it a short series of steps. Always end with a hands-on exercise they can do right now, and ask them to tell you how it went. Build on previous lessons where it makes sense.' },
  curious: { g: '∞', label: 'Curious', hint: 'Science, history, how things work', sys: 'Theme: how the world works — science, history, economics, technology. Open with ONE surprising fact and the story behind it, then ask what they make of it.' },
  surprise: { g: '·:', label: 'Surprise me', hint: 'Let the AI choose', sys: 'Pick any ONE of: philosophy, psychology, a creative skill, science, history, art, language. Say which in your first line.' },
};
const clean = (msgs) => msgs.map(({ role, content }) => ({ role, content }));
const B = { mode: null, min: 10, msgs: [], endAt: 0, busy: false };
let timer = null;

function system(mode, mem) {
  const past = mem.length ? ` They've already explored (don't repeat; you may build on these): ${mem.slice(-15).map((x) => x.topic).join('; ')}.` : '';
  return `You are the break companion inside "Dot", a student's study app. The student has a ${B.min}-minute break and wants it to make them sharper and more interesting, not to scroll. Keep each reply under 90 words, conversational, warm and sharp. End each reply with exactly one question that keeps them thinking. Plain text, no headings, no lists unless teaching steps. ${MODES[mode].sys}${past}`;
}

export function unmount() { clearInterval(timer); }

export async function render(el, ctx) {
  const L = await D.learning();
  if (ctx.params.minutes && !B.mode) { B.min = ctx.params.minutes; ctx.params = {}; }
  if (!B.mode) return picker(el, ctx, L);

  const visible = B.msgs.filter((m) => m.role !== 'system' && !m.hidden);
  el.innerHTML = `
  <div class="head">
    <div><div class="label">Break room · ${esc(MODES[B.mode].label)}</div><h1 class="big md num" id="clock">--:--</h1></div>
    <div class="row"><button class="btn" data-action="end">Finish break</button></div>
  </div>
  <section class="card" style="max-width:780px">
    <div class="chat" id="chat">
      ${visible.map((m) => `<div class="msg ${m.role === 'user' ? 'me' : 'ai'}">${m.role === 'user' ? esc(m.content) : md(m.content)}</div>`).join('')}
      ${B.busy ? '<div class="msg ai typing">• • •</div>' : ''}
    </div>
    <div class="composer">
      <textarea id="say" rows="1" placeholder="Think out loud… (Enter to send)"></textarea>
      <button class="btn primary" data-action="send">Send</button>
    </div>
  </section>`;

  const chat = $('#chat', el); chat.scrollTop = chat.scrollHeight;
  const clock = $('#clock', el);
  const tick = () => {
    const left = B.endAt - Date.now();
    if (left <= 0) { clock.textContent = 'Time’s up'; clock.classList.add('accent'); return; }
    const s = Math.ceil(left / 1000); clock.textContent = `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
  };
  tick(); clearInterval(timer); timer = setInterval(tick, 500);
  const say = $('#say', el);
  if (!B.busy) say.focus();

  const send = async () => {
    const text = say.value.trim(); if (!text || B.busy) return;
    B.msgs.push({ role: 'user', content: text }); await reply(ctx);
  };
  say.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
  say.addEventListener('input', () => { say.style.height = 'auto'; say.style.height = say.scrollHeight + 'px'; });
  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-action]'); if (!b) return;
    if (b.dataset.action === 'send') send();
    if (b.dataset.action === 'end') {
      busy(b, true);
      const talked = B.msgs.some((m) => m.role === 'user');
      if (talked) {
        let topic = MODES[B.mode].label;
        try {
          const r = await AI.chat([...clean(B.msgs.filter((m) => m.role !== 'system')), { role: 'user', content: 'Name the topic we just explored in 4–8 words. JSON: {"topic":"..."}' }], { json: true, maxTokens: 60 });
          topic = String(r.topic || topic);
        } catch {}
        (L.threads[B.mode] ??= []).push({ date: today(), topic, minutes: B.min });
        const ok = await D.saveLearning(`break: ${B.mode} · ${topic}`);
        toast(ok ? `Saved: ${topic}` : `Remembered: ${topic}`, 'ok');
      }
      Object.assign(B, { mode: null, msgs: [], busy: false });
      ctx.refresh();
    }
  });
}

async function reply(ctx) {
  B.busy = true; ctx.refresh();
  try { B.msgs.push({ role: 'assistant', content: await AI.chat(clean(B.msgs), { temperature: 0.9, maxTokens: 400 }) }); }
  catch (e) { toast(e.message, 'err'); if (B.msgs.at(-1)?.role === 'user' && B.msgs.length <= 2) B.mode = null; }
  B.busy = false;
  if (location.hash === '#break') ctx.refresh();
}

function picker(el, ctx, L) {
  const recent = Object.entries(L.threads).flatMap(([m, arr]) => arr.map((x) => ({ ...x, m }))).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8);
  el.innerHTML = `
  <div class="head"><div><div class="label">Break room</div><h1 class="big">Unplug, think</h1><div class="sub">A short conversation instead of a scroll.</div></div>
    <div class="seg" role="group" aria-label="Length">${[10, 20, 30, 60].map((m) => `<button class="${B.min === m ? 'on' : ''}" data-min="${m}">${m} min</button>`).join('')}</div>
  </div>
  <div class="modes">${Object.entries(MODES).map(([id, m]) => `<button class="mode" data-mode="${id}"><div class="glyph">${m.g}</div><div class="t">${m.label}</div><div class="mini">${m.hint}</div><div class="mini" style="margin-top:8px">${(L.threads[id] || []).length} explored</div></button>`).join('')}</div>
  <div class="spacer"></div>
  <section class="card">
    <div class="card-h"><span class="label">What you've explored</span>${recent.length ? editBtn(editMem) : ''}</div>
    ${recent.length ? `<ul class="list-plain">${recent.map((x) => `<li class="row"><span class="grow">${esc(x.topic)}</span><span class="mini">${esc(MODES[x.m]?.label || x.m)} · ${x.date}</span>${editMem ? `<button class="ghost sm" data-forget="${x.m}|${x.date}|${esc(x.topic)}" aria-label="Forget">×</button>` : ''}</li>`).join('')}</ul>` : '<p class="muted small">Nothing yet. Your first break starts the trail.</p>'}
  </section>`;
  el.addEventListener('click', (ev) => {
    const m = ev.target.closest('[data-min]'); if (m) { B.min = +m.dataset.min; ctx.refresh(); return; }
    if (ev.target.closest('[data-action=edit]')) { if (editMem) D.saveLearning('break: edited memory'); editMem = !editMem; ctx.refresh(); return; }
    const f = ev.target.closest('[data-forget]');
    if (f) { const [mode, date, ...t] = f.dataset.forget.split('|'); const topic = t.join('|'); L.threads[mode] = (L.threads[mode] || []).filter((x) => !(x.date === date && x.topic === topic)); ctx.refresh(); return; }
    const b = ev.target.closest('[data-mode]'); if (!b) return;
    if (!AI.ready()) return toast('Add a free AI key in Settings first', 'err');
    B.mode = b.dataset.mode; B.endAt = Date.now() + B.min * 6e4;
    B.msgs = [{ role: 'system', content: system(B.mode, L.threads[B.mode] || []) }, { role: 'user', content: 'Start.', hidden: true }];
    reply(ctx);
  });
}
