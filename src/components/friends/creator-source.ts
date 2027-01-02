// Where a creator's page (5.10) and every Follow button get a creator from. Clips are samples until
// C6, and the people who made them are made up, so the database has nobody by their ID: their page
// and their Follow are answered here, from the same sample clips. Anyone real goes to friends.ts.

import { getCreator, getCreatorLink, setFollowing } from '@/lib/data/friends';
import { samplePeople } from '@/lib/sample/people';
import { lisbon } from '@/lib/sample/places';
import { state } from '@/lib/sample/state';
import { monthsAgo, respond } from '@/lib/sample/tools';
import { DataError, type Creator } from '@/lib/shapes';

export type CreatorSource = {
  /** Made up. Their page says so */
  isSample: boolean;
  getCreator: (personId: string) => Promise<Creator>;
  getLink: (personId: string) => Promise<{ url: string }>;
  setFollowing: (personId: string, isFollowed: boolean) => Promise<void>;
};

const real: CreatorSource = { isSample: false, getCreator, getLink: getCreatorLink, setFollowing };

/** How many people follow each made-up creator, before the user does. */
const FOLLOWERS = 1203;

const clipsBy = (personId: string) =>
  state.clips.filter(({ author }) => author.kind === 'person' && author.person.id === personId);

const sample: CreatorSource = {
  isSample: true,
  async getCreator(personId) {
    await respond(undefined);
    const clips = clipsBy(personId);
    const [first] = clips;
    const person = samplePeople.find((each) => each.id === personId);
    if (!person || !first || first.author.kind !== 'person') throw new DataError('not-found');
    const { hasCreatorBadge, isFollowed } = first.author;
    return {
      person,
      hasCreatorBadge,
      bio: hasCreatorBadge ? 'Sample bio: slow mornings and long walks' : null,
      // Only a signed creator has a city. Nobody else's is ever shown (PRD rule 20).
      livesIn: hasCreatorBadge ? lisbon : null,
      postingSince: monthsAgo(14),
      clipCount: clips.length,
      placeCount: new Set(clips.flatMap(({ places }) => places.map(({ place }) => place.id))).size,
      followerCount: FOLLOWERS + Number(isFollowed),
      isFollowed,
    };
  },
  getLink: (personId) => respond({ url: `strae://creator/${personId}` }),
  async setFollowing(personId, isFollowed) {
    await respond(undefined);
    // On the clips themselves, so the Following tab gains or loses them, as it will with real ones.
    state.clips = state.clips.map((clip) =>
      clip.author.kind === 'person' && clip.author.person.id === personId
        ? { ...clip, author: { ...clip.author, isFollowed } }
        : clip,
    );
  },
};

/** Every made-up ID starts the same way, and no real one can. */
export const isSamplePerson = (personId: string) => personId.startsWith('sample-');

export const creatorSourceFor = (personId: string): CreatorSource => (isSamplePerson(personId) ? sample : real);
