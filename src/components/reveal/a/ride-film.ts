// Version A, "The ride". The camera leans back and travels with the traveller, the way you see the
// ground from a window seat at night. You never see the whole route at once: you ride it. Each means
// of transport has its own height and pace, and near the ground the camera faces the way it is going.
// It ends by rising to the plan's own picture.

import { easedMoment, metersPerPoint, zoomFor, type Camera, type Film } from '@/components/reveal/film';
import {
  dayName,
  headingTo,
  journeysOf,
  metersAlong,
  metersBetween,
  strayOf,
  walkedOf,
  type Journey,
  type Walked,
} from '@/components/reveal/scenes';
import { dipTo, emptyFilm, planCamera, type Stage } from '@/components/reveal/stage';
import { joined } from '@/components/trips/words';
import type { Plan, TransportMode } from '@/lib/shapes';

/** At a place before leaving it, and after reaching it. */
const HOLD = 1900;
const ARRIVED = 2400;
const AT_STOP = 2200;
/** From the end of one journey to the start of the next, when they are close. */
const GLIDE = 2400;
/** Up from the street to the plan's picture, and a breath there. */
const RISE = 2600;
const REST = 500;

type Pace = { lean: number; ms: number; nearest: number };
const FAST: Pace = { lean: 44, ms: 7500, nearest: 20_000 };
/** How far the camera leans, how long the ride lasts, and the least ground across the screen, in metres. */
const PACE: Record<TransportMode, Pace> = {
  plane: { ...FAST, lean: 40 },
  train: FAST,
  bus: FAST,
  car: FAST,
  transit: { lean: 52, ms: 5000, nearest: 1500 },
  boat: { lean: 54, ms: 5600, nearest: 1200 },
  walk: { lean: 58, ms: 3400, nearest: 260 },
};
const WALK_WIDEST = 800;
/** With more ground than this across the screen, in metres, north stays up. */
const NORTH_UP_OVER = 15_000;

