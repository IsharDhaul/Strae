// One clip's picture and sound. The still frame stays on top until the video has drawn its first
// frame, so there is never a black one. Only the clip on screen plays: the ones beside it are loaded
// and held at the start.

import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView, type VideoSource } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { withTiming, Easing, type SharedValue } from 'react-native-reanimated';

import { videoFor } from '@/components/clip/sample-videos';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { space } from '@/constants/layout';
import { DataError, type Clip, type WatchEvent } from '@/lib/shapes';
import { getClipVideo, type ClipVideoFiles } from '@/lib/video';

const UPDATE_SECONDS = 0.25;

export type ClipVideoProps = {
  clip: Clip;
  /** Close enough to the clip on screen to be worth loading */
  isNear: boolean;
  /** The one on screen */
  isCurrent: boolean;
  /** Held, or covered by another screen */
  isPaused: boolean;
  /** From 0 to 1 */
  progress: SharedValue<number>;
  onWatched: (watch: WatchEvent) => void;
};

export function ClipVideo({ isNear, ...rest }: ClipVideoProps) {
  const { clip } = rest;
  const [tries, setTries] = useState(0);
  const [drawn, setDrawn] = useState(false);
  const [failed, setFailed] = useState(false);
  const [files, setFiles] = useState<ClipVideoFiles | null>(null);
  const sample = videoFor(clip.videoId);
  const video = sample?.video ?? files?.video;
  const pictureUrl = files?.pictureUrl ?? clip.poster?.url;
  // One name for the picture whichever link it came by, so a new link doesn't load it again.
  const still = pictureUrl ? { uri: pictureUrl, cacheKey: clip.id } : sample?.still;

  // Scrolled away, the player is let go, so the still has to be back before it returns.
  if (!isNear && (drawn || failed || files || tries > 0)) {
    setDrawn(false);
    setFailed(false);
    setFiles(null);
    setTries(0);
  }

  const needsLink = isNear && !sample;
  useEffect(() => {
    if (!needsLink) return;
    let isCurrent = true;
    getClipVideo(clip.id, { isFresh: tries > 0 }).then(
      (found) => isCurrent && setFiles(found),
      (error: unknown) => {
        if (!isCurrent) return;
        console.warn(`Clip ${clip.id} got no link:`, error instanceof DataError ? error.reason : 'unknown');
        setFailed(true);
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [clip.id, needsLink, tries]);

  return (
    <View style={styles.fill}>
      {video && isNear && !failed && (
        <Player
          key={tries}
          source={video}
          onDrawn={() => setDrawn(true)}
          onFailed={() => setFailed(true)}
          {...rest}
        />
      )}
      {!drawn && still !== undefined && <Image source={still} cachePolicy="memory" contentFit="cover" style={styles.cover} />}
      {failed && (
        <View style={styles.failed}>
          <Text type="subhead" color="white">
            This clip didn’t load
          </Text>
          <Button
            label="Try again"
            kind="secondary"
            size="medium"
            onPress={() => {
              setFailed(false);
              setFiles(null);
              setTries(tries + 1);
            }}
          />
        </View>
      )}
    </View>
  );
}

type PlayerProps = Omit<ClipVideoProps, 'isNear'> & {
  source: VideoSource;
  onDrawn: () => void;
  onFailed: () => void;
};

function Player({ clip, source, isCurrent, isPaused, progress, onWatched, onDrawn, onFailed }: PlayerProps) {
  const player = useVideoPlayer(source, (made) => {
    made.loop = true;
  });
  const watched = useRef({ seconds: 0, finished: 0, at: 0 });
  const isPlaying = isCurrent && !isPaused;

  useEffect(() => {
    // A player is an object outside React that is meant to be changed like this.
    // eslint-disable-next-line react-hooks/immutability
    player.timeUpdateEventInterval = isPlaying ? UPDATE_SECONDS : 0;
    if (isPlaying) player.play();
    else player.pause();
  }, [player, isPlaying]);

  // Leaving a clip sends how long it was watched, and it starts again next time.
  useEffect(() => {
    if (!isCurrent) return;
    return () => {
      const { seconds, finished } = watched.current;
      watched.current = { seconds: 0, finished: 0, at: 0 };
      if (seconds > 0) onWatched({ clipId: clip.id, secondsWatched: seconds, timesFinished: finished });
    };
  }, [clip.id, isCurrent, onWatched]);

  useEffect(() => {
    if (isCurrent) return;
    // eslint-disable-next-line react-hooks/immutability
    player.currentTime = 0;
    progress.set(0);
  }, [isCurrent, player, progress]);

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (!isPlaying) return;
    const length = player.duration || clip.durationSeconds;
    const last = watched.current;
    // Going backwards means it reached the end and started again.
    const startedAgain = currentTime < last.at;
    watched.current = {
      seconds: last.seconds + (startedAgain ? length - last.at + currentTime : currentTime - last.at),
      finished: last.finished + (startedAgain ? 1 : 0),
      at: currentTime,
    };
    const share = Math.min(currentTime / length, 1);
    progress.set(startedAgain ? share : withTiming(share, { duration: UPDATE_SECONDS * 1000, easing: Easing.linear }));
  });

  useEventListener(player, 'statusChange', ({ status }) => {
    if (status !== 'error') return;
    // The player's own message is left out, because it can hold the link.
    console.warn(`Clip ${clip.id} didn't play`);
    onFailed();
  });

  return (
    <VideoView
      player={player}
      nativeControls={false}
      contentFit="cover"
      playsInline
      onFirstFrameRender={onDrawn}
      style={styles.video}
    />
  );
}

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.s1,
  },
  cover: StyleSheet.absoluteFill,
  video: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  failed: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s12,
    backgroundColor: colors.scrim,
  },
});
