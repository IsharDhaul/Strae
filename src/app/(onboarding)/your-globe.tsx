import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { Counts } from '@/components/onboarding/counts';
import { GlobePage } from '@/components/onboarding/globe-page';
import { getMine, type Mine } from '@/components/onboarding/mine';
import { spins } from '@/components/onboarding/sizes';
import { useHome } from '@/components/onboarding/use-home';
import { useSaveStep } from '@/components/onboarding/use-save-step';
import { place } from '@/components/onboarding/words';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useEntry } from '@/hooks/use-entry';
import { getHomeScroll } from '@/lib/data/globe';
import type { HomeScroll } from '@/lib/shapes';

/** 1.26, the end. The globe is theirs to turn, and entering opens Home. */
export default function YourGlobeScreen() {
  const { account } = useEntry();
  const home = useHome();
  const { save, working, problem } = useSaveStep();
  const [mine, setMine] = useState<Mine | null>(null);
  const [standing, setStanding] = useState<HomeScroll['standing']>(null);

  useEffect(() => {
    if (home === undefined) return;
    let isHere = true;
    getMine(home).then(
      (all) => {
        if (isHere) setMine(all);
      },
      (error) => console.warn('The globe could not be read', error),
    );
    // Only people who arrive with friends have a place among them.
    getHomeScroll().then(
      (scroll) => {
        if (isHere) setStanding(scroll.standing);
      },
      (error) => console.warn('The standing could not be read', error),
    );
    return () => {
      isHere = false;
    };
  }, [home]);

  const isEmpty = mine?.totals.cities === 0;

  return (
    <GlobePage
      globe={{ at: 'end', data: mine?.data, home, facing: mine?.facing, plane: true, names: 0, spin: spins.slow, interactive: true }}
      problem={problem}
      footer={
        <Button label="Enter Strae" working={working} onPress={() => void save({ onboardingStep: 'done' }, () => {})} />
      }>
      <Text type="title1" accessibilityRole="header" style={styles.center}>
        {isEmpty ? 'Your globe starts here' : 'This is where you’ve been'}
      </Text>
      {mine && <Counts {...mine.totals} />}
      {standing && (
        <Text type="subhead" color="ink2" style={styles.center}>
          {among(standing, account?.id)}
        </Text>
      )}
    </GlobePage>
  );
}

/** "3rd of 4 among Maya, Jonah and Tess." With more friends than fit, no names. */
function among({ position, outOf, nearest }: NonNullable<HomeScroll['standing']>, myId?: string): string {
  const names = nearest.filter(({ person }) => person.id !== myId).map(({ person }) => person.name);
  const start = `${place(position)} of ${outOf} among`;
  if (names.length !== outOf - 1) return `${start} your friends.`;
  return `${start} ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`}.`;
}

const styles = StyleSheet.create({
  center: {
    textAlign: 'center',
  },
});
