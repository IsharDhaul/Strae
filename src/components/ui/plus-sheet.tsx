import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { CaretRight } from 'phosphor-react-native/src/icons/CaretRight';
import { LockSimple } from 'phosphor-react-native/src/icons/LockSimple';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { PressScale } from '@/components/ui/press-scale';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { disabledOpacity, plusCard, radius, size, space } from '@/constants/layout';
import type { Account } from '@/lib/shapes';

type PlusSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** Why this person can't post, or null. The card stays, locked, with the reason */
  postingLock: PostingLock | null;
};

/** Upload terms are not here. Post a clip asks for those itself, so the card has to open. */
export type PostingLock = Exclude<NonNullable<Account['postingLockedBy']>, 'terms-not-accepted'>;

const lockReasons: Record<PostingLock, string> = {
  'under-18': 'Opens when you turn 18.',
  'no-verified-phone': 'Opens when you confirm a US phone number.',
  strikes: 'Closed, because clips from this account broke the rules.',
};

/** Plus: the two things you can make (mock 6.1, and 6.2 when posting is locked). */
export function PlusSheet({ visible, onClose, postingLock }: PlusSheetProps) {
  const locked = postingLock !== null;
  const open = (href: Href) => {
    onClose();
    router.push(href);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="New">
      <View style={styles.cards}>
        <PlusCard
          title="Post a clip"
          message={
            postingLock
              ? lockReasons[postingLock]
              : 'Up to 20 clips, 5 to 90 seconds each. Yours only.'
          }
          locked={locked}
          onPress={() => open('/post')}
          preview={
            <Image
              source={require('@/assets/images/plus-post-a-clip.jpg')}
              style={[styles.preview, locked && styles.lockedPreview]}
            />
          }
        />
        <PlusCard
          title="Make a story card"
          message="A boarding pass, a receipt or a route from a trip you finished."
          onPress={() => open('/cards')}
          preview={<PassPreview />}
        />
      </View>
    </Sheet>
  );
}

type PlusCardProps = {
  title: string;
  message: string;
  preview: ReactNode;
  onPress: () => void;
  locked?: boolean;
};

function PlusCard({ title, message, preview, onPress, locked = false }: PlusCardProps) {
  // Said in full here, so VoiceOver does not read the letters drawn on the pass.
  const spoken = `${title}. ${message}`;
  const content = (
    <>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {preview}
      </View>
      <View style={styles.words}>
        <Text type="headline" color={locked ? 'ink2' : 'ink'}>
          {title}
        </Text>
        <Text type="subhead" color="ink2">
          {message}
        </Text>
      </View>
      {locked ? (
        <LockSimple size={size.iconSmall} color={colors.ink} />
      ) : (
        <CaretRight size={plusCard.chevron} color={colors.ink} weight="bold" />
      )}
    </>
  );

  // Not dimmed as a whole when locked, so the reason stays easy to read.
  if (locked) {
    return (
      <View accessible accessibilityLabel={spoken} aria-disabled style={styles.card}>
        {content}
      </View>
    );
  }
  return (
    <PressScale accessibilityLabel={spoken} onPress={onPress} style={styles.card}>
      {content}
    </PressScale>
  );
}

/** Stripe widths of the drawn barcode, bar then gap. It encodes nothing. */
const stripes = [2, 1, 1, 1, 1, 2, 1, 1, 2, 1, 1, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1];

/** A drawing of a boarding pass, not a real one. */
function PassPreview() {
  return (
    <View style={[styles.preview, styles.passTile]}>
      <View style={styles.pass}>
        <Text type="passPreview" color="bg" allowFontScaling={false}>
          {'BOS\nHND'}
        </Text>
        <View style={styles.tear} />
        <View style={styles.barcode}>
          {stripes.map((width, index) => (
            <View key={index} style={[{ flex: width }, index % 2 === 0 && styles.bar]} />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cards: {
    gap: size.stackGap,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s16,
    padding: plusCard.padding,
    borderRadius: radius.card,
    backgroundColor: colors.fill,
  },
  words: {
    flex: 1,
  },
  preview: {
    width: plusCard.previewWidth,
    height: plusCard.previewHeight,
    borderRadius: radius.thumbnail,
  },
  lockedPreview: {
    opacity: disabledOpacity,
  },
  passTile: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.s2,
  },
  pass: {
    width: plusCard.pass.width,
    height: plusCard.pass.height,
    justifyContent: 'space-between',
    padding: plusCard.pass.padding,
    borderRadius: plusCard.pass.radius,
    backgroundColor: colors.ink,
    transform: [{ rotate: plusCard.pass.tilt }],
  },
  tear: {
    marginHorizontal: -plusCard.pass.padding,
    borderTopWidth: plusCard.pass.tear,
    borderStyle: 'dashed',
    borderColor: colors.ink3,
  },
  barcode: {
    flexDirection: 'row',
    height: plusCard.pass.barcodeHeight,
  },
  bar: {
    backgroundColor: colors.bg,
  },
});
