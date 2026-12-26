import { DateTimePicker } from '@expo/ui/community/datetime-picker';

import { localDay } from '@/lib/dates';
import type { Day } from '@/lib/shapes';

export type DateWheelProps = {
  day: Day;
  onChange: (day: Day) => void;
  /** The server refuses anything outside these */
  first: Day;
  last: Day;
};

// Midday, so no change of clocks can move it to the day before.
const toDate = (day: Day) => new Date(`${day}T12:00:00`);

/** The phone's own date wheel. It ticks by itself as it turns. */
export function DateWheel({ day, onChange, first, last }: DateWheelProps) {
  return (
    <DateTimePicker
      mode="date"
      display="spinner"
      themeVariant="dark"
      value={toDate(day)}
      minimumDate={toDate(first)}
      maximumDate={toDate(last)}
      onValueChange={(_, date) => onChange(localDay(date.toISOString()))}
    />
  );
}
