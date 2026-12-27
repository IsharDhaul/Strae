import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { answers, lit, mostAnswers } from '@/components/onboarding/answers';
import { bestView, globeOf } from '@/components/onboarding/globe-data';
import { answer, spins } from '@/components/onboarding/sizes';
import { Step } from '@/components/onboarding/step';
import { Tick } from '@/components/onboarding/tick';
import { useSaveStep } from '@/components/onboarding/use-save-step';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { size, space } from '@/constants/layout';
import { useEntry } from '@/hooks/use-entry';
import type { TravelsFor } from '@/lib/shapes';

/** 1.11, the one question that has to be answered. Each answer lights the places it leads to. */
export default function TravelsForScreen() {
  const { account } = useEntry();
  const { save, working, problem } = useSaveStep();
  const reducedMotion = useReducedMotion();
  const [chosen, setChosen] = useState<TravelsFor[]>(account?.travelStyle.travelsFor ?? []);
  const nudge = useSharedValue(0);
  const nudged = useAnimatedStyle(() => ({ transform: [{ translateX: nudge.get() }] }));

  // Under 18, nightlife is not shown anywhere in the app (R19).
  const offered = answers.filter(({ value }) => value !== 'nightlife' || !account?.isUnder18);

  const { data, facing } = useMemo(() => {
    const spots = new Set(answers.filter(({ value }) => chosen.includes(value)).flatMap(({ places }) => places));
    const places = [...spots].map(lit);
    return { data: globeOf(places.map((city) => ({ id: `${city.id}`, cities: [city] })), null), facing: bestView(places) };
  }, [chosen]);

  const toggle = (value: TravelsFor) => {
    if (chosen.includes(value)) {
      setChosen(chosen.filter((each) => each !== value));
    } else if (chosen.length < mostAnswers) {
      setChosen([...chosen, value]);
    } else {
      const quick = { duration: 60 };
      if (!reducedMotion) {
        nudge.set(withSequence(...[-6, 6, -4, 4, 0].map((x) => withTiming(x, quick))));
      }
      return;
    }
    if (Platform.OS !== 'web') void impactAsync(ImpactFeedbackStyle.Light);
  };

  return (
    <Step
      title="What do you travel for?"
      done={0.68}
      globe={{ at: 'small', data, facing, names: 5, spin: spins.slow }}
      problem={problem}
      footer={
        <Button
          label="Continue"
          disabled={chosen.length === 0}
          working={working}
          onPress={() => {
            if (!account) return;
            void save({ travelStyle: { ...account.travelStyle, travelsFor: chosen }, onboardingStep: 'with-and-pace' }, () =>
              router.push('/with-and-pace'),
            );
          }}
        />
      }>
      <Animated.View style={[styles.limit, nudged]}>
        <Text type="subhead" color="ink2">
          Up to three.
        </Text>
      </Animated.View>
      <View style={styles.answers}>
        {offered.map(({ value, title, says }, index) => {
          const isOn = chosen.includes(value);
          return (
            <Pressable
              key={value}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isOn, disabled: !isOn && chosen.length >= mostAnswers }}
              accessibilityLabel={`${title}. ${says}`}
              onPress={() => toggle(value)}
              style={[styles.answer, index > 0 && styles.line]}>
              <Text type="title2" color={isOn ? 'ink' : 'ink2'} style={styles.title}>
                {title}
              </Text>
              <Text type="footnote" color={isOn ? 'ink2' : 'ink3'} style={styles.says}>
                {says}
              </Text>
              <Tick isOn={isOn} />
            </Pressable>
          );
        })}
      </View>
    </Step>
  );
}

const styles = StyleSheet.create({
  limit: {
    marginTop: space.s8,
  },
  answers: {
    marginTop: space.s12,
  },
  answer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    minHeight: answer.height,
    paddingVertical: space.s8,
  },
  line: {
    borderTopWidth: size.hairline,
    borderColor: colors.line,
  },
  title: {
    width: answer.title,
  },
  says: {
    flex: 1,
  },
});
