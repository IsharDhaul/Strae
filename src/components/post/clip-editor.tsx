// A clip playing above a strip of its frames. In `trim` mode the two ends of the strip can be
// dragged. In `moment` mode one line can be, to choose a cover or say when a place appears.
// While something is dragged the clip stops and follows the finger; after that it loops.

import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';

import { makeFrames, type Frame } from './frames';
import { Shade } from './shade';
import { clipRules, editor } from './sizes';
import { clock } from './words';

export type Range = { start: number; end: number };

type ClipEditorProps = {
  uri: string;
  /** The whole video's length */
  seconds: number;
  range: Range;
  onRange?: (range: Range) => void;
  /** Set to choose one moment instead of trimming */
  moment?: { second: number; label: string; onChange: (second: number) => void };
};

export function ClipEditor({ uri, seconds, range, onRange, moment }: ClipEditorProps) {
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const player = useVideoPlayer(uri, (created) => {
    created.timeUpdateEventInterval = 0.1;
  });
  const still = held || paused || moment !== undefined;

  useEffect(() => {
    if (still) {
      player.pause();
    } else {
      player.play();
    }
  }, [player, still]);

  const momentSecond = moment?.second;
  useEffect(() => {
    if (momentSecond !== undefined) seek(player, momentSecond);
  }, [player, momentSecond]);

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (still) return;
    // Half a second of slack, because a seek can land just before the frame asked for.
    if (currentTime >= range.end || currentTime < range.start - 0.5) seek(player, range.start);
  });
  useEventListener(player, 'playToEnd', () => {
    seek(player, range.start);
    if (!still) player.play();
  });

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={paused ? 'Play the clip' : 'Pause the clip'}
        disabled={moment !== undefined}
        onPress={() => setPaused(!paused)}
        style={styles.preview}>
        <VideoView player={player} nativeControls={false} contentFit="contain" style={styles.video} />
        <Shade />
        <Text type="footnote" color="white" style={styles.times}>
          {moment ? clock(moment.second - range.start) : `${clock(range.start)} to ${clock(range.end)}`}
        </Text>
      </Pressable>
      <Strip
        uri={uri}
        seconds={seconds}
        range={range}
        moment={moment}
        onHold={setHeld}
        onRange={(next, holding) => {
          onRange?.(next);
          seek(player, holding === 'start' ? next.start : next.end);
        }}
      />
    </>
  );
}

function seek(player: VideoPlayer, second: number) {
  player.currentTime = second;
}

type StripProps = Pick<ClipEditorProps, 'uri' | 'seconds' | 'range' | 'moment'> & {
  onHold: (held: boolean) => void;
  onRange: (range: Range, holding: End) => void;
};

type End = 'start' | 'end';

function Strip({ uri, seconds, range, moment, onHold, onRange }: StripProps) {
  const [width, setWidth] = useState(0);
  const frames = useFrames(uri, seconds);
  const xOf = (second: number) => (second / seconds) * width;

  const move = (end: End, second: number) => {
    const { minSeconds } = clipRules;
    onRange(
      end === 'start'
        ? { start: clamp(second, 0, range.end - minSeconds), end: range.end }
        : { start: range.start, end: clamp(second, range.start + minSeconds, seconds) },
      end,
    );
  };

  return (
    <View style={styles.strip}>
      <View style={styles.track} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <View style={styles.frames}>
          {frames.map((frame, index) => (
            <Image key={index} source={frame} contentFit="cover" style={styles.frame} />
          ))}
          <View style={[styles.cut, { left: 0, width: xOf(range.start) }]} />
          <View style={[styles.cut, { right: 0, width: width - xOf(range.end) }]} />
        </View>
        {width > 0 && (
          <>
            <View
              style={[
                styles.kept,
                {
                  left: xOf(range.start) - editor.frameBorder,
                  width: xOf(range.end - range.start) + editor.frameBorder * 2,
                },
              ]}
            />
            {moment ? (
              <MomentLine
                {...moment}
                x={xOf(moment.second)}
                secondAt={(x) => clamp((x / width) * seconds, range.start, range.end)}
                spoken={clock(moment.second - range.start)}
              />
            ) : (
              (['start', 'end'] as const).map((end) => (
                <Handle
                  key={end}
                  end={end}
                  x={xOf(range[end])}
                  second={range[end]}
                  secondsPerPoint={seconds / width}
                  onHold={onHold}
                  onMove={(second) => move(end, second)}
                />
              ))
            )}
          </>
        )}
      </View>
    </View>
  );
}

