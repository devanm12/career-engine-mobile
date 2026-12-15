/* Reminders (phase 5; design doc 24): what to remind you of and when, and sending it to your phone as Web Push.
   One file, used in three places so the rules can't drift apart:
     - the phone and the PC dashboard (the settings form and "what today would bring"),
     - the cloud sender (supabase/functions/remind, built from this file by `run.py remind-function`), which runs every
       15 minutes in your Supabase project, so reminders arrive with the PC off.
   Reminders help you remember and resume; they never pile up: at most a few a day (you choose), nothing in your quiet
   hours, nothing stale (a reminder more than 6 hours late is dropped), and each one is sent once.
   Sending uses only WebCrypto (RFC 8291 message encryption, RFC 8292 VAPID), so it needs no libraries. */
(function (root) {
  "use strict";
  const DEFAULTS = {
    on: false,
    types: { daily: false, reviews: true, weekly: true, scheduled: true, jobs: true, comeback: true, newjobs: true, marks: true },
    daily_at: "19:00",                       // the day's one reminder: reviews due and, if you want it, a gentle prompt
    weekly: { day: 0, at: "10:00" },          // 0 = Sunday: the week in review
    quiet: { from: "22:00", to: "08:00" },
    max_per_day: 3,                           // interviews don't count towards it
    intentions: { short: "", missed: "" },    // optional if-then plans, shown in the reminder
    tz: "",
  };
  const TYPES = { daily: "A gentle daily prompt (only on days you haven't studied yet)", reviews: "Reviews due",
    weekly: "The weekly review", scheduled: "Tasks you set a reminder on", jobs: "Interviews and follow-ups",
    comeback: "A small restart after 4 or more days away", newjobs: "New postings at your score (with job search on): apply in the first hour",
    marks: "Answers you typed on the phone, once the PC's AI has marked them" };
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const STALE_MIN = 6 * 60;
  const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

  function settings(s) {
    s = s || {};
    const o = JSON.parse(JSON.stringify(DEFAULTS));
    o.on = !!s.on;
    for (const k in o.types) if (s.types && k in s.types) o.types[k] = !!s.types[k];
    if (HM.test(s.daily_at || "")) o.daily_at = s.daily_at;
    if (s.weekly) {
      if (Number.isInteger(s.weekly.day) && s.weekly.day >= 0 && s.weekly.day <= 6) o.weekly.day = s.weekly.day;
      if (HM.test(s.weekly.at || "")) o.weekly.at = s.weekly.at;
    }
    if (s.quiet && HM.test(s.quiet.from || "") && HM.test(s.quiet.to || "")) o.quiet = { from: s.quiet.from, to: s.quiet.to };
    if (Number.isInteger(s.max_per_day) && s.max_per_day >= 1 && s.max_per_day <= 10) o.max_per_day = s.max_per_day;
    for (const k of ["short", "missed"]) if (s.intentions && typeof s.intentions[k] === "string") o.intentions[k] = s.intentions[k].slice(0, 200);
    if (typeof s.tz === "string" && s.tz.length < 60) o.tz = s.tz;
    return o;
  }
  /* problems with a settings object, in words (empty when fine); the PC checks the same before saving */
  function problems(s) {
    const out = [];
    if (!s || typeof s !== "object") return ["settings must be an object"];
    for (const [k, v] of [["daily time", s.daily_at], ["weekly time", s.weekly && s.weekly.at], ["quiet from", s.quiet && s.quiet.from], ["quiet until", s.quiet && s.quiet.to]])
      if (v !== undefined && !HM.test(v || "")) out.push(`${k} must be a time like 19:00`);
    if (s.weekly && s.weekly.day !== undefined && !(Number.isInteger(s.weekly.day) && s.weekly.day >= 0 && s.weekly.day <= 6)) out.push("weekly day must be 0-6");
    if (s.max_per_day !== undefined && !(Number.isInteger(s.max_per_day) && s.max_per_day >= 1 && s.max_per_day <= 10)) out.push("at most 1 to 10 a day");
    if (s.types) for (const k in s.types) if (!(k in DEFAULTS.types)) out.push(`unknown reminder type: ${k}`);
    if (s.tz) { try { new Intl.DateTimeFormat("en", { timeZone: s.tz }); } catch (e) { out.push("unknown time zone"); } }
    return out;
  }

  /* ---- local time in your time zone, as "YYYY-MM-DDTHH:MM" strings (compared as text; arithmetic via toMs) ---- */
  function local(d, tz) {
    const p = {};
    for (const x of new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d)) p[x.type] = x.value;
    return `${p.year}-${p.month}-${p.day}T${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
  }
  const toMs = s => Date.parse(s + ":00Z");
  const fromMs = ms => new Date(ms).toISOString().slice(0, 16);
  const addDays = (day, n) => fromMs(toMs(day + "T00:00") + n * 864e5).slice(0, 10);
  const inQuiet = (hm, q) => q.from === q.to ? false : q.from < q.to ? hm >= q.from && hm < q.to : hm >= q.from || hm < q.to;
  function shift(at, q) {          // a time inside quiet hours moves to when they end
    const hm = at.slice(11);
    if (!inQuiet(hm, q)) return at;
    const day = at.slice(0, 10);
    return (q.from > q.to && hm >= q.from ? addDays(day, 1) : day) + "T" + q.to;
  }
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  /* Today's reminders with their times (in your time zone), whether or not their time has come.
     inp: {settings, sessions:[{started_at, open}], reviews:[{due, status}], tasks:[{id,title,status,remind_at}],
           jobs:[{id,title,company,status,follow_up,interviews}], days:{'YYYY-MM-DD':{type}}, weekdays:{mon:'rest'...}} */
  function today(inp, now) {
    const S = settings(inp.settings), tz = S.tz || "UTC", T = S.types;
    const nowL = local(now || new Date(), tz), day = nowL.slice(0, 10), out = [];
    const add = (id, at, title, body, url, kind) => out.push({ id, at: shift(at, S.quiet), title, body, url: url || "./", kind });
    const studied = new Set((inp.sessions || []).filter(s => s && s.started_at && !s.open).map(s => local(new Date(s.started_at), tz).slice(0, 10)));
    const wd = d => ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date(d + "T00:00Z").getUTCDay()];
    const rest = d => ((inp.days || {})[d] || {}).type === "rest" || (!(inp.days || {})[d] && (inp.weekdays || {})[wd(d)] === "rest");
    const plan = S.intentions;
    // back after 4+ days away (rest days don't count): one small restart instead of the usual prompt
    const last = [...studied].filter(d => d < day).sort().pop();
    let away = 0;
    if (last) for (let d = addDays(last, 1); d < day; d = addDays(d, 1)) away += !rest(d);
    const back = T.comeback && last && away >= 4 && !studied.has(day);
    if (back) add("back:" + last, day + "T" + S.daily_at, "Welcome back",
      `It's been ${away} days. One small task, 15 minutes, is a good restart.${plan.missed ? " Your plan: " + plan.missed : ""}`, "./#/today", "comeback");
    // the day's one reminder
    const due = (inp.reviews || []).filter(r => r && (r.status || "active") === "active" && !r.pending && (r.due || "9999") <= day).length;
    const prompt = T.daily && !back && !studied.has(day) && !rest(day);
    if ((T.reviews && due) || prompt) {
      const title = T.reviews && due ? `${plural(due, "review")} due today` : "Ready for today's prep?";
      const body = (T.reviews && due ? "A few minutes each keeps them from slipping. " : "") +
        (prompt ? "One small task counts." : "") + (plan.short ? ` Your plan: ${plan.short}` : "");
      add("day:" + day, day + "T" + S.daily_at, title, body.trim(), "./#/today", "day");
    }
    if (T.weekly && new Date(day + "T00:00Z").getUTCDay() === S.weekly.day)
      add("week:" + day, day + "T" + S.weekly.at, "Your week in review", "See what you did this week and set next week's goal.", "./#/today", "weekly");
    if (T.scheduled) for (const t of inp.tasks || []) {
      const at = (t && t.remind_at) || "";
      if (/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(at) && ["done", "rejected"].indexOf(t.status) < 0 && (at.slice(0, 10) === day || at.slice(0, 10) === addDays(day, -1)))
        add("task:" + t.id + ":" + at.slice(0, 16), at.slice(0, 16), "Planned: " + t.title, "You set a reminder for this.", "./#/today", "scheduled");
    }
    if (T.jobs) for (const j of inp.jobs || []) {
      if (!j || ["Skipped", "Rejected", "Offer"].indexOf(j.status) >= 0) continue;
      const where = `${j.title} at ${j.company}`;
      if ((j.follow_up || "").slice(0, 10) === day) add("fu:" + j.id + ":" + day, day + "T" + S.quiet.to, "Follow up today", where, "./#/jobs", "jobs");
      let ivs = j.interviews;
      if (typeof ivs === "string") { try { ivs = JSON.parse(ivs); } catch (e) { ivs = []; } }
      for (const iv of ivs || []) {
        const at = ((iv && iv.at) || "").slice(0, 16);
        if (!at) continue;
        const what = `${iv.round ? iv.round + ": " : ""}${where}, ${at.slice(11) || "time not set"}`;
        if (at.slice(0, 10) === addDays(day, 1)) add("ivd:" + j.id + ":" + at, day + "T" + S.daily_at, "Interview tomorrow", what, "./#/jobs", "interview");
        if (at.slice(0, 10) === day && at.slice(11) > S.quiet.to) add("ivm:" + j.id + ":" + at, day + "T" + S.quiet.to, "Interview today", what, "./#/jobs", "interview");
      }
    }
    // new postings (job search on): found in the last 3 hours, still New, at or above your score
    const js = inp.jobsearch || {};
    if (T.newjobs && js.on) {
      const n = (now || new Date()).getTime(), min = Number.isInteger(js.min_score) ? js.min_score : 9;
      for (const j of inp.jobs || []) {
        const f = Date.parse(j && j.found_at || "");
        if (!j || j.status !== "New" || j.closed_at || (j.score || 0) < min || isNaN(f) || n - f > 3 * 36e5 || f > n) continue;
        const p = Date.parse(j.posted_at || ""), mins = Math.max(1, Math.round((n - (isNaN(p) ? f : p)) / 6e4));
        const when = mins < 120 ? `${mins} min ago` : `${Math.round(mins / 60)} h ago`;
        add("new:" + j.id, local(new Date(f), tz), `New: ${j.title} at ${j.company}`, `${isNaN(p) ? "Found" : "Posted"} ${when}, score ${j.score}. Applying early counts most.`, "./#/jobs", "newjob");
      }
    }
    // answers typed on the phone, marked by the PC's local AI when it was next on
    if (T.marks) for (const r of inp.reviews || []) {
      const m = r && r.marked;
      if (!m || m.seen || !m.at || isNaN(Date.parse(m.at))) continue;
      add("marks:" + (r.id || r.title) + ":" + m.at, local(new Date(m.at), tz), "Your answer is marked",
        `${r.title}: ${(m.got || []).length} of ${m.of || 0} key points.`, "./#/today", "marks");
    }
    return out.sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
  }

  /* What to send right now: time come, not stale, not in quiet hours, not sent before, within the daily cap.
     sent: [{id, day}] of what was already sent (day = your local day it was sent). */
  function due(inp, now) {
    const S = settings(inp.settings);
    if (!S.on) return [];
    const nowL = local(now || new Date(), S.tz || "UTC");
    if (inQuiet(nowL.slice(11), S.quiet)) return [];
    const sent = inp.sent || [], seen = new Set(sent.map(x => x.id));
    let used = sent.filter(x => x.day === nowL.slice(0, 10) && !/^iv/.test(x.id)).length;
    const out = [], n = now || new Date(), ids = new Set();
    // yesterday's list too: a reminder that quiet hours moved past midnight is sent this morning
    for (const r of today(inp, new Date(n.getTime() - 864e5)).concat(today(inp, n))) {
      if (ids.has(r.id)) continue;
      ids.add(r.id);
      if (r.at > nowL || toMs(nowL) - toMs(r.at) >= STALE_MIN * 6e4 || seen.has(r.id)) continue;
      if (r.kind !== "interview" && r.kind !== "newjob" && r.kind !== "marks") { if (used >= S.max_per_day) continue; used++; }
      out.push(r);
    }
    // several new postings, or several marked answers, at once: one notification each
    let res = out;
    const nj = res.filter(r => r.kind === "newjob");
    if (nj.length > 1) {
      res = res.filter(r => r.kind !== "newjob");
      res.push({ id: nj.map(r => r.id).join(","), ids: nj.map(r => r.id), at: nj[0].at, kind: "newjob", url: "./#/jobs",
        title: `${nj.length} new postings at your score`, body: nj.slice(0, 4).map(r => r.title.slice(5)).join("; ") + (nj.length > 4 ? "; ..." : "") });
    }
    const mk = res.filter(r => r.kind === "marks");
    if (mk.length > 1) {
      res = res.filter(r => r.kind !== "marks");
      res.push({ id: mk.map(r => r.id).join(","), ids: mk.map(r => r.id), at: mk[0].at, kind: "marks", url: "./#/today",
        title: `${mk.length} answers marked`, body: mk.slice(0, 4).map(r => r.body.split(":")[0]).join("; ") + (mk.length > 4 ? "; ..." : "") });
    }
    return res;
  }

  /* ---------------- Web Push with WebCrypto (browser, Node 18+, Deno) ---------------- */
  const C = (typeof crypto !== "undefined" && crypto.subtle) ? crypto : (typeof require === "function" ? require("crypto").webcrypto : null);
  const enc = new TextEncoder();
  const b64u = buf => { let s = ""; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
  async function hkdf(salt, ikm, info, len) {
    const k = await C.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
    return new Uint8Array(await C.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
  }
  /* RFC 8291 (aes128gcm): encrypt `text` for a subscription's keys {p256dh, auth}. Returns the request body. */
  async function encrypt(text, keys, _test) {
    const ua = unb64u(keys.p256dh), auth = unb64u(keys.auth);
    const eph = _test ? _test.eph : await C.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const asPub = new Uint8Array(await C.subtle.exportKey("raw", eph.publicKey));
    const uaKey = await C.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
    const secret = new Uint8Array(await C.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
    const ikm = await hkdf(auth, secret, cat(enc.encode("WebPush: info\0"), ua, asPub), 32);
    const salt = _test ? _test.salt : C.getRandomValues(new Uint8Array(16));
    const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
    const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
    const key = await C.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
    const ct = new Uint8Array(await C.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, cat(enc.encode(text), new Uint8Array([2]))));
    const head = new Uint8Array(21); head.set(salt); new DataView(head.buffer).setUint32(16, 4096); head[20] = 65;
    return cat(head, asPub, ct);
  }
  /* RFC 8292: the VAPID header for an endpoint. vapid = {public (base64url, 65 bytes), d (base64url), subject} */
  async function vapidHeader(endpoint, vapid, now) {
    const pub = unb64u(vapid.public);
    const key = await C.subtle.importKey("jwk", { kty: "EC", crv: "P-256", d: vapid.d, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ext: true },
      { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const u = new URL(endpoint);
    const part = o => b64u(enc.encode(JSON.stringify(o)));
    const data = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: u.origin, exp: Math.floor((now || Date.now()) / 1000) + 12 * 3600, sub: vapid.subject });
    const sig = await C.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(data));
    return `vapid t=${data}.${b64u(sig)}, k=${vapid.public}`;
  }
  /* send one message to one subscription {endpoint, keys}. Returns the push service's status code. */
  async function send(sub, msg, vapid, fetchImpl) {
    const body = await encrypt(JSON.stringify(msg), sub.keys);
    const r = await (fetchImpl || fetch)(sub.endpoint, { method: "POST", body, headers: {
      "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "21600", Urgency: "normal",
      Authorization: await vapidHeader(sub.endpoint, vapid) } });
    return r.status;
  }

  /* ---------------- the cloud sender: one run (every 15 minutes, from pg_cron) ----------------
     env: {url (project URL), key (service-role key), token (the request's x-remind-token), now, fetch} */
  /* the number on the app icon: what needs you today (reviews due, follow-ups due or overdue, interviews today).
     Shown by the phone app when it's open and carried by every reminder, so it's right with the app closed too. */
  function badgeCount(inp, now) {
    const S = settings(inp.settings), day = local(now || new Date(), S.tz || "UTC").slice(0, 10);
    let n = (inp.reviews || []).filter(r => r && (r.status || "active") === "active" && !r.pending && (r.due || "9999") <= day).length;
    for (const j of inp.jobs || []) {
      if (!j || ["Skipped", "Rejected", "Offer"].indexOf(j.status) >= 0 || j.closed_at) continue;
      if (j.follow_up && j.follow_up.slice(0, 10) <= day) n++;
      let ivs = j.interviews;
      if (typeof ivs === "string") { try { ivs = JSON.parse(ivs); } catch (e) { ivs = []; } }
      for (const iv of ivs || []) if (iv && (iv.at || "").slice(0, 10) === day) n++;
    }
    return n;
  }

  async function run(env) {
    const F = env.fetch || fetch, H = { apikey: env.key, Authorization: "Bearer " + env.key, "Content-Type": "application/json" };
    const get = async path => { const r = await F(env.url + "/rest/v1/" + path, { headers: H }); if (!r.ok) throw new Error(path.split("?")[0] + ": " + r.status); return r.json(); };
    const cfg = (await get("push_config?select=*&id=eq.1"))[0];
    if (!cfg || !env.token || env.token !== cfg.token) return { ok: false, status: 401, error: "wrong or missing token" };
    const vapid = { public: cfg.vapid_public, d: cfg.vapid_private, subject: cfg.subject };
    const subs = await get("push_subscriptions?select=endpoint,owner,keys");
    /* a one-off message from the PC (the release code): straight to the owner's subscribed phones, no reminder rules, not
       logged. Only callers holding the token get here. */
    if (env.direct) {
      const d = env.direct;
      if (typeof d.title !== "string" || typeof d.body !== "string" || !d.title.trim()) return { ok: false, status: 400, error: "a direct message needs a title and a body" };
      let sent = 0;
      // only to the phones of the account named (the owner's): never to other people's phones
      if (typeof d.owner !== "string" || !d.owner) return { ok: false, status: 400, error: "a direct message needs the owner it's for" };
      for (const s of subs.filter(x => x.owner === d.owner)) if ((await send(s, { title: d.title.slice(0, 120), body: d.body.slice(0, 400), url: "./", tag: "direct" }, vapid, F)) < 300) sent++;
      return { ok: true, direct: true, sent };
    }
    const owners = [...new Set(subs.map(s => s.owner))], now = env.now || new Date();
    let sent = 0, gone = 0;
    for (const owner of owners) {
      const rows = async t => (await get(`${t}?select=id,data,deleted&owner=eq.${owner}`)).filter(r => !r.deleted);
      const goals = await rows("prep_goals");
      const g = id => (goals.find(r => r.id === id) || {}).data;
      const st = settings(g("settings:reminders"));
      if (!st.on) continue;
      const days = {};
      for (const r of goals) if (r.id.startsWith("day:")) days[r.id.slice(4)] = r.data;
      const since = Date.now() - 40 * 864e5;
      const inp = { settings: st, weekdays: g("weekdays") || {}, days, jobsearch: g("settings:jobsearch") || {},
        sessions: (await rows("prep_sessions")).map(r => r.data).filter(s => Date.parse(s.started_at || 0) > since),
        reviews: (await rows("prep_reviews")).map(r => Object.assign({}, r.data, { id: r.id })),
        tasks: (await rows("prep_tasks")).map(r => Object.assign({}, r.data, { id: r.id })).filter(t => t.remind_at),
        jobs: await get(`jobs?select=id,title,company,status,follow_up,interviews,score,found_at,posted_at,closed_at&owner=eq.${owner}`),
        sent: (await get(`push_log?select=id,day&owner=eq.${owner}`)).map(x => ({ id: x.id.slice(owner.length + 1), day: x.day })) };
      const list = due(inp, now), badge = badgeCount(inp, now);
      for (const m of list) {
        for (const s of subs.filter(x => x.owner === owner)) {
          const code = await send(s, { title: m.title, body: m.body, url: m.url, tag: m.id, badge }, vapid, F);
          if (code === 404 || code === 410) {          // the phone dropped this subscription
            await F(env.url + "/rest/v1/push_subscriptions?endpoint=in.(" + encodeURIComponent('"' + s.endpoint + '"') + ")", { method: "DELETE", headers: H });
            gone++;
          } else if (code < 300) sent++;
        }
        await F(env.url + "/rest/v1/push_log?on_conflict=id", { method: "POST", headers: Object.assign({ Prefer: "resolution=merge-duplicates" }, H),
          body: JSON.stringify((m.ids || [m.id]).map(id => ({ id: owner + ":" + id, owner, day: local(now, st.tz || "UTC").slice(0, 10), at: now.toISOString() }))) });
      }
    }
    return { ok: true, sent, gone };
  }

  /* ---------------- the settings form (phone and PC; inputs carry data-r) ---------------- */
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  function form(s0, cls, skip, simple) {
    const s = settings(s0), c = cls ? ` class="${cls}"` : "", n = ` style="width:auto;align-self:flex-start"`, cb = ` style="width:18px;height:18px;flex:none;margin:2px 0 0"`;
    const row = (label, inner) => `<label class="lf"><span>${label}</span>${inner}</label>`;
    return `<label style="display:flex;gap:10px;align-items:center;margin-bottom:10px"><input type="checkbox" data-r="on"${cb} ${s.on ? "checked" : ""}> <b>Reminders on</b></label>
      <fieldset class="lf" style="border:1px solid var(--line);border-radius:10px;padding:8px 12px"><legend class="meta">What to remind you of</legend>
      ${Object.keys(TYPES).filter(k => !(skip || []).includes(k)).map(k => `<label style="display:flex;gap:8px;margin:5px 0;align-items:flex-start;text-align:left"><input type="checkbox" data-r="t:${k}"${cb} ${s.types[k] ? "checked" : ""}> <span>${esc(TYPES[k])}</span></label>`).join("")}</fieldset>
      ${simple ? `<details class="lf"><summary style="cursor:pointer;padding:6px 0;font-weight:600">Times and limits</summary>` : ""}
      ${row("The day's reminder at", `<input type="time" data-r="daily_at" value="${s.daily_at}"${c}${n}>`)}
      <div style="display:flex;gap:8px">${row("Weekly review on", `<select data-r="wday"${c}${n}>${DAYS.map((d, i) => `<option value="${i}" ${s.weekly.day === i ? "selected" : ""}>${d}</option>`).join("")}</select>`)}
        ${row("at", `<input type="time" data-r="wat" value="${s.weekly.at}"${c}${n}>`)}</div>
      <div style="display:flex;gap:8px">${row("Quiet from", `<input type="time" data-r="qfrom" value="${s.quiet.from}"${c}${n}>`)}${row("until", `<input type="time" data-r="qto" value="${s.quiet.to}"${c}${n}>`)}</div>
      ${row("At most this many a day (interviews always come)", `<input type="number" min="1" max="10" data-r="max" value="${s.max_per_day}"${c} style="width:80px">`)}
      ${row("Optional plan for short days", `<input data-r="short" maxlength="200" placeholder="If I have only 15 minutes, I'll do one review." value="${esc(s.intentions.short)}"${c}>`)}
      ${row("Optional plan for missed days", `<input data-r="missed" maxlength="200" placeholder="If I miss a session, I'll restart with a small task the next day." value="${esc(s.intentions.missed)}"${c}>`)}${simple ? "</details>" : ""}`;
  }
  /* "19:00", or "tomorrow 08:00" for one quiet hours moved past midnight */
  function when(r, s0, now) {
    const s = settings(s0), d = local(now || new Date(), s.tz || "UTC").slice(0, 10);
    return (r.at.slice(0, 10) === d ? "" : r.at.slice(0, 10) > d ? "tomorrow " : "") + r.at.slice(11);
  }
  function read(box) {
    const v = k => { const e = box.querySelector(`[data-r="${k}"]`); return e ? (e.type === "checkbox" ? e.checked : e.value) : undefined; };
    const types = {};
    for (const k of Object.keys(TYPES)) types[k] = !!v("t:" + k);
    let tz = "";
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { /* keep empty */ }
    return { on: !!v("on"), types, daily_at: v("daily_at"), weekly: { day: +v("wday"), at: v("wat") }, quiet: { from: v("qfrom"), to: v("qto") },
      max_per_day: parseInt(v("max"), 10), intentions: { short: (v("short") || "").trim(), missed: (v("missed") || "").trim() }, tz };
  }

  const Rem = { DEFAULTS, TYPES, DAYS, settings, problems, local, inQuiet, shift, today, due, badgeCount, encrypt, vapidHeader, send, run, b64u, unb64u, form, read, when };
  if (typeof module !== "undefined" && module.exports) module.exports = Rem;
  root.Rem = Rem;
})(typeof self !== "undefined" ? self : typeof globalThis !== "undefined" ? globalThis : this);
