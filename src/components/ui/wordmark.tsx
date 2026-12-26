import { Text } from 'react-native';

import { colors } from '@/constants/colors';
import { brandTextStyle } from '@/constants/fonts';
import { wordmarkSize } from '@/constants/type';

/** At the top of Home unless a size is given. */
export function Wordmark({ size = wordmarkSize }: { size?: number }) {
  return (
    <Text
      accessibilityLabel="Strae"
      accessibilityRole="header"
      allowFontScaling={false}
      style={[brandTextStyle(size), { color: colors.ink }]}>
      stræ
    </Text>
  );
}
