import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { PressScale, type PressScaleProps } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors, type ColorName } from '@/constants/colors';
import { radius, size as sizes } from '@/constants/layout';
import type { TypeName } from '@/constants/type';

type Kind = 'primary' | 'secondary' | 'text' | 'destructive';
type Size = keyof typeof sizes.button;

export type ButtonProps = Omit<PressScaleProps, 'children'> & {
  /** Says what the button does */
  label: string;
  kind?: Kind;
  size?: Size;
  /** Shows a spinner in place of the label. The width does not change */
  working?: boolean;
};

const looks: Record<Kind, { fill?: ColorName; label: ColorName }> = {
  primary: { fill: 'ink', label: 'bg' },
  secondary: { fill: 's2', label: 'ink' },
  text: { label: 'ink' },
  destructive: { label: 'red' },
};

const labelTypes: Record<Size, TypeName> = {
  large: 'headline',
  medium: 'subheadStrong',
  small: 'footnoteStrong',
};

export function Button({
  label,
  kind = 'primary',
  size = 'large',
  working = false,
  disabled,
  style,
  ...rest
}: ButtonProps) {
  const look = looks[kind];
  const height = sizes.button[size];
  // The touch area reaches 44 pt even where the drawing is smaller.
  const reach = Math.max(0, (sizes.touch - height) / 2);

  return (
    <PressScale
      accessibilityLabel={label}
      aria-busy={working}
      aria-disabled={!!disabled}
      disabled={disabled}
      hitSlop={{ top: reach, bottom: reach }}
      pointerEvents={working ? 'none' : 'auto'}
      style={[
        styles.button,
        {
          minHeight: height,
          paddingHorizontal: sizes.buttonPadding[size],
          backgroundColor: look.fill && colors[look.fill],
        },
        style,
      ]}
      {...rest}>
      <Text type={labelTypes[size]} color={look.label} style={working && styles.hidden}>
        {label}
      </Text>
      {working && (
        <View style={styles.spinner}>
          <ActivityIndicator color={colors[look.label]} />
        </View>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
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
