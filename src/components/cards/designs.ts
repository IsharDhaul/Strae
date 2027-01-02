// Which story cards there are, what each one needs, which numbers it can show and how it may be
// sent. These are rules with no screen in them, and designs.test.ts checks each one.

import type { CardNumber, CardStyle } from '@/lib/shapes';

/** The eight this piece draws. `route`, the card that moves, stays in the data and is not offered. */
export type Design = Exclude<CardStyle, 'route'>;

/** About a finished trip, in the order the style picker shows them. */
export const tripDesigns = ['boarding-pass', 'receipt', 'in-four', 'title-card', 'contact-sheet'] as const;
export type TripDesign = (typeof tripDesigns)[number];

/** What a card is made from. */
export type MadeFrom = 'ended-trip' | 'trip-ahead' | 'globe' | 'place';

/** A trip that has ended makes the five trip cards, one still ahead makes only the invite tag. */
export function designsFor(from: MadeFrom): Design[] {
  switch (from) {
    case 'ended-trip':
      return [...tripDesigns];
    case 'trip-ahead':
      return ['invite-tag'];
    case 'globe':
      return ['globe'];
    case 'place':
      return ['place'];
  }
}

export const designWords: Record<Design, string> = {
  'boarding-pass': 'Pass',
  receipt: 'Receipt',
  'in-four': 'In four',
  'title-card': 'Title card',
  'contact-sheet': 'Contact sheet',
  'invite-tag': 'Invite tag',
  globe: 'Your globe',
  place: 'Place card',
};

export const PLACES_IN_FOUR = 4;
export const PHOTOS_ON_SHEET = 6;
export const PLACES_IN_CAST = 3;

/** What a finished trip has to draw on. */
export type TripHas = { rankedPlaces: number; photos: number };

/** Why this trip can't make this card yet, in words for the person, or null when it can. */
export function missingFor(design: TripDesign, has: TripHas): string | null {
  if (design === 'in-four' && has.rankedPlaces < PLACES_IN_FOUR) {
    return `In four needs ${PLACES_IN_FOUR} places you’ve ranked on this trip. This one has ${has.rankedPlaces}.`;
  }
  if (design === 'contact-sheet' && has.photos < PHOTOS_ON_SHEET) {
    return has.photos === 0
      ? `A contact sheet needs ${PHOTOS_ON_SHEET} of your own photos from this trip. Strae found none on this iPhone.`
      : `A contact sheet needs ${PHOTOS_ON_SHEET} of your own photos from this trip. Strae found ${has.photos}.`;
  }
  return null;
}

/** In the order the sheet lists them. */
export const cardNumbers = ['days', 'cities', 'miles', 'score', 'friends', 'photos', 'plan'] as const satisfies readonly CardNumber[];

export const numberWords: Record<CardNumber, { label: string; inLine: string }> = {
  days: { label: 'Days away', inLine: 'days' },
  cities: { label: 'Cities', inLine: 'cities' },
  miles: { label: 'Miles', inLine: 'miles' },
  score: { label: 'Your scores', inLine: 'scores' },
  friends: { label: 'How many friends came', inLine: 'friends' },
  photos: { label: 'Photos', inLine: 'photos' },
  plan: { label: 'Clips liked, plan and votes', inLine: 'planning' },
};

const numbersByDesign: Record<Design, CardNumber[]> = {
  'boarding-pass': ['days', 'cities', 'miles', 'score', 'friends'],
  receipt: ['days', 'score', 'photos', 'plan'],
  'in-four': ['score'],
  'title-card': ['days', 'photos'],
  'contact-sheet': ['photos'],
  'invite-tag': ['friends'],
  globe: ['days', 'cities'],
  place: [],
};

/** The numbers this card has room for. */
export const numbersOn = (design: Design): CardNumber[] => numbersByDesign[design];

/**
 * What prints: a number the card has room for, that the person left ticked, and that is known. One
 * that isn't known is left off, never shown as a zero.
 */
export function shownNumbers(design: Design, ticked: readonly CardNumber[], known: readonly CardNumber[]): CardNumber[] {
  return numbersOn(design).filter((number) => ticked.includes(number) && known.includes(number));
}

/** On the invite tag the count is of everyone going, and nobody has come along yet. */
export const numberLabel = (design: Design, number: CardNumber): string =>
  design === 'invite-tag' && number === 'friends' ? 'How many are going' : numberWords[number].label;

/** "Shows days, cities and miles", for the line above Change. */
export function showsLine(design: Design, shown: readonly CardNumber[]): string {
  const words = shown.map((number) => (design === 'invite-tag' && number === 'friends' ? 'how many are going' : numberWords[number].inLine));
  if (words.length === 0) return 'Shows no numbers';
  if (words.length === 1) return `Shows ${words[0]}`;
  return `Shows ${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

export type Way = 'instagram-story' | 'message' | 'trip-chat' | 'photos';

/**
 * The rows on Send it, in order. A story needs the Meta app ID, and the place card is not the shape
 * of a story. Under 18, a card that asks people to come along or names a place to go (the invite tag
 * and the place card) goes to Message or the trip chat only: never to a story, and not into Photos,
 * from where it could be posted.
 */
export function waysToSend(design: Design, who: { isUnder18: boolean; hasMetaAppId: boolean }): Way[] {
  const privateOnly = who.isUnder18 && (design === 'invite-tag' || design === 'place');
  if (privateOnly) return ['message', 'trip-chat'];
  const ways: Way[] = ['message', 'trip-chat', 'photos'];
  return who.hasMetaAppId && design !== 'place' ? ['instagram-story', ...ways] : ways;
}

/** In pixels. Every card is a story, but the place card, which is the shape of a link in a message. */
export const pixelsOf = (design: Design) => (design === 'place' ? { width: 1200, height: 630 } : { width: 1080, height: 1920 });
