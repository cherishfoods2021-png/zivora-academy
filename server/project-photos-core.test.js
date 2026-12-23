import test from "node:test";
import assert from "node:assert/strict";
import { isJpeg, stripJpegMetadata, checkPhoto, MAX_PHOTO_BYTES } from "./project-photos-core.js";

const seg = (marker, body) => { const b = Buffer.alloc(4 + body.length); b[0] = 0xff; b[1] = marker; b.writeUInt16BE(body.length + 2, 2); Buffer.from(body).copy(b, 4); return b; };
const jpeg = (...segs) => Buffer.concat([Buffer.from([0xff, 0xd8]), ...segs, Buffer.from([0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0xff, 0xd9])]);

test("EXIF (with a GPS place), XMP and comments are removed; JFIF and the image stay", () => {
  const exif = seg(0xe1, "Exif\0\0GPS 31.52N 74.35E");
  const xmp = seg(0xe1, "http://ns.adobe.com/xap/1.0/ secret");
  const com = seg(0xfe, "taken at home");
  const jfif = seg(0xe0, "JFIF\0");
  const dqt = seg(0xdb, "quant");
  const clean = stripJpegMetadata(jpeg(jfif, exif, xmp, com, dqt));
  assert.ok(clean);
  const text = clean.toString("latin1");
  assert.ok(!text.includes("GPS") && !text.includes("secret") && !text.includes("taken at home"));
  assert.ok(text.includes("JFIF") && text.includes("quant"));
  assert.ok(isJpeg(clean));
});

test("only JPEG photos are taken, within the size limit", () => {
  assert.equal(checkPhoto(Buffer.from("<svg onload=alert(1)>")).error, "Only photos can be added (JPEG).");
  assert.equal(checkPhoto(Buffer.from([0x89, 0x50, 0x4e, 0x47])).error, "Only photos can be added (JPEG).");
  assert.ok(checkPhoto(Buffer.alloc(MAX_PHOTO_BYTES + 1, 0xff)).error.includes("too big"));
  assert.equal(checkPhoto(null).error, "Choose a photo.");
  assert.ok(checkPhoto(jpeg(seg(0xe0, "JFIF\0"))).file);
});

test("a broken JPEG is refused", () => {
  assert.equal(stripJpegMetadata(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff])), null);
  assert.equal(stripJpegMetadata(Buffer.from([0xff, 0xd8, 0x00, 0x00])), null);
});
