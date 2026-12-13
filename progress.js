/* Your progress, worked out from your own records: each topic's level (evidence), the study path's state, and what
   builds on them. The same rules as the PC's Python (prep/memory.py: evidence_from, catalog_from, ref_topics,
   study_path), so a phone with no PC can work them out itself (docs/CLOUD_MULTIUSER_PLAN.md, v1.5.0). The self-test runs
   both on the same data and they must agree.

   Progress.evidence(inp, now, asOf) -> {topic key: {key, track, title, level, why, confidence, counts, mode}}
     inp: {tracks, neetcode, progress: {item: {status}}, tasks: [{id, topic, item}], sessions, attempts, reviews,
           confidences: {topic key: 1-5}}
     now: a Date (default: now); asOf: count only what had happened by `now`
   Progress.studyPath(pathDoc, ev) -> path.json with each lane's current stage and each stage's levels
   Progress.pathNext(path) -> the topic keys of each lane's current stage */
(function (root) {
  "use strict";
  const DONE = ["done", "needs revision"];
  const PASSED = ["recalled", "prompt"];
  const RECALL_TESTS = 3;
  const PATH_DONE = ["practicing", "competent", "strong"];
  const DAY = 86400000;

  /* ISO text -> milliseconds (a time with no zone is UTC, as on the PC); null when empty or unreadable */
  function stamp(s) {
    if (!s) return null;
    let t = String(s).trim();
    if (/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?$/.test(t)) t += "Z";
    const ms = Date.parse(t.replace(" ", "T"));
    return Number.isNaN(ms) ? null : ms;
  }
  const isDone = (prog, item) => DONE.includes(((prog || {})[item] || {}).status);
  const solvedAlone = a => a.result === "alone" && Number(a.ai_level || 0) <= 1;
  const plural = (n, w) => `${n} ${w}${n !== 1 ? "s" : ""}`;

  function catalog(tracks, neetcode) {
    const out = [];
    for (const t of tracks) {
      for (const top of t.topics) out.push({ key: `${t.id}/${top.id}`, track: t.id, title: top.title });
      if (t.with_problems) {
        const pats = [...new Set((neetcode || []).filter(p => p.pattern).map(p => p.pattern))].sort();
        for (const p of pats) out.push({ key: `${t.id}/p:${p}`, track: t.id, title: p });
      }
    }
    return out;
  }

  function refTopics(tracks, neetcode) {
    const m = {};
    for (const p of neetcode || []) if (p.pattern && !(("lc:" + p.slug) in m)) m["lc:" + p.slug] = `dsa/p:${p.pattern}`;
    for (const t of tracks) for (const top of t.topics) for (const it of top.items) {
      const k = `${t.id}/${it.id}`;
      if (!(k in m)) m[k] = `${t.id}/${top.id}`;
    }
    return m;
  }

  function evidence(inp, now, asOf) {
    const nowMs = (now instanceof Date ? now : now ? new Date(now) : new Date()).getTime();
    const late = asOf ? at => { const s = stamp(at); return s !== null && s > nowMs; } : () => false;
    const cat = catalog(inp.tracks, inp.neetcode), refs = refTopics(inp.tracks, inp.neetcode);
    const ofRef = ref => ref ? (refs[ref] || "") : "";
    const ev = {};
    for (const t of cat) ev[t.key] = { learning: 0, attempts: 0, alone: new Set(), explain: 0, passed_late: 0, failed_recent: 0,
                                       read: 0, total: 0, mode: "", passed: new Set() };
    const prog = inp.progress || {};
    for (const t of inp.tracks) for (const top of t.topics) {
      const e = ev[`${t.id}/${top.id}`];
      const done = top.items.filter(it => isDone(prog, `${t.id}/${it.id}`)).length;
      Object.assign(e, { learning: e.learning + done, read: done, total: top.items.length, mode: top.mode || "" });
    }
    const tasks = {};
    for (const t of inp.tasks || []) tasks[t.id] = t;
    for (const s of inp.sessions || []) {
      const t = tasks[s.task] || {};
      const key = t.topic ? `${s.track == null ? "None" : s.track}/${t.topic}` : ofRef(t.item || "");
      if (key in ev && !s.open && !late(s.started_at)) ev[key].learning += 1;
    }
    for (const a of inp.attempts || []) {
      const key = a.topic || ofRef(a.ref || "");
      if (!(key in ev) || late(a.at)) continue;
      ev[key].attempts += 1;
      if (solvedAlone(a)) {
        if (a.kind === "explain" || a.kind === "build") ev[key].explain += 1;
        else ev[key].alone.add(a.ref || a.id);
      }
    }
    for (const r of inp.reviews || []) {
      const key = r.topic || ofRef(r.ref || "");
      if (!(key in ev)) continue;
      const made = stamp(r.created_at);
      for (const h of r.history || []) {
        const at = stamp(h.at);
        if (at === null || (at > nowMs && asOf)) continue;
        const ok = PASSED.includes(h.outcome);
        if (ok && !h.retry) ev[key].passed.add(r.id + "|" + String(h.at).trim().slice(0, 10));   // one review counts once a day
        if (ok && made !== null && at - made >= 7 * DAY) ev[key].passed_late += 1;
        if (!ok && nowMs - at <= 30 * DAY) ev[key].failed_recent += 1;
      }
    }
    const conf = inp.confidences || {}, out = {};
    for (const t of cat) {
      const e = ev[t.key], alone = e.alone.size, reading = e.mode === "read" && e.total > 0;
      const allRead = reading && e.read >= e.total, passed = e.passed.size;
      const tested = e.passed_late && passed >= RECALL_TESTS;
      let level;
      if ((alone >= 2 || allRead) && tested) level = e.explain && !e.failed_recent ? "strong" : "competent";
      else if (e.attempts || (reading && 2 * e.read >= e.total)) level = "practicing";
      else if (e.learning) level = "learning";
      else level = "not started";
      const why = [];
      if (e.attempts) why.push(`${plural(e.attempts, "attempt")}, ${alone} solved alone`);
      else if (e.learning && !reading) why.push("read or watched: attempts are what move it on");
      if (reading) why.push(`reading is enough here: ${e.read} of ${e.total} items done`
        + (allRead ? "" : ` (${e.total - e.read} to go` + (2 * e.read >= e.total ? ")" : ", half makes it Practicing)")));
      if (passed < RECALL_TESTS && (alone >= 2 || allRead)) why.push(`${passed} of ${RECALL_TESTS} recall tests passed`);
      if (e.passed_late) why.push(`${plural(e.passed_late, "review")} passed a week or more later`);
      else if (alone || allRead) why.push("next: pass a review a week or more later");
      if (level === "competent") why.push(!e.explain ? "for strong: explain or build it alone" : "a review failed in the last 30 days");
      out[t.key] = { key: t.key, track: t.track, title: t.title, level, why: why.join("; "),
                     confidence: conf[t.key] === undefined ? null : conf[t.key],
                     counts: { learning: e.learning, attempts: e.attempts, alone, explain: e.explain, passed_late: e.passed_late,
                               failed_recent: e.failed_recent, read: e.read, items: e.total, passed },
                     mode: e.mode };
    }
    return out;
  }

  function studyPath(doc, ev) {
    const d = JSON.parse(JSON.stringify(doc));
    for (const ln of d.lanes) {
      ln.current = ln.stages.length;
      ln.stages.forEach((s, i) => {
        s.levels = {};
        for (const k of s.topics) s.levels[k] = ((ev || {})[k] || {}).level || "not started";
        s.cleared = Object.values(s.levels).every(v => PATH_DONE.includes(v)) && ln.current === ln.stages.length;
        if (!s.cleared && ln.current === ln.stages.length) ln.current = i;
      });
    }
    return d;
  }

  const pathNext = path => path.lanes.filter(ln => ln.current < ln.stages.length).flatMap(ln => ln.stages[ln.current].topics);

  /* ---------- plan to a target date (prep/target.py: plan_from) ---------- */
  const T = { REVIEW_SHARE: 0.15, PRACTICE: 1.25, ITEM_MIN: 30, PROBLEM_MIN: 45, MIN_TOPIC_H: 1.0, MAX_WEEKS: 104 };
  const r1 = x => Math.floor(x * 10 + 0.5) / 10;              // halves up, as the PC's r1()
  // calendar days as UTC midnights, so no time zone can shift them
  const dayMs = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const dayStr = ms => new Date(ms).toISOString().slice(0, 10);
  const weekday = ms => (new Date(ms).getUTCDay() + 6) % 7;   // Monday 0, as Python's weekday()

  function hoursLeft(tracks, neetcode, prog, solvedRefs) {
    const solved = new Set(solvedRefs || []), out = {};
    for (const t of tracks) for (const top of t.topics) {
      const mins = top.items.filter(it => !isDone(prog, `${t.id}/${it.id}`)).reduce((n, it) => n + (it.minutes || T.ITEM_MIN), 0);
      out[`${t.id}/${top.id}`] = mins * T.PRACTICE / 60;
    }
    for (const p of neetcode || []) if (p.pattern) {
      const k = `dsa/p:${p.pattern}`, left = !(isDone(prog, "lc:" + p.slug) || solved.has("lc:" + p.slug));
      out[k] = (out[k] || 0) + (left ? T.PROBLEM_MIN / 60 : 0);
    }
    return out;
  }

  function targetPlan(inp) {
    const t = inp.target || {};
    if (!t.date) return { set: false };
    const today = dayMs(inp.today), end = dayMs(t.date), daysLeft = Math.round((end - today) / DAY);
    const weekly = t.hours * (1 - T.REVIEW_SHARE), weeksLeft = Math.max(0, Math.ceil(daysLeft / 7));
    const base = { set: true, date: t.date, hours: t.hours, days_left: daysLeft, weeks_left: weeksLeft,
                   study_hours: r1(weekly), review_share: T.REVIEW_SHARE };
    if (daysLeft <= 0) return Object.assign(base, { status: "passed", weeks: [], need: 0, have: 0, fits: false, drop: [], remaining: 0 });
    const titles = {}, optional = new Set();
    for (const tr of inp.tracks) for (const top of tr.topics) {
      const k = `${tr.id}/${top.id}`;
      titles[k] = top.title;
      if ((top.title || "").toLowerCase().includes("(optional)")) optional.add(k);
    }
    for (const c of catalog(inp.tracks, inp.neetcode)) if (!(c.key in titles)) titles[c.key] = c.title;
    const hours = hoursLeft(inp.tracks, inp.neetcode, inp.progress, inp.solved), path = inp.path, queues = {};
    for (const ln of path.lanes) {
      const q = [], seen = new Set();
      for (const s of ln.stages.slice(ln.current)) for (const k of s.topics) {
        if (seen.has(k) || PATH_DONE.includes((s.levels || {})[k])) continue;
        seen.add(k);
        q.push({ key: k, title: k in titles ? titles[k] : k, lane: ln.id, stage: s.title,
                 hours: r1(Math.max(T.MIN_TOPIC_H, hours[k] || 0)), optional: optional.has(k) });
      }
      queues[ln.id] = q;
    }
    const focus = inp.focus || {}, ftracks = focus.tracks || [];
    if (ftracks.length) for (const q of Object.values(queues)) for (const x of q) if (ftracks.includes(x.key.split("/")[0])) x.for = focus.company;
    let need = 0;
    for (const q of Object.values(queues)) for (const x of q) need += x.hours;
    const have = weekly * daysLeft / 7;
    const sess = inp.sessions || {}, w = {};
    for (const ln of path.lanes) w[ln.id] = sess[ln.id.toLowerCase()] || 0;
    if (!(Object.values(w).reduce((a, b) => a + b, 0) > 0)) for (const ln of path.lanes) w[ln.id] = 1.0;
    const order = [], used = {}, qs = {};
    for (const k of Object.keys(queues)) { used[k] = 0; qs[k] = queues[k].slice(); }
    const lt = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
    while (Object.values(qs).some(q => q.length)) {
      let lane = null, best = null;
      for (const k of Object.keys(qs)) {
        if (!qs[k].length) continue;
        const key = [used[k] / (w[k] || 1e-9), k];
        if (best === null || lt(key, best)) { best = key; lane = k; }
      }
      const x = qs[lane].shift();
      used[lane] += x.hours;
      order.push(x);
    }
    if (ftracks.length) {
      const a = order.filter(x => x.for), b = order.filter(x => !x.for);
      order.splice(0, order.length, ...a, ...b);
    }
    const weeks = [];
    let i = 0, left = null, start = today;
    while (i < order.length && weeks.length < T.MAX_WEEKS) {
      const monday = start + (7 - weekday(start)) * DAY;
      const wkEnd = start < end ? Math.min(monday, end) : monday;
      let budget = weekly * Math.round((wkEnd - start) / DAY) / 7;
      const items = [];
      while (i < order.length && budget > 0.05) {
        const x = order[i];
        if (left === null && budget < 0.25) break;
        const rest = left === null ? x.hours : left;
        const take = rest - budget < 0.25 ? rest : budget;
        const it = { key: x.key, title: x.title, lane: x.lane, stage: x.stage, optional: x.optional, hours: r1(take) };
        if (x.for) it.for = x.for;
        items.push(it);
        budget -= take;
        if (rest - take <= 0.05) { i += 1; left = null; } else left = rest - take;
      }
      weeks.push({ start: dayStr(start), end: dayStr(wkEnd - DAY), after_target: start >= end,
                   hours: r1(items.reduce((n, x) => n + x.hours, 0)), topics: items });
      start = wkEnd;
    }
    const fits = need <= have + 0.05;
    const out = Object.assign(base, { need: r1(need), have: r1(have), fits, remaining: order.length, weeks,
                                      status: fits ? "on track" : "behind" });
    if (!fits) {
      const drop = [];
      let short = need - have;
      const opts = order.filter(x => x.optional).sort((a, b) => b.hours - a.hours);
      for (const x of opts) {
        if (short <= 0) break;
        drop.push({ key: x.key, title: x.title, hours: x.hours });
        short -= x.hours;
      }
      out.drop = drop;
      out.drop_fits = short <= 0.05;
      out.hours_needed = Math.ceil(need / (1 - T.REVIEW_SHARE) / (daysLeft / 7));
      out.date_needed = dayStr(today + Math.ceil(need / weekly * 7) * DAY);
    } else out.drop = [];
    return out;
  }

  /* ---------- the monthly report (prep/report.py: month_from) ---------- */
  const LEVELS = ["not started", "learning", "practicing", "competent", "strong"];
  const RESPONSES = ["Interview", "Offer", "Rejected"];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const pad = n => String(n).padStart(2, "0");
  // a stored time -> your local calendar day, 'YYYY-MM-DD' (as the PC's plan._local_day)
  function localDay(iso) {
    const ms = stamp(iso);
    if (ms === null) return null;
    const d = new Date(ms);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  const localMidnight = day => new Date(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));   // a local day's start, as a Date

  function monthBounds(ym) {
    const y = +ym.slice(0, 4), m = +ym.slice(5, 7);
    if (!(y >= 2000 && y <= 2100 && m >= 1 && m <= 12)) throw new Error("month must look like 2026-12");
    const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
    return { y, m, start: `${y}-${pad(m)}-01`, end: `${ny}-${pad(nm)}-01` };
  }

  function monthReport(inp, ym, today, now) {
    const b = monthBounds(ym), start = b.start, end = b.end;
    const inm = iso => { const d = localDay(iso || ""); return d !== null && start <= d && d < end; };
    const tracks = {};
    for (const s of inp.sessions || []) {
      if (s.open || !inm(s.started_at)) continue;
      const k = s.track || "other";
      tracks[k] = (tracks[k] || 0) + (parseInt(s.minutes || 0, 10) || 0);
    }
    const order = {};
    LEVELS.forEach((lv, i) => { order[lv] = i; });
    const nowD = now instanceof Date ? now : new Date(now);
    const atEnd = new Date(Math.min(localMidnight(end).getTime(), nowD.getTime()));
    const before = evidence(inp.evidence, localMidnight(start), true), after = evidence(inp.evidence, atEnd, true);
    const lvOf = (m, k) => (m[k] || {}).level || "not started";
    const moved = Object.entries(after).filter(([k, e]) => (order[e.level] || 0) > (order[lvOf(before, k)] || 0))
      .map(([k, e]) => ({ key: k, title: e.title || k, from: lvOf(before, k), to: e.level }));
    moved.sort((x, y) => (order[y.to] - order[x.to]) || (x.title < y.title ? -1 : x.title > y.title ? 1 : 0));
    const weeks = {};
    const add = (iso, right) => {
      const d = localDay(iso || "");
      if (d === null || !(start <= d && d < end) || !right || !right.length) return;
      const dm = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
      const mon = new Date(dm - ((new Date(dm).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
      const wk = mon < start ? start : mon;
      const w = weeks[wk] || (weeks[wk] = [0, 0]);
      w[0] += right.filter(x => x).length;
      w[1] += right.length;
    };
    let done = 0, known = 0, onTime = 0;
    for (const r of inp.reviews || []) for (const h of r.history || []) {
      if (!inm(h.at)) continue;
      add(h.at, h.right);
      if (h.retry) continue;
      done += 1;
      if (h.due) { known += 1; onTime += localDay(h.at) <= h.due ? 1 : 0; }
    }
    for (const a of inp.attempts || []) if (a.quiz && a.quiz.right && a.quiz.right.length) add(a.at, a.quiz.right);
    const wkeys = Object.keys(weeks).sort();
    const jobs = { applied: 0, replies: 0, interviews: 0, offers: 0 };
    for (const row of inp.status || []) {
      if (!inm(row.at)) continue;
      jobs.applied += row.status === "Applied" ? 1 : 0;
      jobs.replies += RESPONSES.includes(row.status) ? 1 : 0;
      jobs.interviews += row.status === "Interview" ? 1 : 0;
      jobs.offers += row.status === "Offer" ? 1 : 0;
    }
    const tsorted = {};
    for (const [k, v] of Object.entries(tracks).sort((x, y) => y[1] - x[1])) tsorted[k] = v;
    const last = new Date(Date.UTC(+end.slice(0, 4), +end.slice(5, 7) - 1, 1) - DAY).toISOString().slice(0, 10);
    return { month: start.slice(0, 7), label: `${MONTHS[b.m - 1]} ${b.y}`, start, end: last, partial: start <= today && today < end,
             minutes: Object.values(tracks).reduce((x, y) => x + y, 0), tracks: tsorted, moved,
             quiz: { right: wkeys.reduce((n, k) => n + weeks[k][0], 0), total: wkeys.reduce((n, k) => n + weeks[k][1], 0),
                     weeks: wkeys.map(k => ({ start: k, right: weeks[k][0], total: weeks[k][1] })) },
             reviews: { done, known, on_time: onTime }, jobs };
  }

  /* ---------- readiness per role and area (prep/library.py: readiness_from) ---------- */
  const NUM = { "not started": 0, learning: 1, practicing: 2, competent: 3, strong: 4 };
  const LABEL = ["Not started", "Learning", "Practicing", "Competent", "Strong"];
  const rnd = (x, n) => Math.floor(x * 10 ** n + 0.5) / 10 ** n;

  function areaKeys(patterns, catKeys) {
    const out = [];
    for (const p of patterns) for (const k of catKeys)
      if ((p.endsWith("*") ? k.startsWith(p.slice(0, -1)) : k === p) && !out.includes(k)) out.push(k);
    return out;
  }

  function comms(inp, atMost) {
    const before = at => { if (atMost === null) return true; const t = stamp(at); return t === null || t <= atMost; };
    const att = (inp.attempts || []).filter(a => before(a.at));
    const explains = att.filter(a => a.kind === "explain" && solvedAlone(a)).length;
    const mocks = att.filter(a => (a.topic || "").startsWith("practice/") || ((a.source || {}).type === "boss")).length;
    const stories = (inp.stories || []).filter(before).length;
    const score = explains + mocks > 0 ? Math.min(4.0, explains * 0.4 + mocks * 0.6 + stories * 0.3) : null;
    return [score, { "explanations alone": explains, "mocks and boss rounds": mocks, "complete stories": stories }];
  }

  function readiness(inp, now) {
    const nowD = now instanceof Date ? now : new Date(now), week = new Date(nowD.getTime() - 7 * DAY);
    const ev = evidence(inp, nowD), old = evidence(inp, week, true);
    const catKeys = catalog(inp.tracks, inp.neetcode).map(t => t.key), refs = refTopics(inp.tracks, inp.neetcode);
    const ofRef = ref => ref ? (refs[ref] || "") : "";
    const nxt = pathNext(studyPath(inp.path, ev));
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    return inp.areas.map(role => ({ id: role.id, title: role.title, areas: role.areas.map(ar => {
      const keys = areaKeys(ar.topics, catKeys), ks = new Set(keys);
      const lv = keys.map(k => NUM[ev[k].level]), lvOld = keys.map(k => NUM[old[k].level]);
      let level = lv.some(x => x >= 2) ? rnd(avg(lv), 2) : null, was = lvOld.some(x => x >= 2) ? rnd(avg(lvOld), 2) : null, detail = {};
      if (ar.communication) { [level, detail] = comms(inp, null); was = comms(inp, week.getTime())[0]; }
      const mine = (inp.attempts || []).filter(a => ks.has(a.topic || ofRef(a.ref || "")));
      const hist = [];
      for (const r of inp.reviews || []) if (ks.has(r.topic || ofRef(r.ref || ""))) for (const h of r.history || []) if (h.at) hist.push(h.at);
      const kinds = {};
      for (const a of mine) kinds[a.kind || "problem"] = (kinds[a.kind || "problem"] || 0) + 1;
      const confs = keys.map(k => ev[k].confidence).filter(c => c);
      const pos = k => { const i = nxt.indexOf(k); return i < 0 ? 99 : i; };
      const gaps = keys.slice().sort((x, y) => (NUM[ev[x].level] - NUM[ev[y].level]) || (pos(x) - pos(y))).slice(0, 2);
      const step = nxt.find(k => ks.has(k)) || gaps[0] || null;
      const changes = keys.filter(k => ev[k].level !== old[k].level).map(k => `${ev[k].title}: ${old[k].level} → ${ev[k].level}`);
      const last = mine.map(a => a.at || "").concat(hist, [""]).reduce((x, y) => (y > x ? y : x), "") || null;
      return { id: ar.id, title: ar.title, level, was,
               label: level !== null ? (level < 1 ? "Just started" : LABEL[Math.trunc(level)]) : "Not assessed",
               tested: lv.filter(x => x >= 2).length, confidence: confs.length ? rnd(avg(confs), 1) : null, last,
               assessments: Object.assign({ attempts: mine.length, kinds, reviews: hist.length }, detail),
               gaps: gaps.map(k => ({ key: k, title: ev[k].title, level: ev[k].level })),
               next: step ? { key: step, title: ev[step].title } : null, changes: changes.slice(0, 6), topics: keys.length };
    }) }));
  }

  /* ---------- Today's suggestions and the skill tree's "Train" (prep/plan.py: candidates, train_preview) ----------
     studyTracks: the Study tab's tracks (topics with key and watch; items with item, title, links, minutes) */
  function nextItem(key, have, prog, studyTracks, neetcode) {
    const i = key.indexOf("/"), track = key.slice(0, i), topic = key.slice(i + 1);
    if (topic.startsWith("p:")) {
      for (const p of neetcode || []) {
        const iid = "lc:" + p.slug;
        if (p.pattern === topic.slice(2) && !isDone(prog, iid) && !have.has(iid)) {
          const links = [["LeetCode", `https://leetcode.com/problems/${p.slug}/`]].concat(p.video ? [["NeetCode video", p.video]] : []);
          return { title: p.title, track, topic, item: iid, kind: "coding",
                   difficulty: { Easy: "easy", Hard: "hard" }[p.difficulty] || "medium",
                   minutes: { Easy: 20, Hard: 60 }[p.difficulty] || 40, links };
        }
      }
      return null;
    }
    const tr = studyTracks.find(t => t.id === track), top = tr && tr.topics.find(x => x.key === key);
    for (const it of top ? top.items : []) {
      if (isDone(prog, it.item) || have.has(it.item)) continue;
      const links = (it.links || []).map(([x, u]) => [x, u]), us = links.map(l => l[1]).join(" ");
      return { title: it.title, track, topic, item: it.item, links,
               kind: us.includes("leetcode.com") ? "coding" : us.includes("youtube.com") ? "watching" : "reading",
               minutes: parseInt(it.minutes || 30, 10) };
    }
    return null;
  }

  function candidates(inp, perTrack) {
    perTrack = perTrack || 3;
    const prog = inp.progress || {}, have = new Set((inp.tasks || []).map(t => t.item).filter(Boolean)), out = [];
    const ids = new Set(inp.tracks.map(t => t.id));                  // the curriculum's tracks only (not "from your jobs")
    for (const tr of inp.studyTracks.filter(t => ids.has(t.id))) {
      let n = 0;
      for (const top of tr.topics) for (const it of top.items) {
        if (n >= perTrack || isDone(prog, it.item) || have.has(it.item)) continue;
        const links = (it.links || []).map(([x, u]) => [x, u]);
        const video = links.some(l => l[1].includes("youtube.com")), coding = links.map(l => l[1]).join(" ").includes("leetcode.com");
        out.push({ id: "c:" + it.item, candidate: true, aim: "software", track: tr.id, topic: top.key.slice(top.key.indexOf("/") + 1),
                   item: it.item, title: it.title, kind: coding ? "coding" : video ? "watching" : "reading",
                   minutes: parseInt(it.minutes || 30, 10), difficulty: "medium", priority: "normal", status: "backlog",
                   links: links.concat((top.watch || []).slice(0, 1).map(([x, u]) => [x, u])), order: n });
        n += 1;
      }
    }
    const seen = new Set(out.map(c => c.item));
    for (const key of inp.pathNext || []) {
      const nxt = nextItem(key, have, prog, inp.studyTracks, inp.neetcode);
      if (!nxt) continue;
      if (seen.has(nxt.item)) { out.find(c => c.item === nxt.item).path = true; continue; }
      seen.add(nxt.item);
      out.push(Object.assign({}, nxt, { id: "c:" + nxt.item, candidate: true, aim: "software", minutes: nxt.minutes === undefined ? 30 : nxt.minutes,
                                        difficulty: nxt.difficulty || "medium", priority: "normal", status: "backlog", order: 0, path: true }));
    }
    return out;
  }

  function trainPreview(inp, perTopic) {
    perTopic = perTopic || 3;
    const prog = inp.progress || {}, out = {};
    const have = (inp.tasks || []).filter(t => !["done", "rejected"].includes(t.status)).map(t => t.item);
    for (const t of catalog(inp.tracks, inp.neetcode)) {
      const seen = new Set(have), items = [];
      while (items.length < perTopic) {
        const nxt = nextItem(t.key, seen, prog, inp.studyTracks, inp.neetcode);
        if (!nxt) break;
        items.push(nxt); seen.add(nxt.item);
      }
      if (items.length) out[t.key] = items;
    }
    return out;
  }

  /* weak spots (library.py weak_from): failed recall tests (30 days), attempts that needed help and the mistakes
     logged (60 days), interviews that went badly or unsure; weighted by jobs naming the track (a member has none) */
  const ERRORS = { pattern: "Didn't recognise the pattern", concept: "Conceptual misunderstanding", approach: "Wrong algorithm or approach",
    complexity: "Complexity analysis", implementation: "Implementation error", edge: "Edge case missed", debugging: "Debugging difficulty",
    language: "Python syntax or language", time: "Ran out of time", communication: "Explaining it" };
  function interviewWeak(ivs) {
    const by = new Map();
    for (const iv of ivs || []) {
      if (iv.went !== "bad" && iv.went !== "unsure") continue;
      for (const k of iv.topics || []) {
        if (!by.has(k)) by.set(k, { topic: k, bad: 0, unsure: 0 });
        by.get(k)[iv.went] += 1;
      }
    }
    return [...by.values()].sort((x, y) => (y.bad * 2 + y.unsure) - (x.bad * 2 + x.unsure) || (x.topic < y.topic ? -1 : x.topic > y.topic ? 1 : 0));
  }
  function weakSpots(inp, now, limit) {
    limit = limit == null ? 12 : limit;
    const nowD = now instanceof Date ? now : now ? new Date(now) : new Date(), nowMs = nowD.getTime();
    const cat = {}; for (const t of catalog(inp.tracks, inp.neetcode)) cat[t.key] = t;
    const by = new Map();
    const get = k => { if (!by.has(k)) by.set(k, { failed: 0, struggled: 0, errors: new Map(), bad: 0, unsure: 0 }); return by.get(k); };
    const recent = (at, days) => { const t = stamp(at); return t !== null && nowMs - t <= days * DAY; };
    for (const r of inp.reviews || []) {
      if (!(r.topic in cat)) continue;
      for (const h of r.history || []) if (!PASSED.includes(h.outcome) && !h.retry && recent(h.at, 30)) get(r.topic).failed += 1;
    }
    for (const a of inp.attempts || []) {
      if (!(a.topic in cat) || !recent(a.at, 60)) continue;
      const s = get(a.topic);
      if (["hints", "solution", "ai"].includes(a.result)) s.struggled += 1;
      for (const e of a.errors || []) s.errors.set(e, (s.errors.get(e) || 0) + 1);
    }
    for (const w of interviewWeak(inp.interviews)) if (w.topic in cat) Object.assign(get(w.topic), { bad: w.bad, unsure: w.unsure });
    if (!by.size) return [];
    const ev = evidence(inp, nowD), demand = inp.demand || {}, out = [];
    const pl = (n, w) => `${n} ${w}${n > 1 ? "s" : ""}`;
    for (const [k, s] of by) {
      const nErr = [...s.errors.values()].reduce((x, y) => x + y, 0);
      const score = 3 * s.failed + 2 * s.struggled + nErr + 4 * s.bad + 2 * s.unsure;
      if (!score) continue;
      const track = k.split("/")[0], jobs = demand[track] || 0, why = [];
      if (s.failed) why.push(`${pl(s.failed, "recall test")} failed in 30 days`);
      if (s.struggled) why.push(`${pl(s.struggled, "attempt")} needed help in 60 days`);
      if (s.errors.size) why.push("mistakes: " + [...s.errors.entries()].sort((x, y) => y[1] - x[1]).slice(0, 2)
        .map(([e, n]) => `${(ERRORS[e] || e).toLowerCase()} (${n})`).join(", "));
      if (s.bad || s.unsure) why.push("interviews: " + [s.bad ? `${s.bad} went badly` : "", s.unsure ? `${s.unsure} unsure` : ""].filter(Boolean).join(", "));
      out.push({ topic: k, title: cat[k].title, track, level: (ev[k] || {}).level || "not started", score, jobs,
        rank: Math.floor(score * (1 + Math.min(jobs, 50) / 25) * 100 + 0.5) / 100, why });
    }
    out.sort((x, y) => y.rank - x.rank || (x.title < y.title ? -1 : x.title > y.title ? 1 : 0));
    return out.slice(0, limit);
  }

  root.Progress = { weakSpots, candidates, trainPreview, readiness, monthReport, localDay, evidence, studyPath, pathNext, targetPlan, hoursLeft, r1, catalog, refTopics, stamp, solvedAlone, PATH_DONE, RECALL_TESTS };
})(typeof window !== "undefined" ? window : globalThis);
