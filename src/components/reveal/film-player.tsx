// Plays a film: the map under it, black when the film cuts, and its words on top. One clock drives
// all of it, so what is drawn and what is said can't drift apart.

import { selectionAsync } from 'expo-haptics';
import { useEffect, useRef, type ComponentType } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

import { useClock } from '@/components/reveal/clock';
import { cameraAt, frameAt, type Film, type Words } from '@/components/reveal/film';
import { RevealMap } from '@/components/reveal/reveal-map';
import { colors } from '@/constants/colors';

export type TitlesProps = { words: Words; opacity: number; t: number };

type FilmPlayerProps = {
  film: Film;
  /** False holds the first frame, which is black, while the map loads under it */
  isRolling: boolean;
  /** How this version sets its words */
  Titles: ComponentType<TitlesProps>;
  credits: 'top' | 'bottom';
  onReady: () => void;
  onFailed: () => void;
  onEnd: () => void;
};

export function FilmPlayer({ film, isRolling, Titles, credits, onReady, onFailed, onEnd }: FilmPlayerProps) {
  const t = useClock(isRolling, film.ms, onEnd);
  const frame = frameAt(film, t);
  const ticked = useRef(0);
  const spoken = useRef(new Set<string>());

  useEffect(() => {
    const due = film.ticks.filter((tick) => tick <= t).length;
    if (due > ticked.current && Platform.OS !== 'web') void selectionAsync();
    ticked.current = due;
  }, [film, t]);

  // The words are under the button that skips, so VoiceOver can't reach them. They are read out.
  const newest = frame.words.at(-1)?.words;
  useEffect(() => {
    if (!newest || spoken.current.has(newest.id)) return;
    spoken.current.add(newest.id);
    AccessibilityInfo.announceForAccessibility(newest.spoken);
  }, [newest]);

  return (
    <View style={styles.fill}>
      <RevealMap
        move={film.moves[frame.move]}
        moveIndex={frame.move}
        camera={cameraAt(film, t)}
        frame={frame}
        credits={credits}
        onReady={onReady}
        onFailed={onFailed}
      />
      {film.caption && <View style={[styles.caption, { top: film.caption.top, opacity: frame.caption }]} />}
      <View style={[styles.black, { opacity: frame.black }]} />
      {frame.words.map(({ words, opacity }) => (
        <Titles key={words.id} words={words} opacity={opacity} t={t} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFill,
  },
  caption: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg,
    pointerEvents: 'none',
  },
  black: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
    pointerEvents: 'none',
  },
});
