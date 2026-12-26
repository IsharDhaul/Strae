// The night half of the Earth, as shapes Mapbox can fill. Mapbox can't light its
// globe from one side, so night is a stack of see-through circles, each a little
// smaller than the last, centred opposite the sun. DESIGN.md keeps the sun fixed
// to the screen, so the circles are worked out again each time the globe turns.

type Position = [number, number];
type Vector = [number, number, number];

const toRadians = Math.PI / 180;
const poleLatitude = 89.9;

/** Where the sun is on screen: right, up and towards you. From the mock's globe. */
const sun: Vector = [0.6, 0.5, -0.66];
/** Night is full at the first of these and gone at the second (the cosine of the sun's angle). From the mock. */
const dusk = { from: -0.06, to: 0.3 };

const steps = 10;
const pointsPerCircle = 72;
/** How much daylight is left in full night */
const nightLight = 0.32;

/** Each circle's share, so that all of them together leave `nightLight`. */
export const shadeOpacity = 1 - nightLight ** (1 / steps);

/** The point on Earth where it is midnight, for a globe with this centre and north up. */
function midnight([longitude, latitude]: Position): Position {
  const length = Math.hypot(...sun);
  const [right, up, near] = sun.map((part) => -part / length) as Vector;
  const lat = latitude * toRadians;
  const north = up * Math.cos(lat) + near * Math.sin(lat);
  const forward = near * Math.cos(lat) - up * Math.sin(lat);
  return [
    longitude + Math.atan2(right, forward) / toRadians,
    Math.asin(Math.min(1, Math.max(-1, north))) / toRadians,
  ];
}

/** A circle on the globe as a flat-map ring. One that goes round a pole is closed along the map's edge. */
function circle([longitude, latitude]: Position, radius: number): Position[] {
  const lat = latitude * toRadians;
  const ring: Position[] = [];
  let previous = longitude;
  for (let i = 0; i <= pointsPerCircle; i += 1) {
    const bearing = (i / pointsPerCircle) * 2 * Math.PI;
    const pointLat = Math.asin(
      Math.sin(lat) * Math.cos(radius) + Math.cos(lat) * Math.sin(radius) * Math.cos(bearing),
    );
    const turn = Math.atan2(
      Math.sin(bearing) * Math.sin(radius) * Math.cos(lat),
      Math.cos(radius) - Math.sin(lat) * Math.sin(pointLat),
    );
    let pointLon = longitude + turn / toRadians;
    // Stay next to the last point, even when that means going past 180 degrees.
    pointLon -= Math.round((pointLon - previous) / 360) * 360;
    previous = pointLon;
    ring.push([pointLon, pointLat / toRadians]);
  }

  const start = ring[0];
  const end = ring[ring.length - 1];
  if (Math.abs(end[0] - start[0]) > 180) {
    // The circle holds one pole: carry the ring up or down to it.
    const pole = latitude > 0 ? poleLatitude : -poleLatitude;
    ring.push([end[0], pole], [start[0], pole], start);
  } else {
    ring[ring.length - 1] = start;
  }
  return ring;
}

/** The circle's outline, or for one that holds both poles, the whole map with the daylight cut out. */
function shade(centre: Position, radius: number): Position[][] {
  const toNearestPole = (90 - Math.abs(centre[1])) * toRadians;
  const toFarthestPole = Math.PI - toNearestPole;
  if (radius <= toFarthestPole) return [circle(centre, radius)];

  const [longitude, latitude] = centre;
  const day = circle([longitude + 180, -latitude], Math.PI - radius);
  const [west, east] = [longitude, longitude + 360];
  return [
    [
      [west, -poleLatitude],
      [east, -poleLatitude],
      [east, poleLatitude],
      [west, poleLatitude],
      [west, -poleLatitude],
    ],
    day.reverse(),
  ];
}

/** Everything that is in the dark, for a globe centred here. */
export function nightShape(centre: Position): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  const dark = midnight(centre);
  return {
    type: 'FeatureCollection',
    features: Array.from({ length: steps }, (_, step) => {
      const edge = dusk.from + ((dusk.to - dusk.from) * (step + 0.5)) / steps;
      return {
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: shade(dark, Math.acos(-edge)) },
      };
    }),
  };
}

/** The shortest way over the Earth's surface between two places. */
export function greatCircle(from: Position, to: Position, points = 96): Position[] {
  const vector = ([longitude, latitude]: Position): Vector => {
    const lon = longitude * toRadians;
    const lat = latitude * toRadians;
    return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
  };
  const a = vector(from);
  const b = vector(to);
  const angle = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
  return Array.from({ length: points + 1 }, (_, i) => {
    const share = i / points;
    const fromPart = Math.sin((1 - share) * angle) / Math.sin(angle);
    const toPart = Math.sin(share * angle) / Math.sin(angle);
    const [x, y, z] = a.map((part, axis) => part * fromPart + b[axis] * toPart) as Vector;
    return [Math.atan2(y, x) / toRadians, Math.asin(z) / toRadians];
  });
}
