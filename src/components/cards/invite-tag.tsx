// The invite tag: a luggage tag for a trip still ahead, with the place, the month, how many are
// going and the trip's join code. Not in the mock: built from its written description. Nobody is
// named on it, and a trip has no short code yet, so a real tag leaves the code off.

import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { colors } from '@/constants/colors';
import type { CardNumber } from '@/lib/shapes';

import type { InviteFacts } from './data';
import { Backdrop, Mark, Mono, Serif } from './parts';
import { ink, story, tag } from './sizes';
import { monthYear } from './words';

const { width, height, corner, hole, padding } = tag;
const holeY = 40;
/** The paper with its top corners cut off and a hole punched through, so the photo shows behind. */
const paper =
  `M${corner} 0 H${width - corner} L${width} ${corner} V${height - 12} Q${width} ${height} ${width - 12} ${height} H12 Q0 ${height} 0 ${height - 12} V${corner} Z ` +
  `M${width / 2 + hole / 2} ${holeY} A${hole / 2} ${hole / 2} 0 1 0 ${width / 2 - hole / 2} ${holeY} A${hole / 2} ${hole / 2} 0 1 0 ${width / 2 + hole / 2} ${holeY} Z`;
/** How far above the tag the string runs before it leaves the card. */
const stringRise = 200;

export function InviteTag({ facts, shown }: { facts: InviteFacts; shown: CardNumber[] }) {
  const { destination } = facts;
  const going = shown.includes('friends') ? facts.going : null;
  return (
    <View style={styles.card}>
      <Backdrop picture={facts.cover} />
      <View style={styles.tag}>
        <Svg width={width} height={height + stringRise} style={styles.drawing}>
          <Path d={paper} fill={ink.paper} fillRule="evenodd" transform={`translate(0 ${stringRise})`} />
          <Circle cx={width / 2} cy={stringRise + holeY} r={hole / 2 + 3} fill="none" stroke={ink.faint} strokeWidth={1} />
          {/* The string, through the hole and up off the card. */}
          <Line x1={width / 2 - 3} y1={stringRise + holeY} x2={width / 2 - 26} y2={0} stroke={colors.ink} strokeWidth={1.5} />
          <Line x1={width / 2 + 3} y1={stringRise + holeY} x2={width / 2 - 14} y2={0} stroke={colors.ink} strokeWidth={1.5} />
        </Svg>

        <View style={styles.words}>
          <View style={styles.header}>
            <Mark size={19} color={ink.print} />
            <Mono size={7} spaced={1.4}>
              COME WITH
            </Mono>
          </View>
          <View style={styles.rule} />

          <Mono size={6} color={ink.faint} spaced={0.8} style={styles.label}>
            TO
          </Mono>
          <Serif size={42} color={ink.print} lines={2}>
            {destination.name}
          </Serif>
          <Mono size={8} spaced={1}>
            {destination.country.toUpperCase()}
          </Mono>

          <View style={styles.cells}>
            <View style={styles.cell}>
              <Mono size={6} color={ink.faint} spaced={0.8}>
                WHEN
              </Mono>
              <Mono size={12}>{facts.month ? monthYear(facts.month) : 'NO DATES YET'}</Mono>
            </View>
            {going !== null && (
              <View style={styles.cell}>
                <Mono size={6} color={ink.faint} spaced={0.8}>
                  GOING
                </Mono>
                <Mono size={12}>{`${going} SO FAR`}</Mono>
              </View>
            )}
          </View>

          <View style={styles.code}>
            <Mono size={6} color={ink.faint} spaced={0.8}>
              {facts.joinCode === null ? 'TO JOIN' : 'JOIN CODE'}
            </Mono>
            <Mono size={facts.joinCode === null ? 11 : 24} spaced={facts.joinCode === null ? 0.6 : 2}>
              {facts.joinCode ?? 'ASK ME FOR THE LINK'}
            </Mono>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...story,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    overflow: 'hidden',
  },
  tag: {
    width,
    height,
    marginTop: 40,
    transform: [{ rotate: tag.tilt }],
  },
  drawing: {
    position: 'absolute',
    top: -stringRise,
    left: 0,
  },
  words: {
    flex: 1,
    paddingHorizontal: padding,
    paddingTop: holeY + hole + 18,
    paddingBottom: padding,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rule: {
    height: 1.5,
    marginTop: 8,
    backgroundColor: ink.rule,
  },
  label: {
    marginTop: 20,
    marginBottom: 2,
  },
  cells: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
  },
  cell: {
    flex: 1,
    gap: 4,
  },
  code: {
    gap: 6,
    marginTop: 'auto',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: ink.rule,
    borderStyle: 'solid',
  },
});
