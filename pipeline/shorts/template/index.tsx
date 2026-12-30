// Where Remotion starts. The length of the video comes from the shots it is given.

import { Composition, registerRoot } from 'remotion';

import { video } from '../config.ts';
import { COMPOSITION, type VideoProps } from './layout.ts';
import { QuickClip } from './quick-clip.tsx';

const nothing: VideoProps = { shots: [], endCardFrames: 1, cityLabel: null };

registerRoot(() => (
  <Composition
    id={COMPOSITION}
    component={QuickClip}
    width={video.width}
    height={video.height}
    fps={video.fps}
    defaultProps={nothing}
    calculateMetadata={({ props }) => ({ durationInFrames: props.shots.reduce((sum, { frames }) => sum + frames, props.endCardFrames) })}
  />
));
