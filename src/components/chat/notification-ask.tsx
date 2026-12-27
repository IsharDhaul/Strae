// Asking to send notifications, under the first open vote (8.1), and the one line that says what
// having them off costs (9.11).

import { BellSlash } from 'phosphor-react-native/src/icons/BellSlash';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { banner, card } from '@/components/chat/sizes';
import { Button } from '@/components/ui/button';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { navMargin, radius, size, space } from '@/constants/layout';
import { VOTE_HOURS } from '@/lib/shapes';

/** One button, because the phone's own alert is where people say no. */
export function NotificationAsk({ onContinue }: { onContinue: () => Promise<void> }) {
  const [isAsking, setIsAsking] = useState(false);
  const ask = async () => {
    setIsAsking(true);
    await onContinue();
    setIsAsking(false);
  };
  return (
    <View style={styles.card}>
      <Text type="headline">Votes close in {VOTE_HOURS} hours</Text>
      <Text type="subhead" color="ink2" style={styles.why}>
        Strae can tell you when one needs you, and nothing else unless you ask.
      </Text>
      <Button label="Continue" size="medium" working={isAsking} onPress={() => void ask()} style={styles.button} />
    </View>
  );
}

export function NotificationsOff() {
  return (
    <View style={styles.banner}>
      <BellSlash size={size.iconSmall} color={colors.ink} />
      <Text type="subhead" style={styles.words}>
        Notifications are off, so votes can close without you
      </Text>
      <PressScale
        accessibilityLabel="Turn on notifications in Settings"
        hitSlop={space.s12}
        onPress={() => void Linking.openSettings()}>
        <Text type="subheadStrong">Turn on</Text>
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginVertical: space.s8,
    marginHorizontal: navMargin,
    padding: card.padding,
    borderRadius: radius.card,
    backgroundColor: colors.s2,
  },
  why: {
    marginTop: space.s4,
  },
  button: {
    marginTop: space.s12,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: size.stackGap,
    marginHorizontal: navMargin,
    paddingHorizontal: banner.paddingX,
    paddingVertical: space.s12,
    borderRadius: banner.radius,
    backgroundColor: colors.s2,
  },
  words: {
    flex: 1,
  },
});
