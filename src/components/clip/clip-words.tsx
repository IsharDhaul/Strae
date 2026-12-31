import { router } from 'expo-router';
import { MapPin } from 'phosphor-react-native/src/icons/MapPin';
import { Plus } from 'phosphor-react-native/src/icons/Plus';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/clip/avatar';
import { clipLayout } from '@/components/clip/clip-layout';
import type { ClipActions } from '@/components/clip/clip-page';
import { StraeBadge } from '@/components/clip/strae-badge';
import { locationOf } from '@/components/clip/words';
import { pageOf } from '@/components/place/subject';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size, space } from '@/constants/layout';
import type { Clip } from '@/lib/shapes';

/** About what fits on three lines beside the actions. A caption is 150 characters at most. */
const FOLDED_LENGTH = 112;

type ClipWordsProps = {
  clip: Clip;
  actions: ClipActions;
  isOpen: boolean;
  onToggle: () => void;
};

/** Add to trip, who made the clip, what it says and where it is. */
export function ClipWords({ clip, actions, isOpen, onToggle }: ClipWordsProps) {
  const { author, caption, places } = clip;
  const isLong = caption.length > FOLDED_LENGTH;
  const firstPlace = places[0]?.place;

  return (
    <View style={styles.words}>
      <PressScale
        accessibilityLabel="Add to trip"
        hitSlop={(size.touch - clipLayout.addHeight) / 2}
        onPress={() => actions.onAddToTrip(clip)}
        style={styles.add}>
        <Plus size={14} color={colors.white} weight="bold" />
        <Text type="footnoteStrong" color="white">
          Add to trip
        </Text>
      </PressScale>

      <View style={styles.author}>
        {author.kind === 'strae' ? (
          <StraeBadge onPress={() => actions.onCredits(clip)} />
        ) : (
          <>
            <PressScale
              accessibilityLabel={`Posted by @${author.person.username}`}
              hitSlop={(size.touch - clipLayout.avatar) / 2}
              onPress={() => router.push({ pathname: '/creator/[creator]', params: { creator: author.person.id } })}
              style={styles.person}>
              <Avatar person={author.person} size={clipLayout.avatar} style={styles.avatar} />
              <Text type="footnoteStrong" color="white" numberOfLines={1} style={styles.username}>
                @{author.person.username}
              </Text>
              {author.hasCreatorBadge && (
                <Text type="caption" color="ink2">
                  Creator
                </Text>
              )}
            </PressScale>
            {!author.isFollowed && (
              <PressScale
                accessibilityLabel={`Follow @${author.person.username}`}
                hitSlop={(size.touch - clipLayout.followHeight) / 2}
                onPress={() => actions.onFollow(clip)}
                style={styles.follow}>
                <Text type="caption" color="white" style={styles.followLabel}>
                  Follow
                </Text>
              </PressScale>
            )}
          </>
        )}
      </View>

      {caption !== '' && (
        <Text
          type="footnote"
          color="white"
          suppressHighlighting
          accessibilityHint={isLong ? (isOpen ? 'Folds the caption' : 'Opens the whole caption') : undefined}
          onPress={isLong ? onToggle : undefined}
          style={styles.caption}>
          {isLong && !isOpen ? fold(caption) : caption}
          {isLong && !isOpen && (
            <Text type="footnote" color="ink2">
              …{'\u00a0'}more
            </Text>
          )}
        </Text>
      )}

      <PressScale
        accessibilityLabel={locationOf(clip)}
        disabled={!firstPlace}
        hitSlop={{ top: space.s4, bottom: space.s16, right: space.s16 }}
        onPress={() => {
          // The clip already holds the place, so its page opens with the name and photo in hand.
          const { href, remember } = pageOf({ kind: 'place', place: firstPlace });
          remember();
          router.push(href);
        }}
        // Without a place there is nothing to open, but it is still true, so it doesn't dim.
        style={styles.location}>
        <MapPin size={clipLayout.locationIcon} color={colors.ink2} weight="fill" />
        <Text type="caption" color="ink2" numberOfLines={1}>
          {locationOf(clip)}
        </Text>
      </PressScale>
    </View>
  );
}

function fold(caption: string): string {
  const cut = caption.slice(0, FOLDED_LENGTH - 8);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s.,;:!?]+$/, '');
}

const styles = StyleSheet.create({
  words: {
    marginRight: clipLayout.railSpace - clipLayout.margin,
    alignItems: 'flex-start',
  },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
    minHeight: clipLayout.addHeight,
    paddingLeft: space.s12,
    paddingRight: 14,
    borderRadius: radius.capsule,
    borderWidth: size.hairline,
    borderColor: colors.glassEdge,
    backgroundColor: colors.fill,
  },
  author: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: space.s12,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: space.s8,
  },
  avatar: {
    borderWidth: 1,
    borderColor: colors.ink,
  },
  username: {
    flexShrink: 1,
  },
  follow: {
    minHeight: clipLayout.followHeight,
    justifyContent: 'center',
    paddingHorizontal: size.stackGap,
    borderRadius: clipLayout.followRadius,
    borderWidth: 1,
    borderColor: colors.ink2,
  },
  followLabel: {
    fontWeight: '600',
  },
  caption: {
    marginTop: space.s8,
  },
  location: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
});
