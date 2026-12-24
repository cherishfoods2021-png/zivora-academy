// Zivora Island (character world, phase 3): one island with learning zones,
// in Zivora's own low-poly 3D style. Each zone opens learning that already
// exists in the child's space (Learn with Zivora in that subject). The island
// is a place to explore and choose, never a game with scores or timers:
// nothing here is ranked, timed or counted.
// three.js is passed in (T) so Node tests can build the island too.

export const ZONES = [
  { key: "maths", name: "Math Mountain", subject: "maths", subjectName: "Mathematics", colour: "#2B63C6", about: "Numbers, shapes and puzzles to climb." },
  { key: "story", name: "Story Forest", subject: "english", subjectName: "English", colour: "#2FA588", about: "Stories, words and reading among the trees." },
  { key: "science", name: "Science Valley", subject: "science", subjectName: "Science", colour: "#7FD6C8", about: "Experiments and discoveries." },
  { key: "code", name: "Code City", subject: "coding", subjectName: "Coding & technology", colour: "#8A5BD0", about: "Robots, code and clever machines." },
  { key: "creative", name: "Creative Cove", subject: "creativity", subjectName: "Creativity", colour: "#E46FA5", about: "Art, ideas and making things." },
  { key: "life", name: "Life Skills Village", subject: "life", subjectName: "Life skills", colour: "#F4B740", about: "Shops, money and everyday skills." },
  { key: "heritage", name: "Heritage Hills", subject: "pakistan", subjectName: "Pakistan Studies", colour: "#1F8A4C", about: "Maps, history and the story of Pakistan." }
];
export const RING = 5.6;        // how far the zones sit from the middle
export const zoneAngle = i => (i / ZONES.length) * Math.PI * 2 + Math.PI / 6;
export const zoneSpot = i => ({ x: Math.sin(zoneAngle(i)) * RING, z: Math.cos(zoneAngle(i)) * RING });

// Zones that grow (owner's ask, 24 Dec 2026): each zone grows with the days a
// child has learned in its subject (a finished chat or check-in on that day,
// counted on the server). Effort only, never marks or speed; it only ever goes
// up, so a break never takes anything away; and it is never compared.
// It keeps going (owner: "keep zones growing"): eight stages, then a gem for
// every 10 more days, so there is always a next thing to grow towards.
export const GROWTH = [1, 3, 6, 10, 15, 21, 30];   // days to reach each stage after asleep
export const STAGES = ["asleep", "waking", "growing", "blooming", "flourishing", "sparkling", "shining", "magical"];
export const STAGE_EMOJI = ["🌰", "🌱", "🌿", "🌸", "🦋", "✨", "🌟", "🌈"];
const STAGE_WORDS = ["", "It's waking up!", "It's growing!", "It's blooming!", "It's flourishing!", "It's sparkling!", "It's shining!", "It's magical!"];
const NEXT_WORDS = ["", "it grows", "it blooms", "butterflies come", "it starts to sparkle", "lanterns light up", "it turns magical"];
export const GEM_EVERY = 10, GEMS_MAX = 8;
export const stageOf = days => GROWTH.filter(n => (Number(days) || 0) >= n).length;
export const gemsOf = days => Math.min(GEMS_MAX, Math.max(0, Math.floor(((Number(days) || 0) - GROWTH[GROWTH.length - 1]) / GEM_EVERY)));
export function growthOf(subjectDays) {
  const d = subjectDays && typeof subjectDays === "object" ? subjectDays : {};
  return ZONES.map(z => { const days = Math.max(0, Math.floor(Number(d[z.subjectName]) || 0)); return { days, stage: stageOf(days), gems: gemsOf(days) }; });
}
// One line for the zone's card, in the child's words.
export function growthLine(days) {
  const n = Math.max(0, Math.floor(Number(days) || 0)), st = stageOf(n);
  const dayWord = k => k + (k === 1 ? " day" : " days");
  if (st === 0) return "🌰 This place is still asleep. Learn here to wake it up!";
  const head = `${STAGE_EMOJI[st]} ${STAGE_WORDS[st]} You've learned here on ${dayWord(n)}.`;
  if (st < GROWTH.length) { const next = GROWTH[st] - n; return `${head} Learn here on ${next} more ${next === 1 ? "day" : "days"} and ${NEXT_WORDS[st]}.`; }
  const gems = gemsOf(n);
  if (gems >= GEMS_MAX) return `${head} All ${GEMS_MAX} gems found here. Amazing!`;
  const next = GROWTH[GROWTH.length - 1] + (gems + 1) * GEM_EVERY - n;
  return `${head} ${gems ? (gems === 1 ? "1 gem" : gems + " gems") + " so far. " : ""}Learn here on ${next} more ${next === 1 ? "day" : "days"} for ${gems ? "another" : "a"} gem.`;
}

