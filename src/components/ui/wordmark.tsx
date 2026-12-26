import { Text } from 'react-native';

import { colors } from '@/constants/colors';
import { brandTextStyle } from '@/constants/fonts';
import { wordmarkSize } from '@/constants/type';

export function Wordmark() {
  return (
    <Text
      accessibilityLabel="Strae"
      accessibilityRole="header"
      allowFontScaling={false}
      style={[brandTextStyle(wordmarkSize), { color: colors.ink }]}>
      stræ
    </Text>
  );
}
