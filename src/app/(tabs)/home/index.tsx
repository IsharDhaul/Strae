import { router, useIsFocused } from 'expo-router';
import { Bell } from 'phosphor-react-native/src/icons/Bell';
import { useCallback, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Globe, type GlobeProps } from '@/components/globe';
import { NavButton } from '@/components/ui/nav-button';
import { Text } from '@/components/ui/text';
import { ProfileButton, TopBar } from '@/components/ui/top-bar';
import { Wordmark } from '@/components/ui/wordmark';
import { colors } from '@/constants/colors';
import { screenMargin, size, space } from '@/constants/layout';
import { sampleGlobe, sampleMainCity } from '@/lib/sample/globe';

/** Shares of the screen's width, from the mock's Home (2.1), which is 393 wide. */
const globeSize = { height: 430 / 393, radius: 170 / 393, middle: 204 / 393 };

type Leg = Parameters<NonNullable<GlobeProps['onLegChange']>>[0];

// Only the globe is real so far, and its trips are made up. S3 builds the rest of Home and swaps
// the sample for the person's own globe.
export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const isFocused = useIsFocused();
  const [caption, setCaption] = useState('');
  const onLegChange = useCallback((leg: Leg) => setCaption(leg ? `${leg.from.name} to ${leg.to.name}` : ''), []);

  return (
    <View style={styles.screen}>
      <TopBar
        alignToContent
        left={<Wordmark />}
        right={
          <>
            <NavButton
              label="Notifications"
              icon={<Bell size={size.iconSmall} color={colors.ink} />}
              onPress={() => router.push('/notifications')}
            />
            <ProfileButton />
          </>
        }
      />
      <Globe
        data={sampleGlobe}
        home={sampleMainCity.city}
        width={width}
        height={width * globeSize.height}
        radius={width * globeSize.radius}
        middle={width * globeSize.middle}
        active={isFocused}
        onLegChange={onLegChange}
        onPressCity={(city) => setCaption(city.name)}
      />
      <View style={styles.caption}>
        <Text type="title3">{caption}</Text>
        <Text type="footnote" color="ink3" style={styles.note}>
          Sample trips, not yours. The rest of Home isn’t built yet.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  caption: { alignItems: 'center', gap: space.s4, paddingHorizontal: screenMargin },
  note: { textAlign: 'center' },
});
