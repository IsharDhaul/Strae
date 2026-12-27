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
