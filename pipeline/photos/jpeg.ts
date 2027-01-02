// Takes the hidden details out of a JPEG: who took it, where and with what. Our copy is public and the
// check sends it to Google, so neither may carry a name or a location. The picture itself is untouched.

import { ClipUnavailable } from '../shorts/lib/errors.ts';

const START_OF_PICTURE = 0xda;
const COMMENT = 0xfe;
/** The plain JPEG header, and two that say how to read the colors. */
const KEPT_DETAILS = [0xe0, 0xe2, 0xee];

export function withoutDetails(file: Buffer): Buffer {
  const broken = () => new ClipUnavailable('This photo is not a JPEG we can read');
  if (file.length < 4 || file.readUInt16BE(0) !== 0xffd8) throw broken();
  const kept = [file.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= file.length && file[at] === 0xff) {
    const kind = file[at + 1];
    if (kind === START_OF_PICTURE) return Buffer.concat([...kept, file.subarray(at)]);
    const end = at + 2 + file.readUInt16BE(at + 2);
    if (end > file.length) throw broken();
    const isDetail = kind === COMMENT || (kind >= 0xe0 && kind <= 0xef && !KEPT_DETAILS.includes(kind));
    if (!isDetail) kept.push(file.subarray(at, end));
    at = end;
  }
  throw broken();
}
