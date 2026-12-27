import { useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Keyboard, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Toast, useToast } from '@/components/clip/toast';
import { BudgetSlider } from '@/components/trip/budget-slider';
import { useLeaveTrip } from '@/components/trip/leave-trip';
import { SettingsSheet, type SettingsField } from '@/components/trip/settings-sheets';
import { settingsGroup } from '@/components/trip/sizes';
import { keepOnPhone, removeFromPhone, useTrip } from '@/components/trip/use-trip';
import { firstName } from '@/components/trip/words';
import { titleTop } from '@/components/trips/sizes';
import { toDataError, whatHappened } from '@/components/trips/use-load';
import { shortDates } from '@/components/trips/words';
import { PressScale } from '@/components/ui/press-scale';
import { Row, RowGroup } from '@/components/ui/row';
import { FailedState, LoadingShape, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';
import type { Trip } from '@/lib/shapes';

/** Trip settings (4.28, 11.6, 11.7), and leaving a trip (11.14 to 11.18). */
export default function TripSettingsScreen() {
  const { trip: tripId } = useLocalSearchParams<{ trip: string }>();
  const { bottom } = useSafeAreaInsets();
  const { toast, showToast } = useToast();
  const { source, trip: loaded, myId, error, reload } = useTrip(tripId);
  // What was just changed shows at once, and goes back if it wasn't saved.
  const [changed, setChanged] = useState<Partial<Trip>>({});
  const [open, setOpen] = useState<SettingsField | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const leaving = useLeaveTrip({ tripId, trip: loaded, myId, source, showToast });
  const trip = loaded && { ...loaded, ...changed };

  const save = async (now: Partial<Trip>, send: () => Promise<unknown>) => {
    setChanged((before) => ({ ...before, ...now }));
    try {
      await send();
      await reload();
    } catch (failure) {
      const problem = toDataError(failure);
      showToast({
        text:
          problem.reason === 'not-allowed'
            ? 'Only the owner and contributors can change that'
            : whatHappened(problem, 'It wasn’t changed.'),
      });
    }
    setChanged({});
  };

  const setOffline = (keepOffline: boolean) => {
    if (!trip || !myId) return;
    void save({ mySettings: { ...trip.mySettings, keepOffline } }, async () => {
      await source.updateMySettings(tripId, { keepOffline });
      if (source.isSample) return;
      if (!keepOffline) return removeFromPhone(trip.id, myId);
      const { hasMap } = await keepOnPhone(trip, myId);
      if (!hasMap) showToast({ text: 'The plan is saved. The map didn’t download' });
    });
  };

  const canChangeAll = trip !== null && myId !== null && (trip.ownerId === myId || trip.contributorIds.includes(myId));

  return (
    <View style={styles.screen}>
      <TopBar left={<BackButton />} right={isTyping && <DoneButton />} />
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: bottom + space.s40 }}>
        <Text type="largeTitle" accessibilityRole="header" style={styles.title}>
          Trip settings
        </Text>
        {!trip && !error && (
          <LoadingState>
            <View style={styles.loading}>
              <LoadingShape width="100%" height={280} radius={radius.card} />
              <LoadingShape width="100%" height={104} radius={radius.card} />
            </View>
          </LoadingState>
        )}
        {!trip && error && (
          <View style={styles.failed}>
            <FailedState
              title="The settings didn’t load"
              message={whatHappened(error, 'Nothing in them has changed.')}
              onRetry={() => void reload()}
            />
          </View>
        )}
        {trip && (
          <>
            <RowGroup style={styles.group}>
              <ValueRow title="Name" value={trip.name} onPress={() => setOpen('name')} />
              <ValueRow title="Dates" value={datesOf(trip)} onPress={canChangeAll ? () => setOpen('dates') : undefined} />
              <ValueRow
                title="Starts from"
                value={trip.startsFrom.kind === 'home' ? 'Home' : trip.startsFrom.city.name}
                onPress={() => setOpen('starts-from')}
              />
              <BudgetSlider
                budget={trip.budget}
                canChange={canChangeAll}
                onChange={(budget) => void save({ budget }, () => source.updateTrip(tripId, { budget }))}
                onTyping={setIsTyping}
              />
            </RowGroup>

            <GroupTitle>Votes</GroupTitle>
            <RowGroup style={styles.group}>
              <Row title="Close after" value="48 hours" />
              <SwitchRow
                title="Strae may suggest places"
                isOn={trip.straeMaySuggest}
                onChange={(straeMaySuggest) =>
                  void save({ straeMaySuggest }, () => source.updateTrip(tripId, { straeMaySuggest }))
                }
              />
            </RowGroup>
            <Text type="footnote" color="ink3" style={styles.foot}>
              {whoCanChange(trip, myId)}
            </Text>

            <GroupTitle>This iPhone</GroupTitle>
            <RowGroup style={styles.group}>
              <SwitchRow
                title="Notify me about votes"
                isOn={trip.mySettings.voteNotifications}
                onChange={(voteNotifications) =>
                  void save({ mySettings: { ...trip.mySettings, voteNotifications } }, () =>
                    source.updateMySettings(tripId, { voteNotifications }),
                  )
                }
              />
              <SwitchRow title="Saved for offline" isOn={trip.mySettings.keepOffline} onChange={setOffline} />
            </RowGroup>

            <RowGroup style={[styles.group, styles.leave]}>
              <Row title="Leave trip" destructive onPress={leaving.leave} />
            </RowGroup>
          </>
        )}
      </ScrollView>
      {trip && (
        <SettingsSheet
          open={open}
          trip={trip}
          onClose={() => setOpen(null)}
          onChange={(changes) => {
            const { name, dates } = changes;
            void save(
              { ...(name && { name }), ...(dates !== undefined && { startsOn: dates?.startsOn ?? null, endsOn: dates?.endsOn ?? null }) },
              () => source.updateTrip(tripId, changes),
            );
          }}
        />
      )}
      {leaving.sheet}
      <Toast toast={toast} />
    </View>
  );
}

