// What a search found (mock 3.2), always in the same order: places, people, clips. Or nothing, with
// the nearest real name (3.3).

import { Link, router } from 'expo-router';
import { MapPin } from 'phosphor-react-native/src/icons/MapPin';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/clip/avatar';
import { ClipStill } from '@/components/clip/clip-tile';
import { formatSecond } from '@/components/clip/words';
import { idOf, nameOf, photoOf, regionLine, whereOf } from '@/components/place/subject';
import { MatchText } from '@/components/search/match-text';
import { PlaceLink } from '@/components/search/place-link';
import { missTop, resultRow } from '@/components/search/sizes';
import type { Recent } from '@/components/search/use-recents';
import type { FoundPlace } from '@/components/search/use-search';
import { PhotoFill } from '@/components/trips/photo';
import { PressScale } from '@/components/ui/press-scale';
import { RowList } from '@/components/ui/row';
import { LoadingShape, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size, space } from '@/constants/layout';
import type { Clip, FoundPerson } from '@/lib/shapes';

type ResultsProps = {
  places: FoundPlace[];
  people: FoundPerson[];
  clips: Clip[];
  words: string;
  onOpen: (recent: Recent) => void;
};

export function Results({ places, people, clips, words, onOpen }: ResultsProps) {
  const openPerson = ({ person }: FoundPerson) => {
    onOpen({ kind: 'person', id: person.id, username: person.username });
    router.push({ pathname: '/creator/[creator]', params: { creator: person.id } });
  };
  // It opens in the feed of its city, so swiping on stays with what was searched for.
  const openClip = (clip: Clip) => {
    onOpen({ kind: 'words', words });
    router.push({ pathname: '/place/[place]/clips', params: { place: String(clip.city.id), clip: clip.id } });
  };

  return (
    <>
      {places.length > 0 && (
        <Group title="Places">
          {places.map(({ what, myScore, isComplete }) => {
            const where = what.kind === 'city' ? regionLine(what.city) : (whereOf(what) ?? 'Country');
            const line = myScore === null ? where : `${where} · you scored it ${myScore.toFixed(1)}`;
            const photo = photoOf(what);
            return (
              <PlaceLink
                key={idOf(what)}
                what={what}
                isComplete={isComplete}
                label={`${nameOf(what)}, ${line}`}
                onOpen={onOpen}
                style={styles.row}>
                <Link.AppleZoom>
                  <View style={styles.picture}>
                    {photo ? <PhotoFill photo={photo} /> : <MapPin size={size.iconSmall} color={colors.ink3} />}
                  </View>
                </Link.AppleZoom>
                <View style={styles.words}>
                  <MatchText text={nameOf(what)} query={words} />
                  <Text type="subhead" color="ink2" numberOfLines={1}>
                    {line}
                  </Text>
                </View>
              </PlaceLink>
            );
          })}
        </Group>
      )}

      {people.length > 0 && (
        <Group title="People">
          {people.map((found) => {
            const { person, clipCount, livesIn } = found;
            const clipsLine = `${clipCount.toLocaleString('en-US')} ${clipCount === 1 ? 'clip' : 'clips'}`;
            // Someone who has posted nothing is a friend, so their name says more than "0 clips".
            const line = clipCount === 0 ? person.name : [clipsLine, livesIn?.name].filter(Boolean).join(' · ');
            return (
              <PressScale
                key={person.id}
                accessibilityLabel={`@${person.username}, ${line}`}
                onPress={() => openPerson(found)}
                style={styles.row}>
                <Avatar person={person} size={size.avatar} type="footnoteStrong" />
                <View style={styles.words}>
                  <MatchText text={`@${person.username}`} query={words} />
                  <Text type="subhead" color="ink2" numberOfLines={1}>
                    {line}
                  </Text>
                </View>
              </PressScale>
            );
          })}
        </Group>
      )}

      {clips.length > 0 && (
        <Group title="Clips">
          {clips.map((clip) => {
            const by = clip.author.kind === 'person' ? `@${clip.author.person.username}` : 'From Strae';
            const line = `${by} · ${formatSecond(clip.durationSeconds)}`;
            return (
              <PressScale
                key={clip.id}
                accessibilityLabel={`${clip.caption}, clip, ${line}`}
                onPress={() => openClip(clip)}
                style={styles.row}>
                <View style={styles.picture}>
                  <ClipStill clip={clip} />
                </View>
                <View style={styles.words}>
                  <MatchText text={clip.caption} query={words} />
                  <Text type="subhead" color="ink2" numberOfLines={1}>
                    {line}
                  </Text>
                </View>
              </PressScale>
            );
          })}
        </Group>
      )}
    </>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <Text type="footnote" color="ink3" accessibilityRole="header" style={styles.groupTitle}>
        {title}
      </Text>
      <RowList>{children}</RowList>
    </View>
  );
}

type NothingFoundProps = { words: string; didYouMean: string | null; onPick: (name: string) => void };

export function NothingFound({ words, didYouMean, onPick }: NothingFoundProps) {
  return (
    <View style={styles.miss}>
      <Text type="title1" accessibilityRole="header" accessibilityLiveRegion="polite">
        Nothing for “{words}”
      </Text>
      {didYouMean === null ? (
        <Text color="ink2" style={styles.missLine}>
          Try a city, a place or a whole username.
        </Text>
      ) : (
        // The whole line can be pressed, because the name alone is too low for a finger.
        <PressScale
          accessibilityLabel={`Did you mean ${didYouMean}?`}
          hitSlop={space.s12}
          onPress={() => onPick(didYouMean)}
          style={styles.missLine}>
          <Text color="ink2">
            Did you mean <Text style={styles.link}>{didYouMean}</Text>?
          </Text>
        </PressScale>
      )}
    </View>
  );
}

export function LoadingResults() {
  return (
    <LoadingState>
      <View style={styles.groupTitle}>
        <LoadingShape width={space.s56} height={space.s12} />
      </View>
      {[0, 1, 2].map((row) => (
        <View key={row} style={styles.row}>
          <LoadingShape width={resultRow.picture} height={resultRow.picture} />
          <View style={[styles.words, styles.loadingWords]}>
            <LoadingShape width="50%" height={space.s16} />
            <LoadingShape width="35%" height={space.s12} />
          </View>
        </View>
      ))}
    </LoadingState>
  );
}

const styles = StyleSheet.create({
  groupTitle: {
    paddingTop: space.s16 + 2,
    paddingBottom: space.s4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: resultRow.gap,
    minHeight: size.row,
    paddingVertical: resultRow.padding,
  },
  picture: {
    width: resultRow.picture,
    height: resultRow.picture,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius.thumbnail,
    backgroundColor: colors.s2,
  },
  words: {
    flex: 1,
  },
  loadingWords: {
    gap: space.s8,
  },
  miss: {
    paddingTop: missTop,
    paddingHorizontal: space.s8,
  },
  missLine: {
    marginTop: space.s8,
  },
  link: {
    textDecorationLine: 'underline',
    textDecorationColor: colors.ink3,
  },
});
