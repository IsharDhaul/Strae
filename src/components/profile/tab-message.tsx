import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { space } from '@/constants/layout';

type TabMessageProps = {
  title: string;
  /** One sentence */
  message: string;
  action?: { label: string; onPress: () => void };
};

/**
 * Nothing under this tab yet, and what to do about it. The same words and order as `EmptyState`
 * (DESIGN.md section 7), but it sits in the page under the tabs and doesn't fill the screen.
 */
export function TabMessage({ title, message, action }: TabMessageProps) {
  return (
    <View style={styles.message}>
      <Text type="title1" accessibilityRole="header">
        {title}
      </Text>
      <Text color="ink2" style={styles.sentence}>
        {message}
      </Text>
      {action && <Button kind="secondary" {...action} style={styles.action} />}
    </View>
  );
}

const styles = StyleSheet.create({
  message: {
    paddingTop: space.s24,
  },
  sentence: {
    marginTop: space.s12,
  },
  action: {
    marginTop: space.s20,
  },
});
