/* The game layer (GAME_PLAN.md): XP, levels, stats, coins, streaks, morale and the hero's age, all worked out from
   your records (sessions, attempts, reviews, topic evidence) plus a few game rows (claims, purchases). Loaded by both
   the PC dashboard (/game.js) and the phone, so the two always agree. Nothing here changes your real records.

   Game.compute(input, now) -> {xp, level, levelXp, nextXp, coins, earned, spent, stats, streak, morale, age, ...}
   input: {sessions, tasks, attempts, reviews, evidence, groups, weekly, days, rows}  (rows: prep_xp rows) */
(function (root) {
  "use strict";
  const AI_MULT = [1, 0.8, 0.5, 0.3];
  const PASSIVE = ["reading", "watching"];
  const PASSIVE_CAP = 60;                       // XP a day from reading and watching, at most
  const STAT_OF = { dsa: "strength", practice: "strength", genai: "intellect", hld: "wisdom", lld: "wisdom",
    concurrency: "agility", databases: "agility", fundamentals: "agility", stack: "agility", testing: "agility",
    security: "agility", behavioural: "charisma" };
  const STATS = ["strength", "intellect", "wisdom", "agility", "charisma", "endurance"];
  const STAT_TITLE = { strength: "Strength", intellect: "Intellect", wisdom: "Wisdom", agility: "Agility",
    charisma: "Charisma", endurance: "Endurance" };
  const STAT_FROM = { strength: "DSA and timed practice", intellect: "AI engineering", wisdom: "system design (HLD, LLD)",
    agility: "concurrency, databases, fundamentals, your stack, testing, security", charisma: "behavioural stories and explaining things",
    endurance: "weekly goals met and weeks in a row" };
  const AGES = [
    { id: "wanderer", title: "Wanderer", level: 1, competent: 0, bosses: 0, look: "sackcloth, a rope belt, a walking stick" },
    { id: "squire", title: "Squire", level: 5, competent: 0, bosses: 0, look: "leather jerkin, iron cap, short sword" },
    { id: "knight", title: "Knight", level: 12, competent: 3, bosses: 0, look: "plate armour, visor helm, spear and shield" },
    { id: "arcane", title: "Arcane Knight", level: 22, competent: 8, bosses: 1, look: "rune-etched armour, glowing cloak, staff-blade" },
    { id: "star", title: "Star Knight", level: 35, competent: 15, bosses: 3, look: "power armour, energy lance, a drone" }];

  /* total XP needed to reach a level (level 1 at 0): a gentle curve */
  const xpFor = n => n <= 1 ? 0 : Math.round(100 * Math.pow(n - 1, 1.5));
  function levelOf(xp) { let n = 1; while (xpFor(n + 1) <= xp) n++; return n; }

  const dayKey = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const localDay = iso => iso ? dayKey(new Date(iso)) : "";
  function mondayOf(day) { const d = new Date(day + "T00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dayKey(d); }
  function addDays(day, n) { const d = new Date(day + "T00:00"); d.setDate(d.getDate() + n); return dayKey(d); }
  const solvedAlone = a => a.result === "alone" && (+a.ai_level || 0) <= 1;

  const PATH_BONUS = 1.25;                            // on the recommended path: +25% XP and coins
  const PATH_DONE = ["practicing", "competent", "strong"];
  function compute(inp, now) {
    now = now || new Date();
    const today = dayKey(now);
    const tasks = new Map((inp.tasks || []).map(t => [t.id, t]));
    const groups = inp.groups || {};
    const groupOf = tr => { for (const [g, ts] of Object.entries(groups)) if ((ts || []).includes(tr)) return g; return null; };
    const goal = ((inp.weekly || {}).sessions) || {};
    const rows = inp.rows || [];
    const buys = rows.filter(r => r.id.startsWith("buy:")).map(r => Object.assign({ id: r.id }, r.data || {}));
    const log = [];                                   // [{at, xp, coins, what}] newest first, for the hero's journal
    let xp = 0, earned = 0;
    const statXp = { strength: 0, intellect: 0, wisdom: 0, agility: 0, charisma: 0, endurance: 0 };
    const add = (at, x, c, what, stat) => { xp += x; earned += c; if (stat) statXp[stat] += x; if (x || c) log.push({ at, xp: Math.round(x), coins: Math.round(c), what }); };
    const wage = at => { /* the guild rank you held then sets the coins per minute (ladders come in step 2) */
      let mult = 1; for (const b of buys) if (b.ladder === "rank" && (b.at || "") <= (at || "") && b.wage > mult) mult = b.wage; return 0.2 * mult; };

    // the recommended path (path.json): stage claims say when each stage was cleared, so whether a past session was
    // "on the path" never changes later. On-path = the lane's current stage then, or an earlier one.
    const claims = new Set(rows.filter(r => r.id.startsWith("claim:")).map(r => r.id));
    const claimAt = new Map(rows.filter(r => r.id.startsWith("claim:path:")).map(r => [r.id, (r.data || {}).at || ""]));
    const lanes = ((inp.path || {}).lanes) || [];
    const stageOf = new Map();                        // topic key -> [lane, stage index]
    lanes.forEach(ln => ln.stages.forEach((s, i) => s.topics.forEach(k => { if (!stageOf.has(k)) stageOf.set(k, [ln, i]); })));
    const onPath = (key, at) => {
      const hit = key && stageOf.get(key);
      if (!hit) return false;
      const [ln, i] = hit;
      let cur = 0;
      while (cur < ln.stages.length && (claimAt.get(`claim:path:${ln.id}:${ln.stages[cur].id}`) || "~") <= (at || "")) cur++;
      return i <= cur;
    };
    const keyOf = (track, topic) => topic ? (topic.includes("/") ? topic : `${track}/${topic}`) : "";
    let pathXp = 0;
    const boost = (on, x) => { if (on) pathXp += x * (PATH_BONUS - 1); return on ? x * PATH_BONUS : x; };

    // sessions: minutes (up to 60) x independence; reading and watching capped per day
    const passive = {}, weeks = {}, active = {};
    const ss = (inp.sessions || []).filter(s => !s.open && s.started_at).sort((a, b) => a.started_at.localeCompare(b.started_at));
    for (const s of ss) {
      const m = Math.max(0, Math.min(+s.minutes || 0, 600)), kind = (tasks.get(s.task) || {}).kind || "";
      let x = Math.min(m, 60) * (AI_MULT[+s.ai_level || 0] || 1);
      const day = localDay(s.started_at);
      if (PASSIVE.includes(kind)) { const room = Math.max(0, PASSIVE_CAP - (passive[day] || 0)); x = Math.min(x, room); passive[day] = (passive[day] || 0) + x; }
      let coins = m >= 10 ? Math.min(m, 90) * wage(s.started_at) : 0;
      const t = tasks.get(s.task) || {}, on = onPath(keyOf(t.track || s.track, t.topic), s.started_at);
      x = boost(on, x); if (on) coins *= PATH_BONUS;
      add(s.started_at, x, coins, "Session: " + (s.title || "") + (on ? " · on your path" : ""), STAT_OF[s.track] || null);
      active[day] = (active[day] || 0) + m;
      const g = groupOf(s.track), wk = mondayOf(day);
      if (g && m >= 10) { weeks[wk] = weeks[wk] || {}; weeks[wk][g] = (weeks[wk][g] || 0) + 1; }
    }
    // attempts: solving alone counts most; a retry that's now solved alone counts more
    for (const a of inp.attempts || []) {
      const stat = a.kind === "explain" ? "charisma" : STAT_OF[(a.topic || "").split("/")[0]] || STAT_OF[a.track] || null;
      const on = onPath(keyOf(a.track, a.topic), a.at), tag = on ? " · on your path" : "", P = on ? PATH_BONUS : 1;
      if (solvedAlone(a)) {
        if (a.kind === "explain" || a.kind === "build") add(a.at, boost(on, 50), 15 * P, "Explained or built alone: " + a.title + tag, stat);
        else if ((a.source || {}).type === "review") add(a.at, boost(on, 60), 15 * P, "Solved alone on a retry: " + a.title + tag, stat);
        else add(a.at, boost(on, 40), 10 * P, "Solved alone: " + a.title + tag, stat);
      } else add(a.at, boost(on, 10), 2 * P, "Attempt: " + a.title + tag, stat);
    }
    // reviews
    const reviewDays = {};
    for (const r of inp.reviews || []) for (const h of r.history || []) {
      const ok = h.outcome === "recalled" || h.outcome === "prompt";
      add(h.at, ok ? 15 : 5, ok ? 3 : 1, (ok ? "Review recalled: " : "Review: ") + r.title, STAT_OF[r.track] || null);
      reviewDays[localDay(h.at)] = true;
    }
    // topics reaching Competent / Strong: claimed once, kept even if the level later dips
    const need = [];
    let competent = 0;
    for (const e of inp.evidence || []) {
      if (e.level === "competent" || e.level === "strong") competent++;
      for (const lv of ["competent", "strong"]) {
        const id = `claim:topic:${e.key}:${lv}`;
        if ((e.level === lv || (lv === "competent" && e.level === "strong")) && !claims.has(id)) need.push(id);
      }
    }
    for (const r of rows) {
      const m = /^claim:topic:(.+):(competent|strong)$/.exec(r.id);
      if (!m) continue;
      const strong = m[2] === "strong", title = ((inp.evidence || []).find(e => e.key === m[1]) || {}).title || m[1];
      add((r.data || {}).at, strong ? 300 : 150, strong ? 100 : 50, `${title} reached ${m[2]}`, STAT_OF[m[1].split("/")[0]] || null);
    }
    // path stages cleared: in order, each claimed once (the evidence for it now, the claim's date for history)
    const evLv = new Map((inp.evidence || []).map(e => [e.key, e.level]));
    const pathState = lanes.map(ln => {
      let cur = 0, blocked = false;
      ln.stages.forEach((s, i) => {
        const id = `claim:path:${ln.id}:${s.id}`, done = s.topics.every(k => PATH_DONE.includes(evLv.get(k)));
        if (claims.has(id) && !blocked) cur = i + 1;
        else if (done && !blocked) { need.push(id); cur = i + 1; }
        else blocked = true;
      });
      return { id: ln.id, title: ln.title, current: cur, stages: ln.stages.length, stage: ln.stages[cur] || null };
    });
    for (const r of rows) {
      const m = /^claim:path:([^:]+):(.+)$/.exec(r.id);
      if (!m) continue;
      const ln = lanes.find(l => l.id === m[1]), s = ln && ln.stages.find(x => x.id === m[2]);
      add((r.data || {}).at, 120, 50, `Path stage cleared: ${s ? s.title : m[2]}`, "endurance");
    }
    // weekly goals met (each week once), and the weekly streak
    const met = wk => Object.keys(goal).length > 0 && Object.entries(goal).every(([g, n]) => ((weeks[wk] || {})[g] || 0) >= n);
    const thisWeek = mondayOf(today);
    const metWeeks = Object.keys(weeks).filter(met).sort();
    for (const wk of metWeeks) { add(addDays(wk, 6) + "T20:00:00", 100, 40, "Weekly goal met (week of " + wk + ")", "endurance"); }
    let weekly = 0;
    for (let wk = met(thisWeek) ? thisWeek : addDays(thisWeek, -7); met(wk); wk = addDays(wk, -7)) weekly++;
    // daily streak: a day with 15+ focused minutes or a review; planned rest days are skipped; freezes earned
    const days = inp.days || {}, first = Object.keys(active).concat(Object.keys(reviewDays)).sort()[0];
    let daily = 0, best = 0, freezes = 0, used = 0, goalWeeks = 0;
    if (first) {
      for (let d = first; d <= today; d = addDays(d, 1)) {
        if (new Date(d + "T00:00").getDay() === 1 && d > first && met(addDays(d, -7))) {  // a goal week just ended
          goalWeeks++; if (goalWeeks % 2 === 0) freezes = Math.min(2, freezes + 1);
        }
        const qual = (active[d] || 0) >= 15 || reviewDays[d];
        if (qual) { daily++; best = Math.max(best, daily); continue; }
        if (d === today || (days[d] || {}).type === "rest") continue;   // today isn't over; rest never breaks it
        if (daily && freezes) { freezes--; used++; continue; }
        daily = 0;
      }
    }
    // bosses (GAME_PLAN.md 6): a real challenge passed is the biggest milestone
    const BOSS_LIST = inp.bosses || [];
    for (const r of rows) { const m = /^claim:boss:(.+)$/.exec(r.id); if (!m) continue;
      const b = BOSS_LIST.find(x => x.id === m[1]); add((r.data || {}).at, 400, 150, `Boss defeated: ${b ? b.title : m[1]}`, "strength"); }
    // weekly quests (design doc 10.6): three suggestions a week; accept, swap or ignore; accepted ones pay coins
    const sessOn = ss.map(s => { const tk = tasks.get(s.task) || {}; return Object.assign({}, s, { on: onPath(keyOf(tk.track || s.track, tk.topic), s.started_at), kind: tk.kind || "", src: (tk.source || {}).type || "" }); });
    const inWk = (at, wk) => { if (!at) return false; const d = localDay(at); return d >= wk && d <= addDays(wk, 6); };
    const revHist = (inp.reviews || []).flatMap(r => (r.history || []).map(h => Object.assign({ kind: r.kind }, h)));
    const hasMistakes = (inp.reviews || []).some(r => r.kind === "mistake" && (r.status || "active") === "active");
    const QUESTS = [
      { id: "alone3", title: "Solve 3 problems on your own", need: 3, coins: 30, count: wk => (inp.attempts || []).filter(a => inWk(a.at, wk) && a.kind === "problem" && solvedAlone(a)).length },
      { id: "ai2", title: "Two AI-track sessions", need: 2, coins: 25, count: wk => sessOn.filter(s => inWk(s.started_at, wk) && groupOf(s.track) === "AI" && (+s.minutes || 0) >= 10).length },
      { id: "explain1", title: "Explain one concept without notes", need: 1, coins: 25, count: wk => (inp.attempts || []).filter(a => inWk(a.at, wk) && a.kind === "explain" && solvedAlone(a)).length },
      { id: "build1", title: "Finish one small build", need: 1, coins: 30, count: wk => (inp.attempts || []).filter(a => inWk(a.at, wk) && a.kind === "build").length },
      { id: "mistakes2", title: "Retry 2 past mistakes", need: 2, coins: 25, when: () => hasMistakes, count: wk => revHist.filter(h => h.kind === "mistake" && inWk(h.at, wk)).length },
      { id: "timed1", title: "One mock interview or timed practice", need: 1, coins: 40, count: wk => sessOn.filter(s => inWk(s.started_at, wk) && s.track === "practice").length + (inp.attempts || []).filter(a => inWk(a.at, wk) && /^practice\//.test(a.topic || "")).length },
      { id: "path3", title: "Three sessions on your study path", need: 3, coins: 25, count: wk => sessOn.filter(s => inWk(s.started_at, wk) && s.on && (+s.minutes || 0) >= 10).length },
      { id: "reviews5", title: "Do 5 reviews", need: 5, coins: 20, count: wk => revHist.filter(h => inWk(h.at, wk)).length }];
    const questRow = wk => ((rows.find(r => r.id === "quests:" + wk) || {}).data) || {};
    const offerFor = wk => {
      const r = rng("quests:" + wk), order = QUESTS.filter(q => !q.when || q.when()).map(q => [r(), q]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      const sw = new Set(questRow(wk).swapped || []);
      return order.filter(q => !sw.has(q.id)).slice(0, 3);
    };
    for (const r of rows) {
      const m = /^quests:(\d{4}-\d{2}-\d{2})$/.exec(r.id); if (!m) continue;
      for (const qid of ((r.data || {}).accepted || [])) {
        const q = QUESTS.find(x => x.id === qid), cid = `claim:quest:${m[1]}:${qid}`;
        if (q && !claims.has(cid) && q.count(m[1]) >= q.need) need.push(cid);
      }
    }
    for (const r of rows) { const m = /^claim:quest:([\d-]+):(.+)$/.exec(r.id); if (!m) continue;
      const q = QUESTS.find(x => x.id === m[2]); if (q) add((r.data || {}).at, 0, q.coins, `Quest done: ${q.title}`, null); }
    const thisWk = mondayOf(today), qr = questRow(thisWk);
    const quests = offerFor(thisWk).map(q => ({ id: q.id, title: q.title, need: q.need, coins: q.coins, have: Math.min(q.need, q.count(thisWk)),
      accepted: (qr.accepted || []).includes(q.id), done: claims.has(`claim:quest:${thisWk}:${q.id}`) }));
    // achievements (design doc 10.5): each tied to evidence, claimed once with its date; a banner and 25 coins each
    const alone = (inp.attempts || []).filter(solvedAlone);
    const refsMissed = new Set((inp.attempts || []).filter(a => !solvedAlone(a) && a.ref).map(a => a.ref));
    const ACHS = [
      ["first_session", "First real session", "A session of 15 minutes or more", () => ss.some(s => (+s.minutes || 0) >= 15)],
      ["first_week", "First goal week", "Meet your weekly sessions goal once", () => metWeeks.length > 0],
      ["streak7", "7 days in a row", "A daily streak of 7", () => best >= 7],
      ["streak14", "14 days in a row", "A daily streak of 14", () => best >= 14],
      ["streak30", "30 days in a row", "A daily streak of 30", () => best >= 30],
      ["streak60", "60 days in a row", "A daily streak of 60", () => best >= 60],
      ["streak100", "100 days in a row", "A daily streak of 100", () => best >= 100],
      ["first_alone", "Solved it alone", "Solve a problem with no hints, solution or AI", () => alone.some(a => a.kind === "problem")],
      ["comeback", "The comeback", "Solve alone something you once needed help with", () => alone.some(a => (a.source || {}).type === "review" || (a.ref && refsMissed.has(a.ref)))],
      ["first_competent", "First topic Competent", "Reach Competent in any topic", () => [...claims].some(c => c.startsWith("claim:topic:"))],
      ["first_design", "First design explained", "Explain a system design out loud, alone", () => alone.some(a => a.kind === "explain" && /^hld\//.test(a.topic || ""))],
      ["first_project", "First AI project", "Finish a build in the AI Projects topic", () => (inp.attempts || []).some(a => a.kind === "build" && /^genai\/projects/.test(a.topic || ""))],
      ["first_mock", "First mock interview", "A mock interview or timed practice", () => sessOn.some(s => s.track === "practice") || (inp.attempts || []).some(a => /^practice\//.test(a.topic || ""))],
      ["redo", "Did it without AI", "Redo alone a task you first did with AI help", () => sessOn.some(s => s.src === "verify" && (+s.ai_level || 0) <= 1)],
      ["first_boss", "First boss", "Pass a boss challenge", () => [...claims].some(c => c.startsWith("claim:boss:"))],
      ["all_bosses", "Every boss", "Pass all five boss challenges", () => BOSS_LIST.length > 0 && BOSS_LIST.every(b => claims.has("claim:boss:" + b.id))],
      ["first_applied", "First application", "Mark a job Applied", () => !!(inp.firsts || {}).applied],
      ["first_interview", "First interview", "Mark a job Interview", () => !!(inp.firsts || {}).interview]];
    const achievements = ACHS.map(([id, title, how, test]) => {
      const cid = "claim:ach:" + id, row = rows.find(r => r.id === cid);
      if (!row && test()) need.push(cid);
      if (row) add((row.data || {}).at, 0, 25, `Achievement: ${title}`, null);
      return { id, title, how, at: row ? (row.data || {}).at : null };
    });
    // stats
    const ev = inp.evidence || [];
    const stats = {};
    for (const s of STATS) {
      let v = Math.floor(Math.sqrt(statXp[s] / 10));
      for (const e of ev) if (STAT_OF[e.track] === s) v += e.level === "strong" ? 4 : e.level === "competent" ? 2 : 0;
      if (s === "endurance") v += metWeeks.length * 3 + weekly * 2;
      stats[s] = v;
    }
    const level = levelOf(xp);
    const atLeast = { practicing: 0, competent: 0, strong: 0 };
    for (const e of ev) { if (["practicing", "competent", "strong"].includes(e.level)) atLeast.practicing++;
      if (["competent", "strong"].includes(e.level)) atLeast.competent++; if (e.level === "strong") atLeast.strong++; }
    const bosses = rows.filter(r => r.id.startsWith("claim:boss:")).length;
    const age = AGES.filter(a => level >= a.level && competent >= a.competent && bosses >= a.bosses).pop();
    const nextAge = AGES[AGES.indexOf(age) + 1] || null;
    const spent = buys.reduce((n, b) => n + (+b.price || 0), 0);
    // morale: 50 at rest, up with a goal-week streak and this week's reviews; never below 50
    const wkReviews = (inp.reviews || []).reduce((n, r) => n + (r.history || []).filter(h => localDay(h.at) >= thisWeek).length, 0);
    const morale0 = 50 + weekly * 10 + Math.min(20, wkReviews * 4) + (met(thisWeek) ? 10 : 0);
    const exps = rows.filter(r => r.id.startsWith("exp:")).map(r => Object.assign({ id: r.id }, r.data || {}));
    for (const e of exps) { const pl = PLACES.find(p => p.id === e.place); add(e.at, 0, +e.coins || 0, `${e.free ? "Scout" : "Expedition"}: ${pl ? pl.title : e.place}${e.ok ? "" : " (retreated)"}`, null); }
    log.sort((a, b) => (b.at || "").localeCompare(a.at || ""));
    const owned = new Set(buys.map(b => b.id.slice(4)));
    for (const e of exps) if (e.find) owned.add(e.find);
    const ladder = {};
    for (const [k, l] of Object.entries(LADDERS)) { let i = 0; l.steps.forEach((s, j) => { if (owned.has(s.id)) i = Math.max(i, j); }); ladder[k] = i; owned.add(l.steps[0].id); }
    const equip = {};
    for (const [slot] of SLOTS) {
      const chosen = rows.find(r => r.id === "equip:" + slot), mine = GEAR.filter(x => x.slot === slot && owned.has(x.id));
      const pick = chosen && owned.has((chosen.data || {}).item) ? (chosen.data || {}).item : (mine.sort((a, b) => b.age - a.age)[0] || {}).id;
      if (pick) equip[slot] = pick;
    }
    const gearBonus = {};
    for (const id of Object.values(equip)) { const it = GEAR.find(x => x.id === id); for (const [s, n] of Object.entries(it.bonus)) if (n) gearBonus[s] = (gearBonus[s] || 0) + n; }
    const homeMorale = ladder.home * 5;
    const g = { atLeast, owned, ladder, equip, gearBonus, ageIndex: AGES.indexOf(age), wage: wage(now.toISOString()) / 0.2,
      xp: Math.round(xp), level, levelXp: xpFor(level), nextXp: xpFor(level + 1), coins: Math.floor(earned) - spent,
      earned: Math.floor(earned), spent, stats, statXp, competent, bosses, age, nextAge, morale: Math.min(100, morale0 + homeMorale),
      streak: { daily, best, weekly, freezes, used }, log: log.slice(0, 60), claimsNeeded: need, path: pathState, pathXp: Math.round(pathXp),
      weekMet: met(thisWeek), passiveToday: Math.round(passive[today] || 0), quests, questWeek: thisWk, questSwaps: (qr.swapped || []).length,
      achievements, activeDays: active, bossList: BOSS_LIST.map(b => Object.assign({ passed: claims.has("claim:boss:" + b.id) }, b)) };
    // expeditions: the destination, the history, and the sessions whose expedition hasn't been written yet
    const dest = rows.find(r => r.id === "equip:expedition"), dp = dest && PLACES.find(p => p.id === (dest.data || {}).item);
    g.exps = exps.sort((a, b) => (b.at || "").localeCompare(a.at || ""));
    g.destination = dp && canGo(g, dp).ok ? dp : null;
    g.scoutedToday = exps.some(e => e.id === "exp:free:" + today);
    g.expNeeded = [];
    if (g.destination) {
      const since = (dest.data || {}).at || "";
      const have = new Set(exps.map(e => e.id));
      for (const s of ss) {
        const m = +s.minutes || 0, id = "exp:" + s.id;
        // counts if the session ended after the destination was picked (so picking one mid-session counts too)
        const end = s.ended_at ? new Date(s.ended_at) : new Date(new Date(s.started_at).getTime() + m * 6e4);
        if (m < 10 || !since || end.getTime() < new Date(since).getTime() - 1000 || have.has(id)) continue;
        const res = resolve(g, g.destination.id, id, m, false);
        g.expNeeded.push({ id, data: Object.assign(res, { at: s.ended_at || s.started_at, session: s.id }) });
      }
    }
    return g;
  }

  /* a placeholder hero (an SVG drawing per age) until your pictures arrive (GAME_PLAN.md section 9) */
  const COLORS = { wanderer: ["#b49a76", "#8c7355", "#6b5a44"], squire: ["#9a6b43", "#7a7f88", "#5b4030"],
    knight: ["#9aa7b6", "#c9ced6", "#6a5038"], arcane: ["#5c6fb3", "#a99be8", "#2e2a55"], star: ["#2b3242", "#5ee7ff", "#c0c8d8"] };
  /* The idle animation: CSS loops on the drawing's parts (breathing, blinking, the staff swaying, extras per age),
     and a hop when you tap the hero on the Hero page. The style travels inside the SVG, so the PC and the phone both
     get it; it stops when the device asks for reduced motion. Each drawing blinks on its own random beat. */
  const HERO_CSS = `.hr{overflow:visible}.hr *{transform-box:view-box}
.hr .hr-up{animation:hr-breath 3.6s ease-in-out infinite;transform-origin:60px 112px}
.hr .hr-head{animation:hr-tilt 7.2s ease-in-out infinite;transform-origin:60px 74px}
.hr .hr-eyes{animation:hr-blink 5.2s infinite;transform-box:fill-box;transform-origin:center}
.hr .hr-staff{animation:hr-sway 4.8s ease-in-out infinite;transform-origin:24px 128px}
.hr .hr-shadow{animation:hr-shade 3.6s ease-in-out infinite;transform-origin:60px 132px}
.hr .hr-glow{animation:hr-glow 4s ease-in-out infinite}
.hr .hr-spark{animation:hr-spark 3.2s ease-in infinite;opacity:0}
.hr .hr-drone{animation:hr-bob 2.6s ease-in-out infinite;transform-origin:104px 20px}
.hr .hr-visor{animation:hr-visor 2.2s ease-in-out infinite}
.hr.hr-hop .hr-all{animation:hr-hop .55s cubic-bezier(.3,.7,.4,1);transform-origin:60px 130px}
.hr.hr-hop .hr-shadow{animation:hr-shadhop .55s cubic-bezier(.3,.7,.4,1)}
@keyframes hr-breath{0%,100%{transform:translateY(0) scale(1,1)}50%{transform:translateY(-1.4px) scale(1.012,1.018)}}
@keyframes hr-tilt{0%,100%{transform:rotate(0)}30%{transform:rotate(-1.6deg)}70%{transform:rotate(1.2deg)}}
@keyframes hr-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.08)}}
@keyframes hr-sway{0%,100%{transform:rotate(-1.5deg)}50%{transform:rotate(2deg)}}
@keyframes hr-shade{0%,100%{transform:scaleX(1)}50%{transform:scaleX(.95)}}
@keyframes hr-glow{0%,100%{opacity:.08}50%{opacity:.2}}
@keyframes hr-spark{0%{opacity:0;transform:translateY(0)}20%{opacity:.9}100%{opacity:0;transform:translateY(-26px)}}
@keyframes hr-bob{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-4px) rotate(4deg)}}
@keyframes hr-visor{0%,100%{opacity:.18}50%{opacity:.42}}
@keyframes hr-hop{0%{transform:scale(1.06,.92)}35%{transform:translateY(-8px) scale(.97,1.03)}70%{transform:translateY(0) scale(1.05,.94)}100%{transform:none}}
@keyframes hr-shadhop{0%{transform:scaleX(1.05)}35%{transform:scaleX(.7);opacity:.05}70%{transform:scaleX(1.06)}100%{transform:none}}
.hr .hr-sweat,.hr .hr-road,.hr .hr-burst,.hr .hr-lvltxt{opacity:0}
/* now and then (idle), or when tapped: look around, wave, stretch */
.hr.hr-look .hr-lookg{animation:hr-look 2.4s ease-in-out}
.hr.hr-wave .hr-rarm{animation:hr-wave 1.8s ease-in-out;transform-origin:89px 86px}
.hr.hr-stretch .hr-up{animation:hr-stretch 1.7s ease-in-out;transform-origin:60px 112px}
.hr.hr-stretch .hr-rarm{animation:hr-reach 1.7s ease-in-out;transform-origin:89px 86px}
/* while you study with no destination: practising strikes with the staff, a bead of sweat */
.hr.hr-train .hr-staff{animation:hr-strike 1.2s cubic-bezier(.5,0,.3,1) infinite;transform-origin:31px 86px}
.hr.hr-train .hr-up{animation:hr-breath 1.2s ease-in-out infinite}
.hr.hr-train .hr-sweat{animation:hr-sweat 2.4s ease-in infinite}
/* while you study with a destination: out on the expedition, marching, the road going by */
.hr.hr-away .hr-legl{animation:hr-step .8s ease-in-out infinite;transform-origin:46px 106px}
.hr.hr-away .hr-legr{animation:hr-step .8s ease-in-out infinite reverse;transform-origin:73px 106px}
.hr.hr-away .hr-all{animation:hr-march .4s ease-in-out infinite alternate}
.hr.hr-away .hr-staff{animation:hr-sway 1.6s ease-in-out infinite;transform-origin:24px 128px}
.hr.hr-away .hr-road{opacity:.5;animation:hr-road .8s linear infinite}
/* a new level: a big jump, gold rays and a word */
.hr.hr-lvl .hr-all{animation:hr-jump 1.1s cubic-bezier(.3,.7,.4,1);transform-origin:60px 130px}
.hr.hr-lvl .hr-burst{animation:hr-burst 1.8s ease-out;transform-origin:60px 62px}
.hr.hr-lvl .hr-lvltxt{animation:hr-lvltxt 2.6s ease-out}
@keyframes hr-look{0%,100%{transform:translateX(0)}18%,40%{transform:translateX(-4px)}58%,82%{transform:translateX(4px)}}
@keyframes hr-wave{0%,100%{transform:rotate(0)}18%{transform:rotate(-146deg)}34%{transform:rotate(-120deg)}50%{transform:rotate(-148deg)}66%{transform:rotate(-120deg)}82%{transform:rotate(-142deg)}}
@keyframes hr-stretch{0%,100%{transform:none}40%,60%{transform:translateY(-3px) scale(1.03,1.07)}}
@keyframes hr-reach{0%,100%{transform:none}40%,60%{transform:rotate(-160deg)}}
@keyframes hr-strike{0%,100%{transform:rotate(0)}35%{transform:rotate(-20deg)}48%{transform:rotate(16deg)}62%{transform:rotate(10deg)}}
@keyframes hr-sweat{0%{opacity:0;transform:translateY(0)}15%{opacity:.85}70%{opacity:.85}100%{opacity:0;transform:translateY(10px)}}
@keyframes hr-step{0%,100%{transform:rotate(14deg)}50%{transform:rotate(-14deg)}}
@keyframes hr-march{from{transform:translateY(0)}to{transform:translateY(-2.5px)}}
@keyframes hr-road{from{stroke-dashoffset:0}to{stroke-dashoffset:24}}
@keyframes hr-jump{0%{transform:scale(1.04,.95)}30%{transform:translateY(-22px) scale(.98,1.03)}55%{transform:translateY(-22px) rotate(-4deg)}80%{transform:translateY(0) scale(1.03,.96)}100%{transform:none}}
@keyframes hr-burst{0%{opacity:0;transform:scale(.4) rotate(0)}25%{opacity:.95}100%{opacity:0;transform:scale(1.25) rotate(25deg)}}
@keyframes hr-lvltxt{0%{opacity:0;transform:translateY(8px)}20%,75%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-6px)}}
@media (prefers-reduced-motion:reduce){.hr *,.hr.hr-hop .hr-all,.hr.hr-hop .hr-shadow{animation:none!important}.hr .hr-spark{opacity:0}.hr.hr-away .hr-road{opacity:0}}`;
  /* opts: mood "train" (studying, no destination) or "away" (studying, out on an expedition); level, to celebrate a new
     one the first time the hero is shown after it */
  const LVL_KEY = "eonova.hero.level";
  function heroSvg(ageId, size, opts) {
    opts = opts || {};
    let react = "";
    if (opts.level) try {
      const last = +(localStorage.getItem(LVL_KEY) || 0);
      if (last && opts.level > last) react = " hr-lvl";
      if (opts.level !== last) localStorage.setItem(LVL_KEY, String(opts.level));
    } catch (e) { /* no storage: no celebration */ }
    const mood = opts.mood === "train" ? " hr-train" : opts.mood === "away" ? " hr-away" : "";
    const [body, helm, trim] = COLORS[ageId] || COLORS.wanderer, s = size || 160;
    const glow = ageId === "arcane" || ageId === "star", skin = ageId === "wanderer" ? "#e9dcc6" : ageId === "star" ? trim : "#eef0f3",
      star = ageId === "star", face = star ? "#141c2a" : ageId === "wanderer" ? "#e9dcc6" : "#eef0f3", eye = star ? helm : "#2a2a2a";
    const blink = `animation-delay:-${(Math.random() * 5).toFixed(2)}s`;
    const sparks = ageId !== "arcane" ? "" : [[24, 30, 0], [14, 52, 1.1], [34, 44, 2.2]].map(([x, y, d]) =>
      `<circle class="hr-spark" cx="${x}" cy="${y}" r="1.8" fill="${helm}" style="animation-delay:${d}s"/>`).join("");
    const drone = ageId !== "star" ? "" : `<g class="hr-drone"><rect x="97" y="16" width="14" height="7" rx="3.5" fill="${trim}"/>` +
      `<circle cx="104" cy="19.5" r="2" fill="${helm}"/><line x1="99" y1="16" x2="97" y2="13" stroke="${trim}" stroke-width="1.2"/>` +
      `<line x1="109" y1="16" x2="111" y2="13" stroke="${trim}" stroke-width="1.2"/></g>`;
    const rays = Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, c = Math.cos(a), s2 = Math.sin(a);
      return `<line x1="${(60 + c * 50).toFixed(1)}" y1="${(62 + s2 * 50).toFixed(1)}" x2="${(60 + c * 64).toFixed(1)}" y2="${(62 + s2 * 64).toFixed(1)}"/>`; }).join("");
    return `<svg class="hr${mood}${react}" viewBox="0 0 120 140" width="${s}" height="${Math.round(s * 140 / 120)}" role="img" aria-label="Your hero"><style>${HERO_CSS}</style>
      ${glow ? `<circle class="hr-glow" cx="60" cy="70" r="56" fill="${helm}" opacity=".12"/>` : ""}
      <g class="hr-burst" stroke="#d9a400" stroke-width="3" stroke-linecap="round">${rays}</g>
      <line class="hr-road" x1="12" y1="137" x2="108" y2="137" stroke="${trim}" stroke-width="2" stroke-linecap="round" stroke-dasharray="10 14"/>
      <ellipse class="hr-shadow" cx="60" cy="132" rx="34" ry="5" fill="#000" opacity=".12"/>
      <g class="hr-all">
      <g class="hr-staff"><line x1="22" y1="30" x2="26" y2="130" stroke="${trim}" stroke-width="4" stroke-linecap="round"/>
      ${ageId !== "wanderer" ? `<path d="M17 30.2 L21.3 12 L27 29.8 Z" fill="${ageId === "star" ? helm : "#8d96a3"}"/>` : ""}
      <line x1="31" y1="86" x2="25.5" y2="96" stroke="${body}" stroke-width="7" stroke-linecap="round"/>
      <circle cx="25" cy="97" r="4.6" fill="${skin}"/></g>
      <g class="hr-legl"><rect x="40" y="104" width="13" height="24" rx="5" fill="${trim}"/></g><g class="hr-legr"><rect x="67" y="104" width="13" height="24" rx="5" fill="${trim}"/></g>
      <g class="hr-up">
      <path d="M34 74 Q60 64 86 74 L90 110 Q60 118 30 110 Z" fill="${body}"/>
      <rect x="34" y="96" width="52" height="6" rx="3" fill="${trim}" opacity=".8"/>
      <g class="hr-rarm"><line x1="89" y1="86" x2="93" y2="101" stroke="${body}" stroke-width="7" stroke-linecap="round"/><circle cx="93.5" cy="103" r="4.6" fill="${skin}"/></g>
      <circle cx="31" cy="84" r="8" fill="${body}"/><circle cx="89" cy="84" r="8" fill="${body}"/>
      <g class="hr-head">
      <path d="M26 46 Q26 10 60 10 Q94 10 94 46 L94 62 Q94 74 82 74 L38 74 Q26 74 26 62 Z" fill="${helm}"/>
      <rect x="36" y="34" width="48" height="32" rx="6" fill="${face}"/>
      <g class="hr-lookg"><g class="hr-eyes" style="${blink}"><ellipse cx="51" cy="50" rx="3" ry="6" fill="${eye}"/><ellipse cx="69" cy="50" rx="3" ry="6" fill="${eye}"/></g></g>
      <path class="hr-sweat" d="M97 38 q3 5 0 7 q-3 -2 0 -7z" fill="#7cc4f2"/>
      ${star ? `<ellipse cx="51" cy="50" rx="6" ry="9" fill="${helm}" opacity=".18"/><ellipse cx="69" cy="50" rx="6" ry="9" fill="${helm}" opacity=".18"/><path class="hr-visor" d="M41 37 L50 37 L42 47 L39 47 Q39 39 41 37 Z" fill="#fff" opacity=".35"/>` : ""}
      </g></g></g>
      ${sparks}${drone}
      <text class="hr-lvltxt" x="60" y="2" text-anchor="middle" font-size="12" font-weight="800" fill="#d9a400" stroke="#fff" stroke-width=".6" paint-order="stroke" font-family="system-ui,sans-serif">LEVEL UP!</text>
    </svg>`;
  }
  /* the big hero on the Hero page: tap it for a move (hop, wave, stretch, look around); left alone, it does one now and
     then by itself. Not while it's busy (training, out on an expedition, celebrating) or when the device asks for less motion. */
  const MOVES = { "hr-hop": 600, "hr-wave": 1850, "hr-stretch": 1750, "hr-look": 2450 };
  function heroMove(svg, cls) {
    if (!svg || /hr-(train|away|lvl)\b/.test(svg.getAttribute("class"))) return;
    for (const k in MOVES) svg.classList.remove(k);
    void svg.getBoundingClientRect(); svg.classList.add(cls);
    setTimeout(() => svg.classList.remove(cls), MOVES[cls]);
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    const calm = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.addEventListener("click", ev => {
      const svg = ev.target && ev.target.closest && ev.target.closest(".hero-art svg.hr");
      if (!svg) return;
      const k = Object.keys(MOVES); heroMove(svg, Math.random() < .4 ? "hr-hop" : k[1 + Math.floor(Math.random() * 3)]);
    });
    setInterval(() => {
      for (const svg of document.querySelectorAll("svg.hr.hr-lvl")) svg.classList.remove("hr-lvl");   // the celebration is over
      if (document.hidden || calm()) return;
      for (const svg of document.querySelectorAll(".hero-art svg.hr"))
        if (Math.random() < .45) heroMove(svg, ["hr-look", "hr-look", "hr-wave", "hr-stretch", "hr-hop"][Math.floor(Math.random() * 5)]);
    }, 7000);
  }


  /* ---------- ladders and gear (GAME_PLAN.md 4a, 5) ----------
     needs: level, age (index into AGES), practicing / competent / strong = how many skill-tree topics at least at
     that level. Step 0 of each ladder is where everyone starts. Rank steps carry the wage (coins per study minute x). */
  const LADDERS = {
    home: { title: "Home", perk: "more morale on expeditions", steps: [
      { id: "home0", title: "Bedroll under a bridge", price: 0 },
      { id: "home1", title: "Patched tent", price: 60 },
      { id: "home2", title: "Room above the inn", price: 180, needs: { level: 4 } },
      { id: "home3", title: "Cottage with a garden", price: 450, needs: { level: 8 } },
      { id: "home4", title: "Stone keep", price: 1100, needs: { age: 2 } },
      { id: "home5", title: "Arcane tower", price: 2500, needs: { age: 3 } },
      { id: "home6", title: "Sky station", price: 5000, needs: { age: 4 } }] },
    rank: { title: "Guild rank", perk: "your wage: coins per study minute", steps: [
      { id: "rank0", title: "Beggar", price: 0, wage: 1 },
      { id: "rank1", title: "Errand runner", price: 80, wage: 1.25, needs: { practicing: 2 } },
      { id: "rank2", title: "Squire of the guild", price: 250, wage: 1.5, needs: { level: 5, practicing: 4 } },
      { id: "rank3", title: "Sworn knight", price: 700, wage: 2, needs: { competent: 3 } },
      { id: "rank4", title: "Knight-captain", price: 1600, wage: 2.5, needs: { competent: 6 } },
      { id: "rank5", title: "Archmage of the order", price: 3500, wage: 3, needs: { competent: 10, strong: 1 } },
      { id: "rank6", title: "Star commander", price: 7000, wage: 4, needs: { competent: 15, strong: 3 } }] },
    mount: { title: "Mount", perk: "reach further expedition regions", steps: [
      { id: "mount0", title: "On foot", price: 0 },
      { id: "mount1", title: "Donkey", price: 120 },
      { id: "mount2", title: "Horse", price: 400, needs: { level: 8 } },
      { id: "mount3", title: "Warhorse", price: 1000, needs: { age: 2 } },
      { id: "mount4", title: "Griffin", price: 2600, needs: { age: 3 } },
      { id: "mount5", title: "Hover-bike", price: 5500, needs: { age: 4 } }] },
    companion: { title: "Companion", perk: "finds extra loot on expeditions", steps: [
      { id: "pet0", title: "Nobody yet", price: 0 },
      { id: "pet1", title: "Stray dog", price: 100 },
      { id: "pet2", title: "Hawk", price: 500, needs: { level: 10 } },
      { id: "pet3", title: "Familiar spirit", price: 2000, needs: { age: 3 } },
      { id: "pet4", title: "Little drone", price: 4500, needs: { age: 4 } }] }};
  const SLOTS = [["head", "Head"], ["body", "Body"], ["weapon", "Weapon"], ["offhand", "Off-hand"], ["cloak", "Cloak"]];
  const GEAR_NAMES = {
    wanderer: { head: "Straw hat", body: "Sackcloth tunic", weapon: "Sharpened stick", offhand: "Pot lid", cloak: "Old blanket" },
    squire: { head: "Iron cap", body: "Leather jerkin", weapon: "Short sword", offhand: "Wooden buckler", cloak: "Wool cloak" },
    knight: { head: "Visor helm", body: "Plate armour", weapon: "Knight's spear", offhand: "Kite shield", cloak: "Travelling cape" },
    arcane: { head: "Rune helm", body: "Etched mail", weapon: "Staff-blade", offhand: "Spell tome", cloak: "Glowing cloak" },
    star: { head: "Star visor", body: "Power armour", weapon: "Energy lance", offhand: "Light shield", cloak: "Jet pack" }};
  const SLOT_STAT = { head: "wisdom", body: "endurance", weapon: "strength", offhand: "agility", cloak: "charisma" };
  const GEAR = [];
  AGES.forEach((a, i) => SLOTS.forEach(([slot, st], j) => GEAR.push({ id: `${a.id}_${slot}`, slot, slotTitle: st, age: i,
    title: GEAR_NAMES[a.id][slot], price: [30, 120, 400, 1200, 3000][i] + j * [5, 20, 60, 150, 400][i],
    bonus: { [SLOT_STAT[slot]]: (i + 1) * 2, intellect: i >= 3 ? i : 0 }, needs: { age: i } })));

  function meets(needs, g) {
    const why = [];
    if (!needs) return why;
    if (needs.level && g.level < needs.level) why.push(`level ${needs.level}`);
    if (needs.age != null && g.ageIndex < needs.age) why.push(`the ${AGES[needs.age].title} age`);
    for (const k of ["practicing", "competent", "strong"])
      if (needs[k] && (g.atLeast[k] || 0) < needs[k]) why.push(`${needs[k]} topics at ${k[0].toUpperCase() + k.slice(1)} (now ${g.atLeast[k] || 0})`);
    return why;
  }
  /* can the hero buy this ladder step or piece of gear now? {ok, why} */
  function canBuy(g, item) {
    if (item.find) return { ok: false, why: g.owned.has(item.id) ? "owned" : "found on expeditions only" };
    if (g.owned.has(item.id)) return { ok: false, why: "owned" };
    if (item.ladder) {
      const steps = LADDERS[item.ladder].steps, i = steps.findIndex(s => s.id === item.id);
      if (i > 0 && !g.owned.has(steps[i - 1].id) && i - 1 > 0) return { ok: false, why: `first: ${steps[i - 1].title}` };
    }
    const why = meets(item.needs, g);
    if (why.length) return { ok: false, why: "needs " + why.join(", ") };
    if (g.coins < item.price) return { ok: false, why: `${item.price - g.coins} more coins` };
    return { ok: true, why: "" };
  }
  /* the row to save for a purchase (prep_xp 'buy:<id>') */
  function buyRow(item) {
    const d = { price: item.price, at: new Date().toISOString() };
    if (item.ladder) { d.ladder = item.ladder; if (item.wage) d.wage = item.wage; }
    if (item.slot) d.slot = item.slot;
    return { id: "buy:" + item.id, data: d };
  }
  function ladderItems() { const out = []; for (const [k, l] of Object.entries(LADDERS)) l.steps.forEach((s, i) => out.push(Object.assign({ ladder: k, step: i }, s))); return out; }


  /* ---------- expeditions (GAME_PLAN.md 6) ----------
     The hero goes out each time you study (a session of 10+ minutes) to the destination you picked, and comes back
     when the session ends. No actions: stats + gear + morale against the place, plus luck. Nothing is ever lost.
     Expeditions pay coins and finds, never XP (XP is only for real work). One free short scout a day. */
  const REGIONS = [
    { id: "outskirts", title: "The Outskirts", age: 0, places: [
      ["mill", "Old Mill", "agility", ["a rotten waterwheel", "flour sacks stacked to the rafters", "a miller's ledger"], ["mill rats", "a startled goose"]],
      ["bramble", "Bramble Woods", "strength", ["a hollow oak", "a ring of mushrooms", "an old trapper's camp"], ["a wild boar", "two thorn imps"]],
      ["cellar", "Rat King's Cellar", "endurance", ["casks of sour wine", "a tunnel under the inn", "a crown of bottle caps"], ["a swarm of rats", "the Rat King's guard"]],
      ["market", "Crossroads Market", "charisma", ["a fortune teller's tent", "a juggler's stall", "a merchant with too many hats"], ["a pickpocket", "a haggling tinker"]]],
      boss: "The Bog Troll's Bridge" },
    { id: "marches", title: "River Marches", age: 1, places: [
      ["ferry", "Ferry Landing", "agility", ["a leaking raft", "reed beds full of herons", "a toll keeper asleep"], ["river bandits", "a snapping pike"]],
      ["ridge", "Bandit Ridge", "strength", ["a lookout tower", "a cache of stolen shields", "a burnt-out wagon"], ["three bandits", "a bandit captain"]],
      ["chapel", "Sunken Chapel", "wisdom", ["candles that never go out", "a flooded crypt", "a choir book"], ["a restless ghost", "drowned skeletons"]],
      ["tourney", "Tourney Field", "charisma", ["painted pavilions", "a herald's trumpet", "a broken lance"], ["a boastful knight", "a hungry crowd"]]],
      boss: "The Warlord of the Ford" },
    { id: "highlands", title: "Highland Holds", age: 2, places: [
      ["pass", "Frost Pass", "endurance", ["a snowed-in shrine", "ice-blue lanterns", "a frozen waterfall"], ["a snow wolf pack", "a yeti"]],
      ["cliffs", "Wyvern Cliffs", "agility", ["a nest of giant eggs", "wind-carved steps", "a rope bridge"], ["a young wyvern", "cliff harpies"]],
      ["keep", "Ruined Keep", "strength", ["a cracked portcullis", "a banquet hall full of dust", "a hidden armoury"], ["a stone golem", "the keep's last guard"]],
      ["library", "Monastery Library", "intellect", ["ten thousand scrolls", "a puzzle lock", "a monk who never speaks"], ["a riddling sphinx", "animated books"]]],
      boss: "The Iron Baron" },
    { id: "isles", title: "Shattered Isles", age: 3, places: [
      ["marsh", "Glow Marsh", "wisdom", ["lights under the water", "a witch's hut on stilts", "singing frogs"], ["will-o'-wisps", "a bog witch"]],
      ["spire", "Rune Spire", "intellect", ["floating stairs", "runes that rearrange themselves", "a mirror that answers"], ["a rune guardian", "a mana wraith"]],
      ["archive", "Drowned Archive", "endurance", ["shelves under the sea", "an air-bubble reading room", "a map of every isle"], ["a kraken's arm", "ink elementals"]],
      ["peak", "Storm Peak", "strength", ["lightning rods of glass", "a sleeping thunderbird", "a broken sky-ship"], ["storm giants", "a thunder drake"]]],
      boss: "The Lich of the Archive" },
    { id: "ring", title: "Orbit Ring", age: 4, places: [
      ["scrap", "Scrap Moon", "endurance", ["rivers of old circuit boards", "a junk-built chapel", "a robot selling maps"], ["scrap hounds", "a salvage crew"]],
      ["tower", "Signal Tower", "intellect", ["a message from far away", "a stuck elevator", "screens full of stars"], ["a rogue AI", "security drones"]],
      ["station", "Derelict Station", "agility", ["zero-gravity gardens", "a captain's log", "a cryo pod, still humming"], ["void crawlers", "a malfunctioning mech"]],
      ["gate", "Nebula Gate", "charisma", ["a market of a hundred species", "a diplomat's banquet", "a ship made of light"], ["a pirate envoy", "a gate warden"]]],
      boss: "The Hollow Core" }];
  const DIFF = [9, 26, 50, 80, 115];
  const PLACES = [];
  REGIONS.forEach((r, ri) => r.places.forEach(([id, title, stat, sights, foes], pi) => PLACES.push({ id, title, stat, sights, foes,
    region: r.id, regionTitle: r.title, ri, pi, diff: Math.round(DIFF[ri] * (1 + pi * 0.18)), mount: pi >= 2 ? ri + 1 : 0 })));
  // finds: one rare piece per region, never sold (worn like gear)
  const FINDS = [["outskirts", "Lucky horseshoe", "offhand"], ["marches", "Heron-feather cloak", "cloak"], ["highlands", "Wyvern-scale mail", "body"],
    ["isles", "Crown of tides", "head"], ["ring", "Starmetal blade", "weapon"]];
  FINDS.forEach(([reg, title, slot], i) => GEAR.push({ id: "find_" + reg, slot, slotTitle: SLOTS.find(s => s[0] === slot)[1], age: i, title,
    price: null, find: true, bonus: { [SLOT_STAT[slot]]: (i + 1) * 3, wisdom: slot === "head" ? 0 : 1 } }));

  function canGo(g, place) {
    if (g.ageIndex < place.ri) return { ok: false, why: `opens in the ${AGES[place.ri].title} age` };
    if (place.mount && g.ladder.mount < place.mount) return { ok: false, why: `needs a mount: ${LADDERS.mount.steps[place.mount].title}` };
    return { ok: true, why: "" };
  }
  function power(g, stat) {
    const s = k => (g.stats[k] || 0) + (g.gearBonus[k] || 0);
    return 8 + 2 * s(stat) + 0.5 * STATS.reduce((n, k) => n + s(k), 0) + (g.morale - 50) / 10;
  }
  function chance(g, place) { const d = place.diff; return Math.max(0.2, Math.min(0.95, 0.65 + (power(g, place.stat) - d) / (2 * d))); }
  function rng(seed) {
    let h = 1779033703 ^ seed.length;
    for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  }
  /* the result of one expedition: the same on any device for the same seed and hero */
  function resolve(g, placeId, seed, minutes, free) {
    const place = PLACES.find(p => p.id === placeId), r = rng(seed), c = chance(g, place);
    const pick = a => a[Math.floor(r() * a.length)];
    const events = [`Set out for ${place.title}${g.ladder.mount ? " on the " + LADDERS.mount.steps[g.ladder.mount].title.toLowerCase() : ""}.`];
    events.push(`Found ${pick(place.sights)}.`);
    const ok = r() < c;
    const foe = pick(place.foes);
    events.push(ok ? `Beat ${foe}.` : `Ran into ${foe} and had to fall back.`);
    if (g.ladder.companion && r() < 0.5) events.push(`Your ${LADDERS.companion.steps[g.ladder.companion].title.toLowerCase()} sniffed out a hidden purse.`);
    const scale = free ? 0.4 : Math.min(Math.max(+minutes || 0, 10), 60) / 60;
    let coins = (4 + place.diff * 0.25) * scale * (ok ? 1 : 0.4) * (1 + 0.1 * g.ladder.companion);
    coins = Math.max(1, Math.round(coins));
    let find = null;
    const f = GEAR.find(x => x.id === "find_" + place.region);
    if (ok && !free && f && !g.owned.has(f.id) && r() < 0.08 + 0.02 * place.pi) { find = f.id; events.push(`Found something rare: ${f.title}!`); }
    const cs = coins === 1 ? "1 coin" : `${coins} coins`;
    events.push(ok ? `Came home with ${cs}.` : `Retreated safely with ${cs}. Nothing lost.`);
    return { place: place.id, ok, events, coins, find, minutes: free ? 0 : +minutes || 0, free: !!free, chance: Math.round(c * 100) };
  }
  function bestPlace(g) { return PLACES.filter(p => canGo(g, p).ok).sort((a, b) => chance(g, b) * (4 + b.diff) - chance(g, a) * (4 + a.diff))[0]; }

  /* a boss passed in real life: the hero fights it in a short scene (always a win: you earned it) */
  function bossFight(g, boss) {
    const r = rng("fight:" + boss.id), hero = 30 + g.level * 4 + STATS.reduce((n, k) => n + (g.stats[k] || 0) + (g.gearBonus[k] || 0), 0);
    let hp = hero, bhp = Math.round(hero * 1.3);
    const w = (GEAR.find(x => x.id === g.equip.weapon) || { title: "bare hands" }).title.toLowerCase();
    const lines = [`${boss.title} rises. (${boss.challenge}: passed for real.)`];
    for (let round = 1; bhp > 0 && round < 12; round++) {
      const hit = Math.round(hero * (0.18 + r() * 0.22)), back = Math.round(hero * (0.05 + r() * 0.15));
      bhp = Math.max(0, bhp - hit);
      lines.push(`Round ${round}: you strike with your ${w} for ${hit}.` + (bhp ? ` It hits back for ${Math.min(back, hp - 1)}.` : ""));
      hp = Math.max(1, hp - back);
    }
    if (bhp > 0) lines.push("One last blow, and it falls.");
    lines.push(`${boss.title} is defeated. +400 XP, +150 coins, and a trophy.`);
    return lines;
  }
  function bossCheck(boss, ticked, minutes, ai) {
    const why = [];
    if (new Set(ticked).size < boss.criteria.length) why.push("not every point on the checklist");
    if (minutes > boss.minutes * 1.1) why.push(`over the ${boss.minutes}-minute limit`);
    if (ai > boss.max_ai) why.push("more AI help than this boss allows");
    return { passed: !why.length && minutes > 0, why };
  }
  root.Game = { dayKey, bossFight, bossCheck, scoutId: now => "exp:free:" + dayKey(now || new Date()), REGIONS, PLACES, canGo, chance, resolve, bestPlace, PATH_BONUS, compute, heroSvg, AGES, STATS, STAT_TITLE, STAT_FROM, STAT_OF, xpFor, levelOf, PASSIVE_CAP,
    LADDERS, GEAR, SLOTS, canBuy, buyRow, ladderItems };
})(typeof window !== "undefined" ? window : globalThis);
