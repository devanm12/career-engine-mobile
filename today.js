/* Today's suggestions (design doc 7; CAREER_APP_PLAN.md phase 1). One file, loaded by both the PC dashboard (served
   at /today.js) and the phone app, so the two always suggest the same thing.

   Today.rank(data, minutes, energy, now) -> {main, lighter, challenge, week, rest, none}
     data: what /api/prep gives (tasks, candidates, sessions, aims, days)
     minutes: the time you have; energy: "low" | "medium" | "high"
   Each pick is the task plus .why (one line) and .effort.
   Ranking: fits the time and energy; priority; follow-ups (redo without AI) and tasks you got ready; the week's
   balance between the aim's track groups (e.g. 2 SDE + 2 AI sessions); recently deferred work waits a little. */
(function (root) {
  "use strict";
  const BASE = { easy: 1, medium: 2, hard: 3 };
  const KIND = { coding: 0.5, building: 0.5, reading: 0, watching: -0.5 };
  const CAP = { low: 1.5, medium: 2.5, high: 3.5 };     // the most effort each energy level takes on comfortably
  const OPEN = ["backlog", "ready", "in progress", "follow-up", "deferred"];

  function effort(t) {
    const e = (BASE[t.difficulty] || 2) + (KIND[t.kind] || 0);
    return Math.max(0.5, Math.min(3.5, e));
  }

  /* your local calendar day (not UTC: in India a UTC date is wrong until 5:30 am) */
  function dayKey(d) { return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
  function monday(now) {                      // local midnight at the start of this week
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }

  function groupOf(aims, aimId, track) {
    const a = aims.find(x => x.id === aimId);
    if (!a || !a.groups) return null;
    for (const [g, ts] of Object.entries(a.groups)) if (ts.includes(track)) return g;
    return null;
  }

  /* this week's sessions per aim group, against the aim's weekly goal */
  function week(data, now) {
    now = now || new Date();
    const from = monday(now);
    const aims = data.aims || [];
    const out = { from: dayKey(from), minutes: 0, sessions: 0, groups: {} };
    for (const a of aims) {
      if (!a.active) continue;
      for (const [g, n] of Object.entries(((a.weekly || {}).sessions) || {}))
        out.groups[g] = { goal: n, done: 0, aim: a.id };
      out.minutes_goal = [((a.weekly || {}).minutes_min) || 0, ((a.weekly || {}).minutes_max) || 0];
    }
    for (const s of data.sessions || []) {
      if (s.open || !s.started_at || new Date(s.started_at) < from) continue;
      out.minutes += s.minutes || 0;
      out.sessions += 1;
      const g = groupOf(aims, s.aim, s.track);
      if (g && out.groups[g] && (s.minutes || 0) >= 10) out.groups[g].done += 1;
    }
    return out;
  }

  function pool(data, now) {
    const today = dayKey(now);
    const active = new Set((data.aims || []).filter(a => a.active).map(a => a.id));
    const done = new Set((data.tasks || []).filter(t => t.status === "done").map(t => t.id));
    const real = (data.tasks || []).filter(t => OPEN.includes(t.status) && active.has(t.aim)
      && !(t.status === "deferred" && (t.deferred_until || "") > today)
      && (t.after || []).every(id => done.has(id)));
    const cands = (data.candidates || []).filter(c => active.has(c.aim));
    return real.concat(cands);
  }

  function score(t, ctx) {
    const why = [];
    let s = 0;
    if (t.priority === "high") { s += 3; why.push("high priority"); }
    else if (t.priority === "normal") s += 1.5;
    if (t.status === "follow-up") { s += 1.5; why.push("check you can do it without AI"); }
    if (t.status === "in progress") { s += 1.5; why.push("you started it"); }
    else if (t.status === "ready") { s += 1; why.push("ready to go"); }
    const g = groupOf(ctx.aims, t.aim, t.track), wg = g && ctx.week.groups[g];
    if (wg && wg.done < wg.goal) {
      const behind = wg.goal - wg.done;
      s += Math.min(2, behind) * 1.2;
      why.push(`${g} is at ${wg.done} of ${wg.goal} sessions this week`);
    }
    const fit = 1 - Math.abs(ctx.minutes - (t.minutes || 30)) / Math.max(ctx.minutes, 1);
    s += 1.5 * Math.max(0, fit);
    if (t.deferred_at && (ctx.now - new Date(t.deferred_at)) < 2 * 864e5) { s -= 1.5; why.push("deferred recently"); }
    if (t.path || ctx.pathNext.has(t.topic && (t.topic.includes("/") ? t.topic : `${t.track}/${t.topic}`))) { s += 1.5; why.unshift("next on your study path"); }
    else if (t.candidate) { s -= 0.5; why.push("next on your roadmap"); }
    return { s, why };
  }

  function pick(list, ctx, test, avoid) {
    let best = null;
    for (const t of list) {
      if (avoid.has(t.id) || !test(t)) continue;
      const sc = score(t, ctx);
      if (!best || sc.s > best.s) best = { t, s: sc.s, why: sc.why };
    }
    if (!best) return null;
    avoid.add(best.t.id);
    return Object.assign({}, best.t, { effort: effort(best.t), score: Math.round(best.s * 10) / 10,
      why: (best.why.slice(0, 2).concat([`about ${best.t.minutes || 30} min`])).join(" · ") });
  }

  function rank(data, minutes, energy, now) {
    now = now || new Date();
    minutes = Math.max(5, +minutes || 30);
    const cap = CAP[energy] || CAP.medium;
    const ctx = { minutes, now, aims: data.aims || [], week: week(data, now), pathNext: new Set(data.path_next || []) };
    const day = ((data.days || {})[dayKey(now)]) || null;
    const list = pool(data, now);
    const avoid = new Set();
    const fits = t => (t.minutes || 30) <= minutes;
    const main = pick(list, ctx, t => fits(t) && effort(t) <= cap, avoid);
    const lighter = pick(list, ctx, t => fits(t) && effort(t) < (main ? main.effort : cap), avoid);
    const challenge = pick(list, ctx, t => (t.minutes || 30) <= minutes + 15
      && (effort(t) > (main ? main.effort : cap) || t.challenge || t.difficulty === "hard"), avoid);
    let none = null;
    if (!main && !lighter && list.length) {
      const small = list.slice().sort((a, b) => (a.minutes || 30) - (b.minutes || 30))[0];
      none = { task: small, why: `Nothing fits ${minutes} min. The shortest is ${small.minutes || 30} min: split it, or pick more time.` };
    }
    return { main, lighter, challenge, week: ctx.week, rest: !!(day && day.type === "rest"), day, none };
  }

  /* the minutes Today assumes for a day type ('busy', 'partial', 'free', 'rest') */
  function dayMinutes(data, now) {
    now = now || new Date();
    const d = ((data.days || {})[dayKey(now)]);
    if (d) return d.minutes;
    const wd = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][now.getDay()];
    const typ = (((data.days || {}).default) || {})[wd];
    return typ && data.day_types ? data.day_types[typ] : null;
  }

  /* review timing: FSRS-5 with its default weights (prep/memory.py fsrs_next and schedule, the same maths).
     INTERVALS are only the first gaps of a new review, and where a review from before FSRS starts from */
  const INTERVALS = [1, 3, 7, 14, 30, 60];
  const FSRS_W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925,
    1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
  const GRADES = { recalled: 3, prompt: 2, partial: 1, forgot: 1, understood: 1 }, MAX_GAP = 365, DECAY = -0.5, FACTOR = 19 / 81;
  const r4 = x => Math.floor(x * 1e4 + 0.5) / 1e4;
  const d0 = g => Math.min(10, Math.max(1, FSRS_W[4] - Math.exp(FSRS_W[5] * (g - 1)) + 1));
  function fsrsNext(state, grade, elapsed) {
    const w = FSRS_W;
    if (!state) return { s: r4(w[grade - 1]), d: r4(d0(grade)) };
    const s = +state.s, d = +state.d, r = Math.pow(1 + FACTOR * Math.max(0, elapsed) / s, DECAY);
    const s2 = grade === 1
      ? Math.min(s, w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp(w[14] * (1 - r)))
      : s * (Math.exp(w[8]) * (11 - d) * Math.pow(s, -w[9]) * (Math.exp(w[10] * (1 - r)) - 1)
        * (grade === 2 ? w[15] : 1) * (grade === 4 ? w[16] : 1) + 1);
    let d2 = d - w[6] * (grade - 3) * (10 - d) / 9;
    d2 = w[7] * d0(4) + (1 - w[7]) * d2;
    return { s: r4(Math.max(0.1, s2)), d: r4(Math.min(10, Math.max(1, d2))) };
  }
  const gapDays = s => Math.max(1, Math.min(MAX_GAP, Math.floor(+s + 0.5)));
  const dayNum = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5 : null; };
  function schedule(r, outcome, today) {
    const grade = GRADES[outcome];
    let state = r.fsrs || null;
    const fresh = !state && !(+r.step || 0) && !(r.history || []).some(h => !h.retry);
    if (!state && !fresh) state = { s: INTERVALS[Math.max(0, Math.min(+r.step || 0, INTERVALS.length - 1))], d: r4(d0(3)) };
    const last = r.last_day || String(r.last_at || r.created_at || today).slice(0, 10);
    const a = dayNum(today), b = dayNum(last), elapsed = a == null || b == null ? 0 : a - b;
    const st = fsrsNext(fresh ? null : state, grade, elapsed);
    return { s: st.s, d: st.d, days: gapDays(st.s) };
  }

  /* successive relearning (prep/memory.py, the same rules): a review you missed comes back once more the same day,
     until you get it; that retry doesn't move the schedule. passed = recalled alone or with a small prompt */
  const PASSED = ["recalled", "prompt"];
  function reviewAfter(r, outcome, today) {
    const retry = r.again === today, out = { retry };
    if (retry) { out.again = PASSED.indexOf(outcome) >= 0 ? null : today; return out; }
    const st = schedule(r, outcome, today);
    out.fsrs = { s: st.s, d: st.d }; out.days = st.days;
    out.again = PASSED.indexOf(outcome) >= 0 ? null : today;
    return out;
  }
  const isDue = (r, today) => !r.pending && ((r.due || "") <= today || r.again === today);   // pending: waiting for the PC's marks
  /* mixed-topic reviews (prep/memory.py mix): each next review is the first of the next MIX_WINDOW whose topic differs
     from the one before, so topics interleave while the most overdue still come first */
  const MIX_WINDOW = 4;
  const group = r => r.topic || r.track || String(r.ref || "").split("/")[0];
  function mix(rows) {
    const out = [], rest = rows.slice();
    while (rest.length) {
      const last = out.length ? group(out[out.length - 1]) : null;
      let k = rest.slice(0, MIX_WINDOW).findIndex(r => group(r) !== last);
      if (k < 0) k = 0;
      out.push(rest.splice(k, 1)[0]);
    }
    return out;
  }
  /* search across study content (prep/search.py builds the index; the PC and the phone both match with this).
     Every word must appear in the entry, or in its topic's title. Results are grouped by topic: topics with the best
     hit first (a match in the entry's own text beats one that needs the topic title; topics and items beat questions). */
  const SEARCH_KIND = { topic: 0, item: 1, note: 1.5, guide: 2, q: 3, quiz: 3, pool: 4 };
  /* the shipped index plus your own notes on items ({item id: text}), each under its item's topic */
  function withNotes(index, notes) {
    if (!index || !index.e) return index;
    const where = index._items || (index._items = Object.fromEntries(index.e.filter(e => e[0] === "item").map(e => [e[2], e[1]])));
    const add = Object.entries(notes || {}).filter(([i, t]) => where[i] && String(t || "").trim()).map(([i, t]) => ["note", where[i], i, String(t).trim()]);
    return add.length ? Object.assign({}, index, { e: index.e.concat(add) }) : index;
  }
  const sNorm = s => String(s || "").toLowerCase().replace(/\s+/g, " ");
  function searchStudy(index, query, opts) {
    opts = opts || {};
    const per = opts.perTopic || 6, maxTopics = opts.topics || 30;
    const words = sNorm(query).split(" ").filter(w => w.length >= 2 || /\d/.test(w));
    if (!index || !words.length) return [];
    const topics = index.topics || {}, groups = {};
    for (const [kind, key, item, text] of index.e || []) {
      const own = sNorm(text), top = topics[key] || [key, "", ""], ctx = sNorm(top[0]);
      let inOwn = 0, ok = true;
      for (const w of words) { if (own.includes(w)) inOwn++; else if (!ctx.includes(w)) { ok = false; break; } }
      if (!ok || !inOwn) continue;
      const score = (inOwn === words.length ? 0 : 10) + SEARCH_KIND[kind] + (own.startsWith(words[0]) ? 0 : 0.5);
      const g = groups[key] || (groups[key] = { topic: key, title: top[0], track: top[1], trackTitle: top[2], best: 99, hits: [] });
      g.hits.push({ kind, item, text, score });
      if (score < g.best) g.best = score;
    }
    return Object.values(groups)
      .sort((a, b) => a.best - b.best || b.hits.length - a.hits.length || a.title.localeCompare(b.title))
      .slice(0, maxTopics)
      .map(g => { const hits = g.hits.slice().sort((a, b) => a.score - b.score || a.text.length - b.text.length);
        return { topic: g.topic, title: g.title, track: g.track, trackTitle: g.trackTitle, total: hits.length,
                 hits: hits.slice(0, per).map(h => ({ kind: h.kind, item: h.item, text: h.text })) }; });
  }
  /* a short piece of text around the first match, for showing a long hit */
  function searchSnippet(text, query, len) {
    len = len || 140; const t = String(text || ""); if (t.length <= len) return t;
    const w = sNorm(query).split(" ").filter(Boolean)[0] || "", i = Math.max(0, sNorm(t).indexOf(w));
    const start = Math.max(0, Math.min(i - Math.floor(len / 3), t.length - len));
    return (start ? "…" : "") + t.slice(start, start + len).trim() + (start + len < t.length ? "…" : "");
  }
  /* topic quizzes and the quick quiz (prep/pools.py): which pool questions to ask */
  function poolHistory(attempts, topic) {
    const last = {}; let n = 0;
    (attempts || []).filter(a => a.ref === "tq:" + topic && a.quiz && typeof a.quiz === "object")
      .sort((a, b) => (a.at || "").localeCompare(b.at || ""))
      .forEach(a => { const ids = a.quiz.ids || [], right = a.quiz.right || [];
        for (let k = 0; k < Math.min(ids.length, right.length); k++) { n += 1; last[String(ids[k])] = [!!right[k], n]; } });
    return last;
  }
  function poolPick(pool, attempts, topic, n) {
    const h = poolHistory(attempts, topic), ids = (pool || []).map(x => x.id);
    const unseen = ids.filter(i => !(i in h));
    const wrong = ids.filter(i => i in h && !h[i][0]).sort((a, b) => h[b][1] - h[a][1]);
    const right = ids.filter(i => i in h && h[i][0]).sort((a, b) => h[a][1] - h[b][1]);
    return unseen.concat(wrong, right).slice(0, n == null ? 10 : n);
  }
  const dayNo = d => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5) + 719163;   // = Python date.toordinal()
  function dailyPick(pools, attempts, topics, today, n) {
    n = n == null ? 3 : n;
    let cand = (topics || []).filter(t => pools && pools[t]);
    if (!cand.length) return [];
    const k = dayNo(today) % cand.length;
    cand = cand.slice(k).concat(cand.slice(0, k));
    const out = [], used = new Set();
    while (out.length < n) {
      let added = false;
      for (const t of cand) {
        const nxt = poolPick(pools[t], attempts, t, 10 + n).find(i => !used.has(t + "\u0000" + i));
        if (nxt != null) { out.push([t, nxt]); used.add(t + "\u0000" + nxt); added = true; if (out.length === n) break; }
      }
      if (!added) break;
    }
    return out;
  }
  /* the due list in the PC's order (prep/memory.py due): due date, then created, mixed; same-day retries last */
  function dueList(reviews, today) {
    const rows = (reviews || []).filter(r => isDue(r, today))
      .sort((a, b) => (a.again === today) - (b.again === today) || (a.due || "").localeCompare(b.due || "") || (a.created_at || "").localeCompare(b.created_at || ""));
    return mix(rows.filter(r => r.again !== today)).concat(mix(rows.filter(r => r.again === today)));
  }
  /* the question a test of this review asks (prep/memory.py question_for): its n-th question on its n-th test, the
     same one again on a same-day retry; its prompt when it has none */
  /* what this test of a review is (prep/memory.py test_plan): with a quiz, tests alternate quiz, open question, quiz...;
     a same-day retry repeats the test it retries */
  const QUIZ_SIZE = 3;
  function reviewTest(r, today) {
    const qs = (r && r.questions) || [], quiz = (r && r.quiz) || [], ans = (r && r.answers) || [];
    let n = ((r && r.history) || []).filter(h => !h.retry).length;
    if (r && r.again === today && n) n -= 1;
    const hasQuiz = quiz.length >= QUIZ_SIZE;
    if (hasQuiz && n % 2 === 0) {
      const start = (Math.floor(n / 2) * QUIZ_SIZE) % quiz.length;
      return { mode: "quiz", idx: Array.from({ length: QUIZ_SIZE }, (_, j) => (start + j) % quiz.length) };
    }
    if (!qs.length) return { mode: "open", q: (r && r.prompt) || "Recall it without notes.", points: [] };
    const i = (hasQuiz ? Math.floor(n / 2) : n) % qs.length;
    return { mode: "open", q: qs[i], points: Array.isArray(ans[i]) ? ans[i].slice() : [] };
  }
  function reviewQuestion(r, today) {
    const p = reviewTest(r, today);
    return p.mode === "open" ? p.q : `Quick quiz: ${p.idx.length} questions`;
  }
  /* typed answers (prep/questions.py norm_answer, tita_ok) and a quiz's outcome (quiz_outcome) */
  function normAnswer(s) {
    s = String(s == null ? "" : s).toLowerCase().trim();
    s = s.replace(/^(the|a|an) /, "").replace(/(?<=\d),(?=\d{3})/g, "").replace(/(?<!\d)[./]|[./](?!\d)/g, " ");
    return s.replace(/[^a-z0-9./+*^%<>=]/g, "");
  }
  function titaOk(answer, accepted) {
    const a = normAnswer(answer);
    return !!a && (accepted || []).some(x => normAnswer(x) === a);
  }
  function quizOutcome(right, total) {
    if (total <= 0) return "forgot";
    return right >= total ? "recalled" : right >= total - 1 ? "partial" : "forgot";
  }
  /* multiple-choice options are stored right answer first; shown in an order fixed per review and question */
  function optionOrder(n, seed) {
    let h = 2166136261;
    for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    const out = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; const j = h % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }
  /* an open answer's outcome from the key points it covered (prep/questions.py points_outcome) */
  function pointsOutcome(got, total) {
    if (total <= 0) return "forgot";
    return got >= total ? "recalled" : got * 2 >= total ? "partial" : "forgot";
  }

  /* try first, then get help (design: the learning research round): on a coding task the solution and lesson videos
     open after TRY_FIRST minutes of trying, or earlier if you choose to look */
  const TRY_FIRST = 20;
  function isHelpLink(task, link) {
    if (!task || task.kind !== "coding" || !link) return false;
    const n = String(link[0] || ""), u = String(link[1] || "");
    return /youtube\.com|youtu\.be/i.test(u) || /solution|video|walkthrough|editorial|explained/i.test(n);
  }

  /* the monthly progress report (prep/report.py works out the numbers), drawn the same on the PC and the phone.
     Colours: the data-viz reference palette's first two categorical slots, validated in both modes (this month blue,
     last month orange); values are labelled on every bar and there's a table view, so colour is never alone */
  const MREP_CSS = `<style>
  .mrep{--s1:#257de0;--s2:#f47230}
  @media (prefers-color-scheme: dark){:root:not([data-theme=light]) .mrep{--s1:#338ced;--s2:#e76624}}
  :root[data-theme=dark] .mrep{--s1:#338ced;--s2:#e76624}
  .mrep .tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;margin:0 0 14px}
  .mrep .tile{border:1px solid var(--line,rgba(127,127,127,.25));border-radius:10px;padding:8px 10px}
  .mrep .tile .v{font-size:20px;font-weight:650;line-height:1.2}
  .mrep .tile .k,.mrep .tile .d{font-size:12px;opacity:.75}
  .mrep h5{margin:14px 0 6px;font-size:13px}
  .mrep .lg{display:flex;gap:14px;font-size:12px;margin:0 0 6px;opacity:.85}
  .mrep .lg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}
  .mrep .hrow{display:grid;grid-template-columns:minmax(90px,30%) 1fr;gap:8px;align-items:center;margin:0 0 8px;font-size:12.5px}
  .mrep .bars{display:flex;flex-direction:column;gap:2px}
  .mrep .bar{display:flex;align-items:center;gap:6px;min-height:10px}
  .mrep .bar b{display:block;height:9px;border-radius:0 4px 4px 0;min-width:2px}
  .mrep .bar span{font-size:11.5px;opacity:.8;white-space:nowrap}
  .mrep .cols{display:flex;align-items:flex-end;gap:10px;height:120px;border-bottom:1px solid var(--line,rgba(127,127,127,.35));padding-top:16px}
  .mrep .col{flex:1;max-width:56px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;font-size:11.5px}
  .mrep .col b{display:block;width:100%;background:var(--s1);border-radius:4px 4px 0 0;min-height:2px}
  .mrep .cl{display:flex;gap:10px;font-size:11px;opacity:.75}.mrep .cl span{flex:1;max-width:56px;text-align:center}
  .mrep table{border-collapse:collapse;font-size:12.5px;margin-top:6px}.mrep td,.mrep th{padding:3px 10px 3px 0;text-align:left}
  .mrep ul.mv{margin:0;padding-left:18px;font-size:13px}
  </style>`;
  function monthReportHtml(rep, esc) {
    const c = rep.this, p = rep.prev, tt = rep.track_titles || {};
    const h = m => `${Math.round(m / 6) / 10} h`, pct = q => q.total ? Math.round(100 * q.right / q.total) : null;
    const pm = p.label.split(" ")[0];
    const diff = (a, b, fmt) => a === b ? `same as ${pm}` : `${a > b ? "up" : "down"} ${fmt(Math.abs(a - b))} from ${pm}`;
    const qa = pct(c.quiz), qb = pct(p.quiz);
    const tile = (k, v, d) => `<div class="tile"><div class="k">${esc(k)}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
    const tiles = [
      tile("Study time", h(c.minutes), diff(c.minutes, p.minutes, h)),
      tile("Quiz accuracy", qa == null ? "–" : qa + "%", qa == null ? "no quizzes yet" : `${c.quiz.right} of ${c.quiz.total} right${qb == null ? "" : " · " + diff(qa, qb, x => x + " pts")}`),
      tile("Reviews done", c.reviews.done, c.reviews.known ? `${c.reviews.on_time} of ${c.reviews.known} on time` : diff(c.reviews.done, p.reviews.done, x => x)),
      tile("Topics moved up", c.moved.length, diff(c.moved.length, p.moved.length, x => x)),
      tile("Applications", c.jobs.applied, diff(c.jobs.applied, p.jobs.applied, x => x)),
      tile("Replies", c.jobs.replies, `${c.jobs.interviews} interview${c.jobs.interviews === 1 ? "" : "s"} · ${c.jobs.offers} offer${c.jobs.offers === 1 ? "" : "s"}`)].join("");
    const keys = [...new Set([...Object.keys(c.tracks), ...Object.keys(p.tracks)])].sort((a, b) => (c.tracks[b] || 0) - (c.tracks[a] || 0) || (p.tracks[b] || 0) - (p.tracks[a] || 0));
    const max = Math.max(1, ...keys.map(k => Math.max(c.tracks[k] || 0, p.tracks[k] || 0)));
    const bar = (m, v, who) => `<div class="bar" title="${esc(who)}: ${h(m)}"><b aria-hidden="true" style="width:${(m / max * 78).toFixed(1)}%;background:var(${v})"></b><span>${h(m)}</span></div>`;
    const hours = keys.length ? `<div class="lg"><span><i aria-hidden="true" style="background:var(--s1)"></i>${esc(c.label)}</span><span><i aria-hidden="true" style="background:var(--s2)"></i>${esc(p.label)}</span></div>`
      + keys.map(k => `<div class="hrow"><div>${esc(tt[k] || k)}</div><div class="bars">${bar(c.tracks[k] || 0, "--s1", c.label)}${bar(p.tracks[k] || 0, "--s2", p.label)}</div></div>`).join("")
      : `<p class="meta">No study sessions logged in either month.</p>`;
    const wk = c.quiz.weeks, md = d => new Date(d + "T00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
    const quiz = wk.length ? `<div class="cols">${wk.map(w => { const v = Math.round(100 * w.right / w.total);
        return `<div class="col" title="Week of ${md(w.start)}: ${w.right} of ${w.total} right (${v}%)"><span>${v}%</span><b aria-hidden="true" style="height:${Math.max(2, v)}%"></b></div>`; }).join("")}</div>
      <div class="cl">${wk.map(w => `<span>${md(w.start)}</span>`).join("")}</div>`
      : `<p class="meta">No quiz answers this month yet.</p>`;
    const moved = c.moved.length ? `<ul class="mv">${c.moved.slice(0, 12).map(x => `<li>${esc(x.title)}: ${esc(x.from)} → <b>${esc(x.to)}</b></li>`).join("")}${c.moved.length > 12 ? `<li class="meta">and ${c.moved.length - 12} more</li>` : ""}</ul>`
      : `<p class="meta">No topic changed level this month yet. An attempt done alone, or a passed review a week on, moves one.</p>`;
    const row = (k, a, b) => `<tr><td>${esc(k)}</td><td>${a}</td><td>${b}</td></tr>`;
    const table = `<details><summary class="meta">Table view</summary><table><tr><th></th><th>${esc(c.label)}</th><th>${esc(p.label)}</th></tr>
      ${row("Study time", h(c.minutes), h(p.minutes))}${keys.map(k => row("  " + (tt[k] || k), h(c.tracks[k] || 0), h(p.tracks[k] || 0))).join("")}
      ${row("Quiz answers right", `${c.quiz.right} of ${c.quiz.total}`, `${p.quiz.right} of ${p.quiz.total}`)}${row("Reviews done", c.reviews.done, p.reviews.done)}
      ${row("Topics moved up", c.moved.length, p.moved.length)}${row("Applications", c.jobs.applied, p.jobs.applied)}${row("Replies", c.jobs.replies, p.jobs.replies)}
      ${row("Interviews", c.jobs.interviews, p.jobs.interviews)}${row("Offers", c.jobs.offers, p.jobs.offers)}</table></details>`;
    return `${MREP_CSS}<div class="mrep"><p class="meta" style="margin:0 0 10px">${esc(c.label)}${c.partial ? " so far" : ""}, next to ${esc(p.label)}. From your own records only.</p>
      <div class="tiles">${tiles}</div><h5>Study hours by track</h5>${hours}<h5>Quiz accuracy by week</h5>${quiz}<h5>Topics that moved up a level</h5>${moved}${table}</div>`;
  }

  /* offers side by side (prep/offers.py works out the numbers), drawn the same on the PC and the phone */
  function offersHtml(cmp, esc, edit) {
    const L = x => `₹${(x / 100000).toFixed(2).replace(/\.?0+$/, "")} L`, M = x => "₹" + Math.round(x).toLocaleString("en-IN");
    const rows = cmp.rows;
    if (!rows.length) return `<p class="meta">No offers yet.</p>`;
    const max4 = Math.max(...rows.map(r => r.year4)) || 1;
    const line = (k, f, note) => `<tr><th scope="row">${esc(k)}${note ? `<div class="meta" style="font-weight:400;font-size:11.5px">${esc(note)}</div>` : ""}</th>${rows.map(r => `<td>${f(r)}</td>`).join("")}</tr>`;
    const bars = `<div style="margin:6px 0 12px">${rows.map(r => `<div style="display:grid;grid-template-columns:minmax(80px,28%) 1fr;gap:8px;align-items:center;margin:4px 0;font-size:12.5px">
      <div>${esc(r.company)}</div><div style="display:flex;align-items:center;gap:6px"><b aria-hidden="true" style="display:block;height:10px;border-radius:0 4px 4px 0;background:var(--accent);width:${(78 * r.year4 / max4).toFixed(1)}%"></b><span>${L(r.year4)}</span></div></div>`).join("")}</div>`;
    const css = `<style>.offt{border-collapse:collapse;width:100%;font-size:13px}.offt th,.offt td{text-align:left;vertical-align:top;padding:7px 10px;border-bottom:1px solid var(--line,rgba(127,127,127,.25))}
      .offt thead th{font-size:13px;border-bottom-width:2px}.offt tbody th{font-weight:600;min-width:150px}</style>`;
    const table = `${css}<div style="overflow-x:auto;position:relative"><table class="offt"><thead><tr><th></th>${rows.map(r => `<th scope="col">${esc(r.company)}${r.role ? `<div class="meta" style="font-weight:400;text-transform:none">${esc(r.role)}</div>` : ""}</th>`).join("")}</tr></thead><tbody>
      ${line("Your score", r => `<b>${r.score.toFixed(1)}</b> / 5`, "Four-year value and your ratings, by your weights")}
      ${line("In-hand a month", r => `<b>${M(r.in_hand_month)}</b>`, "Fixed pay after tax, your PF and professional tax")}
      ${line("Variable after tax", r => r.variable_after_tax ? L(r.variable_after_tax) + " a year" : "–", "As much of the target as it's likely to pay")}
      ${line("First-year value", r => L(r.year1))}${line("Four-year value", r => `<b>${L(r.year4)}</b>`)}
      ${line("Certain · likely · uncertain", r => `${L(r.certain)} · ${L(r.likely)} · ${L(r.uncertain)}`, "Fixed and PF · variable and bonus · stock (first year)")}
      ${line("Stated CTC", r => L(r.ctc_stated) + (r.fixed_share != null ? ` <span class="meta">(${r.fixed_share}% fixed)</span>` : ""))}
      ${line("Income tax a year", r => M(r.tax_year))}
      ${line("Watch out for", r => r.flags.length ? `<ul style="margin:0;padding-left:16px;font-size:12.5px">${r.flags.map(f => `<li>${esc(f)}</li>`).join("")}</ul>` : `<span class="meta">Nothing flagged</span>`)}
      ${edit ? `<tr><th></th>${rows.map(r => `<td><button data-offedit="${esc(r.id)}">Edit</button></td>`).join("")}</tr>` : ""}</tbody></table></div>`;
    const a = cmp.asks || { by_offer: {}, policy_questions: [], market_links: [] };
    const asks = `<h4 style="margin:16px 0 6px">What to ask for</h4>${rows.map(r => { const xs = a.by_offer[r.id] || [];
      return `<div style="margin:6px 0"><b>${esc(r.company)}</b>${xs.length ? `<ul style="margin:2px 0;padding-left:18px">${xs.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<div class="meta">Nothing specific from the numbers.</div>`}</div>`; }).join("")}
      <details><summary>When HR says "standard as per policy"</summary><ul style="padding-left:18px">${a.policy_questions.map(q => `<li>${esc(q)}</li>`).join("")}</ul></details>
      <p class="meta">Market pay: ${a.market_links.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join(" · ")}. ${esc(cmp.tax)}; estimates, so check against a payslip.</p>`;
    return `<h4 style="margin:0 0 4px">Four-year value</h4>${bars}${table}${asks}`;
  }

  /* interview rounds, each counted on its own: a type and a result on every round (a job's interview list and the
     interview journal), and stats that show which kind of round you drop out at. Older rounds without a type get one
     guessed from their free-text "round" name. Shared by the PC and the phone; prep/library.py has the same lists. */
  const ROUND_TYPES = ["Online assessment", "Coding / DSA", "Low-level design", "System design", "AI system design",
    "Project deep dive", "Behavioural / HR", "Hiring manager", "Take-home", "Other"];
  const ROUND_RESULTS = ["waiting", "passed", "failed", "withdrew"];
  function roundType(iv) {
    const ty = iv.round_type || iv.type;            // round_type in the journal (its rows' own type is "interview")
    if (ty && ROUND_TYPES.indexOf(ty) >= 0) return ty;
    const t = String(iv.round || iv.title || "").toLowerCase();
    if (!t.trim()) return null;
    if (/\b(oa|online assess|hackerrank|codility|hackerearth|test)\b/.test(t)) return "Online assessment";
    if (/\b(ai|ml|llm|genai|rag)\b.*\bdesign|ai system/.test(t)) return "AI system design";
    if (/system design|\bhld\b|high[- ]level|architecture/.test(t)) return "System design";
    if (/\blld\b|low[- ]level|machine coding|object[- ]oriented|\bood\b/.test(t)) return "Low-level design";
    if (/take[- ]home|assignment/.test(t)) return "Take-home";
    if (/project|deep[- ]dive|resume/.test(t)) return "Project deep dive";
    if (/hiring manager|\bhm\b|manager/.test(t)) return "Hiring manager";
    if (/\bhr\b|behaviou?r|culture|values|bar raiser|leadership/.test(t)) return "Behavioural / HR";
    if (/dsa|coding|algorithm|technical|tech\b|leetcode|data structure|problem solving/.test(t)) return "Coding / DSA";
    return "Other";
  }
  // jobs: [{company, interviews (list or JSON)}]; ivs: interview-journal rows ({kind, company, at, job, type, result, round, went})
  function roundStats(jobs, ivs) {
    const list = [], seen = new Set();
    for (const j of jobs || []) {
      let xs = j.interviews; if (typeof xs === "string") { try { xs = JSON.parse(xs || "[]"); } catch (e) { xs = []; } }
      for (const iv of xs || []) { const ty = roundType(iv); if (!ty) continue;
        list.push({ company: j.company || "", type: ty, result: iv.result || "", at: (iv.at || "").slice(0, 10) });
        seen.add(`${j.id}|${(iv.at || "").slice(0, 10)}|${ty}`); }
    }
    for (const iv of ivs || []) {
      if (iv.kind === "mock") continue;
      const ty = roundType(iv); if (!ty) continue;
      if (iv.job && seen.has(`${iv.job}|${(iv.at || "").slice(0, 10)}|${ty}`)) continue;
      list.push({ company: iv.company || "", type: ty, result: iv.result || "", at: (iv.at || "").slice(0, 10) });
    }
    const by = {};
    for (const r of list) { const b = by[r.type] || (by[r.type] = { type: r.type, rounds: 0, passed: 0, failed: 0, waiting: 0, withdrew: 0 });
      b.rounds++; b[r.result === "passed" ? "passed" : r.result === "failed" ? "failed" : r.result === "withdrew" ? "withdrew" : "waiting"]++; }
    const types = ROUND_TYPES.filter(t => by[t]).map(t => { const b = by[t], done = b.passed + b.failed;
      return Object.assign(b, { rate: done ? Math.round(100 * b.passed / done) : null }); });
    const drop = types.filter(b => b.failed >= 2).sort((a, b) => (a.rate - b.rate) || (b.failed - a.failed))[0] || null;
    return { total: list.length, decided: list.filter(r => r.result === "passed" || r.result === "failed").length, types, drop };
  }
  function roundStatsHtml(st, esc) {
    if (!st.total) return `<p class="meta">No rounds logged yet. Give each interview round a type and, once you hear back, a result.</p>`;
    return `<div style="overflow-x:auto;position:relative"><table class="rstat" style="border-collapse:collapse;width:100%;font-size:13px">
      <thead><tr>${["Round", "Rounds", "Passed", "Failed", "Waiting", "Pass rate"].map((h, i) => `<th scope="col" style="text-align:${i ? "right" : "left"};padding:5px 8px;border-bottom:2px solid var(--line,rgba(127,127,127,.3))">${h}</th>`).join("")}</tr></thead>
      <tbody>${st.types.map(b => `<tr>${[esc(b.type), b.rounds, b.passed, b.failed, b.waiting, b.rate == null ? "–" : b.rate + "%"].map((v, i) =>
        `<td style="text-align:${i ? "right" : "left"};padding:5px 8px;border-bottom:1px solid var(--line,rgba(127,127,127,.2))">${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="meta" style="margin:8px 0 0">${st.drop ? `You drop out most at <b>${esc(st.drop.type)}</b>: ${st.drop.failed} of ${st.drop.passed + st.drop.failed} decided rounds failed. Weigh your prep towards it.`
        : st.decided < 4 ? `${st.decided} round${st.decided === 1 ? "" : "s"} with a result so far; a pattern shows after a few more.` : "No round type stands out yet."}</p>`;
  }

  /* the card for your nearest interview (prep/interview_prep.py works it out), drawn the same on the PC and the phone */
  function interviewPrepHtml(b, esc) {
    if (!b) return "";
    const when = b.days === 0 ? "today" : b.days === 1 ? "tomorrow" : `in ${b.days} days`;
    const dt = new Date(b.at).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    const sec = (h, body) => body ? `<div style="margin:8px 0 0"><div class="meta" style="font-weight:600">${h}</div>${body}</div>` : "";
    const ul = xs => xs.length ? `<ul style="margin:2px 0;padding-left:18px">${xs.join("")}</ul>` : "";
    return `<div class="card" id="ivPrep"><h4 style="margin:0">Interview ${when}: ${esc(b.company)}</h4>
      <p class="meta" style="margin:2px 0 0">${esc(b.kind)}${b.round && b.round !== b.kind ? ` (${esc(b.round)})` : ""} · ${esc(dt)}${b.title ? " · " + esc(b.title) : ""}</p>
      <p style="margin:8px 0 0">Until then, each day: your missed reviews first, one weak topic, and one of their known questions.</p>
      ${sec("Likely topics, weakest first", ul(b.topics.map(t => `<li>${esc(t.title)} <span class="meta">· ${esc(t.level)}${t.weak ? " · slipping" : ""}${t.why.length ? ": " + t.why.map(esc).join("; ") : ""}</span></li>`)))}
      ${sec(`Their known questions you haven't solved${b.list_window === "six-months" ? " (last six months)" : ""}`, ul(b.questions.map(q => `<li><a href="https://leetcode.com/problems/${esc(q.slug)}/" target="_blank" rel="noopener">${esc(q.title)}</a> <span class="meta">· ${esc(q.difficulty || "")}</span></li>`)))}
      ${sec("Reviews you missed lately", ul(b.missed.map(m => `<li>${esc(m.title)}</li>`)))}
      ${sec(`What you were asked at ${esc(b.company)} before`, ul(b.asked.map(a => `<li>${esc(a)}</li>`)))}
      ${sec("Also for this company", ul(b.company_topics.map(t => `<li>${esc(t.title)}</li>`)))}
      ${(b.pitch || []).map(p => `<details style="margin:8px 0 0"><summary class="meta" style="font-weight:600">${esc(p.kind === "Why this company" ? "Why " + (p.company || b.company) : "Your " + p.kind)}</summary><p style="white-space:pre-wrap;margin:4px 0 0">${esc(p.text || "")}</p></details>`).join("")}
      ${b.more ? `<p class="meta" style="margin:8px 0 0">And ${b.more} more interview${b.more === 1 ? "" : "s"} in the next two weeks.</p>` : ""}</div>`;
  }

  /* outreach: referral requests, recruiter notes and cold messages you send yourself (nothing is ever sent by the app).
     One follow-up after a few days, then the request is left alone; stats by channel. Shared by the PC and the phone. */
  const OUT_FOLLOW_DAYS = 4, OUT_QUIET_DAYS = 14;
  const OUT_TEMPLATES = {
    referral: "Hi {name}, hope you're doing well. I'm applying for the {role} role at {company} ({link}). [One line on what you've built that fits the role.] Would you be open to referring me? I can send my resume and a short note for the form. Thanks either way!",
    recruiter: "Hi {name}, I'm interested in the {role} role at {company} ({link}). [Two lines: your experience and one result with a number, if you have one.] Could we talk about whether it's a fit? My resume is attached.",
    followup: "Hi {name}, just following up on my message from {sent} about the {role} role at {company}. Completely understand if now isn't a good time. Thanks!"};
  const OUT_REPLIED = ["replied", "referred", "interview", "declined"];
  const dayN = d => Math.floor(Date.parse(String(d).slice(0, 10) + "T00:00:00Z") / 864e5);
  function outreachState(r, today) {                       // what an outreach row needs now
    if (OUT_REPLIED.indexOf(r.status) >= 0 || r.status === "no reply") return r.status;
    if (!r.sent) return r.status || "sent";
    const age = dayN(today) - dayN(r.sent);
    if (r.followed_up || r.status === "followed up") return age >= OUT_QUIET_DAYS ? "no reply" : "followed up";
    return age >= OUT_QUIET_DAYS ? "no reply" : age >= OUT_FOLLOW_DAYS ? "follow up" : "sent";
  }
  function outreachDue(rows, today) { return rows.filter(r => outreachState(r, today) === "follow up"); }
  function outreachStats(rows, today) {
    const by = {};
    for (const r of rows) { const ch = r.channel || "Other", b = by[ch] || (by[ch] = { channel: ch, sent: 0, replied: 0, referred: 0, interviews: 0 });
      b.sent++; const st = outreachState(r, today);
      if (OUT_REPLIED.indexOf(st) >= 0) b.replied++; if (st === "referred" || st === "interview") b.referred++; if (st === "interview") b.interviews++; }
    return Object.values(by).sort((a, b) => b.sent - a.sent).map(b => Object.assign(b, { rate: b.sent ? Math.round(100 * b.replied / b.sent) : 0 }));
  }
  function fillTemplate(t, v) {                           // fills what's known; anything else stays for you to write
    return String(t || "").replace(/\{(name|company|role|link|sent)\}/g, (m, k) => {
      const x = k === "name" ? String(v.person || "").trim().split(/\s+/)[0] : v[k];
      return x ? String(x) : m; });
  }
  function outreachStatsHtml(st, esc) {
    if (!st.length) return `<p class="meta">Log the messages you send and this shows which channels get replies.</p>`;
    const th = (h, i) => `<th scope="col" style="text-align:${i ? "right" : "left"};padding:5px 8px;border-bottom:2px solid var(--line,rgba(127,127,127,.3))">${h}</th>`;
    const td = (v, i) => `<td style="text-align:${i ? "right" : "left"};padding:5px 8px;border-bottom:1px solid var(--line,rgba(127,127,127,.2))">${v}</td>`;
    return `<div style="overflow-x:auto;position:relative"><table style="border-collapse:collapse;width:100%;font-size:13px"><thead><tr>${["Channel", "Sent", "Replies", "Referred", "Interviews", "Reply rate"].map(th).join("")}</tr></thead>
      <tbody>${st.map(b => `<tr>${[esc(b.channel), b.sent, b.replied, b.referred, b.interviews, b.rate + "%"].map(td).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  /* when you study best, and your strong and weak topics (PC and phone). Every answer counts once: a review (or each
     question of a quiz review), a quiz or topic-quiz question, a practice attempt. Recent answers weigh more. */
  const INS_BUCKETS = [["morning", "Morning (5 am–noon)", 5, 12], ["afternoon", "Afternoon (noon–5 pm)", 12, 17],
                       ["evening", "Evening (5–10 pm)", 17, 22], ["night", "Night (10 pm–5 am)", 22, 29]];
  const INS_OK = ["recalled", "prompt"], INS_ALONE = ["alone", "hint"];
  function insBucket(at) { const h = new Date(at).getHours(), x = h < 5 ? h + 24 : h; const b = INS_BUCKETS.find(b => x >= b[2] && x < b[3]); return b ? b[0] : "night"; }
  function studyInsights(inp, now) {
    now = now ? new Date(now) : new Date();
    const ev = [];                                    // {at, topic, ok}
    for (const r of inp.reviews || []) for (const h of r.history || []) {
      if (!h.at || h.retry) continue;
      const right = h.detail && Array.isArray(h.detail.right) ? h.detail.right : null;
      if (right) right.forEach(x => ev.push({ at: h.at, topic: r.topic, ok: !!x }));
      else if (h.outcome) ev.push({ at: h.at, topic: r.topic, ok: INS_OK.indexOf(h.outcome) >= 0 });
    }
    for (const a of inp.attempts || []) {
      if (!a.at) continue;
      const right = a.quiz && Array.isArray(a.quiz.right) ? a.quiz.right : null;
      if (right) right.forEach(x => ev.push({ at: a.at, topic: a.topic, ok: !!x }));
      else if (a.result) ev.push({ at: a.at, topic: a.topic, ok: INS_ALONE.indexOf(a.result) >= 0 });
    }
    // time of day: only with enough answers, spread over two weeks, in at least two windows
    const hours = INS_BUCKETS.map(([id, label]) => ({ id, label, n: 0, ok: 0, minutes: 0 })), byId = Object.fromEntries(hours.map(b => [b.id, b]));
    for (const e of ev) { const b = byId[insBucket(e.at)]; b.n++; if (e.ok) b.ok++; }
    for (const s of inp.sessions || []) if (s.started_at) byId[insBucket(s.started_at)].minutes += +(s.focused_minutes || s.minutes || 0);
    hours.forEach(b => { b.rate = b.n ? Math.round(100 * b.ok / b.n) : null; b.minutes = Math.round(b.minutes); });
    const firstAt = ev.reduce((m, e) => Math.min(m, Date.parse(e.at)), Infinity), span = (now - firstAt) / 864e5;
    const usable = hours.filter(b => b.n >= 10);
    let time = null;
    if (ev.length >= 40 && span >= 14 && usable.length >= 2) {
      const best = usable.reduce((a, b) => b.rate > a.rate ? b : a), worst = usable.reduce((a, b) => b.rate < a.rate ? b : a);
      time = { buckets: hours, best: best.id, worst: worst.id, gap: best.rate - worst.rate };
    }
    // topics: recency-weighted share right (half weight per 30 days), with how many answers it rests on
    const tp = {};
    for (const e of ev) { if (!e.topic) continue; const w = Math.pow(0.5, Math.max(0, (now - Date.parse(e.at)) / 864e5) / 30);
      const t = tp[e.topic] || (tp[e.topic] = { key: e.topic, n: 0, w: 0, wok: 0, last: e.at }); t.n++; t.w += w; if (e.ok) t.wok += w; if (e.at > t.last) t.last = e.at; }
    const topics = Object.values(tp).map(t => ({ key: t.key, title: (inp.titles || {})[t.key] || t.key, n: t.n, score: Math.round(100 * t.wok / (t.w || 1)), last: t.last }));
    const strong = topics.filter(t => t.n >= 4 && t.score >= 75).sort((a, b) => b.score - a.score || b.n - a.n).slice(0, 5);
    const weak = topics.filter(t => t.n >= 3 && t.score < 70).sort((a, b) => a.score - b.score || b.n - a.n).slice(0, 5);
    return { answers: ev.length, time, strong, weak, topics: topics.sort((a, b) => a.score - b.score), need: Math.max(0, 40 - ev.length), span: isFinite(span) ? Math.floor(span) : 0 };
  }
  function insightsHtml(ins, esc, link) {          // link(topicKey) -> html for practising a weak topic (or "")
    const pc = v => v == null ? "–" : v + "%";
    const t = ins.time, B = t ? t.buckets : [];
    const best = t && B.find(b => b.id === t.best), worst = t && B.find(b => b.id === t.worst);
    const bar = b => `<div style="display:grid;grid-template-columns:minmax(120px,170px) 1fr 52px;gap:8px;align-items:center;margin:4px 0">
      <span style="font-size:13px">${esc(b.label)}</span><div style="background:var(--line,rgba(127,127,127,.2));border-radius:4px;height:12px" aria-hidden="true">
      <i style="display:block;height:12px;border-radius:4px;width:${b.rate == null ? 0 : b.rate}%;background:${b.id === t.best ? "#257de0" : "#8a8a8a"}"></i></div>
      <span style="font-size:13px;text-align:right">${b.n >= 10 ? pc(b.rate) : "few"}</span></div>`;
    const row = (x, i) => `<tr><td>${esc(x.label || x.title)}</td>${x.label ? `<td style="text-align:right">${x.n}</td><td style="text-align:right">${pc(x.rate)}</td><td style="text-align:right">${x.minutes}</td>`
      : `<td style="text-align:right">${x.score}%</td><td style="text-align:right">${x.n}</td>`}</tr>`;
    const list = (xs, weak) => xs.length ? `<ul style="margin:6px 0 0;padding-left:18px">${xs.map(x => `<li style="margin:4px 0">${esc(x.title)} <span class="meta">· ${x.score}% right over ${x.n} answer${x.n === 1 ? "" : "s"}</span>${weak && link ? " " + link(x.key) : ""}</li>`).join("")}</ul>` : `<p class="meta" style="margin:6px 0 0">${weak ? "None below 70% yet." : "None at 75% or more yet (each needs at least 4 answers)."}</p>`;
    return `<div id="insights">
      <h4 style="margin:0 0 4px">When you study best</h4>
      ${t ? `<p style="margin:0 0 6px">${t.gap >= 5 ? `You get <b>${t.gap} points more right</b> in the ${esc(best.id)} than in the ${esc(worst.id)}. Put new and hard topics in the ${esc(best.id)} and reviews in the ${esc(worst.id)}.` : "Your accuracy is about the same at every time of day: study whenever suits you."}</p>
        ${B.filter(b => b.n).map(bar).join("")}
        <details style="margin-top:6px"><summary class="meta">Table view</summary><table style="border-collapse:collapse;width:100%;font-size:13px"><thead><tr><th scope="col" style="text-align:left">Time</th><th scope="col" style="text-align:right">Answers</th><th scope="col" style="text-align:right">Right</th><th scope="col" style="text-align:right">Focused min</th></tr></thead><tbody>${B.map(row).join("")}</tbody></table></details>`
        : `<p class="meta" style="margin:0">Shown after about two weeks and 40 answers (reviews and quizzes), in at least two times of day. ${ins.answers} answer${ins.answers === 1 ? "" : "s"} so far.</p>`}
      <h4 style="margin:14px 0 0">Strongest topics</h4>${list(ins.strong, false)}
      <h4 style="margin:14px 0 0">Weakest topics</h4>${list(ins.weak, true)}
      ${ins.topics.length ? `<details style="margin-top:8px"><summary class="meta">All ${ins.topics.length} topics with answers</summary><table style="border-collapse:collapse;width:100%;font-size:13px"><thead><tr><th scope="col" style="text-align:left">Topic</th><th scope="col" style="text-align:right">Right</th><th scope="col" style="text-align:right">Answers</th></tr></thead><tbody>${ins.topics.map(row).join("")}</tbody></table></details>` : ""}
      <p class="meta" style="font-size:12px;margin:8px 0 0">Recent answers count more (half as much after 30 days).</p></div>`;
  }

  /* "Tell me about yourself" and "Why this company?": a scaffold to fill in your own words, and a check of the
     length when spoken (about 150 words a minute) and the parts interviewers listen for. Shared by the PC and phone. */
  const PITCH = {
    "60-second intro": { words: [110, 170], scaffold: "Present: I'm a [role] who [what you build or do, in one line].\nPast: [one result you're proud of, with a number] at [where], and [one more highlight from a project or story].\nFuture: I'm looking for [the kind of role and team], which is why this one fits." },
    "2-minute intro": { words: [230, 330], scaffold: "Present: I'm a [role] working on [area]. Day to day I [what you do].\nPast: I started [how you got into it]. At [where] I [a result with a number]. In [project] I [what you built and the hard part].\nWhat I'm good at: [two strengths, each with a quick example].\nFuture: next I want [the kind of work], so [why this role and team]." },
    "Why this company": { words: [60, 130], scaffold: "Why them: [something specific they build or a problem they solve, from the posting or their site].\nWhy me: I've [related thing you've done], so I can [how you'd help].\nWhy now: [what you want to learn or grow into there]." }};
  function pitchCheck(text, kind) {
    const k = PITCH[kind] || PITCH["60-second intro"], t = String(text || "").trim();
    const words = t ? t.split(/\s+/).length : 0, seconds = Math.round(words / 150 * 60), notes = [];
    if (/\[[^\]]+\]/.test(t)) notes.push("Some [brackets] are still to fill in.");
    if (words && words < k.words[0]) notes.push(`A bit short: aim for ${k.words[0]}–${k.words[1]} words.`);
    if (words > k.words[1]) notes.push(`Too long to say comfortably: cut to ${k.words[1]} words or fewer.`);
    if (words && !/\d/.test(t)) notes.push("Add one result with a number (users, speed, money, time saved).");
    if (kind === "Why this company") { if (words && !/\b(you|your|they|their|team|product|company)\b/i.test(t)) notes.push("Say something specific about them, not only about you."); }
    else if (words && !/\b(look(ing)? for|next|want|hope|excited|role)\b/i.test(t)) notes.push("End with what you want next and why this role.");
    return { words, seconds, target: k.words, notes, ok: !!words && !notes.length };
  }
  function pitchFor(rows, company) {             // for an interview card: your latest intro and the note for that company
    const by = (k, f) => (rows || []).filter(r => r.type === "pitch" && r.kind === k && (r.text || "").trim() && (!f || f(r)))
      .sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")))[0];
    const c = String(company || "").trim().toLowerCase();
    return [by("60-second intro") || by("2-minute intro"), c && by("Why this company", r => String(r.company || "").trim().toLowerCase() === c)].filter(Boolean);
  }
  function pitchCheckHtml(c, esc) {
    if (!c.words) return `<p class="meta" style="margin:4px 0 0">Aim for ${c.target[0]}–${c.target[1]} words (about ${Math.round(c.target[0] / 150 * 60)}–${Math.round(c.target[1] / 150 * 60)} seconds spoken).</p>`;
    return `<p class="meta" style="margin:4px 0 0">${c.words} words · about ${c.seconds} seconds spoken${c.ok ? " · reads well" : ""}</p>${c.notes.length ? `<ul class="meta" style="margin:2px 0 0;padding-left:18px">${c.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}`;
  }

  /* prep vs interview results: each kind of round is matched to a readiness area; where your real results and the
     readiness level disagree, it says so and offers to add that area's weakest topics to your plan (only on Accept). */
  const ROUND_AREA = { "Online assessment": ["sde", "dsa"], "Coding / DSA": ["sde", "dsa"], "Low-level design": ["sde", "backend"],
    "Take-home": ["sde", "backend"], "System design": ["sde", "design"], "AI system design": ["ai", "aisd"],
    "Project deep dive": ["sde", "comms"], "Behavioural / HR": ["sde", "comms"], "Hiring manager": ["sde", "comms"] };
  function prepVsResults(readiness, stats, decided) {     // decided: {"role/area:kind": "accepted"|"dismissed"}
    const out = [];
    for (const t of (stats && stats.types) || []) {
      const m = ROUND_AREA[t.type], n = t.passed + t.failed; if (!m || n < 2) continue;
      const role = (readiness || []).find(r => r.id === m[0]), area = role && role.areas.find(a => a.id === m[1]);
      if (!area || area.level == null) continue;
      const rate = t.passed / n, id = `${m[0]}/${m[1]}:${t.type}`;
      if ((decided || {})[id]) continue;
      let verdict = null;
      if (area.level >= 2.5 && rate < 0.5) verdict = "over";
      else if (area.level < 1.5 && rate >= 0.75) verdict = "under";
      if (!verdict) continue;
      out.push({ id, kind: t.type, area: area.id, role: role.id, areaTitle: area.title, label: area.label, passed: t.passed, n, verdict,
        gaps: (area.gaps || []).slice(0, 2),
        text: verdict === "over" ? `${area.title} readiness says ${String(area.label).toLowerCase()}, but you passed ${t.passed} of ${n} ${t.type.toLowerCase()} rounds. The interviews are the better signal: test it again and work on its weakest topics.`
          : `You passed ${t.passed} of ${n} ${t.type.toLowerCase()} rounds while ${area.title} readiness still says ${String(area.label).toLowerCase()}. Log a timed attempt or a recall test so readiness catches up.` });
    }
    return out;
  }
  function prepVsResultsHtml(xs, esc) {
    if (!xs.length) return "";
    return `<div class="card" id="calCard"><h4>Prep vs your interview results</h4>${xs.map(x => `<div style="margin:8px 0;padding-top:6px;border-top:1px solid var(--line,rgba(127,127,127,.2))">
      <p style="margin:0">${esc(x.text)}</p>${x.verdict === "over" && x.gaps.length ? `<p class="meta" style="margin:4px 0 0">Accept adds to your plan: ${x.gaps.map(g => esc(g.title)).join(", ")}.</p>` : ""}
      <div class="actions" style="margin-top:6px">${x.verdict === "over" && x.gaps.length ? `<button class="primary" data-calok="${esc(x.id)}">Accept</button>` : `<button data-calok="${esc(x.id)}">Got it</button>`}<button class="ghost" data-calno="${esc(x.id)}">Dismiss</button></div></div>`).join("")}</div>`;
  }

  root.Today = { ROUND_AREA, prepVsResults, prepVsResultsHtml, PITCH, pitchCheck, pitchFor, pitchCheckHtml, studyInsights, insightsHtml, withNotes, OUT_TEMPLATES, OUT_FOLLOW_DAYS, outreachState, outreachDue, outreachStats, outreachStatsHtml, fillTemplate, interviewPrepHtml, ROUND_TYPES, ROUND_RESULTS, roundType, roundStats, roundStatsHtml, offersHtml, monthReportHtml, rank, week, effort, dayMinutes, CAP, fsrsNext, schedule, gapDays, INTERVALS, PASSED, reviewAfter, isDue, mix, dueList, poolPick, dailyPick, poolHistory, searchStudy, searchSnippet, reviewQuestion, reviewTest, QUIZ_SIZE, normAnswer, titaOk, quizOutcome, optionOrder, pointsOutcome, TRY_FIRST, isHelpLink };
})(typeof window !== "undefined" ? window : globalThis);
