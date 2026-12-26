// The videos on this phone. The grid reads the photo library when it may. Without that permission,
// and in a browser, Apple's own picker still works, because it hands over only what was chosen.

import { launchImageLibraryAsync, VideoExportPreset } from 'expo-image-picker';
import { Asset, AssetField, MediaType, Query, requestPermissionsAsync } from 'expo-media-library';
import { Platform } from 'react-native';

import { makeFrames, type Frame } from './frames';
import { clipRules, pickGrid } from './sizes';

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

/** Can take a while: a video kept in iCloud is downloaded first. */
export async function playableUri(video: LibraryVideo): Promise<string> {
  return video.uri ?? new Asset(video.id).getUri();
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
