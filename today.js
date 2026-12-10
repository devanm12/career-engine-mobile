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

  root.Today = { rank, week, effort, dayMinutes, CAP, nextReview, INTERVALS };
})(typeof window !== "undefined" ? window : globalThis);
