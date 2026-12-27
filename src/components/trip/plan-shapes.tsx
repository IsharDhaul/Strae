import { StyleSheet, View } from 'react-native';

import { dayTab, stopRow } from '@/components/trip/sizes';
import { LoadingShape, LoadingState } from '@/components/ui/states';
import { radius, screenMargin, space } from '@/constants/layout';

/** The plan's own layout in grey, while it loads (9.7). */
export function PlanShapes() {
  return (
    <LoadingState>
      <View style={styles.page}>
        <LoadingShape width={120} height={26} />
        <LoadingShape width={200} height={12} />
        <View style={styles.days}>
          {[0, 1, 2].map((day) => (
            <View key={day} style={styles.day}>
              <LoadingShape width="100%" height={dayTab.height} radius={radius.field} />
            </View>
          ))}
        </View>
        {[0, 1, 2].map((stop) => (
          <View key={stop} style={styles.stop}>
            <View style={styles.time}>
              <LoadingShape width={38} height={12} />
            </View>
            <LoadingShape width={stopRow.number} height={stopRow.number} radius={stopRow.number} />
            <View style={styles.words}>
              <LoadingShape width="75%" height={14} />
              <LoadingShape width="95%" height={11} />
            </View>
            <LoadingShape width={stopRow.thumbnail} height={stopRow.thumbnail} radius={stopRow.thumbnailRadius} />
          </View>
        ))}
      </View>
    </LoadingState>
  );
}

const styles = StyleSheet.create({
  page: {
    gap: space.s12,
    paddingTop: space.s4,
    paddingHorizontal: screenMargin,
  },
  days: {
    flexDirection: 'row',
    gap: dayTab.gap,
  },
  day: {
    flex: 1,
  },
  stop: {
    flexDirection: 'row',
    gap: stopRow.gap,
    paddingVertical: space.s12,
  },
  time: {
    width: stopRow.time,
    paddingTop: space.s8,
  },
  words: {
    flex: 1,
    gap: space.s8,
    paddingTop: space.s8,
  },
});
