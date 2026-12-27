import { selectionAsync } from 'expo-haptics';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size } from '@/constants/layout';

type SegmentedProps<Value extends string> = {
  /** Read aloud before the choices */
  label: string;
  options: readonly { value: Value; label: string }[];
  /** Null before anything is chosen */
  value: Value | null;
  onChange: (value: Value) => void;
};

const inset = 2;

/** A few short choices side by side. Only one is on. */
export function Segmented<Value extends string>({ label, options, value, onChange }: SegmentedProps<Value>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.track}>
      {options.map((option) => {
        const isOn = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: isOn }}
            accessibilityLabel={`${label}, ${option.label}`}
            onPress={() => {
              if (isOn) return;
              if (Platform.OS !== 'web') void selectionAsync();
              onChange(option.value);
            }}
            style={[styles.option, isOn && styles.on]}>
            <Text type="subheadStrong" color={isOn ? 'ink' : 'ink2'} numberOfLines={1} adjustsFontSizeToFit>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: inset,
    borderRadius: radius.capsule,
    backgroundColor: colors.s1,
  },
  option: {
    flex: 1,
    minHeight: size.touch - inset * 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
  },
  on: {
    backgroundColor: colors.s3,
  },
});
