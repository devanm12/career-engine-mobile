/* Phase 4: the library, STAR stories, projects and your questions. Shared by the PC dashboard and the phone app (the
   same file, like today.js and game.js), so both show the same forms and the same checks. The rules match
   career_engine/prep/library.py: nothing is written for you; the app only points out what's missing. */
(function (root) {
  "use strict";
  const C = {
    resource_kinds: ["article", "video", "course", "book", "docs", "repo", "paper", "tool", "other"],
    resource_status: ["to review", "saved", "in progress", "completed", "useful", "not useful", "outdated", "replaced"],
    credibility: ["official", "well-known author", "community", "unknown"],
    difficulty: ["easy", "medium", "hard"],
    project_states: ["planned", "in progress", "done", "can explain"],
    question_types: ["coding", "LLD", "system design", "AI system design", "behavioural", "concept", "AI debugging", "AI feature"],
    roles: ["SDE", "AI", "both"], interview_kinds: ["real", "mock"], went: ["good", "unsure", "bad"]};
  // [field, label, kind, choices or hint]
  const FORMS = {
    resource: [["title", "Title", "text"], ["url", "Link", "url"], ["kind", "Type", "choice", C.resource_kinds], ["status", "Status", "choice", C.resource_status],
      ["topic", "Topic", "topic"], ["author", "Author or publisher", "text"], ["minutes", "Minutes (about)", "number"], ["difficulty", "Difficulty", "choice", C.difficulty],
      ["published", "Published or updated", "text", "e.g. 2025"], ["credibility", "Source", "choice", C.credibility],
      ["why", "Why it's worth it", "long"], ["takeaways", "Key takeaways (yours)", "long"], ["notes", "Notes", "long"], ["replaced_by", "Replaced by (if outdated)", "text"]],
    story: [["title", "Story title", "text"], ["context", "Role or project", "text"], ["situation", "Situation", "long"], ["task", "Task", "long"],
      ["actions", "Actions you took", "long"], ["result", "Result", "long"], ["metrics", "Numbers or evidence (only real ones)", "long"],
      ["skills", "Skills it shows (comma separated)", "list"], ["principles", "Principles (e.g. ownership, bias for action)", "list"],
      ["follow_ups", "Follow-up questions you'd expect", "long"], ["needs_detail", "Where it needs more detail", "long"]],
    project: [["title", "Name", "text"], ["state", "State", "choice", C.project_states], ["purpose", "Purpose", "long"], ["problem", "Problem it solves", "long"],
      ["skills", "Target skills (comma separated)", "list"], ["tech", "Technologies (comma separated)", "list"], ["repo", "Repository or demo link", "url"],
      ["milestones", "Scope and milestones", "long"], ["requirements", "Requirements", "long"], ["architecture", "Architecture and design", "long"],
      ["decisions", "Key decisions", "long"], ["tradeoffs", "Trade-offs", "long"], ["problems", "Problems you hit", "long"],
      ["testing", "Testing and evaluation", "long"], ["results", "Results (performance, quality)", "long"], ["improve", "What you'd improve", "long"],
      ["evidence", "Screenshots or other evidence (links)", "long"], ["explanation", "Your interview explanation", "long"]],
    question: [["title", "Question", "text"], ["type", "Type", "choice", C.question_types], ["role", "Role", "choice", C.roles], ["topic", "Topic", "topic"],
      ["difficulty", "Difficulty", "choice", C.difficulty], ["company", "Company (where you saw it asked)", "text"], ["source", "Source", "text"],
      ["url", "Link", "url"], ["notes", "Notes", "long"]],
    interview: [["title", "Title (e.g. Acme, technical round)", "text"], ["kind", "Real or mock", "choice", C.interview_kinds], ["at", "Date", "date"],
      ["company", "Company", "text"], ["round", "Round", "text", "e.g. Technical 1, HR, System design"], ["asked", "What they asked", "long"],
      ["went", "How it went", "choice", C.went], ["topics", "Topics it touched (weak ones come back as reviews)", "topics"], ["notes", "Notes for next time", "long"]]};
  const DEFAULTS = { resource: { status: "to review", kind: "article", credibility: "unknown" }, project: { state: "planned" },
    question: { type: "concept", role: "both", difficulty: "medium" }, story: {}, interview: { kind: "real", went: "unsure" } };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* the form for one type; inputs carry data-f. topics: [{key, title, track}] */
  function form(type, item, topics, cls) {
    const it = Object.assign({}, DEFAULTS[type], item || {}), c = cls || "";
    return FORMS[type].map(([f, label, kind, extra]) => {
      const v = it[f], id = "lf_" + f;
      let input;
      if (kind === "long") input = `<textarea id="${id}" data-f="${f}" rows="3" class="${c}">${esc(v)}</textarea>`;
      else if (kind === "choice") input = `<select id="${id}" data-f="${f}" class="${c}">${extra.map(x => `<option ${x === v ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
      else if (kind === "topics") input = `<select id="${id}" data-f="${f}" class="${c}" multiple size="6">${topics.map(t => `<option value="${esc(t.key)}" ${(v || []).indexOf(t.key) >= 0 ? "selected" : ""}>${esc(t.title)}</option>`).join("")}</select>`;
      else if (kind === "date") input = `<input id="${id}" data-f="${f}" class="${c}" type="date" value="${esc(v)}">`;
      else if (kind === "topic") input = `<select id="${id}" data-f="${f}" class="${c}"><option value="">(none)</option>${topics.map(t => `<option value="${esc(t.key)}" ${t.key === v ? "selected" : ""}>${esc(t.title)}</option>`).join("")}</select>`;
      else input = `<input id="${id}" data-f="${f}" class="${c}" type="${kind === "number" ? "number" : kind === "url" ? "url" : "text"}" value="${esc(kind === "list" ? (v || []).join(", ") : v)}" ${extra && kind === "text" ? `placeholder="${esc(extra)}"` : ""}>`;
      return `<label class="lf"><span>${esc(label)}</span>${input}</label>`;
    }).join("");
  }
  function read(box, type) {
    const out = { type };
    for (const [f, , kind] of FORMS[type]) {
      const el = box.querySelector(`[data-f="${f}"]`); if (!el) continue;
      out[f] = kind === "topics" ? [...el.selectedOptions].map(o => o.value) : kind === "list" ? el.value.split(",").map(x => x.trim()).filter(Boolean) : kind === "number" ? +el.value || 0 : el.value.trim();
    }
    return out;
  }
  function storyGaps(s) {
    const g = ["situation", "task", "actions", "result"].filter(x => !(s[x] || "").trim()).map(x => "the " + x);
    if ((s.result || "").trim() && !/\d/.test((s.result || "") + " " + (s.metrics || ""))) g.push("a number or evidence for the result, if you have one (never an invented one)");
    if (!(s.skills || []).length) g.push("the skills it shows");
    if (!(s.follow_ups || "").trim()) g.push("follow-up questions you'd expect");
    return g;
  }
  const solvedAlone = a => a.result === "alone" && (+a.ai_level || 0) <= 1;
  function explainMissing(p, attempts) {
    const names = { architecture: "the architecture", tradeoffs: "the trade-offs", problems: "the problems you hit", explanation: "the interview explanation" };
    const miss = Object.keys(names).filter(f => !(p[f] || "").trim()).map(f => names[f]);
    if (!(attempts || []).some(a => a.ref === "project:" + p.id && a.kind === "explain" && solvedAlone(a)))
      miss.push("an explanation of it done alone (log an attempt: Explain, solved alone)");
    return miss;
  }
  /* questions you were asked, from the interview journal: one per line of "What they asked" (prep/library.py
     interview_questions, the same rules) */
  const IV_TYPES = [[/\bdesign (a|an|the)\b|system design|\bscale\b/i, "system design"],
    [/tell me about|a time (when|you)|describe a situation|why (do you|this company|are you)/i, "behavioural"],
    [/\b(class|classes|object-oriented|LLD|parking lot)\b/i, "LLD"],
    [/\b(array|string|linked list|tree|graph|leetcode|given an?|subarray|substring)\b/i, "coding"]];
  function interviewQuestions(ivs) {
    const out = [];
    for (const iv of ivs || []) {
      const lines = String(iv.asked || "").split(/\n+/).map(s => s.replace(/^\s*(?:\d+[.)]|[-*\u2022])\s*/, "").trim()).filter(s => s.length >= 8);
      lines.slice(0, 20).forEach((t, i) => {
        const ty = IV_TYPES.find(([re]) => re.test(t));
        out.push({ id: `iv:${iv.id}:q${i}`, title: t.slice(0, 200), type: ty ? ty[1] : "concept", role: "both", topic: (iv.topics || [])[0] || "",
          difficulty: "medium", companies: iv.company ? [iv.company] : [], url: "", builtin: false, interview: iv.id,
          source: (iv.kind === "mock" ? "Mock interview" : "Interview") + (iv.company ? ": " + iv.company : "") + (iv.round ? ", " + iv.round : "") });
      });
    }
    return out;
  }
  /* topics that came up in interviews that went badly or unsure, most often first: where interviews keep catching you */
  function interviewWeak(ivs) {
    const by = {};
    for (const iv of ivs || []) {
      if (iv.went !== "bad" && iv.went !== "unsure") continue;
      for (const k of iv.topics || []) {
        const w = by[k] = by[k] || { topic: k, bad: 0, unsure: 0, companies: [] };
        w[iv.went] += 1;
        if (iv.company && w.companies.indexOf(iv.company) < 0) w.companies.push(iv.company);
      }
    }
    return Object.values(by).sort((a, b) => (b.bad * 2 + b.unsure) - (a.bad * 2 + a.unsure) || a.topic.localeCompare(b.topic));
  }
  /* the question bank with your record on each (attempts / reviews whose ref is the question id) */
  function bank(builtin, mine, attempts, reviews, interviews) {
    const by = {}; for (const a of attempts || []) (by[a.ref] = by[a.ref] || []).push(a);
    const rev = {}; for (const r of reviews || []) for (const h of r.history || []) if (h.at && h.at > (rev[r.ref] || "")) rev[r.ref] = h.at;
    return (builtin || []).concat((mine || []).map(q => Object.assign({}, q, { companies: q.company ? [q.company] : [], builtin: false })), interviewQuestions(interviews)).map(q => {
      const at = (by[q.id] || []).slice().sort((a, b) => (a.at || "").localeCompare(b.at || ""));
      return Object.assign({}, q, { attempts: at.length, alone: at.filter(solvedAlone).length, last_result: at.length ? at[at.length - 1].result : null, last_reviewed: rev[q.id] || null });
    });
  }
  root.Lib = { C, FORMS, form, read, storyGaps, explainMissing, bank, interviewQuestions, interviewWeak, solvedAlone };
})(typeof window !== "undefined" ? window : globalThis);
