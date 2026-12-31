import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import { router } from 'expo-router';
import { GlobeHemisphereWest } from 'phosphor-react-native/src/icons/GlobeHemisphereWest';
import { LockSimple } from 'phosphor-react-native/src/icons/LockSimple';
import { Phone } from 'phosphor-react-native/src/icons/Phone';
import { Users } from 'phosphor-react-native/src/icons/Users';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { getMine } from '@/components/onboarding/mine';
import type { Totals } from '@/components/onboarding/counts';
import { Step } from '@/components/onboarding/step';
import { Tick } from '@/components/onboarding/tick';
import { useSaveStep } from '@/components/onboarding/use-save-step';
import { howMany } from '@/components/onboarding/words';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size, space } from '@/constants/layout';
import { useEntry } from '@/hooks/use-entry';
import type { Visibility } from '@/lib/shapes';

const icon = { size: size.icon, color: colors.ink };
const choices: { value: Visibility; title: string; says: string; picture: ReactNode }[] = [
  {
    value: 'only-me',
    title: 'Only you',
    says: 'Nobody else sees your globe or your counts',
    picture: <LockSimple {...icon} />,
  },
  {
    value: 'friends',
    title: 'Friends you approve',
    says: 'They see your cities, counts and scores. Never dates or photos',
    picture: <Users {...icon} />,
  },
  {
    value: 'everyone',
    title: 'Everyone',
    says: 'Your counts appear on public boards',
    picture: <GlobeHemisphereWest {...icon} />,
  },
];

/** 1.24 and 1.25, in the words of 11.19 and 11.20. It starts private. */
export default function WhoCanSeeScreen() {
  const { account } = useEntry();
  const { save, working, problem } = useSaveStep();
  const [visibility, setVisibility] = useState<Visibility>(account?.visibility ?? 'only-me');
  const [findable, setFindable] = useState(account?.findableByPhone ?? false);
  const [totals, setTotals] = useState<Totals | null>(null);
  const isUnder18 = account?.isUnder18 ?? true;

  useEffect(() => {
    let isHere = true;
    // Only the counts are shown to friends, so home is not needed here.
    getMine(null, { trips: {}, days: {} }).then(
      (mine) => {
        if (isHere) setTotals(mine.totals);
      },
      (error) => console.warn('The counts could not be read', error),
    );
    return () => {
      isHere = false;
    };
  }, []);

  return (
    <Step
      title="Who can see your globe?"
      message="It starts private. Change it any time in Settings."
      done={1}
      problem={problem}
      footer={
        <Button
          label="Continue"
          working={working}
          onPress={() => void save({ visibility, findableByPhone: findable }, () => router.push('/your-globe'))}
        />
      }>
      <View accessibilityRole="radiogroup" style={styles.choices}>
        {choices
          .filter(({ value }) => value !== 'everyone' || !isUnder18)
          .map(({ value, title, says, picture }, index) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: value === visibility }}
              accessibilityLabel={`${title}. ${says}`}
              onPress={() => {
                if (value === visibility) return;
                if (Platform.OS !== 'web') void impactAsync(ImpactFeedbackStyle.Light);
                setVisibility(value);
              }}
              style={[styles.row, index > 0 && styles.line]}>
              {picture}
              <View style={styles.words}>
                <Text type={value === visibility ? 'headline' : 'body'}>{title}</Text>
                <Text type="footnote" color="ink3">
                  {says}
                </Text>
              </View>
              <Tick isOn={value === visibility} />
            </Pressable>
          ))}
      </View>

      {isUnder18 ? (
        <Text type="footnote" color="ink3" style={styles.note}>
          Public boards open when you turn 18.
        </Text>
      ) : (
        account && (
          <View accessible style={styles.card}>
            <Text type="footnote" color="ink3">
              What a friend would see
            </Text>
            <View style={styles.friend}>
              <View style={styles.avatar}>
                <Text type="subheadStrong">{account.name.trim().slice(0, 2).toUpperCase()}</Text>
              </View>
              <View style={styles.words}>
                <Text type="headline" numberOfLines={1}>
                  {account.name}
                </Text>
                {totals && (
                  <Text type="subhead" color="ink2">
                    {`${howMany(totals.cities, 'city', 'cities')} · ${howMany(totals.countries, 'country', 'countries')}`}
                  </Text>
                )}
              </View>
            </View>
            <Text type="footnote" color="ink3">
              Never shown: where home is, dates, your photos.
            </Text>
          </View>
        )
      )}

      <View style={[styles.row, styles.phone]}>
        <Phone {...icon} />
        <View style={styles.words}>
          <Text>Find me by phone number</Text>
          <Text type="footnote" color="ink3">
            Only people who already have it
          </Text>
        </View>
        <Switch
          accessibilityLabel="Find me by phone number"
          accessibilityHint="Only people who already have it"
          value={findable}
          onValueChange={setFindable}
          trackColor={{ true: colors.tide2, false: colors.s3 }}
          thumbColor={colors.white}
          ios_backgroundColor={colors.s3}
        />
      </View>
      {isUnder18 && (
        <Text type="footnote" color="ink3">
          Off to begin with, because you are under 18. You can turn it on.
        </Text>
      )}
    </Step>
  );
}

const styles = StyleSheet.create({
  choices: {
    marginTop: space.s16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    minHeight: size.row,
    paddingVertical: space.s8,
  },
  line: {
    borderTopWidth: size.hairline,
    borderColor: colors.line,
  },
  words: {
    flex: 1,
  },
  note: {
    marginTop: space.s12,
  },
  card: {
    gap: space.s12,
    marginTop: space.s12,
    padding: space.s16,
    borderRadius: radius.card,
    backgroundColor: colors.s1,
  },
  friend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
  },
  avatar: {
    width: size.touch,
    height: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.s3,
  },
  phone: {
    marginTop: space.s12,
  },
});
