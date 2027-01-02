// What moving home does to the trips already on someone's globe. Nothing within 50 miles of home is
// counted or shown (PRD rule 20), so a city that close to the new home has to come off the record.
// Only works it out, on the phone: the server never learns why a city went.

import type { City as ListedCity } from '@/lib/cities';
import { isNearAny } from '@/lib/homes';
import type { NewPastTrip, PastTrip } from '@/lib/shapes';

export type TripChange = {
  pastTripId: string;
  /** The cities that go, by name */
  leaving: string[];
  /** The trip without them, or null when none of it is left */
  trip: NewPastTrip | null;
};

type Stops = PastTrip['stops'];

/** The name a trip gets by itself: "Tokyo to Osaka", or the one city. */
const nameFor = (stops: Stops) =>
  stops.length === 1 ? stops[0].city.name : `${stops[0].city.name} to ${stops[stops.length - 1].city.name}`;

/** Every past trip with a city within 50 miles of `home`, and what is left of each. */
export function tripsNear(trips: PastTrip[], home: ListedCity): TripChange[] {
  return trips.flatMap((trip): TripChange[] => {
    const near = trip.stops.filter((stop) => isNearAny([home], stop.city));
    if (near.length === 0) return [];
    const left = trip.stops.filter((stop) => !near.includes(stop));
    const leaving = [...new Set(near.map((stop) => stop.city.name))];
    if (left.length === 0) return [{ pastTripId: trip.id, leaving, trip: null }];
    return [
      {
        pastTripId: trip.id,
        leaving,
        trip: {
          // A name the trip was given by itself follows its cities. Any other name stays.
          name: trip.name === nameFor(trip.stops) ? nameFor(left) : trip.name,
          // The server keeps where a trip came from, whatever is sent here.
          addedFrom: trip.addedFrom === 'photos' ? 'photos' : 'by-hand',
          month: trip.month,
          stops: left.map(({ city, days }) => ({ cityId: city.id, days })),
        },
      },
    ];
  });
}

/** "Salem", "Salem and Lowell", "Salem, Lowell and Worcester" */
export function listed(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
