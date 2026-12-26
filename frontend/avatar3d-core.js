// Zivora 3D avatars: builds a child's character from their look (the same
// choices as avatar-core.js) as a three.js group. Zivora's own chibi design,
// made from simple shapes with flat cartoon shading. Nothing here reads text a
// person typed: every value goes through ZivoraAvatarCore.normalize first, and
// colours come from the choice lists.
// Used by frontend/avatar3d.js in the browser and by avatar3d-core.test.js in
// Node, so three.js is passed in (T) rather than imported here.

const SKIN_SHADE = 0.86;

// A small, repeatable random sequence, so the same look always draws the same
// curls (and thumbnails don't change between renders).
function seeded(n) {
  let s = n >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const RAINBOW = ["#E4573D", "#F29A38", "#F4CB45", "#3FA36B", "#3A78D8", "#8A5BD0"];

export function colourOf(core, key, id) {
  const g = core.GROUPS.find(x => x.key === key);
  const o = g && g.options.find(x => x[0] === id);
  return o && o[2] ? o[2] : "#888888";
}

// Returns { root, head, eyes, rightArm } for animation. Head-and-shoulders
// framing looks at head.position; the whole body is about 4.1 units tall.
export function buildAvatar(T, core, look) {
  const L = core.normalize(look);
  const col = (k, id) => new T.Color(colourOf(core, k, id));
  const shade = (c, f) => c.clone().multiplyScalar(f);
  const grad = toonGradient(T);
  const mats = [];
  const mat = (c, o = {}) => { const m = new T.MeshToonMaterial({ color: c, gradientMap: grad, ...o }); mats.push(m); return m; };
  const flat = (c, o = {}) => { const m = new T.MeshBasicMaterial({ color: c, ...o }); mats.push(m); return m; };
  const mesh = (g, m, x = 0, y = 0, z = 0) => { const n = new T.Mesh(g, m); n.position.set(x, y, z); return n; };

  const rainbow = L.top === "rainbow";
  const skinC = col("skin", L.skin), hairC = col("hairColour", L.hairColour), topC = rainbow ? new T.Color("#3A78D8") : col("topColour", L.topColour), hatC = col("hatColour", L.hatColour);
  const skin = mat(skinC), skinDark = mat(shade(skinC, SKIN_SHADE)), top = mat(topC), topDark = mat(shade(topC, 0.75));
  const hair = mat(hairC), hat = mat(hatC), hatDark = mat(shade(hatC, 0.75)), gold = mat(new T.Color("#F4CB45"));
  const ink = flat(new T.Color("#2B1F1A")), white = flat(new T.Color("#FFFFFF"));
  const pants = mat(new T.Color(L.top === "kurta" ? "#F4F1EA" : "#27406B")), shoesM = mat(new T.Color("#FFFFFF"));
  const hijab = L.headwear === "hijab", dress = L.top === "dress", kurta = L.top === "kurta";

  const root = new T.Group();
  // Legs and shoes
  for (const s of [-1, 1]) {
    root.add(mesh(new T.CylinderGeometry(0.2, 0.22, 0.75, 14), dress ? skin : pants, 0.26 * s, 0.5, 0));
    const shoe = mesh(new T.SphereGeometry(0.27, 18, 12), shoesM, 0.27 * s, 0.13, 0.08);
    shoe.scale.set(1, 0.55, 1.35); root.add(shoe);
  }
  // Body by clothes
  if (dress) root.add(mesh(new T.CylinderGeometry(0.56, 0.95, 1.45, 28), top, 0, 1.3, 0));
  else root.add(mesh(new T.CylinderGeometry(0.58, kurta ? 0.82 : 0.7, kurta ? 1.45 : 1.1, 28), top, 0, kurta ? 1.33 : 1.45, 0));
  root.add(mesh(new T.SphereGeometry(0.58, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), top, 0, 2.0, 0));
  switch (L.top) {
    case "hoodie": {
      const hood = mesh(new T.TorusGeometry(0.42, 0.14, 10, 28), topDark, 0, 2.05, -0.08); hood.rotation.x = Math.PI / 2.3; root.add(hood);
      root.add(mesh(new T.BoxGeometry(0.6, 0.28, 0.05), topDark, 0, 1.25, 0.67));
      for (const s of [-1, 1]) root.add(mesh(new T.CylinderGeometry(0.02, 0.02, 0.35, 6), white, 0.12 * s, 1.85, 0.6));
      break;
    }
    case "kurta": {
      root.add(mesh(new T.BoxGeometry(0.07, 0.75, 0.02), topDark, 0, 1.72, 0.6));
      for (const y of [1.95, 1.78, 1.61]) root.add(mesh(new T.SphereGeometry(0.045, 10, 8), gold, 0, y, 0.62));
      const collar = mesh(new T.TorusGeometry(0.27, 0.05, 8, 24), topDark, 0, 2.08, 0); collar.rotation.x = Math.PI / 2; root.add(collar);
      break;
    }
    case "sweater": {
      const v = mesh(new T.ConeGeometry(0.2, 0.42, 3), topDark, 0, 1.86, 0.56); v.rotation.z = Math.PI; v.scale.z = 0.15; root.add(v);
      const hem = mesh(new T.TorusGeometry(0.7, 0.06, 8, 32), topDark, 0, 0.92, 0); hem.rotation.x = Math.PI / 2; root.add(hem);
      break;
    }
    case "jacket": {
      root.add(mesh(new T.BoxGeometry(0.22, 1.0, 0.04), mat(new T.Color("#F4F1EA")), 0, 1.5, 0.62));
      for (const s of [-1, 1]) { const lap = mesh(new T.BoxGeometry(0.16, 0.55, 0.04), topDark, 0.17 * s, 1.75, 0.6); lap.rotation.z = -0.25 * s; root.add(lap); }
      break;
    }
    case "dress": {
      for (const s of [-1, 1]) { const c = mesh(new T.SphereGeometry(0.16, 14, 8), mat(new T.Color("#F4F1EA")), 0.13 * s, 2.05, 0.42); c.scale.set(1.2, 0.45, 0.6); root.add(c); }
      break;
    }
    case "rainbow": {
      // A reward: six stripes round the jumper.
      [...RAINBOW].reverse().forEach((hex, i) => {
        const y0 = 0.9 + i * (1.1 / 6), r0 = 0.7 - (0.12 * i) / 6, r1 = 0.7 - (0.12 * (i + 1)) / 6;
        root.add(mesh(new T.CylinderGeometry(r1 + 0.012, r0 + 0.012, 1.1 / 6, 28), mat(new T.Color(hex)), 0, y0 + 1.1 / 12, 0));
      });
      const neck = mesh(new T.TorusGeometry(0.24, 0.045, 8, 24), mat(new T.Color("#F4F1EA")), 0, 2.08, 0.02); neck.rotation.x = Math.PI / 2; root.add(neck);
      break;
    }
    default: {
      const neck = mesh(new T.TorusGeometry(0.24, 0.045, 8, 24), topDark, 0, 2.08, 0.02); neck.rotation.x = Math.PI / 2; root.add(neck);
    }
  }
  // Arms: a sleeve and a hand; the right arm can wave.
  let rightArm = null;
  for (const s of [-1, 1]) {
    const arm = new T.Group(); arm.position.set(0.66 * s, 1.95, 0);
    const shortSleeve = L.top === "tshirt" || dress;
    arm.add(mesh(new T.SphereGeometry(0.15, 14, 10), top));
    if (shortSleeve) {
      arm.add(mesh(new T.CylinderGeometry(0.16, 0.15, 0.32, 12), top, 0, -0.15, 0));
      arm.add(mesh(new T.CylinderGeometry(0.12, 0.11, 0.45, 12), skin, 0, -0.5, 0));
    } else arm.add(mesh(new T.CylinderGeometry(0.15, 0.13, 0.75, 12), top, 0, -0.36, 0));
    arm.add(mesh(new T.SphereGeometry(0.16, 14, 10), skin, 0, -0.78, 0));
    arm.rotation.z = 0.18 * s;
    root.add(arm);
    if (s === 1) rightArm = arm;
  }
  // Neck and head
  root.add(mesh(new T.CylinderGeometry(0.2, 0.22, 0.3, 14), skinDark, 0, 2.12, 0));
  const head = new T.Group(); head.position.set(0, 3.0, 0); root.add(head);
  const ball = mesh(new T.SphereGeometry(0.95, 36, 26), skin); ball.scale.set(1.05, 1, 0.98); head.add(ball);
  if (!hijab && L.hair !== "long") for (const s of [-1, 1]) head.add(mesh(new T.SphereGeometry(0.2, 12, 9), skin, 0.98 * s, -0.02, 0));

  // Face: eyes (with a highlight), brows, nose, cheeks, mouth
  const eyes = [];
  const exp = L.expression;
  for (const s of [-1, 1]) {
    const closed = exp === "calm" || (exp === "cheeky" && s === 1);
    const e = new T.Group();
    if (closed) {
      const lid = mesh(new T.TorusGeometry(0.1, 0.028, 6, 14, Math.PI), ink); lid.rotation.z = Math.PI; e.add(lid);
    } else {
      const r = exp === "surprised" ? 0.15 : 0.12;
      e.add(mesh(new T.SphereGeometry(r, 14, 10), ink), mesh(new T.SphereGeometry(r * 0.33, 8, 6), white, r * 0.35, r * 0.35, r * 0.8));
      e.scale.z = 0.6;
      eyes.push(e);
    }
    const lift = exp === "thinking" ? 0.06 : 0;
    e.position.set(0.33 * s + (exp === "thinking" ? -0.04 : 0), 0.05 + lift, 0.86);
    head.add(e);
    const up = exp === "surprised" ? 0.08 : exp === "thinking" && s === 1 ? 0.06 : 0;
    const brow = mesh(new T.BoxGeometry(0.24, 0.05, 0.05), flat(hijab ? new T.Color("#4A3020") : shade(hairC, 0.8)), 0.34 * s, 0.33 + up, 0.86);
    brow.rotation.z = -0.12 * s; head.add(brow);
  }
  head.add(mesh(new T.SphereGeometry(0.07, 10, 8), skinDark, 0, -0.08, 0.95));
  if (L.face === "rosy") for (const s of [-1, 1]) {
    const c = mesh(new T.SphereGeometry(0.14, 12, 8), flat(new T.Color("#F07C8A"), { transparent: true, opacity: 0.5 }), 0.52 * s, -0.2, 0.74); c.scale.z = 0.3; head.add(c);
  }
  if (L.face === "freckles") for (const s of [-1, 1]) for (const [x, y] of [[0.42, -0.14], [0.52, -0.2], [0.46, -0.26]]) {
    head.add(mesh(new T.SphereGeometry(0.025, 6, 5), flat(new T.Color("#8A4B2E")), x * s, y, 0.86));
  }
  const mouth = new T.Group(); mouth.position.set(0, -0.34, 0.87); head.add(mouth);
  const lips = flat(new T.Color("#7A2230"), { side: T.DoubleSide });
  switch (exp) {
    case "bigsmile": {
      mouth.add(mesh(new T.CircleGeometry(0.22, 24, Math.PI, Math.PI), lips, 0, 0.06, 0));
      mouth.add(mesh(new T.BoxGeometry(0.34, 0.06, 0.02), white, 0, 0.03, 0.01));
      break;
    }
    case "surprised": { const o = mesh(new T.TorusGeometry(0.08, 0.035, 8, 20), lips); o.scale.y = 1.3; mouth.add(o); break; }
    case "thinking": { const m = mesh(new T.BoxGeometry(0.24, 0.04, 0.03), ink, 0.04, 0.02, 0); m.rotation.z = 0.2; mouth.add(m); break; }
    default: {
      const w = exp === "calm" ? 0.13 : 0.2;
      const m = mesh(new T.TorusGeometry(w, 0.035, 8, 22, Math.PI), ink, 0, 0.06, 0); m.rotation.z = Math.PI; mouth.add(m);
      if (exp === "cheeky") { const t = mesh(new T.SphereGeometry(0.07, 10, 8), flat(new T.Color("#E46A7A")), 0.06, -0.12, 0.02); t.scale.z = 0.4; mouth.add(t); }
    }
  }

  // Hair (hidden under a hijab; mostly hidden under a cap or woolly hat)
  const covered = hijab || L.headwear === "cap" || L.headwear === "beanie";
  const capOf = (r, theta, m = hair) => mesh(new T.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, theta), m, 0, 0.06, -0.02);
  if (!hijab) {
    const rand = seeded(7);
    switch (L.hair) {
      case "short": if (!covered) head.add(capOf(1.0, 1.15)); break;
      case "spiky": {
        if (!covered) {
          head.add(capOf(1.0, 1.05));
          for (let i = 0; i < 11; i++) {
            const a = (i / 11) * Math.PI * 2, dir = new T.Vector3(Math.cos(a) * 0.55, 0.85, Math.sin(a) * 0.55).normalize();
            const sp = mesh(new T.ConeGeometry(0.2, 0.55, 8), hair);
            sp.position.copy(dir).multiplyScalar(0.98).add(new T.Vector3(0, 0.12, -0.04));
            sp.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
            head.add(sp);
          }
        }
        break;
      }
      case "curly": case "afro": {
        const big = L.hair === "afro";
        if (big && !covered) { const puff = mesh(new T.SphereGeometry(1.25, 28, 20), hair, 0, 0.32, -0.45); puff.scale.set(1.08, 1, 0.95); head.add(puff); }
        const n = big ? 26 : 60;
        for (let i = 0; i < n; i++) {
          const th = Math.acos(1 - 1.25 * rand()), ph = rand() * Math.PI * 2;
          const x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph);
          if (z > 0.5 && y < 0.62) continue;
          if (covered && y > 0.3) continue;
          head.add(mesh(new T.SphereGeometry(big ? 0.34 : 0.27, 10, 8), hair, x, y * 0.98 + 0.06, z * 0.98 - 0.02));
        }
        break;
      }
      case "long": {
        if (!covered) head.add(capOf(1.02, 1.2));
        const back = mesh(new T.SphereGeometry(1.04, 28, 20), hair, 0, -0.42, -0.24);
        back.scale.set(1.04, 1.4, 0.86);
        head.add(back);
        break;
      }
      case "ponytail": {
        if (!covered) head.add(capOf(1.0, 1.15));
        const tail = mesh(new T.SphereGeometry(0.32, 16, 12), hair, 0, 0.1, -1.2); tail.scale.set(0.8, 1.6, 0.8); tail.rotation.x = 0.5; head.add(tail);
        head.add(mesh(new T.TorusGeometry(0.13, 0.05, 8, 16), mat(new T.Color("#E4573D")), 0, 0.42, -1.0));
        break;
      }
      case "buns": {
        if (!covered) head.add(capOf(1.0, 1.15));
        for (const s of [-1, 1]) head.add(mesh(new T.SphereGeometry(0.36, 16, 12), hair, 0.62 * s, 0.85, -0.1));
        break;
      }
      case "braids": {
        if (!covered) head.add(capOf(1.0, 1.2));
        for (const s of [-1, 1]) for (let i = 0; i < 6; i++) head.add(mesh(new T.SphereGeometry(0.17 - i * 0.012, 10, 8), hair, 0.95 * s, -0.2 - i * 0.26, -0.15));
        break;
      }
      case "buzz": {
        if (!covered) head.add(capOf(0.975, 1.1, mat(skinC.clone().lerp(hairC, 0.55))));
        break;
      }
    }
  }
  // On the head
  switch (L.headwear) {
    case "hijab": {
      const hj = mat(hatC, { side: T.DoubleSide }), open = 0.95;
      head.add(mesh(new T.SphereGeometry(1.1, 36, 26, Math.PI / 2 + open, Math.PI * 2 - open * 2, 0, Math.PI * 0.8), hj));
      head.add(mesh(new T.SphereGeometry(1.11, 36, 14, 0, Math.PI * 2, 0, 0.72), hj));
      root.add(mesh(new T.CylinderGeometry(0.66, 1.0, 0.5, 30, 1, true), hj, 0, 2.02, 0));
      root.add(mesh(new T.SphereGeometry(0.95, 30, 12, 0, Math.PI * 2, 0, 0.9), hj, 0, 1.7, 0));
      break;
    }
    case "cap": {
      head.add(mesh(new T.SphereGeometry(1.04, 32, 14, 0, Math.PI * 2, 0, 1.2), hat, 0, 0.12, 0));
      const brim = mesh(new T.CylinderGeometry(0.62, 0.62, 0.06, 24, 1, false, -Math.PI / 2, Math.PI), hatDark, 0, 0.5, 0.75);
      brim.rotation.x = 0.12; head.add(brim);
      head.add(mesh(new T.SphereGeometry(0.08, 10, 8), hatDark, 0, 1.15, 0));
      break;
    }
    case "beanie": {
      head.add(mesh(new T.SphereGeometry(1.05, 32, 14, 0, Math.PI * 2, 0, 1.25), hat, 0, 0.15, 0));
      const band = mesh(new T.TorusGeometry(1.0, 0.13, 10, 36), hatDark, 0, 0.42, 0); band.rotation.x = Math.PI / 2; head.add(band);
      head.add(mesh(new T.SphereGeometry(0.22, 14, 10), hatDark, 0, 1.25, 0));
      break;
    }
    case "topi": {
      head.add(mesh(new T.CylinderGeometry(0.72, 0.78, 0.32, 30), hat, 0, 0.78, -0.05));
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; head.add(mesh(new T.SphereGeometry(0.04, 6, 5), hatDark, Math.cos(a) * 0.76, 0.78, Math.sin(a) * 0.76 - 0.05)); }
      break;
    }
    case "headband": {
      const band = mesh(new T.TorusGeometry(1.0, 0.07, 8, 36, Math.PI), hat, 0, 0.08, -0.08); band.rotation.x = -0.5; head.add(band);
      break;
    }
    case "bow": {
      const bow = new T.Group(); bow.position.set(0.55, 0.85, 0.3); bow.rotation.z = -0.4;
      for (const s of [-1, 1]) { const w = mesh(new T.ConeGeometry(0.2, 0.36, 12), hat, 0.18 * s, 0, 0); w.rotation.z = (Math.PI / 2) * s; bow.add(w); }
      bow.add(mesh(new T.SphereGeometry(0.09, 10, 8), hatDark));
      head.add(bow);
      break;
    }
    case "leafcrown": {
      const leaf = mat(new T.Color("#3FA36B"));
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, l = mesh(new T.SphereGeometry(0.2, 10, 8), leaf, Math.cos(a) * 0.9, 0.6, Math.sin(a) * 0.9 - 0.04);
        l.scale.set(0.7, 1.5, 0.3); l.rotation.y = -a + Math.PI / 2; l.rotation.z = 0.35; head.add(l);
      }
      head.add(mesh(new T.SphereGeometry(0.1, 10, 8), gold, 0, 0.66, 0.84));
      break;
    }
    case "explorerhat": {
      const khaki = mat(new T.Color("#CDAA6E"));
      head.add(mesh(new T.CylinderGeometry(1.55, 1.55, 0.06, 36), mat(new T.Color("#B8935A")), 0, 0.62, -0.02));
      head.add(mesh(new T.SphereGeometry(0.98, 32, 14, 0, Math.PI * 2, 0, 1.35), khaki, 0, 0.42, -0.02));
      const band = mesh(new T.CylinderGeometry(0.97, 0.99, 0.16, 32, 1, true), hat, 0, 0.72, -0.02); head.add(band);
      break;
    }
    case "lionhood": {
      // A cosy hood with a mane round the face and two round ears.
      const mane = mat(new T.Color("#D9822B")), fur = mat(new T.Color("#F2B35C"));
      const open = 0.9; head.add(mesh(new T.SphereGeometry(1.08, 32, 20, Math.PI / 2 + open, Math.PI * 2 - open * 2, 0, Math.PI * 0.62), mat(new T.Color("#F2B35C"), { side: T.DoubleSide }), 0, 0.05, -0.1));
      head.add(mesh(new T.SphereGeometry(1.09, 32, 12, 0, Math.PI * 2, 0, 0.75), fur, 0, 0.05, -0.1));
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        head.add(mesh(new T.SphereGeometry(0.27, 12, 10), mane, Math.cos(a) * 1.02, Math.sin(a) * 1.02 + 0.05, 0.25));
      }
      for (const s of [-1, 1]) { head.add(mesh(new T.SphereGeometry(0.24, 12, 10), fur, 0.62 * s, 1.0, 0)); head.add(mesh(new T.SphereGeometry(0.13, 10, 8), mane, 0.62 * s, 1.0, 0.14)); }
      break;
    }
    case "crown": {
      head.add(mesh(new T.CylinderGeometry(0.55, 0.55, 0.32, 24, 1, true), mat(new T.Color("#F4CB45"), { side: T.DoubleSide }), 0, 1.0, -0.05));
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; head.add(mesh(new T.ConeGeometry(0.1, 0.25, 8), gold, Math.cos(a) * 0.55, 1.28, Math.sin(a) * 0.55 - 0.05)); }
      for (const a of [0.5, 1.57, 2.64]) head.add(mesh(new T.SphereGeometry(0.06, 8, 6), hat, Math.cos(a) * 0.56, 1.0, Math.sin(a) * 0.56 - 0.05));
      break;
    }
  }
  // Glasses (the inventor goggles are a reward)
  if (L.glasses === "goggles") {
    const rim = mat(new T.Color("#B07A3C")), lens = mat(new T.Color("#9ED8E8"), { transparent: true, opacity: 0.85 });
    for (const s of [-1, 1]) {
      const r = mesh(new T.CylinderGeometry(0.24, 0.24, 0.16, 20), rim, 0.34 * s, 0.07, 0.92); r.rotation.x = Math.PI / 2; head.add(r);
      head.add(mesh(new T.CircleGeometry(0.18, 20), lens, 0.34 * s, 0.07, 1.005));
    }
    const strap = mesh(new T.TorusGeometry(1.0, 0.06, 8, 36), mat(new T.Color("#5A4636")), 0, 0.07, -0.02); strap.rotation.x = Math.PI / 2; head.add(strap);
  } else if (L.glasses !== "none") {
    const frame = flat(new T.Color(L.glasses === "star" ? "#E46AA4" : "#1F2A44"));
    for (const s of [-1, 1]) {
      let g;
      if (L.glasses === "round") g = new T.TorusGeometry(0.2, 0.035, 8, 24);
      else if (L.glasses === "square") g = new T.TorusGeometry(0.22, 0.035, 6, 4);
      else g = starRing(T, 0.26, 0.12);
      const r = mesh(g, frame, 0.34 * s, 0.05, 0.93);
      if (L.glasses === "square") r.rotation.z = Math.PI / 4;
      head.add(r);
    }
    head.add(mesh(new T.BoxGeometry(0.24, 0.035, 0.035), frame, 0, 0.07, 0.96));
  }
  // Something extra (in the colour for hats and extras)
  switch (L.extra) {
    case "headphones": {
      const band = mesh(new T.TorusGeometry(1.1, 0.07, 8, 36, Math.PI), mat(new T.Color("#3B3F4A")), 0, 0.05, 0); head.add(band);
      for (const s of [-1, 1]) { const cup = mesh(new T.CylinderGeometry(0.28, 0.28, 0.2, 18), hat, 1.08 * s, 0, 0); cup.rotation.z = Math.PI / 2; head.add(cup); }
      break;
    }
    case "hearingaid": {
      if (hijab) break;
      const aid = mesh(new T.TorusGeometry(0.16, 0.05, 8, 16, Math.PI * 1.2), mat(new T.Color("#3A78D8")), 1.05, 0.05, -0.08); aid.rotation.y = Math.PI / 2; head.add(aid);
      break;
    }
    case "scarf": {
      const wrap = mesh(new T.TorusGeometry(0.36, 0.13, 10, 28), hat, 0, 2.1, 0); wrap.rotation.x = Math.PI / 2; root.add(wrap);
      root.add(mesh(new T.BoxGeometry(0.2, 0.55, 0.08), hatDark, 0.22, 1.8, 0.55));
      break;
    }
    case "bowtie": {
      const bt = new T.Group(); bt.position.set(0, 1.97, 0.6);
      for (const s of [-1, 1]) { const w = mesh(new T.ConeGeometry(0.11, 0.2, 10), hat, 0.1 * s, 0, 0); w.rotation.z = (Math.PI / 2) * s; bt.add(w); }
      bt.add(mesh(new T.SphereGeometry(0.05, 8, 6), hatDark)); root.add(bt);
      break;
    }
    case "badge": {
      const b = mesh(new T.CylinderGeometry(0.15, 0.15, 0.04, 20), gold, 0.3, 1.7, 0.6); b.rotation.x = Math.PI / 2 - 0.15; root.add(b);
      root.add(mesh(starRing(T, 0.09, 0), white, 0.3, 1.7, 0.64));
      break;
    }
    case "earrings": {
      if (hijab) break;
      for (const s of [-1, 1]) head.add(mesh(new T.SphereGeometry(0.06, 8, 6), gold, 0.98 * s, -0.27, 0.02));
      break;
    }
    // Rewards
    case "backpack": {
      const pack = mesh(new T.BoxGeometry(0.9, 0.95, 0.42), hat, 0, 1.5, -0.72); root.add(pack);
      root.add(mesh(new T.BoxGeometry(0.75, 0.4, 0.14), hatDark, 0, 1.3, -0.98));
      root.add(mesh(new T.SphereGeometry(0.06, 8, 6), gold, 0, 1.38, -1.06));
      for (const s of [-1, 1]) { const st = mesh(new T.BoxGeometry(0.12, 0.85, 0.06), hatDark, 0.3 * s, 1.6, 0.6); st.rotation.x = -0.1; root.add(st); }
      break;
    }
    case "cape": {
      const cape = mesh(new T.CylinderGeometry(0.62, 1.05, 1.75, 30, 1, true, Math.PI / 2 + 0.55, Math.PI * 2 - 1.1), mat(shade(hatC, 0.9), { side: T.DoubleSide }), 0, 1.2, -0.05);
      root.add(cape);
      const clasp = mesh(starRing(T, 0.14, 0), gold, 0, 2.02, 0.6); root.add(clasp);
      break;
    }
    case "wings": {
      const wing = mat(new T.Color("#E9D8FF"), { transparent: true, opacity: 0.9 });
      for (const s of [-1, 1]) {
        const w = new T.Group(); w.position.set(0.32 * s, 1.75, -0.6); w.rotation.set(0, 0.5 * s, -0.5 * s);
        const up = mesh(new T.SphereGeometry(0.5, 18, 12), wing, 0.45 * s, 0.28, 0); up.scale.set(1, 1.3, 0.12); w.add(up);
        const low = mesh(new T.SphereGeometry(0.34, 16, 10), wing, 0.32 * s, -0.42, 0); low.scale.set(1, 1.2, 0.12); w.add(low);
        for (const [x, y] of [[0.5, 0.5], [0.3, -0.4], [0.65, 0.05]]) w.add(mesh(new T.SphereGeometry(0.045, 8, 6), gold, x * s, y, 0.06));
        root.add(w);
      }
      break;
    }
  }
  return { root, head, eyes, rightArm, dispose() { root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of mats) m.dispose(); } };
}