// Where a walker stops in front of a zone (between the plaza and the landmark).
export function standSpot(i) { const a = zoneAngle(i); return { x: Math.sin(a) * (RING - 2.1), z: Math.cos(a) * (RING - 2.1), face: a }; }

export function buildIsland(T, toon, growth = []) {
  const mats = [];
  const mat = (hex, o = {}) => { const m = new T.MeshToonMaterial({ color: new T.Color(hex), gradientMap: toon, ...o }); mats.push(m); return m; };
  const mesh = (g, m, x = 0, y = 0, z = 0) => { const n = new T.Mesh(g, m); n.position.set(x, y, z); return n; };
  const root = new T.Group();
  const hits = [];   // invisible-ish pads a tap can hit, one per zone
  const stars = [];  // the floating stars over zones in full bloom (they turn)
  const movers = []; // butterflies, sparkles and gems that move a little

  // Sea, sand and grass
  const sea = mesh(new T.CircleGeometry(40, 48), mat("#5FA8E8"), 0, -0.45, 0); sea.rotation.x = -Math.PI / 2; root.add(sea);
  root.add(mesh(new T.CylinderGeometry(9.7, 10.2, 0.6, 40), mat("#F3DFA6"), 0, -0.3, 0));
  root.add(mesh(new T.CylinderGeometry(9.0, 9.3, 0.5, 40), mat("#7CC86B"), 0, -0.1, 0));
  // Plaza in the middle, with a little fountain
  root.add(mesh(new T.CylinderGeometry(1.7, 1.7, 0.12, 32), mat("#E9E2D0"), 0, 0.2, 0));
  root.add(mesh(new T.CylinderGeometry(0.55, 0.65, 0.35, 20), mat("#B7C7DA"), 0, 0.4, 0));
  root.add(mesh(new T.CylinderGeometry(0.42, 0.42, 0.05, 20), mat("#7CC3F2"), 0, 0.58, 0));
  root.add(mesh(new T.SphereGeometry(0.16, 12, 8), mat("#9BD3F7"), 0, 0.78, 0));

  ZONES.forEach((z, i) => {
    const a = zoneAngle(i), p = zoneSpot(i);
    // A sandy path from the plaza to the zone
    const path = mesh(new T.BoxGeometry(0.9, 0.06, RING - 1.6), mat("#E8D39A"), Math.sin(a) * (RING / 2 + 0.3), 0.17, Math.cos(a) * (RING / 2 + 0.3));
    path.rotation.y = a; root.add(path);
    const gi = growth[i], stage = Math.max(0, Math.min(STAGES.length - 1, Number(gi && typeof gi === "object" ? gi.stage : gi) || 0));
    const gems = gi && typeof gi === "object" ? Math.max(0, Math.min(GEMS_MAX, Number(gi.gems) || 0)) : 0;
    // The zone's round ground in its colour (paler while asleep), which a tap can hit
    const ground = stage ? z.colour : "#" + new T.Color(z.colour).lerp(new T.Color("#E4E8DC"), 0.6).getHexString();
    const pad = mesh(new T.CylinderGeometry(1.9, 1.9, 0.1, 30), mat(ground), p.x, 0.2, p.z);
    pad.userData.zone = i; hits.push(pad); root.add(pad);
    const g = new T.Group(); g.position.set(p.x, 0.25, p.z); g.rotation.y = a; root.add(g);
    landmark(z.key, g, mat, mesh, T);
    g.scale.setScalar([0.72, 0.86, 1, 1, 1.03, 1.05, 1.07, 1.1][stage]);
    grow(stage, gems, i, g, root, p, a, z, mat, mesh, T, stars, movers);
    g.traverse(o => { if (o.isMesh) { o.userData.zone = i; hits.push(o); } });
  });

  // Palm trees and rocks around the shore
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.17, r = 8.2;
    if (ZONES.some((_, j) => Math.abs(Math.atan2(Math.sin(a - zoneAngle(j)), Math.cos(a - zoneAngle(j)))) < 0.25)) { root.add(mesh(new T.SphereGeometry(0.3, 8, 6), mat("#A9A39A"), Math.sin(a) * r, 0.2, Math.cos(a) * r)); continue; }
    const palm = new T.Group(); palm.position.set(Math.sin(a) * r, 0.15, Math.cos(a) * r);
    const trunk = mesh(new T.CylinderGeometry(0.09, 0.14, 1.5, 8), mat("#9B6A3F"), 0, 0.75, 0); trunk.rotation.z = 0.15; palm.add(trunk);
    for (let k = 0; k < 5; k++) { const leaf = mesh(new T.ConeGeometry(0.22, 1.1, 6), mat("#3FA36B"), 0, 1.5, 0); leaf.rotation.order = "YXZ"; leaf.rotation.set(Math.PI / 2.6, (k / 5) * Math.PI * 2, 0); leaf.translateY(0.45); palm.add(leaf); }
    root.add(palm);
  }
  // A few clouds
  const clouds = new T.Group();
  for (const [x, y, z] of [[-6, 5.5, -4], [5, 6, -6], [7, 5, 4]]) {
    const c = new T.Group(); c.position.set(x, y, z);
    for (const [dx, r] of [[0, 0.7], [0.7, 0.55], [-0.7, 0.5]]) c.add(mesh(new T.SphereGeometry(r, 12, 8), mat("#FFFFFF"), dx, 0, 0));
    clouds.add(c);
  }
  root.add(clouds);
  return { root, hits, clouds, stars, movers, dispose() { root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of mats) m.dispose(); } };
}

