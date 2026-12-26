import type { Account, Creator, Friend, Person } from '../shapes';
import { lisbon } from './places';
import { dayFromNow, monthsAgo } from './tools';

function person(id: string, name: string): Person {
  return { id: `sample-person-${id}`, name: `${name} Sample`, username: `sample_${id}`, photo: null };
}

export const me = person('me', 'Your');
export const ana = person('ana', 'Ana');
export const ben = person('ben', 'Ben');
export const cleo = person('cleo', 'Cleo');
export const dev = person('dev', 'Dev');
export const elif = person('elif', 'Elif');

export const samplePeople = [ana, ben, cleo, dev, elif];

export const sampleAccount: Account = {
  ...me,
  birthDate: '2003-05-14',
  isUnder18: false,
  joinedOn: dayFromNow(-40),
  // A number kept for made-up people, so it can never be someone's.
  phone: '+12025550104',
  email: 'sample@example.com',
  connectedAccounts: ['apple'],
  phoneVerified: true,
  findableByPhone: true,
  uploadTier: 'uploader',
  postingLockedBy: null,
  visibility: 'friends',
  travelStyle: {
    travelsFor: ['food', 'culture'],
    travelsWith: 'friends',
    pace: 'balanced',
    dailyBudget: { amount: 120, currency: 'USD' },
  },
  onboardingStep: 'done',
  allowsAiPlanning: null,
};

export const sampleCreator: Creator = {
  person: dev,
  hasCreatorBadge: true,
  bio: 'Sample bio: slow mornings and long walks',
  livesIn: lisbon,
  postingSince: monthsAgo(14),
  clipCount: 2,
  placeCount: 3,
  followerCount: 1204,
  isFollowed: true,
};

/** Cleo hides their globe, so there are no counts to show. */
export const sampleFriends: Friend[] = [
  { person: ana, counts: { cities: 7, countries: 5 } },
  { person: ben, counts: { cities: 3, countries: 3 } },
  { person: cleo, counts: null },
];
