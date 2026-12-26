// Takes out everything a photo says besides its picture: where and when it was taken, the camera, and
// any small copies of it that carry the same. It works on the file itself, so nothing is compressed
// again. What stays is the color profile and which way up the photo goes.

export type CleanPhoto = { bytes: Uint8Array<ArrayBuffer>; type: 'image/jpeg' | 'image/png' };

/** Null when it is not a JPEG or PNG, or is broken. */
export function removeHiddenDetails(photo: Uint8Array): CleanPhoto | null {
  try {
    if (startsWith(photo, 0, JPEG)) return { bytes: join(jpegParts(photo)), type: 'image/jpeg' };
    if (startsWith(photo, 0, PNG)) return { bytes: join(pngParts(photo)), type: 'image/png' };
  } catch (error) {
    // Reading past the end of a file that was cut off.
    if (!(error instanceof RangeError)) throw error;
  }
  return null;
}

const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// ---------- JPEG: parts that each start with ff, what kind it is, and how long it is ----------

const START_OF_PICTURE = 0xda;
const END = 0xd9;
const COMMENT = 0xfe;
const EXIF = [0x45, 0x78, 0x69, 0x66, 0, 0];
const COLOR_PROFILE = [...'ICC_PROFILE'].map((letter) => letter.charCodeAt(0));

function jpegParts(photo: Uint8Array): Uint8Array[] {
  const view = viewOf(photo);
  const parts = [photo.subarray(0, 2)];
  let turned = 1;
  let at = 2;
  for (;;) {
    if (view.getUint8(at) !== 0xff) throw new RangeError('not at a part');
    const kind = view.getUint8(at + 1);
    // Extra ff bytes may fill the space before a part.
    if (kind === 0xff) {
      at += 1;
      continue;
    }
    // Phones add more pictures after the end, each with details of its own.
    if (kind === END) break;
    let end = at + 2 + view.getUint16(at + 2);
    if (kind === START_OF_PICTURE) end = endOfPicture(view, end);
    if (end > photo.length) throw new RangeError('cut off');
    const part = photo.subarray(at, end);
    if (kind === 0xe1 && startsWith(part, 4, EXIF)) turned = orientationIn(part.subarray(10));
    // e0 to ef are for apps. Only the color profile and Adobe's color settings change the picture.
    const isForApps = kind >= 0xe0 && kind <= 0xef;
    const isColor = (kind === 0xe2 && startsWith(part, 4, COLOR_PROFILE)) || kind === 0xee;
    if (kind !== COMMENT && (!isForApps || isColor)) parts.push(part);
    at = end;
  }
  if (turned > 1) parts.splice(1, 0, orientationPart(turned));
  return [...parts, Uint8Array.of(0xff, END)];
}

/** Inside the picture, ff is followed by 0 or by a restart mark. Anything else is the next part. */
function endOfPicture(view: DataView, start: number): number {
  let at = start;
  for (;;) {
    if (view.getUint8(at) === 0xff) {
      const next = view.getUint8(at + 1);
      if (next !== 0 && !(next >= 0xd0 && next <= 0xd7)) return at;
    }
    at += 1;
  }
}

/** 1 to 8, where 1 is the right way up. */
function orientationIn(exif: Uint8Array): number {
  try {
    const view = viewOf(exif);
    const isLittleEndian = view.getUint16(0) === 0x4949;
    const list = view.getUint32(4, isLittleEndian);
    for (let i = 0; i < view.getUint16(list, isLittleEndian); i++) {
      const entry = list + 2 + i * 12;
      if (view.getUint16(entry, isLittleEndian) !== 0x0112) continue;
      const value = view.getUint16(entry + 8, isLittleEndian);
      return value >= 1 && value <= 8 ? value : 1;
    }
  } catch (error) {
    // The details are broken, but the picture may still be fine.
    if (!(error instanceof RangeError)) throw error;
  }
  return 1;
}

/** Details that hold one thing: which way up. */
function orientationPart(turned: number): Uint8Array {
  // prettier-ignore
  return Uint8Array.of(
    0xff, 0xe1, 0, 34, ...EXIF,
    0x4d, 0x4d, 0, 42, 0, 0, 0, 8,
    0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, turned, 0, 0, 0, 0, 0, 0,
  );
}

// ---------- PNG: parts that each start with how long they are and four letters ----------

/** The picture and its colors. Everything else is text, dates, or a copy of a JPEG's details. */
const PNG_PICTURE = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'cHRM', 'gAMA', 'iCCP', 'sBIT', 'sRGB', 'cICP']);

function pngParts(photo: Uint8Array): Uint8Array[] {
  const view = viewOf(photo);
  const parts = [photo.subarray(0, PNG.length)];
  let at = PNG.length;
  for (;;) {
    // The length, the letters, and a checksum take 12 bytes.
    const end = at + 12 + view.getUint32(at);
    if (end > photo.length) throw new RangeError('cut off');
    const kind = String.fromCharCode(...photo.subarray(at + 4, at + 8));
    if (PNG_PICTURE.has(kind)) parts.push(photo.subarray(at, end));
    if (kind === 'IEND') return parts;
    at = end;
  }
}

// ---------- Bytes ----------

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function startsWith(bytes: Uint8Array, at: number, expected: number[]): boolean {
  return expected.every((byte, index) => bytes[at + index] === byte);
}

function join(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}
