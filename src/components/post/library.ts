// The videos on this phone. The grid reads the photo library when it may. Without that permission,
// and in a browser, Apple's own picker still works, because it hands over only what was chosen.

import { launchImageLibraryAsync, VideoExportPreset } from 'expo-image-picker';
import { Asset, AssetField, MediaType, Query, requestPermissionsAsync } from 'expo-media-library';
import { Platform } from 'react-native';

import { makeFrames, type Frame } from './frames';
import { clipRules, pickGrid } from './sizes';

const OUR_FOLDER = '/Containers/Data/Application/';

export type LibraryVideo = {
  id: string;
  /** Null until `playableUri` has asked the photo library for the file. */
  uri: string | null;
  seconds: number;
  picture: Frame | null;
};

export type LibraryAccess = 'all' | 'limited' | 'refused';

export async function askForLibrary(): Promise<LibraryAccess> {
  const { granted, accessPrivileges } = await requestPermissionsAsync(false, ['video']);
  if (accessPrivileges === 'limited') return 'limited';
  return granted ? 'all' : 'refused';
}

/** One page, newest first. */
export async function readLibrary(offset: number): Promise<LibraryVideo[]> {
  const found = await new Query()
    .eq(AssetField.MEDIA_TYPE, MediaType.VIDEO)
    .orderBy({ key: AssetField.CREATION_TIME, ascending: false })
    .offset(offset)
    .limit(pickGrid.page)
    .exeForMetadata();
  // expo-image draws a `ph://` ID as the video's own thumbnail.
  return found.map(({ id, duration }) => ({ id, uri: null, seconds: (duration ?? 0) / 1000, picture: id }));
}

/**
 * What the player and the stills can open. Can take a while: a video kept in iCloud is downloaded
 * first.
 */
export async function playableUri(video: LibraryVideo): Promise<string> {
  if (video.uri !== null) return video.uri;
  const file = await new Asset(video.id).getUri();
  // iOS won't let the player open a file inside the photo library by its path, and shows nothing
  // instead. By its `ph://` ID it can. A slow-motion video is the exception: `getUri` makes a copy
  // of it in our own folder, and only that copy plays.
  return file.includes(OUR_FOLDER) ? file : video.id;
}

/** Empty when the person closes the picker without choosing. */
export async function openSystemPicker(): Promise<LibraryVideo[]> {
  const { assets } = await launchImageLibraryAsync({
    mediaTypes: ['videos'],
    allowsMultipleSelection: true,
    orderedSelection: true,
    selectionLimit: clipRules.maxClips,
    // The default hands over the original file, and iOS then demands the permission we don't have.
    videoExportPreset: VideoExportPreset.HighestQuality,
  });

  const videos: LibraryVideo[] = [];
  for (const { uri, duration } of assets ?? []) {
    // Milliseconds on a phone, seconds in a browser.
    const seconds = (duration ?? 0) / (Platform.OS === 'web' ? 1 : 1000);
    const [picture] = await makeFrames(uri, [0]).catch(() => [null]);
    videos.push({ id: uri, uri, seconds, picture });
  }
  return videos;
}
