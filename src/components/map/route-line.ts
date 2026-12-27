import type { RouteLine } from '@/lib/shapes';

/** [longitude, latitude], the order maps use. */
export type Point = [number, number];

/** Undoes an encoded polyline, which packs each step from the last point into a few letters. */
export function pointsOf(line: RouteLine): Point[] {
  const points: Point[] = [];
  let at = 0;
  let latitude = 0;
  let longitude = 0;

  const nextStep = () => {
    let packed = 0;
    let shift = 0;
    let chunk: number;
    do {
      chunk = line.charCodeAt(at++) - 63;
      packed |= (chunk & 0x1f) << shift;
      shift += 5;
    } while (chunk >= 0x20);
    return packed & 1 ? ~(packed >> 1) : packed >> 1;
  };

  while (at < line.length) {
    latitude += nextStep();
    longitude += nextStep();
    points.push([longitude / 1e5, latitude / 1e5]);
  }
  return points;
}

export type Bounds = { ne: Point; sw: Point };

/** The box around some points, with a little room, so one point alone is not zoomed all the way in. */
export function boundsOf(points: Point[], room = 0.003): Bounds | null {
  if (points.length === 0) return null;
  const longitudes = points.map(([longitude]) => longitude);
  const latitudes = points.map(([, latitude]) => latitude);
  return {
    ne: [Math.max(...longitudes) + room, Math.max(...latitudes) + room],
    sw: [Math.min(...longitudes) - room, Math.min(...latitudes) - room],
  };
}
