// Turns a plan into what the reveal travels: each journey in order, then one day stop to stop (R38).
// Only what the plan holds is shown. A way with no line is not drawn, and an 18+ stop is left out.

import { boundsOf, pointsOf, type Bounds, type Point } from '@/components/map/route-line';
import { clock, distanceText, moneyText, weekdayName } from '@/components/trip/words';
import type { JourneyLeg, Photo, Plan, StartsFrom, TransportMode } from '@/lib/shapes';

export type Fact = [label: string, value: string];

export type RevealPin = { id: string; at: Point; name: string | null; number: number | null };

export type Card =
  | { kind: 'journey'; mode: TransportMode; title: string; detail: string; facts: Fact[] }
  | { kind: 'stop'; title: string; over: string; detail: string; photo: Photo | null };

/** One stretch of line, and the card that shows once the traveller reaches its end. */
export type Hop = { line: Point[] | null; card: Card };

export type Scene = {
  id: string;
  mode: TransportMode;
  bounds: Bounds;
  pins: RevealPin[];
  /** Shown while the map moves in, before anything travels */
  opening: Card;
  hops: Hop[];
};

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

export function scenesOf(plan: Plan): Scene[] {
  const journeys = plan.journey.flatMap((leg) => journeyScene(leg) ?? []);
  const day = dayScene(plan);
  return day ? [...journeys, day] : journeys;
}

const nameOf = (end: StartsFrom) => (end.kind === 'home' ? 'Home' : end.city.name);

function journeyScene(leg: JourneyLeg): Scene | null {
  if (!leg.routeLine) return null;
  const line = pointsOf(leg.routeLine);
  const bounds = boundsOf(line);
  if (!bounds) return null;

  // A boat across one city has two ends with the same name, so its stops tell them apart.
  const isWithinCity = leg.from.kind === 'city' && leg.to.kind === 'city' && leg.from.city.id === leg.to.city.id;
  const from = leg.fromStop ?? nameOf(leg.from);
  const to = leg.toStop ?? nameOf(leg.to);
  const service = leg.serviceName ?? MODE_WORDS[leg.mode];

  const facts: Fact[] = [
    [from, clock(leg.departsAt)],
    [to, clock(leg.arrivesAt)],
  ];
  if (isWithinCity) {
    if (leg.stopCount !== null) facts.push(['Stops', String(leg.stopCount)]);
    if (leg.fare) facts.push(['Fare', `about ${moneyText(leg.fare)}`]);
  } else {
    facts.push(['Journey', durationText(leg.departsAt, leg.arrivesAt)]);
    if (leg.distanceMeters !== null) {
      const { distanceMeters } = leg;
      // A long way is read in whole kilometres.
      facts.push(['Distance', distanceMeters < 10_000 ? distanceText(distanceMeters) : `${Math.round(distanceMeters / 1000)} km`]);
    }
  }

  const card: Card = {
    kind: 'journey',
    mode: leg.mode,
    title: leg.title ?? (isWithinCity ? `${MODE_WORDS[leg.mode]} to ${to}` : `${nameOf(leg.from)} to ${nameOf(leg.to)}`),
    detail: isWithinCity ? `${service}, from ${from}` : `${service}, ${weekdayName(leg.day)} ${clock(leg.departsAt)}`,
    facts,
  };

  return {
    id: leg.id,
    mode: leg.mode,
    bounds,
    pins: [
      { id: `${leg.id}-from`, at: line[0], name: isWithinCity ? from : nameOf(leg.from), number: null },
      ...(leg.passes ?? []).map(({ name, latitude, longitude }): RevealPin => ({
        id: `${leg.id}-${name}`,
        at: [longitude, latitude],
        name,
        number: null,
      })),
      { id: `${leg.id}-to`, at: line[line.length - 1], name: isWithinCity ? to : nameOf(leg.to), number: null },
    ],
    opening: card,
    hops: [{ line, card }],
  };
}

function dayScene(plan: Plan): Scene | null {
  const day = walkedDay(plan);
  if (!day) return null;
  const stops = day.stops.flatMap((stop, index) => (stop.place ? [{ stop, place: stop.place, index }] : []));
  if (stops.length === 0) return null;

  const at = stops.map(({ place }): Point => [place.longitude, place.latitude]);
  const hops = stops.map(({ stop, place, index }, i): Hop => {
    // The way here is only known when the stop before it is the one just shown.
    const before = stops[i - 1]?.index === index - 1 ? stops[i - 1] : undefined;
    const way = before ? stop.travel : null;
    const detail =
      before && way
        ? `${way.minutes} min ${MODE_PHRASES[way.mode]} from ${before.place.name}`
        : `Planned for ${clock(stop.startsAt)}`;
    return {
      line: way?.routeLine ? pointsOf(way.routeLine) : null,
      card: {
        kind: 'stop',
        over: `${weekdayName(day.day)}, stop ${index + 1} of ${day.stops.length}`,
        title: place.name,
        detail,
        photo: place.photo,
      },
    };
  });

  return {
    id: `day-${day.day}`,
    mode: stops[1]?.stop.travel?.mode ?? 'walk',
    // Not null: there is at least one stop.
    bounds: boundsOf(at.concat(hops.flatMap(({ line }) => line ?? []))) as Bounds,
    pins: stops.map(({ stop, index }, i) => ({ id: stop.id, at: at[i], name: null, number: index + 1 })),
    opening: hops[0].card,
    hops,
  };
}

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

/** The part of a line already travelled, `share` of the way along it by length. */
export function travelled(line: Point[], share: number): Point[] {
  if (share >= 1) return line;
  const lengths = line.slice(1).map(([x, y], i) => Math.hypot(x - line[i][0], y - line[i][1]));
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
