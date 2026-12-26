// The four things a screen can show in place of its content: empty, loading,
// failed and offline. DESIGN.md section 7, "States".

import { CloudSlash } from 'phosphor-react-native/src/icons/CloudSlash';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius as radii, screenMargin, size, space } from '@/constants/layout';
import { timings } from '@/constants/motion';

type Action = { label: string; onPress: () => void };

type MessageProps = {
  title: string;
  /** One sentence */
  message: string;
  action?: Action;
  secondAction?: Action;
};

function Message({ title, message, action, secondAction }: MessageProps) {
  return (
    <View>
      <Text type="title1" accessibilityRole="header">
        {title}
      </Text>
      <Text color="ink2" style={styles.message}>
        {message}
      </Text>
      {(action || secondAction) && (
        <View style={styles.actions}>
          {action && <Button {...action} />}
          {secondAction && <Button kind="secondary" {...secondAction} />}
        </View>
      )}
    </View>
  );
}

/**
 * Nothing here yet, and what to do about it. Fills the screen, a third of the way down, or close
 * under the large title with `belowTitle`, as 9.2 and 9.3 draw it.
 */
export function EmptyState({ belowTitle = false, ...props }: MessageProps & { belowTitle?: boolean }) {
  return (
    <View style={[styles.page, belowTitle && styles.belowTitle]}>
      {!belowTitle && <View style={styles.aboveEmpty} />}
      <View style={styles.empty}>
        <Message {...props} />
      </View>
    </View>
  );
}

type FailedStateProps = {
  /** What happened, such as "Venice didn't load" */
  title: string;
  /** Why, and whether anything is lost. No error code and no apology */
  message: string;
  onRetry: () => void;
  /** Another way forward, such as opening the saved copy */
  secondAction?: Action;
};

/** Sits wherever the content would have been, on a page or in a sheet. */
export function FailedState({ onRetry, ...rest }: FailedStateProps) {
  return <Message action={{ label: 'Try again', onPress: onRetry }} {...rest} />;
}

/** The quiet line above a saved copy that says how fresh it is. */
export function OfflineNotice({ message }: { message: string }) {
  return (
    <View style={styles.offline} accessibilityRole="alert">
      <CloudSlash size={size.iconSmall} color={colors.ink2} />
      <Text type="subhead" style={styles.offlineText}>
        {message}
      </Text>
    </View>
  );
}

/** Holds back the loading shapes, because under 300 ms nothing should show at all. */
export function LoadingState({ children }: { children: ReactNode }) {
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), timings.loadingDelay * 1000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View
      accessible
      accessibilityLabel="Loading"
      aria-busy
      style={!waited && styles.waiting}>
      {children}
    </View>
  );
}

type LoadingShapeProps = {
  width: DimensionValue;
  height: number;
  radius?: number;
};

/** One grey shape, the exact size of what is coming. */
export function LoadingShape({ width, height, radius = radii.thumbnail }: LoadingShapeProps) {
  return <View style={[styles.shape, { width, height, borderRadius: radius }]} />;
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    paddingHorizontal: screenMargin,
  },
  // Measured from the mock, where it is set in a little from the title above it.
  belowTitle: {
    paddingTop: space.s56 + space.s12,
    paddingHorizontal: screenMargin + space.s8,
  },
  aboveEmpty: {
    flex: 1,
  },
  empty: {
    flex: 3,
  },
  message: {
    marginTop: space.s12,
  },
  actions: {
    marginTop: space.s20,
    gap: size.stackGap,
  },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    minHeight: size.touch,
    paddingHorizontal: space.s16,
    paddingVertical: space.s8,
    borderRadius: radii.capsule,
    backgroundColor: colors.s2,
  },
  offlineText: {
    flex: 1,
  },
  waiting: {
    opacity: 0,
  },
  shape: {
    backgroundColor: colors.s1,
  },
});
