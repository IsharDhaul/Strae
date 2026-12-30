import type { Globe, MainCity, MainCityLeg, MilesLeg, PastTrip, Ranked, RankSubject, StoryCard } from '../shapes';
import { hanoi, kyoto, lisbon, marrakech, oaxaca, osaka, porto } from './places';
import { dayFromNow, hoursFromNow, monthsAgo, samplePhoto } from './tools';

export const samplePastTrips: PastTrip[] = [
  {
    id: 'sample-past-japan',
    name: 'Sample past trip to Japan',
    addedFrom: 'photos',
    tripId: null,
    month: monthsAgo(9),
    days: 9,
    stops: [
      { city: osaka, mode: null, days: 3, score: null },
      { city: kyoto, mode: null, days: 6, score: 9.4 },
    ],
    score: 9.1,
  },
  {
    id: 'sample-past-portugal',
    name: 'Sample past trip to Portugal',
    addedFrom: 'strae',
    tripId: null,
    month: monthsAgo(1),
    days: 5,
    stops: [
      { city: porto, mode: 'plane', days: 2, score: 5.2 },
      { city: lisbon, mode: 'train', days: 3, score: 8.1 },
    ],
    score: null,
  },
  {
    // Added without dates, so its days show a dash.
    id: 'sample-past-hanoi',
    name: 'Sample past trip to Hanoi',
    addedFrom: 'by-hand',
    tripId: null,
    month: null,
    days: null,
    stops: [{ city: hanoi, mode: null, days: null, score: null }],
    score: null,
  },
];

/** The past trips above, plus one long journey so there is an ocean's worth of route to look at. */
export const sampleGlobe: Globe = {
  counts: { cities: 5, countries: 3, daysAway: null, miles: 170 },
  lights: [porto, lisbon, osaka, kyoto, hanoi].map((city) => ({
    city,
    pastTripIds: samplePastTrips.filter(({ stops }) => stops.some((stop) => stop.city.id === city.id)).map(({ id }) => id),
  })),
  rings: [marrakech],
  routes: [
    { pastTripId: 'sample-past-portugal', name: 'Sample past trip to Portugal', cities: [porto, lisbon], modes: ['train'] },
    { pastTripId: 'sample-past-hanoi', name: 'Sample past trip to Hanoi', cities: [lisbon, hanoi, lisbon], modes: [null, null] },
    { pastTripId: 'sample-past-japan', name: 'Sample past trip to Japan', cities: [osaka, kyoto], modes: [null] },
  ],
};

/** Only the Portugal trip came after joining, so only it counts. */
export const sampleMiles: MilesLeg[] = [{ from: porto, to: lisbon, miles: 170, mode: 'train', loggedOn: dayFromNow(-9) }];
export const sampleMainCityLegs: MainCityLeg[] = [
  { direction: 'out', city: porto, mode: 'plane', loggedOn: dayFromNow(-9), journey: 'sample', month: dayFromNow(-9).slice(0, 7) },
  { direction: 'back', city: lisbon, mode: null, loggedOn: dayFromNow(-9), journey: 'sample', month: dayFromNow(-9).slice(0, 7) },
];
/** As if the phone had worked it out. The real one is saved on the phone and nowhere else. */
export const sampleMainCity: MainCity = { city: oaxaca, isChosen: false };

function ranked(position: number, subject: RankSubject, reaction: Ranked['reaction'], score: number): Ranked {
  return { id: `sample-ranked-${subject.kind}-${position}`, subject, reaction, position, score };
}

export const sampleRanked: Ranked[] = [
  ranked(1, { kind: 'city', city: kyoto }, 'loved', 9.4),
  ranked(2, { kind: 'city', city: lisbon }, 'loved', 8.1),
  ranked(3, { kind: 'city', city: porto }, 'fine', 5.2),
  ranked(1, { kind: 'country', countryCode: 'JP', country: 'Japan', photo: samplePhoto('Japan'), cityCount: 2, years: [Number(monthsAgo(9).slice(0, 4))] }, 'loved', 9.2),
  ranked(1, { kind: 'trip', pastTripId: 'sample-past-japan', name: 'Sample past trip to Japan', photo: osaka.photo }, 'loved', 9.1),
];

export const sampleCards: StoryCard[] = [
  {
    id: 'sample-card-japan',
    pastTripId: 'sample-past-japan',
    tripName: 'Sample past trip to Japan',
    style: 'boarding-pass',
    shows: ['days', 'cities'],
    showsStartingCity: false,
    madeAt: hoursFromNow(-300),
  },
];
