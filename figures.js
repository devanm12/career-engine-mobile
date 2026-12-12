/* Figures for quiz questions: small SVG drawings made from a description in questions.json ("f"), the same on the
   PC and the phone. Drawn, not generated images, so every label and number is exact; they use the page's own colours
   (light and dark) and carry a text description for screen readers.

   Kinds (f.t):
     code   {src}                                   a code block
     table  {head: [...], rows: [[...]]}            a small table
     array  {v: [...], hl: [indexes]}               array cells with their indexes
     tree   {v: [label, left, right]}               a binary tree (left/right: the same shape, or null)
     graph  {n: {A: [x, y]}, e: [[a, b, w?]], dir}  nodes at grid positions, edges with optional weights; dir: arrows
     grid   {rows: ["1100", ...]}                   a grid: 1 filled, 0 empty, # wall, other letters shown
     line   {x, y, xs?, s: [[name, [values]]]}      a line chart, up to 3 series, one y axis
     flame  {f: [[depth, start, width, name]], total}  a flame graph, the root at the bottom
     boxes  {n: {id: [label, col, row]}, e: [[a, b, label?]]}  boxes and arrows (an architecture)
     seq    {a: [actors], m: [[from, to, label]]}   a sequence diagram
   Fig.render(f) returns HTML; Fig.alt(f) the text description; Fig.KINDS lists the kinds.
   Fig.guide(g) draws a study item's guide (tracks.json 'guide': {names: a table figure, points: [[heading, text]]}),
   folded by default. */
