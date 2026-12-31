// The reveal's film: a short lead-in to the plan (R38). Seen from straight above with north up, the
// traveller runs each journey and then one day, point to point, and the picture settles on the plan's
// own map. It is quick on purpose: it brings someone to their itinerary, and the plan says the rest.
// The longer film of vehicles is paused (PRD section 6.3, `art/reveal/`).

import { boundsOf, type Bounds, type Point } from '@/components/map/route-line';
import { cameraOver, momentCovered, type Film } from '@/components/reveal/film';
import { journeysOf, metersBetween, walkedOf, type Journey, type Walked } from '@/components/reveal/scenes';
import { emptyFilm, OPENS, planCamera, type Stage } from '@/components/reveal/stage';
import { space } from '@/constants/layout';
import type { Plan, TransportMode } from '@/lib/shapes';

/** At a place before leaving it, and after reaching it: long enough to catch its name. */
const BEAT = 220;
const LANDED = 320;
/** The picture going from one leg's ground to the next, with the traveller. */
const MOVE = 480;
/** How long a journey takes to run. The slow ways cover less ground, so they take less time. */
const RIDE: Record<TransportMode, number> = {
  plane: 900,
  train: 900,
  bus: 900,
  car: 900,
  transit: 760,
  boat: 760,
  walk: 640,
};
/** From one stop to the next: the longest of the day takes the most. */
const HOP = { least: 380, most: 600 } as const;
/** Onto the plan's own picture, and a breath there. */
const SETTLE = 480;
const REST = 120;
/** A long trip is run more briskly, down to this share of its times, so the film stays near this long. */
const MOST_MS = 8000;
const BRISKEST = 0.5;
/** Room for the place's name at the top and the map's credits at the foot. */
const NAME_ROOM = 148;
const CREDITS_ROOM = 72;

export function leadInFilm(plan: Plan, stage: Stage): Film | null {
  const journeys = journeysOf(plan);
  const walked = walkedOf(plan);
  if (journeys.length === 0 && !walked) return null;
  const film = filmAt(journeys, walked, stage, 1);
  // Every journey and every stop is still run. Only how long each takes changes.
  return film.ms <= MOST_MS ? film : filmAt(journeys, walked, stage, Math.max(BRISKEST, MOST_MS / film.ms));
}

function filmAt(journeys: Journey[], walked: Walked | null, stage: Stage, pace: number): Film {
  const film = emptyFilm();
  const padding = { top: stage.top + NAME_ROOM, bottom: stage.bottom + CREDITS_ROOM, side: space.s40 };
  const ms = (whole: number) => Math.round(whole * pace);
  // Things start as the first picture comes up out of black.
  let t = OPENS.hold + OPENS.out / 2;
  let last: Point | null = null;
  const names: string[] = [];

  /** The picture goes to this ground, and the traveller goes with it to where the next stretch starts. */
  const goTo = (ground: Point[], start: Point) => {
    // Not null: there is at least one point.
    const camera = cameraOver(boundsOf(ground) as Bounds, padding, stage);
    if (!last) film.moves.push({ at: 0, ms: 0, to: camera, curve: 'cut' });
    else {
      film.moves.push({ at: t, ms: ms(MOVE), to: camera, curve: 'ease' });
      if (metersBetween(last, start) > 1) {
        film.strokes.push({ id: `change-${t}`, line: [last, start], from: t, to: t + ms(MOVE), isUnseen: true });
      }
      t += ms(MOVE);
    }
    last = start;
  };

  /** Names the place the traveller is at. A place just named is not named again. */
  const name = (id: string, time: string, title: string) => {
    if (names.at(-1) === title) return false;
    const before = film.words.at(-1);
    if (before) before.to = t;
    film.words.push({ id, from: t, to: t, over: time, title, spoken: '' });
    names.push(title);
    return true;
  };

  for (const journey of journeys) {
    const { line } = journey;
    const [from, to] = [line[0], line[line.length - 1]];
    goTo(line, from);
    film.faint.push({ line, isDashed: journey.mode === 'boat' });
    film.dots.push({ id: `${journey.id}-from`, at: from, from: t });
    // Leaving a place it has only just reached and named, it doesn't wait again.
    const leaves = t + (name(`${journey.id}-from`, journey.departs.time, journey.departs.name) ? ms(BEAT) : 0);
    const ride = ms(RIDE[journey.mode]);
    const arrives = leaves + ride;
    film.strokes.push({ id: journey.id, line, from: leaves, to: arrives });
    for (const pass of journey.passes) {
      film.dots.push({ id: `${journey.id}-${pass.name}`, at: pass.at, from: leaves + momentCovered(pass.share) * ride });
    }
    film.dots.push({ id: `${journey.id}-to`, at: to, from: arrives });
    t = arrives;
    name(`${journey.id}-to`, journey.arrives.time, journey.arrives.name);
    t += ms(LANDED);
    last = to;
  }

  if (walked) {
    const { stops } = walked;
    const places = stops.map(({ at }) => at);
    const hops = stops.slice(1).map((stop, i) => metersBetween(stops[i].at, stop.at));
    const longest = Math.max(1, ...hops);
    goTo(places.concat(stops.flatMap(({ way }) => way ?? [])), places[0]);
    for (const { way } of stops) if (way) film.faint.push({ line: way, isDashed: false });

    stops.forEach((stop, i) => {
      if (i > 0) {
        const hop = ms(HOP.least + (HOP.most - HOP.least) * (hops[i - 1] / longest));
        // With no way known, the traveller still goes there, and no line is drawn.
        film.strokes.push({ id: stop.id, line: stop.way ?? [stops[i - 1].at, stop.at], from: t, to: t + hop, isUnseen: !stop.way });
        t += hop;
        film.ticks.push(t);
      }
      film.dots.push({ id: stop.id, at: stop.at, from: t });
      name(stop.id, stop.time, stop.name);
      t += ms(i === 0 ? BEAT : LANDED);
    });

    film.moves.push({ at: t, ms: SETTLE, to: planCamera(places, stage), curve: 'ease' });
    t += SETTLE + REST;
  }

  const final = film.words.at(-1);
  if (final) final.to = t;
  // VoiceOver can't keep up with a name every second, so it is told the whole way once, at the start.
  if (film.words[0]) film.words[0].spoken = `Your trip, place to place: ${names.join(', ')}.`;
  film.ms = t;
  return film;
}
