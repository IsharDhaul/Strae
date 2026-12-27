import type { ComponentRef, ReactNode, Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { size, space } from '@/constants/layout';

import { field } from './sizes';

type FieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  /** Drawn before what is typed, such as "+1" or "@" */
  prefix?: string;
  /** At the right of the label, such as whether a username is free */
  note?: ReactNode;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

/** DESIGN.md section 7: a label, a 22 pt value and a hairline. */
export function Field({ label, prefix, note, ...input }: FieldProps) {
  return (
    <View style={styles.field}>
      <View style={styles.top}>
        <Text type="footnote" color="ink3">
          {label}
        </Text>
        {note}
      </View>
      <View style={styles.value}>
        {prefix !== undefined && (
          <Text color="ink3" style={field.value} accessibilityElementsHidden importantForAccessibility="no">
            {prefix}
          </Text>
        )}
        <TextInput
          accessibilityLabel={label}
          autoCorrect={false}
          placeholderTextColor={colors.ink3}
          selectionColor={colors.tide}
          keyboardAppearance="dark"
          style={[field.value, styles.input]}
          {...input}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    borderBottomWidth: size.hairline,
    borderColor: colors.grabber,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.s12,
  },
  value: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: field.height,
    paddingBottom: field.paddingBottom,
  },
  input: {
    flex: 1,
    // A browser gives text fields a width of their own.
    minWidth: 0,
    minHeight: field.height,
    padding: 0,
    // iOS sets text with a line height low in its box, so the field centres it by itself.
    lineHeight: undefined,
    color: colors.ink,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
});
