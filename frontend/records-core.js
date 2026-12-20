// Pure helpers that turn the dashboard's record lists (kept in browser storage
// as JSON arrays) into rows of the database's record tables, and back.
// No browser or network code here, so it can be tested on its own.
//
// Each record keeps the dashboard's own id as client_ref. Fields the table has
// a column for go in that column; anything else is kept in `extra`, so a
// record comes back from the database exactly as the dashboard saved it.
(function (root) {
  const DATE = /^\d{4}-\d{2}-\d{2}$/;

  // kind: text = any string; date = YYYY-MM-DD; score = number 0..999.99 (stored as text in the dashboard)
  const TABLES = {
    "zivora-assessments": {
      table: "assessment_records",
      fields: [
        ["subject", "subject", "text", ""],   // subject is required in the table; a missing one becomes ""
        ["date", "assessed_on", "date"],
        ["score", "score", "score"],
        ["type", "assessment_type", "text"],
        ["confidence", "confidence", "text"],
        ["topic", "topic", "text"],
        ["notes", "teacher_notes", "text"]
      ]
    },
    "zivora-mastery": {
      table: "mastery_records",
      fields: [
        ["subject", "subject", "text", ""],
        ["skill", "skill", "text", ""],
        ["status", "status", "text"],
        ["evidence", "evidence", "text"],
        ["date", "observed_on", "date"]
      ]
    },
    "zivora-reflections": {
      table: "learner_reflections",
      fields: [
        ["date", "reflected_on", "date"],
        ["learned", "learned", "text"],
        ["challenge", "challenge", "text"],
        ["feeling", "feeling", "text"]
      ]
    }
  };
  const KEYS = Object.keys(TABLES);
  const isRecordKey = key => Object.prototype.hasOwnProperty.call(TABLES, key);

  function fits(kind, value) {
    if (kind === "text") return typeof value === "string";
    if (kind === "date") return typeof value === "string" && DATE.test(value) && !isNaN(Date.parse(value));
    if (kind === "score") {
      if (typeof value !== "string" || value.trim() !== value || value === "") return false;
      const n = Number(value);
      return Number.isFinite(n) && n >= 0 && n <= 999.99 && String(n) === value;
    }
    return false;
  }

  // The dashboard's id becomes client_ref. Numbers (Date.now()) are the usual case.
  function refOf(record) {
    const id = record && record.id;
    if (typeof id === "number" && Number.isSafeInteger(id)) return String(id);
    if (typeof id === "string" && /^[^\s]{1,40}$/.test(id) && !/^\d+$/.test(id)) return "s:" + id;
    return null;
  }
  function idOf(ref) {
    return ref.startsWith("s:") ? ref.slice(2) : Number(ref);
  }

  function parseList(json) {
    if (json == null) return [];
    try { const v = JSON.parse(json); return Array.isArray(v) ? v : null; } catch (e) { return null; }
  }

  // Dashboard record -> table row (without student_id).
  function toRow(key, record) {
    const spec = TABLES[key];
    const row = { client_ref: refOf(record) };
    const extra = {};
    const mapped = new Set(["id", "student"]);
    for (const [field, column, kind, fallback] of spec.fields) {
      mapped.add(field);
      const has = Object.prototype.hasOwnProperty.call(record, field);
      const v = record[field];
      if (has && fits(kind, v)) row[column] = kind === "score" ? Number(v) : v;
      else {
        row[column] = fallback === undefined ? null : fallback;
        if (has) extra[field] = v;
        else if (fallback !== undefined) extra["_no_" + field] = true;
      }
    }
    for (const [field, v] of Object.entries(record)) if (!mapped.has(field)) extra[field] = v;
    row.extra = extra;
    return row;
  }

  // Table row + learner name -> dashboard record, with the fields in the
  // order the dashboard writes them.
  function fromRow(key, row, studentName) {
    const spec = TABLES[key];
    const extra = row.extra || {};
    const out = { id: idOf(row.client_ref), student: studentName };
    for (const [field, column, kind] of spec.fields) {
      if (Object.prototype.hasOwnProperty.call(extra, field)) out[field] = extra[field];
      else if (extra["_no_" + field]) continue;
      else if (row[column] != null) out[field] = kind === "score" ? String(Number(row[column])) : row[column];
    }
    for (const [field, v] of Object.entries(extra)) {
      if (!field.startsWith("_no_") && !(field in out)) out[field] = v;
    }
    return out;
  }

  // Same record, ignoring the order of its fields.
  function canon(v) {
    if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
    if (v && typeof v === "object") return "{" + Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
    return JSON.stringify(v);
  }

  // Newest first, the way the dashboard adds records (unshift with Date.now() ids).
  function sortRecords(list) {
    return list.slice().sort((a, b) => {
      const x = typeof a.id === "number" ? a.id : -Infinity, y = typeof b.id === "number" ? b.id : -Infinity;
      if (x !== y) return y - x;
      return String(a.id).localeCompare(String(b.id));
    });
  }

  // Split one record list into records that can go to the table (known learner,
  // usable id) and the rest, which stay in the family's shared records.
  function split(key, list, studentIds) {
    const stored = [], kept = [], seen = new Set();
    for (const record of list) {
      const ok = record && typeof record === "object" && !Array.isArray(record);
      const ref = ok ? refOf(record) : null;
      const sid = ok ? studentIds[record.student] : undefined;
      const unique = ref && sid && !seen.has(sid + "|" + ref);
      if (unique) { seen.add(sid + "|" + ref); stored.push({ ...toRow(key, record), student_id: sid }); }
      else kept.push(record);
    }
    return { stored, kept };
  }

  // What to change in the table to go from the `before` list to the `after` list.
  function rowChanges(key, beforeJson, afterJson, studentIds) {
    const before = parseList(beforeJson) || [], after = parseList(afterJson);
    if (after === null) return null;   // not a list: leave the table alone
    const a = split(key, before, studentIds), b = split(key, after, studentIds);
    const id = r => r.student_id + "|" + r.client_ref;
    const old = new Map(a.stored.map(r => [id(r), canon(r)]));
    const now = new Set(b.stored.map(id));
    return {
      upserts: b.stored.filter(r => old.get(id(r)) !== canon(r)),
      deletes: a.stored.filter(r => !now.has(id(r))).map(r => ({ student_id: r.student_id, client_ref: r.client_ref })),
      kept: b.kept
    };
  }

  // Build the dashboard's list for one key from table rows plus any records
  // still held in the family's shared records.
  function buildList(key, rows, studentNames, keptJson) {
    const fromTable = rows.filter(r => studentNames[r.student_id] !== undefined && r.client_ref)
      .map(r => fromRow(key, r, studentNames[r.student_id]));
    const kept = parseList(keptJson) || [];
    return sortRecords(fromTable).concat(kept);
  }

  const sameList = (a, b) => canon(parseList(a)) === canon(parseList(b));

  const api = { TABLES, KEYS, isRecordKey, toRow, fromRow, split, rowChanges, buildList, sortRecords, parseList, sameList, canon };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ZivoraRecordsCore = api;
})(typeof window !== "undefined" ? window : globalThis);
