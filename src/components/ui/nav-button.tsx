import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Glass } from '@/components/ui/glass';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { size, space } from '@/constants/layout';

type NavButtonProps = {
  onPress: () => void;
} & (
  | { /** Read aloud by VoiceOver */ label: string; icon: ReactNode; text?: undefined }
  | { /** Written on the button */ text: string; icon?: undefined; label?: undefined }
);

/** A glass button at the top of a screen: round with an icon, or a capsule with a word. */
export function NavButton({ onPress, icon, label, text }: NavButtonProps) {
  return (
    <PressScale accessibilityLabel={label ?? text} onPress={onPress}>
      <Glass style={[styles.button, text !== undefined && styles.withText]}>
        {/* The View keeps the icon above the glass in a browser, where a bare SVG falls behind it. */}
        {text === undefined ? <View>{icon}</View> : <Text type="subheadStrong">{text}</Text>}
      </Glass>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: size.navButton,
    minHeight: size.navButton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  withText: {
    paddingHorizontal: space.s16,
  },
});
