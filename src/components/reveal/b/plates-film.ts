// Version B, "Plates". One still picture for each way of travelling, seen from straight above with
// north up, like a plate in an atlas. The camera never moves while you look: only the traveller does,
// along a way already printed faintly. Pictures change through black. The words are set below the
// picture on plain ground, where the plan will come up, and fill in like a timetable as each place is
// reached.

import { boundsOf, type Bounds } from '@/components/map/route-line';
import { cameraOver, type Film, type Row } from '@/components/reveal/film';
import { dayName, journeysOf, metersBetween, walkedOf, type Journey, type Walked } from '@/components/reveal/scenes';
import { DIP, dipTo, emptyFilm, planCamera, type Stage } from '@/components/reveal/stage';
import { shortDay } from '@/components/trip/words';
import { joined } from '@/components/trips/words';
import type { Plan, TransportMode } from '@/lib/shapes';

/** The share of the screen, from the top, that is picture. */
export const PICTURE = 0.56;
/** The picture is up and still before anything moves. */
const STILL = 1300;
/** After arriving, long enough to read the plate. */
const READ = 2600;
const AT_STOP = 1500;
/** The last plate settles into the plan's own picture. */
const SETTLE = 1800;
const REST = 400;
const SLOW = 4000;
const DRAW: Record<TransportMode, number> = {
  plane: 4800,
  train: 4800,
  bus: 4800,
  car: 4800,
  transit: SLOW,
  boat: SLOW,
  walk: 2600,
};

export function platesFilm(plan: Plan, stage: Stage): Film | null {
  const journeys = journeysOf(plan);
  const walked = walkedOf(plan);
  if (journeys.length === 0 && !walked) return null;

  const film = emptyFilm();
  // The picture has the upper part of the screen. The words have the rest, with no map under them.
  const captionTop = Math.round(stage.height * PICTURE);
  const padding = { top: stage.top + 72, bottom: stage.height - captionTop + 40, side: 56 };
  let t = 0;
  let scene = 0;

  /** Starts a plate on this ground. Returns when its picture starts to show. */
  const plate = (ground: Bounds) => {
    const camera = cameraOver(ground, padding, stage);
    if (film.moves.length === 0) film.moves.push({ at: 0, ms: 0, to: camera, curve: 'cut' });
    else {
      t = dipTo(film, t, camera);
      scene += 1;
    }
    return camera;
  };

  const journeyPlate = (journey: Journey) => {
    const { line } = journey;
    // Not null: a journey has a line.
    plate(boundsOf(line) as Bounds);
    const leaves = t + DIP.out + STILL;
    const arrives = leaves + DRAW[journey.mode];

    film.faint.push({ scene, line, isDashed: journey.mode === 'boat' });
    film.dots.push({ id: `${journey.id}-from`, scene, at: line[0], from: t });
    for (const pass of journey.passes) {
      film.dots.push({ id: `${journey.id}-${pass.name}`, scene, at: pass.at, from: leaves + pass.share * (arrives - leaves) });
    }
    film.dots.push({ id: `${journey.id}-to`, scene, at: line[line.length - 1], from: arrives });
    film.strokes.push({ id: journey.id, scene, line, from: leaves, to: arrives, curve: 'linear' });

    const rows: Row[] = [
      { at: t + DIP.out, time: journey.departs.time, text: journey.departs.name },
      // A place passed has no time in the plan, so it gets none here.
      ...journey.passes.map((pass) => ({ at: leaves + pass.share * (arrives - leaves), time: null, text: pass.name })),
      { at: arrives, time: journey.arrives.time, text: journey.arrives.name },
    ];
    if (journey.facts) rows.push({ at: arrives + 350, time: null, text: journey.facts });
    film.words.push({
      id: journey.id,
      from: t + 300,
      to: arrives + READ + DIP.in,
      over: null,
      title: journey.title,
      under: joined(journey.service, dayName(journey.day)),
      rows,
      spoken: `${journey.title}. ${journey.service}, ${dayName(journey.day)}. ${journey.departs.name} at ${journey.departs.time}, ${journey.arrives.name} at ${journey.arrives.time}. ${journey.facts}`,
    });
    t = arrives + READ;
  };

  const dayPlate = ({ day, stops }: Walked) => {
    const places = stops.map(({ at }) => at);
    // Not null: a walked day has a stop.
    plate(boundsOf(places.concat(stops.flatMap(({ way }) => way ?? []))) as Bounds);
    const opens = t;
    const rows: Row[] = [];
    t += DIP.out + (stops.length > 1 ? STILL : 0);

    // A long day is walked more briskly.
    const brisk = stops.length > 3 ? 0.7 : 1;
    stops.forEach((stop, i) => {
      if (i > 0) {
        const ms = Math.min(3400, Math.max(2200, DRAW.walk * (metersBetween(stops[i - 1].at, stop.at) / 600))) * brisk;
        if (stop.wayText) rows.push({ at: t, time: null, text: stop.wayText });
        // With no way known, the traveller still goes there, and no line is drawn.
        const line = stop.way ?? [stops[i - 1].at, stop.at];
        film.strokes.push({ id: stop.id, scene, line, from: t, to: t + ms, curve: 'linear', isUnseen: !stop.way });
        t += ms;
        film.ticks.push(t);
      }
      const reached = i === 0 ? opens + DIP.out : t;
      film.dots.push({ id: stop.id, scene, at: stop.at, from: i === 0 ? opens : t });
      rows.push({ at: reached, time: stop.time, text: stop.name });
      if (i > 0) t += AT_STOP * brisk;
    });
    for (const stop of stops) if (stop.way) film.faint.push({ scene, line: stop.way, isDashed: false });

    t += READ - AT_STOP;
    film.words.push({
      id: `day-${day}`,
      from: opens + 300,
      to: t + 450,
      over: null,
      title: dayName(day),
      under: shortDay(day),
      rows,
      spoken: `${dayName(day)}. ${stops.map((stop) => `${stop.name} at ${stop.time}`).join(', ')}.`,
    });
    // The words and their ground go, and the picture opens out to the plan's.
    film.caption = { top: captionTop, until: t + 450 };
    film.moves.push({ at: t, ms: SETTLE, to: planCamera(places, stage), curve: 'ease' });
    t += SETTLE + REST;
  };

  journeys.forEach(journeyPlate);
  if (walked) dayPlate(walked);
  film.caption ??= { top: captionTop, until: t };
  film.ms = t;
  return film;
}
