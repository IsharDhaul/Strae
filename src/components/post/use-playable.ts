import { useCallback, useEffect, useState } from 'react';

import { playableUri, type LibraryVideo } from './library';

type Playable = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; uri: string };

/** Gets the file behind a video, which can mean waiting for iCloud. */
export function usePlayable(video: LibraryVideo): Playable & { retry: () => void } {
  const [state, setState] = useState<Playable>(
    video.uri === null ? { kind: 'loading' } : { kind: 'ready', uri: video.uri },
  );

  const load = useCallback(
    () =>
      playableUri(video).then(
        (uri) => setState({ kind: 'ready', uri }),
        (error) => {
          console.warn('A video could not be opened', error);
          setState({ kind: 'failed' });
        },
      ),
    [video],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return {
    ...state,
    retry: () => {
      setState({ kind: 'loading' });
      void load();
    },
  };
}
