// One stop, and why it is in the plan in the group's own terms (4.7). Someone under 18 sees less of a
// bar or club (11.11).

import { ArrowsDownUp } from 'phosphor-react-native/src/icons/ArrowsDownUp';
import { Play } from 'phosphor-react-native/src/icons/Play';
import { Trash } from 'phosphor-react-native/src/icons/Trash';
import { X } from 'phosphor-react-native/src/icons/X';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { PlaceName } from '@/components/trip/age-label';
import { factLabel, stopPhoto } from '@/components/trip/sizes';
import { clock, fromLine, hoursLine, moneyText, peopleNames, shortDay, spokenName, stayLine, voteLine, weekdayName } from '@/components/trip/words';
import { PhotoFill } from '@/components/trips/photo';
import { joined } from '@/components/trips/words';
import { Glass } from '@/components/ui/glass';
import { PressScale } from '@/components/ui/press-scale';
import { RowList } from '@/components/ui/row';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, sheet, size, space } from '@/constants/layout';
import type { Day, Stop } from '@/lib/shapes';

type StopSheetProps = {
  visible: boolean;
  stop: Stop;
  day: Day;
  myId: string | null;
  /** False on the saved copy, which can't be changed */
  canChange: boolean;
  onClose: () => void;
  onClosed: () => void;
  onMove: () => void;
  onWatch: (clipId: string) => void;
  onRemove: () => void;
};

export function StopSheet({ visible, stop, day, myId, canChange, onClose, onClosed, onMove, onWatch, onRemove }: StopSheetProps) {
  const { height } = useWindowDimensions();
  const { place, cost, why } = stop;
  if (!place) return null;
  const { clip } = why;
  const from = fromLine(why, myId);
  // OpenStreetMap needs its credit wherever its hours show.
  const hoursCredit = place.hours?.source.kind === 'openstreetmap' ? ' (© OpenStreetMap)' : '';
  const price = cost && (cost.amount === 0 ? 'free' : `about ${moneyText(cost)}`);
  const voted = why.vote && <Fact label="Voted in">{voteLine(why.vote)}</Fact>;
  const moveButton = canChange && (
    <SmallButton label="Move" icon={<ArrowsDownUp size={16} color={colors.ink} weight="bold" />} onPress={onMove} />
  );
  const removeButton = canChange && (
    <PressScale accessibilityLabel="Remove" hitSlop={space.s4} onPress={onRemove} style={styles.button}>
      <Trash size={16} color={colors.red} weight="bold" />
    </PressScale>
  );

  if (place.isNameOnly) {
    return (
      <Sheet
        visible={visible}
        title={spokenName(place)}
        onClose={onClose}
        onClosed={onClosed}
        header={
          <View style={styles.nameOnly}>
            <View style={styles.name}>
              <PlaceName place={place} type="title1" accessibilityRole="header" />
            </View>
            <PressScale
              accessibilityLabel="Close"
              hitSlop={(size.touch - sheet.close) / 2}
              onPress={onClose}
              style={[styles.close, styles.plainClose]}>
              <X size={sheet.closeIcon} color={colors.ink2} weight="bold" />
            </PressScale>
          </View>
        }>
        <View style={styles.nameOnlyWords}>
          <Text type="subhead" color="ink2">{`${weekdayName(day)}, ${clock(stop.startsAt)}`}</Text>
          <Text color="ink2" style={styles.why}>
            Photos and clips of this place aren’t shown under 18.
          </Text>
          <RowList style={styles.facts}>
            {why.likedBy.length > 0 && <Fact label="Liked by">{peopleNames(why.likedBy, myId)}</Fact>}
            {voted}
          </RowList>
          <View style={styles.buttons}>
            {moveButton}
            {removeButton}
          </View>
        </View>
      </Sheet>
    );
  }

  return (
    <Sheet visible={visible} title={place.name} header={null} flush onClose={onClose} onClosed={onClosed}>
      <View style={styles.photo}>
        <PhotoFill photo={place.photo} />
      </View>
      <PressScale accessibilityLabel="Close" hitSlop={(size.touch - sheet.close) / 2} onPress={onClose} style={styles.closePlace}>
        <Glass style={styles.close}>
          <View>
            <X size={sheet.closeIcon} color={colors.white} weight="bold" />
          </View>
        </Glass>
      </PressScale>
      <ScrollView alwaysBounceVertical={false} style={{ maxHeight: height * 0.55 }} contentContainerStyle={styles.words}>
        <PlaceName place={place} type="title1" accessibilityRole="header" />
        <Text type="subhead" color="ink2">
          {joined(`${weekdayName(day)}, ${clock(stop.startsAt)}`, stayLine(stop), price)}
        </Text>
        <Text style={styles.why}>{why.text || place.description}</Text>
        <RowList style={styles.facts}>
          <Fact label="Open">{hoursLine(place.hours, day) + hoursCredit}</Fact>
          {cost && cost.amount > 0 && <Fact label="Price">Checked {shortDay(cost.checkedOn)}</Fact>}
          {from && <Fact label="From">{from}</Fact>}
          {voted}
        </RowList>
        <View style={styles.buttons}>
          {moveButton}
          {clip && (
            <SmallButton
              label="Watch the clip"
              icon={<Play size={16} color={colors.ink} weight="fill" />}
              onPress={() => onWatch(clip.clipId)}
            />
          )}
          {removeButton}
        </View>
      </ScrollView>
    </Sheet>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View accessible style={styles.fact}>
      <Text type="subhead" color="ink3" style={styles.label}>
        {label}
      </Text>
      <Text type="subhead" style={styles.value}>
        {children}
      </Text>
    </View>
  );
}

function SmallButton({ label, icon, onPress }: { label: string; icon: ReactNode; onPress: () => void }) {
  return (
    <PressScale accessibilityLabel={label} hitSlop={{ top: space.s4, bottom: space.s4 }} onPress={onPress} style={[styles.button, styles.wide]}>
      {icon}
      <Text type="subheadStrong">{label}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  photo: {
    height: stopPhoto,
    overflow: 'hidden',
    borderTopLeftRadius: radius.floatingSheet,
    borderTopRightRadius: radius.floatingSheet,
    backgroundColor: colors.s2,
  },
  closePlace: {
    position: 'absolute',
    top: 14,
    right: 14,
  },
  close: {
    width: sheet.close,
    height: sheet.close,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameOnly: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.s12,
    paddingHorizontal: sheet.titleInset,
  },
  name: {
    flex: 1,
  },
  plainClose: {
    borderRadius: radius.capsule,
    backgroundColor: colors.fill,
  },
  nameOnlyWords: {
    paddingHorizontal: sheet.titleInset,
  },
  words: {
    paddingTop: 14,
    paddingHorizontal: space.s24,
  },
  why: {
    marginTop: space.s12,
  },
  facts: {
    marginTop: space.s8,
  },
  fact: {
    flexDirection: 'row',
    paddingVertical: 9,
  },
  label: {
    width: factLabel,
  },
  value: {
    flex: 1,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.s8,
    marginTop: 14,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: size.button.medium,
    paddingHorizontal: size.buttonPadding.medium,
    borderRadius: radius.capsule,
    backgroundColor: colors.s2,
  },
  wide: {
    flexGrow: 1,
  },
});
