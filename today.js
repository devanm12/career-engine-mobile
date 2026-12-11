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

  /* spaced reviews (prep/memory.py next_step, the same rules): the interval step after a review outcome */
  const INTERVALS = [1, 3, 7, 14, 30, 60];
  function nextReview(step, outcome) {
    step = Math.max(0, Math.min(+step || 0, INTERVALS.length - 1));
    if (outcome === "recalled") return Math.min(step + 1, INTERVALS.length - 1);
    if (outcome === "prompt") return step;
    if (outcome === "partial") return Math.max(step - 1, 0);
    return 0;
  }

  /* successive relearning (prep/memory.py, the same rules): a review you missed comes back once more the same day,
     until you get it; that retry doesn't move the schedule. passed = recalled alone or with a small prompt */
  const PASSED = ["recalled", "prompt"];
  function reviewAfter(r, outcome, today) {
    const retry = r.again === today, out = { retry };
    if (retry) { out.again = PASSED.indexOf(outcome) >= 0 ? null : today; return out; }
    out.step = nextReview(r.step || 0, outcome);
    out.again = PASSED.indexOf(outcome) >= 0 ? null : today;
    return out;
  }
  const isDue = (r, today) => !r.pending && ((r.due || "") <= today || r.again === today);   // pending: waiting for the PC's marks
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

  root.Today = { rank, week, effort, dayMinutes, CAP, nextReview, INTERVALS, PASSED, reviewAfter, isDue, reviewQuestion, reviewTest, QUIZ_SIZE, normAnswer, titaOk, quizOutcome, optionOrder, pointsOutcome, TRY_FIRST, isHelpLink };
})(typeof window !== "undefined" ? window : globalThis);
