// Leaving a trip (11.14 to 11.18). An owner first picks who runs it next. Everyone is asked once more
// in the phone's own alert, which says what will happen.

import { router } from 'expo-router';
import { Check } from 'phosphor-react-native/src/icons/Check';
import { useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/components/clip/avatar';
import type { ToastMessage } from '@/components/clip/toast';
import { confirm } from '@/components/trip/confirm';
import { tick } from '@/components/trip/sizes';
import type { TripSource } from '@/components/trip/trip-source';
import { removeFromPhone } from '@/components/trip/use-trip';
import { firstName, shortDay } from '@/components/trip/words';
import { toDataError, whatHappened } from '@/components/trips/use-load';
import { Button } from '@/components/ui/button';
import { PressScale } from '@/components/ui/press-scale';
import { Row, RowList } from '@/components/ui/row';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, sheet, size, space } from '@/constants/layout';
import { localDay } from '@/lib/dates';
import type { Person, Trip } from '@/lib/shapes';

type Leaving = {
  /** From the address, which is what finds a sample trip */
  tripId: string;
  trip: Trip | null;
  myId: string | null;
  source: TripSource;
  showToast: (message: ToastMessage) => void;
};

/** `sheet` goes at the end of the screen, and `leave` starts it. */
export function useLeaveTrip({ tripId, trip, myId, source, showToast }: Leaving): { leave: () => void; sheet: ReactNode } {
  const [isOpen, setIsOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  // What to ask once the sheet has gone. iOS can't show an alert over a sheet that is leaving.
  const next = useRef<{ picked: Person | null } | null>(null);
  const others = trip?.members.filter(({ id }) => id !== myId) ?? [];

  const goNow = async (nextOwnerId: string | null) => {
    if (!trip || !myId) return;
    try {
      await source.leaveTrip(tripId, nextOwnerId);
    } catch (error) {
      showToast({ text: whatHappened(toDataError(error), 'You’re still on the trip.') });
      return;
    }
    if (!source.isSample) await removeFromPhone(trip.id, myId).catch((error: unknown) => console.error(error));
    router.dismissTo('/trips');
  };

  const leave = () => {
    if (!trip || !myId) return;
    if (others.length === 0) {
      confirm({
        title: `Delete ${trip.name}?`,
        message:
          'You are the only one on this trip, so there is nobody to hand it to. Leaving deletes its plan and saved places. This can’t be undone.',
        action: 'Delete trip',
        onConfirm: () => void goNow(null),
      });
    } else if (trip.ownerId === myId) {
      next.current = null;
      setIsMounted(true);
      setIsOpen(true);
    } else {
      askToLeave('');
    }
  };

  const askToLeave = (whoRunsIt: string, nextOwnerId: string | null = null) =>
    confirm({
      title: `Leave ${trip?.name}?`,
      message: `${whoRunsIt}Its plan and chat stay for the others. To come back you would need a new invite.`,
      action: 'Leave',
      onConfirm: () => void goNow(nextOwnerId),
    });

  const onClosed = () => {
    setIsMounted(false);
    if (!next.current) return;
    const { picked } = next.current;
    askToLeave(
      picked ? `${firstName(picked)} will own the trip. ` : `${firstName(others[0])}, who joined next, will own the trip. `,
      picked?.id ?? null,
    );
  };

  return {
    leave,
    sheet: isMounted && trip && (
      <NextOwnerSheet
        visible={isOpen}
        trip={trip}
        myId={myId}
        others={others}
        onClose={() => setIsOpen(false)}
        onClosed={onClosed}
        onLeave={(picked) => {
          next.current = { picked };
          setIsOpen(false);
        }}
      />
    ),
  };
}

type NextOwnerSheetProps = {
  visible: boolean;
  trip: Trip;
  myId: string | null;
  /** In the order they joined, so the first is who gets the trip when nobody is picked */
  others: Person[];
  onClose: () => void;
  onClosed: () => void;
  onLeave: (picked: Person | null) => void;
};

function NextOwnerSheet({ visible, trip, myId, others, onClose, onClosed, onLeave }: NextOwnerSheetProps) {
  const { height } = useWindowDimensions();
  const [picked, setPicked] = useState<Person | null>(null);
  const joinedLine = ({ id }: Person, index: number) => {
    const joinedAt = trip.joinedAt[id];
    if (!joinedAt) return undefined;
    const isNext = index === 0 && myId !== null && joinedAt >= (trip.joinedAt[myId] ?? '');
    return `Joined ${shortDay(localDay(joinedAt))}${isNext ? ', after you' : ''}`;
  };

  return (
    <Sheet
      visible={visible}
      title={`Who runs ${trip.name} next?`}
      onClose={onClose}
      onClosed={onClosed}
      header={
        <View style={styles.header}>
          <Text type="title2" accessibilityRole="header">
            {`Who runs ${trip.name} next?`}
          </Text>
          <Text type="subhead" color="ink2">
            You own this trip. Pick who takes over before you leave.
          </Text>
        </View>
      }>
      <ScrollView alwaysBounceVertical={false} style={{ maxHeight: height * 0.45 }}>
        <RowList style={styles.list}>
          {others.map((person, index) => {
            const isPicked = person.id === picked?.id;
            return (
              <PressScale
                key={person.id}
                accessibilityRole="radio"
                accessibilityLabel={[person.name, joinedLine(person, index)].filter(Boolean).join(', ')}
                aria-checked={isPicked}
                // A second tap takes it back, and then it goes to whoever joined next.
                onPress={() => setPicked(isPicked ? null : person)}>
                <Row
                  leading={<Avatar person={person} size={size.avatar} type="footnoteStrong" />}
                  title={person.name}
                  subtitle={joinedLine(person, index)}
                  trailing={
                    <View style={[styles.tick, isPicked && styles.ticked]}>
                      {isPicked && <Check size={14} color={colors.bg} weight="bold" />}
                    </View>
                  }
                />
              </PressScale>
            );
          })}
        </RowList>
      </ScrollView>
      <Text type="footnote" color="ink3" accessibilityLiveRegion="polite" style={styles.note}>
        {picked
          ? `${firstName(picked)} will own ${trip.name} as soon as you leave.`
          : `If you don’t pick, it goes to ${firstName(others[0])}, who joined next.`}
      </Text>
      <Button label="Leave trip" kind="destructive" onPress={() => onLeave(picked)} style={styles.leave} />
      <Button label="Stay" kind="text" onPress={onClose} style={styles.stay} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: sheet.titleInset,
    marginBottom: space.s4,
  },
  list: {
    paddingHorizontal: sheet.titleInset,
  },
  note: {
    marginVertical: space.s12,
    paddingHorizontal: sheet.titleInset,
  },
  leave: {
    backgroundColor: colors.s2,
  },
  stay: {
    marginTop: space.s8,
  },
  tick: {
    width: tick,
    height: tick,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    borderWidth: 1.5,
    borderColor: colors.grabber,
  },
  ticked: {
    borderColor: colors.ink,
    backgroundColor: colors.ink,
  },
});
