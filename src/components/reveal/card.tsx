// The caption at the foot of the map (4.17 to 4.19). It rises 24 pt when what it says changes.

import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { ModeIcon } from '@/components/reveal/mode-icon';
import type { Card } from '@/components/reveal/scenes';
import { Thumbnail } from '@/components/trips/photo';
import { Glass } from '@/components/ui/glass';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size, space } from '@/constants/layout';
import { springConfig, springs } from '@/constants/motion';

const RISE = 24;

/** Give it a new `key` for each new card, so it rises again. */
export function RevealCard({ card }: { card: Card }) {
  const rise = useSharedValue(0);

  useEffect(() => {
    rise.set(withSpring(1, springConfig(springs.smooth)));
  }, [rise]);

  const style = useAnimatedStyle(() => ({ opacity: rise.get(), transform: [{ translateY: (1 - rise.get()) * RISE }] }));

  return (
    <Animated.View style={style} accessibilityLiveRegion="polite">
      <Glass kind="raised" radius={radius.card} style={styles.card}>
        {card.kind === 'stop' ? (
          <View style={styles.row}>
            <Thumbnail photo={card.photo} />
            <View style={styles.words}>
              <Text type="footnote" color="ink3">
                {card.over}
              </Text>
              <Text type="headline">{card.title}</Text>
              <Text type="subhead" color="ink2">
                {card.detail}
              </Text>
            </View>
          </View>
        ) : (
          <>
            <View style={styles.row}>
              <ModeIcon mode={card.mode} size={size.icon} color="ink" />
              <View style={styles.words}>
                <Text type="headline">{card.title}</Text>
                <Text type="subhead" color="ink2">
                  {card.detail}
                </Text>
              </View>
            </View>
            <View style={styles.facts}>
              {card.facts.map(([label, value]) => (
                <View key={label} accessible style={styles.fact}>
                  <Text type="footnote" color="ink2" style={styles.label}>
                    {label}
                  </Text>
                  <Text type="footnoteStrong">{value}</Text>
                </View>
              ))}
            </View>
          </>
        )}
      </Glass>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space.s16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
  },
  words: {
    flex: 1,
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: space.s4,
    marginTop: space.s12,
    paddingTop: space.s12,
    borderTopWidth: size.hairline,
    borderTopColor: colors.line,
  },
  fact: {
    width: '48%',
    flexDirection: 'row',
    gap: space.s8,
  },
  label: {
    flex: 1,
  },
});
