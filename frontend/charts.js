// Small charts for the Sky and sunshine look: bar charts, stacked bars,
// attendance squares and progress bars, drawn as plain SVG or boxes with no
// library. Every chart carries a text summary (aria-label and a <title>) so it
// reads the same with a screen reader. Labels are set with textContent.
// The layout helpers are pure and tested in charts.test.js.
(function (root) {
  const SVG = "http://www.w3.org/2000/svg";
  // Subject and chart colours, in the order subjects are listed.
  const COLOURS = ["#2b63c6", "#f2795b", "#f4b740", "#2fa588", "#8a6ee0", "#e46fa5"];
  const colourFor = i => COLOURS[((i % COLOURS.length) + COLOURS.length) % COLOURS.length];

  // Bar positions for `values` in a box `width` x `height` (pure).
  function barLayout(values, { width = 520, height = 150, gap = 12, top = 18, bottom = 24, max } = {}) {
    const n = Math.max(values.length, 1);
    const bw = Math.max((width - gap * (n + 1)) / n, 1);
    const base = height - bottom;
    const m = Math.max(max || 0, ...values.map(v => Number(v) || 0), 1);
    return values.map((v, i) => {
      const h = Math.round(((base - top) * Math.max(Number(v) || 0, 0) / m) * 10) / 10;
      const x = Math.round((gap + i * (bw + gap)) * 10) / 10;
      return { x, w: Math.round(bw * 10) / 10, y: Math.round((base - h) * 10) / 10, h, base, top, mid: Math.round((x + bw / 2) * 10) / 10 };
    });
  }

  // Widths of each part of a stacked bar (pure). Parts with 0 are left out.
  function stackLayout(counts, width = 300) {
    const total = counts.reduce((a, c) => a + (Number(c) || 0), 0);
    if (!total) return [];
    let x = 0;
    return counts.map((c, i) => {
      const w = width * (Number(c) || 0) / total;
      const part = { i, x: Math.round(x * 10) / 10, w: Math.round(w * 10) / 10, count: Number(c) || 0 };
      x += w;
      return part;
    }).filter(p => p.count > 0);
  }

  function svg(tag, attrs = {}) {
    const n = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  }
  function chartRoot(width, height, label) {
    const s = svg("svg", { viewBox: `0 0 ${width} ${height}`, width: "100%", role: "img", "aria-label": label, preserveAspectRatio: "xMidYMid meet", style: `max-width:${width}px;display:block` });
    const t = svg("title"); t.textContent = label; s.append(t);
    return s;
  }
  const text = (x, y, value, attrs = {}) => { const t = svg("text", { x, y, "text-anchor": "middle", "font-size": "12", fill: "#56647c", ...attrs }); t.textContent = value; return t; };

  // One bar per item: items = [{ label, value, colour? }].
  function bars(items, { width = 520, height = 150, label = "", max, showValues = true, track = "#eef3fb" } = {}) {
    const s = chartRoot(width, height, label);
    const lay = barLayout(items.map(i => i.value), { width, height, max });
    items.forEach((it, i) => {
      const b = lay[i];
      s.append(svg("rect", { x: b.x, y: b.top, width: b.w, height: b.base - b.top, rx: 8, fill: track }));
      if (b.h > 0) s.append(svg("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 8, fill: it.colour || colourFor(i) }));
      if (showValues && Number(it.value) > 0) s.append(text(b.mid, b.y - 5, String(it.value), { "font-weight": "700", fill: "#1f2a44" }));
      s.append(text(b.mid, height - 7, it.label));
    });
    return s;
  }

  // Two bars side by side per item: items = [{ label, a, b }], e.g. planned and taught.
  function pairedBars(items, { width = 560, height = 170, label = "", colours = ["#c7d8f5", "#2b63c6"], max } = {}) {
    const s = chartRoot(width, height, label);
    const m = Math.max(max || 0, ...items.flatMap(i => [Number(i.a) || 0, Number(i.b) || 0]), 1);
    const lay = barLayout(items.map(() => m), { width, height, max: m });
    items.forEach((it, i) => {
      const slot = lay[i];
      [it.a, it.b].forEach((v, j) => {
        const h = (slot.base - slot.top) * (Number(v) || 0) / m;
        if (h > 0) s.append(svg("rect", { x: slot.x + j * slot.w / 2, y: slot.base - h, width: Math.max(slot.w / 2 - 3, 1), height: h, rx: 5, fill: colours[j] }));
      });
      s.append(text(slot.mid, height - 7, it.label));
    });
    return s;
  }

  // A stacked bar: counts in order, with matching colours.
  function stacked(counts, colours, { width = 300, height = 14, label = "", track = "#eef3fb" } = {}) {
    const s = chartRoot(width, height, label);
    s.append(svg("rect", { x: 0, y: 0, width, height, rx: height / 2, fill: track }));
    const clip = svg("clipPath", { id: "c" + Math.random().toString(36).slice(2) });
    clip.append(svg("rect", { x: 0, y: 0, width, height, rx: height / 2 }));
    s.append(clip);
    const g = svg("g", { "clip-path": `url(#${clip.id})` });
    for (const p of stackLayout(counts, width)) g.append(svg("rect", { x: p.x, y: 0, width: p.w, height, fill: colours[p.i] }));
    s.append(g);
    return s;
  }

  // A row of small squares, one per day or item: items = [{ colour, title }].
  function squares(items, { label = "" } = {}) {
    const box = document.createElement("div");
    box.className = "zsquares";
    box.setAttribute("role", "img");
    box.setAttribute("aria-label", label);
    for (const it of items) {
      const sq = document.createElement("span");
      sq.style.background = it.colour;
      if (it.title) sq.title = it.title;
      box.append(sq);
    }
    return box;
  }

  // A progress bar for "have of need".
  function progress(have, need, { colour = "#2fa588", label = "" } = {}) {
    const box = document.createElement("div");
    box.className = "zprogress";
    box.setAttribute("role", "progressbar");
    box.setAttribute("aria-valuemin", "0");
    box.setAttribute("aria-valuemax", String(need));
    box.setAttribute("aria-valuenow", String(Math.min(have, need)));
    if (label) box.setAttribute("aria-label", label);
    const fill = document.createElement("span");
    fill.style.width = (need > 0 ? Math.min(100, Math.round(100 * have / need)) : 0) + "%";
    fill.style.background = colour;
    box.append(fill);
    return box;
  }

  // A colour key: items = [{ colour, label }].
  function legend(items) {
    const box = document.createElement("div");
    box.className = "zlegend";
    for (const it of items) {
      const k = document.createElement("span");
      const dot = document.createElement("i");
      dot.style.background = it.colour;
      k.append(dot, document.createTextNode(it.label));
      box.append(k);
    }
    return box;
  }

  const api = { COLOURS, colourFor, barLayout, stackLayout, bars, pairedBars, stacked, squares, progress, legend };
  root.ZivoraCharts = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
