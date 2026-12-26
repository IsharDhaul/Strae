import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Text } from '@/components/ui/text';
import { getDocument } from '@/lib/data/account';

/** Signing up accepts these, so the line has to be on screen before an account is made (R26). */
export function TermsLine({ before = '' }: { before?: string }) {
  const [failed, setFailed] = useState(false);

  const open = async (document: 'terms' | 'privacy-policy') => {
    setFailed(false);
    try {
      await openBrowserAsync((await getDocument(document)).url);
    } catch (error) {
      console.warn('A document did not open', error);
      setFailed(true);
    }
  };

  return (
    <Text type="footnote" color={failed ? 'red' : 'ink3'}>
      {failed ? 'That page didn’t open. Try again. ' : before}
      By continuing you agree to the{' '}
      <Text type="footnote" accessibilityRole="link" onPress={() => open('terms')} style={styles.link}>
        Terms
      </Text>{' '}
      and{' '}
      <Text type="footnote" accessibilityRole="link" onPress={() => open('privacy-policy')} style={styles.link}>
        Privacy Policy
      </Text>
      .
    </Text>
  );
}

const styles = StyleSheet.create({
  link: {
    textDecorationLine: 'underline',
  },
});
