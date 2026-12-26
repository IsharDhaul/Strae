import { DotsThree } from 'phosphor-react-native/src/icons/DotsThree';
import { Heart } from 'phosphor-react-native/src/icons/Heart';
import { MapPin } from 'phosphor-react-native/src/icons/MapPin';
import { PaperPlaneTilt } from 'phosphor-react-native/src/icons/PaperPlaneTilt';
import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  FadeInDown,
  LayoutAnimationConfig,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { clipLayout } from '@/components/clip/clip-layout';
import type { ClipActions } from '@/components/clip/clip-page';
import { formatCount } from '@/components/clip/words';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { space } from '@/constants/layout';
import { springConfig, springs, timings } from '@/constants/motion';
import type { Clip } from '@/lib/shapes';

/** Like, places, share and more, down the right side of a clip. */
export function ActionRail({ clip, actions }: { clip: Clip; actions: ClipActions }) {
  const placeCount = clip.places.length;
  const likes = formatCount(clip.likeCount);
  return (
    <View style={styles.rail}>
      <Action
        label={`${clip.isLiked ? 'Unlike' : 'Like'}, ${clip.likeCount} ${clip.likeCount === 1 ? 'like' : 'likes'}`}
        selected={clip.isLiked}
        onPress={() => actions.onLike(clip, !clip.isLiked)}
        caption={
          <LayoutAnimationConfig skipEntering>
            <Animated.View key={likes} entering={FadeInDown.duration(timings.tabFade * 1000)}>
              <Caption>{likes}</Caption>
            </Animated.View>
          </LayoutAnimationConfig>
        }>
        <LikeHeart isLiked={clip.isLiked} />
      </Action>
      <Action
        label={placeCount === 1 ? '1 place in this clip' : `${placeCount} places in this clip`}
        onPress={() => actions.onPlaces(clip)}
        caption={<Caption>{placeCount}</Caption>}>
        <MapPin size={clipLayout.railIcon} color={colors.white} />
      </Action>
      <Action label="Share" onPress={() => actions.onShare(clip)} caption={<Caption>Share</Caption>}>
        <PaperPlaneTilt size={clipLayout.railIcon} color={colors.white} />
      </Action>
      <Action label="More" onPress={() => actions.onMore(clip)}>
        <DotsThree size={clipLayout.railIcon} color={colors.white} weight="bold" />
      </Action>
    </View>
  );
}

function LikeHeart({ isLiked }: { isLiked: boolean }) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const wasLiked = useRef(isLiked);

  useEffect(() => {
    if (isLiked && !wasLiked.current && !reducedMotion) {
      scale.set(withSequence(withTiming(0.8, { duration: 0 }), withSpring(1, springConfig(springs.lively))));
    }
    wasLiked.current = isLiked;
  }, [isLiked, reducedMotion, scale]);

  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Animated.View style={style}>
      <Heart
        size={clipLayout.railIcon}
        color={isLiked ? colors.heart : colors.white}
        weight={isLiked ? 'fill' : 'regular'}
      />
    </Animated.View>
  );
}

function Caption({ children }: { children: ReactNode }) {
  return (
    <Text type="caption" color="white" style={styles.caption} numberOfLines={1}>
      {children}
    </Text>
  );
}

type ActionProps = {
  /** Read aloud by VoiceOver */
  label: string;
  selected?: boolean;
  onPress: () => void;
  caption?: ReactNode;
  children: ReactNode;
};

function Action({ label, selected, onPress, caption, children }: ActionProps) {
  return (
    <PressScale
      accessibilityLabel={label}
      aria-selected={selected}
      hitSlop={space.s8}
      onPress={onPress}
      style={styles.action}>
      {children}
      {caption}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  rail: {
    position: 'absolute',
    // The icons line up with the mock's edge; the wider touch area hangs over it.
    right: clipLayout.railRight - clipLayout.margin - (clipLayout.railWidth - clipLayout.railIcon) / 2,
    bottom: space.s8,
    alignItems: 'center',
    gap: space.s16,
  },
  action: {
    width: clipLayout.railWidth,
    alignItems: 'center',
    gap: space.s4,
  },
  caption: {
    fontWeight: '600',
    textAlign: 'center',
  },
});