// What grows round a zone: flowers from waking, bushes from growing, and in
// full bloom a ring of light and a slowly turning star over the landmark.
const PETALS = ["#F2795B", "#F4CB45", "#E46FA5", "#FFFFFF", "#8A5BD0"];
function grow(stage, gems, i, g, root, p, a, z, mat, mesh, T, stars, movers) {
  if (!stage) {
    // A sleepy seed sign at the front of the zone
    root.add(mesh(new T.SphereGeometry(0.16, 8, 6), mat("#9B6A3F"), p.x - Math.sin(a) * 1.55, 0.3, p.z - Math.cos(a) * 1.55));
    return;
  }
  const flowers = [0, 5, 9, 13][stage];
  for (let k = 0; k < flowers; k++) {
    // Round the edge of the pad, leaving the path side clear
    const t = a + Math.PI * 0.35 + (k / Math.max(1, flowers - 1)) * Math.PI * 1.3;
    const x = p.x + Math.sin(t) * 1.65, zz = p.z + Math.cos(t) * 1.65;
    root.add(mesh(new T.CylinderGeometry(0.02, 0.02, 0.28, 4), mat("#3FA36B"), x, 0.38, zz));
    root.add(mesh(new T.SphereGeometry(0.09, 6, 4), mat(PETALS[(k + i) % PETALS.length]), x, 0.55, zz));
  }
  if (stage >= 2) for (const s of [-1, 1]) {
    const t = a + Math.PI + s * 0.9;
    root.add(mesh(new T.SphereGeometry(0.32, 10, 8), mat("#3FA36B"), p.x + Math.sin(t) * 2.25, 0.4, p.z + Math.cos(t) * 2.25));
  }
  if (stage >= 3) {
    const ring = mesh(new T.TorusGeometry(2.05, 0.06, 6, 40), mat("#FFF1A8", { transparent: true, opacity: 0.75 }), p.x, 0.27, p.z);
    ring.rotation.x = Math.PI / 2; root.add(ring);
    const star = mesh(new T.OctahedronGeometry(0.28), mat("#F4CB45"), p.x, 3.4, p.z);
    star.scale.y = 1.3; star.userData.zone = i; root.add(star); stars.push(star);
  }
  const at = (t, r) => ({ x: p.x + Math.sin(a + t) * r, z: p.z + Math.cos(a + t) * r });
  if (stage >= 4) for (let k = 0; k < 3; k++) {
    // Butterflies flutter round the zone
    const b = new T.Group(), c = PETALS[(k + i + 1) % PETALS.length];
    for (const s of [-1, 1]) { const w = mesh(new T.CircleGeometry(0.13, 8), mat(c, { side: T.DoubleSide }), 0.08 * s, 0, 0); w.rotation.y = 0.5 * s; b.add(w); }
    const q = at(Math.PI * 0.5 + k * 2.1, 2.1); b.position.set(q.x, 1.1 + k * 0.3, q.z);
    root.add(b); movers.push({ obj: b, kind: "butterfly", cx: p.x, cz: p.z, r: 2.1, ang: a + Math.PI * 0.5 + k * 2.1, y: 1.1 + k * 0.3, k });
  }
  if (stage >= 5) for (let k = 0; k < 6; k++) {
    // Sparkles drift up and down
    const q = at(Math.PI * 0.2 + k * 1.05, 1.9);
    const sp = mesh(new T.OctahedronGeometry(0.07), mat("#FFFFFF"), q.x, 0.9, q.z);
    root.add(sp); movers.push({ obj: sp, kind: "sparkle", y: 0.9 + (k % 3) * 0.35, k });
  }
  if (stage >= 6) for (const t of [Math.PI * 0.55, Math.PI * 1.45]) {
    // Two lanterns light the way in
    const q = at(t, 2.2);
    root.add(mesh(new T.CylinderGeometry(0.04, 0.05, 0.9, 6), mat("#5A4636"), q.x, 0.65, q.z));
    root.add(mesh(new T.SphereGeometry(0.15, 10, 8), mat("#FFE59A"), q.x, 1.15, q.z));
  }
  if (stage >= 7) {
    // A rainbow arch over the zone's path
    ["#E4573D", "#F29A38", "#F4CB45", "#3FA36B", "#3A78D8", "#8A5BD0"].forEach((c, k) => {
      const arc = mesh(new T.TorusGeometry(0.95 - k * 0.07, 0.035, 5, 20, Math.PI), mat(c), Math.sin(a) * (RING - 2.6), 0.2, Math.cos(a) * (RING - 2.6));
      arc.rotation.y = a + Math.PI / 2; root.add(arc);
    });
  }
  for (let k = 0; k < gems; k++) {
    // A gem for every 10 more days, in a ring above the landmark
    const t = (k / GEMS_MAX) * Math.PI * 2;
    const gem = mesh(new T.OctahedronGeometry(0.12), mat(PETALS[(k + 2) % PETALS.length] === "#FFFFFF" ? "#7FD6C8" : PETALS[(k + 2) % PETALS.length]), p.x + Math.cos(t) * 0.9, 3.6, p.z + Math.sin(t) * 0.9);
    root.add(gem); movers.push({ obj: gem, kind: "gem", cx: p.x, cz: p.z, ang: t, k });
  }
}

