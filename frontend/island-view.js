// Zivora Island (character world, phase 3), on the learner page.
//
// One island with a learning zone for each of seven subjects (Math Mountain,
// Story Forest, Science Valley, Code City, Creative Cove, Life Skills
// Village). The child taps a zone, walks there with their buddy, and can
// start learning that subject with Zivora. Nothing is scored, timed or
// ranked, and nothing is saved: the island only opens learning that already
// exists. 3D (island.js) loads only when the island is first opened, on
// devices that can draw 3D; everywhere else the same zones show as a list.
(function () {
  const EMOJI = { maths: "⛰️", story: "🌳", science: "🔬", code: "🏙️", creative: "🎨", life: "🏘️", heritage: "🏰" };
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }

  function mount({ host, getLook, onZone, refreshAchievements, who }) {
    if (!host) return null;
    const stage = el("div", { class: "island-stage", id: "islandStage" });
    const labels = el("div", { class: "island-labels", id: "islandLabels" });
    const list = el("div", { class: "island-list", id: "islandList", hidden: "" });
    const name = el("h3", { id: "islandCardName" }), about = el("p", { id: "islandCardAbout" }), growLine = el("p", { id: "islandCardGrowth" });
    const goBtn = el("button", { type: "button", id: "islandGo", class: "primary" });
    const card = el("div", { class: "island-card", id: "islandCard", hidden: "", "aria-live": "polite" }, [name, about, growLine, goBtn]);
    const hint = el("p", { class: "muted", id: "islandHint", text: "Tap a place to walk there with your buddy." });
    stage.append(labels);
    host.replaceChildren(el("div", { class: "island" }, [el("h2", { text: "🏝️ Zivora Island" }), hint, stage, list, card]));

    let zones = null, world = null, started = false, chosen = null, core = null, growth = [], tags = [], lastAsk = Date.now();
    // How far each zone has grown, from the days of learning in its subject
    // that My home's badges already load (no extra request).
    function takeGrowth(a) {
      if (!core || !a || !a.counts) return;
      growth = core.growthOf(a.counts.subjectDays);
      if (world) world.setGrowth(growth);
      cheerGrowth();
      tags.forEach((t, k) => paintTag(t, k));
      if (!list.hidden) flat();
      if (chosen != null) show(chosen);
    }
    window.addEventListener("zivora:achievements", e => takeGrowth(e.detail));
    // A zone that grew since this device last saw the island gets a cheer.
    const seenKey = "zv-island-seen-" + (who || "me");
    function cheerGrowth() {
      let seen = null;
      try { seen = JSON.parse(localStorage.getItem(seenKey) || "null"); localStorage.setItem(seenKey, JSON.stringify(growth.map(g => g.stage * 100 + g.gems))); } catch (_) { return; }
      if (!Array.isArray(seen)) return;
      const grew = zones.filter((z, i) => growth[i].stage * 100 + growth[i].gems > (Number(seen[i]) || 0));
      if (!grew.length) return;
      hint.textContent = "🎉 " + grew.map(z => z.name).join(" and ") + " grew" + " since your last visit! Tap " + (grew.length > 1 ? "them" : "it") + " to see.";
      hint.className = "ok";
    }
    function show(i) {
      chosen = i;
      if (i == null) { card.hidden = true; return; }
      const z = zones[i];
      name.textContent = EMOJI[z.key] + " " + z.name;
      about.textContent = z.about;
      growLine.textContent = core ? core.growthLine((growth[i] || {}).days || 0) : "";
      goBtn.textContent = "Learn " + z.subjectName + " with Zivora";
      goBtn.dataset.subject = z.subject;
      card.style.setProperty("--zone", z.colour);
      card.hidden = false;
    }
    goBtn.addEventListener("click", () => { if (chosen != null && onZone) onZone(zones[chosen].subject); });
    function paintTag(b, i) {
      const g = growth[i] || { stage: 0, days: 0 };
      b.dataset.growth = core ? core.STAGES[g.stage] : "asleep";
      b.lastChild.textContent = " " + (core ? core.STAGE_EMOJI[g.stage] : "");
      b.title = core ? core.growthLine(g.days) : "";
    }
    function button(z, i, cls) {
      const b = el("button", { type: "button", class: cls, "data-island-zone": z.key }, [el("span", { "aria-hidden": "true", text: EMOJI[z.key] + " " }), document.createTextNode(z.name), el("span", { "aria-hidden": "true" })]);
      paintTag(b, i);
      b.style.setProperty("--zone", z.colour);
      b.addEventListener("click", () => { if (world) world.goTo(i); else show(i); });
      return b;
    }
    function flat() {
      stage.hidden = true; list.hidden = false;
      if (hint.className !== "ok") hint.textContent = "Pick a place to visit.";
      list.replaceChildren(...zones.map((z, i) => { const b = button(z, i, "island-zone"); b.append(el("small", { text: z.about }), el("small", { "data-zone-growth": "", text: core.growthLine((growth[i] || {}).days || 0) })); return b; }));
    }
    async function start() {
      if (started) return; started = true;
      try { core = await import("/island-core.js"); zones = core.ZONES; growth = zones.map(() => ({ days: 0, stage: 0, gems: 0 })); if (window.ZivoraLastAchievements) takeGrowth(window.ZivoraLastAchievements); }
      catch (_) { host.replaceChildren(el("p", { class: "muted", text: "Zivora Island couldn't load. You can still pick a subject in Learn with Zivora." })); return; }
      let m = null;
      try { m = await import("/island.js"); if (!m.supported()) m = null; } catch (_) { m = null; }
      if (!m) return flat();
      tags = zones.map((z, i) => button(z, i, "island-label"));
      labels.replaceChildren(...tags);
      try {
        world = new m.IslandWorld(stage, getLook && getLook(), {
          growth,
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
      // Days learned since My home last loaded grow the zones now.
      if (refreshAchievements && Date.now() - lastAsk > 20000) { lastAsk = Date.now(); Promise.resolve(refreshAchievements()).catch(() => {}); }
    });
    io.observe(host);
    return { get world() { return world; }, show };
  }
  window.ZivoraIsland = { mount };
})();
