// What people say in the chat, and the quiet lines between (4.10, 9.10).

import { Play } from 'phosphor-react-native/src/icons/Play';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/clip/avatar';
import { locationOf } from '@/components/clip/words';
import type { Outgoing } from '@/components/chat/outbox';
import { bubble, nameInset } from '@/components/chat/sizes';
import { senderName } from '@/components/chat/words';
import { Thumbnail } from '@/components/trips/photo';
import { Button } from '@/components/ui/button';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { navMargin, radius, space } from '@/constants/layout';
import type { Clip, Person } from '@/lib/shapes';

type SaidProps = {
  from: Person | null;
  isMine: boolean;
  /** The first in a row from one person carries their name, and the last their picture */
  isFirst: boolean;
  isLast: boolean;
  children: ReactNode;
};

/** The name, the picture and which side it is on. The bubble itself goes inside. */
export function Said({ from, isMine, isFirst, isLast, children }: SaidProps) {
  if (isMine) return <View style={[styles.row, styles.mine]}>{children}</View>;
  // One view, because an upside-down list puts loose parts in the opposite order.
  return (
    <View>
      {isFirst && (
        <Text type="caption" color="ink3" style={styles.name}>
          {senderName(from)}
        </Text>
      )}
      <View style={styles.row}>
        <View style={styles.avatar}>{isLast && from && <Avatar person={from} size={bubble.avatar} />}</View>
        {children}
      </View>
    </View>
  );
}

export function Words({ text, isMine }: { text: string; isMine: boolean }) {
  return (
    <View style={[styles.bubble, isMine && styles.myBubble]}>
      <Text type="callout">{text}</Text>
    </View>
  );
}

/** A clip someone shared. The mock doesn't draw one: it is the bubble with a row from a list inside. */
export function SharedClip({ clip, isMine, onOpen }: { clip: Clip; isMine: boolean; onOpen?: () => void }) {
  const by = clip.author.kind === 'strae' ? 'Strae' : `@${clip.author.person.username}`;
  const content = (
    <>
      <View>
        <Thumbnail photo={clip.poster} />
        <View style={styles.play}>
          <Play size={space.s16} color={colors.ink} weight="fill" />
        </View>
      </View>
      <View style={styles.clipWords}>
        <Text type="callout" numberOfLines={2}>
          {clip.caption}
        </Text>
        <Text type="footnote" color="ink2" numberOfLines={1}>
          {`${by} · ${locationOf(clip)}`}
        </Text>
      </View>
    </>
  );
  const style = [styles.bubble, styles.clip, isMine && styles.myBubble];
  if (!onOpen) return <View style={style}>{content}</View>;
  return (
    <PressScale accessibilityLabel={`Clip by ${by}, ${clip.caption}`} onPress={onOpen} style={style}>
      {content}
    </PressScale>
  );
}

/** One of yours that hasn't arrived: dimmed, and it says so. */
export function Unsent({ message, onRetry }: { message: Outgoing; onRetry: () => void }) {
  return (
    <View>
      <View style={[styles.row, styles.mine, styles.dimmed]}>
        <Words text={message.text} isMine />
      </View>
      {message.state === 'waiting' && (
        <Text type="footnote" color="ink3" style={styles.under}>
          Sends when you’re back online
        </Text>
      )}
      {message.state === 'failed' && (
        <View accessibilityRole="alert" style={styles.failed}>
          <Text type="footnote" color="red">
            This didn’t send
          </Text>
          <Button label="Try again" kind="secondary" size="small" onPress={onRetry} />
        </View>
      )}
    </View>
  );
}

/** A day, someone joining, or a vote that passed. */
export function QuietLine({ text }: { text: string }) {
  return (
    <Text type="caption" color="ink3" style={styles.quiet}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  name: {
    marginTop: 10,
    marginBottom: 3,
    marginLeft: nameInset,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: bubble.gap,
    marginHorizontal: navMargin,
    marginBottom: bubble.below,
  },
  mine: {
    justifyContent: 'flex-end',
  },
  avatar: {
    width: bubble.avatar,
  },
  bubble: {
    maxWidth: bubble.maxWidth,
    flexShrink: 1,
    paddingHorizontal: bubble.paddingX,
    paddingVertical: bubble.paddingY,
    borderRadius: bubble.radius,
    backgroundColor: colors.s1,
  },
  myBubble: {
    backgroundColor: colors.s3,
  },
  clip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    width: bubble.maxWidth,
    paddingHorizontal: bubble.paddingY,
  },
  clipWords: {
    flex: 1,
  },
  play: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: {
    opacity: 0.78,
  },
  under: {
    marginTop: 2,
    marginRight: navMargin + space.s4,
    textAlign: 'right',
  },
  failed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: space.s8,
    marginTop: space.s4,
    marginRight: navMargin,
  },
  quiet: {
    marginTop: 14,
    marginBottom: 10,
    marginHorizontal: radius.heroPhoto,
    textAlign: 'center',
  },
});