// A flat five-pointed star, optionally with a star-shaped hole (for glasses).
function starRing(T, r, hole) {
  const pts = (rad) => { const p = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? rad * 0.45 : rad; p.push(new T.Vector2(Math.cos(a) * k, Math.sin(a) * k)); } return p; };
  const shape = new T.Shape(pts(r));
  if (hole) shape.holes.push(new T.Path(pts(hole).reverse()));
  return new T.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false });
}

// Where to put the camera: "bust" for head and shoulders (tabs, buttons),
// "full" for the whole child (the stage in My avatar), "buddy" for a
// companion alone, "pair" for the child with their companion beside them.
export function frame(T, camera, kind) {
  camera.fov = kind === "bust" ? 30 : 32;
  if (kind === "bust") { camera.position.set(0, 3.05, 7.4); camera.lookAt(0, 2.8, 0); }
  else if (kind === "buddy") { camera.position.set(0, 1.15, 5.6); camera.lookAt(0, 0.95, 0); }
  else if (kind === "pair") { camera.position.set(0.3, 2.3, 12.5); camera.lookAt(0.3, 1.75, 0); }
  else { camera.position.set(0, 2.2, 10.5); camera.lookAt(0, 1.95, 0); }
  camera.updateProjectionMatrix();
}

// The same soft daylight everywhere an avatar is drawn (three.js r155+ light units).
export function addLights(T, scene) {
  scene.add(new T.HemisphereLight(0xfff4d6, 0x6a86c4, 2.1));
  const sun = new T.DirectionalLight(0xffffff, 1.5);
  sun.position.set(3, 6, 5);
  scene.add(sun);
}

