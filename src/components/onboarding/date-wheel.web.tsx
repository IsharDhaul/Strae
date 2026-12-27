import { colors } from '@/constants/colors';

import type { DateWheelProps } from './date-wheel';
import { field } from './sizes';

/** A browser has no date wheel. This is only for checking the screens there. */
export function DateWheel({ day, onChange, first, last }: DateWheelProps) {
  return (
    <input
      type="date"
      aria-label="Birth date"
      defaultValue={day}
      min={first}
      max={last}
      onChange={(event) => event.target.value && onChange(event.target.value)}
      style={{ ...field.value, height: field.height, color: colors.ink, background: colors.s2, border: 0, colorScheme: 'dark' }}
    />
  );
}
