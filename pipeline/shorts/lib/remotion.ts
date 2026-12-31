// Draws the video with Remotion, in a copy of Chrome that Remotion downloads the first time.
// Remotion is free for a company of up to three people, and freelancers who work on this count too
// (https://www.remotion.dev/docs/license). No license key is set, so it reports nothing to them.

import { join } from 'node:path';

import { COMPOSITION, type VideoProps } from '../template/layout.ts';
import { ShortsError } from './errors.ts';

/** `folder` holds every file the video uses. Tests put a stand-in here, so they need no browser. */
export type DrawVideo = (job: { props: VideoProps; folder: string; bundleFolder: string; file: string }) => Promise<void>;

export const drawVideo: DrawVideo = async ({ props, folder, bundleFolder, file }) => {
  // Loaded only when needed, because they are big and most runs of the tests never draw.
  const { bundle } = await import('@remotion/bundler');
  const { renderMedia, selectComposition } = await import('@remotion/renderer');
  try {
    const entryPoint = join(import.meta.dirname, '../template/index.tsx');
    const serveUrl = await bundle({ entryPoint, publicDir: folder, outDir: bundleFolder });
    const shared = { serveUrl, inputProps: props, logLevel: 'error' as const };
    const composition = await selectComposition({ ...shared, id: COMPOSITION });
    await renderMedia({
      ...shared,
      composition,
      codec: 'h264',
      crf: 18,
      // Remotion's advice for true colors.
      imageFormat: 'png',
      colorSpace: 'bt709',
      pixelFormat: 'yuv420p',
      muted: true,
      outputLocation: file,
      overwrite: true,
    });
  } catch (error) {
    throw new ShortsError(`Remotion could not draw the video: ${error instanceof Error ? error.message : String(error)}`);
  }
};
