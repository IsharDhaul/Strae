import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import { screenMargin, space } from '@/constants/layout';

type Props = { title: string; body: string };

export function MapMessage({ title, body }: Props) {
  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.body}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    gap: space.s8,
    paddingHorizontal: screenMargin,
    backgroundColor: colors.bg,
  },
  title: { color: colors.ink, fontSize: 22, fontWeight: '600' },
  body: { color: colors.ink2, fontSize: 17 },
});
