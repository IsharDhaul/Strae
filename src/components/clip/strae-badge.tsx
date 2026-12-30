// The "From Strae" badge and the credits it opens. The mock draws neither, so both are designed here
// from DESIGN.md (PRD open question 15).

import { CaretRight } from 'phosphor-react-native/src/icons/CaretRight';
import { Linking, StyleSheet, Text as NativeText, View } from 'react-native';

import { clipLayout } from '@/components/clip/clip-layout';
import { SheetNote, SheetRow, SheetRows } from '@/components/clip/clip-sheet';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { brandTextStyle } from '@/constants/fonts';
import { radius, size, space } from '@/constants/layout';
import type { ShortCredits } from '@/lib/shapes';

/** Sits where a person's name would, because Strae is who made the clip. */
export function StraeBadge({ onPress }: { onPress: () => void }) {
  return (
    <PressScale
      accessibilityLabel="From Strae"
      accessibilityHint="Shows who filmed the footage"
      hitSlop={(size.touch - clipLayout.avatar) / 2}
      onPress={onPress}
      style={styles.badge}>
      <View style={styles.mark}>
        <NativeText allowFontScaling={false} style={[brandTextStyle(19), styles.letters]}>
          æ
        </NativeText>
      </View>
      <Text type="footnoteStrong" color="white">
        From Strae
      </Text>
      <CaretRight size={12} color={colors.ink2} weight="bold" />
    </PressScale>
  );
}

export function StraeCredits({ credits }: { credits: ShortCredits }) {
  const { footage, music, hasAiVoice } = credits;
  return (
    <View>
      <SheetRows>
        {footage.map(({ author, url }, index) => (
          <SheetRow
            key={index}
            title={author}
            subtitle={`Footage · ${siteOf(url)}`}
            opensLink
            onPress={() => void Linking.openURL(url)}
          />
        ))}
        {music !== null && <SheetRow title={music} subtitle="Music" />}
        {hasAiVoice && <SheetRow title="AI voice" subtitle="The voice in this short was made with AI" />}
      </SheetRows>
      <SheetNote>Strae made this short. A person checked it before it was posted.</SheetNote>
    </View>
  );
}

function siteOf(url: string): string {
  const site = url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
  return site === 'pixabay.com' ? 'Pixabay' : site;
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
  },
  mark: {
    width: clipLayout.avatar,
    height: clipLayout.avatar,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.bg,
  },
  letters: {
    color: colors.ink,
    lineHeight: 24,
    // The letters have no tall strokes, so their true middle is below the line's.
    marginTop: -3,
  },
});
