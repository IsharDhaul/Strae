// Everything drawn over the Earth: routes, the plane, lights, rings and names. Redrawn on every
// frame the globe moves, so it makes its brushes once and does no more work than it has to.

import { matchFont, Skia, StrokeCap, PaintStyle, BlurStyle, TileMode } from '@shopify/react-native-skia';

import { colors } from '@/constants/colors';
import { type } from '@/constants/type';
import type { City } from '@/lib/shapes';

import { along, inSight, see, type Arc, type Turn, type Vector } from './geometry';
import { pins } from './palette';

export type Mark = { kind: 'light' | 'ring' | 'home' | 'lived'; at: Vector; name: string | null; city: City | null };

/** Sizes in points, from the mock's globe. */
const drawn = {
  light: 2.6,
  lightGlow: 11,
  ring: 3.4,
  ringLine: 1.2,
  home: 5.5,
  homeDot: 2,
  homeLine: 1.5,
  lived: 4,
  livedLine: 1.2,
  route: 1.3,
  leg: 1.5,
  plane: 0.92,
  planeBox: 12,
  markBox: 5,
};
const strength = { route: 0.26, leg: 0.9 };
/** Marks fade out as they near the edge. */
const fade = { gone: 0.04, over: 0.25 };
const nameGap = 9;
const planeShape =
  'M0-9.5c1 0 1.7 1.2 1.7 3v3.4l7.6 4.6v2l-7.6-2.3v3.6l2.3 1.8v1.6L0 6.6l-4 1.2V6.2l2.3-1.8V.8l-7.6 2.3v-2l7.6-4.6v-3.4c0-1.8.7-3 1.7-3z';

function line(colour: string, width: number, opacity = 1) {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setStyle(PaintStyle.Stroke);
  paint.setStrokeCap(StrokeCap.Round);
  paint.setStrokeWidth(width);
  paint.setColor(Skia.Color(colour));
  paint.setAlphaf(opacity);
  return paint;
}

function solid(colour: string) {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(colour));
  return paint;
}

/** `textScale` is the text size set on the phone. */
export function makeBrushes(textScale: number) {
  const { size, weight } = type.caption2;
  const fontSize = size * textScale;
  const font = matchFont({ fontSize, fontWeight: weight });
  const lightGlow = solid(colors.white);
  lightGlow.setShader(
    Skia.Shader.MakeRadialGradient(
      { x: 0, y: 0 },
      drawn.lightGlow,
      pins.lightGlow.map((colour) => Skia.Color(colour)),
      null,
      TileMode.Clamp,
    ),
  );
  const nameShadow = solid(pins.labelShadow);
  nameShadow.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 2, true));
  const planeShadow = solid(pins.labelShadow);
  planeShadow.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 3, true));
  return {
    font,
    fontSize,
    route: line(colors.ink, drawn.route, strength.route),
    leg: line(colors.ink, drawn.leg, strength.leg),
    ring: line(colors.ink, drawn.ringLine),
    home: line(colors.tide, drawn.homeLine),
    homeDot: solid(colors.tide),
    lived: line(colors.tide, drawn.livedLine),
    light: solid(pins.light),
    lightGlow,
    name: solid(colors.ink),
    nameShadow,
    plane: solid(colors.white),
    planeShadow,
    planePath: Skia.Path.MakeFromSVGString(planeShape),
  };
}

export type Scene = {
  width: number;
  height: number;
  x: number;
  y: number;
  radius: number;
  turn: Turn;
  marks: Mark[];
  nameWidths: number[];
  routes: Arc[];
  /** The leg being flown, and how far along it the plane is */
  leg: { arc: Arc; share: number; planeOpacity: number } | null;
  /** A route being drawn from its start, up to this share of it */
  drawing: { arcs: Arc[]; share: number; opacity: number } | null;
  /** Which marks are named first: the two ends of that leg, or the newest trip */
  namedFirst: number[];
  /** Names never crowd the globe. The rest follow while there is room, up to this many */
  mostNames: number;
};

type Box = [number, number, number, number];

function overlaps(a: Box, b: Box) {
  'worklet';
  return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
}

