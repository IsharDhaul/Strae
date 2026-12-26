import { Image } from 'expo-image';
import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { MapPin } from 'phosphor-react-native/src/icons/MapPin';
import { Plus } from 'phosphor-react-native/src/icons/Plus';
import { X } from 'phosphor-react-native/src/icons/X';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { secondInClip, useDrafts, type Draft } from '@/components/post/drafts';
import { makeFrames, type Frame } from '@/components/post/frames';
import { playableUri } from '@/components/post/library';
import { PostHeader } from '@/components/post/post-header';
import { startPosting } from '@/components/post/posting';
import { clipRules, detailsThumbnail } from '@/components/post/sizes';
import { Tick } from '@/components/post/tick';
import { clock } from '@/components/post/words';
import { PressScale } from '@/components/ui/press-scale';
import { Row, RowGroup } from '@/components/ui/row';
import { Text } from '@/components/ui/text';
import { BackButton } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { textStyles } from '@/constants/fonts';
import { navMargin, radius, screenMargin, size, space } from '@/constants/layout';

/** Mock 6.5: the caption, where it is, the places in it, and the uploader's word that it is theirs. */
export default function DetailsScreen() {
  const { drafts } = useDrafts();
  const clip = Number(useLocalSearchParams<{ clip: string }>().clip);
  const draft = drafts[clip];
  if (!draft) return <Redirect href="/post" />;
  return <Details draft={draft} clip={clip} />;
}

function Details({ draft, clip }: { draft: Draft; clip: number }) {
  const { bottom } = useSafeAreaInsets();
  const { drafts, update } = useDrafts();
  const picture = useCover(draft);
  const { video, caption, city, places, confirmed } = draft;
  const change = (changes: Parameters<typeof update>[1]) => update(video.id, changes);
  const find = (what: 'city' | 'place') =>
    router.push({ pathname: '/post/find', params: { clip, what } });

  const missing = [
    caption.trim() === '' && 'a caption',
    city === null && 'where it is',
    !confirmed && 'your word that you filmed it',
  ].filter((part) => part !== false);
  const isLast = clip === drafts.length - 1;

  const goOn = () => {
    if (!isLast) {
      router.push({ pathname: '/post/trim', params: { clip: clip + 1 } });
      return;
    }
    startPosting(drafts);
    // Going back from here must not reach clips that are already on their way.
    router.dismissAll();
    router.replace('/post/posting');
  };

  return (
    <View style={styles.screen}>
      <PostHeader
        left={<BackButton />}
        title="Details"
        subtitle={drafts.length > 1 ? `Clip ${clip + 1} of ${drafts.length}` : undefined}
        action={{
          label: isLast ? 'Post' : 'Next',
          disabled: missing.length > 0,
          accessibilityHint: missing.length > 0 ? `Still needs ${missing.join(', ')}` : undefined,
          onPress: goOn,
        }}
      />
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: bottom + space.s24 }}>
        <View style={styles.top}>
          <Image source={picture} contentFit="cover" style={styles.thumbnail} />
          <View style={styles.caption}>
            <Text type="footnote" color="ink3">
              Caption
            </Text>
            <TextInput
              accessibilityLabel="Caption"
              value={caption}
              onChangeText={(text) => change({ caption: text })}
              maxLength={clipRules.maxCaption}
              multiline
              scrollEnabled={false}
              placeholder="What’s in the clip"
              placeholderTextColor={colors.ink3}
              selectionColor={colors.tide}
              style={styles.input}
            />
            <Text type="footnote" color="ink3" style={styles.count}>
              {caption.length} of {clipRules.maxCaption}
            </Text>
          </View>
        </View>

        <Label words="Where" />
        <RowGroup style={styles.group}>
          <PressScale accessibilityLabel={city ? `Where: ${city.name}. Change` : 'Add a city'} onPress={() => find('city')}>
            <Row
              leading={<MapPin size={size.iconSmall} color={colors.ink} />}
              title={city ? `${city.name}, ${city.country}` : 'Add a city'}
              subtitle={
                city
                  ? 'Typed by you. The video’s own location data is removed'
                  : 'The video’s own location data is removed'
              }
            />
          </PressScale>
        </RowGroup>

        <Label words="Places in this clip" />
        <RowGroup style={styles.group}>
          {[
            ...places.map(({ place, second }) => (
              <Row
                key={place.id}
                title={place.name}
                subtitle={`at ${clock(secondInClip(draft, second))}`}
                trailing={
                  <PressScale
                    accessibilityLabel={`Remove ${place.name}`}
                    onPress={() => change({ places: places.filter((other) => other.place.id !== place.id) })}
                    style={styles.remove}>
                    <X size={size.chevron} color={colors.ink2} />
                  </PressScale>
                }
              />
            )),
            <PressScale key="add" accessibilityLabel="Add a place" onPress={() => find('place')}>
              <Row leading={<Plus size={size.iconSmall} color={colors.ink} />} title="Add a place" />
            </PressScale>,
          ]}
        </RowGroup>

        <RowGroup style={[styles.group, styles.word]}>
          <PressScale
            accessibilityRole="checkbox"
            accessibilityLabel="I filmed this myself, and anyone shown close up agreed to it"
            aria-checked={confirmed}
            onPress={() => {
              if (Platform.OS !== 'web') void impactAsync(ImpactFeedbackStyle.Light);
              change({ confirmed: !confirmed });
            }}>
            <Row
              title="I filmed this myself"
              subtitle="And anyone shown close up agreed to it"
              trailing={<Tick on={confirmed} />}
            />
          </PressScale>
        </RowGroup>
      </ScrollView>
    </View>
  );
}

function Label({ words }: { words: string }) {
  return (
    <Text type="footnote" color="ink3" accessibilityRole="header" style={styles.label}>
      {words}
    </Text>
  );
}

/** The chosen cover. Until it is drawn, and if it can't be, the library's own thumbnail. */
function useCover({ video, cover, start }: Draft): Frame | null {
  const [picture, setPicture] = useState<Frame | null>(video.picture);
  const second = cover ?? start;

  useEffect(() => {
    let current = true;
    playableUri(video)
      .then((uri) => makeFrames(uri, [second]))
      .then(
        ([frame]) => current && setPicture(frame),
        (error) => console.warn('The cover could not be drawn', error),
      );
    return () => {
      current = false;
    };
  }, [video, second]);

  return picture;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  top: {
    flexDirection: 'row',
    gap: space.s12,
    paddingTop: space.s8,
    paddingHorizontal: screenMargin,
  },
  thumbnail: {
    ...detailsThumbnail,
    borderRadius: radius.field,
    backgroundColor: colors.s1,
  },
  caption: {
    flex: 1,
    paddingTop: space.s12,
  },
  input: {
    ...textStyles.body,
    minHeight: textStyles.body.lineHeight! * 2,
    padding: 0,
    color: colors.ink,
    // Both, or a browser draws its own ring.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  count: {
    marginTop: space.s12,
    paddingTop: space.s8,
    borderTopWidth: size.hairline,
    borderColor: colors.line,
  },
  label: {
    marginTop: space.s24,
    marginBottom: space.s8,
    marginLeft: navMargin + space.s16,
  },
  group: {
    marginHorizontal: navMargin,
  },
  word: {
    marginTop: space.s24,
  },
  remove: {
    width: size.touch,
    height: size.touch,
    // The cross lines up with the edge of the row, while its touch area reaches past it.
    marginRight: -(size.touch - size.chevron) / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