let gradCache = null;
// Toon shading: three flat tones, like a cartoon.
export function toonGradient(T) {
  if (gradCache && gradCache.T === T) return gradCache.tex;
  const tex = new T.DataTexture(new Uint8Array([120, 120, 120, 255, 195, 195, 195, 255, 255, 255, 255, 255]), 3, 1, T.RGBAFormat);
  tex.minFilter = tex.magFilter = T.NearestFilter; tex.needsUpdate = true;
  gradCache = { T, tex };
  return tex;
}

// How many triangles a built avatar has (to keep it light for Chromebooks).
export function triangles(root) {
  let n = 0;
  root.traverse(o => { if (o.geometry) { const g = o.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
  return Math.round(n);
}

// ---------- companions (character world, phase 2) ----------
// Zivora's own four buddies, each about 1.7 units tall, standing on y = 0:
// Zippy the Fox (curious explorer), Ollie the Owl (wise thinker),
// Piko the Panda (friendly and patient), Lumi the Dragon (creative dreamer).
// Returns { root, eyes, bob } or null for "none".
export function buildCompanion(T, id) {
  const grad = toonGradient(T);
  const mats = [];
  const mat = (hex, o = {}) => { const m = new T.MeshToonMaterial({ color: new T.Color(hex), gradientMap: grad, ...o }); mats.push(m); return m; };
  const flat = (hex, o = {}) => { const m = new T.MeshBasicMaterial({ color: new T.Color(hex), ...o }); mats.push(m); return m; };
  const mesh = (g, m, x = 0, y = 0, z = 0) => { const n = new T.Mesh(g, m); n.position.set(x, y, z); return n; };
  const ball = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const n = mesh(new T.SphereGeometry(r, 22, 16), m, x, y, z); n.scale.set(sx, sy, sz); return n; };
  // Small details get fewer faces, so the buddies stay light on a Chromebook.
  const bit = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const n = mesh(new T.SphereGeometry(r, 10, 8), m, x, y, z); n.scale.set(sx, sy, sz); return n; };
  const ink = flat("#2B1F1A"), white = flat("#FFFFFF");
  const root = new T.Group(), eyes = [];
  const eye = (x, y, z, r = 0.09, parent = root) => {
    const e = new T.Group(); e.position.set(x, y, z);
    e.add(mesh(new T.SphereGeometry(r, 14, 10), ink), mesh(new T.SphereGeometry(r * 0.35, 8, 6), white, r * 0.35, r * 0.35, r * 0.8));
    e.scale.z = 0.6; parent.add(e); eyes.push(e); return e;
  };
  const smile = (y, z, w = 0.1, parent = root) => { const m = mesh(new T.TorusGeometry(w, 0.025, 6, 18, Math.PI), ink, 0, y, z); m.rotation.z = Math.PI; parent.add(m); };
  switch (id) {
    case "zippy": {   // fox: orange, white muzzle and chest, big tail, green explorer scarf
      const fur = mat("#F28A2E"), cream = mat("#FFF3E2"), dark = mat("#3B2416");
      root.add(ball(0.5, fur, 0, 0.55, 0, 1, 1.1, 0.95), ball(0.32, cream, 0, 0.5, 0.3, 1, 1.2, 0.6));
      for (const s of [-1, 1]) { root.add(ball(0.14, dark, 0.22 * s, 0.08, 0.12, 1, 0.6, 1.3)); }
      root.add(ball(0.5, fur, 0, 1.25, 0.05));
      const snout = ball(0.2, cream, 0, 1.12, 0.45, 1.1, 0.8, 1.2); root.add(snout);
      root.add(ball(0.06, dark, 0, 1.18, 0.66));
      for (const s of [-1, 1]) {
        const ear = mesh(new T.ConeGeometry(0.17, 0.4, 14), fur, 0.28 * s, 1.72, 0); ear.rotation.z = -0.25 * s; root.add(ear);
        const tip = mesh(new T.ConeGeometry(0.07, 0.14, 10), dark, 0.33 * s, 1.88, 0.02); tip.rotation.z = -0.25 * s; root.add(tip);
        eye(0.19 * s, 1.33, 0.44);
      }
      smile(1.03, 0.6, 0.07);
      const tail = new T.Group(); tail.position.set(-0.35, 0.5, -0.4); tail.rotation.z = 0.7;
      tail.add(ball(0.22, fur, 0, 0.3, 0, 1, 1.8, 1), ball(0.13, cream, 0, 0.72, 0, 1, 1.3, 1)); root.add(tail);
      const scarf = mesh(new T.TorusGeometry(0.3, 0.07, 8, 22), mat("#3FA36B"), 0, 0.92, 0.05); scarf.rotation.x = Math.PI / 2; root.add(scarf);
      root.add(mesh(new T.BoxGeometry(0.12, 0.28, 0.05), mat("#2F8A58"), 0.15, 0.75, 0.33));
      return { root, eyes, tail, dispose: () => dispose(root, mats) };
    }
    case "ollie": {   // owl: brown, big round eyes with gold glasses, ear tufts, folded wings
      const fur = mat("#8B5A3C"), belly = mat("#E9D2B0"), beak = mat("#F29A38");
      root.add(ball(0.62, fur, 0, 0.8, 0, 1, 1.25, 0.95), ball(0.42, belly, 0, 0.7, 0.26, 1, 1.3, 0.7));
      for (const s of [-1, 1]) {
        root.add(ball(0.24, belly, 0.24 * s, 1.25, 0.43, 1, 1, 0.45));
        eye(0.24 * s, 1.25, 0.55, 0.11);
        const ring = mesh(new T.TorusGeometry(0.2, 0.03, 8, 22), flat("#D9A520"), 0.24 * s, 1.25, 0.58); root.add(ring);
        const tuft = mesh(new T.ConeGeometry(0.1, 0.3, 10), fur, 0.38 * s, 1.75, 0); tuft.rotation.z = -0.4 * s; root.add(tuft);
        const wing = ball(0.22, mat("#6E4429"), 0.58 * s, 0.75, -0.02, 0.5, 1.4, 0.9); wing.rotation.z = 0.2 * s; root.add(wing);
        root.add(ball(0.1, beak, 0.17 * s, 0.07, 0.25, 1, 0.5, 1.4));
      }
      const b = mesh(new T.ConeGeometry(0.08, 0.2, 10), beak, 0, 1.08, 0.62); b.rotation.x = Math.PI / 2 + 0.6; root.add(b);
      root.add(mesh(new T.BoxGeometry(0.05, 0.03, 0.03), flat("#D9A520"), 0, 1.27, 0.6));
      // A little book under one wing (knowledge).
      const book = mesh(new T.BoxGeometry(0.26, 0.32, 0.08), mat("#3A78D8"), -0.55, 0.45, 0.22); book.rotation.z = 0.3; root.add(book);
      return { root, eyes, dispose: () => dispose(root, mats) };
    }
    case "piko": {   // panda: round and soft, black patches, a pink heart on the tummy
      const white_ = mat("#FBFAF6"), black = mat("#2A2A30"), pink = mat("#F07C8A");
      root.add(ball(0.55, white_, 0, 0.6, 0, 1.05, 1.05, 0.95));
      for (const s of [-1, 1]) {
        root.add(ball(0.17, black, 0.27 * s, 0.12, 0.15, 1, 0.75, 1.2));
        const arm = ball(0.15, black, 0.5 * s, 0.75, 0.15, 1, 1.5, 1); arm.rotation.z = 0.5 * s; root.add(arm);
        root.add(ball(0.15, black, 0.32 * s, 1.68, -0.02));
        const patch = ball(0.13, black, 0.17 * s, 1.27, 0.38, 0.8, 1.1, 0.5); patch.rotation.z = 0.4 * s; root.add(patch);
        eye(0.17 * s, 1.28, 0.44, 0.06);
      }
      root.add(ball(0.45, white_, 0, 1.28, 0.02, 1.08, 1, 1));
      root.add(ball(0.06, black, 0, 1.14, 0.47, 1.3, 0.8, 1));
      smile(1.04, 0.44, 0.07);
      for (const s of [-1, 1]) root.add(ball(0.07, flat("#F07C8A", { transparent: true, opacity: 0.5 }), 0.3 * s, 1.12, 0.37, 1, 0.7, 0.4));
      const heart = new T.Group(); heart.position.set(0, 0.7, 0.52);
      for (const s of [-1, 1]) heart.add(ball(0.07, pink, 0.055 * s, 0.03, 0));
      const tip = mesh(new T.ConeGeometry(0.09, 0.13, 12), pink, 0, -0.06, 0); tip.rotation.z = Math.PI; heart.add(tip);
      root.add(heart);
      return { root, eyes, dispose: () => dispose(root, mats) };
    }
    case "lumi": {   // dragon: purple with a teal belly, golden horns, little wings, a sparkle
      const scale_ = mat("#8A5BD0"), belly = mat("#7FD6C8"), gold = mat("#F4CB45"), wingM = mat("#C9A8F2", { side: T.DoubleSide });
      root.add(ball(0.52, scale_, 0, 0.6, 0, 1, 1.15, 0.95), ball(0.34, belly, 0, 0.55, 0.28, 1, 1.3, 0.6));
      for (const s of [-1, 1]) {
        root.add(ball(0.15, scale_, 0.25 * s, 0.1, 0.12, 1, 0.65, 1.3));
        const horn = mesh(new T.ConeGeometry(0.07, 0.3, 10), gold, 0.2 * s, 1.72, -0.05); horn.rotation.z = -0.3 * s; root.add(horn);
        const wing = mesh(new T.CircleGeometry(0.42, 3), wingM, 0.48 * s, 0.95, -0.3); wing.rotation.set(0, 0.6 * s, (s > 0 ? 0.2 : Math.PI - 0.2)); root.add(wing);
        eye(0.18 * s, 1.33, 0.4, 0.1);
      }
      root.add(ball(0.47, scale_, 0, 1.3, 0.02));
      root.add(ball(0.22, scale_, 0, 1.15, 0.36, 1.1, 0.8, 1));
      for (const s of [-1, 1]) root.add(ball(0.03, flat("#4A2D7A"), 0.07 * s, 1.2, 0.56));
      smile(1.07, 0.55, 0.08);
      for (let i = 0; i < 4; i++) { const sp = mesh(new T.ConeGeometry(0.06, 0.16, 8), gold, 0, 1.45 - i * 0.28, -0.45 + i * 0.03); sp.rotation.x = -0.5; root.add(sp); }
      const tail = mesh(new T.ConeGeometry(0.16, 0.7, 12), scale_, 0.3, 0.3, -0.45); tail.rotation.set(-1.0, 0, -0.6); root.add(tail);
      // A floating sparkle (imagination).
      const star = mesh(starRing(T, 0.12, 0), gold, 0.55, 1.75, 0.2); root.add(star);
      return { root, eyes, star, dispose: () => dispose(root, mats) };
    }
    case "billo": {   // cat: soft grey tabby, cream muzzle, pink ears and nose, whiskers, a puzzle-piece tag
      const fur = mat("#9AA3AE"), stripe = mat("#6F7884"), cream = mat("#F4EEE6"), pink = mat("#F2B5BF"), nose = mat("#E88A9A");
      root.add(ball(0.5, fur, 0, 0.55, 0, 1, 1.1, 0.92), ball(0.3, cream, 0, 0.5, 0.3, 1, 1.2, 0.6));
      for (const s of [-1, 1]) {
        root.add(ball(0.14, cream, 0.22 * s, 0.08, 0.12, 1, 0.6, 1.3));
        const paw = ball(0.12, fur, 0.42 * s, 0.6, 0.22, 0.9, 1.4, 0.9); paw.rotation.z = 0.35 * s; root.add(paw);
        const ear = mesh(new T.ConeGeometry(0.17, 0.34, 4), fur, 0.3 * s, 1.68, 0); ear.rotation.set(0, Math.PI / 4, -0.3 * s); root.add(ear);
        const inner = mesh(new T.ConeGeometry(0.09, 0.2, 4), pink, 0.31 * s, 1.66, 0.07); inner.rotation.set(0, Math.PI / 4, -0.3 * s); root.add(inner);
        eye(0.18 * s, 1.32, 0.43, 0.1);
        for (const dy of [-0.03, 0.05]) { const w = mesh(new T.BoxGeometry(0.34, 0.012, 0.012), ink, 0.36 * s, 1.14 + dy, 0.42); w.rotation.z = dy * 3 * s; root.add(w); }
      }
      root.add(ball(0.48, fur, 0, 1.27, 0.03, 1.08, 0.98, 1));
      // Tabby stripes on the forehead and back
      for (const [x, y, z, r] of [[0, 1.68, 0.18, 0], [-0.14, 1.63, 0.24, 0.35], [0.14, 1.63, 0.24, -0.35]]) { const st = bit(0.05, stripe, x, y, z, 0.8, 2, 0.5); st.rotation.z = r; root.add(st); }
      for (const y of [0.42, 0.62, 0.82]) for (const s of [-1, 1]) { const st = bit(0.06, stripe, 0.2 * s, y, -0.42, 2.2, 0.6, 0.5); st.rotation.z = 0.25 * s; root.add(st); }
      root.add(ball(0.22, cream, 0, 1.13, 0.36, 1.15, 0.8, 0.9));
      root.add(ball(0.05, nose, 0, 1.2, 0.56, 1.3, 0.9, 1));
      smile(1.07, 0.55, 0.07);
      const tail = new T.Group(); tail.position.set(-0.4, 0.3, -0.3); tail.rotation.z = 0.7;
      tail.add(ball(0.1, fur, 0, 0.3, 0, 1, 3.4, 1), ball(0.1, fur, 0.1, 0.68, 0, 1, 1.4, 1), bit(0.075, stripe, 0, 0.18, 0.06, 1.3, 0.5, 1), bit(0.075, stripe, 0.02, 0.42, 0.06, 1.3, 0.5, 1)); root.add(tail);
      // A teal collar with a yellow puzzle-piece tag (puzzles)
      const collar = mesh(new T.TorusGeometry(0.29, 0.05, 8, 22), mat("#2C9C9A"), 0, 0.93, 0.04); collar.rotation.x = Math.PI / 2; root.add(collar);
      const tag = new T.Group(), yellow = mat("#F4CB45"); tag.position.set(0, 0.78, 0.38);
      tag.add(mesh(new T.BoxGeometry(0.2, 0.2, 0.05), yellow), bit(0.055, yellow, 0.1, 0, 0), bit(0.055, yellow, 0, 0.1, 0));
      root.add(tag);
      return { root, eyes, tail, dispose: () => dispose(root, mats) };
    }
    case "kachu": {   // turtle: green, standing, a brown shell with darker plates, a leaf on the head
      const skin = mat("#5BAE6A"), belly = mat("#E8D98A"), shell = mat("#B9803F"), plate = mat("#8E5E2A");
      root.add(ball(0.5, skin, 0, 0.6, 0, 1, 1.15, 0.9), ball(0.36, belly, 0, 0.58, 0.24, 1, 1.25, 0.55));
      // The shell: a dome on the back (radius 0.62 across, 0.8 up, 0.66 deep)
      const back = mesh(new T.SphereGeometry(0.62, 26, 16, 0, Math.PI * 2, 0, Math.PI / 2), shell, 0, 0.62, -0.05); back.rotation.x = -Math.PI / 2; back.scale.set(1.05, 1.07, 1.3); root.add(back);
      for (const [x, y] of [[0, 0.62], [-0.3, 0.84], [0.3, 0.84], [-0.3, 0.4], [0.3, 0.4], [0, 1.02], [0, 0.22]]) {
        const k = Math.max(0, 1 - (x / 0.65) ** 2 - ((y - 0.62) / 0.8) ** 2);
        root.add(bit(0.12, plate, x, y, -0.05 - 0.66 * Math.sqrt(k) - 0.01, 1, 1, 0.3));
      }
      for (const s of [-1, 1]) {
        root.add(ball(0.15, skin, 0.24 * s, 0.1, 0.12, 1, 0.6, 1.3));
        const arm = ball(0.13, skin, 0.48 * s, 0.72, 0.12, 0.9, 1.5, 0.9); arm.rotation.z = 0.45 * s; root.add(arm);
        eye(0.17 * s, 1.36, 0.42, 0.1);
      }
      root.add(ball(0.44, skin, 0, 1.3, 0.05, 1.05, 0.95, 1));
      root.add(ball(0.2, mat("#7CC686"), 0, 1.15, 0.36, 1.2, 0.75, 0.8));
      smile(1.1, 0.53, 0.09);
      for (const s of [-1, 1]) root.add(ball(0.06, flat("#F07C8A", { transparent: true, opacity: 0.45 }), 0.27 * s, 1.18, 0.4, 1, 0.7, 0.4));
      // A little leaf on top (growing a little every day)
      const leaf = ball(0.12, mat("#3FA36B"), 0.08, 1.8, 0, 1.6, 0.4, 0.8); leaf.rotation.z = -0.5; root.add(leaf);
      root.add(mesh(new T.CylinderGeometry(0.015, 0.015, 0.12, 5), mat("#2F8A58"), 0, 1.73, 0));
      return { root, eyes, dispose: () => dispose(root, mats) };
    }
    default: return null;
  }
}
function dispose(root, mats) { root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of mats) m.dispose(); }


