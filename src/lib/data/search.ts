// Search and place pages. Sample data until B11 makes it real. Finding a city by name, for home
// or a past trip, is not here: it happens on the phone, from the list in src/lib/cities/ (B2).

import type { CityOrPlace, PlacePage, SearchResults, SearchStart } from '../shapes';
import { ana, samplePeople } from '../sample/people';
import { kyoto, oaxaca, sampleCities, samplePlaces, senhoraDoMonte } from '../sample/places';
import { notBlocked, state } from '../sample/state';
import { respond } from '../sample/tools';

export async function search(text: string): Promise<SearchResults> {
  const wanted = simplify(text);
  const matches = (name: string) => wanted !== '' && simplify(name).includes(wanted);
  const places: CityOrPlace[] = [
    ...sampleCities.filter((city) => matches(city.name)).map((city) => ({ kind: 'city' as const, city })),
    ...samplePlaces.filter((place) => matches(place.name)).map((place) => ({ kind: 'place' as const, place })),
  ];
  return respond({
    places: places.map((what) => ({ what, myScore: scoreOf(what) })),
    people: notBlocked(samplePeople).filter((person) => matches(person.name) || matches(person.username)),
    clips: state.clips.filter((clip) => matches(clip.caption) || matches(clip.city.name)),
    // The sample knows one typo, so the "did you mean" screen can be built.
    didYouMean: wanted === 'lisbom' ? 'Lisbon' : null,
  });
}

/** What Search shows before anything is typed. */
export async function getSearchStart(): Promise<SearchStart> {
  return respond({
    savedThisWeek: [{ kind: 'city', city: oaxaca }, { kind: 'place', place: senhoraDoMonte }],
    suggestions: [{ what: { kind: 'city', city: kyoto }, why: 'Sample: Ana saved it too' }],
  });
}

/** The page's clips come from `getFeed` in feed.ts, with this city or place as the source. */
export async function getPlacePage(what: CityOrPlace): Promise<PlacePage> {
  return respond({
    what,
    photo: null,
    myScore: scoreOf(what),
    wantToGoId: state.wantToGo.find((entry) => isSame(entry.what, what))?.id ?? null,
    friends: [{ person: ana, reaction: 'loved', score: 8.8 }],
    clipCount: state.clips.filter((clip) =>
      what.kind === 'city'
        ? clip.city.id === what.city.id
        : clip.places.some(({ place }) => place.id === what.place.id),
    ).length,
  });
}

function scoreOf(what: CityOrPlace): number | null {
  if (what.kind === 'place') return null;
  const ranked = state.ranked.find((item) => item.subject.kind === 'city' && item.subject.city.id === what.city.id);
  return ranked?.score ?? null;
}

function isSame(a: CityOrPlace, b: CityOrPlace): boolean {
  if (a.kind === 'city') return b.kind === 'city' && a.city.id === b.city.id;
  return b.kind === 'place' && a.place.id === b.place.id;
}

function simplify(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}
