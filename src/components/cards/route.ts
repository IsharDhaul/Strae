// The route a card prints: where it starts, where it ends, what is between, how far that is, and
// the barcode that holds it. The starting city is only ever here when the person switched it on,
// because a posted card is public and it says roughly where they live (PRD section 6.6).

import { milesBetween } from '@/lib/cities';

export type RouteCity = { name: string; latitude: number; longitude: number };

export type CardRoute = {
  /** Null for a trip to one city with the starting city off: there is nowhere it came from to print */
  from: RouteCity | null;
  to: RouteCity;
  /** In order, between the two */
  via: RouteCity[];
  /** Null for one city and no start. With the starting city on, it counts the way there and back */
  miles: number | null;
};

/**
 * Off, the card starts at the trip's first city and its miles leave out the way from home and back.
 * On, it starts where they lived then, when this phone knows it. `stops` must not be empty.
 */
export function routeOf(stops: readonly RouteCity[], start: RouteCity | null, showsStartingCity: boolean): CardRoute {
  const to = stops[stops.length - 1];
  if (showsStartingCity && start) {
    const there = [start, ...stops, start];
    return { from: start, to, via: stops.slice(0, -1), miles: milesAlong(there) };
  }
  if (stops.length === 1) return { from: null, to, via: [], miles: null };
  return { from: stops[0], to, via: stops.slice(1, -1), miles: milesAlong(stops) };
}

function milesAlong(cities: readonly RouteCity[]): number {
  let miles = 0;
  for (let index = 1; index < cities.length; index += 1) miles += milesBetween(cities[index - 1], cities[index]);
  return Math.round(miles);
}

/**
 * Three letters for a city, made from its name: TOK, KYO, NYO for New York. It is ours, not an
 * airport's, so no airline or airport is named (PRD section 6.6).
 */
export function cityCode(name: string): string {
  const words = name
    .normalize('NFD')
    .replace(/[^A-Za-z ]/g, '')
    .toUpperCase()
    .split(' ')
    .filter(Boolean);
  if (words.length === 0) return '---';
  const firsts = words.slice(0, 3).map((word) => word[0]);
  // The rest comes from the last word used: New York is N, Y and then O.
  const rest = words[firsts.length - 1].slice(1);
  return (firsts.join('') + rest).padEnd(3, 'X').slice(0, 3);
}

/** What the barcode says, and nothing else: "TOK-KYO-OSA". */
export function routeText({ from, via, to }: CardRoute): string {
  return [from, ...via, to].flatMap((city) => (city ? [cityCode(city.name)] : [])).join('-');
}

// Code 39, the plain barcode any scanner reads. Every character is five bars and four gaps, three of
// them wide. The ten bar patterns repeat down four rows, and the row says which gap is the wide one.
const BARS = ['10001', '01001', '11000', '00101', '10100', '01100', '00011', '10010', '01010', '00110'];
const ROWS: [string, string][] = [
  ['1234567890', '0100'],
  ['ABCDEFGHIJ', '0010'],
  ['KLMNOPQRST', '0001'],
  ['UVWXYZ-. *', '1000'],
];
const WIDE = 3;

/**
 * The widths of the stripes, bar first and then gap, turn about, for a text of capitals, digits,
 * spaces, dots and dashes. Anything else is left out. The stars that start and end it are added here.
 */
export function barcodeOf(text: string): number[] {
  const widths: number[] = [];
  for (const character of `*${text.toUpperCase().replace(/[^A-Z0-9. -]/g, '')}*`) {
    const row = ROWS.find(([characters]) => characters.includes(character));
    if (!row) continue;
    const bars = BARS[row[0].indexOf(character)];
    for (let index = 0; index < 5; index += 1) {
      widths.push(bars[index] === '1' ? WIDE : 1);
      // A narrow gap closes each character.
      widths.push(index < 4 ? (row[1][index] === '1' ? WIDE : 1) : 1);
    }
  }
  // The last gap has nothing after it.
  widths.pop();
  return widths;
}

/** Where each bar goes when the barcode is stretched across `width`. */
export function barsAcross(text: string, width: number): { x: number; width: number }[] {
  const widths = barcodeOf(text);
  const unit = width / widths.reduce((sum, each) => sum + each, 0);
  const bars: { x: number; width: number }[] = [];
  let x = 0;
  widths.forEach((each, index) => {
    // Bars and gaps take turns, and a bar comes first.
    if (index % 2 === 0) bars.push({ x, width: each * unit });
    x += each * unit;
  });
  return bars;
}
