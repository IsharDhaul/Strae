import { StyleSheet, View } from 'react-native';

import { bubble } from '@/components/chat/sizes';
import { LoadingShape, LoadingState } from '@/components/ui/states';
import { navMargin, space } from '@/constants/layout';

const rows = [
  { width: 210, height: 60, isMine: false },
  { width: 240, height: 60, isMine: true },
  { width: 180, height: 39, isMine: false },
  { width: 226, height: 60, isMine: false },
];

/** The chat's own layout in grey, while it loads. */
export function ChatShapes() {
  return (
    <LoadingState>
      <View style={styles.list}>
        {rows.map(({ width, height, isMine }, index) => (
          <View key={index} style={[styles.row, isMine && styles.mine]}>
            {!isMine && <LoadingShape width={bubble.avatar} height={bubble.avatar} radius={bubble.avatar} />}
            <LoadingShape width={width} height={height} radius={bubble.radius} />
          </View>
        ))}
      </View>
    </LoadingState>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: space.s16,
    paddingTop: space.s24,
    paddingHorizontal: navMargin,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: bubble.gap,
  },
  mine: {
    justifyContent: 'flex-end',
  },
});