// ---------- the live stage (My avatar) ----------
// The turnable avatar, with the child's companion beside them. It blinks,
// can wave and spin, and draws only while it is on screen. Made per three.js
// copy (T) so Node tests can run it with a stand-in renderer.
export function stageClass(T) {
  const core = () => globalThis.ZivoraAvatarCore;
  const reduced = () => Boolean(globalThis.matchMedia && globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches);
  return class Stage {
    constructor(host, look) {
      // Bind first: set() below asks for a frame, and an unbound loop would
      // fail and leave the stage frozen (the bug of 24 Dec 2026).
      this.loop = this.loop.bind(this);
      this.host = host;
      this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
      this.ratio = Math.min(window.devicePixelRatio || 1, 2);
      this.renderer.setPixelRatio(this.ratio);
      this.canvas = this.renderer.domElement;
      this.canvas.setAttribute("aria-hidden", "true");
      host.replaceChildren(this.canvas);
      this.scene = new T.Scene();
      addLights(T, this.scene);
      const ground = new T.Mesh(new T.CircleGeometry(1.25, 40), new T.MeshBasicMaterial({ color: 0x1b3a6b, transparent: true, opacity: 0.18 }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = 0.01; this.scene.add(ground); this.ground = ground;
      this.buddyShadow = new T.Mesh(new T.CircleGeometry(0.8, 32), ground.material); this.buddyShadow.rotation.x = -Math.PI / 2; this.buddyShadow.position.set(1.5, 0.01, 0.2);
      this.camera = new T.PerspectiveCamera(32, 1, 0.1, 100);
      frame(T, this.camera, "full");
      this.turn = 0.35; this.spin = false; this.waveUntil = 0; this.nextBlink = 0;
      this.slow = 0; this.frames = 0; this.last = performance.now();
      this.set(look);
      // Drag (or swipe) to turn.
      let x = null;
      this.canvas.style.touchAction = "pan-y";
      this.canvas.addEventListener("pointerdown", e => { x = e.clientX; this.canvas.setPointerCapture(e.pointerId); });
      this.canvas.addEventListener("pointermove", e => { if (x === null) return; this.turn += (e.clientX - x) * 0.012; x = e.clientX; this.kick(); });
      const end = () => { x = null; };
      this.canvas.addEventListener("pointerup", end); this.canvas.addEventListener("pointercancel", end);
      this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
      // Draw only while the stage is on screen and the page is visible.
      this.visible = false;
      this.io = new IntersectionObserver(es => { this.visible = es.some(e => e.isIntersecting); this.kick(); });
      this.io.observe(host);
      this.onShow = () => { if (!document.hidden) this.kick(); };
      document.addEventListener("visibilitychange", this.onShow);
      this.kick();
    }
    set(look) {
      const L = core().normalize(look);
      if (this.avatar) { this.scene.remove(this.avatar.root); this.avatar.dispose(); }
      this.avatar = buildAvatar(T, core(), L);
      this.scene.add(this.avatar.root);
      // The child's companion stands beside them (phase 2).
      if (this.buddyId !== L.companion) {
        if (this.buddy) { this.scene.remove(this.buddy.root); this.buddy.dispose(); }
        this.buddy = buildCompanion(T, L.companion);
        this.buddyId = L.companion;
        if (this.buddy) { this.buddy.root.position.set(1.5, 0, 0.2); this.buddy.root.scale.setScalar(1.15); this.buddy.root.rotation.y = -0.35; this.scene.add(this.buddy.root); }
        frame(T, this.camera, this.buddy ? "pair" : "full");
        if (this.buddy) this.scene.add(this.buddyShadow); else this.scene.remove(this.buddyShadow);
        this.ground.position.x = this.buddy ? -0.9 : 0;
      }
      this.avatar.root.position.x = this.buddy ? -0.9 : 0;
      this.kick();
    }
    wave() { this.waveUntil = performance.now() + 2200; this.kick(); }
    toggleSpin() { this.spin = !this.spin; this.kick(); return this.spin; }
    resize() {
      const w = this.host.clientWidth, h = this.host.clientHeight;
      if (!w || !h) return;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      this.kick();
    }
    kick() { if (!this.raf && !this.gone) this.raf = requestAnimationFrame(this.loop); }
    loop(now) {
      this.raf = 0;
      if (this.gone || !this.visible || document.hidden) return;
      const a = this.avatar, t = now / 1000, still = reduced();
      if (!still) {
        if (this.spin) this.turn += 0.012;
        a.root.position.y = Math.sin(t * 2) * 0.04;
        const b = this.buddy;
        if (b) {
          b.root.position.y = Math.abs(Math.sin(t * 2.4 + 1)) * 0.08;
          if (b.tail) b.tail.rotation.z = 0.7 + Math.sin(t * 5) * 0.25;
          if (b.star) { b.star.rotation.y = t * 2; b.star.position.y = 1.75 + Math.sin(t * 3) * 0.06; }
        }
        a.head.rotation.z = Math.sin(t * 1.3) * 0.04;
        if (now > this.nextBlink) {
          const all = a.eyes.concat(this.buddy ? this.buddy.eyes : []);
          for (const e of all) e.scale.y = 0.12;
          if (now > this.nextBlink + 130) { for (const e of all) e.scale.y = 1; this.nextBlink = now + 2200 + Math.random() * 2500; }
        }
      }
      a.root.rotation.y = this.turn;
      if (a.rightArm) {
        if (now < this.waveUntil) a.rightArm.rotation.z = 2.6 + Math.sin(t * 14) * 0.35;
        else a.rightArm.rotation.z += (0.18 - a.rightArm.rotation.z) * 0.15;
      }
      this.renderer.render(this.scene, this.camera);
      // On a slow device, draw a little less sharp.
      this.frames++;
      if (now - this.last >= 1000) {
        const fps = this.frames * 1000 / (now - this.last); this.frames = 0; this.last = now;
        if (fps < 40 && this.ratio > 1 && ++this.slow >= 3) { this.ratio = 1; this.renderer.setPixelRatio(1); this.resize(); }
        else if (fps >= 40) this.slow = 0;
      }
      // Keep moving unless the child asked for less motion and nothing is happening.
      if (!still || this.spin || now < this.waveUntil + 600) this.kick();
    }
    dispose() {
      this.gone = true;
      this.ro.disconnect(); this.io.disconnect();
      document.removeEventListener("visibilitychange", this.onShow);
      if (this.avatar) this.avatar.dispose();
      if (this.buddy) this.buddy.dispose();
      this.renderer.dispose();
    }
  };
}
