// Search and place pages. Sample data until B11 makes it real. Finding a city by name, for home
// or a past trip, is not here: it happens on the phone, from the list in src/lib/cities/ (B2).

import type { CityOrPlace, PageSubject, PlacePage, SearchResults, SearchStart } from '../shapes';
import { ana, sampleCreator, samplePeople } from '../sample/people';
import { kyoto, oaxaca, sampleBestMonths, sampleCities, samplePlaces, senhoraDoMonte } from '../sample/places';
import { notBlocked, state } from '../sample/state';
import { respond, samplePhoto } from '../sample/tools';
import { visitsIn } from '../sample/visits';

/** `cityId` keeps places and clips to one city: "Search Venice". People are left out then. */
export async function search(text: string, cityId: number | null = null): Promise<SearchResults> {
  const wanted = simplify(text);
  const matches = (name: string) => wanted !== '' && simplify(name).includes(wanted);
  const places: CityOrPlace[] = [
    ...sampleCities.filter((city) => cityId === null && matches(city.name)).map((city) => ({ kind: 'city' as const, city })),
    ...samplePlaces
      .filter((place) => (cityId === null || place.city.id === cityId) && matches(place.name))
      .map((place) => ({ kind: 'place' as const, place })),
  ];
  return respond({
    places: places.map((what) => ({ what, myScore: scoreOf(what) })),
    people: (cityId === null ? notBlocked(samplePeople) : [])
      .filter((person) => matches(person.name) || matches(person.username))
      .map((person) => ({
        person,
        clipCount: state.clips.filter(({ author }) => author.kind === 'person' && author.person.id === person.id).length,
        livesIn: person.id === sampleCreator.person.id ? sampleCreator.livesIn : null,
      })),
    clips: state.clips.filter(
      (clip) => (cityId === null || clip.city.id === cityId) && (matches(clip.caption) || matches(clip.city.name)),
    ),
    // The sample knows one typo, so the "did you mean" screen can be built.
    didYouMean: wanted === 'lisbom' ? 'Lisbon' : null,
  });
}

/** What Search shows before anything is typed. */
export async function getSearchStart(): Promise<SearchStart> {
  return respond({
    savedThisWeek: [
      { what: { kind: 'city', city: oaxaca }, peopleCount: 214 },
      { what: { kind: 'place', place: senhoraDoMonte }, peopleCount: 88 },
    ],
    suggestions: [{ what: { kind: 'city', city: kyoto }, why: 'Sample: Ana saved it too' }],
  });
}

/** The page's clips come from `getFeed` in feed.ts, with this city, country or place as the source. */
export async function getPlacePage(what: PageSubject): Promise<PlacePage> {
  return respond({
    what,
    photo: photoOf(what),
    bestMonths: what.kind === 'city' && what.city.id === kyoto.id ? sampleBestMonths : null,
    myScore: scoreOf(what),
    wantToGoId: state.wantToGo.find((entry) => isSame(entry.what, what))?.id ?? null,
    myVisits: what.kind === 'country' ? visitsIn(what.countryCode) : null,
    friends: [{ person: ana, reaction: 'loved', score: 8.8 }],
    savedCount: 31,
    clipCount: state.clips.filter(({ city, places }) => {
      if (what.kind === 'country') return city.countryCode === what.countryCode;
      return what.kind === 'city' ? city.id === what.city.id : places.some(({ place }) => place.id === what.place.id);
    }).length,
  });
}

/** The link behind Share on a city's, country's or place's page. */
export async function getPlaceLink(what: PageSubject): Promise<{ url: string }> {
  const id = what.kind === 'city' ? what.city.id : what.kind === 'place' ? what.place.id : what.countryCode;
  return respond({ url: `https://example.com/sample-${what.kind}/${id}` });
}

function photoOf(what: PageSubject) {
  if (what.kind === 'country') return samplePhoto(what.country);
  return what.kind === 'city' ? what.city.photo : what.place.photo;
}

function scoreOf(what: PageSubject): number | null {
  const ranked = state.ranked.find(({ subject }) => {
    if (what.kind === 'city') return subject.kind === 'city' && subject.city.id === what.city.id;
    return what.kind === 'country' && subject.kind === 'country' && subject.countryCode === what.countryCode;
  });
  return ranked?.score ?? null;
}

function isSame(a: CityOrPlace, b: PageSubject): boolean {
  if (a.kind === 'city') return b.kind === 'city' && a.city.id === b.city.id;
  return b.kind === 'place' && a.place.id === b.place.id;
}

function simplify(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}