(function (root) {
  "use strict";
  const KINDS = ["code", "table", "array", "tree", "graph", "grid", "line", "flame", "boxes", "seq"];
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const num = v => Math.round(v * 10) / 10;
  const CSS = `.fig{display:block;width:100%;height:auto;margin:6px 0 12px;font:13px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;
--s1:#257de0;--s2:#f47230;--s3:#00b894;-webkit-user-select:none;user-select:none}
@media (prefers-color-scheme:dark){:root:where(:not([data-theme=light])) .fig{--s1:#338ced;--s2:#e76624;--s3:#00a888}}
:root[data-theme=dark] .fig{--s1:#338ced;--s2:#e76624;--s3:#00a888}
.fig text{fill:var(--fg)}.fig .mu{fill:var(--muted)}.fig .ln{stroke:var(--line2,var(--muted));stroke-width:1.5;fill:none}
.fig .grid{stroke:var(--line);stroke-width:1}.fig .nd{fill:var(--surface);stroke:var(--fg);stroke-width:1.5}
.fig .hl{fill:color-mix(in srgb,var(--accent) 22%,var(--surface));stroke:var(--accent);stroke-width:2}
.fig .cell{fill:var(--surface);stroke:var(--line2,var(--muted));stroke-width:1}.fig .on{fill:color-mix(in srgb,var(--s1) 45%,var(--surface))}
.fig .wall{fill:var(--fg)}.fig .wbg{fill:var(--surface)}.fig .box{fill:var(--surface2);stroke:var(--line2,var(--muted));stroke-width:1.2}
.fig .fr{stroke:var(--surface);stroke-width:2}
pre.fig-code{background:var(--surface2);border-radius:10px;padding:10px 12px;margin:6px 0 12px;overflow-x:auto;font:13px/1.45 ui-monospace,Consolas,monospace;white-space:pre;-webkit-user-select:text;user-select:text}
table.fig-table{border-collapse:collapse;margin:6px 0 12px;font-size:13.5px}
table.fig-table th,table.fig-table td{border:1px solid var(--line);padding:5px 10px;text-align:left}table.fig-table th{background:var(--surface2);font-weight:600}
details.guide{margin:6px 0 2px}details.guide>summary{cursor:pointer;color:var(--accent);font-size:13px;font-weight:600;-webkit-user-select:none;user-select:none}
details.guide .gwrap{overflow-x:auto}details.guide table.fig-table{font-size:12.5px}details.guide p{margin:6px 0;font-size:13.5px;line-height:1.5}`;
  function style() {
    if (typeof document === "undefined" || document.getElementById("figCss")) return;
    const s = document.createElement("style");
    s.id = "figCss";
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  const svg = (w, h, body, alt) => `<svg class="fig" viewBox="0 0 ${num(w)} ${num(h)}" style="max-width:${Math.round(w)}px" role="img" aria-label="${esc(alt)}">${body}</svg>`;
  const arrowDefs = id => `<defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--fg)"/></marker></defs>`;
  let uid = 0;

  /* ---------- text descriptions ---------- */
  function treeText(v) {
    if (!Array.isArray(v)) return "";
    const kids = [v[1], v[2]].map(x => (Array.isArray(x) ? treeText(x) : "none"));
    return v[1] == null && v[2] == null ? String(v[0]) : `${v[0]} (left: ${kids[0]}; right: ${kids[1]})`;
  }
  function alt(f) {
    if (!f || typeof f !== "object") return "";
    switch (f.t) {
      case "code": return "Code: " + f.src;
      case "table": return "Table. " + [f.head].concat(f.rows || []).map(r => (r || []).join(", ")).join(". ");
      case "array": return "Array: " + (f.v || []).join(", ") + (f.hl && f.hl.length ? `; highlighted index ${f.hl.join(", ")}` : "");
      case "tree": return "Binary tree: " + treeText(f.v);
      case "graph": return `${f.dir ? "Directed graph" : "Graph"}, edges: ` + (f.e || []).map(e => `${e[0]}${f.dir ? " to " : "-"}${e[1]}${e[2] != null ? " (" + e[2] + ")" : ""}`).join(", ");
      case "grid": return "Grid, rows: " + (f.rows || []).join(" / ");
      case "line": return `Line chart of ${f.y || "value"} by ${f.x || "x"}: ` + (f.s || []).map(s => `${s[0]}: ${(s[1] || []).join(", ")}`).join("; ");
      case "flame": return "Flame graph: " + (f.f || []).map(r => `${r[3]} (${Math.round(100 * r[2] / (f.total || 100))}%, level ${r[0]})`).join(", ");
      case "boxes": return "Diagram: " + (f.e || []).map(e => `${(f.n[e[0]] || [e[0]])[0]} to ${(f.n[e[1]] || [e[1]])[0]}${e[2] ? " (" + e[2] + ")" : ""}`).join(", ");
      case "seq": return "Sequence: " + (f.m || []).map(m => `${m[0]} to ${m[1]}: ${m[2]}`).join("; ");
    }
    return "";
  }

  /* ---------- drawings ---------- */
  function tree(f) {
    const pos = [];
    let i = 0, depth = 0;
    (function walk(v, d, parent) {
      if (!Array.isArray(v)) return;
      const me = { label: v[0], d, parent };
      walk(v[1], d + 1, me);
      me.x = i++;
      pos.push(me);
      depth = Math.max(depth, d);
      walk(v[2], d + 1, me);
    })(f.v, 0, null);
    const X = n => 26 + n.x * 44, Y = n => 24 + n.d * 56;
    const w = 52 + Math.max(0, i - 1) * 44, h = 48 + depth * 56;
    const edges = pos.filter(n => n.parent).map(n => `<line class="ln" x1="${X(n.parent)}" y1="${Y(n.parent)}" x2="${X(n)}" y2="${Y(n)}"/>`).join("");
    const nodes = pos.map(n => `<circle class="${(f.hl || []).map(String).includes(String(n.label)) ? "hl" : "nd"}" cx="${X(n)}" cy="${Y(n)}" r="16"/><text x="${X(n)}" y="${Y(n) + 4.5}" text-anchor="middle">${esc(n.label)}</text>`).join("");
    return svg(w, h, edges + nodes, alt(f));
  }
  function graph(f) {
    const n = f.n || {}, ids = Object.keys(n), S = 64, P = 26;
    const xs = ids.map(k => n[k][0]), ys = ids.map(k => n[k][1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys);
    const X = k => P + (n[k][0] - x0) * S, Y = k => P + (n[k][1] - y0) * S;
    const w = 2 * P + (Math.max(...xs) - x0) * S, h = 2 * P + (Math.max(...ys) - y0) * S;
    const id = "figA" + (++uid);
    let body = f.dir ? arrowDefs(id) : "";
    for (const e of f.e || []) {
      if (!(e[0] in n) || !(e[1] in n)) continue;
      const ax = X(e[0]), ay = Y(e[0]), bx = X(e[1]), by = Y(e[1]), L = Math.hypot(bx - ax, by - ay) || 1;
      const ux = (bx - ax) / L, uy = (by - ay) / L;
      body += `<line class="ln" x1="${num(ax + ux * 17)}" y1="${num(ay + uy * 17)}" x2="${num(bx - ux * (f.dir ? 19 : 17))}" y2="${num(by - uy * (f.dir ? 19 : 17))}"${f.dir ? ` marker-end="url(#${id})"` : ""}/>`;
      if (e[2] != null) {
        const mx = (ax + bx) / 2 - uy * 11, my = (ay + by) / 2 + ux * 11;
        body += `<text class="mu" x="${num(mx)}" y="${num(my + 4)}" text-anchor="middle" style="font-weight:600">${esc(e[2])}</text>`;
      }
    }
    for (const k of ids) body += `<circle class="${(f.hl || []).includes(k) ? "hl" : "nd"}" cx="${num(X(k))}" cy="${num(Y(k))}" r="16"/><text x="${num(X(k))}" y="${num(Y(k) + 4.5)}" text-anchor="middle">${esc(k)}</text>`;
    return svg(w, h, body, alt(f));
  }
  function grid(f) {
    const rows = f.rows || [], C = 28, cols = Math.max(0, ...rows.map(r => r.length));
    let body = "";
    rows.forEach((r, y) => [...r].forEach((ch, x) => {
      const cls = ch === "1" ? "cell on" : ch === "#" ? "wall" : "cell";
      body += `<rect class="${cls}" x="${2 + x * C}" y="${2 + y * C}" width="${C}" height="${C}"/>`;
      if (!"01#.".includes(ch)) body += `<text x="${2 + x * C + C / 2}" y="${2 + y * C + C / 2 + 4.5}" text-anchor="middle" style="font-weight:600">${esc(ch)}</text>`;
    }));
    return svg(4 + cols * C, 4 + rows.length * C, body, alt(f));
  }
  function array(f) {
    const v = f.v || [], W = 40;
    let body = "";
    v.forEach((x, i) => {
      body += `<rect class="${(f.hl || []).includes(i) ? "hl" : "cell"}" x="${2 + i * W}" y="2" width="${W}" height="34"/>`
        + `<text x="${2 + i * W + W / 2}" y="24" text-anchor="middle">${esc(x)}</text><text class="mu" x="${2 + i * W + W / 2}" y="52" text-anchor="middle" style="font-size:11px">${i}</text>`;
    });
    return svg(4 + v.length * W, 58, body, alt(f));
  }
  function niceRange(lo, hi) {
    if (lo === hi) { lo -= 1; hi += 1; }
    const step = Math.pow(10, Math.floor(Math.log10((hi - lo) / 4)));
    const st = [1, 2, 2.5, 5, 10].map(m => m * step).find(s => (hi - lo) / s <= 5) || step * 10;
    return { lo: Math.floor(lo / st) * st, hi: Math.ceil(hi / st) * st, st };
  }
  function line(f) {
    const series = (f.s || []).slice(0, 3), all = series.flatMap(s => s[1] || []);
    const n = Math.max(0, ...series.map(s => (s[1] || []).length));
    const { lo, hi, st } = niceRange(Math.min(...all), Math.max(...all));
    const W = 380, H = 210, L = 44, R = 92, T = 24, B = 34, pw = W - L - R, ph = H - T - B;
    const X = i => L + (n > 1 ? (i / (n - 1)) * pw : pw / 2), Y = v => T + ph - ((v - lo) / (hi - lo)) * ph;
    let body = "";
    for (let v = lo; v <= hi + st / 2; v += st) {
      const lbl = Math.abs(v) >= 1000 ? (v / 1000) + "k" : String(Math.round(v * 100) / 100);
      body += `<line class="grid" x1="${L}" x2="${L + pw}" y1="${num(Y(v))}" y2="${num(Y(v))}"/><text class="mu" x="${L - 6}" y="${num(Y(v) + 4)}" text-anchor="end" style="font-size:11px">${lbl}</text>`;
    }
    const xs = f.xs || Array.from({ length: n }, (_, i) => i + 1), every = Math.max(1, Math.ceil(n / 8));
    xs.forEach((x, i) => { if (i % every === 0 || i === n - 1) body += `<text class="mu" x="${num(X(i))}" y="${T + ph + 16}" text-anchor="middle" style="font-size:11px">${esc(x)}</text>`; });
    if (f.x) body += `<text class="mu" x="${L + pw / 2}" y="${H - 4}" text-anchor="middle" style="font-size:11px">${esc(f.x)}</text>`;
    if (f.y) body += `<text class="mu" x="${L - 36}" y="${T - 8}" style="font-size:11px">${esc(f.y)}</text>`;
    const ends = [];
    series.forEach((s, k) => {
      const v = s[1] || [], col = `var(--s${k + 1})`;
      body += `<polyline fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${v.map((y, i) => num(X(i)) + "," + num(Y(y))).join(" ")}"/>`;
      if (n <= 14) v.forEach((y, i) => { body += `<circle cx="${num(X(i))}" cy="${num(Y(y))}" r="4" fill="${col}" stroke="var(--surface)" stroke-width="2"><title>${esc(s[0])}, ${esc(xs[i])}: ${esc(y)}</title></circle>`; });
      if (v.length) ends.push({ y: Y(v[v.length - 1]), name: s[0], col });
    });
    ends.sort((a, b) => a.y - b.y);                       // direct labels at the line ends, nudged apart
    for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 15) ends[k].y = ends[k - 1].y + 15;
    for (const e of ends) body += `<line x1="${L + pw + 6}" x2="${L + pw + 16}" y1="${num(e.y)}" y2="${num(e.y)}" stroke="${e.col}" stroke-width="2"/><text x="${L + pw + 20}" y="${num(e.y + 4)}" style="font-size:12px">${esc(e.name)}</text>`;
    if (series.length > 1) {                              // a legend as well, for two or more series
      let lx = L + (f.y ? String(f.y).length * 6.5 : 0);
      for (const [k, s] of series.entries()) {
        body += `<rect x="${lx}" y="${T - 14}" width="12" height="4" rx="2" fill="var(--s${k + 1})"/><text x="${lx + 16}" y="${T - 8}" style="font-size:11px">${esc(s[0])}</text>`;
        lx += 26 + String(s[0]).length * 6.5;
      }
    }
    return svg(W, H, body, alt(f));
  }
  function flame(f) {
    const fr = f.f || [], total = f.total || 100, W = 380, RH = 24, depth = Math.max(0, ...fr.map(r => r[0]));
    const H = (depth + 1) * RH + 4, X = v => 2 + (v / total) * (W - 4);
    let body = "";
    for (const [d, start, width, name] of fr) {
      const x = X(start), w = X(start + width) - x, y = H - 2 - (d + 1) * RH;
      body += `<rect class="fr" x="${num(x)}" y="${y}" width="${num(Math.max(1, w))}" height="${RH}" rx="3" fill="color-mix(in srgb,var(--s2) ${30 + (d % 3) * 15}%,var(--surface))"><title>${esc(name)}: ${Math.round(100 * width / total)}%</title></rect>`;
      if (w > String(name).length * 6.6 + 8) body += `<text x="${num(x + 6)}" y="${y + 16}" style="font-size:12px">${esc(name)}</text>`;
    }
    return svg(W, H, body, alt(f));
  }
  function boxes(f) {
    // on a phone a wide diagram would shrink its labels to a few pixels: tighter spacing, and one wider than it is
    // tall (4+ columns) is turned on its side so it runs top to bottom (the questions never refer to left or right)
    const narrow = typeof innerWidth === "number" && innerWidth < 600;
    let n = f.n || {};
    const cols = Math.max(0, ...Object.values(n).map(v => v[1])), rows = Math.max(0, ...Object.values(n).map(v => v[2]));
    if (narrow && cols >= 3 && cols > rows) n = Object.fromEntries(Object.entries(n).map(([k, v]) => [k, [v[0], v[2], v[1]]]));
    const ids = Object.keys(n), BW = narrow ? 112 : 124, BH = 40, GX = narrow ? 136 : 172, GY = narrow ? 70 : 84;
    const cx = k => 8 + n[k][1] * GX + BW / 2, cy = k => 8 + n[k][2] * GY + BH / 2;
    const w = 16 + Math.max(...ids.map(k => n[k][1])) * GX + BW, h = 16 + Math.max(...ids.map(k => n[k][2])) * GY + BH;
    const id = "figA" + (++uid);
    let body = arrowDefs(id);
    for (const e of f.e || []) {
      if (!(e[0] in n) || !(e[1] in n)) continue;
      const ax = cx(e[0]), ay = cy(e[0]), bx = cx(e[1]), by = cy(e[1]);
      const clip = (x, y, dx, dy) => { const t = Math.min(dx ? (BW / 2 + 3) / Math.abs(dx) : 1e9, dy ? (BH / 2 + 3) / Math.abs(dy) : 1e9); return [x + dx * t, y + dy * t]; };
      const [sx, sy] = clip(ax, ay, bx - ax, by - ay), [ex, ey] = clip(bx, by, ax - bx, ay - by);
      body += `<line class="ln" x1="${num(sx)}" y1="${num(sy)}" x2="${num(ex)}" y2="${num(ey)}" marker-end="url(#${id})"/>`;
      if (e[2]) body += `<text class="mu" x="${num((sx + ex) / 2 + 4)}" y="${num((sy + ey) / 2 - 4)}" style="font-size:11px">${esc(e[2])}</text>`;
    }
    for (const k of ids) {
      const x = cx(k) - BW / 2, y = cy(k) - BH / 2;
      // a label too long for one line goes on two, split at the space nearest the middle
      const lab = String(n[k][0]), fit = Math.floor((BW - 10) / 6.6);
      let lines = [lab];
      if (lab.length > fit && lab.includes(" ")) {
        const sp = [...lab].map((c, i) => c === " " ? i : -1).filter(i => i > 0);
        const at = sp.reduce((a, i) => Math.abs(i - lab.length / 2) < Math.abs(a - lab.length / 2) ? i : a, sp[0]);
        lines = [lab.slice(0, at), lab.slice(at + 1)];
      }
      const fs = lines.some(l => l.length > fit) ? 11 : lines.length > 1 ? 11.5 : 12.5;
      body += `<rect class="${(f.hl || []).includes(k) ? "hl" : "box"}" x="${num(x)}" y="${num(y)}" width="${BW}" height="${BH}" rx="8"/><text x="${num(cx(k))}" y="${num(cy(k) + (lines.length > 1 ? -2.5 : 4.5))}" text-anchor="middle" style="font-size:${fs}px">${lines.map((l, i) => `<tspan x="${num(cx(k))}" dy="${i ? 13 : 0}">${esc(l)}</tspan>`).join("")}</text>`;
    }
    return svg(w, h, body, alt(f));
  }
  function seq(f) {
    const a = f.a || [], m = f.m || [], GX = 150, x = i => 60 + i * GX, W = 120 + (a.length - 1) * GX, H = 52 + m.length * 34 + 10;
    const id = "figA" + (++uid);
    let body = arrowDefs(id);
    a.forEach((name, i) => { body += `<rect class="box" x="${x(i) - 52}" y="4" width="104" height="28" rx="6"/><text x="${x(i)}" y="22" text-anchor="middle" style="font-size:12.5px">${esc(name)}</text><line class="grid" x1="${x(i)}" x2="${x(i)}" y1="32" y2="${H - 4}" stroke-dasharray="4 4"/>`; });
    m.forEach((msg, k) => {
      const i = a.indexOf(msg[0]), j = a.indexOf(msg[1]), y = 58 + k * 34;
      if (i < 0 || j < 0) return;
      const dir = j > i ? 1 : -1;
      body += `<line class="ln" x1="${x(i)}" y1="${y}" x2="${x(j) - dir * 3}" y2="${y}" marker-end="url(#${id})"/><text x="${(x(i) + x(j)) / 2}" y="${y - 6}" text-anchor="middle" style="font-size:12px">${esc(msg[2])}</text>`;
    });
    return svg(W, H, body, alt(f));
  }
  function render(f) {
    if (!f || typeof f !== "object" || KINDS.indexOf(f.t) < 0) return "";
    style();
    try {
      if (f.t === "code") return `<pre class="fig-code" aria-label="Code">${esc(f.src)}</pre>`;
      if (f.t === "table") return `<table class="fig-table"><thead><tr>${(f.head || []).map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${(f.rows || []).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
      return { tree, graph, grid, array, line, flame, boxes, seq }[f.t](f);
    } catch (e) {
      return `<p class="meta">${esc(alt(f))}</p>`;           // a figure that can't be drawn still says what it shows
    }
  }
  function guide(g) {
    if (!g || typeof g !== "object" || !(g.names || (g.points || []).length)) return "";
    style();
    const pts = (g.points || []).filter(p => Array.isArray(p) && p.length === 2);
    return `<details class="guide"><summary>Guide${g.names ? ": names on each cloud and what to know" : ""}</summary>` +
      (g.names ? `<div class="gwrap">${render(g.names)}</div>` : "") +
      pts.map(([h, t]) => `<p><b>${esc(h)}.</b> ${esc(t)}</p>`).join("") + `</details>`;
  }
  root.Fig = { KINDS, render, alt, guide };
  if (typeof module !== "undefined") module.exports = root.Fig;
})(typeof window !== "undefined" ? window : globalThis);
