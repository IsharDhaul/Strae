// What the reveal reads from a plan (R38): each journey in order, then one day stop to stop. Only
// facts the plan holds are kept. A way with no line is not travelled, an 18+ stop is left out, and a
// leg that starts or ends at Home is skipped, because Home has no place on a map (PRD rule 20).

import { pointsOf, type Point } from '@/components/map/route-line';
import { clock, distanceText, moneyText, weekdayName } from '@/components/trip/words';
import { counted, joined } from '@/components/trips/words';
import type { Day, JourneyLeg, Plan, TransportMode } from '@/lib/shapes';

export type Journey = {
  id: string;
  mode: TransportMode;
  line: Point[];
  /** A boat across one city: its piers name the ends, not the city */
  isWithinCity: boolean;
  day: Day;
  title: string;
  /** "Frecciarossa 9420" */
  service: string;
  departs: { time: string; name: string };
  arrives: { time: string; name: string };
  /** "3 h 10 min · 336 km" */
  facts: string;
  /** Named places on the way, with how far along the line each is, 0 to 1 */
  passes: { name: string; at: Point; share: number }[];
};

export type WalkedStop = {
  id: string;
  at: Point;
  name: string;
  time: string;
  /** "Stop 2 of 6", counting the stops the reader can't see too */
  count: string;
  /** From the stop before, when that one was shown and the way is known */
  way: Point[] | null;
  /** "15 min on foot" */
  wayText: string | null;
};

export type Walked = { day: Day; stops: WalkedStop[] };

/** The day after you arrive with somewhere to go between, or else the first day with a stop. */
export function walkedDay(plan: Plan): Plan['days'][number] | null {
  const arrives = plan.journey.map(({ day }) => day).sort().at(-1);
  const days = plan.days.filter(({ stops }) => stops.some(({ place }) => place));
  return (
    days.find(({ day, stops }) => (!arrives || day > arrives) && stops.filter(({ place }) => place).length > 1) ??
    days[0] ??
    null
  );
}

export function journeysOf(plan: Plan): Journey[] {
  return plan.journey.flatMap((leg) => journeyOf(leg) ?? []);
}

function journeyOf(leg: JourneyLeg): Journey | null {
  if (!leg.routeLine || leg.from.kind === 'home' || leg.to.kind === 'home') return null;
  const line = thinned(pointsOf(leg.routeLine));
  if (line.length < 2) return null;

  const isWithinCity = leg.from.city.id === leg.to.city.id;
  const from = leg.fromStop ?? leg.from.city.name;
  const to = leg.toStop ?? leg.to.city.name;

  const facts = isWithinCity
    ? joined(leg.stopCount === null ? null : counted(leg.stopCount, 'stop'), leg.fare && `about ${moneyText(leg.fare)}`)
    : joined(
        durationText(leg.departsAt, leg.arrivesAt),
        // A long way is read in whole kilometres.
        leg.distanceMeters === null
          ? null
          : leg.distanceMeters < 10_000
            ? distanceText(leg.distanceMeters)
            : `${Math.round(leg.distanceMeters / 1000)} km`,
      );

  return {
    id: leg.id,
    mode: leg.mode,
    line,
    isWithinCity,
    day: leg.day,
    title: leg.title ?? (isWithinCity ? `${MODE_WORDS[leg.mode]} to ${to}` : `${leg.from.city.name} to ${leg.to.city.name}`),
    service: leg.serviceName ?? MODE_WORDS[leg.mode],
    departs: { time: clock(leg.departsAt), name: from },
    arrives: { time: clock(leg.arrivesAt), name: to },
    facts,
    passes: (leg.passes ?? [])
      .map(({ name, latitude, longitude }) => {
        const at: Point = [longitude, latitude];
        return { name, at, share: shareNearest(line, at) };
      })
      .sort((a, b) => a.share - b.share),
  };
}

