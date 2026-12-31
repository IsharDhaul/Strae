// The three ways a trip is drawn in a list: the next one as a photograph, the others as rows, and
// the ones that are over as smaller rows.

import { Camera } from 'phosphor-react-native/src/icons/Camera';
import { CaretRight } from 'phosphor-react-native/src/icons/CaretRight';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatars } from '@/components/trips/avatars';
import { PhotoFill, Shade, Thumbnail } from '@/components/trips/photo';
import { countdown, nextTrip, rowPadding, tripThumbnail, voteDot } from '@/components/trips/sizes';
import { countdownTo, counted, fullDates, goingLine } from '@/components/trips/words';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size, space } from '@/constants/layout';
import type { Day, Photo, TripSummary } from '@/lib/shapes';

type NextTripProps = { trip: TripSummary; startsOn: Day; endsOn: Day; onPress: () => void };

export function NextTrip({ trip, startsOn, endsOn, onPress }: NextTripProps) {
  const dates = fullDates(startsOn, endsOn);
  const left = countdownTo(startsOn, endsOn);
  const votes = trip.openVotes > 0 ? `${counted(trip.openVotes, 'vote')} open` : null;
  return (
    <PressScale
      accessibilityLabel={[trip.name, dates, left, `${trip.members.length} going`, votes].filter(Boolean).join(', ')}
      onPress={onPress}
      style={styles.next}>
      <PhotoFill photo={trip.destination.photo} />
      <Shade from="bottom" color="bg3" />
      <View style={styles.countdown}>
        <Text type="footnoteStrong" color="white">
          {left}
        </Text>
      </View>
      <Text type="title1" color="white" numberOfLines={1}>
        {trip.name}
      </Text>
      <Text type="subhead" color="white">
        {dates}
      </Text>
      <View style={styles.nextFoot}>
        <Avatars people={trip.members} size="large" />
        {votes !== null && (
          <View style={styles.votes}>
            <View style={styles.dot} />
            <Text type="subhead" color="white">
              {votes}
            </Text>
          </View>
        )}
      </View>
    </PressScale>
  );
}

type TripRowProps = {
  trip: TripSummary;
  /** Every place waiting on it came from a clip */
  isFromClips: boolean;
  onPress: () => void;
};

export function TripRow({ trip, isFromClips, onPress }: TripRowProps) {
  return (
    <TripLine
      photo={trip.destination.photo}
      isLarge
      title={trip.name}
      subtitle={goingLine(trip)}
      hasChevron
      onPress={onPress}>
      {trip.members.length > 1 ? (
        <View style={styles.third}>
          <Avatars people={trip.members} size="small" />
        </View>
      ) : (
        trip.ideaCount > 0 && (
          <Text type="footnote" color="ink3" style={styles.third}>
            {`${counted(trip.ideaCount, 'place')} saved${isFromClips ? ' from clips' : ''}`}
          </Text>
        )
      )}
    </TripLine>
  );
}

type TripLineProps = {
  photo: Photo | null;
  title: string;
  subtitle?: string;
  isLarge?: boolean;
  hasChevron?: boolean;
  /** Left out, it is only something to read */
  onPress?: () => void;
  /** Makes the picture a button of its own, with a camera on it while it is empty */
  onPressPhoto?: () => void;
  children?: ReactNode;
};

export function TripLine({ photo, title, subtitle, isLarge = false, hasChevron = false, onPress, onPressPhoto, children }: TripLineProps) {
  const picture = <Thumbnail photo={photo} {...(isLarge && tripThumbnail)} />;
  const content = (
    <>
      {!onPressPhoto && picture}
      <View style={styles.words}>
        <Text type="headline" numberOfLines={1}>
          {title}
        </Text>
        {subtitle !== undefined && (
          <Text type="subhead" color="ink2">
            {subtitle}
          </Text>
        )}
        {children}
      </View>
      {hasChevron && <CaretRight size={size.chevron} color={colors.ink} weight="bold" />}
    </>
  );
  if (onPressPhoto) {
    // Side by side, not one inside the other: VoiceOver can't reach a button within a button.
    return (
      <View style={styles.line}>
        <PressScale
          accessibilityLabel={photo ? `Change the photo for ${title}` : `Add a photo for ${title}`}
          onPress={onPressPhoto}>
          {picture}
          {!photo && (
            <View style={styles.camera}>
              <Camera size={size.iconSmall} color={colors.ink2} />
            </View>
          )}
        </PressScale>
        <PressScale onPress={onPress} disabled={!onPress} style={[styles.line, styles.beside]}>
          {content}
        </PressScale>
      </View>
    );
  }
  if (!onPress) return <View style={styles.line}>{content}</View>;
  return (
    <PressScale onPress={onPress} style={styles.line}>
      {content}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  next: {
    minHeight: nextTrip.height,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    padding: nextTrip.padding,
    paddingBottom: nextTrip.paddingBottom,
    borderRadius: nextTrip.radius,
    backgroundColor: colors.s2,
  },
  countdown: {
    position: 'absolute',
    top: nextTrip.corner,
    right: nextTrip.corner,
    minHeight: countdown.height,
    justifyContent: 'center',
    paddingHorizontal: countdown.padding,
    borderRadius: radius.capsule,
    backgroundColor: colors.scrim,
  },
  nextFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.s8,
  },
  votes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8 - 2,
  },
  dot: {
    width: voteDot,
    height: voteDot,
    borderRadius: radius.capsule,
    backgroundColor: colors.red,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rowPadding,
    paddingVertical: rowPadding,
  },
  beside: {
    flex: 1,
    paddingVertical: 0,
  },
  camera: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  words: {
    flex: 1,
  },
  third: {
    marginTop: space.s4,
  },
});
