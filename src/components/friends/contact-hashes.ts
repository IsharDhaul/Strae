// Turns the phone numbers in someone's contacts into what `findFriendsFromContacts` takes: the
// SHA-256, in lowercase hex, of each number with its country code, such as +12025550104. It runs on
// the phone, so no number ever leaves it, and nothing here keeps one (R36).
//
// SHA-256 is written out here because the app has no package for it: expo-crypto is native code, and
// adding it would mean a new build for every phone. The tests check it against Node's own.

/** Strae only confirms US numbers for now, so a number written without a country is read as one. */
const HOME_COUNTRY = '1';

/**
 * "+12025550104" from "(202) 555-0104". Null for anything that can't be a whole number, such as a
 * short code, because a wrong guess would only waste one of the day's lookups.
 */
export function withCountryCode(written: string): string | null {
  const text = written.trim();
  // An extension is not part of the number.
  const number = text.split(/[;,x]|ext/i)[0];
  const digits = number.replace(/\D/g, '');
  if (number.startsWith('+')) return isWhole(digits) ? `+${digits}` : null;
  // How the US dials abroad.
  if (digits.startsWith('011')) return isWhole(digits.slice(3)) ? `+${digits.slice(3)}` : null;
  if (digits.length === 10 && /^[2-9]/.test(digits)) return `+${HOME_COUNTRY}${digits}`;
  if (digits.length === 11 && digits.startsWith(HOME_COUNTRY) && /^[2-9]/.test(digits.slice(1))) return `+${digits}`;
  return null;
}

/** The longest and shortest a number with its country code can be. */
const isWhole = (digits: string) => digits.length >= 8 && digits.length <= 15 && !digits.startsWith('0');

/** One hash for each different number, in the order they were first seen. */
export function hashNumbers(written: string[]): string[] {
  const numbers = new Set<string>();
  for (const each of written) {
    const number = withCountryCode(each);
    if (number !== null) numbers.add(number);
  }
  return [...numbers].map(sha256Hex);
}

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
  0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8,
  0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
  0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
  0xc67178f2,
];

const turn = (value: number, by: number) => (value >>> by) | (value << (32 - by));

/** The SHA-256 of a text, in lowercase hex. Only for plain letters and digits, which is all a number has. */
export function sha256Hex(text: string): string {
  const bytes: number[] = [];
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    if (code > 0x7f) throw new Error('sha256Hex only takes plain letters and digits');
    bytes.push(code);
  }
  const bitLength = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  // The length goes last, as 64 bits. A phone number never needs the upper half.
  bytes.push(0, 0, 0, 0, (bitLength >>> 24) & 0xff, (bitLength >>> 16) & 0xff, (bitLength >>> 8) & 0xff, bitLength & 0xff);

  const hash = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const words = new Array<number>(64);
  for (let start = 0; start < bytes.length; start += 64) {
    for (let at = 0; at < 16; at += 1) {
      const from = start + at * 4;
      words[at] = ((bytes[from] << 24) | (bytes[from + 1] << 16) | (bytes[from + 2] << 8) | bytes[from + 3]) >>> 0;
    }
    for (let at = 16; at < 64; at += 1) {
      const [early, late] = [words[at - 15], words[at - 2]];
      const first = turn(early, 7) ^ turn(early, 18) ^ (early >>> 3);
      const second = turn(late, 17) ^ turn(late, 19) ^ (late >>> 10);
      words[at] = (words[at - 16] + first + words[at - 7] + second) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let at = 0; at < 64; at += 1) {
      const mixE = turn(e, 6) ^ turn(e, 11) ^ turn(e, 25);
      const choose = (e & f) ^ (~e & g);
      const one = (h + mixE + choose + K[at] + words[at]) >>> 0;
      const mixA = turn(a, 2) ^ turn(a, 13) ^ turn(a, 22);
      const most = (a & b) ^ (a & c) ^ (b & c);
      const two = (mixA + most) >>> 0;
      [h, g, f, e, d, c, b, a] = [g, f, e, (d + one) >>> 0, c, b, a, (one + two) >>> 0];
    }
    [a, b, c, d, e, f, g, h].forEach((value, at) => {
      hash[at] = (hash[at] + value) >>> 0;
    });
  }
  return hash.map((value) => value.toString(16).padStart(8, '0')).join('');
}
