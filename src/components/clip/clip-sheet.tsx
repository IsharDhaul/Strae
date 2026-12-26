// The sheets over a clip. They move like the shared Sheet in components/ui, with three differences the
// mock and iOS need: the title and the close button are optional, and `onClosed` says when the sheet
// has fully gone. iOS can't open a second sheet, or the share sheet, while the first is still leaving.

import { ArrowUpRight } from 'phosphor-react-native/src/icons/ArrowUpRight';
import { CaretRight } from 'phosphor-react-native/src/icons/CaretRight';
import { X } from 'phosphor-react-native/src/icons/X';
import { Children, Fragment, useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { clipSheet } from '@/components/clip/clip-layout';
import { mediumTap } from '@/components/clip/haptics';
import { Glass } from '@/components/ui/glass';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, sheet, size, space } from '@/constants/layout';
import { springConfig, springs, timings } from '@/constants/motion';

type ClipSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** The sheet has left the screen */
  onClosed: () => void;
  /** Leave out for a menu */
  title?: string;
  closeButton?: boolean;
  children: ReactNode;
};

export function ClipSheet(props: ClipSheetProps) {
  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={props.onClose}>
      {/* A Modal is its own window, so gestures need their own root inside it. */}
      <GestureHandlerRootView style={styles.root}>
        <Surface {...props} />
      </GestureHandlerRootView>
    </Modal>
  );
}

function Surface({ visible, onClose, onClosed, title, closeButton = false, children }: ClipSheetProps) {
  const reducedMotion = useReducedMotion();
  const { height: screenHeight } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  // How far below its resting place the sheet is, from 0 to `travel`.
  const offset = useSharedValue(0);
  const shown = useSharedValue(0);
  const throwSpeed = useSharedValue(0);
  const travel = height + size.sheetInset;
  const measured = height > 0;

  useEffect(() => {
    if (!measured) return;
    if (reducedMotion) {
      shown.set(
        withTiming(visible ? 1 : 0, { duration: timings.reducedMotionFade * 1000 }, (finished) => {
          if (finished && !visible) scheduleOnRN(onClosed);
        }),
      );
      return;
    }
    if (visible) {
      offset.set(travel);
      shown.set(1);
      offset.set(
        withSpring(0, springConfig(springs.sheet), (finished) => {
          if (finished) scheduleOnRN(mediumTap);
        }),
      );
    } else {
      offset.set(
        withSpring(
          travel,
          { ...springConfig(springs.sheet), velocity: throwSpeed.get(), overshootClamping: true },
          (finished) => {
            if (finished) scheduleOnRN(onClosed);
          },
        ),
      );
    }
    // Rows arriving while the sheet is open change `travel`, and must not replay the opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, measured, reducedMotion]);

  const pan = usePanGesture({
    // Lets taps on rows through; only a real drag moves the sheet.
    activeOffsetY: [-space.s8, space.s8],
    onUpdate: (event) => {
      'worklet';
      const y = event.translationY;
      offset.set(y > 0 ? y : y * sheet.rubberBand);
    },
    onDeactivate: (event) => {
      'worklet';
      if (event.translationY > travel * sheet.dismissShare || event.velocityY > sheet.dismissVelocity) {
        throwSpeed.set(event.velocityY);
        scheduleOnRN(onClose);
      } else {
        offset.set(withSpring(0, { ...springConfig(springs.sheet), velocity: event.velocityY }));
      }
    },
  });

  const sheetStyle = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: offset.get() }],
  }));
  const scrimStyle = useAnimatedStyle(() => ({
    opacity: shown.get() * interpolate(offset.get(), [0, travel], [1, 0], 'clamp'),
  }));
  const isMenu = title === undefined;

  return (
    <View style={styles.root}>
      <Animated.View style={[styles.scrim, scrimStyle]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.root} />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          accessibilityViewIsModal
          onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
          style={[styles.place, sheetStyle]}>
          <Glass kind="raised" radius={radius.floatingSheet} style={isMenu ? styles.menu : styles.sheet}>
            <View style={styles.grabber} />
            {!isMenu && (
              <View style={styles.header}>
                <Text type="title2" accessibilityRole="header" style={styles.title}>
                  {title}
                </Text>
                {closeButton && (
                  <PressScale
                    accessibilityLabel="Close"
                    hitSlop={(size.touch - sheet.close) / 2}
                    onPress={onClose}
                    style={styles.close}>
                    <X size={sheet.closeIcon} color={colors.ink2} weight="bold" />
                  </PressScale>
                )}
              </View>
            )}
            <ScrollView
              alwaysBounceVertical={false}
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: screenHeight * 0.7 }}>
              {children}
            </ScrollView>
          </Glass>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

