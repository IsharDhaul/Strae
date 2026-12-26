// Days as people see them, worked out from the exact moments the server stores.
import type { Day, Timestamp } from './shapes';

/** The day it was on this phone. */
export function localDay(timestamp: Timestamp): Day {
  const date = new Date(timestamp);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, '0')}`;
}
