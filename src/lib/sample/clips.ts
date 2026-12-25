import type { City, Clip, ClipAuthor, Place } from '../shapes';
import { ana, dev } from './people';
import { belemTower, castle, domLuisBridge, fushimiInari, jeronimos, kyoto, lisbon, monteAlban, oaxaca, porto, senhoraDoMonte } from './places';

const strae: ClipAuthor = {
  kind: 'strae',
  credits: {
    footage: [{ author: 'Sample footage author', url: 'https://www.pexels.com' }],
    music: 'Sample track',
    hasAiVoice: false,
  },
};
const creator: ClipAuthor = { kind: 'person', person: dev, hasCreatorBadge: true, isFollowed: true };
const uploader: ClipAuthor = { kind: 'person', person: ana, hasCreatorBadge: false, isFollowed: false };

function clip(id: string, author: ClipAuthor, caption: string, city: City, places: Place[], isLiked = false): Clip {
  return {
    id: `sample-clip-${id}`,
    author,
    caption: `Sample: ${caption}`,
    city,
    places: places.map((place, index) => ({ place, atSecond: index * 4 })),
    durationSeconds: 12,
    videoId: `sample-video-${id}`,
    poster: null,
    isLiked,
  };
}

export const sampleClips: Clip[] = [
  clip('sunrise', strae, 'sunrise over the rooftops', lisbon, [senhoraDoMonte], true),
  clip('belem', creator, 'a morning in Belém', lisbon, [belemTower, jeronimos], true),
  clip('bridge', uploader, 'walk the top deck at dusk', porto, [domLuisBridge]),
  clip('gates', strae, 'go before seven', kyoto, [fushimiInari]),
  clip('castle', creator, 'peacocks on the walls', lisbon, [castle]),
  clip('ruins', strae, 'the whole valley from up here', oaxaca, [monteAlban]),
];
