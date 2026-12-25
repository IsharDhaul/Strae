import { Text as NativeText, type TextProps as NativeTextProps } from 'react-native';

import { colors, type ColorName } from '@/constants/colors';
import { textStyles } from '@/constants/fonts';
import type { TypeName } from '@/constants/type';

export type TextProps = NativeTextProps & {
  /** A style from DESIGN.md section 3 */
  type?: TypeName;
  color?: ColorName;
};

/** All text in the app. Scales with the text size set on the phone. */
export function Text({ type = 'body', color = 'ink', style, ...rest }: TextProps) {
  return <NativeText style={[textStyles[type], { color: colors[color] }, style]} {...rest} />;
}
