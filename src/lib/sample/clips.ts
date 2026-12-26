import type { City, Clip, ClipAuthor, ClipCredit, Place } from '../shapes';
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

function clip(id: string, author: ClipAuthor, caption: string, city: City, places: Place[], likeCount: number, isLiked = false): Clip {
  return {
    id: `sample-clip-${id}`,
    author,
    caption: `Sample: ${caption}`,
    city,
    places: places.map((place, index) => ({ place, atSecond: index * 4 })),
    durationSeconds: 12,
    videoId: `sample-video-${id}`,
    poster: null,
    likeCount,
    viewCount: likeCount * 9 + 20,
    isLiked,
  };
}

export function creditFor({ id, author }: Clip): ClipCredit {
  return { clipId: id, by: author.kind === 'person' ? author.person.username : null };
}

export const sampleClips: Clip[] = [
  clip('sunrise', strae, 'sunrise over the rooftops', lisbon, [senhoraDoMonte], 2418, true),
  clip('belem', creator, 'a morning in Belém', lisbon, [belemTower, jeronimos], 912, true),
  clip('bridge', uploader, 'walk the top deck at dusk', porto, [domLuisBridge], 37),
  clip('gates', strae, 'go before seven', kyoto, [fushimiInari], 12650),
  clip('castle', creator, 'peacocks on the walls', lisbon, [castle], 1),
  clip('ruins', strae, 'the whole valley from up here', oaxaca, [monteAlban], 0),
];