export function walkedOf(plan: Plan): Walked | null {
  const day = walkedDay(plan);
  if (!day) return null;
  const shown = day.stops.flatMap((stop, index) => (stop.place ? [{ stop, place: stop.place, index }] : []));
  if (shown.length === 0) return null;

  return {
    day: day.day,
    stops: shown.map(({ stop, place, index }, i) => {
      // The way here is only known when the stop before it is the one just shown.
      const way = shown[i - 1]?.index === index - 1 ? stop.travel : null;
      return {
        id: stop.id,
        at: [place.longitude, place.latitude],
        name: place.name,
        time: clock(stop.startsAt),
        count: `Stop ${index + 1} of ${day.stops.length}`,
        way: way?.routeLine ? thinned(pointsOf(way.routeLine)) : null,
        wayText: way ? `${way.minutes} min ${MODE_PHRASES[way.mode]}` : null,
      };
    }),
  };
}

/** "Saturday" */
export const dayName = weekdayName;

const MODE_WORDS: Record<TransportMode, string> = {
  walk: 'Walk',
  transit: 'Transit',
  train: 'Train',
  bus: 'Bus',
  car: 'Drive',
  boat: 'Boat',
  plane: 'Flight',
};

const MODE_PHRASES: Record<TransportMode, string> = {
  walk: 'on foot',
  transit: 'by transit',
  train: 'by train',
  bus: 'by bus',
  car: 'by car',
  boat: 'by boat',
  plane: 'by plane',
};

function durationText(departsAt: string, arrivesAt: string): string {
  const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  // Arriving before leaving means after midnight.
  const total = (minutesOf(arrivesAt) - minutesOf(departsAt) + 24 * 60) % (24 * 60);
  const hours = Math.floor(total / 60);
  return hours > 0 ? `${hours} h ${total % 60} min` : `${total} min`;
}

// ---------- Lines ----------

const EARTH = 6_371_000;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

export function metersBetween([ax, ay]: Point, [bx, by]: Point): number {
  const x = rad(bx - ax) * Math.cos(rad((ay + by) / 2));
  return Math.hypot(x, rad(by - ay)) * EARTH;
}

export const metersAlong = (line: Point[]) =>
  line.slice(1).reduce((sum, point, i) => sum + metersBetween(line[i], point), 0);

/** The compass direction from one point to another, in degrees. */
export function headingTo([ax, ay]: Point, [bx, by]: Point): number {
  const x = rad(bx - ax) * Math.cos(rad((ay + by) / 2));
  return ((Math.atan2(x, rad(by - ay)) * 180) / Math.PI + 360) % 360;
}

/** The part of a line already travelled, `share` of the way along it by length. */
export function travelled(line: Point[], share: number): Point[] {
  if (share >= 1) return line;
  const lengths = line.slice(1).map((point, i) => metersBetween(line[i], point));
  let left = Math.max(0, share) * lengths.reduce((sum, length) => sum + length, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i]) {
      const part = lengths[i] === 0 ? 0 : left / lengths[i];
      const [ax, ay] = line[i];
      const [bx, by] = line[i + 1];
      return [...line.slice(0, i + 1), [ax + (bx - ax) * part, ay + (by - ay) * part]];
    }
    left -= lengths[i];
  }
  return line;
}

/** How far along a line its nearest corner to a point is, 0 to 1. */
function shareNearest(line: Point[], point: Point): number {
  let nearest = 0;
  for (let i = 1; i < line.length; i++) {
    if (metersBetween(line[i], point) < metersBetween(line[nearest], point)) nearest = i;
  }
  const whole = metersAlong(line);
  return whole === 0 ? 0 : metersAlong(line.slice(0, nearest + 1)) / whole;
}

/** How far a line strays from the straight way between its ends, in metres. */
export function strayOf(line: Point[]): number {
  const [first, last] = [line[0], line[line.length - 1]];
  const whole = metersBetween(first, last);
  if (whole === 0) return Math.max(0, ...line.map((point) => metersBetween(first, point)));
  const straight = rad(headingTo(first, last));
  return Math.max(
    0,
    ...line.map((point) => Math.abs(Math.sin(rad(headingTo(first, point)) - straight)) * metersBetween(first, point)),
  );
}

/** A real rail line has thousands of corners. The map is sent the line again every frame, so it gets fewer. */
const MOST_CORNERS = 240;

function thinned(line: Point[]): Point[] {
  if (line.length <= MOST_CORNERS) return line;
  const step = (line.length - 1) / (MOST_CORNERS - 1);
  return Array.from({ length: MOST_CORNERS }, (_, i) => line[Math.round(i * step)]);
}
