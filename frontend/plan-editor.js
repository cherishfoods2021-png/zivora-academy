// Editing AI work before it is used (teacher portal, part two): a form built
// from the same schema the AI wrote to (pathway, lesson plan or report), so the
// teacher changes the words but not the shape. The server cleans what comes
// back to the same schema and keeps the AI's first version beside it.
(function () {
  const LABELS = {
    long_term_outcomes: "Long-term outcomes", balance_check: "Balance", rationale: "Why this plan", changes_from_previous: "Changes from the previous version",
    assessment_evidence: "Evidence of progress", support_and_extension: "Support and extension", starter_question: "Starter",
    links_to_prior_learning: "Links to earlier learning", notes_for_adult: "Notes", facts_observed: "What we saw",
    interpretations: "What it probably means", how_parents_can_help: "How you can help at home", flags_for_attention: "Needs attention",
    unknowns_and_missing_evidence: "Unknown or missing", for_child: "For the child", duration_minutes: "Length in minutes"
  };
  const label = key => LABELS[key] || (key.charAt(0).toUpperCase() + key.slice(1)).replace(/_/g, " ");
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }
  const rows = text => String(Math.min(8, Math.max(2, Math.ceil(String(text || "").length / 80))));

  // Returns { node, read } for one value of the schema.
  function field(schema, value, key) {
    if (schema.type === "string") {
      const t = el("textarea", { class: "field", rows: rows(value), maxlength: "4000", "aria-label": label(key), "data-edit-field": key });
      t.value = value || "";
      return { node: el("label", { style: "display:block;margin:8px 0 0;font-weight:600" }, [document.createTextNode(label(key)), t]), read: () => t.value };
    }
    if (schema.type === "integer") {
      const i = el("input", { class: "field", type: "number", min: "0", max: "1000", "aria-label": label(key), "data-edit-field": key, style: "max-width:140px" });
      i.value = value ?? "";
      return { node: el("label", { style: "display:block;margin:8px 0 0;font-weight:600" }, [document.createTextNode(label(key)), i]), read: () => Number(i.value) };
    }
    if (schema.type === "array" && schema.items?.type === "string") {
      const t = el("textarea", { class: "field", rows: String(Math.min(10, Math.max(3, (value || []).length + 1))), "aria-label": label(key) + " (one per line)", "data-edit-field": key });
      t.value = (value || []).join("\n");
      return { node: el("label", { style: "display:block;margin:8px 0 0;font-weight:600" }, [document.createTextNode(label(key) + " (one per line)"), t]),
        read: () => t.value.split("\n").map(x => x.trim()).filter(Boolean) };
    }
    if (schema.type === "array") {
      const parts = (value || []).map((v, i) => {
        const f = field(schema.items, v, key);
        const box = el("fieldset", { style: "border:1px solid var(--line,#dbe4f1);border-radius:10px;margin:8px 0;padding:8px 10px" },
          [el("legend", { text: `${label(key).replace(/s$/, "")} ${i + 1}${v && v.title ? ": " + v.title : ""}` }), f.node]);
        return { node: box, read: f.read };
      });
      return { node: el("div", {}, [el("strong", { text: label(key) }), ...parts.map(p => p.node)]), read: () => parts.map(p => p.read()) };
    }
    if (schema.type === "object") {
      const parts = Object.entries(schema.properties || {}).map(([k, s]) => [k, field(s, (value || {})[k], k)]);
      return { node: el("div", {}, parts.map(([, p]) => p.node)), read: () => Object.fromEntries(parts.map(([k, p]) => [k, p.read()])) };
    }
    return { node: null, read: () => null };
  }

  // A form to edit `content` against `schema`. save(value) returns a promise.
  function form(schema, content, { save, cancel, title }) {
    const f = field(schema, content || {}, "content");
    const msg = el("p", { class: "msg", role: "status" });
    const ok = el("button", { class: "btn", type: "submit", text: "Save changes", "data-edit-save": "" });
    const no = el("button", { class: "btn ghost", type: "button", text: "Cancel" });
    const node = el("form", { "data-plan-editor": "", style: "margin:8px 0;padding:10px;border:1px dashed #9db7e6;border-radius:10px" }, [
      el("strong", { text: title || "Edit" }),
      el("p", { class: "sub", style: "margin:2px 0", text: "Change the words as you see fit. The AI's first version is kept alongside yours." }),
      f.node, el("div", { class: "formactions" }, [ok, no]), msg
    ]);
    no.addEventListener("click", () => cancel && cancel());
    node.addEventListener("submit", async e => {
      e.preventDefault();
      ok.disabled = true; msg.textContent = "";
      try { await save(f.read()); }
      catch (err) { msg.textContent = err.message || "Could not save. Please try again."; }
      finally { ok.disabled = false; }
    });
    return node;
  }

  window.ZivoraPlanEditor = { form, label };
})();
