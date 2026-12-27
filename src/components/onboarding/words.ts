import { MILES_AROUND_HOME } from '@/lib/home';
import { DataError, type CodeAddress, type Day, type FailureReason } from '@/lib/shapes';

/** The ten digits of a US number, however it was typed or filled in. */
export function usDigits(text: string): string {
  const digits = text.replace(/\D/g, '');
  return (digits.length > 10 && digits.startsWith('1') ? digits.slice(1) : digits).slice(0, 10);
}

/** "(617) 555-0142", or as much of it as there is. */
export function usNumber(digits: string): string {
  if (digits.length === 0) return '';
  if (digits.length <= 3) return `(${digits}`;
  const start = `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}`;
  return digits.length <= 6 ? start : `${start}-${digits.slice(6)}`;
}

/** Area codes and the three digits after them never start with 0 or 1. */
export function isUsNumber(digits: string): boolean {
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(digits);
}

/** Only catches slips. The code is what proves the address. */
export function isEmail(text: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);
}

export function sentTo(address: CodeAddress): string {
  return address.kind === 'phone' ? usNumber(usDigits(address.phone)) : address.email;
}

/** In UTC, like the server, which has the last word. */
export function hasTurned(age: number, birthDate: Day): boolean {
  return `${Number(birthDate.slice(0, 4)) + age}${birthDate.slice(4)}` <= new Date().toISOString().slice(0, 10);
}

export function reasonOf(error: unknown): FailureReason {
  if (error instanceof DataError) return error.reason;
  console.error(error);
  return 'failed';
}

/** For the reasons that mean the same on every step. `otherwise` covers the rest. */
export function problemWith(error: unknown, otherwise: string): string {
  switch (reasonOf(error)) {
    case 'offline':
      return 'There is no connection. Try again once you’re back online.';
    case 'too-many-tries':
      return 'Too many tries for now. Wait a few minutes, then try again.';
    case 'signed-out':
      return 'Your sign-in ran out. Go back and start again.';
    default:
      return otherwise;
  }
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function shortDay(day: Day, parts: 'day' | 'month' | 'year' = 'year'): string {
  const [year, month, date] = day.split('-').map(Number);
  if (parts === 'day') return `${date}`;
  return parts === 'month' ? `${date} ${months[month - 1]}` : `${date} ${months[month - 1]} ${year}`;
}

/** "3 to 11 Apr 2025", saying the month and year twice only when they differ. */
export function tripDates(first: Day, last: Day): string {
  if (first === last) return shortDay(last);
  const parts = first.slice(0, 7) === last.slice(0, 7) ? 'day' : first.slice(0, 4) === last.slice(0, 4) ? 'month' : 'year';
  return `${shortDay(first, parts)} to ${shortDay(last)}`;
}

/** "Dec 2021" */
export function monthOf(day: Day): string {
  return `${months[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
}

export function howMany(number: number, one: string, many = `${one}s`): string {
  return `${number.toLocaleString('en-US')} ${number === 1 ? one : many}`;
}

const small = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

/** A number that starts a sentence. */
export function spelled(number: number): string {
  return small[number] ?? number.toLocaleString('en-US');
}

/** 1st, 2nd, 3rd, 11th */
export function place(number: number): string {
  const ending = number % 100 >= 11 && number % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][number % 10] ?? 'th');
  return `${number}${ending}`;
}

/** For a city picked by name that home already covers (PRD rule 20). */
export function tooNearHome(city: string): string {
  return `${city} is within ${MILES_AROUND_HOME} miles of home, so it isn’t counted.`;
}
