// Checks for files a teacher attaches to a library resource (migration 033).
// The type comes from the file's own first bytes, never from its name or the
// browser's say-so, and the name is cleaned before it is stored or sent back.
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const BUCKET = "teaching-resources";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
export const FILE_TYPES = {
  "application/pdf": { ext: ["pdf"], label: "PDF" },
  "image/png": { ext: ["png"], label: "PNG picture" },
  "image/jpeg": { ext: ["jpg", "jpeg"], label: "JPEG picture" },
  "text/plain": { ext: ["txt", "py", "js", "html", "css", "md", "csv"], label: "text" },
  [DOCX]: { ext: ["docx"], label: "Word document" },
  [PPTX]: { ext: ["pptx"], label: "PowerPoint" }
};

const starts = (buf, bytes) => bytes.every((b, i) => buf[i] === b);

// Clean a file name: keep letters, digits, spaces, dot, dash and underscore,
// no folders, at most 120 characters, and never empty.
export function safeFileName(name) {
  let n = String(name ?? "").split(/[\\/]/).pop().normalize("NFKC");
  n = n.replace(/[^\p{L}\p{N} ._-]+/gu, "_").replace(/\s+/g, " ").replace(/^[ .]+/, "").trim();
  if (n.length > 120) {
    const dot = n.lastIndexOf(".");
    const ext = dot > 0 && n.length - dot <= 10 ? n.slice(dot) : "";
    n = n.slice(0, 120 - ext.length) + ext;
  }
  return n || "file";
}

const extOf = n => (n.includes(".") ? n.split(".").pop().toLowerCase() : "");

// What kind of file this is, from its bytes and name. Returns { type, name } or { error }.
export function checkFile(buf, rawName) {
  if (!buf || !buf.length) return { error: "The file is empty." };
  if (buf.length > MAX_FILE_BYTES) return { error: "Files can be at most 10 MB." };
  const name = safeFileName(rawName);
  const ext = extOf(name);
  let type = null;
  if (starts(buf, [0x25, 0x50, 0x44, 0x46, 0x2d])) type = "application/pdf";
  else if (starts(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) type = "image/png";
  else if (starts(buf, [0xff, 0xd8, 0xff])) type = "image/jpeg";
  else if (starts(buf, [0x50, 0x4b, 0x03, 0x04])) {
    // A zip: only Word and PowerPoint files, told apart by their name and inner folder.
    const head = buf.subarray(0, Math.min(buf.length, 65536)).toString("latin1");
    if (ext === "docx" && head.includes("word/")) type = DOCX;
    else if (ext === "pptx" && head.includes("ppt/")) type = PPTX;
  } else if (isText(buf)) type = "text/plain";
  if (!type) return { error: "Zivora takes PDF, PNG, JPEG, Word (.docx), PowerPoint (.pptx) and plain text files." };
  const fixed = FILE_TYPES[type].ext.includes(ext) ? name : `${name.replace(/\.[^.]*$/, "") || "file"}.${FILE_TYPES[type].ext[0]}`;
  return { type, name: safeFileName(fixed) };
}

function isText(buf) {
  if (buf.includes(0)) return false;
  try { new TextDecoder("utf-8", { fatal: true }).decode(buf); return true; } catch { return false; }
}

// A Content-Disposition header that always downloads, with a plain fallback name.
export function downloadHeader(name) {
  const n = safeFileName(name);
  const plain = n.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(n)}`;
}
