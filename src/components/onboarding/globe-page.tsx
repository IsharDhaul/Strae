// The steps where the globe is the point: the photo import and the last one. Words are centred
// under it, and the globe can be turned where the step allows it.

import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { screenMargin, space } from '@/constants/layout';

import { GlobePlace, type GlobePlaceProps } from './globe-place';
import { useGlobePlace } from './globe-stage';
import { textInset } from './sizes';
import { StepHeader } from './step-header';

type GlobePageProps = {
  globe: GlobePlaceProps;
  done?: number;
  canGoBack?: boolean;
  problem?: string | null;
  children: ReactNode;
  footer?: ReactNode;
};

export function GlobePage({ globe, done, canGoBack = false, problem, children, footer }: GlobePageProps) {
  const { bottom } = useSafeAreaInsets();
  const { words } = useGlobePlace(globe.at);
  return (
    <View style={styles.screen}>
      <GlobePlace {...globe} />
      <View pointerEvents="box-none" style={[styles.top, { height: words }]}>
        {(done !== undefined || canGoBack) && <StepHeader done={done} canGoBack={canGoBack} />}
      </View>
      <ScrollView alwaysBounceVertical={false} contentContainerStyle={styles.content} style={styles.fill}>
        {children}
        {!!problem && (
          <Text type="subhead" color="red" accessibilityRole="alert" style={styles.center}>
            {problem}
          </Text>
        )}
      </ScrollView>
      {footer !== undefined && <View style={[styles.footer, { paddingBottom: bottom + space.s8 }]}>{footer}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg2,
  },
  top: {
    pointerEvents: 'box-none',
  },
  fill: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    gap: space.s20,
    paddingHorizontal: screenMargin + textInset,
    paddingBottom: space.s16,
  },
  center: {
    textAlign: 'center',
  },
  footer: {
    gap: space.s12,
    paddingTop: space.s8,
    paddingHorizontal: screenMargin,
  },
});
