import { test } from "node:test";
import assert from "node:assert/strict";
import { checkFile, safeFileName, downloadHeader, MAX_FILE_BYTES } from "./resources-core.js";

const b = (...x) => Buffer.from(x);
test("file type comes from the bytes, not the name", () => {
  assert.deepEqual(checkFile(Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(10)]), "halves.pdf"), { type: "application/pdf", name: "halves.pdf" });
  assert.equal(checkFile(b(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1), "a.png").type, "image/png");
  assert.equal(checkFile(b(0xff, 0xd8, 0xff, 0xe0), "photo.JPG").name, "photo.JPG");
  assert.equal(checkFile(Buffer.from("%PDF-1.4"), "trick.png").name, "trick.pdf", "the name is fixed to match the bytes");
  assert.equal(checkFile(Buffer.from("print('hi')\n"), "loop.py").type, "text/plain");
  assert.ok(checkFile(b(0x4d, 0x5a, 0x90, 0x00), "virus.exe").error, "programs are refused");
  assert.ok(checkFile(Buffer.from("PK\x03\x04 something.js"), "x.zip").error, "other zip files are refused");
  assert.equal(checkFile(Buffer.from("PK\x03\x04....word/document.xml"), "w.docx").type, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  assert.ok(checkFile(Buffer.alloc(0), "a.txt").error);
  assert.ok(checkFile(Buffer.alloc(MAX_FILE_BYTES + 1, 65), "big.txt").error);
});
test("file names are cleaned", () => {
  assert.equal(safeFileName("../../etc/passwd"), "passwd");
  assert.equal(safeFileName("C:\\Users\\a\\Work sheet<1>.pdf"), "Work sheet_1_.pdf");
  assert.equal(safeFileName(".hidden"), "hidden");
  assert.equal(safeFileName(""), "file");
  assert.equal(safeFileName("x".repeat(300) + ".pdf").length, 120);
  assert.ok(safeFileName("x".repeat(300) + ".pdf").endsWith(".pdf"));
});
test("downloads always save, never open in place", () => {
  assert.equal(downloadHeader('a"b.pdf'), `attachment; filename="a_b.pdf"; filename*=UTF-8''a_b.pdf`);
  assert.match(downloadHeader("ورقہ.pdf"), /^attachment; filename="____\.pdf"; filename\*=UTF-8''/);
});
