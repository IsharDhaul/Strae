import { StyleSheet } from 'react-native';

import { Text, type TextProps } from '@/components/ui/text';

/** What was typed stands out in what was found. Accents and capitals don't have to match, as in the search itself. */
export function MatchText({ text, query, ...rest }: TextProps & { text: string; query: string }) {
  const { start, end } = findMatch(text, query);
  return (
    <Text numberOfLines={1} {...rest}>
      {text.slice(0, start)}
      <Text style={styles.match}>{text.slice(start, end)}</Text>
      {text.slice(end)}
    </Text>
  );
}

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function findMatch(text: string, query: string): { start: number; end: number } {
  const wanted = plain(query.trim().replace(/^@/, ''));
  const none = { start: 0, end: 0 };
  if (wanted === '') return none;
  // Dropping an accent can change how long the text is, so each plain letter remembers where it came from.
  let letters = '';
  const from: number[] = [];
  let at = 0;
  for (const character of text) {
    for (const letter of plain(character)) {
      letters += letter;
      from.push(at);
    }
    at += character.length;
  }
  from.push(text.length);
  const inside = letters.indexOf(wanted);
  if (inside < 0) {
    // "Lisbon US" also says which country, which isn't in the name.
    const lastWord = wanted.lastIndexOf(' ');
    return lastWord > 0 ? findMatch(text, wanted.slice(0, lastWord)) : none;
  }
  // The start of a word is what someone meant, so it wins over the middle of an earlier one.
  const word = letters.startsWith(wanted) ? 0 : letters.indexOf(` ${wanted}`) + 1;
  const start = word > 0 ? word : letters.startsWith(wanted) ? 0 : inside;
  return { start: from[start], end: from[start + wanted.length] };
}

const styles = StyleSheet.create({
  match: {
    fontWeight: '600',
  },
});