type SheetRowProps = {
  title: string;
  subtitle?: string;
  /** After the subtitle, and never cut off */
  detail?: string;
  /** A picture or an icon */
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Red */
  destructive?: boolean;
  chevron?: boolean;
  /** Leaves the app for a web page */
  opensLink?: boolean;
  disabled?: boolean;
  onPress?: () => void;
};

export function SheetRow({
  title,
  subtitle,
  detail,
  leading,
  trailing,
  destructive = false,
  chevron = false,
  opensLink = false,
  disabled,
  onPress,
}: SheetRowProps) {
  const words = (
    <>
      {leading}
      <View style={styles.words}>
        <Text color={destructive ? 'red' : 'ink'} numberOfLines={1}>
          {title}
        </Text>
        {subtitle !== undefined && (
          <View style={styles.subtitle}>
            <Text type="subhead" color="ink2" numberOfLines={1} style={styles.shrinks}>
              {subtitle}
            </Text>
            {detail !== undefined && (
              <Text type="subhead" color="ink2" style={styles.keepsWidth}>
                {`\u00a0· ${detail}`}
              </Text>
            )}
          </View>
        )}
      </View>
      {chevron && <CaretRight size={size.chevron} color={colors.ink2} weight="bold" />}
      {opensLink && <ArrowUpRight size={size.iconSmall} color={colors.ink2} />}
    </>
  );
  return (
    <View style={styles.row}>
      {onPress ? (
        <PressScale
          accessibilityRole={opensLink ? 'link' : 'button'}
          accessibilityLabel={[title, subtitle, detail].filter(Boolean).join(', ')}
          disabled={disabled}
          onPress={onPress}
          style={styles.rowBody}>
          {words}
        </PressScale>
      ) : (
        <View style={styles.rowBody}>{words}</View>
      )}
      {trailing}
    </View>
  );
}

/** Rows split by hairlines. `inset` puts them on a darker card, for a menu. */
export function SheetRows({ inset = false, children }: { inset?: boolean; children: ReactNode }) {
  return (
    <View style={inset && styles.group}>
      {Children.toArray(children).map((row, index) => (
        <Fragment key={index}>
          {index > 0 && <View style={styles.hairline} />}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

export function SheetNote({ children }: { children: ReactNode }) {
  return (
    <Text type="footnote" color="ink3" style={styles.note}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scrim,
  },
  place: {
    position: 'absolute',
    left: size.sheetInset,
    right: size.sheetInset,
    bottom: size.sheetInset,
  },
  sheet: {
    paddingTop: clipSheet.paddingTop,
    paddingHorizontal: clipSheet.paddingX,
    paddingBottom: sheet.paddingBottom,
  },
  menu: {
    paddingTop: clipSheet.menuPaddingTop,
    paddingHorizontal: clipSheet.menuPaddingX,
    paddingBottom: sheet.paddingBottom,
  },
  grabber: {
    position: 'absolute',
    top: sheet.grabber.top,
    alignSelf: 'center',
    width: sheet.grabber.width,
    height: sheet.grabber.height,
    borderRadius: radius.capsule,
    backgroundColor: colors.grabber,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: space.s8,
  },
  title: {
    flex: 1,
  },
  close: {
    width: sheet.close,
    height: sheet.close,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.fill,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
  },
  rowBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: clipSheet.rowGap,
    minHeight: clipSheet.plainRow,
    paddingVertical: clipSheet.rowPadding,
  },
  words: {
    flex: 1,
  },
  subtitle: {
    flexDirection: 'row',
  },
  keepsWidth: {
    flexShrink: 0,
  },
  shrinks: {
    // The detail keeps its full width, so only this one is cut.
    flexShrink: 1,
  },
  group: {
    paddingHorizontal: space.s16,
    borderRadius: radius.card,
    backgroundColor: colors.fill,
  },
  hairline: {
    height: size.hairline,
    backgroundColor: colors.line,
  },
  note: {
    marginTop: space.s12,
  },
});