export function rideFilm(plan: Plan, stage: Stage): Film | null {
  const journeys = journeysOf(plan);
  const walked = walkedOf(plan);
  if (journeys.length === 0 && !walked) return null;

  const film = emptyFilm();
  // The traveller rides low on the screen, with the way ahead above.
  const padding = { top: stage.height * 0.4, bottom: 0, side: 0 };
  let t = 0;
  let scene = 0;
  let last: Camera | null = null;

  const goTo = (camera: Camera, isNewDay: boolean) => {
    if (!last) film.moves.push({ at: 0, ms: 0, to: camera, curve: 'cut' });
    else if (!isNewDay && metersBetween(last.center, camera.center) < metersPerPoint(camera) * stage.width * 6) {
      film.moves.push({ at: t, ms: GLIDE, to: camera, curve: 'ease' });
      // The traveller changes with the camera, from where one journey ended to where the next starts.
      const change = [last.center, camera.center];
      film.strokes.push({ id: `change-${t}`, scene, line: change, from: t, to: t + GLIDE, curve: 'ease', isUnseen: true });
      t += GLIDE;
    } else {
      t = dipTo(film, t, camera);
      scene += 1;
    }
    last = camera;
  };

  const ride = (journey: Journey) => {
    const { line, mode } = journey;
    const [from, to] = [line[0], line[line.length - 1]];
    const pace = PACE[mode];
    // Close enough to read the ground, and wide enough that a bend never leaves the picture.
    const across = Math.max(Math.min(metersAlong(line) / 6, 300_000), pace.nearest, strayOf(line) * 3);
    const way = headingTo(from, to);
    // From high up a country has to be the right way up to be known, so north stays at the top and
    // the traveller is placed with the way ahead in the picture. Lower down, the camera faces the way.
    const isHigh = across > NORTH_UP_OVER;
    const isSouthbound = way > 90 && way < 270;
    const camera: Camera = {
      center: from,
      zoom: zoomFor(across, stage.width, from[1]),
      pitch: pace.lean,
      heading: isHigh ? 0 : way,
      padding: isHigh && isSouthbound ? { top: 0, bottom: stage.height * 0.3, side: 0 } : padding,
    };
    // Coming south the traveller is near the top with its line behind it, so the words go below.
    const isLow = isHigh && isSouthbound;
    goTo(camera, false);

    const leaves = t + HOLD;
    const arrives = leaves + pace.ms;
    film.dots.push({ id: `${journey.id}-from`, scene, at: from, from: t });
    film.words.push({
      id: `${journey.id}-leaves`,
      from: t + 300,
      to: leaves + 1100,
      over: `${dayName(journey.day)} ${journey.departs.time}`,
      title: journey.isWithinCity ? journey.title : journey.departs.name,
      under: journey.isWithinCity ? `${journey.service}, from ${journey.departs.name}` : `${journey.service} to ${journey.arrives.name}`,
      isLow,
      rows: [],
      spoken: `${journey.title}. ${journey.service}, ${dayName(journey.day)} at ${journey.departs.time}, from ${journey.departs.name}.`,
    });
    // The line and the camera pull away and slow down together, so the traveller stays in the picture.
    const there = { ...camera, center: to };
    film.moves.push({ at: leaves, ms: pace.ms, to: there, curve: 'ease' });
    film.strokes.push({ id: journey.id, scene, line, from: leaves, to: arrives, curve: 'ease' });
    for (const pass of journey.passes) {
      // The ride is eased, so a place a third of the way along is not passed a third of the way through.
      const at = leaves + easedMoment(pass.share) * pace.ms;
      if (at < leaves + 1400 || at > arrives - 1500) continue;
      film.words.push({
        id: `${journey.id}-${pass.name}`,
        from: at - 300,
        to: at + 1500,
        over: null,
        title: pass.name,
        isPassing: true,
        isLow,
        under: null,
        rows: [],
        spoken: pass.name,
      });
    }
    film.dots.push({ id: `${journey.id}-to`, scene, at: to, from: arrives });
    film.words.push({
      id: `${journey.id}-arrives`,
      from: arrives,
      to: arrives + ARRIVED,
      over: journey.arrives.time,
      title: journey.arrives.name,
      under: journey.facts || null,
      isLow,
      rows: [],
      spoken: `${journey.arrives.name} at ${journey.arrives.time}. ${journey.facts}`,
    });
    t = arrives + ARRIVED;
    last = there;
  };

  const walk = ({ day, stops }: Walked) => {
    const hops = stops.slice(1).map((stop, i) => metersBetween(stops[i].at, stop.at));
    const across = Math.min(Math.max(Math.max(0, ...hops) * 1.1, PACE.walk.nearest), WALK_WIDEST);
    // Each stretch is walked facing where it goes.
    const facing = (i: number) => (stops[i + 1] ? headingTo(stops[i].at, stops[i + 1].at) : null);
    let camera: Camera = {
      center: stops[0].at,
      zoom: zoomFor(across, stage.width, stops[0].at[1]),
      pitch: PACE.walk.lean,
      heading: facing(0) ?? 0,
      padding,
    };
    // Another day is another picture.
    goTo(camera, true);
    film.raised = { from: t, to: t };

    // A long day is walked more briskly, so the reveal doesn't outstay its welcome.
    const brisk = stops.length > 3 ? 0.7 : 1;
    const atStop = AT_STOP * brisk;
    stops.forEach((stop, i) => {
      if (i > 0) {
        const ms = Math.min(4200, Math.max(2600, PACE.walk.ms * (hops[i - 1] / 600))) * brisk;
        camera = { ...camera, center: stop.at };
        film.moves.push({ at: t, ms, to: camera, curve: 'ease' });
        // With no way known, the traveller still goes there, and no line is drawn.
        const line = stop.way ?? [stops[i - 1].at, stop.at];
        film.strokes.push({ id: stop.id, scene, line, from: t, to: t + ms, curve: 'ease', isUnseen: !stop.way });
        t += ms;
        film.ticks.push(t);
      }
      film.dots.push({ id: stop.id, scene, at: stop.at, from: t });
      film.words.push({
        id: stop.id,
        from: t + (i === 0 ? 300 : 0),
        to: t + atStop,
        over: i === 0 ? `${dayName(day)} ${stop.time}` : stop.time,
        title: stop.name,
        under: joined(stop.wayText, stop.count),
        rows: [],
        spoken: `${stop.count}, ${stop.name}, at ${stop.time}.${stop.wayText ? ` ${stop.wayText}.` : ''}`,
      });
      const next = facing(i);
      if (next !== null && i > 0) {
        // It turns to face the next stretch while the name is read.
        camera = { ...camera, heading: next };
        film.moves.push({ at: t + 500, ms: atStop - 600, to: camera, curve: 'ease' });
      }
      t += atStop;
    });

    film.moves.push({ at: t, ms: RISE, to: planCamera(stops.map(({ at }) => at), stage), curve: 'ease' });
    film.raised.to = t + RISE * 0.6;
    t += RISE + REST;
  };

  journeys.forEach(ride);
  if (walked) walk(walked);
  film.ms = t;
  return film;
}

