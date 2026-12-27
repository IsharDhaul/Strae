// The page of a city, a place or a country (mock 3.4): one photograph, the two things you can do, and
// facts about it that are yours. Opened from Search the photo is already here. A link brings only an ID.

import { Link, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { BookmarkSimple } from 'phosphor-react-native/src/icons/BookmarkSimple';
import { Export } from 'phosphor-react-native/src/icons/Export';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Shade as EdgeShade } from '@/components/clip/shade';
import { shareLink } from '@/components/clip/share';
import { Toast, useToast } from '@/components/clip/toast';
import { useLoaded } from '@/components/clip/use-loaded';
import { failureWords, reasonOf } from '@/components/clip/words';
import { PlaceClips } from '@/components/place/place-clips';
import { LoadingFacts, PlaceFacts } from '@/components/place/place-facts';
import { kindOfId, nameOf, photoOf, recall, whereOf } from '@/components/place/subject';
import { placeHero, saveWidth } from '@/components/search/sizes';
import { NewTripSheet, type Start } from '@/components/trips/new-trip-sheet';
import { PhotoFill, Shade } from '@/components/trips/photo';
import { Button } from '@/components/ui/button';
import { NavButton } from '@/components/ui/nav-button';
import { PressScale } from '@/components/ui/press-scale';
import { EmptyState, FailedState, LoadingShape, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';
import { getMainCity } from '@/lib/data/globe';
import { getPageSubject, getPlaceLink, getPlacePage } from '@/lib/data/search';
import { addWantToGo, removeWantToGo } from '@/lib/data/trips';
import { DataError, type CityOrPlace, type PageSubject } from '@/lib/shapes';

export default function PlaceScreen() {
  const { place: id } = useLocalSearchParams<{ place: string }>();
  const [known] = useState(() => recall(id));
  return known ? <PlaceView what={known} /> : <PlaceFromLink id={id} />;
}

function PlaceFromLink({ id }: { id: string }) {
  const load = useCallback(async () => {
    const kind = kindOfId(id);
    if (!kind) throw new DataError('not-found');
    return getPageSubject(kind, id);
  }, [id]);
  const { data, error, retry } = useLoaded(load);
  if (data) return <PlaceView what={data} />;
  if (error && reasonOf(error) === 'not-found') {
    return (
      <View style={styles.screen}>
        <TopBar left={<BackButton />} />
        <EmptyState
          title="This place isn’t here"
          message="The link may be wrong, or the place may be gone."
          action={{ label: 'Search places', onPress: () => router.navigate('/search') }}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {error ? (
        <>
          <TopBar left={<BackButton />} />
          <View style={styles.failed}>
            <FailedState
              title="This place didn’t load"
              message={failureWords(error, 'see this place.', 'Nothing of yours is lost.')}
              onRetry={retry}
            />
          </View>
        </>
      ) : (
        <>
          <LoadingState>
            <LoadingShape width="100%" height={placeHero.height} radius={0} />
            <View style={styles.facts}>
              <LoadingShape width="100%" height={size.button.large} radius={radius.capsule} />
            </View>
          </LoadingState>
          <View style={styles.bar}>
            <TopBar left={<BackButton />} />
          </View>
        </>
      )}
    </View>
  );
}

function PlaceView({ what }: { what: PageSubject }) {
  const { top, bottom } = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const { toast, showToast } = useToast();
  const load = useCallback(async () => {
    // Kept on the phone, and read on the phone. Without it only the distance is missing.
    const from = getMainCity().catch((error: unknown) => {
      console.warn('The main city could not be read', error);
      return null;
    });
    const [page, mainCity] = await Promise.all([getPlacePage(what), from]);
    return { page, from: mainCity?.city ?? null };
  }, [what]);
  const { data, error, retry, setData } = useLoaded(load);
  const [isScrolled, setIsScrolled] = useState(false);
  /** What the bookmark was just set to, until the server has answered */
  const [saving, setSaving] = useState<boolean | null>(null);
  const [newTrip, setNewTrip] = useState<Start | null>(null);
  const afterNewTrip = useRef<(() => void) | null>(null);

  const photo = photoOf(what) ?? data?.page.photo ?? null;
  const where = whereOf(what);
  const wantToGoId = data?.page.wantToGoId ?? null;
  const isSaved = saving ?? wantToGoId !== null;
  // Without a photo the name sits right under the buttons, so the small title takes over sooner.
  const nameEnd = photo ? placeHero.height - top - size.navButton - space.s32 : placeHero.name.lineHeight;

  const toggleSaved = async (subject: CityOrPlace) => {
    if (!data || saving !== null) return;
    const { page } = data;
    setSaving(!isSaved);
    try {
      if (wantToGoId === null) {
        const { id } = await addWantToGo(subject, { kind: 'search' });
        setData({ ...data, page: { ...page, wantToGoId: id, savedCount: page.savedCount + 1 } });
      } else {
        await removeWantToGo(wantToGoId);
        setData({ ...data, page: { ...page, wantToGoId: null, savedCount: Math.max(0, page.savedCount - 1) } });
      }
    } catch (failure) {
      showToast({ text: failureWords(failure, 'save places.', isSaved ? 'It is still saved.' : 'It wasn’t saved.') });
    } finally {
      setSaving(null);
    }
  };

  const plan = (subject: CityOrPlace) => {
    const city = subject.kind === 'city' ? subject.city : subject.place.city;
    setNewTrip(wantToGoId === null ? { from: 'city', id: String(city.id) } : { from: 'want-to-go', id: wantToGoId });
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottom + space.s24 }}
        onScroll={(event) => setIsScrolled(event.nativeEvent.contentOffset.y > nameEnd)}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}>
        <Link.AppleZoomTarget>
          <View style={photo ? styles.hero : { paddingTop: top + size.navButton }}>
            {photo && (
              <>
                <PhotoFill photo={photo} />
                <EdgeShade edge="top" height={placeHero.topShade} strength={0.5} />
                <View style={styles.heroShade}>
                  <Shade from="bottom" color="bg" opacity={1} />
                </View>
              </>
            )}
            <View style={styles.names}>
              <Text type="largeTitle" color={photo ? 'white' : 'ink'} accessibilityRole="header" style={placeHero.name}>
                {nameOf(what)}
              </Text>
              {where !== null && <Text color={photo ? 'white' : 'ink2'}>{where}</Text>}
            </View>
          </View>
        </Link.AppleZoomTarget>

        {/* A country can be opened, but not planned or saved. */}
        {what.kind !== 'country' && (
          <View style={styles.actions}>
            <Button label="Plan a trip here" onPress={() => plan(what)} style={styles.plan} />
            <PressScale
              accessibilityLabel="Want to go"
              aria-selected={isSaved}
              // Until we know whether it is saved, a tap could do the opposite of what it says.
              disabled={!data}
              onPress={() => void toggleSaved(what)}
              style={styles.save}>
              <BookmarkSimple size={size.iconSmall} color={colors.ink} weight={isSaved ? 'fill' : 'regular'} />
            </PressScale>
          </View>
        )}

        <View style={styles.facts}>
          {data ? (
            <PlaceFacts page={data.page} from={data.from} />
          ) : error ? (
            <FailedState
              title="The details didn’t load"
              message={failureWords(error, 'see more about this place.', 'Nothing of yours is lost.')}
              onRetry={retry}
            />
          ) : (
            <LoadingFacts />
          )}
        </View>

        <PlaceClips what={what} />
        {photo?.credit && (
          <Text type="caption" color="ink3" style={styles.credit}>
            Photo: {photo.credit}
          </Text>
        )}
      </ScrollView>

      <View style={styles.bar}>
        {isScrolled && (
          <>
            <Shade from="top" color="bg" opacity={1} />
            <View style={[styles.smallTitle, { top }]}>
              <Text type="headline" numberOfLines={1}>
                {nameOf(what)}
              </Text>
            </View>
          </>
        )}
        <TopBar
          left={<BackButton />}
          right={
            <NavButton
              label={`Share ${nameOf(what)}`}
              icon={<Export size={size.iconSmall} color={colors.ink} />}
              onPress={() => void shareLink(getPlaceLink(what), showToast)}
            />
          }
        />
      </View>

      <NewTripSheet
        start={isFocused ? newTrip : null}
        onClose={() => setNewTrip(null)}
        onClosed={() => {
          const next = afterNewTrip.current;
          afterNewTrip.current = null;
          next?.();
        }}
        onSaved={(tripId, opensTrip) => {
          afterNewTrip.current = () => {
            router.navigate('/trips');
            if (opensTrip) router.push({ pathname: '/trips/[trip]', params: { trip: tripId } });
          };
          setNewTrip(null);
        }}
      />
      <Toast toast={toast} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  failed: {
    marginTop: space.s56,
    paddingHorizontal: screenMargin,
  },
  hero: {
    minHeight: placeHero.height,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    backgroundColor: colors.s2,
  },
  heroShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: placeHero.bottomShade,
    pointerEvents: 'none',
  },
  names: {
    paddingTop: space.s12,
    paddingHorizontal: screenMargin,
    paddingBottom: space.s20,
  },
  actions: {
    flexDirection: 'row',
    gap: space.s8,
    marginTop: space.s4,
    paddingHorizontal: screenMargin,
  },
  plan: {
    flex: 1,
  },
  save: {
    width: saveWidth,
    minHeight: size.button.large,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.s2,
  },
  facts: {
    marginTop: space.s12 + 2,
    paddingHorizontal: screenMargin,
  },
  credit: {
    marginTop: space.s16,
    paddingHorizontal: screenMargin,
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    pointerEvents: 'box-none',
  },
  smallTitle: {
    position: 'absolute',
    left: size.navButton + space.s32,
    right: size.navButton + space.s32,
    height: size.navButton,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
});
