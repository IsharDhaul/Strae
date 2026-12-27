// The search box for a city, on 1.9, 1.18 and 1.22. The search itself is the one the Search tab uses.
// It runs on the phone only, because what is typed on 1.9 says where someone lives (PRD rule 20).

import { MagnifyingGlass } from 'phosphor-react-native/src/icons/MagnifyingGlass';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { MatchText } from '@/components/search/match-text';
import { searchField } from '@/components/search/sizes';
import { PressScale } from '@/components/ui/press-scale';
import { RowList } from '@/components/ui/row';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { textStyles } from '@/constants/fonts';
import { radius, size, space } from '@/constants/layout';
import type { City } from '@/lib/cities';
import { closestName, findByName, prepareNames } from '@/lib/cities/names';
import { mainCityNear } from '@/lib/home';

type CitySearchProps = {
  /** The most cities shown at once. Left out, everything found */
  most?: number;
  onPick: (city: City) => void;
};

export function CitySearch({ most, onPick }: CitySearchProps) {
  const [text, setText] = useState('');
  const words = text.trim();
  useEffect(prepareNames, []);

  const { cities, didYouMean } = useMemo(() => {
    const matches = findByName(words);
    const found = matches.flatMap((match) => (match.kind === 'city' ? [match.city] : [])).slice(0, most);
    return {
      cities: found.map((city) => ({ city, where: whereIs(city, found) })),
      didYouMean: matches.length === 0 ? closestName(words) : null,
    };
  }, [most, words]);

  return (
    <View style={styles.search}>
      <View style={styles.field}>
        <MagnifyingGlass size={searchField.icon} color={colors.ink} />
        <TextInput
          accessibilityLabel="City or town"
          autoCorrect={false}
          autoFocus
          clearButtonMode="while-editing"
          enterKeyHint="search"
          keyboardAppearance="dark"
          onChangeText={setText}
          placeholder="City or town"
          placeholderTextColor={colors.ink3}
          selectionColor={colors.tide}
          style={[textStyles.body, styles.input]}
          value={text}
        />
      </View>
      {cities.length > 0 ? (
        <RowList>
          {cities.map(({ city, where }) => (
            <PressScale
              key={city.id}
              accessibilityLabel={`${city.name}, ${where}`}
              onPress={() => {
                setText('');
                onPick(city);
              }}
              style={styles.row}>
              <MatchText text={city.name} query={words} />
              <Text type="subhead" color="ink2" numberOfLines={1}>
                {where}
              </Text>
            </PressScale>
          ))}
        </RowList>
      ) : didYouMean !== null ? (
        <PressScale
          accessibilityLabel={`Did you mean ${didYouMean}?`}
          hitSlop={space.s12}
          onPress={() => setText(didYouMean)}
          style={styles.miss}>
          <Text color="ink2">
            Did you mean <Text style={styles.link}>{didYouMean}</Text>?
          </Text>
        </PressScale>
      ) : (
        words.length > 1 && (
          <Text color="ink2" accessibilityLiveRegion="polite" style={styles.miss}>
            No city with that name. Try the nearest bigger one.
          </Text>
        )
      )}
    </View>
  );
}

/**
 * The country. The phone doesn't know states and regions, so when two cities would read the same, the
 * big city nearby tells them apart.
 */
function whereIs(city: City, found: City[]): string {
  const looksTheSame = found.some(
    ({ id, name, countryCode }) => id !== city.id && name === city.name && countryCode === city.countryCode,
  );
  const main = looksTheSame ? mainCityNear(city) : city;
  return main.id === city.id ? city.country : `Near ${main.name}, ${city.country}`;
}

const styles = StyleSheet.create({
  search: {
    gap: space.s8,
    marginTop: space.s16,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: searchField.gap,
    minHeight: searchField.height,
    paddingHorizontal: searchField.padding,
    borderRadius: radius.capsule,
    backgroundColor: colors.s2,
  },
  input: {
    flex: 1,
    // A browser gives text fields a width of their own.
    minWidth: 0,
    minHeight: searchField.height,
    padding: 0,
    // iOS sets text with a line height low in its box, so the field centres it by itself.
    lineHeight: undefined,
    color: colors.ink,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  row: {
    justifyContent: 'center',
    minHeight: size.row,
    paddingVertical: space.s8,
  },
  miss: {
    marginTop: space.s12,
  },
  link: {
    color: colors.ink,
    textDecorationLine: 'underline',
  },
});
