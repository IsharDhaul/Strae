// A city, a country and a place share one page. These are the small things every way in needs to know
// about them: a name, a line under it, an address, and which of the three an ID belongs to.

import type { City, FeedSource, PageSubject } from '@/lib/shapes';

export function nameOf(what: PageSubject): string {
  if (what.kind === 'city') return what.city.name;
  return what.kind === 'place' ? what.place.name : what.country;
}

/** "Hokkaido, Japan", or only the country when the region has the city's own name. */
export function regionLine({ name, region, country }: City): string {
  return region !== null && region !== name ? `${region}, ${country}` : country;
}

/** The line under the name. A country has none. */
export function whereOf(what: PageSubject): string | null {
  if (what.kind === 'country') return null;
  if (what.kind === 'city') return what.city.country;
  const { neighborhood, city } = what.place;
  return neighborhood ? `${neighborhood}, ${city.name}` : `${city.name}, ${city.country}`;
}

export function photoOf(what: PageSubject) {
  if (what.kind === 'country') return null;
  return what.kind === 'city' ? what.city.photo : what.place.photo;
}

export function idOf(what: PageSubject): string {
  if (what.kind === 'city') return String(what.city.id);
  return what.kind === 'place' ? what.place.id : what.countryCode;
}

/** Links carry only an ID, and the three kinds never look alike. Null is an ID that can't be real. */
export function kindOfId(id: string): PageSubject['kind'] | null {
  if (/^\d{1,9}$/.test(id)) return 'city';
  if (/^[a-z]{2}$/i.test(id)) return 'country';
  return /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id) ? 'place' : null;
}

export function feedOf(kind: PageSubject['kind'], id: string): FeedSource {
  if (kind === 'city') return { kind, cityId: Number(id) };
  return kind === 'place' ? { kind, placeId: id } : { kind, countryCode: id.toUpperCase() };
}

// Whatever was tapped is already in hand, so its page can open with the photo in place instead of
// asking for it again. It lasts until the app closes, and a page opened from a link does without.
const seen = new Map<string, PageSubject>();

export const recall = (id: string) => seen.get(id) ?? null;

export function pageOf(what: PageSubject) {
  const id = idOf(what);
  return {
    href: { pathname: '/place/[place]', params: { place: id } } as const,
    remember: () => void seen.set(id, what),
  };
}
