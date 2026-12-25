// What the sample functions read and change, so a like, a vote or a new trip shows up on the
// next read. It starts again each time the app does. Always replace values and never edit them
// in place, because React only notices a new object.

import type {
  Account,
  AppNotification,
  ChatItem,
  Clip,
  Creator,
  Friends,
  NotificationSettings,
  PastTrip,
  Person,
  Ranked,
  StoryCard,
  Trip,
  Upload,
  Vote,
  WantToGo,
} from '../shapes';
import { sampleClips } from './clips';
import { sampleCards, samplePastTrips, sampleRanked } from './globe';
import { ana, ben, cleo, elif, sampleAccount, sampleCreator } from './people';
import { tileMuseum } from './places';
import { dayFromNow, hoursFromNow } from './tools';
import { sampleTrips, sampleVote, sampleWantToGo } from './trips';

type SampleState = {
  /** Null when signed out. */
  account: Account | null;
  clips: Clip[];
  uploads: Upload[];
  pastTrips: PastTrip[];
  cards: StoryCard[];
  ranked: Ranked[];
  friends: Friends;
  blocked: Person[];
  creator: Creator;
  trips: Trip[];
  wantToGo: WantToGo[];
  votes: Vote[];
  /** By trip ID. A vote card holds a copy; the chat reads the live one from `votes`. */
  chats: Record<string, ChatItem[]>;
  notifications: AppNotification[];
  notificationSettings: NotificationSettings;
};

export const state: SampleState = {
  account: sampleAccount,
  clips: sampleClips,
  uploads: [
    {
      id: 'sample-upload-1',
      status: 'in-review',
      statusReason: null,
      caption: 'Sample: tram 28 from the back seat',
      poster: null,
      createdAt: hoursFromNow(-5),
      clipId: null,
    },
  ],
  pastTrips: samplePastTrips,
  cards: sampleCards,
  ranked: sampleRanked,
  friends: {
    requests: [{ id: 'sample-request-elif', from: elif, citiesInCommon: 2 }],
    sent: [],
    friends: [ana, ben, cleo],
  },
  blocked: [],
  creator: sampleCreator,
  trips: sampleTrips,
  wantToGo: sampleWantToGo,
  votes: [sampleVote],
  chats: {
    'sample-trip-lisbon': [
      { id: 'sample-chat-1', sentAt: hoursFromNow(-30), kind: 'joined', person: cleo },
      { id: 'sample-chat-2', sentAt: hoursFromNow(-28), kind: 'message', from: ana, text: 'Sample message: tiles, anyone?' },
      { id: 'sample-chat-3', sentAt: hoursFromNow(-27), kind: 'clip', from: ben, clip: sampleClips[4] },
      { id: 'sample-chat-4', sentAt: hoursFromNow(-17), kind: 'vote', vote: sampleVote },
      {
        id: 'sample-chat-5',
        sentAt: hoursFromNow(-2),
        kind: 'suggestion',
        place: tileMuseum,
        day: dayFromNow(20),
        text: 'Sample suggestion: your last day is free',
        voteId: null,
      },
    ],
  },
  notifications: [
    {
      id: 'sample-notification-vote',
      kind: 'vote',
      text: 'Sample: Ana put a place to the vote',
      opens: { kind: 'chat', tripId: 'sample-trip-lisbon' },
      createdAt: hoursFromNow(-17),
      isRead: false,
    },
    {
      id: 'sample-notification-friend',
      kind: 'friend-request',
      text: 'Sample: Elif wants to be friends',
      opens: { kind: 'friends' },
      createdAt: hoursFromNow(-40),
      isRead: true,
    },
  ],
  notificationSettings: {
    vote: true,
    'plan-change': false,
    message: false,
    'friend-request': false,
    board: false,
    suggestion: false,
  },
};

export function currentAccount(): Account {
  return state.account ?? sampleAccount;
}

/** Leaves out people the user has blocked, as the server will. */
export function notBlocked(people: Person[]): Person[] {
  return people.filter((person) => !state.blocked.some((blocked) => blocked.id === person.id));
}
