// The top of Profile (7.1) and of a friend's page (7.6): the globe, the photo that sits over its
// foot, the name with the line under it, and the counts.

import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { initialsOf } from '@/components/clip/words';
import { Globe, type GlobeProps } from '@/components/globe';
import { avatar, countGap, globeShape } from '@/components/profile/sizes';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, screenMargin, space } from '@/constants/layout';
import type { Person } from '@/lib/shapes';

export type Count = {
  /** "14", or "3" for third */
  value: string;
  /** Set small after the number, such as "rd" */
  ending?: string;
  label: string;
  /** Read aloud in place of the two */
  spoken: string;
};

type PersonHeaderProps = Pick<GlobeProps, 'data' | 'homes' | 'pastHomes'> & {
  person: Person;
  /** "@ishar · joined November 2026" */
  line: string;
  /** The capsules to the right of the photo */
  actions: ReactNode;
  /** False while another screen covers this one, to save the battery */
  active: boolean;
  /** Between the line and the counts */
  children?: ReactNode;
  counts: Count[] | null;
};

export function PersonHeader({ data, homes, pastHomes, person, line, actions, active, children, counts }: PersonHeaderProps) {
  const { width, fontScale } = useWindowDimensions();
  const [showsWholeName, setShowsWholeName] = useState(false);
  const globeHeight = width * globeShape.height;
  // Large text takes two rows of two.
  const wraps = fontScale > 1.35;

  return (
    <View>
      <View style={[styles.globe, { height: globeHeight }]}>
        <Globe
          data={data}
          homes={homes}
          pastHomes={pastHomes}
          width={width}
          height={globeHeight}
          radius={width * globeShape.radius}
          middle={width * globeShape.middle}
          plane={false}
          active={active}
        />
      </View>
      <View style={styles.top}>
        <View style={styles.photo}>
          {person.photo ? (
            <Image source={person.photo.url} contentFit="cover" style={StyleSheet.absoluteFill} />
          ) : (
            <Text type="headline" allowFontScaling={false} accessibilityElementsHidden importantForAccessibility="no" style={avatar.initials}>
              {initialsOf(person)}
            </Text>
          )}
        </View>
        <View style={styles.actions}>{actions}</View>
      </View>
      <View style={styles.words}>
        {/* A long name is cut after one line, and a tap shows all of it. */}
        <PressScale
          accessibilityRole="header"
          accessibilityLabel={person.name}
          onPress={() => setShowsWholeName((shows) => !shows)}>
          <Text type="largeTitle" numberOfLines={showsWholeName ? undefined : 1}>
            {person.name}
          </Text>
        </PressScale>
        <Text type="subhead" color="ink2" numberOfLines={1}>
          {line}
        </Text>
      </View>
      {children}
      {counts && (
        <View style={[styles.counts, counts.length < 4 && styles.countsFew, wraps && styles.countsWrapped]}>
          {counts.map(({ value, ending, label, spoken }) => (
            <View key={label} accessible accessibilityLabel={spoken} style={[styles.count, wraps && styles.countHalf]}>
              <View style={styles.number}>
                <Text type="number">{value}</Text>
                {ending !== undefined && (
                  <Text type="subhead" color="ink2">
                    {ending}
                  </Text>
                )}
              </View>
              <Text type="caption" color="ink3">
                {label}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  globe: {
    overflow: 'hidden',
  },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: -(avatar.rise + avatar.edge),
    // The ring sits outside the photo, so the photo itself lines up with the text under it.
    paddingLeft: screenMargin - avatar.edge,
    paddingRight: screenMargin,
    // Touches pass through to the globe beside the photo.
    pointerEvents: 'box-none',
  },
  photo: {
    width: avatar.size + avatar.edge * 2,
    height: avatar.size + avatar.edge * 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius.capsule,
    borderWidth: avatar.edge,
    borderColor: colors.bg,
    backgroundColor: colors.s3,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
  },
  words: {
    marginTop: space.s8 - avatar.edge,
    paddingHorizontal: screenMargin,
  },
  counts: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: space.s20,
    paddingHorizontal: screenMargin,
  },
  // Fewer than the four the mock draws sit together at the left.
  countsFew: {
    justifyContent: 'flex-start',
    columnGap: space.s40,
  },
  countsWrapped: {
    flexWrap: 'wrap',
    rowGap: space.s16,
  },
  count: {
    gap: countGap,
  },
  number: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.s4,
  },
  countHalf: {
    width: '50%',
  },
});
