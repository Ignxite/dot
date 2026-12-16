<p align="center"><img src="icon-192.png" width="96" alt="Dot"></p>
<h1 align="center">dot.</h1>
<p align="center">A quiet app to plan your studies, focus deeply, and look back on every day.<br>Free, private, and yours: your data lives in <b>your own private GitHub repo</b>.</p>
<p align="center"><b><a href="https://ignxite.github.io/dot/">Open Dot →</a></b></p>

---

## What it does

| | |
|---|---|
| 🌙 **Tonight** | A 2-minute nightly check-in: habits (and what each one gave you), mood, energy, today's win, a lesson, and tomorrow's top 3. Auto day score out of 100. A "never miss twice" nudge. Keys `1–9` tick habits, `⌘↵` saves. |
| 🗺 **Plan** | Name a big aim and the AI interviews you (free time, hours, resources, level, prerequisites), then builds a day-by-day plan. Edit any task, add your own, re-plan missed days. Countdowns for exams. **Spaced recall**: studied topics come back as 2-minute quizzes after 1, 3, 7, 16 and 35 days. |
| ⏱ **Focus** | A dot-ring timer with blocks and breaks. Set an intention for each block, park stray thoughts instead of chasing them, and play brown noise. Deep mode fades everything else away. Tracks pauses, app switches and time away. Real resources (YouTube / web / Khan / live Wikipedia). Ends with a self-rating and an AI quiz, which give a focus score. |
| ☕ **Break room** | 10–60 minute conversations instead of scrolling: philosophy, psychology, creative skills, science and history. It remembers what you've explored. |
| 📈 **Insights** | Your year in dots, score and focus trends, habit streaks, tracked numbers (test scores, push-ups…), wins. |
| 📄 **Reports** | Weekly / monthly reports with an AI-written summary. Export a PDF, or save to your repo. |

Everything is editable in place: look for the **✎ Edit** buttons.

## The ideas behind it
- **Small, daily, honest.** Two minutes every night beats a perfect system you abandon.
- **Decide tomorrow tonight.** No morning decisions.
- **One thing at a time.** One topic, one timer. Stray thoughts get parked, not followed.
- **Recall beats re-reading.** Spaced retrieval practice is how things stick.
- **Rest is part of the work.** Breaks are for thinking about something else, not for scrolling.
- **Your data, your repo.** No accounts, no servers, no tracking.

## Setup (2 minutes)
1. **Open** https://ignxite.github.io/dot/
2. **AI key:** Settings → AI. Add one or more; Dot tries them top to bottom and falls back automatically.
   - **Claude** (best quality, paid API credits): https://console.anthropic.com/settings/keys. API usage is billed separately from a claude.ai subscription (Max, Ultra and Team plans include monthly API credits you can claim in claude.ai → Settings → Billing).
   - **Free:** Google Gemini (https://aistudio.google.com/apikey), Groq, OpenRouter (`:free` models), GitHub Models.
   - If a provider retires a model, Dot switches to a current one automatically.
3. **Private GitHub sync (optional, recommended)**
   - Create a **private** repo, e.g. `life-log`.
   - Create a [fine-grained token](https://github.com/settings/personal-access-tokens/new) → *Only select repositories* → `life-log` → *Contents: Read and write*.
   - Paste both in Settings → GitHub. Every save becomes a commit, so turn on **Include private contributions** in your GitHub profile to see them as green squares.
4. **Make it an app**
   - Mac Safari: *File → Add to Dock*. Chrome / Edge: the install icon in the address bar.
   - iPhone (Safari or Chrome): *Share → Add to Home Screen*.
   - Android (Chrome): *⋮ → Install app*.

## Phone + laptop, one copy of your data
All your devices read and write the **same private repo**. Dot checks for changes every 20 seconds and whenever you open it, so what you log on your phone shows up on your laptop. If two devices edit the same day, a **3-way merge** keeps both sets of edits instead of overwriting one. Offline? Changes wait in a queue and post when you're back.

To add a device: **Settings → Your devices → Copy setup code** on a device that's set up, then paste it on the new one (on the welcome screen or in Settings). The code holds your token and keys, so only paste it on your own devices.

Keys and tokens are stored **only in your browser**. They are never sent anywhere except the provider you chose.

## Your data
```
data/settings.json        checklist, targets
data/days/2026-12.json    diary + focus sessions (one file per month)
data/goals.json           goals, plans, deadlines
data/reviews.json         spaced-recall schedule
data/logs.json            tracked numbers
data/learning.json        break-room memory
reports/*.json            saved reports
```
New computer? Open Dot, paste your repo + token, and everything comes back.

## Run locally
No build step, no dependencies:
```bash
git clone https://github.com/Ignxite/dot && cd dot && python3 -m http.server 5173
```

## License
MIT
