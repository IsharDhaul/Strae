import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size, space } from '@/constants/layout';

type IconButtonProps = {
  label: string;
  icon: ReactNode;
  kind: 'primary' | 'secondary';
  onPress: () => void;
  disabled?: boolean;
  working?: boolean;
};

/** The large Button with an icon before its words. The shared Button has no place for one yet. */
export function IconButton({ label, icon, kind, onPress, disabled = false, working = false }: IconButtonProps) {
  const isPrimary = kind === 'primary';
  return (
    <PressScale
      accessibilityLabel={label}
      aria-busy={working}
      aria-disabled={disabled}
      disabled={disabled}
      pointerEvents={working ? 'none' : 'auto'}
      onPress={onPress}
      style={[styles.button, { backgroundColor: isPrimary ? colors.ink : colors.s2 }]}>
      <View style={[styles.words, working && styles.hidden]}>
        {icon}
        <Text type="headline" color={isPrimary ? 'bg' : 'ink'}>
          {label}
        </Text>
      </View>
      {working && (
        <View style={styles.spinner}>
          <ActivityIndicator color={isPrimary ? colors.bg : colors.ink} />
        </View>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: size.button.large,
    paddingHorizontal: size.buttonPadding.large,
    borderRadius: radius.capsule,
  },
  words: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
  },
  hidden: {
    opacity: 0,
  },
  spinner: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
