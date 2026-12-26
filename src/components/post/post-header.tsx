import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, type ButtonProps } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { TopBar } from '@/components/ui/top-bar';
import { size } from '@/constants/layout';

type PostHeaderProps = {
  left: ReactNode;
  title: string;
  subtitle?: string;
  /** The way forward, top right */
  action?: Pick<ButtonProps, 'label' | 'onPress' | 'disabled' | 'accessibilityHint'>;
};

/** The top of every Post a clip screen: a way back, a small title, a way forward. */
export function PostHeader({ left, title, subtitle, action }: PostHeaderProps) {
  const { top } = useSafeAreaInsets();
  return (
    <View>
      <View style={[styles.words, { top }]}>
        <Text type="headline" accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        {subtitle !== undefined && (
          <Text type="caption" color="ink2">
            {subtitle}
          </Text>
        )}
      </View>
      <TopBar left={left} right={action && <Button size="medium" style={styles.action} {...action} />} />
    </View>
  );
}

const styles = StyleSheet.create({
  words: {
    position: 'absolute',
    // Leaves room for the button on each side.
    left: size.navButton * 2.25,
    right: size.navButton * 2.25,
    height: size.navButton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: {
    minHeight: size.navButton,
  },
});
