import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { FailedState, LoadingShape, LoadingState } from '@/components/ui/states';
import { radius, screenMargin, space } from '@/constants/layout';

import { ClipEditor } from './clip-editor';
import type { LibraryVideo } from './library';
import { editor } from './sizes';
import { usePlayable } from './use-playable';

type LoadedEditorProps = Omit<ComponentProps<typeof ClipEditor>, 'uri' | 'seconds'> & { video: LibraryVideo };

/** The editor, or its shapes while the video is fetched, or a way to try again. */
export function LoadedEditor({ video, ...rest }: LoadedEditorProps) {
  const playable = usePlayable(video);

  switch (playable.kind) {
    case 'ready':
      return <ClipEditor uri={playable.uri} seconds={video.seconds} {...rest} />;
    case 'loading':
      return (
        <LoadingState>
          <View style={styles.shapes}>
            <LoadingShape
              width={editor.previewHeight * editor.previewRatio}
              height={editor.previewHeight}
              radius={radius.heroPhoto}
            />
            <LoadingShape width="100%" height={editor.stripHeight} radius={radius.field} />
          </View>
        </LoadingState>
      );
    case 'failed':
      return (
        <View style={styles.failed}>
          <FailedState
            title="This video didn’t open"
            message="It may still be in iCloud, which needs a connection. The video itself is safe."
            onRetry={playable.retry}
          />
        </View>
      );
  }
}

const styles = StyleSheet.create({
  shapes: {
    alignItems: 'center',
    gap: space.s24,
    marginTop: space.s12,
    paddingHorizontal: screenMargin,
  },
  failed: {
    marginTop: space.s56,
    paddingHorizontal: screenMargin,
  },
});
