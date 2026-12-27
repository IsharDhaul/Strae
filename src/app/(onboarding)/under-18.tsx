import { Redirect } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useDraft } from '@/components/onboarding/draft';
import { factLabel } from '@/components/onboarding/sizes';
import { Step } from '@/components/onboarding/step';
import { useCompleteSignup } from '@/components/onboarding/use-sign-in';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { size, space } from '@/constants/layout';

const facts = [
  ['Your globe', 'Seen only by friends you approve'],
  ['Boards', 'Friends only, never campus or everyone'],
  ['Posting clips', 'Off'],
  ['Nightlife', 'Not shown'],
  ['Location', 'Never tracked'],
] as const;

/** 1.7, once, for 16 and 17. */
export default function UnderEighteenScreen() {
  const { draft } = useDraft();
  const { complete, working, problem } = useCompleteSignup();
  const { birthDate } = draft;
  // Cleared while this screen is still on its way out, or never entered.
  if (!birthDate) return <Redirect href="/welcome" />;

  return (
    <Step
      title="A few things wait until you’re 18"
      message="Everything else is the same app."
      done={0.34}
      problem={problem}
      footer={<Button label="Continue" working={working} onPress={() => complete(birthDate)} />}>
      <View style={styles.facts}>
        {facts.map(([label, value], index) => (
          <View key={label} accessible style={[styles.fact, index > 0 && styles.line]}>
            <Text type="subhead" color="ink3" style={styles.label}>
              {label}
            </Text>
            <Text type="subhead" style={styles.value}>
              {value}
            </Text>
          </View>
        ))}
      </View>
    </Step>
  );
}

const styles = StyleSheet.create({
  facts: {
    marginTop: space.s20,
  },
  fact: {
    flexDirection: 'row',
    paddingVertical: size.stackGap,
  },
  line: {
    borderTopWidth: size.hairline,
    borderColor: colors.line,
  },
  label: {
    width: factLabel,
    paddingRight: space.s8,
  },
  value: {
    flex: 1,
  },
});