function landmark(key, g, mat, mesh, T) {
  switch (key) {
    case "maths": {
      g.add(mesh(new T.ConeGeometry(1.2, 2.6, 7), mat("#8C9AAE"), 0, 1.3, 0.3));
      g.add(mesh(new T.ConeGeometry(0.47, 0.75, 7), mat("#FFFFFF"), 0, 2.27, 0.3));
      g.add(mesh(new T.ConeGeometry(0.8, 1.6, 7), mat("#A3B0C2"), 0.95, 0.8, -0.2));
      g.add(mesh(new T.CylinderGeometry(0.03, 0.03, 0.7, 6), mat("#5A4636"), 0, 2.9, 0.3));
      g.add(mesh(new T.BoxGeometry(0.45, 0.28, 0.03), mat("#F4B740"), 0.24, 3.1, 0.3));
      // Stacked shapes at the foot of the mountain
      g.add(mesh(new T.BoxGeometry(0.4, 0.4, 0.4), mat("#F2795B"), -1.0, 0.2, 0.9), mesh(new T.SphereGeometry(0.22, 12, 8), mat("#F4B740"), -1.0, 0.62, 0.9));
      break;
    }
    case "story": {
      for (const [x, z, h] of [[-0.9, 0.2, 1.6], [0.9, 0.0, 1.9], [0, -0.8, 2.1], [-0.4, 0.9, 1.3], [1.0, 0.9, 1.4]]) {
        g.add(mesh(new T.CylinderGeometry(0.08, 0.1, 0.4, 6), mat("#8B5A3C"), x, 0.2, z));
        g.add(mesh(new T.ConeGeometry(0.45, h, 8), mat("#2F8A58"), x, 0.4 + h / 2, z));
      }
      // A giant open book
      for (const s of [-1, 1]) { const page = mesh(new T.BoxGeometry(0.6, 0.05, 0.8), mat("#FFF8E6"), 0.3 * s, 0.35, 1.3); page.rotation.z = -0.25 * s; g.add(page); }
      g.add(mesh(new T.BoxGeometry(1.3, 0.06, 0.86), mat("#2B63C6"), 0, 0.25, 1.3));
      break;
    }
    case "science": {
      g.add(mesh(new T.CylinderGeometry(0.9, 0.9, 0.7, 20), mat("#E9E2D0"), 0, 0.35, -0.2));
      g.add(mesh(new T.SphereGeometry(0.9, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat("#C9D6E6"), 0, 0.7, -0.2));
      const scope = mesh(new T.CylinderGeometry(0.12, 0.16, 0.9, 10), mat("#2B63C6"), 0.3, 1.5, -0.2); scope.rotation.z = -0.6; g.add(scope);
      // A big flask
      g.add(mesh(new T.SphereGeometry(0.45, 16, 12), mat("#7FD6C8"), -0.9, 0.45, 0.9));
      g.add(mesh(new T.CylinderGeometry(0.12, 0.12, 0.5, 10), mat("#DCEFF2"), -0.9, 1.0, 0.9));
      for (const [x, y] of [[-0.8, 1.45], [-1.0, 1.7]]) g.add(mesh(new T.SphereGeometry(0.08, 8, 6), mat("#FFFFFF"), x, y, 0.9));
      break;
    }
    case "code": {
      const cols = ["#8A5BD0", "#2B63C6", "#2FA588", "#F2795B", "#5B6FD8"];
      [[-0.9, -0.3, 1.6], [0, -0.6, 2.4], [0.9, -0.2, 1.9], [-0.4, 0.6, 1.1], [0.6, 0.7, 1.3]].forEach(([x, z, h], k) => {
        g.add(mesh(new T.BoxGeometry(0.6, h, 0.6), mat(cols[k]), x, h / 2, z));
        for (let y = 0.3; y < h - 0.1; y += 0.35) g.add(mesh(new T.BoxGeometry(0.62, 0.08, 0.5), mat("#FFF1C2"), x, y, z));
      });
      // A small friendly robot
      g.add(mesh(new T.BoxGeometry(0.35, 0.35, 0.3), mat("#C9D6E6"), 0, 0.3, 1.35), mesh(new T.BoxGeometry(0.3, 0.25, 0.25), mat("#E9EEF5"), 0, 0.62, 1.35));
      g.add(mesh(new T.SphereGeometry(0.04, 6, 5), mat("#2B1F1A"), -0.07, 0.65, 1.48), mesh(new T.SphereGeometry(0.04, 6, 5), mat("#2B1F1A"), 0.07, 0.65, 1.48));
      break;
    }
    case "creative": {
      // A rainbow arch and an easel
      ["#E4573D", "#F29A38", "#F4CB45", "#3FA36B", "#3A78D8", "#8A5BD0"].forEach((c, k) => {
        g.add(mesh(new T.TorusGeometry(1.5 - k * 0.14, 0.07, 6, 28, Math.PI), mat(c), 0, 0.15, -0.3));
      });
      const leg = (x, r) => { const l = mesh(new T.CylinderGeometry(0.03, 0.03, 1.2, 6), mat("#9B6A3F"), x, 0.55, 0.9); l.rotation.z = r; return l; };
      g.add(leg(-0.25, 0.15), leg(0.25, -0.15));
      g.add(mesh(new T.BoxGeometry(0.7, 0.55, 0.05), mat("#FFFFFF"), 0, 0.85, 0.95));
      for (const [x, y, c] of [[-0.15, 0.9, "#E46FA5"], [0.12, 0.8, "#2B63C6"], [0.05, 1.0, "#F4B740"]]) g.add(mesh(new T.SphereGeometry(0.07, 8, 6), mat(c), x, y, 0.99));
      break;
    }
    case "life": {
      for (const [x, z, c] of [[-0.9, -0.3, "#F2795B"], [0.8, -0.5, "#2B63C6"], [0, 0.4, "#2FA588"]]) {
        g.add(mesh(new T.CylinderGeometry(0.45, 0.5, 0.7, 10), mat("#F6E7C8"), x, 0.35, z));
        g.add(mesh(new T.ConeGeometry(0.62, 0.6, 10), mat(c), x, 1.0, z));
      }
      // A market stall with a striped roof
      g.add(mesh(new T.BoxGeometry(0.9, 0.4, 0.4), mat("#C98A5E"), 0.2, 0.2, 1.2));
      for (let k = 0; k < 4; k++) g.add(mesh(new T.BoxGeometry(0.24, 0.05, 0.6), mat(k % 2 ? "#FFFFFF" : "#F4B740"), -0.16 + k * 0.24, 0.85, 1.2));
      for (const x of [-0.2, 0.6]) g.add(mesh(new T.CylinderGeometry(0.03, 0.03, 0.65, 6), mat("#9B6A3F"), x, 0.5, 1.4));
      for (const [x, c] of [[0, "#E4573D"], [0.2, "#F4CB45"], [0.4, "#3FA36B"]]) g.add(mesh(new T.SphereGeometry(0.08, 8, 6), mat(c), x, 0.48, 1.2));
      break;
    }
    case "heritage": {
      // Green hills with a small fort gate of Zivora's own design
      for (const [x, z, r] of [[-0.9, -0.5, 0.9], [0.9, -0.6, 0.75]]) g.add(mesh(new T.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("#5FB36B"), x, 0, z));
      for (const x of [-0.55, 0.55]) {
        g.add(mesh(new T.BoxGeometry(0.45, 1.0, 0.45), mat("#D9A066"), x, 0.5, 0.2));
        for (const dx of [-0.13, 0.13]) g.add(mesh(new T.BoxGeometry(0.12, 0.14, 0.45), mat("#C48A52"), x + dx, 1.07, 0.2));
      }
      g.add(mesh(new T.BoxGeometry(0.7, 0.3, 0.45), mat("#D9A066"), 0, 0.85, 0.2));
      g.add(mesh(new T.TorusGeometry(0.22, 0.05, 6, 16, Math.PI), mat("#8B5A3C"), 0, 0.5, 0.43));
      // A flag on the hill: green with a white band
      g.add(mesh(new T.CylinderGeometry(0.03, 0.03, 1.4, 6), mat("#5A4636"), -0.9, 1.4, -0.5));
      g.add(mesh(new T.BoxGeometry(0.14, 0.36, 0.03), mat("#FFFFFF"), -0.8, 1.9, -0.5), mesh(new T.BoxGeometry(0.4, 0.36, 0.03), mat("#1F8A4C"), -0.53, 1.9, -0.5));
      // A rolled map
      const map = mesh(new T.CylinderGeometry(0.1, 0.1, 0.7, 10), mat("#FFF1C2"), 0.8, 0.12, 1.1); map.rotation.z = Math.PI / 2; g.add(map);
      break;
    }
  }
}

// ---------- walking ----------
// The way from where the walker stands to a zone: back to the plaza along its
// own path, round the plaza, then out along the zone's path. Paths only, so
// nobody walks through a mountain.
export const PLAZA = 1.05;
export function route(from, to) {
  const pts = [];
  const r = Math.hypot(from.x, from.z);
  const fromA = Math.atan2(from.x, from.z);
  if (r > PLAZA + 0.05) pts.push({ x: Math.sin(fromA) * PLAZA, z: Math.cos(fromA) * PLAZA });
  if (to == null) { pts.push({ x: 0.9, z: 0.9 }); return pts; }
  const a = zoneAngle(to);
  pts.push({ x: Math.sin(a) * PLAZA, z: Math.cos(a) * PLAZA });
  const s = standSpot(to);
  pts.push({ x: s.x, z: s.z });
  return pts;
}

// ---------- the live island ----------
// One class per three.js copy (T) and avatar module (A), so Node tests can
// run it with a stand-in renderer, as for the avatar stage. It draws only
// while it is on screen, slows its idle drawing to save battery, and stays
// still for children who ask their device for less motion.
export function worldClass(T, A) {
  const core = () => globalThis.ZivoraAvatarCore;
  const reduced = () => Boolean(globalThis.matchMedia && globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches);
  return class IslandWorld {
    constructor(host, look, { onArrive, onLabels, growth } = {}) {
      this.loop = this.loop.bind(this);   // bind before anything asks for a frame
      this.host = host; this.onArrive = onArrive; this.onLabels = onLabels;
      this.renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
      this.ratio = Math.min(globalThis.devicePixelRatio || 1, 1.5);
      this.renderer.setPixelRatio(this.ratio);
      this.canvas = this.renderer.domElement;
      this.canvas.setAttribute("aria-hidden", "true");
      host.prepend(this.canvas);
      this.scene = new T.Scene();
      this.scene.background = new T.Color("#BFE3FA");
      A.addLights(T, this.scene);
      this.world = new T.Group(); this.scene.add(this.world);
      this.toon = A.toonGradient(T);
      this.growth = (growth || []).slice();
      this.island = buildIsland(T, this.toon, this.growth);
      this.world.add(this.island.root);
      this.camera = new T.PerspectiveCamera(40, 1, 0.1, 200);
      this.yaw = 0; this.walk = null; this.at = null; this.idleAt = 0; this.last = 0;
      this.pos = { x: 0.9, z: 0.9 }; this.face = 0.6;
      this.set(look);
      this.ray = new T.Raycaster();
      // Drag to turn the island; a tap (no drag) on a zone walks there.
      let down = null, x = null;
      this.canvas.style.touchAction = "pan-y";
      this.canvas.addEventListener("pointerdown", e => { down = { x: e.clientX, y: e.clientY }; x = e.clientX; this.dragging = true; try { this.canvas.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } });
      this.canvas.addEventListener("pointermove", e => { if (x === null) return; this.yaw += (e.clientX - x) * 0.008; x = e.clientX; this.kick(); });
      this.canvas.addEventListener("pointerup", e => {
        const tap = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8;
        down = null; x = null; this.dragging = false;
        if (tap) { const z = this.zoneAt(e.clientX, e.clientY); if (z != null) this.goTo(z); }
      });
      this.canvas.addEventListener("pointercancel", () => { down = null; x = null; this.dragging = false; });
      this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
      this.visible = false;
      this.io = new IntersectionObserver(es => { this.visible = es.some(e => e.isIntersecting); this.kick(); });
      this.io.observe(host);
      this.onShow = () => { if (!document.hidden) this.kick(); };
      document.addEventListener("visibilitychange", this.onShow);
      this.kick();
    }
    set(look) {
      const L = core().normalize(look);
      const key = JSON.stringify(L);
      if (key === this.lookKey) return;
      this.lookKey = key;
      for (const p of [this.avatar, this.buddy]) if (p) { this.world.remove(p.root); p.dispose(); }
      this.avatar = A.buildAvatar(T, core(), L);
      this.avatar.root.scale.setScalar(0.36);
      this.world.add(this.avatar.root);
      this.buddy = A.buildCompanion(T, L.companion);
      if (this.buddy) { this.buddy.root.scale.setScalar(0.36); this.world.add(this.buddy.root); this.bpos = { x: this.pos.x + 0.45, z: this.pos.z + 0.25 }; }
      this.kick();
    }
    // New days of learning: rebuild the island so zones show how far they've grown.
    setGrowth(growth) {
      const g = (growth || []).slice();
      if (JSON.stringify(g) === JSON.stringify(this.growth)) return;
      this.growth = g;
      this.world.remove(this.island.root); this.island.dispose();
      this.island = buildIsland(T, this.toon, g);
      this.world.add(this.island.root);
      this.kick();
    }
    zoneAt(cx, cy) {
      const r = this.canvas.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      this.ray.setFromCamera(new T.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), this.camera);
      const hit = this.ray.intersectObjects(this.island.hits, false)[0];
      return hit ? hit.object.userData.zone : null;
    }
    // Walk to zone i (or back to the plaza with null). Calls onArrive(i) there.
    goTo(i) {
      if (i === this.at && !this.walk) { if (this.onArrive) this.onArrive(i); return; }
      const pts = route(this.pos, i);
      if (reduced()) { const p = pts[pts.length - 1]; this.pos = { ...p }; this.bpos = { x: p.x + 0.45, z: p.z + 0.25 }; this.arrive(i); return; }
      this.walk = { pts, k: 0, to: i };
      this.at = null;
      this.kick();
    }
    arrive(i) {
      this.walk = null; this.at = i;
      this.face = i == null ? 0.6 : standSpot(i).face;
      this.kick();
      if (this.onArrive) this.onArrive(i);
    }
    resize() {
      const w = this.host.clientWidth, h = this.host.clientHeight;
      if (!w || !h) return;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      // Further back on a tall, narrow screen so the whole island fits.
      const far = Math.max(1, 1.3 / this.camera.aspect);
      this.camera.position.set(0, 12.5 * far, 14.5 * far);
      this.camera.lookAt(0, -0.4, 0.2);
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld();
      this.kick();
    }
    kick() { if (!this.raf && !this.gone) this.raf = requestAnimationFrame(this.loop); }
    loop(now) {
      this.raf = 0;
      if (this.gone || !this.visible || document.hidden) return;
      const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016);
      const still = reduced();
      const busy = Boolean(this.walk || this.dragging);
      // Idle: about 15 drawings a second (saves battery on a Chromebook).
      if (!busy && !still && now - this.idleAt < 66 && this.drawn) { this.kick(); return; }
      this.last = now; this.idleAt = now;
      const t = now / 1000;
      if (this.walk) {
        let step = 2.6 * dt;
        while (step > 0 && this.walk) {
          const p = this.walk.pts[this.walk.k];
          const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
          if (d <= step) { this.pos = { ...p }; step -= d; if (++this.walk.k >= this.walk.pts.length) { this.arrive(this.walk.to); break; } }
          else { this.pos.x += dx / d * step; this.pos.z += dz / d * step; this.face = Math.atan2(dx, dz); step = 0; }
        }
      }
      const a = this.avatar, b = this.buddy;
      a.root.position.set(this.pos.x, 0.25 + (this.walk ? Math.abs(Math.sin(t * 10)) * 0.05 : (still ? 0 : Math.sin(t * 2) * 0.015)), this.pos.z);
      a.root.rotation.y = this.face;
      if (b) {
        // The buddy follows a little behind.
        const bx = this.pos.x - Math.sin(this.face) * 0.5 + Math.cos(this.face) * 0.35, bz = this.pos.z - Math.cos(this.face) * 0.5 - Math.sin(this.face) * 0.35;
        const k = still ? 1 : Math.min(1, dt * 6);
        this.bpos.x += (bx - this.bpos.x) * k; this.bpos.z += (bz - this.bpos.z) * k;
        b.root.position.set(this.bpos.x, 0.25 + (still ? 0 : Math.abs(Math.sin(t * 2.4 + 1)) * 0.04), this.bpos.z);
        b.root.rotation.y = this.face;
      }
      if (!still) {
        this.island.clouds.rotation.y = t * 0.02;
        for (const s of this.island.stars) { s.rotation.y = t * 1.2; s.position.y = 3.4 + Math.sin(t * 2 + s.userData.zone) * 0.08; }
        for (const m of this.island.movers) {
          if (m.kind === "butterfly") {
            const an = m.ang + t * 0.5; m.obj.position.set(m.cx + Math.sin(an) * m.r, m.y + Math.sin(t * 2 + m.k) * 0.15, m.cz + Math.cos(an) * m.r);
            m.obj.rotation.y = an + Math.PI / 2; m.obj.children.forEach((w, j) => { w.rotation.y = (j ? 1 : -1) * (0.3 + Math.abs(Math.sin(t * 9 + m.k)) * 0.9); });
          } else if (m.kind === "sparkle") { m.obj.position.y = m.y + Math.sin(t * 1.5 + m.k) * 0.25; m.obj.rotation.y = t * 2; }
          else if (m.kind === "gem") { const an = m.ang + t * 0.4; m.obj.position.x = m.cx + Math.cos(an) * 0.9; m.obj.position.z = m.cz + Math.sin(an) * 0.9; m.obj.rotation.y = t; }
        }
      }
      this.world.rotation.y = this.yaw;
      this.renderer.render(this.scene, this.camera);
      this.drawn = true;
      if (this.onLabels) this.onLabels(this.labels());
      if (this.walk || !still) this.kick();
    }
    // Where each zone's name goes on screen (0..1 across and down).
    labels() {
      const v = new T.Vector3();
      return ZONES.map((_, i) => {
        const p = zoneSpot(i);
        v.set(p.x, 3.1, p.z).applyAxisAngle(new T.Vector3(0, 1, 0), this.yaw).project(this.camera);
        return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
      });
    }
    destroy() {
      this.gone = true;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.ro.disconnect(); this.io.disconnect();
      document.removeEventListener("visibilitychange", this.onShow);
      for (const p of [this.avatar, this.buddy]) if (p) p.dispose();
      this.island.dispose(); this.renderer.dispose(); this.canvas.remove();
    }
  };
}
