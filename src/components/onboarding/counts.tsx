import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { Text } from '@/components/ui/text';
import { space } from '@/constants/layout';
import { timings } from '@/constants/motion';

import { count } from './sizes';

export type Totals = {
  cities: number;
  countries: number;
  /** Null when it can't be known, such as for places added with no dates. Shown as a dash */
  daysAway: number | null;
};

/** The three numbers under the globe. They roll up when they change. */
export function Counts({ cities, countries, daysAway }: Totals) {
  return (
    <View style={styles.counts}>
      <Count value={cities} label={cities === 1 ? 'city' : 'cities'} />
      <Count value={countries} label={countries === 1 ? 'country' : 'countries'} />
      <Count value={daysAway} label={daysAway === 1 ? 'day away' : 'days away'} />
    </View>
  );
}

function Count({ value, label }: { value: number | null; label: string }) {
  const shown = useRollUp(value ?? 0);
  return (
    <View
      accessible
      accessibilityLabel={value === null ? `${label} not known` : `${value.toLocaleString('en-US')} ${label}`}
      style={styles.count}>
      <Text type="number" color={value === null ? 'ink3' : 'ink'} style={styles.number}>
        {value === null ? '–' : shown.toLocaleString('en-US')}
      </Text>
      <Text type="footnote" color="ink3">
        {label}
      </Text>
    </View>
  );
}

function useRollUp(to: number): number {
  const reducedMotion = useReducedMotion();
  const [shown, setShown] = useState(to);
  const from = useRef(to);
  useEffect(() => {
    const first = from.current;
    if (first === to) return;
    const startedAt = performance.now();
    let frame = requestAnimationFrame(function step() {
      const share = reducedMotion ? 1 : Math.min(1, (performance.now() - startedAt) / (timings.countRoll * 1000));
      from.current = Math.round(first + (to - first) * (1 - (1 - share) ** 3));
      setShown(from.current);
      if (share < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [reducedMotion, to]);
  return shown;
}

const styles = StyleSheet.create({
  counts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: space.s12,
    paddingHorizontal: count.inset,
  },
  count: {
    alignItems: 'center',
    minWidth: space.s56,
  },
  number: {
    fontSize: count.fontSize,
    lineHeight: count.lineHeight,
    fontVariant: ['lining-nums', 'tabular-nums'],
  },
});
