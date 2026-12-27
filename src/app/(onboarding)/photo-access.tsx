import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { lit } from '@/components/onboarding/answers';
import { Facts } from '@/components/onboarding/facts';
import { globeOf } from '@/components/onboarding/globe-data';
import { spins } from '@/components/onboarding/sizes';
import { Step } from '@/components/onboarding/step';
import { useHome } from '@/components/onboarding/use-home';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { askForPhotos } from '@/lib/photo-import/library';

/** What the result looks like, before it is asked for. Not anyone's real trips. */
const sample = globeOf(
  [
    { id: 'europe', cities: [lit('lisbon'), lit('rome')] },
    { id: 'americas', cities: [lit('newYork'), lit('mexicoCity')] },
    { id: 'japan', cities: [lit('tokyo')] },
  ],
  null,
);
const facing = { latitude: 34, longitude: -30 };

/** 1.13. Says what is read, then Apple asks. A no leads to adding places by hand. */
export default function PhotoAccessScreen() {
  const home = useHome();
  const [asking, setAsking] = useState(false);
  // Home stays on the phone it was set on. Without it, nothing near home could be left out.
  if (home === null) return <Redirect href="/home-area" />;

  const ask = async () => {
    setAsking(true);
    const access = await askForPhotos().catch((error) => {
      console.warn('The photo library did not answer', error);
      return 'refused' as const;
    });
    setAsking(false);
    router.push(access === 'refused' ? '/places-by-hand' : '/photo-import');
  };

  return (
    <Step
      title="Your past trips are already in your photos"
      done={0.88}
      globe={{ at: 'small', data: sample, facing, names: 0, spin: spins.slow }}
      footer={
        <>
          <Button label="Continue" disabled={!home} working={asking} onPress={() => void ask()} />
          <Text type="footnote" color="ink3" style={{ textAlign: 'center' }}>
            iOS will ask next. Any answer works.
          </Text>
        </>
      }>
      <Facts
        facts={[
          ['Reads', 'The date and place of each photo'],
          ['Never reads', 'The photos themselves'],
          ['Stays', 'On this iPhone. Nothing is uploaded'],
          ['Skips', home ? `Everything near ${home.name}` : 'Everything near home'],
          ['Shows', 'Nobody, until you choose'],
        ]}
      />
    </Step>
  );
}
