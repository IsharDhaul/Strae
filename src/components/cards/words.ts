// How the cards write dates, names and numbers. Data on paper is capitals, as on a real pass.

import type { Day, Month } from '@/lib/shapes';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Sample trips say so in their name on every screen. The card's own screen says it, so the card doesn't. */
export const tripTitle = (name: string) => name.replace(/^Sample: /, '');

/** Only ever the person's own first name. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';

export const two = (value: number) => String(value).padStart(2, '0');
export const scoreOf = (score: number) => score.toFixed(1);
export const counted = (value: number) => value.toLocaleString('en-US');

/** "03 APR 25" */
export const passDay = (day: Day) => `${day.slice(8, 10)} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(2, 4)}`;
/** "03 APR 2025" */
export const receiptDay = (day: Day) => `${day.slice(8, 10)} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
/** "08 APR" */
export const shortDay = (day: Day) => `${day.slice(8, 10)} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
/** "APR 2025" */
export const monthYear = (month: Month) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
/** "April 2025" */
export const longMonth = (month: Month) => `${LONG_MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/** "03 APR 2025 TO 11 APR 2025", or the month, or nothing for a trip added without one. */
export function whenLine(dates: { from: Day; to: Day } | null, month: Month | null, day: (day: Day) => string = receiptDay): string | null {
  if (dates) return dates.from === dates.to ? day(dates.from) : `${day(dates.from)} TO ${day(dates.to)}`;
  return month ? monthYear(month) : null;
}