export function drawMarks(scene: Scene, brushes: ReturnType<typeof makeBrushes>) {
  'worklet';
  const { width, height, x, y, radius, turn, marks, nameWidths, routes, leg, drawing, namedFirst, mostNames } = scene;
  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height));

  const pathOf = (arcs: Arc[], share = 1) => {
    const path = Skia.PathBuilder.Make();
    let left = arcs.reduce((sum, { points }) => sum + points.length, 0) * share;
    for (const { points } of arcs) {
      let isOpen = false;
      for (let i = 0; i < points.length && left > 0; i += 3, left -= 3) {
        const seen = see(turn, points[i], points[i + 1], points[i + 2]);
        if (!inSight(seen)) {
          isOpen = false;
        } else if (isOpen) {
          path.lineTo(x + seen[0] * radius, y - seen[1] * radius);
        } else {
          path.moveTo(x + seen[0] * radius, y - seen[1] * radius);
          isOpen = true;
        }
      }
    }
    return path.build();
  };

  canvas.drawPath(pathOf(routes), brushes.route);
  if (drawing) {
    brushes.leg.setAlphaf(strength.leg * drawing.opacity);
    canvas.drawPath(pathOf(drawing.arcs, drawing.share), brushes.leg);
    brushes.leg.setAlphaf(strength.leg);
  }

  const taken: Box[] = [];
  if (leg) {
    canvas.drawPath(pathOf([leg.arc]), brushes.leg);
    // Which way it points comes from two spots close together, both kept on the route.
    const share = Math.min(0.99, leg.share);
    const here = see(turn, ...along(leg.arc, leg.share));
    const [fromX, fromY] = see(turn, ...along(leg.arc, share));
    const [toX, toY] = see(turn, ...along(leg.arc, share + 0.01));
    if (inSight(here) && brushes.planePath) {
      const planeX = x + here[0] * radius;
      const planeY = y - here[1] * radius;
      taken.push([planeX - drawn.planeBox, planeY - drawn.planeBox, planeX + drawn.planeBox, planeY + drawn.planeBox]);
      brushes.plane.setAlphaf(leg.planeOpacity);
      brushes.planeShadow.setAlphaf(leg.planeOpacity / 2);
      canvas.save();
      canvas.translate(planeX, planeY);
      canvas.rotate((Math.atan2(fromY - toY, toX - fromX) * 180) / Math.PI + 90, 0, 0);
      canvas.scale(drawn.plane, drawn.plane);
      canvas.drawPath(brushes.planePath, brushes.planeShadow);
      canvas.drawPath(brushes.planePath, brushes.plane);
      canvas.restore();
    }
  }

  const spots = marks.map(({ at }) => {
    const [markX, markY, z] = see(turn, at[0], at[1], at[2]);
    return { x: x + markX * radius, y: y - markY * radius, opacity: Math.min(1, (z - fade.gone) / fade.over) };
  });
  for (const spot of spots) {
    if (spot.opacity <= 0) continue;
    taken.push([spot.x - drawn.markBox, spot.y - drawn.markBox, spot.x + drawn.markBox, spot.y + drawn.markBox]);
  }

  marks.forEach(({ kind }, index) => {
    const spot = spots[index];
    if (spot.opacity <= 0) return;
    if (kind === 'ring') {
      brushes.ring.setAlphaf(spot.opacity);
      canvas.drawCircle(spot.x, spot.y, drawn.ring, brushes.ring);
    } else if (kind === 'lived') {
      // Open, with no dot: nobody is home there now.
      brushes.lived.setAlphaf(spot.opacity);
      canvas.drawCircle(spot.x, spot.y, drawn.lived, brushes.lived);
    } else if (kind === 'home') {
      brushes.home.setAlphaf(spot.opacity);
      brushes.homeDot.setAlphaf(spot.opacity);
      canvas.drawCircle(spot.x, spot.y, drawn.home, brushes.home);
      canvas.drawCircle(spot.x, spot.y, drawn.homeDot, brushes.homeDot);
    } else {
      brushes.lightGlow.setAlphaf(spot.opacity);
      brushes.light.setAlphaf(spot.opacity);
      canvas.save();
      canvas.translate(spot.x, spot.y);
      canvas.drawCircle(0, 0, drawn.lightGlow, brushes.lightGlow);
      canvas.restore();
      canvas.drawCircle(spot.x, spot.y, drawn.light, brushes.light);
    }
  });

  let names = 0;
  const drawName = (index: number) => {
    const name = marks[index]?.name ?? null;
    const spot = spots[index];
    if (!spot || spot.opacity <= 0) return;
    // A past home always says what it is, even on a globe with no other names.
    const isLived = marks[index].kind === 'lived';
    if (name === null || (!isLived && names >= mostNames)) return;
    const nameWidth = nameWidths[index];
    const half = (brushes.fontSize + 4) / 2;
    // To the right if it fits, then left, below and above. No room anywhere means no name.
    const choices = [
      [spot.x + nameGap, spot.y],
      [spot.x - nameGap - nameWidth, spot.y],
      [spot.x - nameWidth / 2, spot.y + half + nameGap],
      [spot.x - nameWidth / 2, spot.y - half - nameGap],
    ];
    for (const [left, middle] of choices) {
      const box: Box = [left - 2, middle - half, left + nameWidth + 2, middle + half];
      if (box[0] < 4 || box[2] > width - 4 || box[1] < 4 || box[3] > height - 4) continue;
      if (taken.some((other) => overlaps(box, other))) continue;
      taken.push(box);
      if (!isLived) names += 1;
      // Text is placed by its baseline, about a third of its size under the middle.
      const baseline = middle + brushes.fontSize * 0.35;
      brushes.name.setAlphaf(spot.opacity);
      brushes.nameShadow.setAlphaf(spot.opacity * 0.9);
      canvas.drawText(name, left, baseline, brushes.nameShadow, brushes.font);
      canvas.drawText(name, left, baseline, brushes.name, brushes.font);
      break;
    }
  };
  namedFirst.forEach(drawName);
  marks.forEach((_, index) => {
    if (!namedFirst.includes(index)) drawName(index);
  });

  return recorder.finishRecordingAsPicture();
}