/** "12 to 14 Feb 2027" */
function datesOf({ startsOn, endsOn }: Trip): string {
  return startsOn && endsOn ? `${shortDates(startsOn, endsOn)} ${endsOn.slice(0, 4)}` : 'Not set';
}

function whoCanChange({ members, ownerId, contributorIds }: Trip, myId: string | null): string {
  if (members.length < 2) return 'You are the only one on this trip.';
  if (ownerId === myId) {
    return 'You own this trip. You and the contributors you pick can change its dates and budget. Everyone can change the rest.';
  }
  const owner = members.find(({ id }) => id === ownerId);
  const name = owner ? firstName(owner) : 'Someone who left';
  return myId !== null && contributorIds.includes(myId)
    ? `${name} owns this trip. As a contributor, you can change its dates and budget too. Everyone can change the rest.`
    : `${name} owns this trip. Only ${name} and the contributors they pick can change its dates and budget. Everyone can change the rest.`;
}

function GroupTitle({ children }: { children: ReactNode }) {
  return (
    <Text type="footnote" color="ink3" accessibilityRole="header" style={styles.groupTitle}>
      {children}
    </Text>
  );
}

/** Plain blue text, as 11.5 draws it. */
function DoneButton() {
  return (
    <PressScale accessibilityLabel="Done" onPress={Keyboard.dismiss} style={styles.done}>
      <Text type="headline" color="tide">
        Done
      </Text>
    </PressScale>
  );
}

/** The mock draws these with no chevron, even where a tap opens something. */
function ValueRow({ title, value, onPress }: { title: string; value: string; onPress?: () => void }) {
  const row = <Row title={title} value={value} />;
  if (!onPress) return row;
  return (
    <PressScale accessibilityLabel={`${title}, ${value}`} onPress={onPress}>
      {row}
    </PressScale>
  );
}

function SwitchRow({ title, isOn, onChange }: { title: string; isOn: boolean; onChange: (isOn: boolean) => void }) {
  return (
    <Row
      title={title}
      trailing={
        <Switch
          accessibilityLabel={title}
          value={isOn}
          onValueChange={onChange}
          trackColor={{ true: colors.tide2, false: colors.s3 }}
          thumbColor={colors.white}
          ios_backgroundColor={colors.s3}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  title: {
    marginTop: titleTop,
    marginBottom: titleTop,
    paddingHorizontal: screenMargin,
  },
  done: {
    minHeight: size.touch,
    justifyContent: 'center',
    paddingHorizontal: space.s8,
  },
  loading: {
    gap: settingsGroup.above,
    paddingHorizontal: settingsGroup.margin,
  },
  failed: {
    paddingTop: space.s32,
    paddingHorizontal: screenMargin + space.s8,
  },
  group: {
    marginHorizontal: settingsGroup.margin,
  },
  groupTitle: {
    paddingTop: settingsGroup.above,
    paddingBottom: space.s8,
    paddingHorizontal: settingsGroup.title,
  },
  foot: {
    paddingTop: space.s8,
    paddingHorizontal: settingsGroup.title,
  },
  leave: {
    marginTop: space.s24,
  },
});
