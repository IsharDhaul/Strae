// A made-up profile, for looking at every state of it on a phone without changing anything real.
// Only a development build has it: open strae://profile?sample=full, or `empty`, `under-18`,
// `loading`, `failed` or `signed-out` in place of `full`. It starts again each time the app does.

import { globeDataOf } from '@/components/home/data';
import { loadSampleHome } from '@/components/home/sample';
import type { ProfileData, ProfileSource } from '@/components/profile/data';
import { hoursFromNow, respond } from '@/lib/sample/tools';
import { DataError, type Account, type StoryCard, type Upload } from '@/lib/shapes';

export const sampleNames = ['full', 'empty', 'under-18', 'loading', 'failed', 'signed-out'] as const;
export type SampleName = (typeof sampleNames)[number];

export const asSampleName = (value: string | undefined): SampleName | null =>
  (__DEV__ && sampleNames.find((name) => name === value)) || null;

/** Which of Home's made-up globes each state borrows, so a trip opens the same sample trip. */
export const homeSampleOf = (name: SampleName) => (name === 'empty' ? 'empty' : 'trips');

const upload = (id: string, status: Upload['status'], caption: string, hoursAgo: number, statusReason: string | null = null): Upload => ({
  id: `sample-upload-${id}`,
  status,
  statusReason,
  caption,
  poster: null,
  createdAt: hoursFromNow(-hoursAgo),
  clipId: status === 'live' ? `sample-upload-${id}` : null,
});

const firstUploads = (): Upload[] => [
  upload('sending', 'uploading', 'Sample: the ferry out to Burano', 0),
  upload('review', 'in-review', 'Sample: sunrise at the Rialto market', 3),
  upload('rejected', 'rejected', 'Sample: my cat on the balcony', 30, 'Not a travel clip'),
  upload('live', 'live', 'Sample: tram 28 up the hill', 200),
  upload('removed', 'removed', 'Sample: rooftop at dusk', 900, 'The license ended'),
];

const firstCards = (): StoryCard[] => [
  {
    id: 'sample-card-japan',
    pastTripId: 'sample-past-japan',
    tripName: 'Sample: Tokyo to Osaka',
    style: 'boarding-pass',
    shows: ['days', 'cities'],
    showsStartingCity: false,
    madeAt: hoursFromNow(-300),
  },
  {
    id: 'sample-card-iberia',
    pastTripId: 'sample-past-iberia',
    tripName: 'Sample: Lisbon to Madrid',
    style: 'receipt',
    shows: ['days', 'cities', 'photos'],
    showsStartingCity: false,
    madeAt: hoursFromNow(-2000),
  },
];

// What the sample reads and changes, so a delete or a new name shows on the next read.
const state = {
  name: 'Sam Ortiz',
  username: 'sam.ortiz',
  photoUri: null as string | null,
  uploads: firstUploads(),
  cards: firstCards(),
};

function accountOf(name: SampleName): Account {
  const isUnder18 = name === 'under-18';
  const joined = new Date();
  joined.setDate(joined.getDate() - 37);
  return {
    id: 'sample-you',
    name: state.name,
    username: state.username,
    photo: state.photoUri === null ? null : { url: state.photoUri, credit: null },
    birthDate: isUnder18 ? `${new Date().getFullYear() - 17}-01-01` : '2003-05-14',
    isUnder18,
    joinedOn: joined.toISOString().slice(0, 10),
    phone: null,
    email: 'sample@example.com',
    connectedAccounts: [],
    phoneVerified: !isUnder18,
    findableByPhone: !isUnder18,
    uploadTier: isUnder18 ? 'viewer' : 'uploader',
    postingLockedBy: isUnder18 ? 'under-18' : null,
    visibility: name === 'empty' ? 'only-me' : 'friends',
    travelStyle: { travelsFor: [], travelsWith: null, pace: null, dailyBudget: null },
    onboardingStep: 'done',
    allowsAiPlanning: null,
  };
}

async function load(name: SampleName): Promise<ProfileData> {
  // Long enough to see the loading shapes, which only show after 300 ms.
  if (name === 'loading') await new Promise((resolve) => setTimeout(resolve, 6000));
  await respond(undefined);
  if (name === 'failed') throw new DataError('offline');
  if (name === 'signed-out') throw new DataError('signed-out');
  const home = await loadSampleHome(homeSampleOf(name));
  const isEmpty = name === 'empty';
  return {
    account: accountOf(name),
    globe: globeDataOf(home),
    homes: home.starts?.homes ?? null,
    trips: home.trips,
    standing: home.scroll.standing && { position: home.scroll.standing.position, outOf: home.scroll.standing.outOf },
    friendCount: isEmpty ? 0 : 8,
    requestCount: isEmpty ? 0 : 1,
  };
}

export function sampleProfile(name: SampleName): ProfileSource {
  const isBare = name === 'empty' || name === 'under-18';
  return {
    isSample: true,
    load: () => load(name),
    getUploads: () => respond(isBare ? [] : state.uploads),
    async deleteUpload(uploadId) {
      await respond(undefined);
      state.uploads = state.uploads.filter((each) => each.id !== uploadId);
    },
    getCards: () => respond(isBare ? [] : state.cards),
    // One name is always taken, so the answer can be seen.
    isUsernameFree: (username) => respond(username !== 'taken'),
    async saveNames(changes) {
      await respond(undefined);
      if (changes.username === 'taken') throw new DataError('not-allowed');
      state.name = changes.name ?? state.name;
      state.username = changes.username ?? state.username;
      return accountOf(name);
    },
    async savePhoto(uri) {
      await respond(undefined);
      state.photoUri = uri;
      return accountOf(name);
    },
    // A sample never writes to the phone or the database.
    saveHome: () => respond(undefined),
    replaceTrip: () => respond(undefined),
    removeTrip: () => respond(undefined),
  };
}
