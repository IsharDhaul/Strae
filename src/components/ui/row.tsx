import { CaretRight } from 'phosphor-react-native/src/icons/CaretRight';
import { Children, createContext, Fragment, use, type ReactNode } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size, space } from '@/constants/layout';

const InGroup = createContext(false);

export type RowProps = {
  title: string;
  /** A second line under the title */
  subtitle?: string;
  /** Place in a ranking */
  rank?: number;
  /** An icon, an avatar or a thumbnail */
  leading?: ReactNode;
  /** A score, set in Newsreader */
  score?: string;
  /** The current setting, in grey */
  value?: string;
  /** Anything else at the end, such as a switch or a button */
  trailing?: ReactNode;
  /** Makes the title semibold */
  strong?: boolean;
  /** Red, for deleting or leaving */
  destructive?: boolean;
  /** Rows you can press show a chevron, unless they are destructive */
  onPress?: () => void;
};

/** One line in a list. Put several in a RowList or a RowGroup to get the hairlines. */
export function Row({
  title,
  subtitle,
  rank,
  leading,
  score,
  value,
  trailing,
  strong = false,
  destructive = false,
  onPress,
}: RowProps) {
  const grouped = use(InGroup);
  const style = [styles.row, { minHeight: grouped ? size.groupedRow : size.row }];

  const content = (
    <>
      {rank !== undefined && (
        <Text type="title3" color="ink3" style={styles.rank}>
          {rank}
        </Text>
      )}
      {leading}
      <View style={styles.words}>
        <Text type={strong ? 'headline' : 'body'} color={destructive ? 'red' : 'ink'}>
          {title}
        </Text>
        {subtitle !== undefined && (
          <Text type="subhead" color="ink2">
            {subtitle}
          </Text>
        )}
      </View>
      {score !== undefined && <Text type="title2">{score}</Text>}
      {value !== undefined && <Text color="ink2">{value}</Text>}
      {trailing}
      {onPress && !destructive && (
        <CaretRight size={size.chevron} color={colors.ink2} weight="bold" />
      )}
    </>
  );

  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <PressScale onPress={onPress} style={style}>
      {content}
    </PressScale>
  );
}

/** Rows on the page itself, split by hairlines. */
export function RowList({ children, ...rest }: ViewProps) {
  return (
    <View {...rest}>
      {Children.toArray(children).map((row, index) => (
        <Fragment key={index}>
          {index > 0 && <View style={styles.hairline} />}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

/** Rows on a card, for settings. */
export function RowGroup({ style, ...rest }: ViewProps) {
  return (
    <InGroup value={true}>
      <RowList style={[styles.group, style]} {...rest} />
    </InGroup>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    paddingVertical: space.s8,
  },
  rank: {
    minWidth: space.s24,
  },
  words: {
    flex: 1,
  },
  hairline: {
    height: size.hairline,
    backgroundColor: colors.line,
  },
  group: {
    backgroundColor: colors.s1,
    borderRadius: radius.card,
    paddingHorizontal: space.s16,
  },
});
