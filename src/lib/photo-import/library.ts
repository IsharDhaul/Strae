// Reads the date and place of each photo. Never opens a photo and never sends anything anywhere
// (PRD R33). The older half of expo-media-library is used on purpose: on iPhone it hands over the
// places with the list, where the newer one asks for each photo in turn, which is far too slow for
// thousands.

import { addListener, presentPermissionsPicker, requestPermissionsAsync } from 'expo-media-library';
import { getAssetsAsync, MediaType, SortBy } from 'expo-media-library/legacy';

import type { Photo } from './photo';

const PAGE = 500;

export type PhotoAccess = 'all' | 'limited' | 'refused';

/** Shows Apple's question the first time. After that it only answers, so nobody is asked twice. */
export async function askForPhotos(): Promise<PhotoAccess> {
  const { granted, accessPrivileges } = await requestPermissionsAsync(false, ['photo']);
  if (accessPrivileges === 'limited') return 'limited';
  return granted ? 'all' : 'refused';
}

/** Every photo Strae may see, or those taken between two times, oldest first, a page at a time. */
export async function* readPhotos(window?: {
  after: number;
  before: number;
}): AsyncGenerator<{ photos: Photo[]; total: number }> {
  let after: string | undefined;
  for (;;) {
    const page = await getAssetsAsync({
      first: PAGE,
      after,
      createdAfter: window?.after,
      createdBefore: window?.before,
      mediaType: MediaType.photo,
      sortBy: [[SortBy.creationTime, true]],
    });
    yield {
      total: page.totalCount,
      photos: page.assets.map(({ uri, creationTime, location }) => ({
        // expo-image draws this `ph://` address as the photo.
        id: uri,
        takenAt: creationTime,
        place: location ?? null,
      })),
    };
    if (!page.hasNextPage || page.assets.length === 0) return;
    after = page.endCursor;
  }
}

/** Apple's own sheet for choosing which photos Strae can see. `onChange` is called if they change. */
export function chooseMorePhotos(onChange: () => void): () => void {
  const changes = addListener(onChange);
  void presentPermissionsPicker(['photo']);
  return () => changes.remove();
}
