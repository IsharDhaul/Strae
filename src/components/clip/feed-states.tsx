import { StyleSheet, View } from 'react-native';

import { clipLayout } from '@/components/clip/clip-layout';
import { reasonOf } from '@/components/clip/words';
import { EmptyState, FailedState, LoadingShape, LoadingState } from '@/components/ui/states';
import { colors } from '@/constants/colors';
import { radius, screenMargin, space } from '@/constants/layout';

/** Shapes where the words and actions of the first clip will be. */
export function FeedLoading({ bottomSpace }: { bottomSpace: number }) {
  return (
    <View style={styles.page}>
      <View style={[styles.loading, { bottom: bottomSpace + clipLayout.aboveDock + space.s8 }]}>
        <LoadingState>
          <View style={styles.shapes}>
            <LoadingShape width={110} height={clipLayout.addHeight} radius={radius.capsule} />
            <LoadingShape width={160} height={clipLayout.avatar} radius={radius.capsule} />
            <LoadingShape width="75%" height={space.s16} />
            <LoadingShape width="40%" height={space.s12} />
          </View>
        </LoadingState>
      </View>
    </View>
  );
}

export function FeedFailed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <View style={[styles.page, styles.failed]}>
      <FailedState
        title="Clips didn’t load"
        message={
          reasonOf(error) === 'offline'
            ? 'You’re offline. Your likes and trips are safe.'
            : 'Something went wrong on the way. Your likes and trips are safe.'
        }
        onRetry={onRetry}
      />
    </View>
  );
}

export function FeedEmpty({ isFollowing, onForYou }: { isFollowing: boolean; onForYou?: () => void }) {
  return (
    <View style={styles.page}>
      {isFollowing ? (
        <EmptyState
          title="Nobody’s clips yet"
          message="Follow someone from one of their clips and the rest show up here."
          action={onForYou && { label: 'Watch For You', onPress: onForYou }}
        />
      ) : (
        <EmptyState title="No clips yet" message="New clips show up here as they are posted." />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  loading: {
    position: 'absolute',
    left: clipLayout.margin,
    right: clipLayout.railSpace,
  },
  shapes: {
    gap: space.s12,
  },
  failed: {
    justifyContent: 'center',
    paddingHorizontal: screenMargin,
  },
});
