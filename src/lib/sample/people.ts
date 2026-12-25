import type { Account, Creator, Person } from '../shapes';
import { lisbon } from './places';
import { monthsAgo } from './tools';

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
  phoneVerified: true,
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
  livesIn: lisbon,
  postingSince: monthsAgo(14),
  clipCount: 2,
  isFollowed: true,
};
