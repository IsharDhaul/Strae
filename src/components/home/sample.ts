// Made-up Home for looking at both of its states on a phone, without friends or past trips. Only a
// development build has it: open strae://home?sample=trips, ?sample=first-day or ?sample=empty.

import type { HomeData } from '@/components/home/data';
import { allMileRows } from '@/components/home/journeys';
import { findCity } from '@/lib/cities';
import { today } from '@/lib/dates';
import { dayFromNow, monthsAgo } from '@/lib/sample/tools';
import type { City, Miles, PastTrip, Person, TransportMode } from '@/lib/shapes';

export const sampleNames = ['trips', 'first-day', 'empty'] as const;
export type SampleName = (typeof sampleNames)[number];

export const asSampleName = (value: string | undefined): SampleName | null =>
  (__DEV__ && sampleNames.find((name) => name === value)) || null;

function city(latitude: number, longitude: number): City {
  const found = findCity(latitude, longitude);
  if (!found) throw new Error(`No city near ${latitude}, ${longitude}`);
  return { ...found, region: null, photo: null };
}

const person = (id: string, name: string): Person => ({ id: `sample-${id}`, name, username: id, photo: null });

function build(name: SampleName): HomeData {
  const boston = city(42.3601, -71.0589);
  const kyoto = city(35.0116, 135.7681);
  const lisbon = city(38.7223, -9.1393);
  const oaxaca = city(17.0732, -96.7266);
  const mexicoCity = city(19.4326, -99.1332);
  const newYork = city(40.7128, -74.006);
  const porto = city(41.1579, -8.6291);
  const seville = city(37.3891, -5.9845);
  const madrid = city(40.4168, -3.7038);
  const chicago = city(41.8781, -87.6298);
  const barcelona = city(41.3851, 2.1734);
  const rome = city(41.9028, 12.4964);
  const florence = city(43.7696, 11.2558);
  const tokyo = city(35.6895, 139.6917);
  const osaka = city(34.6937, 135.5023);
  const venice = city(45.4408, 12.3155);

  const trip = (id: string, title: string, monthsBack: number, stops: [City, number, number | null, TransportMode | null][]): PastTrip => ({
    id: `sample-past-${id}`,
    name: `Sample: ${title}`,
    addedFrom: 'photos',
    tripId: null,
    month: monthsAgo(monthsBack),
    days: stops.reduce((sum, [, days]) => sum + days, 0),
    stops: stops.map(([at, days, score, mode]) => ({ city: at, mode, days, score })),
    score: null,
  });
  // Newest first, as the real list is.
  const trips =
    name === 'empty'
      ? []
      : [
          trip('japan', 'Tokyo to Osaka', 20, [[tokyo, 4, 8.5, 'plane'], [kyoto, 3, 9.6, 'train'], [osaka, 2, 7.4, 'train']]),
          trip('italy', 'Barcelona to Florence', 27, [[barcelona, 3, 8.1, 'plane'], [rome, 4, 8.6, 'plane'], [florence, 2, null, 'train']]),
          trip('chicago', 'Chicago', 31, [[chicago, 3, null, null]]),
          trip('iberia', 'Lisbon to Madrid', 42, [[lisbon, 3, 9.1, 'plane'], [porto, 2, 8.0, 'train'], [seville, 3, null, 'bus'], [madrid, 2, null, 'train']]),
          trip('new-york', 'New York', 50, [[newYork, 3, null, 'train']]),
          trip('mexico', 'Mexico City to Oaxaca', 60, [[mexicoCity, 4, 8.2, 'plane'], [oaxaca, 3, 8.9, 'bus']]),
        ];
  const visited = trips.flatMap((past) => past.stops.map((stop) => ({ city: stop.city, pastTripIds: [past.id] })));

  const me = person('you', 'Sam Ortiz');
  const row = (position: number, who: Person, value: number) => ({ position, person: who, value, countries: 1, daysAway: null });
  const tess = person('tess', 'Tess Okafor-Lindqvist');
  const jonah = person('jonah', 'Jonah Weiss');
  const maya = person('maya', 'Maya Castellanos');
  const priya = person('priya', 'Priya Raman');
  const isFirstDay = name === 'first-day';
  const nearest = [
    row(1, tess, 31),
    row(2, jonah, 19),
    row(3, me, visited.length),
    row(4, maya, 12),
    ...(isFirstDay ? [] : [row(5, priya, 9)]),
  ];

  const loggedOn = dayFromNow(-9);
  const legs: Miles = { total: 0, legs: [], mainCityLegs: [] };
  if (name === 'trips') {
    legs.mainCityLegs = [
      { direction: 'out', city: newYork, mode: 'train', loggedOn, journey: 'sample', month: loggedOn.slice(0, 7) },
      { direction: 'back', city: newYork, mode: null, loggedOn, journey: 'sample', month: loggedOn.slice(0, 7) },
    ];
  }
  const starts = { homes: { main: boston, others: [] }, mainCity: boston, started: { trips: {}, days: {} } };
  const mileRows = allMileRows(legs, starts);
  const daysAway = trips.reduce((sum, past) => sum + (past.days ?? 0), 0);
  const nextStart = dayFromNow(51);

  return {
    account: {
      id: me.id,
      joinedOn: isFirstDay || name === 'empty' ? today() : dayFromNow(-37),
      isUnder18: false,
      visibility: 'friends',
    },
    globe: {
      counts: {
        cities: visited.length,
        countries: new Set(visited.map(({ city: at }) => at.countryCode)).size,
        daysAway,
        miles: mileRows.reduce((sum, leg) => sum + leg.miles, 0),
      },
      lights: visited,
      rings: [],
      routes: [],
    },
    trips,
    scroll: {
      standing: name === 'empty' ? null : { position: 3, outOf: isFirstDay ? 4 : 9, nearest },
      bestCities:
        name === 'empty'
          ? []
          : [
              { city: kyoto, score: 9.6 },
              { city: lisbon, score: 9.1 },
              { city: oaxaca, score: 8.9 },
              { city: rome, score: 8.6 },
            ],
      years: trips.reduce<{ year: number; cities: number; daysAway: number }[]>((years, past) => {
        const year = Number(past.month?.slice(0, 4));
        const known = years.find((each) => each.year === year);
        if (known) {
          known.cities += past.stops.length;
          known.daysAway += past.days ?? 0;
        } else years.push({ year, cities: past.stops.length, daysAway: past.days ?? 0 });
        return years;
      }, []),
      friendActivity:
        name === 'trips'
          ? [
              { id: 'sample-1', person: maya, did: 'ranked-city', city: lisbon },
              { id: 'sample-2', person: tess, did: 'ranked-city', city: kyoto },
              { id: 'sample-3', person: jonah, did: 'finished-trip', city: mexicoCity },
            ]
          : [],
    },
    mileRows,
    miles: mileRows.reduce((sum, leg) => sum + leg.miles, 0),
    starts,
    next:
      name === 'trips'
        ? {
            id: 'sample',
            name: 'Sample trip',
            destination: venice,
            startsOn: nextStart,
            endsOn: dayFromNow(53),
            phase: 'planned',
            members: [me, maya, jonah, priya],
            openVotes: 1,
            ideaCount: 0,
          }
        : null,
    invite: isFirstDay
      ? {
          token: 'sample',
          preview: {
            tripName: 'Venice',
            destination: venice,
            invitedBy: maya,
            memberCount: 3,
            startsOn: nextStart,
            endsOn: dayFromNow(53),
          },
        }
      : null,
    hasUnread: name !== 'empty',
  };
}

export async function loadSampleHome(name: SampleName): Promise<HomeData> {
  return build(name);
}
