/* Job-search additions (phase 6; docs/JOB_SEARCH_PLAN.md sections 1-2): results, the no-reply check, the apply-today
   queue, freshness, reposted postings and "applied here before". Shared by the phone and the PC dashboard (one copy),
   worked out only from your own job rows: real data, and nothing shown from too little of it. */
(function (root) {
  "use strict";
  const DEFAULTS = { on: false, ghost_days: 21, follow_up_days: 7, today_size: 8, fresh_days: 3, min_score: 9, min_split: 5 };
  const REJECT_REASONS = ["No reply", "Screened out", "After an interview", "Withdrew", "Position closed"];
  const DAY = 864e5;

  function settings(s) {
    s = s || {};
    const o = Object.assign({}, DEFAULTS);
    o.on = !!s.on;
    for (const [k, lo, hi] of [["ghost_days", 7, 90], ["follow_up_days", 1, 30], ["today_size", 1, 20], ["fresh_days", 1, 14], ["min_score", 0, 40]])
      if (Number.isInteger(s[k]) && s[k] >= lo && s[k] <= hi) o[k] = s[k];
    return o;
  }
  function problems(s) {
    const out = [];
    for (const [k, lo, hi, w] of [["ghost_days", 7, 90, "No-reply check"], ["follow_up_days", 1, 30, "Follow-up"], ["today_size", 1, 20, "Apply-today size"], ["fresh_days", 1, 14, "Fresh"], ["min_score", 0, 40, "Lowest score"]])
      if (s[k] !== undefined && !(Number.isInteger(s[k]) && s[k] >= lo && s[k] <= hi)) out.push(`${w}: a whole number from ${lo} to ${hi}`);
    return out;
  }
  const t = iso => { const v = Date.parse(iso || ""); return isNaN(v) ? null : v; };
  const simKey = j => String(j.company || "").toLowerCase().replace(/[^a-z0-9]/g, "") + "|" + String(j.title || "").toLowerCase()
    .replace(/\(.*?\)|\[.*?\]|\b(req|job)?\s*#?\d{4,}\b/g, " ").replace(/[^a-z0-9+#]+/g, " ").trim();
  const applied = j => !!j.applied_at || ["Applied", "Interview", "Offer"].indexOf(j.status) >= 0;

  /* "posted 2 d ago" from posted_at; the found date (labelled "found") when the portal gives none */
  function age(j, now) {
    const p = t(j.posted_at), f = t(j.found_at), at = p != null ? p : f;
    if (at == null) return null;
    const days = Math.max(0, Math.floor(((now || Date.now()) - at) / DAY));
    return { days, found: p == null, label: `${p == null ? "found" : "posted"} ${days === 0 ? "today" : days + " d ago"}` };
  }

  /* the same company and title seen as more than one posting, days apart: often evergreen or ghost listings */
  function reposted(jobs) {
    const g = new Map();
    for (const j of jobs) { const k = simKey(j); if (!g.has(k)) g.set(k, []); g.get(k).push(t(j.found_at) || 0); }
    const out = new Map();
    for (const [k, ts] of g) {
      if (ts.length < 2) continue;
      ts.sort((a, b) => a - b);
      let n = 1;
      for (let i = 1; i < ts.length; i++) if (ts[i] - ts[i - 1] > 2 * DAY) n++;
      if (n > 1) out.set(k, n);
    }
    return out;
  }

  /* up to N jobs to apply to today: New, fresh, at or above your score, best first, one per company and title */
  function applyToday(jobs, s0, now) {
    const s = settings(s0), n = now || Date.now(), seen = new Set(), out = [];
    const cands = jobs.filter(j => j.status === "New" && !j.closed_at && (j.score || 0) >= s.min_score)
      .filter(j => { const a = age(j, n); return a && a.days <= s.fresh_days; })
      .sort((a, b) => (b.score || 0) - (a.score || 0) || (t(b.posted_at || b.found_at) || 0) - (t(a.posted_at || a.found_at) || 0));
    for (const j of cands) {
      const k = simKey(j), co = k.split("|")[0];
      if (seen.has(k) || seen.has("co:" + co)) continue;
      seen.add(k); seen.add("co:" + co);
      out.push(j);
      if (out.length >= s.today_size) break;
    }
    return out;
  }

  /* Applied, and nothing since for N days (and no follow-up planned after that): you decide what to do */
  function ghosted(jobs, s0, now) {
    const s = settings(s0), n = now || Date.now();
    return jobs.filter(j => j.status === "Applied" && t(j.applied_at) != null && n - t(j.applied_at) >= s.ghost_days * DAY
      && !(j.follow_up && t(j.follow_up) != null && t(j.follow_up) >= t(j.applied_at) + s.ghost_days * DAY))
      .sort((a, b) => t(a.applied_at) - t(b.applied_at));
  }

  /* "You applied to X here on 2 Sep (status: Rejected)": other jobs at this company you applied to in 6 months */
  function before(j, jobs, now) {
    const n = now || Date.now(), co = simKey(j).split("|")[0];
    return jobs.filter(x => x.id !== j.id && simKey(x).split("|")[0] === co && x.applied_at && n - t(x.applied_at) < 183 * DAY)
      .sort((a, b) => t(b.applied_at) - t(a.applied_at));
  }

  /* The funnel: applied -> replied -> interview -> offer, overall and per split, only from min_split applications */
  function stage(j) {
    const r = j.status === "Rejected" ? (j.skip_reason || "") : "";
    const iv = ["Interview", "Offer"].indexOf(j.status) >= 0 || r === "After an interview";
    return { replied: iv || j.status === "Offer" || (j.status === "Rejected" && r !== "No reply" && r !== "Withdrew"), interview: iv, offer: j.status === "Offer" };
  }
  function funnel(jobs, s0, extra) {
    const s = settings(s0), apps = jobs.filter(applied);
    const count = xs => { const o = { applied: xs.length, replied: 0, interview: 0, offer: 0 };
      for (const j of xs) { const st = stage(j); o.replied += st.replied; o.interview += st.interview; o.offer += st.offer; }
      o.enough = xs.length >= s.min_split; return o; };
    const bucket = j => { const p = t(j.posted_at), a = t(j.applied_at); if (p == null || a == null) return "posting date unknown";
      const d = Math.floor((a - p) / DAY); return d <= 3 ? "0-3 days" : d <= 10 ? "4-10 days" : "11+ days"; };
    const splits = { "Company type": j => j.company_type || "Other", "Applied after posting": bucket,
      "Month": j => (j.applied_at || "").slice(0, 7) || "unknown" };
    Object.assign(splits, extra || {});
    const out = { all: count(apps), splits: {} };
    for (const name in splits) {
      const g = new Map();
      for (const j of apps) { const k = splits[name](j); if (!g.has(k)) g.set(k, []); g.get(k).push(j); }
      out.splits[name] = [...g].map(([k, xs]) => Object.assign({ key: k }, count(xs))).sort((a, b) => b.applied - a.applied);
    }
    const why = {};
    for (const j of apps) if (j.status === "Rejected") { const r = j.skip_reason || "not given"; why[r] = (why[r] || 0) + 1; }
    out.rejections = why;
    return out;
  }
  const pct = (a, b) => b ? Math.round(100 * a / b) + "%" : "–";

  /* the follow-up date to set when you mark a job Applied (only when none is set) */
  function followUpFor(j, s0, now) {
    if (j.follow_up) return null;
    const d = new Date((now || Date.now()) + settings(s0).follow_up_days * DAY);
    return d.toISOString().slice(0, 10);
  }

  /* A calendar file (.ics) for an interview or a follow-up, with reminders a day and an hour before. Times are your
     local ones ("floating"), as you entered them; works with the iPhone and Android calendars. */
  function ics(ev) {
    const z = n => String(n).padStart(2, "0");
    const clean = s => String(s || "").replace(/[\\;,]/g, m => "\\" + m).replace(/\r?\n/g, "\\n");
    const stamp = new Date(), st = `${stamp.getUTCFullYear()}${z(stamp.getUTCMonth() + 1)}${z(stamp.getUTCDate())}T${z(stamp.getUTCHours())}${z(stamp.getUTCMinutes())}00Z`;
    const at = String(ev.at || ""), allDay = at.length <= 10;
    const d = at.slice(0, 10).replace(/-/g, "");
    let start, end;
    if (allDay) {
      start = `DTSTART;VALUE=DATE:${d}`;
      const n = new Date(Date.UTC(+at.slice(0, 4), +at.slice(5, 7) - 1, +at.slice(8, 10) + 1));
      end = `DTEND;VALUE=DATE:${n.getUTCFullYear()}${z(n.getUTCMonth() + 1)}${z(n.getUTCDate())}`;
    } else {
      const s = new Date(Date.UTC(+at.slice(0, 4), +at.slice(5, 7) - 1, +at.slice(8, 10), +at.slice(11, 13), +at.slice(14, 16)) + (ev.minutes || 60) * 6e4);
      start = `DTSTART:${d}T${at.slice(11, 13)}${at.slice(14, 16)}00`;
      end = `DTEND:${s.getUTCFullYear()}${z(s.getUTCMonth() + 1)}${z(s.getUTCDate())}T${z(s.getUTCHours())}${z(s.getUTCMinutes())}00`;
    }
    const alarm = tr => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${clean(ev.title)}`, `TRIGGER:${tr}`, "END:VALARM"];
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Eonova//Job search//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
      `UID:${clean(ev.uid)}@eonova`, `DTSTAMP:${st}`, start, end, `SUMMARY:${clean(ev.title)}`,
      ev.description ? `DESCRIPTION:${clean(ev.description)}` : null, ev.url ? `URL:${clean(ev.url)}` : null,
      ...alarm("-P1D"), ...(allDay ? [] : alarm("-PT1H")), "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n") + "\r\n";
  }
  function icsFor(j, iv) {
    if (iv) return ics({ uid: `iv-${j.id}-${(iv.at || "").replace(/\D/g, "")}`, at: (iv.at || "").slice(0, 16), minutes: 60,
      title: `Interview${iv.round ? " (" + iv.round + ")" : ""}: ${j.title} at ${j.company}`,
      description: [iv.with ? "With: " + iv.with : "", iv.notes || ""].filter(Boolean).join("\n"), url: j.url });
    return ics({ uid: `fu-${j.id}-${(j.follow_up || "").slice(0, 10)}`, at: (j.follow_up || "").slice(0, 10), title: `Follow up: ${j.title} at ${j.company}`, url: j.url });
  }
  /* a recruiter-style review request to paste into Claude or ChatGPT yourself; the app sends nothing anywhere */
  function reviewPrompt(j, description) {
    return `Act as a recruiter hiring for this role: "${j.title}" at ${j.company}${j.company_type ? " (" + j.company_type + ")" : ""}.\n\n` +
      "I'll attach my resume. Review it against the job description below, the way you would when screening:\n" +
      "1. Would it pass your first 30-second screen? Why or why not?\n" +
      "2. The strongest matches to what the role asks for.\n" +
      "3. Each weak point, and explain why it is weak for this role (missing evidence, vague wording, no numbers, wrong emphasis).\n" +
      "4. What to change, without inventing anything: only rephrase, reorder or bring forward things I actually did.\n\n" +
      "Job description:\n" + String(description || "(not available)").slice(0, 12000);
  }

  const JS_ = { DEFAULTS, REJECT_REASONS, settings, problems, simKey, age, reposted, applyToday, ghosted, before, funnel, stage, pct, followUpFor, ics, icsFor, reviewPrompt };
  if (typeof module !== "undefined" && module.exports) module.exports = JS_;
  root.JobSearch = JS_;
})(typeof self !== "undefined" ? self : typeof globalThis !== "undefined" ? globalThis : this);
