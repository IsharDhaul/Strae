// Search before anything is typed (mock 3.1): what people saved this week, three suggestions that
// each say why, and what you saved but haven't planned. A part with nothing in it is left out.

import { Link } from 'expo-router';
import { CaretRight } from 'phosphor-react-native/src/icons/CaretRight';
import { StyleSheet, View } from 'react-native';

import { nameOf, photoOf, regionLine, whereOf } from '@/components/place/subject';
import { PlaceLink } from '@/components/search/place-link';
import { chip, resultRow, savedPhoto, sectionTop, smallPhoto, suggestionPicture } from '@/components/search/sizes';
import type { Recent } from '@/components/search/use-recents';
import { PhotoFill, Shade, Thumbnail } from '@/components/trips/photo';
import { PressScale } from '@/components/ui/press-scale';
import { RowList } from '@/components/ui/row';
import { LoadingShape, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size, space } from '@/constants/layout';
import { getSearchStart } from '@/lib/data/search';
import { getTrips, getWantToGo } from '@/lib/data/trips';
import type { CityOrPlace, SearchStart, WantToGo } from '@/lib/shapes';

/** "Suggestions that each say why", as many as the mock draws. */
const MOST_SUGGESTIONS = 3;
const MOST_WANTS = 3;
const COUNT_WORDS = ['One', 'Two', 'Three'];

type StartPage = SearchStart & { unplanned: WantToGo[] };

export async function loadStart(): Promise<StartPage> {
  const [start, wants, trips] = await Promise.all([getSearchStart(), getWantToGo(), getTrips()]);
  const planned = new Set(trips.map((trip) => trip.destination.id));
  const cityIdOf = ({ what }: WantToGo) => (what.kind === 'city' ? what.city.id : what.place.city.id);
  return { ...start, unplanned: wants.filter((want) => !planned.has(cityIdOf(want))) };
}

export const isEmpty = ({ savedThisWeek, suggestions, unplanned }: StartPage) =>
  savedThisWeek.length + suggestions.length + unplanned.length === 0;

type SearchStartProps = {
  page: StartPage;
  onOpen: (recent: Recent) => void;
  onPlan: (want: WantToGo) => void;
};

export function SearchStartSections({ page, onOpen, onPlan }: SearchStartProps) {
  const [first, ...others] = page.savedThisWeek;
  const small = others.slice(0, 2);
  const wants = page.unplanned.slice(0, MOST_WANTS);
  return (
    <>
      {first && (
        <View>
          <SectionTitle>Saved most this week</SectionTitle>
          <BigPhoto {...first} onOpen={onOpen} />
          {small.length > 0 && (
            <View style={styles.pair}>
              {small.map(({ what }, index) => (
                <SmallPhoto key={nameOf(what)} what={what} isWide={index === 0} onOpen={onOpen} />
              ))}
            </View>
          )}
        </View>
      )}

      {page.suggestions.length > 0 && (
        <View>
          <SectionTitle>For you</SectionTitle>
          <RowList>
            {page.suggestions.slice(0, MOST_SUGGESTIONS).map(({ what, why }) => (
              <PlaceLink key={nameOf(what)} what={what} label={`${nameOf(what)}, ${why}`} onOpen={onOpen} style={styles.row}>
                <Link.AppleZoom>
                  <View>
                    <Thumbnail photo={photoOf(what)} size={suggestionPicture.size} radius={suggestionPicture.radius} />
                  </View>
                </Link.AppleZoom>
                <View style={styles.words}>
                  <Text>{nameOf(what)}</Text>
                  <Text type="subhead" color="ink2">
                    {why}
                  </Text>
                </View>
                <CaretRight size={size.chevron} color={colors.ink3} weight="bold" />
              </PlaceLink>
            ))}
          </RowList>
        </View>
      )}

      {wants.length > 0 && (
        <View>
          <SectionTitle>Where next?</SectionTitle>
          <Text type="subhead" color="ink2">
            {COUNT_WORDS[wants.length - 1]} you saved but haven’t planned.
          </Text>
          <View style={styles.chips}>
            {wants.map((want) => (
              <PressScale
                key={want.id}
                accessibilityLabel={`Plan a trip to ${nameOf(want.what)}`}
                hitSlop={(size.touch - chip.height) / 2}
                onPress={() => onPlan(want)}
                style={styles.chip}>
                <Text type="subhead" numberOfLines={1} style={styles.chipWords}>
                  {nameOf(want.what)}
                </Text>
              </PressScale>
            ))}
          </View>
        </View>
      )}
    </>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text type="title2" accessibilityRole="header" style={styles.sectionTitle}>
      {children}
    </Text>
  );
}

