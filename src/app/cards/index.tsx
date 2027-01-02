// Make a story card (mock 6.7 to 6.11): pick what it is about, pick a style, then Send it. The
// cards and their rules are in src/components/cards/. In a development build,
// strae://cards?sample=full shows every card with made-up data.

import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { realCards, type CardsSource } from '@/components/cards/data';
import { Maker } from '@/components/cards/maker';
import { PickList, type Picked } from '@/components/cards/pick-list';
import { asSampleName, sampleCards, sampleNames, type SampleName } from '@/components/cards/sample';
import { SampleSwitch } from '@/components/profile/sample-switch';
import { useLoad, whatHappened } from '@/components/trips/use-load';
import { FailedState, LoadingShape, LoadingState } from '@/components/ui/states';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';

export default function CardsScreen() {
  const params = useLocalSearchParams<{ sample?: string }>();
  const sample = asSampleName(params.sample);
  const source = useMemo(() => (sample ? sampleCards(sample) : realCards), [sample]);
  // A fresh screen for each, so nothing made up is ever left beside what is real.
  return <CardsView key={sample ?? 'mine'} source={source} sample={sample} />;
}

function CardsView({ source, sample }: { source: CardsSource; sample: SampleName | null }) {
  const { top, bottom } = useSafeAreaInsets();
  const { data, error, reload } = useLoad(source.load);
  const [picked, setPicked] = useState<Picked | null>(null);

  if (data && picked) return <Maker source={source} data={data} picked={picked} onBack={() => setPicked(null)} />;

  return (
    <View style={styles.screen}>
      {data ? (
        <PickList data={data} sample={sample} onPick={setPicked} />
      ) : error ? (
        <View style={[styles.failed, { paddingTop: top + size.navButton + space.s40 }]}>
          <FailedState
            title={error.reason === 'signed-out' ? 'You’re signed out' : 'Your trips didn’t load'}
            message={
              error.reason === 'signed-out'
                ? 'Sign in again to make a story card. Nothing of yours is lost.'
                : whatHappened(error, 'Nothing of yours is lost.')
            }
            onRetry={() => void reload()}
          />
        </View>
      ) : (
        <LoadingState>
          <View style={[styles.loading, { paddingTop: top + size.navButton + space.s16 }]}>
            <LoadingShape width="70%" height={space.s40} />
            {[0, 1, 2, 3].map((row) => (
              <View key={row} style={styles.loadingRow}>
                <LoadingShape width={size.thumbnail} height={size.thumbnail} radius={radius.thumbnail} />
                <View style={styles.loadingWords}>
                  <LoadingShape width="60%" height={space.s16} />
                  <LoadingShape width="40%" height={space.s12} />
                </View>
              </View>
            ))}
          </View>
        </LoadingState>
      )}

      <View style={styles.bar}>
        <TopBar left={<BackButton />} />
      </View>
      {data === null && sample && (
        <View style={[styles.switch, { bottom: bottom + space.s24 }]}>
          <SampleSwitch names={sampleNames} current={sample} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    pointerEvents: 'box-none',
  },
  failed: {
    paddingHorizontal: screenMargin,
  },
  loading: {
    gap: space.s20,
    paddingHorizontal: screenMargin,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
  },
  loadingWords: {
    flex: 1,
    gap: space.s8,
  },
  switch: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});
