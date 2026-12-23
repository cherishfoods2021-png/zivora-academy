// Photos of a child's project work (migration 036): pure checks, no network.
// Only JPEG is taken (the page turns any photo into a smaller JPEG first),
// and every metadata block (EXIF with camera, time and GPS place, XMP,
// comments) is removed before the file is stored, so a photo never carries
// where or when it was taken.
export const PHOTO_BUCKET = "learner-project-photos";
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;   // 2 MB after the page shrinks it
export const MAX_PHOTOS_PER_PROJECT = 6;

export function isJpeg(buf) {
  return Buffer.isBuffer(buf) && buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

// Removes APP1 to APP15 (EXIF, XMP, ICC and maker data) and COM segments from
// a JPEG; keeps APP0 (JFIF) and the image itself. Returns null if the file
// isn't a well-formed JPEG.
export function stripJpegMetadata(buf) {
  if (!isJpeg(buf)) return null;
  const out = [buf.subarray(0, 2)];
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    if (marker === 0xd9) { out.push(buf.subarray(i, i + 2)); return Buffer.concat(out); }
    if (marker === 0xda) { out.push(buf.subarray(i)); return Buffer.concat(out); }   // start of scan: the rest is image data
    if (marker >= 0xd0 && marker <= 0xd7 || marker === 0x01) { out.push(buf.subarray(i, i + 2)); i += 2; continue; }
    if (i + 4 > buf.length) return null;
    const len = buf.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > buf.length) return null;
    const drop = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!drop) out.push(buf.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  return null;
}

export function checkPhoto(buf) {
  if (!Buffer.isBuffer(buf) || !buf.length) return { error: "Choose a photo." };
  if (buf.length > MAX_PHOTO_BYTES) return { error: "That photo is too big. Please try a smaller one." };
  const clean = stripJpegMetadata(buf);
  if (!clean) return { error: "Only photos can be added (JPEG)." };
  return { file: clean };
}
