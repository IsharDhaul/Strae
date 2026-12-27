// Where things land on a turning globe. Everything is seen from straight ahead: x runs right, y up
// and z towards you, and the Earth has a radius of 1. The maths follows the mock's globe, so a
// route lifts and hides here exactly as it does there. Marked functions run on the UI thread.

export type Vector = [number, number, number];
/** Three rows. Turns a point on the Earth into a point as you see it. */
export type Turn = [Vector, Vector, Vector];
export type Place = { latitude: number; longitude: number };
/** A route as you would find it in space: x, y, z, x, y, z and so on, already lifted. */
export type Arc = { from: Place; to: Place; points: number[] };

const toRadians = Math.PI / 180;
const toDegrees = 180 / Math.PI;

/** The globe never tips further than this, so north stays up. */
const maxTilt = 70;

/** How far a route rises, as a share of the Earth's radius: a little for a hop, more for an ocean. */
const lift = { least: 0.012, most: 0.075 };

export function toVector({ latitude, longitude }: Place): Vector {
  'worklet';
  const lat = latitude * toRadians;
  const lon = longitude * toRadians;
  return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
}

/** The turn that brings this place to the middle. */
export function turnTo({ latitude, longitude }: Place): Turn {
  'worklet';
  const lat = latitude * toRadians;
  const lon = longitude * toRadians;
  const [sinLat, cosLat, sinLon, cosLon] = [Math.sin(lat), Math.cos(lat), Math.sin(lon), Math.cos(lon)];
  return [
    [cosLon, 0, -sinLon],
    [-sinLat * sinLon, cosLat, -sinLat * cosLon],
    [cosLat * sinLon, sinLat, cosLat * cosLon],
  ];
}

export function see(turn: Turn, x: number, y: number, z: number): Vector {
  'worklet';
  return [
    turn[0][0] * x + turn[0][1] * y + turn[0][2] * z,
    turn[1][0] * x + turn[1][1] * y + turn[1][2] * z,
    turn[2][0] * x + turn[2][1] * y + turn[2][2] * z,
  ];
}

export function keepUpright(latitude: number): number {
  'worklet';
  return Math.min(maxTilt, Math.max(-maxTilt, latitude));
}

/** The same place, written so that turning to it goes the short way round. */
export function shortWay(from: number, to: number): number {
  'worklet';
  return from + ((((to - from) % 360) + 540) % 360) - 180;
}

/** Degrees the Earth turns when a finger moves one point across a globe this big. */
export function degreesPerPoint(radius: number): number {
  'worklet';
  return toDegrees / radius;
}

/** A true great circle, lifted off the surface and highest in the middle. */
export function makeArc(from: Place, to: Place): Arc {
  const a = toVector(from);
  const b = toVector(to);
  const angle = Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
  const height = lift.least + lift.most * (angle / Math.PI);
  const steps = Math.max(16, Math.round(angle * 32));
  const points: number[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const share = step / steps;
    // Two cities in the same spot have no angle between them to share out.
    const fromPart = angle < 1e-5 ? 1 : Math.sin((1 - share) * angle) / Math.sin(angle);
    const toPart = angle < 1e-5 ? 0 : Math.sin(share * angle) / Math.sin(angle);
    const above = 1 + height * 4 * share * (1 - share);
    a.forEach((part, axis) => points.push((part * fromPart + b[axis] * toPart) * above));
  }
  return { from, to, points };
}

/** A point part of the way along a route, from 0 to 1. */
export function along(arc: Arc, share: number): Vector {
  'worklet';
  const last = arc.points.length / 3 - 1;
  const at = Math.min(1, Math.max(0, share)) * last;
  const before = Math.min(last - 1, Math.floor(at)) * 3;
  const part = at - before / 3;
  const { points } = arc;
  return [
    points[before] + (points[before + 3] - points[before]) * part,
    points[before + 1] + (points[before + 4] - points[before + 1]) * part,
    points[before + 2] + (points[before + 5] - points[before + 2]) * part,
  ];
}

/** Whether you can see a lifted point: in front of the Earth, or behind it but past the edge. */
export function inSight([x, y, z]: Vector): boolean {
  'worklet';
  return z > -0.02 || x * x + y * y > 1.006;
}
