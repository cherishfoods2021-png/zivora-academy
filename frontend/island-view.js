// Zivora Island (character world, phase 3), on the learner page.
//
// One island with a learning zone for each of six subjects (Math Mountain,
// Story Forest, Science Valley, Code City, Creative Cove, Life Skills
// Village). The child taps a zone, walks there with their buddy, and can
// start learning that subject with Zivora. Nothing is scored, timed or
// ranked, and nothing is saved: the island only opens learning that already
// exists. 3D (island.js) loads only when the island is first opened, on
// devices that can draw 3D; everywhere else the same zones show as a list.
(function () {
  const EMOJI = { maths: "⛰️", story: "🌳", science: "🔬", code: "🏙️", creative: "🎨", life: "🏘️" };
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }

  function mount({ host, getLook, onZone }) {
    if (!host) return null;
    const stage = el("div", { class: "island-stage", id: "islandStage" });
    const labels = el("div", { class: "island-labels", id: "islandLabels" });
    const list = el("div", { class: "island-list", id: "islandList", hidden: "" });
    const name = el("h3", { id: "islandCardName" }), about = el("p", { id: "islandCardAbout" });
    const goBtn = el("button", { type: "button", id: "islandGo", class: "primary" });
    const card = el("div", { class: "island-card", id: "islandCard", hidden: "", "aria-live": "polite" }, [name, about, goBtn]);
    const hint = el("p", { class: "muted", id: "islandHint", text: "Tap a place to walk there with your buddy." });
    stage.append(labels);
    host.replaceChildren(el("div", { class: "island" }, [el("h2", { text: "🏝️ Zivora Island" }), hint, stage, list, card]));

    let zones = null, world = null, started = false, chosen = null;
    function show(i) {
      chosen = i;
      if (i == null) { card.hidden = true; return; }
      const z = zones[i];
      name.textContent = EMOJI[z.key] + " " + z.name;
      about.textContent = z.about;
      goBtn.textContent = "Learn " + z.subjectName + " with Zivora";
      goBtn.dataset.subject = z.subject;
      card.style.setProperty("--zone", z.colour);
      card.hidden = false;
    }
    goBtn.addEventListener("click", () => { if (chosen != null && onZone) onZone(zones[chosen].subject); });
    function button(z, i, cls) {
      const b = el("button", { type: "button", class: cls, "data-island-zone": z.key }, [el("span", { "aria-hidden": "true", text: EMOJI[z.key] + " " }), document.createTextNode(z.name)]);
      b.style.setProperty("--zone", z.colour);
      b.addEventListener("click", () => { if (world) world.goTo(i); else show(i); });
      return b;
    }
    function flat() {
      stage.hidden = true; list.hidden = false;
      hint.textContent = "Pick a place to visit.";
      list.replaceChildren(...zones.map((z, i) => { const b = button(z, i, "island-zone"); b.append(el("small", { text: z.about })); return b; }));
    }
    async function start() {
      if (started) return; started = true;
      try { zones = (await import("/island-core.js")).ZONES; }
      catch (_) { host.replaceChildren(el("p", { class: "muted", text: "Zivora Island couldn't load. You can still pick a subject in Learn with Zivora." })); return; }
      let m = null;
      try { m = await import("/island.js"); if (!m.supported()) m = null; } catch (_) { m = null; }
      if (!m) return flat();
      const tags = zones.map((z, i) => button(z, i, "island-label"));
      labels.replaceChildren(...tags);
      try {
        world = new m.IslandWorld(stage, getLook && getLook(), {
          onArrive: i => show(i),
          onLabels: spots => spots.forEach((s, k) => { tags[k].style.left = (s.x * 100).toFixed(2) + "%"; tags[k].style.top = (s.y * 100).toFixed(2) + "%"; })
        });
        stage.setAttribute("role", "group");
        stage.setAttribute("aria-label", "Zivora Island, with " + zones.map(z => z.name).join(", "));
      } catch (_) { world = null; labels.replaceChildren(); flat(); }
    }
    // Start only when the island is first on screen, so three.js isn't
    // fetched for children who never open it. Each later visit brings their
    // latest avatar and buddy.
    const io = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return;
      if (!started) start();
      else if (world && getLook) world.set(getLook());
    });
    io.observe(host);
    return { get world() { return world; }, show };
  }
  window.ZivoraIsland = { mount };
})();