type PhotoProps = { what: CityOrPlace; onOpen: (recent: Recent) => void };

function BigPhoto({ what, peopleCount, onOpen }: PhotoProps & { peopleCount: number }) {
  // The database counts the last seven days, so it isn't "since Monday" as the mock has it.
  const saves = `${peopleCount.toLocaleString('en-US')} ${peopleCount === 1 ? 'save' : 'saves'} this week`;
  const line = `${what.kind === 'city' ? regionLine(what.city) : whereOf(what)} · ${saves}`;
  return (
    <PlaceLink what={what} label={`${nameOf(what)}, ${line}`} onOpen={onOpen} style={styles.big}>
      <Link.AppleZoom>
        <View style={styles.bigPicture}>
          <PhotoFill photo={photoOf(what)} />
          <Shade from="bottom" color="bg3" />
          <Text type="title1" color="white" numberOfLines={1}>
            {nameOf(what)}
          </Text>
          <Text type="subhead" color="white" numberOfLines={2}>
            {line}
          </Text>
        </View>
      </Link.AppleZoom>
    </PlaceLink>
  );
}

function SmallPhoto({ what, isWide, onOpen }: PhotoProps & { isWide: boolean }) {
  return (
    <PlaceLink what={what} label={nameOf(what)} onOpen={onOpen} style={isWide ? styles.wide : styles.narrow}>
      <Link.AppleZoom>
        <View style={styles.smallPicture}>
          <PhotoFill photo={photoOf(what)} />
          <Shade from="bottom" color="bg3" />
          <Text type="headline" color="white" numberOfLines={1}>
            {nameOf(what)}
          </Text>
        </View>
      </Link.AppleZoom>
    </PlaceLink>
  );
}

export function LoadingStart() {
  return (
    <LoadingState>
      <View style={styles.loadingTitle}>
        <LoadingShape width="55%" height={space.s24} />
      </View>
      <LoadingShape width="100%" height={savedPhoto.height} radius={savedPhoto.radius} />
      <View style={styles.pair}>
        <View style={styles.wide}>
          <LoadingShape width="100%" height={smallPhoto.height} radius={radius.card} />
        </View>
        <View style={styles.narrow}>
          <LoadingShape width="100%" height={smallPhoto.height} radius={radius.card} />
        </View>
      </View>
    </LoadingState>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    paddingTop: sectionTop,
    paddingBottom: space.s8,
  },
  big: {
    borderRadius: savedPhoto.radius,
  },
  bigPicture: {
    minHeight: savedPhoto.height,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    paddingHorizontal: savedPhoto.padding,
    paddingVertical: space.s16,
    borderRadius: savedPhoto.radius,
    backgroundColor: colors.s2,
  },
  pair: {
    flexDirection: 'row',
    gap: smallPhoto.gap,
    marginTop: smallPhoto.gap,
  },
  wide: {
    flex: smallPhoto.wide,
  },
  narrow: {
    flex: 1,
  },
  smallPicture: {
    minHeight: smallPhoto.height,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    padding: smallPhoto.padding,
    borderRadius: radius.card,
    backgroundColor: colors.s2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: resultRow.gap,
    paddingVertical: resultRow.padding,
  },
  words: {
    flex: 1,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: chip.gap,
    marginTop: smallPhoto.gap,
  },
  chip: {
    maxWidth: '100%',
    minHeight: chip.height,
    justifyContent: 'center',
    paddingHorizontal: chip.padding,
    borderRadius: radius.capsule,
    borderWidth: 1,
    borderColor: colors.glassEdge,
  },
  chipWords: {
    fontWeight: '500',
  },
  loadingTitle: {
    paddingTop: sectionTop,
    paddingBottom: space.s8,
  },
});
