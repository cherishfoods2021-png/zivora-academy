// Zivora avatars (character world, phase 1): the choices a child can make and
// the drawing of their avatar. Zivora's own 2D cartoon designs, drawn here as
// SVG from fixed shapes and colours.
// A look is a small object of choices, e.g. { v: 1, skin: "s3", hair: "curly", ... }.
// normalize() maps every value to one of the choices below (anything unknown
// becomes the default), so the drawing is only ever built from the constants
// in this file and never from text a person typed. That is what makes it safe
// to put the SVG into the page.
(function (root) {
  const COLOURS = [
    ["red", "Red", "#E4573D"], ["orange", "Orange", "#F29A38"], ["yellow", "Yellow", "#F4CB45"],
    ["green", "Green", "#3FA36B"], ["teal", "Teal", "#2C9C9A"], ["blue", "Blue", "#3A78D8"],
    ["purple", "Purple", "#8A5BD0"], ["pink", "Pink", "#E46AA4"], ["navy", "Navy", "#27406B"], ["white", "White", "#F4F1EA"]
  ];
  // Each group: key, label, kind ("colour" shows swatches, "style" shows small
  // avatars) and the choices as [id, label, colour].
  const GROUPS = [
    { key: "skin", label: "Skin tone", tab: "face", kind: "colour", options: [
      ["s1", "Skin tone 1", "#FBE3D1"], ["s2", "Skin tone 2", "#F5D0B0"], ["s3", "Skin tone 3", "#EBB58F"], ["s4", "Skin tone 4", "#D69A6E"],
      ["s5", "Skin tone 5", "#B97A50"], ["s6", "Skin tone 6", "#9A5F3B"], ["s7", "Skin tone 7", "#7A4529"], ["s8", "Skin tone 8", "#5A3220"]] },
    { key: "face", label: "Cheeks", tab: "face", kind: "style", options: [["none", "Plain"], ["freckles", "Freckles"], ["rosy", "Rosy cheeks"]] },
    { key: "expression", label: "How I look", tab: "feelings", kind: "style", options: [
      ["happy", "Happy"], ["bigsmile", "Big smile"], ["calm", "Calm"], ["surprised", "Surprised"], ["cheeky", "Cheeky wink"], ["thinking", "Thinking"]] },
    { key: "hair", label: "Hairstyle", tab: "hair", kind: "style", options: [
      ["short", "Short"], ["spiky", "Spiky"], ["curly", "Curly"], ["afro", "Big and round"], ["long", "Long"],
      ["ponytail", "Ponytail"], ["buns", "Two buns"], ["braids", "Braids"], ["buzz", "Very short"]] },
    { key: "hairColour", label: "Hair colour", tab: "hair", kind: "colour", options: [
      ["black", "Black", "#1F1B1A"], ["darkbrown", "Dark brown", "#3B2416"], ["brown", "Brown", "#6B4226"], ["auburn", "Auburn", "#9A3F20"],
      ["blonde", "Blonde", "#E2B85C"], ["grey", "Grey", "#A7A4A0"], ["blue", "Blue", "#2F6FD6"], ["purple", "Purple", "#7A4BC2"], ["pink", "Pink", "#E0609A"]] },
    { key: "top", label: "Clothes", tab: "clothes", kind: "style", options: [
      ["tshirt", "T-shirt"], ["hoodie", "Hoodie"], ["kurta", "Kurta"], ["sweater", "Jumper"], ["jacket", "Jacket"], ["dress", "Dress"], ["rainbow", "Rainbow jumper"]] },
    { key: "topColour", label: "Clothes colour", tab: "clothes", kind: "colour", options: COLOURS },
    { key: "headwear", label: "On my head", tab: "hats", kind: "style", options: [
      ["none", "Nothing"], ["cap", "Cap"], ["beanie", "Woolly hat"], ["hijab", "Hijab"], ["topi", "Topi"],
      ["headband", "Headband"], ["bow", "Bow"], ["crown", "Crown"], ["leafcrown", "Leaf crown"], ["explorerhat", "Explorer hat"], ["lionhood", "Lion hood"]] },
    { key: "hatColour", label: "Colour for hats and extras", tab: "hats", kind: "colour", options: COLOURS },
    { key: "glasses", label: "Glasses", tab: "extras", kind: "style", options: [["none", "No glasses"], ["round", "Round"], ["square", "Square"], ["star", "Stars"], ["goggles", "Inventor goggles"]] },
    { key: "extra", label: "Something extra", tab: "extras", kind: "style", options: [
      ["none", "Nothing"], ["headphones", "Headphones"], ["hearingaid", "Hearing aid"], ["scarf", "Scarf"],
      ["bowtie", "Bow tie"], ["badge", "Star badge"], ["earrings", "Earrings"],
      ["backpack", "Explorer backpack"], ["cape", "Star cape"], ["wings", "Sparkle wings"]] },
    { key: "companion", label: "My buddy", tab: "buddy", kind: "style", options: [
      ["none", "No buddy yet"], ["zippy", "Zippy the Fox"], ["ollie", "Ollie the Owl"], ["piko", "Piko the Panda"], ["lumi", "Lumi the Dragon"], ["billo", "Billo the Cat"], ["kachu", "Kachu the Turtle"]] },
    { key: "bg", label: "Background", tab: "background", kind: "colour", options: [
      ["mint", "Mint", "#CFEFDC"], ["sky", "Sky", "#CFE6F7"], ["sun", "Sunshine", "#FFF0C2"], ["peach", "Peach", "#FFDCCB"],
      ["lilac", "Lilac", "#E6DBF7"], ["rose", "Rose", "#F9D6E3"], ["sand", "Sand", "#EFE6D4"], ["sea", "Sea", "#BFE7E4"], ["space", "Starry space", "#22305E"]] }
  ];
  const TABS = [["face", "Face"], ["hair", "Hair"], ["clothes", "Clothes"], ["hats", "Hats"], ["extras", "Extras"], ["feelings", "Feelings"], ["buddy", "My buddy"], ["background", "Background"], ["rewards", "🎁 Rewards"]];
  // Rewards (character world, phase 4): new things for the avatar, each earned
  // by one of the effort badges on My home (server/learner-home-core.js
  // BADGES). Earned by doing, never by marks, speed or levels, never ranked,
  // and once earned they stay. The choices everyone has from the start
  // (skin tones, hair, hijab, topi, glasses, hearing aid) are never rewards.
  const REWARDS = [
    { badge: "first-chat", key: "extra", id: "backpack", how: "Finish your first chat with Zivora" },
    { badge: "five-chats", key: "headwear", id: "leafcrown", how: "Finish 5 learning chats" },
    { badge: "twenty-chats", key: "extra", id: "cape", how: "Finish 20 learning chats" },
    { badge: "explorer", key: "headwear", id: "explorerhat", how: "Learn with Zivora in 3 different subjects" },
    { badge: "all-rounder", key: "top", id: "rainbow", how: "Learn with Zivora in 7 different subjects" },
    { badge: "brave", key: "headwear", id: "lionhood", how: "Finish your first check-in" },
    { badge: "thinker", key: "glasses", id: "goggles", how: "Write 5 journal entries" },
    { badge: "deep-thinker", key: "bg", id: "space", how: "Write 20 journal entries" },
    { badge: "ten-days", key: "extra", id: "wings", how: "Learn on 10 different days" }
  ];
  const rewardOf = (key, id) => REWARDS.find(r => r.key === key && r.id === id) || null;
  // Is this choice still locked for a child who has earned these badges?
  const locked = (key, id, earned) => { const r = rewardOf(key, id); return Boolean(r) && !(earned || []).includes(r.badge); };
  // Any locked reward in a look goes back to the plain choice.
  function unlockedOnly(look, earned) {
    const L = normalize(look);
    for (const g of GROUPS) if (locked(g.key, L[g.key], earned)) L[g.key] = DEFAULT[g.key];
    return L;
  }
  // The companions (character world, phase 2, two more on 26 Dec 2026): Zivora's own characters.
  // Each has a role and a few friendly lines, picked by the day, never from
  // marks or results, and never about how the child is doing.
  const COMPANIONS = {
    zippy: { name: "Zippy the Fox", role: "loves exploring", colour: "#F28A2E", lines: [
      "What shall we discover today? Let's go exploring!", "Every new subject is a new trail. I'll race you there!", "Curious minds find the best treasures."] },
    ollie: { name: "Ollie the Owl", role: "loves knowing things", colour: "#8B5A3C", lines: [
      "Hoo! Every question you ask makes you wiser.", "Reading a little every day grows big ideas.", "When something's tricky, let's think it through together."] },
    piko: { name: "Piko the Panda", role: "cheers you on", colour: "#2A2A30", lines: [
      "Take your time. I'm proud of you for trying.", "Mistakes help us learn. Let's try again together!", "You're doing great. One small step at a time."] },
    lumi: { name: "Lumi the Dragon", role: "loves imagining", colour: "#8A5BD0", lines: [
      "Let's imagine something amazing today!", "Your ideas are like sparkles. Let's make one shine!", "What would you create if you could make anything?"] },
    billo: { name: "Billo the Cat", role: "loves puzzles", colour: "#9AA3AE", lines: [
      "Every puzzle has a way in. Let's find it together!", "Let's look closely. Little clues add up!", "Tricky ones are the most fun to work out."] },
    kachu: { name: "Kachu the Turtle", role: "takes it step by step", colour: "#5BAE6A", lines: [
      "Slow and steady, one step at a time.", "Keep going! Every little try counts.", "No need to rush. Let's take our time and do it well."] }
  };
  // Today's line from a companion: the same all day, a different one tomorrow.
  function buddyLine(id, date = new Date()) {
    const c = COMPANIONS[id];
    if (!c) return "";
    const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
    return c.lines[day % c.lines.length];
  }
  // A small 2D picture of a companion's face, for devices that can't draw 3D.
  function buddySvg(id, size = 64) {
    const n = Number(size) > 0 ? Math.round(Number(size)) : 64;
    const c = COMPANIONS[id];
    const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${n}" height="${n}" aria-hidden="true" focusable="false"><circle cx="100" cy="100" r="100" fill="#CFE6F7"/>`;
    if (!c) return open + `<circle cx="100" cy="100" r="46" fill="none" stroke="#9AB0D0" stroke-width="6" stroke-dasharray="10 10"/></svg>`;
    const eyes = (y, r = 9) => `<circle cx="80" cy="${y}" r="${r}" fill="${INK}"/><circle cx="120" cy="${y}" r="${r}" fill="${INK}"/><circle cx="83" cy="${y - 3}" r="3" fill="#fff"/><circle cx="123" cy="${y - 3}" r="3" fill="#fff"/>`;
    const grin = y => `<path d="M90 ${y} Q100 ${y + 9} 110 ${y}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
    switch (id) {
      case "zippy": return open + `<path d="M52 44 L80 80 L50 92 Z M148 44 L120 80 L150 92 Z" fill="#F28A2E"/><circle cx="100" cy="110" r="52" fill="#F28A2E"/><ellipse cx="100" cy="132" rx="30" ry="22" fill="#FFF3E2"/><circle cx="100" cy="122" r="6" fill="#3B2416"/>` + eyes(102) + grin(136) + `</svg>`;
      case "ollie": return open + `<path d="M58 50 L74 82 L52 84 Z M142 50 L126 82 L148 84 Z" fill="#8B5A3C"/><ellipse cx="100" cy="112" rx="56" ry="58" fill="#8B5A3C"/><circle cx="80" cy="104" r="20" fill="#E9D2B0" stroke="#D9A520" stroke-width="5"/><circle cx="120" cy="104" r="20" fill="#E9D2B0" stroke="#D9A520" stroke-width="5"/>` + eyes(104, 10) + `<path d="M92 124 L108 124 L100 138 Z" fill="#F29A38"/></svg>`;
      case "piko": return open + `<circle cx="62" cy="62" r="18" fill="#2A2A30"/><circle cx="138" cy="62" r="18" fill="#2A2A30"/><circle cx="100" cy="108" r="54" fill="#FBFAF6"/><ellipse cx="80" cy="102" rx="13" ry="17" fill="#2A2A30" transform="rotate(20 80 102)"/><ellipse cx="120" cy="102" rx="13" ry="17" fill="#2A2A30" transform="rotate(-20 120 102)"/><circle cx="80" cy="100" r="5" fill="#fff"/><circle cx="120" cy="100" r="5" fill="#fff"/><ellipse cx="100" cy="122" rx="7" ry="5" fill="#2A2A30"/>` + grin(130) + `</svg>`;
      case "billo": return open + `<path d="M58 46 L82 78 L54 88 Z M142 46 L118 78 L146 88 Z" fill="#9AA3AE"/><path d="M62 56 L78 76 L60 82 Z M138 56 L122 76 L140 82 Z" fill="#F2B5BF"/><circle cx="100" cy="110" r="52" fill="#9AA3AE"/><g fill="#6F7884"><rect x="94" y="60" width="12" height="18" rx="5"/><rect x="74" y="66" width="9" height="14" rx="4" transform="rotate(-20 78 72)"/><rect x="117" y="66" width="9" height="14" rx="4" transform="rotate(20 121 72)"/></g><ellipse cx="100" cy="130" rx="26" ry="18" fill="#F4EEE6"/><path d="M95 120 L105 120 L100 126 Z" fill="#E88A9A"/>` + eyes(104) + grin(132) + `<g stroke="${INK}" stroke-width="2" stroke-linecap="round"><path d="M70 124 L46 120M70 130 L46 134M130 124 L154 120M130 130 L154 134"/></g></svg>`;
      case "kachu": return open + `<ellipse cx="100" cy="150" rx="62" ry="40" fill="#B9803F"/><g fill="#8E5E2A"><circle cx="72" cy="150" r="10"/><circle cx="100" cy="142" r="11"/><circle cx="128" cy="150" r="10"/></g><circle cx="100" cy="98" r="46" fill="#5BAE6A"/><ellipse cx="100" cy="116" rx="24" ry="14" fill="#A6D9A0"/>` + eyes(92) + grin(118) + `<path d="M100 52 Q112 36 126 42 Q114 52 100 52 Z" fill="#3FA36B"/><path d="M100 52 L100 46" stroke="#2F8A58" stroke-width="3"/></svg>`;
      case "lumi": return open + `<path d="M74 50 L82 80 L66 78 Z M126 50 L118 80 L134 78 Z" fill="#F4CB45"/><circle cx="100" cy="108" r="52" fill="#8A5BD0"/><ellipse cx="100" cy="128" rx="28" ry="18" fill="#9A6EE0"/><circle cx="92" cy="124" r="3" fill="#4A2D7A"/><circle cx="108" cy="124" r="3" fill="#4A2D7A"/>` + eyes(100) + grin(134) + `<path d="M156 40 l4 10 l10 0 l-8 6 l3 10 l-9 -6 l-9 6 l3 -10 l-8 -6 l10 0 Z" fill="#F4CB45"/></svg>`;
    }
    return open + `</svg>`;
  }
  const DEFAULT = { v: 1, skin: "s3", face: "none", expression: "happy", hair: "short", hairColour: "darkbrown", top: "tshirt",
    topColour: "teal", headwear: "none", hatColour: "blue", glasses: "none", extra: "none", companion: "none", bg: "mint" };
  const BY_KEY = Object.fromEntries(GROUPS.map(g => [g.key, g]));

  function normalize(look) {
    const src = look && typeof look === "object" && !Array.isArray(look) ? look : {};
    const out = { v: 1 };
    for (const g of GROUPS) {
      const val = src[g.key];
      out[g.key] = typeof val === "string" && g.options.some(o => o[0] === val) ? val : DEFAULT[g.key];
    }
    return out;
  }

  function pick(list, rand) { return list[Math.min(list.length - 1, Math.floor(rand() * list.length))]; }
  // "Surprise me": every choice at random, with plain options more likely for
  // hats, glasses and extras so most surprises still look like the child.
  function random(rand = Math.random) {
    const look = { v: 1 };
    for (const g of GROUPS) {
      const ids = g.options.map(o => o[0]).filter(id => !rewardOf(g.key, id));
      if (["headwear", "glasses", "extra"].includes(g.key) && rand() < 0.5) look[g.key] = "none";
      else look[g.key] = pick(ids, rand);
    }
    return normalize(look);
  }

  const colour = (key, id) => { const o = BY_KEY[key].options.find(x => x[0] === id); return o ? o[2] : "#888888"; };
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
    return "#" + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, "0")).join("");
  }
  const INK = "#2B1F1A";
  const RAINBOW = ["#E4573D", "#F29A38", "#F4CB45", "#3FA36B", "#3A78D8", "#8A5BD0"];

  function hairBack(style, c) {
    switch (style) {
      case "long": return `<path d="M52 92 Q48 38 100 38 Q152 38 148 92 L154 162 Q100 176 46 162 Z" fill="${c}"/>`;
      case "afro": return `<circle cx="100" cy="80" r="62" fill="${c}"/>`;
      case "braids": return `<g fill="${c}"><rect x="46" y="92" width="16" height="70" rx="8"/><rect x="138" y="92" width="16" height="70" rx="8"/></g>`
        + `<g stroke="${shade(c, 0.7)}" stroke-width="2"><path d="M47 110h14M47 126h14M47 142h14M139 110h14M139 126h14M139 142h14"/></g>`;
      case "ponytail": return `<ellipse cx="150" cy="104" rx="14" ry="34" fill="${c}" transform="rotate(-18 150 104)"/>`;
      default: return "";
    }
  }
  function hairFront(style, c) {
    const cap = `<path d="M56 88 Q52 42 100 40 Q148 42 144 88 Q134 62 100 60 Q66 62 56 88 Z" fill="${c}"/>`;
    switch (style) {
      case "short": return cap;
      case "spiky": return `<path d="M56 88 L54 56 L68 62 L70 40 L84 54 L94 34 L104 52 L118 36 L122 56 L138 46 L136 64 L148 62 L144 88 Q134 64 100 62 Q66 64 56 88 Z" fill="${c}"/>`;
      case "curly": {
        const pts = [[58, 80], [60, 64], [70, 52], [84, 44], [100, 41], [116, 44], [130, 52], [140, 64], [142, 80], [76, 58], [100, 54], [124, 58]];
        return `<g fill="${c}">` + pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="12"/>`).join("") + `</g>`;
      }
      case "afro": return `<g fill="${c}"><circle cx="72" cy="58" r="14"/><circle cx="100" cy="52" r="16"/><circle cx="128" cy="58" r="14"/></g>`;
      case "long": return `<path d="M56 92 Q54 42 100 42 Q146 42 144 92 Q140 66 122 58 Q104 74 78 62 Q62 70 56 92 Z" fill="${c}"/>`;
      case "ponytail": return cap + `<rect x="138" y="72" width="10" height="9" rx="3" fill="#E4573D"/>`;
      case "buns": return `<g fill="${c}"><circle cx="62" cy="50" r="17"/><circle cx="138" cy="50" r="17"/></g>` + cap;
      case "braids": return `<path d="M56 90 Q52 42 100 40 Q148 42 144 90 Q136 62 102 58 L100 48 L98 58 Q64 62 56 90 Z" fill="${c}"/>`;
      case "buzz": return `<path d="M57 84 Q56 46 100 44 Q144 46 143 84 Q132 62 100 61 Q68 62 57 84 Z" fill="${c}" opacity="0.45"/>`;
      default: return cap;
    }
  }
  function clothes(top, c) {
    const dark = shade(c, 0.78);
    const body = `<path d="M26 200 Q28 152 100 146 Q172 152 174 200 Z" fill="${c}"/>`;
    switch (top) {
      case "hoodie": return body + `<path d="M66 156 Q100 132 134 156" fill="none" stroke="${dark}" stroke-width="9" stroke-linecap="round"/>`
        + `<path d="M92 160v22M108 160v22" stroke="#F4F1EA" stroke-width="3" stroke-linecap="round"/>`;
      case "kurta": return body + `<path d="M86 148 Q100 156 114 148" fill="none" stroke="${dark}" stroke-width="6"/>`
        + `<path d="M100 152v40" stroke="${dark}" stroke-width="3"/><g fill="#F4CB45"><circle cx="100" cy="162" r="2.5"/><circle cx="100" cy="174" r="2.5"/><circle cx="100" cy="186" r="2.5"/></g>`;
      case "sweater": return body + `<path d="M84 148 L100 172 L116 148" fill="${dark}"/><path d="M40 190h120" stroke="${dark}" stroke-width="3" stroke-dasharray="4 5"/>`;
      case "jacket": return body + `<path d="M90 148 L100 200 L110 148 Z" fill="#F4F1EA"/><path d="M86 148 L98 176 L84 200 L70 200 L74 158 Z M114 148 L102 176 L116 200 L130 200 L126 158 Z" fill="${dark}"/>`;
      case "dress": return body + `<g fill="#F4F1EA"><ellipse cx="90" cy="152" rx="13" ry="7"/><ellipse cx="110" cy="152" rx="13" ry="7"/></g>`;
      case "rainbow": return `<clipPath id="zvrb"><path d="M26 200 Q28 152 100 146 Q172 152 174 200 Z"/></clipPath><g clip-path="url(#zvrb)">`
        + RAINBOW.map((h, i) => `<rect x="20" y="${146 + i * 9}" width="160" height="10" fill="${h}"/>`).join("") + `</g>`
        + `<path d="M84 148 Q100 162 116 148" fill="none" stroke="#F4F1EA" stroke-width="4" stroke-linecap="round"/>`;
      default: return body + `<path d="M84 148 Q100 162 116 148" fill="none" stroke="${dark}" stroke-width="4" stroke-linecap="round"/>`;
    }
  }
  function eyes(expr) {
    const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${x + 1.6}" cy="${y - 1.6}" r="${r / 3}" fill="#fff"/>`;
    const shut = x => `<path d="M${x - 6} 96 Q${x} 101 ${x + 6} 96" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
    switch (expr) {
      case "calm": return shut(82) + shut(118);
      case "surprised": return dot(82, 95, 6.5) + dot(118, 95, 6.5);
      case "cheeky": return dot(82, 95, 5) + shut(118);
      case "thinking": return `<circle cx="80" cy="92" r="5" fill="${INK}"/><circle cx="116" cy="92" r="5" fill="${INK}"/>`;
      default: return dot(82, 95, 5) + dot(118, 95, 5);
    }
  }
  function brows(expr, c) {
    const up = expr === "surprised" ? -5 : expr === "thinking" ? -2 : 0;
    const right = expr === "thinking" ? `<path d="M110 ${80 + up - 3} Q118 ${76 + up - 3} 126 ${80 + up - 1}"` : `<path d="M110 ${82 + up} Q118 ${78 + up} 126 ${82 + up}"`;
    return `<g fill="none" stroke="${c}" stroke-width="3.5" stroke-linecap="round"><path d="M74 ${82 + up} Q82 ${78 + up} 90 ${82 + up}"/>${right}/></g>`;
  }
  function mouth(expr) {
    switch (expr) {
      case "bigsmile": return `<path d="M84 110 Q100 132 116 110 Z" fill="#7A2230"/><path d="M87 111 L113 111 L111 115 L89 115 Z" fill="#fff"/>`;
      case "calm": return `<path d="M92 114 Q100 119 108 114" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
      case "surprised": return `<ellipse cx="100" cy="117" rx="6" ry="8" fill="#7A2230"/>`;
      case "cheeky": return `<path d="M86 112 Q100 124 114 112" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><ellipse cx="105" cy="119" rx="5" ry="4" fill="#E46A7A"/>`;
      case "thinking": return `<path d="M90 117 Q100 115 110 113" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
      default: return `<path d="M86 112 Q100 124 114 112" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
    }
  }
  function cheeks(face) {
    if (face === "rosy") return `<g fill="#F07C8A" opacity="0.45"><circle cx="72" cy="108" r="8"/><circle cx="128" cy="108" r="8"/></g>`;
    if (face === "freckles") return `<g fill="#8A4B2E" opacity="0.6">` + [[70, 104], [76, 109], [66, 110], [130, 104], [124, 109], [134, 110]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8"/>`).join("") + `</g>`;
    return "";
  }
  function hat(kind, c) {
    const dark = shade(c, 0.78);
    switch (kind) {
      case "cap": return `<path d="M54 76 Q54 36 100 36 Q146 36 146 76 Z" fill="${c}"/><path d="M100 72 Q140 68 172 80 Q140 86 100 78 Z" fill="${dark}"/><circle cx="100" cy="37" r="4" fill="${dark}"/>`;
      case "beanie": return `<path d="M54 80 Q52 34 100 32 Q148 34 146 80 Z" fill="${c}"/><rect x="50" y="70" width="100" height="14" rx="7" fill="${dark}"/><circle cx="100" cy="28" r="9" fill="${dark}"/>`;
      case "topi": return `<path d="M62 66 Q100 30 138 66 L136 74 Q100 64 64 74 Z" fill="${c}"/><g fill="${dark}"><circle cx="82" cy="60" r="2"/><circle cx="100" cy="54" r="2"/><circle cx="118" cy="60" r="2"/><circle cx="91" cy="64" r="2"/><circle cx="109" cy="64" r="2"/></g>`;
      case "headband": return `<path d="M58 72 Q100 40 142 72" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"/>`;
      case "bow": return `<g transform="translate(130 50)"><path d="M0 0 L-18 -12 L-18 12 Z M0 0 L18 -12 L18 12 Z" fill="${c}"/><circle r="5" fill="${dark}"/></g>`;
      case "leafcrown": return `<g fill="#3FA36B">` + [[62, 66, -60], [72, 52, -40], [86, 43, -18], [100, 40, 0], [114, 43, 18], [128, 52, 40], [138, 66, 60]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="11" transform="rotate(${r} ${x} ${y})"/>`).join("") + `</g><circle cx="100" cy="40" r="4" fill="#F4CB45"/>`;
      case "explorerhat": return `<ellipse cx="100" cy="62" rx="64" ry="12" fill="#B8935A"/><path d="M66 62 Q66 28 100 28 Q134 28 134 62 Z" fill="#CDAA6E"/><rect x="66" y="52" width="68" height="8" fill="${c}"/>`;
      case "lionhood": return `<ellipse cx="100" cy="94" rx="56" ry="60" fill="#F2B35C"/><g fill="#D9822B">` + Array.from({ length: 18 }, (_, i) => { const a = Math.PI * (0.7 + i / 17 * 1.6); return `<circle cx="${(100 + Math.cos(a) * 54).toFixed(1)}" cy="${(94 + Math.sin(a) * 58).toFixed(1)}" r="13"/>`; }).join("") + `</g>`
        + `<g fill="#F2B35C"><circle cx="66" cy="44" r="10"/><circle cx="134" cy="44" r="10"/></g><g fill="#D9822B"><circle cx="66" cy="44" r="5"/><circle cx="134" cy="44" r="5"/></g>`;
      case "crown": return `<path d="M68 58 L68 32 L82 46 L100 26 L118 46 L132 32 L132 58 Z" fill="#F4CB45" stroke="#C99A1E" stroke-width="2"/><g fill="${c}"><circle cx="84" cy="52" r="3.5"/><circle cx="100" cy="50" r="4"/><circle cx="116" cy="52" r="3.5"/></g>`;
      default: return "";
    }
  }
  function glasses(kind) {
    const frame = `fill="#ffffff33" stroke="${INK}" stroke-width="3"`;
    switch (kind) {
      case "round": return `<circle cx="82" cy="95" r="12" ${frame}/><circle cx="118" cy="95" r="12" ${frame}/><path d="M94 95h12M70 93 L58 90M130 93 L142 90" stroke="${INK}" stroke-width="3"/>`;
      case "square": return `<rect x="69" y="85" width="26" height="20" rx="4" ${frame}/><rect x="105" y="85" width="26" height="20" rx="4" ${frame}/><path d="M95 94h10M69 92 L58 90M131 92 L142 90" stroke="${INK}" stroke-width="3"/>`;
      case "star": {
        const star = (cx, cy) => `<path d="M${cx} ${cy - 14} L${cx + 4} ${cy - 4} L${cx + 14} ${cy - 4} L${cx + 6} ${cy + 3} L${cx + 9} ${cy + 13} L${cx} ${cy + 7} L${cx - 9} ${cy + 13} L${cx - 6} ${cy + 3} L${cx - 14} ${cy - 4} L${cx - 4} ${cy - 4} Z" fill="#ffffff33" stroke="#E46AA4" stroke-width="3" stroke-linejoin="round"/>`;
        return star(82, 96) + star(118, 96) + `<path d="M94 95h12" stroke="#E46AA4" stroke-width="3"/>`;
      }
      case "goggles": return `<path d="M56 94 Q100 84 144 94" fill="none" stroke="#5A4636" stroke-width="6"/><g fill="#9ED8E8" stroke="#B07A3C" stroke-width="5"><circle cx="82" cy="95" r="13"/><circle cx="118" cy="95" r="13"/></g><path d="M95 95h10" stroke="#B07A3C" stroke-width="5"/><g fill="#fff" opacity="0.8"><circle cx="77" cy="90" r="3"/><circle cx="113" cy="90" r="3"/></g>`;
      default: return "";
    }
  }
  // Rewards worn behind the child (cape, wings) are drawn before the body.
  function behind(kind, c) {
    switch (kind) {
      case "cape": return `<path d="M44 150 Q100 130 156 150 L178 200 L22 200 Z" fill="${shade(c, 0.85)}"/>`;
      case "wings": return `<g fill="#E9D8FF" stroke="#B79CF0" stroke-width="2"><ellipse cx="34" cy="150" rx="26" ry="38" transform="rotate(-25 34 150)"/><ellipse cx="166" cy="150" rx="26" ry="38" transform="rotate(25 166 150)"/></g><g fill="#F4CB45"><circle cx="28" cy="140" r="3"/><circle cx="172" cy="140" r="3"/><circle cx="40" cy="166" r="2"/><circle cx="160" cy="166" r="2"/></g>`;
      default: return "";
    }
  }
  function extra(kind, c, hidden) {
    switch (kind) {
      case "headphones": return `<path d="M50 96 Q50 30 100 30 Q150 30 150 96" fill="none" stroke="#3B3F4A" stroke-width="7"/><rect x="42" y="84" width="16" height="28" rx="7" fill="${c}"/><rect x="142" y="84" width="16" height="28" rx="7" fill="${c}"/>`;
      case "hearingaid": return hidden ? "" : `<path d="M148 86 Q156 92 150 106" fill="none" stroke="#3A78D8" stroke-width="6" stroke-linecap="round"/><circle cx="146" cy="98" r="3" fill="#F4F1EA"/>`;
      case "scarf": return `<path d="M70 146 Q100 162 130 146 L132 158 Q100 174 68 158 Z" fill="${c}"/><rect x="112" y="156" width="14" height="30" rx="4" fill="${shade(c, 0.8)}"/>`;
      case "bowtie": return `<g transform="translate(100 156)"><path d="M0 0 L-14 -8 L-14 8 Z M0 0 L14 -8 L14 8 Z" fill="${c}"/><circle r="3.5" fill="${shade(c, 0.7)}"/></g>`;
      case "badge": return `<g transform="translate(130 176)"><circle r="11" fill="#F4CB45" stroke="#C99A1E" stroke-width="2"/><path d="M0 -7 L2 -2 L7 -2 L3 1 L4.5 6 L0 3 L-4.5 6 L-3 1 L-7 -2 L-2 -2 Z" fill="#fff"/></g>`;
      case "earrings": return hidden ? "" : `<g fill="#F4CB45"><circle cx="56" cy="110" r="3.5"/><circle cx="144" cy="110" r="3.5"/></g>`;
      case "backpack": return `<g fill="${c}"><path d="M60 150 L72 148 L80 200 L66 200 Z"/><path d="M140 150 L128 148 L120 200 L134 200 Z"/></g><g fill="#F4CB45"><circle cx="72" cy="176" r="3"/><circle cx="128" cy="176" r="3"/></g>`;
      case "cape": return `<path d="M100 151 l3.5 7 l7.5 0.5 l-6 4.5 l2 7.5 l-7 -4 l-7 4 l2 -7.5 l-6 -4.5 l7.5 -0.5 Z" fill="#F4CB45" stroke="#C99A1E" stroke-width="1.5"/>`;
      default: return "";
    }
  }

  // The avatar as an SVG string, built only from this file's shapes and the
  // colours of the chosen options. Head and shoulders, facing forward.
  function svg(look, size = 120) {
    const L = normalize(look);
    const skin = colour("skin", L.skin), skinDark = shade(skin, 0.86);
    const hairC = colour("hairColour", L.hairColour), topC = colour("topColour", L.topColour), hatC = colour("hatColour", L.hatColour);
    const hijab = L.headwear === "hijab";
    const parts = [`<circle cx="100" cy="100" r="100" fill="${colour("bg", L.bg)}"/>`];
    if (L.bg === "space") parts.push(`<g fill="#FFFFFF">` + [[30, 40, 2], [160, 30, 2.5], [176, 90, 1.5], [24, 110, 1.8], [60, 20, 1.4], [140, 62, 1.2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("") + `</g>`);
    parts.push(behind(L.extra, hatC));
    if (!hijab) parts.push(hairBack(L.hair, hairC));
    parts.push(`<rect x="88" y="124" width="24" height="30" rx="8" fill="${skinDark}"/>`);
    parts.push(clothes(L.top, topC));
    if (hijab) parts.push(`<path d="M46 100 Q44 32 100 30 Q156 32 154 100 L160 166 Q100 186 40 166 Z" fill="${hatC}"/>`);
    else parts.push(`<g fill="${skin}"><circle cx="56" cy="97" r="9"/><circle cx="144" cy="97" r="9"/></g>`);
    if (L.headwear === "lionhood") parts.push(hat("lionhood", hatC));
    parts.push(`<ellipse cx="100" cy="92" rx="44" ry="48" fill="${skin}"/>`);
    parts.push(cheeks(L.face), eyes(L.expression), `<path d="M97 101 Q100 105 103 101" fill="none" stroke="${skinDark}" stroke-width="2.5" stroke-linecap="round"/>`, mouth(L.expression));
    if (hijab) {
      // The hijab frames the face: everything outside the face opening is cloth.
      parts.push(`<path fill-rule="evenodd" fill="${hatC}" d="M46 100 Q44 32 100 30 Q156 32 154 100 L156 140 Q100 152 44 140 Z M100 52 C126 52 140 70 140 96 C140 122 124 136 100 136 C76 136 60 122 60 96 C60 70 74 52 100 52 Z"/>`);
      parts.push(`<path d="M60 96 C60 70 74 52 100 52 C126 52 140 70 140 96" fill="none" stroke="${shade(hatC, 0.8)}" stroke-width="3"/>`);
      parts.push(brows(L.expression, shade(skin, 0.55)));
    } else {
      parts.push(brows(L.expression, shade(hairC, 0.8)));
      if (!["cap", "beanie"].includes(L.headwear)) parts.push(hairFront(L.hair, hairC));
      else if (L.hair === "long" || L.hair === "braids") parts.push(`<path d="M56 90 Q56 74 62 70 L62 92 Z M144 90 Q144 74 138 70 L138 92 Z" fill="${hairC}"/>`);
      if (L.headwear !== "lionhood") parts.push(hat(L.headwear, hatC));
    }
    parts.push(glasses(L.glasses), extra(L.extra, hatC, hijab));
    const n = Number(size) > 0 ? Math.round(Number(size)) : 120;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${n}" height="${n}" aria-hidden="true" focusable="false">`
      + `<defs><clipPath id="zvc"><circle cx="100" cy="100" r="100"/></clipPath></defs><g clip-path="url(#zvc)">${parts.join("")}</g></svg>`;
  }

  // A short description for screen readers ("curly black hair, teal hoodie, happy").
  function describe(look) {
    const L = normalize(look);
    const lab = (k, id) => (BY_KEY[k].options.find(o => o[0] === id) || [, ""])[1].toLowerCase();
    const bits = [];
    if (L.headwear === "hijab") bits.push(lab("hatColour", L.hatColour) + " hijab");
    else bits.push(lab("hair", L.hair) + " " + lab("hairColour", L.hairColour) + " hair");
    bits.push(L.top === "rainbow" ? "rainbow jumper" : lab("topColour", L.topColour) + " " + lab("top", L.top));
    if (L.headwear !== "none" && L.headwear !== "hijab") bits.push(lab("headwear", L.headwear));
    if (L.glasses !== "none") bits.push(L.glasses === "goggles" ? "inventor goggles" : "glasses");
    if (L.extra !== "none") bits.push(lab("extra", L.extra));
    bits.push(lab("expression", L.expression));
    if (L.companion !== "none") bits.push("with " + COMPANIONS[L.companion].name);
    return bits.join(", ");
  }

  const same = (a, b) => GROUPS.every(g => normalize(a)[g.key] === normalize(b)[g.key]);
  const api = { GROUPS, TABS, DEFAULT, COMPANIONS, REWARDS, rewardOf, locked, unlockedOnly, normalize, random, svg, describe, same, shade, buddyLine, buddySvg };
  root.ZivoraAvatarCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
