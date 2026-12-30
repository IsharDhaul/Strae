import { requireOptionalNativeModule } from 'expo';

type CleanVideoModule = {
  /**
   * Saves the part from `start` to `end`, in seconds, as a new video with no location or other personal
   * details, and returns its address. `uri` is a file or a `ph://` ID. Fails if any detail is left.
   * The caller deletes the new file.
   */
  cleanVideo(uri: string, start: number, end: number): Promise<string>;
};

/** Null in a browser, and in a build made before this module was added. */
export default requireOptionalNativeModule<CleanVideoModule>('CleanVideo');
