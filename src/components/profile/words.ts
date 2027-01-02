// The words Profile and a friend's page write.

import { monthTitle } from '@/components/trips/words';
import type { CardStyle, Month, Timestamp, Upload, Visibility } from '@/lib/shapes';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "3" and "rd", set at two sizes. */
export function placeParts(position: number): { number: string; ending: string } {
  const teens = position % 100 >= 11 && position % 100 <= 13;
  const ending = teens ? 'th' : (['th', 'st', 'nd', 'rd'][position % 10] ?? 'th');
  return { number: String(position), ending };
}

/** "@ishar · joined November 2026" */
export const joinedLine = (username: string, month: Month) => `@${username} · joined ${monthTitle(month.slice(0, 7))}`;

/** "Apr 2025" */
export const shortMonth = (month: Month) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/** "12 Mar 2026" */
export function shortDay(moment: Timestamp): string {
  const date = new Date(moment);
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** The line under the name. The wording is 11.19's: cities, counts and scores, never dates or photos. */
export const whoCanSee: Record<Visibility, string> = {
  'only-me': 'Only you can see your globe and counts',
  friends: 'Friends see your cities, counts and scores',
  everyone: 'Everyone sees your cities, counts and scores',
};

type StatusWords = { label: string; /** Why, or what happens next */ detail: string | null; needsThem: boolean };

/** Where an upload stands, and its reason when it was turned down or taken down. */
export function statusOf({ status, statusReason }: Upload): StatusWords {
  switch (status) {
    case 'uploading':
      return { label: 'Uploading', detail: null, needsThem: false };
    case 'processing':
      return { label: 'Processing', detail: 'The video is being made ready.', needsThem: false };
    case 'in-review':
      return { label: 'In review', detail: 'A person checks every clip before it goes live.', needsThem: false };
    case 'live':
      return { label: 'Live', detail: null, needsThem: false };
    case 'rejected':
      return { label: 'Not approved', detail: statusReason ?? 'No reason was given.', needsThem: true };
    case 'removed':
      return { label: 'Removed', detail: statusReason ?? 'No reason was given.', needsThem: true };
  }
}

export const cardStyleWords: Record<CardStyle, string> = {
  'boarding-pass': 'Boarding pass',
  receipt: 'Receipt',
  route: 'Route',
  'in-four': 'In four',
  'title-card': 'Title card',
  'contact-sheet': 'Contact sheet',
  'invite-tag': 'Invite tag',
  globe: 'Your globe',
  place: 'Place card',
};