type HandleProps = {
  end: End;
  x: number;
  second: number;
  secondsPerPoint: number;
  onHold: (held: boolean) => void;
  onMove: (second: number) => void;
};

/** The touch area over one end of the bone frame. The frame itself is the drawing. */
function Handle({ end, x, second, secondsPerPoint, onHold, onMove }: HandleProps) {
  const from = useRef(second);
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: () => {
      from.current = second;
      onHold(true);
    },
    onUpdate: (event) => onMove(from.current + event.translationX * secondsPerPoint),
    onFinalize: () => onHold(false),
  });

  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={end === 'start' ? 'Start of the clip' : 'End of the clip'}
        accessibilityValue={{ text: clock(second) }}
        accessibilityActions={adjust}
        onAccessibilityAction={({ nativeEvent }) => onMove(second + stepOf(nativeEvent.actionName))}
        style={[styles.handle, { left: x - size.touch / 2 }]}
      />
    </GestureDetector>
  );
}

type MomentLineProps = {
  label: string;
  second: number;
  onChange: (second: number) => void;
  x: number;
  secondAt: (x: number) => number;
  spoken: string;
};

/** The whole strip takes the finger, so a tap jumps straight there. */
function MomentLine({ label, second, onChange, x, secondAt, spoken }: MomentLineProps) {
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: (event) => onChange(secondAt(event.x)),
    onUpdate: (event) => onChange(secondAt(event.x)),
  });

  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: spoken }}
        accessibilityActions={adjust}
        onAccessibilityAction={({ nativeEvent }) => onChange(secondAt(x) + stepOf(nativeEvent.actionName))}
        style={StyleSheet.absoluteFill}>
        <View style={[styles.marker, { left: x - editor.marker / 2 }]} />
      </View>
    </GestureDetector>
  );
}

const adjust = [{ name: 'increment' }, { name: 'decrement' }];
const stepOf = (action: string) => (action === 'increment' ? editor.step : -editor.step);

function clamp(value: number, low: number, high: number) {
  return Math.min(Math.max(value, low), high);
}

/** Empty until they are made. If that fails the strip stays plain and still works. */
function useFrames(uri: string, seconds: number): Frame[] {
  const [frames, setFrames] = useState<Frame[]>([]);

  useEffect(() => {
    let current = true;
    const times = Array.from({ length: editor.frames }, (_, index) => (seconds * (index + 0.5)) / editor.frames);
    makeFrames(uri, times).then(
      (made) => current && setFrames(made),
      (error) => console.warn('The strip has no pictures', error),
    );
    return () => {
      current = false;
    };
  }, [uri, seconds]);

  return frames;
}

const styles = StyleSheet.create({
  preview: {
    // Shrinks on a short phone, so the strip always fits under it.
    flexShrink: 1,
    height: editor.previewHeight,
    aspectRatio: editor.previewRatio,
    alignSelf: 'center',
    marginTop: space.s12,
    overflow: 'hidden',
    borderRadius: radius.heroPhoto,
    backgroundColor: colors.s1,
  },
  video: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  times: {
    position: 'absolute',
    left: space.s12,
    bottom: space.s8,
  },
  strip: {
    marginTop: space.s24,
    paddingHorizontal: screenMargin,
  },
  track: {
    height: editor.stripHeight,
  },
  frames: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    overflow: 'hidden',
    borderRadius: radius.field - editor.frameBorder,
    backgroundColor: colors.s2,
  },
  frame: {
    flex: 1,
  },
  cut: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: colors.glassOverClip,
  },
  kept: {
    position: 'absolute',
    top: -editor.frameBorder,
    bottom: -editor.frameBorder,
    borderWidth: editor.frameBorder,
    borderRadius: radius.field,
    borderColor: colors.ink,
    pointerEvents: 'none',
  },
  handle: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: size.touch,
  },
  marker: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: editor.marker,
    borderRadius: radius.capsule,
    backgroundColor: colors.ink,
  },
});
