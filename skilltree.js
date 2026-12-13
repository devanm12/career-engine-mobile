/* The skill tree (design doc 10.8; docs/GAME_PLAN.md 4b), drawn the way game skill trees are: a dark board you can drag and
   zoom, round nodes in each branch's colour, rank pips (learning → strong = 1-4 of 4), lines that light up along the
   path you've built, a glow on what's ready to take next, and a side panel with the requirements as a checklist and
   the "Train" action. The topics are your real ones; a node lights up with evidence, never with ticks. "Locked" only
   means its prerequisites aren't at Practicing yet: shown, never enforced.
   Shared by the phone and the PC dashboard (one copy). The page gives a container, the data and two callbacks. */
(function (root) {
  "use strict";
  const DONE = ["practicing", "competent", "strong"];
  const LABELS = { "not started": "Not started", learning: "Learning", practicing: "Practicing", competent: "Competent", strong: "Strong" };
  const RANK = { "not started": 0, learning: 1, practicing: 2, competent: 3, strong: 4 };
  // branch colours, in the curriculum's track order (fixed, never cycled by rank); chosen to read on the dark board
  const HUES = ["#6ea8fe", "#4fd1c5", "#b794f4", "#f6ad55", "#f687b3", "#68d391", "#76e4f7", "#fc8181", "#d6bcfa", "#fbd38d", "#9ae6b4", "#90cdf4"];
  const METAL = { practicing: "#cd8a46", competent: "#c9d1dc", strong: "#f5c542" };
  const R = 24, CX = 150, CY = 100, PAD = 70;

  const icon = k => ((root.SkillIcons || {}).ICONS || {})[k] || null;      // skillicons.js, when the page loads it
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const lvl = (ev, k) => ((ev && ev[k]) || {}).level || "not started";

  /* Which topics to show: all, or one track's plus the prerequisites it borrows from other tracks ('outside'). */
  function pick(topics, after, track) {
    if (!track) return topics.map(t => Object.assign({}, t));
    const own = topics.filter(t => t.track === track), keys = new Set(own.map(t => t.key)), out = [];
    for (const t of own) for (const p of after[t.key] || []) if (!keys.has(p)) { keys.add(p); out.push(p); }
    const by = Object.fromEntries(topics.map(t => [t.key, t]));
    return own.map(t => Object.assign({}, t)).concat(out.filter(k => by[k]).map(k => Object.assign({}, by[k], { outside: true })));
  }

  /* Layered layout: a topic's column is its longest prerequisite chain; rows start in track order and are nudged
     towards their neighbours (barycentre sweeps) so lines cross less. Unlinked topics go to 'alone'. Node x/y are
     centres. */
  function layout(topics, after) {
    const keys = new Set(topics.map(t => t.key)), order = {};
    topics.forEach((t, i) => { order[t.key] = i; });
    const pre = {}, post = {};
    for (const t of topics) { pre[t.key] = (after[t.key] || []).filter(p => keys.has(p)); post[t.key] = []; }
    for (const t of topics) for (const p of pre[t.key]) post[p].push(t.key);
    const linked = topics.filter(t => pre[t.key].length || post[t.key].length);
    const alone = topics.filter(t => !pre[t.key].length && !post[t.key].length).map(t => t.key);
    const col = {}, seen = {};
    const depth = k => {
      if (col[k] != null) return col[k];
      if (seen[k]) return 0;                       // a cycle in tree.json: cut it rather than loop
      seen[k] = true;
      col[k] = pre[k].length ? 1 + Math.max(...pre[k].map(depth)) : 0;
      return col[k];
    };
    linked.forEach(t => depth(t.key));
    const cols = [];
    for (const t of linked) (cols[col[t.key]] = cols[col[t.key]] || []).push(t.key);
    for (const c of cols) c.sort((a, b) => order[a] - order[b]);
    const pos = {};
    cols.forEach(c => c.forEach((k, i) => { pos[k] = i - (c.length - 1) / 2; }));
    const bary = (k, nb) => nb.length ? nb.reduce((s, x) => s + pos[x], 0) / nb.length : pos[k];
    for (let it = 0; it < 6; it++) {
      const down = it % 2 === 0;
      for (const c of down ? cols.slice(1) : cols.slice(0, -1).reverse()) {
        const b = Object.fromEntries(c.map(k => [k, bary(k, down ? pre[k] : post[k])]));
        c.sort((x, y) => (b[x] - b[y]) || (order[x] - order[y]));
        c.forEach((k, i) => { pos[k] = i - (c.length - 1) / 2; });
      }
    }
    const rows = Math.max(1, ...cols.map(c => c.length));
    const nodes = [];
    cols.forEach((c, ci) => c.forEach((k, ri) => {
      const r = ri + (rows - c.length) / 2;
      nodes.push({ key: k, col: ci, row: r, x: PAD + ci * CX, y: PAD + r * CY });
    }));
    const edges = [];
    for (const t of linked) for (const p of pre[t.key]) edges.push({ from: p, to: t.key });
    return { nodes, edges, alone, cols: cols.length, rows,
      width: PAD * 2 + Math.max(0, cols.length - 1) * CX, height: PAD * 2 + (rows - 1) * CY };
  }

  /* A topic's state. 'open' = everything it builds on is at Practicing or above (a root is always open); 'ready' =
     open, has prerequisites, and isn't lit yet: the unlock the "Ready next" list shows. */
  function state(k, after, ev) {
    const level = lvl(ev, k), pre = after[k] || [];
    const missing = pre.filter(p => !DONE.includes(lvl(ev, p))), done = DONE.includes(level);
    return { level, rank: RANK[level] || 0, done, open: !missing.length, ready: !done && level !== "learning" && !missing.length,   // starting topics too
      locked: !done && level !== "learning" && missing.length > 0, pre, missing };
  }

  /* Topics unlocked and waiting, earliest in the tree first. */
  function readyNext(topics, after, ev, n) {
    const lay = layout(topics, after), col = Object.fromEntries(lay.nodes.map(x => [x.key, x.col]));
    return topics.filter(t => state(t.key, after, ev).ready)
      .sort((a, b) => (col[a.key] || 0) - (col[b.key] || 0)).slice(0, n || 6).map(t => t.key);
  }

  /* Everything a topic builds on (up) and everything that builds on it (down). */
  function chain(k, after) {
    const up = new Set(), down = new Set(), post = {};
    for (const [t, ps] of Object.entries(after)) for (const p of ps) (post[p] = post[p] || []).push(t);
    const walk = (x, nb, s) => { for (const y of nb(x) || []) if (!s.has(y)) { s.add(y); walk(y, nb, s); } };
    walk(k, x => after[x], up); walk(k, x => post[x], down);
    return { up: [...up], down: [...down] };
  }

  /* Two letters for the medallion: initials of the first two words ("Arrays & Hashing" → AH, "1-D Dynamic
     Programming" → 1D), or the first two letters of a one-word title. */
  function mono(title) {
    const w = String(title || "?").replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/[\s]+/).filter(x => x && !/^(and|of|the|a|to|in|for|vs)$/i.test(x));
    if (!w.length) return "?";
    if (/^\d/.test(w[0])) return w[0].replace(/-/g, "").slice(0, 2).toUpperCase();
    return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase();
  }

  // the label under a node: up to two lines of about 17 characters, the last cut with "…"
  function lines(s, n) {
    const out = [""];
    for (const w of String(s).split(" ")) {
      const cur = out[out.length - 1];
      if ((cur + " " + w).trim().length <= n) out[out.length - 1] = (cur + " " + w).trim();
      else if (out.length < 2) out.push(w);
      else { out[1] = (out[1] + " " + w).slice(0, n - 1).trimEnd() + "…"; break; }
    }
    return out.map(x => x.length > n ? x.slice(0, n - 1) + "…" : x);
  }

  /* The board's SVG content (without the camera). opts: {focus, sel, hue: {track: colour}}. Nodes are
     <g data-node="key">. */
  function draw(topics, after, ev, opts) {
    opts = opts || {};
    const lay = layout(topics, after), by = Object.fromEntries(topics.map(t => [t.key, t]));
    const at = Object.fromEntries(lay.nodes.map(n => [n.key, n])), hue = opts.hue || {};
    const f = opts.sel && at[opts.sel] ? chain(opts.sel, after) : null;
    const lit = f ? new Set([opts.sel, ...f.up, ...f.down]) : null;
    const edges = lay.edges.map(e => {
      const a = at[e.from], b = at[e.to], x1 = a.x + R, y1 = a.y, x2 = b.x - R, y2 = b.y, m = (x1 + x2) / 2;
      const sf = state(e.from, after, ev), st = state(e.to, after, ev);
      const on = sf.done, flow = on && !st.done;
      const cls = ["st-edge", on ? "lit" : "", flow ? "flow" : "", lit ? (lit.has(e.from) && lit.has(e.to) ? "chain" : "dim") : ""].filter(Boolean).join(" ");
      const d = `M${x1},${y1} C${m},${y1} ${m},${y2} ${x2},${y2}`;
      return `<path class="st-edge-base${lit && !(lit.has(e.from) && lit.has(e.to)) ? " dim" : ""}" d="${d}"/>` +
        `<path class="${cls}" d="${d}" style="--c:${hue[(by[e.from] || {}).track] || "#8aa"}"/>`;
    }).join("");
    const nodes = lay.nodes.map(n => {
      const t = by[n.key], s = state(n.key, after, ev), c = hue[t.track] || "#8aa";
      const kind = s.done ? "lit" : s.level === "learning" ? "learning" : s.open ? "open" : "locked";
      const cls = ["st-node", kind, "lv-" + s.level.replace(" ", ""), t.outside ? "outside" : "",
        lit ? (n.key === opts.sel ? "sel" : lit.has(n.key) ? "chain" : "dim") : ""].filter(Boolean).join(" ");
      const pips = [1, 2, 3, 4].map(i => `<circle class="st-pip${i <= s.rank ? " on" : ""}" cx="${(i - 2.5) * 9}" cy="${R + 9}" r="3"/>`).join("");
      const lab = lines(t.title, 17).map((l, i) => `<text class="st-lab" y="${R + 27 + i * 13}">${esc(l)}</text>`).join("");
      const ring = s.done ? METAL[s.level] : c;
      return `<g class="${cls}" data-node="${esc(n.key)}" transform="translate(${n.x},${n.y})" style="--c:${c};--m:${ring}" tabindex="0" role="button" aria-label="${esc(t.title + ": " + LABELS[s.level] + (s.ready ? ", ready" : s.locked ? ", locked" : ""))}">` +
        `<circle class="st-hit" r="${R + 14}"/><circle class="st-halo" r="${R + 7}"/><circle class="st-ring" r="${R}"/><circle class="st-core" r="${R - 4}"/>` +
        (icon(n.key) ? `<path class="st-ico" d="${icon(n.key).d}" transform="translate(-15,-15) scale(${30 / 512})"/>` : `<text class="st-mono" dy=".35em">${esc(mono(t.title))}</text>`) +
        (s.locked ? `<g class="st-lock" transform="translate(${R * .62},${-R * .62})"><circle r="8"/><rect x="-3.5" y="-1" width="7" height="5.5" rx="1"/><path d="M-2,-1 v-2 a2,2 0 0 1 4,0 v2"/></g>` : "") +
        pips + lab + `</g>`;
    }).join("");
    return { lay, svg: edges + nodes };
  }

  /* The side panel for one topic: branch, rank, why it's at that level, requirements as a checklist, what it leads
     to, and the actions. */
  function detail(k, topics, after, ev, d) {
    const by = Object.fromEntries(topics.map(t => [t.key, t])), t = by[k], s = state(k, after, ev), lab = d.labels;
    const T = x => (by[x] || {}).title || x, nx = Object.keys(after).filter(x => (after[x] || []).includes(k));
    const status = s.done ? (s.level === "strong" ? "Mastered" : "Unlocked") : s.level === "learning" ? "In progress" : s.open ? "Ready to take" : "Locked";
    return `<button class="st-x" data-stclose aria-label="Close">✕</button>
      <div class="st-pk" style="color:${(d.hue || {})[t.track] || "inherit"}">${esc(d.schoolOf(t.track))}</div>
      <h4 class="st-ph">${icon(k) ? `<svg class="st-pico" viewBox="0 0 512 512" aria-hidden="true" style="fill:${(d.hue || {})[t.track] || "#fff"}"><path d="${icon(k).d}"/></svg>` : ""}${esc(t.title)}</h4>
      ${t.real && t.real !== t.title ? `<div class="st-preal">Real topic: <b>${esc(t.real)}</b></div>` : t.hero ? `<div class="st-preal">Hero skill: <b>${esc(t.hero.name)}</b></div>` : ""}
      ${t.hero ? `<p class="st-pflav">${esc(t.hero.why)}</p>` : ""}
      <div class="st-prank"><span class="st-pips">${[1, 2, 3, 4].map(i => `<i class="${i <= s.rank ? "on" : ""}"></i>`).join("")}</span> ${esc(lab[s.level])} · rank ${s.rank} of 4 · <b>${status}</b></div>
      <p class="st-pwhy">${esc(((ev[k] || {}).why) || "Nothing done here yet.")}</p>
      ${s.pre.length ? `<div class="st-preq"><b>Requires</b> (at ${esc(lab.practicing)} or above)${s.pre.map(p => {
        const ok = DONE.includes(lvl(ev, p));
        return `<div class="${ok ? "ok" : ""}" data-stsel="${esc(p)}">${ok ? "✓" : "○"} ${esc(T(p))} <span>· ${esc(lab[lvl(ev, p)])}</span></div>`;
      }).join("")}${s.missing.length && !s.done ? `<p>Never enforced: you can start it now.</p>` : ""}</div>` : ""}
      ${nx.length ? `<div class="st-pnext"><b>Leads to</b> ${nx.map(x => `<span data-stsel="${esc(x)}">${esc(T(x))}</span>`).join("")}</div>` : ""}
      <div class="st-pact"><button class="st-btn main" data-sttrain="${esc(k)}">Train: next item to my backlog</button>${d.attempt ? `<button class="st-btn" data-statt="${esc(k)}">Log an attempt</button>` : ""}</div>`;
  }

  /* One copy of the styling. The board is always dark, like a game's; the HUD above it follows the app's theme. */
  const CSS = `.st-hud{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:baseline;margin:0 0 10px}
.st-hud .st-big{font-size:22px;font-weight:700;font-variant-numeric:tabular-nums}
.st-tabs{display:flex;gap:6px;overflow-x:auto;padding:0 0 10px;scrollbar-width:thin}
.st-tab{flex:0 0 auto;border:1px solid var(--line2);background:var(--surface);color:var(--fg);border-radius:10px;padding:6px 10px;font:inherit;font-size:12.5px;cursor:pointer;text-align:left;min-width:92px}
.st-tab.on{border-color:var(--fg);box-shadow:inset 0 0 0 1px var(--fg)}
.st-tab i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:0}
.st-tab small{display:block;color:var(--muted);font-size:11px}
.st-tab .st-bar{display:block;height:3px;border-radius:2px;background:var(--line);margin-top:4px;overflow:hidden}
.st-tab .st-bar b{display:block;height:100%;border-radius:2px}
.st-board{position:relative;height:min(70vh,720px);border-radius:16px;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;
  background:radial-gradient(ellipse at 30% 20%,#1d2540 0%,#121626 55%,#0b0d17 100%);box-shadow:inset 0 0 0 1px #2a3150}
.st-board.drag{cursor:grabbing}
.st-board>svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.st-board text{font-family:inherit}
.st-dots{fill:#2a3358}
.st-edge-base{fill:none;stroke:#2c3452;stroke-width:3}
.st-edge{fill:none;stroke:transparent;stroke-width:2.5}
.st-edge.lit{stroke:var(--c);filter:drop-shadow(0 0 4px var(--c))}
.st-edge.flow{stroke-dasharray:6 8;animation:st-flow 1.2s linear infinite}
.st-edge.chain{stroke:#fff;stroke-width:3;filter:drop-shadow(0 0 5px #fff)}
.st-edge-base.dim,.st-edge.dim{opacity:.15}
@keyframes st-flow{to{stroke-dashoffset:-28}}
.st-node{cursor:pointer;transition:opacity .2s}
.st-node:focus{outline:none}
.st-hit{fill:transparent}
.st-halo{fill:none;stroke:transparent;stroke-width:3}
.st-ring{fill:#151a2c;stroke:#3a4263;stroke-width:3}
.st-core{fill:#1b2136}
.st-mono{text-anchor:middle;font-size:13px;font-weight:700;fill:#5d668a;letter-spacing:.02em}.st-ico{fill:#5d668a}
.st-panel .st-pico{width:30px;height:30px;vertical-align:-7px;margin-right:8px;display:inline-block}
.st-credit{font-size:11px;color:var(--muted);margin:6px 2px 0}.st-credit a{color:inherit}
.st-lab{text-anchor:middle;font-size:11.5px;fill:#8b93b5}
.st-pip{fill:#2a3150;stroke:#3a4263;stroke-width:1}
.st-pip.on{fill:var(--m);stroke:var(--m)}
.st-lock circle{fill:#0e1120;stroke:#3a4263}.st-lock rect{fill:#6b7396}.st-lock path{fill:none;stroke:#6b7396;stroke-width:1.4}
.st-node.open .st-ring{stroke:var(--c)}.st-node.open .st-mono,.st-node.open .st-ico,.st-node.learning .st-ico{fill:var(--c)}.st-node.open .st-lab{fill:#d5daf0}
.st-node.open .st-halo{stroke:var(--c);opacity:.5;animation:st-pulse 2.2s ease-in-out infinite}
.st-node.learning .st-ring{stroke:var(--c);stroke-dasharray:5 4}.st-node.learning .st-mono{fill:var(--c)}.st-node.learning .st-lab{fill:#d5daf0}
.st-node.lit .st-ring{stroke:var(--m);stroke-width:4}.st-node.lit .st-core{fill:var(--c)}.st-node.lit .st-mono,.st-node.lit .st-ico{fill:#0b0d17}.st-node.lit .st-lab{fill:#fff;font-weight:600}
.st-node.lit .st-core{filter:drop-shadow(0 0 8px var(--c))}
.st-node.lv-strong .st-halo{stroke:#f5c542;opacity:.9;filter:drop-shadow(0 0 6px #f5c542)}
.st-node.outside{opacity:.5}
.st-node.dim{opacity:.22}
.st-node.sel .st-halo{stroke:#fff;opacity:1;animation:none;stroke-width:3.5}
.st-node:hover .st-ring,.st-node:focus-visible .st-ring{stroke-width:5}
.st-node:focus-visible .st-halo{stroke:#fff;opacity:1}
@keyframes st-pulse{0%,100%{opacity:.15;stroke-width:2}50%{opacity:.7;stroke-width:5}}
@media (prefers-reduced-motion:reduce){.st-edge.flow,.st-node.open .st-halo{animation:none}}
.st-zoom{position:absolute;left:12px;bottom:12px;display:flex;flex-direction:column;gap:6px;z-index:2}
.st-zoom button{width:36px;height:36px;border-radius:10px;border:1px solid #3a4263;background:#151a2cdd;color:#d5daf0;font:600 17px/1 inherit;cursor:pointer}
.st-legend{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:12px;color:#aab2d3;background:#0b0d17;border-radius:0 0 12px 12px;margin:-10px 0 0;padding:14px 14px 9px}
.st-legend span{display:inline-flex;align-items:center;gap:6px}
.st-legend i{display:inline-block;width:13px;height:13px;border-radius:50%;border:2px solid #3a4263;background:#151a2c}
.st-legend i.open{border-color:#6ea8fe;box-shadow:0 0 6px #6ea8fe}.st-legend i.lit{border-color:#cd8a46;background:#6ea8fe}.st-legend i.gold{border-color:#f5c542;background:#6ea8fe;box-shadow:0 0 6px #f5c542}
.st-legend i.learn{border:2px dashed #6ea8fe}
.st-panel{position:absolute;top:12px;right:12px;bottom:12px;width:min(340px,calc(100% - 24px));z-index:3;overflow:auto;border-radius:14px;padding:16px;
  background:#121626f2;border:1px solid #2f3757;color:#d5daf0;box-shadow:0 10px 30px #0008;font-size:13px;line-height:1.5}
.st-panel.hide{display:none}
@media (max-width:640px){.st-panel{top:auto;left:8px;right:8px;bottom:8px;width:auto;max-height:62%}
  .st-zoom{top:12px;bottom:auto;flex-direction:row}.st-full .st-zoom{top:calc(env(safe-area-inset-top,0px) + 58px);bottom:auto}}
.st-x{position:absolute;top:8px;right:8px;width:32px;height:32px;border-radius:8px;border:0;background:transparent;color:#8b93b5;font-size:16px;cursor:pointer}
.st-pk{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.st-ph{font-size:18px;margin:2px 30px 6px 0;color:#fff;line-height:1.25}
.st-prank{color:#aab2d3;font-size:12.5px}.st-prank b{color:#fff}
.st-pips{display:inline-flex;gap:3px;vertical-align:-1px}.st-pips i{width:9px;height:9px;border-radius:50%;background:#2a3150;border:1px solid #3a4263}.st-pips i.on{background:#f5c542;border-color:#f5c542}
.st-pwhy{margin:10px 0;color:#d5daf0}
.st-preal{color:#aab2d3;font-size:12.5px;margin:0 0 4px}.st-preal b{color:#fff}
.st-pflav{margin:6px 0 0;color:#c9b98a;font-style:italic;font-size:12.5px}
.st-names{display:inline-flex;border:1px solid var(--line2);border-radius:999px;overflow:hidden;margin-left:auto}
.st-names button{border:0;background:transparent;color:var(--muted);font:inherit;font-size:12.5px;padding:4px 11px;cursor:pointer}
.st-names button.on{background:var(--fg);color:var(--bg)}
.st-preq,.st-pnext{margin:10px 0;color:#aab2d3}.st-preq b,.st-pnext b{color:#fff;margin-right:4px}.st-pnext b{display:block;margin-bottom:4px}
.st-preq div{padding:4px 0;cursor:pointer}.st-preq div.ok{color:#68d391}.st-preq span{color:#8b93b5}.st-preq p{margin:6px 0 0;font-size:12px;color:#8b93b5}
.st-pnext span{display:inline-block;margin:0 6px 6px 0;padding:3px 9px;border-radius:999px;border:1px solid #3a4263;cursor:pointer}
.st-pact{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.st-btn{border-radius:10px;border:1px solid #3a4263;background:#1b2136;color:#d5daf0;padding:9px 13px;font:inherit;font-weight:600;cursor:pointer}
.st-btn.main{background:#f5c542;border-color:#f5c542;color:#1b1500}
.st-alone{margin:10px 0 0;font-size:12.5px;color:var(--muted)}
.st-mode{display:inline-flex;border:1px solid var(--line2);border-radius:999px;overflow:hidden}
.st-mode button{border:0;background:transparent;color:var(--muted);font:inherit;font-size:12.5px;padding:4px 11px;cursor:pointer}
.st-mode button.on{background:var(--fg);color:var(--bg)}
.st-full .st-board{position:fixed;inset:0;height:100vh;height:100dvh;border-radius:0;z-index:1000}
.st-fsx{display:none}.st-full .st-fsx{display:block;position:absolute;top:calc(env(safe-area-inset-top,0px) + 10px);right:10px;z-index:4;width:40px;height:40px;border-radius:12px;border:1px solid #3a4263;background:#151a2cdd;color:#d5daf0;font-size:17px;cursor:pointer}
.st-full .st-zoom{bottom:calc(env(safe-area-inset-bottom,0px) + 12px)}
.st-full .st-fstitle{display:block}.st-fstitle{display:none;position:absolute;top:calc(env(safe-area-inset-top,0px) + 14px);left:12px;max-width:calc(100% - 76px);z-index:2;color:#d5daf0;font-size:13px;pointer-events:none;
  background:#151a2ce6;border:1px solid #3a4263;border-radius:10px;padding:8px 11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st-list{display:flex;flex-direction:column;gap:14px}
.st-bare .st-fstitle{display:none}
.st-open{display:flex;align-items:center;gap:14px;width:100%;margin:0 0 14px;padding:14px 16px;border:1px solid #2c3458;border-radius:18px;cursor:pointer;text-align:left;font:inherit;color:#eef1ff;
  background:radial-gradient(circle at 18% 30%,#2a3a7a 0,transparent 55%),radial-gradient(#ffffff14 1px,transparent 1.4px) 0 0/14px 14px,linear-gradient(135deg,#0d1226,#1a2046);
  box-shadow:0 6px 18px #0b10263d;transition:transform .15s}
.st-open:active{transform:scale(.98)}
.st-oart{position:relative;flex:0 0 130px;height:62px}
.st-oart i{position:absolute;width:38px;height:38px;border-radius:50%;background:#141a30;border:2.5px solid var(--c);display:grid;place-items:center;box-shadow:0 0 10px color-mix(in srgb,var(--c) 45%,transparent);z-index:1}
.st-oart i svg{width:21px;height:21px}
.st-olink{position:absolute;inset:0;width:130px;height:62px}.st-olink path{fill:none;stroke:#8f9bd0;stroke-opacity:.5;stroke-width:2}
.st-otx{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}.st-otx b{font-size:16px}.st-otx small{color:#b9c1e4;font-size:12.5px;line-height:1.35}
.st-oarr{flex:0 0 auto;width:34px;height:34px;border-radius:50%;background:#f5c542;color:#1b1b1b;display:grid;place-items:center;font-weight:700;font-size:17px}
@media (prefers-reduced-motion:no-preference){.st-oarr{animation:st-nudge 2.4s ease-in-out infinite}@keyframes st-nudge{0%,70%,100%{transform:none}80%{transform:translateX(4px)}90%{transform:translateX(-1px)}}}
.st-lgrp h5{margin:0 0 6px;font-size:13px;display:flex;align-items:center;gap:8px}.st-lgrp h5 i{width:9px;height:9px;border-radius:50%;display:inline-block}.st-lgrp h5 small{color:var(--muted);font-weight:400}
.st-li{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:1px solid var(--line);background:var(--surface);color:var(--fg);border-radius:12px;padding:10px 12px;font:inherit;cursor:pointer;margin-bottom:6px;min-height:48px}
.st-li.on{border-color:var(--fg)}
.st-li svg{width:26px;height:26px;flex:0 0 26px}
.st-li .st-lt{flex:1;min-width:0}.st-li .st-lt small{display:block;color:var(--muted);font-size:12px}
.st-tag{font-size:11.5px;font-weight:600;border-radius:999px;padding:2px 9px;white-space:nowrap;border:1px solid var(--line2);color:var(--muted)}
.st-tag.ready{color:#2f6fe0;border-color:#2f6fe0}.st-tag.lit{color:#a9661f;border-color:#a9661f}.st-tag.strong{color:#a07a00;border-color:#d4a514}.st-tag.learning{color:#2f6fe0;border-style:dashed;border-color:#2f6fe0}
.st-ldet{position:relative;border-radius:14px;padding:16px;margin:-2px 0 10px;background:#121626;border:1px solid #2f3757;color:#d5daf0;font-size:13px;line-height:1.5}
.st-ldet .st-pico{width:30px;height:30px;vertical-align:-7px;margin-right:8px;display:inline-block}
body.st-noscroll{overflow:hidden}
.st-alone button{margin:0 4px 4px 0}`;

  function style(doc) {
    doc = doc || (typeof document !== "undefined" ? document : null);
    if (!doc) return;
    const old = doc.getElementById("st-css");
    if (old && old.textContent === CSS) return;
    if (old) old.remove();
    doc.head.insertAdjacentHTML("beforeend", `<style id="st-css">${CSS}</style>`);
  }

  // the camera (zoom and pan) and selection per board survive the page re-rendering it
  const VIEWS = {};

  /* Put the tree into a container and run it: branch tabs with progress, the board (drag to pan, wheel or pinch to
     zoom, +/−/fit buttons, arrow keys between nodes), the panel. d: {topics, after, ev, tracks: [{id, title}],
     labels, attempt (show "Log an attempt"), id (board name for remembering the view), track}; h: {onTrain(key),
     onAttempt(key), onTrack(track)}. */
  function mount(el, d, h) {
    style(el.ownerDocument);
    h = h || {};
    const labels = Object.assign({}, LABELS, d.labels || {});
    const has = new Set(d.topics.map(t => t.track));
    const tracks = (d.tracks || []).filter(x => has.has(x.id));
    const hue = {}; tracks.forEach((x, i) => { hue[x.id] = HUES[i % HUES.length]; });
    const trackNames = Object.fromEntries(tracks.map(x => [x.id, x.title]));
    const V = VIEWS[d.id || "tree"] = VIEWS[d.id || "tree"] || { track: tracks.some(x => x.id === d.track) ? d.track : "", cam: {}, sel: null,
      names: d.hero && d.names !== "topic" ? "hero" : "topic", mode: d.mode === "list" ? "list" : "map", full: false };
    const hero = d.hero || { schools: {}, skills: {} };
    const heroOn = () => V.names === "hero" && !!d.hero;
    const schoolOf = tr => heroOn() && hero.schools[tr] ? `${hero.schools[tr].name} · ${trackNames[tr] || tr}` : (trackNames[tr] || tr);
    const dd = Object.assign({}, d, { labels, hue, trackNames, schoolOf });
    // the names shown: the hero's (title), the real topic kept as 'real'; or the real ones, with the hero's as 'hero'
    const named = () => d.topics.map(t => Object.assign({}, t, { real: t.title, hero: hero.skills[t.key] || null },
      heroOn() && hero.skills[t.key] ? { title: hero.skills[t.key].name } : {}));

    // a phone: the list is the page, and the map is something you open, full screen and uncluttered
    const small = () => !!(root.matchMedia && root.matchMedia("(max-width:640px)").matches);
    const mode = () => small() ? (V.full ? "map" : "list") : V.mode;
    function render() {
      const topics = named(), shown = pick(topics, d.after, V.track);
      const g = draw(shown, d.after, d.ev, { sel: V.sel, hue }), lay = g.lay;
      const all = topics, litN = all.filter(t => DONE.includes(lvl(d.ev, t.key))).length;
      const readyN = all.filter(t => state(t.key, d.after, d.ev).ready).length;
      const tab = (id, title, c, ks) => {
        const n = ks.filter(k => DONE.includes(lvl(d.ev, k))).length;
        return `<button class="st-tab${id === V.track ? " on" : ""}" data-treetrack="${esc(id)}" title="${esc(trackNames[id] || "")}">${c ? `<i style="background:${c}"></i>` : ""}${esc(title)}<small>${n} of ${ks.length} lit</small><span class="st-bar"><b style="width:${ks.length ? Math.round(100 * n / ks.length) : 0}%;background:${c || "var(--fg)"}"></b></span></button>`;
      };
      const ready = readyNext(V.track ? all.filter(t => t.track === V.track) : all, d.after, d.ev, 6);
      const by = Object.fromEntries(all.map(t => [t.key, t]));
      const ico = t => { const i = root.SkillIcons && root.SkillIcons.ICONS[t.key];
        return i ? `<svg viewBox="0 0 512 512" aria-hidden="true" style="fill:${hue[t.track] || "currentColor"}"><path d="${i.d}"/></svg>` : `<svg viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="9" fill="${hue[t.track] || "#888"}"/></svg>`; };
      function openHtml(shown) {          // the way into the map on a phone: a card that looks like a piece of it
        const lay0 = layout(shown, d.after), first = lay0.nodes.slice().sort((a, b) => a.col - b.col || a.row - b.row);
        const pickT = [...ready.filter(k => shown.some(x => x.key === k)).map(k => by[k]), ...first.map(n => by[n.key])]
          .filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 4);
        const where = V.track ? (heroOn() && hero.schools[V.track] ? hero.schools[V.track].name : trackNames[V.track] || "") : "";
        return `<button class="st-open" data-stfull="1" aria-label="Open the skill map, full screen"><span class="st-oart" aria-hidden="true">${
          pickT.map((x, i) => `<i style="--c:${hue[x.track] || "#8aa"};left:${i * 30}px;top:${i % 2 ? 22 : 4}px">${ico(x)}</i>`).join("")}<svg class="st-olink" viewBox="0 0 120 60"><path d="M18 22 C 32 22, 34 40, 48 40 S 64 22, 78 22 S 94 40, 108 40"/></svg></span>` +
          `<span class="st-otx"><b>Open the skill map</b><small>${shown.length} topics${where ? " in " + esc(where) : ""} and how they lead into each other</small></span><span class="st-oarr" aria-hidden="true">→</span></button>`;
      }
      function listHtml(shown, all) {     // every topic as a tappable row, by branch, the order the tree reads in
        const lay0 = layout(shown, d.after), order = new Map(lay0.nodes.map(n => [n.key, n.col * 1000 + n.row]));
        const groups = (V.track ? tracks.filter(x => x.id === V.track) : tracks).map(x => [x, shown.filter(t => t.track === x.id)
          .sort((a, b) => (order.get(a.key) ?? 1e9) - (order.get(b.key) ?? 1e9))]).filter(([, ts]) => ts.length);
        const tag = k => { const s = state(k, d.after, d.ev), lv = lvl(d.ev, k);
          return s.done ? (lv === "strong" ? `<span class="st-tag strong">Gold</span>` : `<span class="st-tag lit">Lit</span>`)
            : lv === "learning" ? `<span class="st-tag learning">Learning</span>` : s.ready ? `<span class="st-tag ready">Ready</span>` : `<span class="st-tag">Locked</span>`; };
        return `<div class="st-list">${groups.map(([x, ts]) => `<div class="st-lgrp"><h5><i style="background:${hue[x.id]}"></i>${esc(heroOn() && hero.schools[x.id] ? hero.schools[x.id].name : x.title)} <small>${ts.filter(t => DONE.includes(lvl(d.ev, t.key))).length} of ${ts.length} lit</small></h5>` +
          ts.map(t => `<button class="st-li${V.sel === t.key ? " on" : ""}" data-stsel="${esc(t.key)}" data-stli="${esc(t.key)}" aria-expanded="${V.sel === t.key}">${ico(t)}<span class="st-lt">${esc(t.title)}<small>${esc(heroOn() && t.hero ? t.real : labels[lvl(d.ev, t.key)])}</small></span>${tag(t.key)}</button>` +
            (V.sel === t.key ? `<div class="st-ldet">${detail(t.key, all, d.after, d.ev, dd)}</div>` : "")).join("") + `</div>`).join("")}</div>`;
      }
      const modeSw = small() ? "" : `<span class="st-mode" role="group" aria-label="View"><button data-stmode="map" class="${V.mode === "map" ? "on" : ""}">Map</button><button data-stmode="list" class="${V.mode === "list" ? "on" : ""}">List</button></span>`;
      const M = mode(), bare = small() && V.full;      // full screen on a phone: only the close button over the map
      el.classList.toggle("st-full", V.full && M === "map");
      el.classList.toggle("st-bare", bare);
      if (el.ownerDocument && el.ownerDocument.body) el.ownerDocument.body.classList.toggle("st-noscroll", V.full && M === "map");
      el.innerHTML = `<div class="st-hud">${modeSw}<span><span class="st-big">${litN}</span> of ${all.length} topics lit</span><span><span class="st-big">${readyN}</span> ready to take</span>${d.hero ? `<span class="st-names" role="group" aria-label="Names"><button data-stnames="hero" class="${heroOn() ? "on" : ""}">Hero names</button><button data-stnames="topic" class="${heroOn() ? "" : "on"}">Topic names</button></span>` : ""}${ready.length ? `<span class="meta">Next: ${ready.map(k => `<a href="#" data-stsel="${esc(k)}">${esc(by[k].title)}</a>`).join(", ")}</span>` : ""}</div>` +
        `<div class="st-tabs" role="tablist" aria-label="Branch">${tab("", "All branches", "", all.map(t => t.key))}${tracks.map(x => tab(x.id, heroOn() && hero.schools[x.id] ? hero.schools[x.id].name : x.title, hue[x.id], all.filter(t => t.track === x.id).map(t => t.key))).join("")}</div>` +
        (M === "list" ? (small() ? openHtml(shown) : "") + listHtml(shown, all) :
        `<div class="st-board" tabindex="-1"><button class="st-fsx" data-stfull="0" aria-label="Close full screen">✕</button><div class="st-fstitle">${esc(V.track ? (heroOn() && hero.schools[V.track] ? hero.schools[V.track].name : trackNames[V.track] || "") : "All branches")} · pinch to zoom, tap a topic</div><svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Skill tree"><defs><pattern id="st-dot" width="28" height="28" patternUnits="userSpaceOnUse"><circle class="st-dots" cx="2" cy="2" r="1.2"/></pattern></defs><g class="st-cam"><rect x="-4000" y="-4000" width="8000" height="8000" fill="url(#st-dot)"/>${g.svg}</g></svg>` +
        (bare ? "" : `<div class="st-zoom"><button data-stz="in" aria-label="Zoom in">+</button><button data-stz="out" aria-label="Zoom out">−</button><button data-stz="fit" aria-label="Fit the whole tree">⤢</button>${V.full ? "" : `<button data-stfull="1" aria-label="Full screen">⛶</button>`}</div>`) +
        `<div class="st-panel hide" role="dialog" aria-label="Topic"></div></div>`) +
        `<div class="st-legend"><span><i></i>Locked</span><span><i class="open"></i>Ready to take</span><span><i class="learn"></i>Learning</span><span><i class="lit"></i>Lit: bronze, then silver</span><span><i class="gold"></i>Strong (gold)</span><span>●●○○ rank, 1-4</span></div>` +
        (root.SkillIcons ? `<div class="st-credit">${esc(root.SkillIcons.credit())} (<a href="https://game-icons.net" target="_blank" rel="noopener">game-icons.net</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">licence</a>)</div>` : "") +
        (lay.alone.length ? `<p class="st-alone">On their own (nothing before or after them): ${lay.alone.map(k => `<button class="chip" data-stsel="${esc(k)}">${esc(by[k].title)} · ${esc(labels[lvl(d.ev, k)])}</button>`).join("")}</p>` : "");
      el.onclick = click;
      if (M === "list") {           // the list: no camera; bring the chosen topic into view
        const li = V.sel && el.querySelector(`[data-stli="${CSS_ESC(V.sel)}"]`);
        if (li && V.centre && li.scrollIntoView) li.scrollIntoView({ block: "nearest", behavior: "smooth" });
        V.centre = null; return;
      }
      const board = el.querySelector(".st-board"), cam = el.querySelector(".st-cam"), panel = el.querySelector(".st-panel");
      const W = () => board.clientWidth || 800, H = () => board.clientHeight || 500;
      const key = V.track || "*";
      // on a phone the controls sit along the top: keep that strip clear of topics (it can still be scrolled under)
      const TOP = () => bare ? 58 : W() <= 640 ? 60 : 0;
      const fitK = () => Math.max(.3, Math.min(1.2, (W() - 40) / lay.width, (H() - 40 - TOP()) / lay.height));
      const kMin = () => Math.min(.85, fitK() * .85), kMax = 2.2;
      // the tree can't be dragged away: at most a margin of empty board past its edges (centred when it all fits)
      const clamp = c => {
        c.k = Math.max(kMin(), Math.min(kMax, c.k));
        const pad = Math.min(80, Math.min(W(), H()) * .25);
        for (const [ax, size, view] of [["x", lay.width, W()], ["y", lay.height, H()]]) {
          const top = ax === "y" ? TOP() : 0, span = size * c.k, lo = view - span - pad, hi = pad + top;
          c[ax] = lo <= hi ? Math.max(lo, Math.min(hi, c[ax])) : Math.max(hi, Math.min(lo, c[ax]));
        }
      };
      const apply = () => { const c = V.cam[key]; clamp(c); cam.setAttribute("transform", `translate(${c.x},${c.y}) scale(${c.k})`); };
      const fit = () => {
        const k = fitK();
        V.cam[key] = { k, x: (W() - lay.width * k) / 2, y: TOP() + (H() - TOP() - lay.height * k) / 2 }; apply();
      };
      const start = () => {      // first look: readable size, showing where you are (lit and ready topics), not a speck
        const k0 = Math.min(1.2, (W() - 40) / lay.width, (H() - 40) / lay.height);
        if (k0 >= .7) return fit();
        const k = .85, focus = lay.nodes.filter(n => { const s = state(n.key, d.after, d.ev); return s.done || s.ready || s.level === "learning"; });
        const ys = (focus.length ? focus : lay.nodes).map(n => n.y), xs = (focus.length ? focus : lay.nodes).map(n => n.x);
        const cy = (Math.min(...ys) + Math.max(...ys)) / 2, x0 = Math.max(0, Math.min(...xs) - 90);
        const y0 = Math.min(...ys);     // centred on them, but never with the first one tucked under the controls
        V.cam[key] = { k, x: 20 - x0 * k, y: Math.max(TOP() + (H() - TOP()) / 2 - cy * k, TOP() + R + 24 - y0 * k) }; apply();
      };
      if (V.cam[key]) apply(); else start();
      if (V.centre) {          // bring a chosen topic into view, clear of the panel
        const n = lay.nodes.find(x => x.key === V.centre), c = V.cam[key];
        if (n) { const wide = W() > 640; c.x = (wide ? (W() - 360) / 2 : W() / 2) - n.x * c.k; c.y = (wide ? H() / 2 : H() * .22) - n.y * c.k; apply(); }
        V.centre = null;
      }
      const zoomAt = (f, px, py) => {
        const c = V.cam[key], k = Math.max(kMin(), Math.min(kMax, c.k * f));
        c.x = px - (px - c.x) * (k / c.k); c.y = py - (py - c.y) * (k / c.k); c.k = k; apply();
      };
      const showPanel = () => {
        if (!V.sel || !by[V.sel]) { panel.classList.add("hide"); panel.innerHTML = ""; return; }
        panel.innerHTML = detail(V.sel, topics, d.after, d.ev, dd); panel.classList.remove("hide");
      };
      showPanel();
      const select = (k, centre) => { go(k, centre); };
      // dragging, pinching and tapping
      const pts = new Map(); let moved = 0, pinch = null, downNode = null, lastTap = 0;
      board.onpointerdown = e => {
        if (e.target.closest(".st-panel,.st-zoom,.st-fsx")) return;
        try { board.setPointerCapture(e.pointerId); } catch (x) { /* a synthetic or finished pointer */ }
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0;
        downNode = e.target.closest && e.target.closest("g[data-node]");
        if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) }; }
        board.classList.add("drag");
      };
      board.onpointermove = e => {
        const p = pts.get(e.pointerId); if (!p) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
        if (pts.size === 2 && pinch) {
          const [a, b] = [...pts.values()], dist = Math.hypot(a.x - b.x, a.y - b.y), r = board.getBoundingClientRect();
          zoomAt(dist / pinch.dist, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); pinch.dist = dist; moved += 10; return;
        }
        moved += Math.abs(dx) + Math.abs(dy);
        const c = V.cam[key]; c.x += dx; c.y += dy; apply();
      };
      const up = e => {
        if (!pts.has(e.pointerId)) return;
        pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
        if (!pts.size) board.classList.remove("drag");
        if (!pts.size && moved < 6 && downNode) { const k = downNode.getAttribute("data-node"); select(V.sel === k ? null : k, false); }
        else if (!pts.size && moved < 6 && !downNode) {     // double-tap empty board: zoom in there
          const now = Date.now(), r = board.getBoundingClientRect();
          if (now - lastTap < 320) { zoomAt(1.6, e.clientX - r.left, e.clientY - r.top); lastTap = 0; } else lastTap = now;
        }
        downNode = null;
      };
      board.onpointerup = up; board.onpointercancel = up;
      board.onwheel = e => { e.preventDefault(); const r = board.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top); };
      board.onkeydown = e => {
        const g0 = e.target.closest && e.target.closest("g[data-node]");
        if (g0 && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); select(g0.getAttribute("data-node"), true); return; }
        if (e.key === "Escape" && V.sel) { select(null); return; }
        if (e.key === "Escape" && V.full) { V.full = false; render(); return; }
        if (g0 && /^Arrow/.test(e.key)) {     // move between nodes: left/right along the tree, up/down in the column
          e.preventDefault();
          const n = lay.nodes.find(x => x.key === g0.getAttribute("data-node"));
          const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
          const cand = lay.nodes.filter(x => dir[0] ? x.col === n.col + dir[0] : x.col === n.col && Math.sign(x.row - n.row) === dir[1])
            .sort((a, b) => Math.abs(a.row - n.row) - Math.abs(b.row - n.row));
          const t2 = cand[0] && el.querySelector(`g[data-node="${CSS_ESC(cand[0].key)}"]`); if (t2) t2.focus();
        }
      };
      zoomFn = (v) => { if (v === "fit") fit(); else zoomAt(v === "in" ? 1.25 : .8, W() / 2, H() / 2); };
    }
    let zoomFn = null;
    function click(e) {
      {
        const z = e.target.closest("[data-stz]");
        if (z) { if (zoomFn) zoomFn(z.dataset.stz); return; }
        const fs = e.target.closest("[data-stfull]");
        if (fs) { V.full = fs.dataset.stfull === "1"; if (V.full && small()) V.sel = null; delete V.cam[V.track || "*"]; render(); return; }   // a fresh view for the new size
        const md = e.target.closest("[data-stmode]");
        if (md) { V.mode = md.dataset.stmode; V.full = false; if (h.onMode) h.onMode(V.mode); render(); return; }
        const tr = e.target.closest("[data-treetrack]");
        if (tr) { V.track = tr.dataset.treetrack; V.sel = null; if (h.onTrack) h.onTrack(V.track); render(); return; }
        const nm = e.target.closest("[data-stnames]");
        if (nm) { V.names = nm.dataset.stnames; if (h.onNames) h.onNames(V.names); render(); return; }
        const s = e.target.closest("[data-stsel]");
        if (s) { e.preventDefault(); const k = s.dataset.stsel; go(mode() === "list" && V.sel === k ? null : k, true); return; }
        if (e.target.closest("[data-stclose]")) { go(null); return; }
        const t = e.target.closest("[data-sttrain]"); if (t && h.onTrain) { h.onTrain(t.dataset.sttrain); return; }
        const a = e.target.closest("[data-statt]"); if (a && h.onAttempt) h.onAttempt(a.dataset.statt);
      }
    }
    function go(k, centre) {
      V.sel = k || null;
      if (k && !pick(named(), d.after, V.track).some(x => x.key === k)) V.track = "";   // from another branch: show all
      V.centre = k && centre ? k : null;
      render();
      const g2 = k && el.querySelector(`g[data-node="${CSS_ESC(k)}"]`);
      if (g2 && g2.focus) g2.focus({ preventScroll: true });
    }
    render();
    return { select: k => go(k, true), render };
  }
  const CSS_ESC = s => String(s).replace(/["\\]/g, "\\$&");

  const ST = { DONE, LABELS, RANK, HUES, CSS, pick, layout, state, readyNext, chain, mono, lines, draw, detail, style, mount };
  if (typeof module !== "undefined" && module.exports) module.exports = ST;
  root.SkillTree = ST;
})(typeof self !== "undefined" ? self : typeof globalThis !== "undefined" ? globalThis : this);
