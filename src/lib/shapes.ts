// The contract between screens and data (F3 in docs/phase-1.md). Screens call the functions in
// src/lib/data/ and get these shapes back, and never see a database row. Changing anything here
// is a "contract change": its own small pull request, agreed first.
//
// No shape may carry commission, revenue or creator earnings (PRD rule 1), or the user's home
// (rule 20: it stays on the phone).

// ---------- Basics ----------

/** A calendar day, "2027-03-14". */
export type Day = string;
/** A month, "2027-03". All that is kept of when a past trip happened (PRD rule 16). */
export type Month = string;
/** A clock time where the trip is, "09:30". No time zone: a plan is read on the spot. */
export type ClockTime = string;
/** An exact moment in UTC, "2027-03-14T09:30:00Z". */
export type Timestamp = string;

/** One page of a long list. Pass `nextCursor` back to get the next; null means the end. */
export type Page<T> = { items: T[]; nextCursor: string | null };

export type Money = { amount: number; currency: string };
/** Every price shows when it was checked (PRD rule 3). */
export type Price = Money & { checkedOn: Day };

export type Photo = { url: string; credit: string | null };

export type FailureReason =
  | 'offline'
  | 'signed-out'
  | 'not-allowed'
  | 'not-found'
  /** The invite link is older than seven days, or the vote has closed. */
  | 'expired'
  /** The trip already has 12 members. */
  | 'trip-full'
  /** The change breaks the plan: closed, unreachable in time, or over budget. */
  | 'does-not-fit'
  | 'too-many-tries'
  | 'failed';

/** What every data function throws when it can't do its job, so a screen can say what happened. */
export class DataError extends Error {
  readonly reason: FailureReason;

  constructor(reason: FailureReason, message: string = reason) {
    super(message);
    this.name = 'DataError';
    this.reason = reason;
  }
}

// ---------- Cities and places ----------

/** The same fields as `City` in src/lib/cities/ (B2). The point is the city's, never a person's. */
export type City = {
  /** GeoNames ID. */
  id: number;
  name: string;
  /** Two-letter ISO code. */
  countryCode: string;
  country: string;
  latitude: number;
  longitude: number;
};

/** The same list as `kinds` in pipeline/places/ (B2). Under-18 accounts never receive nightlife. */
export type PlaceKind =
  | 'food'
  | 'cafe'
  | 'nightlife'
  | 'sight'
  | 'worship'
  | 'culture'
  | 'show'
  | 'outdoors'
  | 'fun'
  | 'shopping';

/** A specific spot from our own `places` table (PRD rule 10). */
export type Place = {
  id: string;
  name: string;
  kind: PlaceKind;
  city: City;
  latitude: number;
  longitude: number;
  photo: Photo | null;
};

export type CityOrPlace = { kind: 'city'; city: City } | { kind: 'place'; place: Place };

// ---------- Account ----------

export type Visibility = 'only-me' | 'friends' | 'everyone';
export type TravelsFor = 'food' | 'culture' | 'nightlife' | 'budget' | 'slow' | 'overland';
export type TravelsWith = 'alone' | 'friends' | 'partner';
export type Pace = 'relaxed' | 'balanced' | 'packed';

export type TravelStyle = {
  /** One to three. */
  travelsFor: TravelsFor[];
  travelsWith: TravelsWith | null;
  pace: Pace | null;
  dailyBudget: Money | null;
};

export type OnboardingStep =
  | 'name'
  | 'home'
  | 'travels-for'
  | 'with-and-pace'
  | 'past-trips'
  | 'visibility'
  | 'done';

/** The signed-in person's own account. Nobody else ever receives this shape. */
export type Account = {
  id: string;
  name: string;
  username: string;
  photo: Photo | null;
  birthDate: Day;
  isUnder18: boolean;
  phoneVerified: boolean;
  uploadTier: 'viewer' | 'uploader' | 'creator';
  /** Why Post a clip is locked, or null when it is open. */
  postingLockedBy: 'under-18' | 'no-verified-phone' | 'terms-not-accepted' | 'strikes' | null;
  visibility: Visibility;
  travelStyle: TravelStyle;
  onboardingStep: OnboardingStep;
  /** Asked before the first AI plan (PRD rule 17). Null means not asked yet. */
  allowsAiPlanning: boolean | null;
};

export type AccountChanges = Partial<
  Pick<Account, 'name' | 'username' | 'visibility' | 'travelStyle' | 'onboardingStep' | 'allowsAiPlanning'>
>;

export type CodeAddress = { kind: 'phone'; phone: string } | { kind: 'email'; email: string };

export type SignInResult =
  | { kind: 'signed-in'; account: Account }
  /** A new person. Nothing is kept until `completeSignup` has checked their age. */
  | { kind: 'new'; suggestedName: string | null };

/** `not-eligible` is under 16. The screen must not say which age would have worked. */
export type SignupResult = { kind: 'created'; account: Account } | { kind: 'not-eligible' };

export type ConsentDocument = 'terms' | 'privacy-policy' | 'upload-terms' | 'ai-planning';

/** Your data, in counts (R40). */
export type DataSummary = {
  pastTrips: number;
  cities: number;
  trips: number;
  rankings: number;
  likes: number;
  clips: number;
  friends: number;
};

export type ReportTarget =
  | { kind: 'clip'; clipId: string }
  | { kind: 'person'; personId: string }
  | { kind: 'message'; messageId: string };

export type ReportReason =
  /** First in the list for a clip (R18). */
  | 'wrong-place'
  | 'impersonation'
  | 'scam'
  | 'unsafe'
  | 'nudity'
  | 'harassment'
  | 'copyright'
  | 'other';

// ---------- People ----------

/** What anyone allowed to find a person can see: a name, a username and a photo. */
export type Person = { id: string; name: string; username: string; photo: Photo | null };

export type Relation = 'me' | 'friend' | 'request-sent' | 'request-received' | 'none';

export type FriendRequest = { id: string; from: Person; citiesInCommon: number | null };

export type Friends = { requests: FriendRequest[]; sent: Person[]; friends: Person[] };

export type PersonPage = {
  person: Person;
  relation: Relation;
  /** Null when their setting hides it. Cities and counts only: never dates or photos (PRD rule 21). */
  globe: { counts: GlobeCounts; cities: City[]; bothBeen: City[] } | null;
};

export type Creator = {
  person: Person;
  hasCreatorBadge: boolean;
  livesIn: City | null;
  postingSince: Month;
  clipCount: number;
  isFollowed: boolean;
};

// ---------- Globe, past trips and story cards ----------

export type GlobeCounts = {
  cities: number;
  countries: number;
  /** Null shows a dash: it can't be known for places added without dates. */
  daysAway: number | null;
  /** Only trips since joining, city to city. The phone adds the main city legs from `getMiles`. */
  miles: number;
};

export type Globe = {
  counts: GlobeCounts;
  /** Places been. */
  lights: { city: City; pastTripIds: string[] }[];
  /** Places wanted. */
  rings: City[];
  /** The plane flies these in order, one leg at a time. */
  routes: { pastTripId: string; name: string; cities: City[] }[];
};

export type PastTripStop = { city: City; days: number | null; score: number | null };

/** Any finished trip: found in photos, added by hand, or planned in Strae. */
export type PastTrip = {
  id: string;
  name: string;
  addedFrom: 'photos' | 'by-hand' | 'strae';
  /** Set when it was planned in Strae. */
  tripId: string | null;
  month: Month | null;
  days: number | null;
  stops: PastTripStop[];
  score: number | null;
};

/** All that leaves the phone for a past trip: cities, a month and a number of days (PRD rule 16). */
export type NewPastTrip = {
  name: string;
  addedFrom: 'photos' | 'by-hand';
  month: Month | null;
  stops: { cityId: number; days: number | null }[];
};

export type HomeScroll = {
  /** By cities visited. Null with no friends yet. */
  standing: { position: number; outOf: number; nearest: BoardRow[] } | null;
  bestCities: { city: City; score: number }[];
  years: { year: number; cities: number; daysAway: number | null }[];
  /** Finished trips and rankings only, with no dates (PRD rules 15 and 21). */
  friendActivity: { id: string; person: Person; did: 'finished-trip' | 'ranked-city'; city: City }[];
};

export type MilesLeg = { from: City; to: City; miles: number; byAir: boolean };

/** From the user's main city to a trip's first city, or back from its last. The phone fills in the distance. */
export type MainCityLeg = { direction: 'out' | 'back'; city: City; byAir: boolean };

/**
 * Miles are never measured from home. A trip that says which city it starts from is measured from
 * there, such as the city a flight leaves from. Any other trip is measured from the user's main
 * city: the biggest city, by metro area, within 50 miles of home. The phone works that out and
 * never sends it, because it hints at where home is (PRD rule 20). So the server sends the city-to-city legs, and the phone works out the first and last
 * legs and adds them. Miles are personal and never on a board, so nobody else needs the full number.
 */
export type Miles = {
  /** City to city only. Add the main city legs before showing it. */
  total: number;
  legs: MilesLeg[];
  mainCityLegs: MainCityLeg[];
};

export type CardStyle = 'boarding-pass' | 'receipt' | 'route';
export type CardNumber = 'days' | 'cities' | 'photos';

export type StoryCard = {
  id: string;
  pastTripId: string;
  tripName: string;
  style: CardStyle;
  shows: CardNumber[];
  /** Off unless the user turns it on. Off, the card and its miles start at the trip's first city. */
  showsStartingCity: boolean;
  madeAt: Timestamp;
};

export type CardTrips = {
  ready: PastTrip[];
  upcoming: { tripId: string; name: string; availableOn: Day }[];
};

// ---------- Clips ----------

export type ClipPlace = { place: Place; atSecond: number };

/** Shown when the "From Strae" badge is tapped. */
export type ShortCredits = { footage: { author: string; url: string }[]; music: string | null; hasAiVoice: boolean };

export type ClipAuthor =
  | { kind: 'strae'; credits: ShortCredits }
  | { kind: 'person'; person: Person; hasCreatorBadge: boolean; isFollowed: boolean };

export type Clip = {
  id: string;
  author: ClipAuthor;
  caption: string;
  city: City;
  places: ClipPlace[];
  durationSeconds: number;
  /** Handed to the playback module in src/lib/video/ (C3). Not a web address, so the host can change. */
  videoId: string;
  /** Still frame shown until the video starts. */
  poster: Photo | null;
  likeCount: number;
  isLiked: boolean;
};

export type FeedSource =
  | { kind: 'for-you' }
  | { kind: 'following' }
  | { kind: 'city'; cityId: number }
  | { kind: 'place'; placeId: string }
  | { kind: 'creator'; personId: string };

export type WatchEvent = { clipId: string; secondsWatched: number; finished: boolean };

export type UploadStatus = 'uploading' | 'processing' | 'in-review' | 'live' | 'rejected' | 'removed';

export type Upload = {
  id: string;
  status: UploadStatus;
  /** Why it was rejected or removed, in words for the uploader. */
  statusReason: string | null;
  caption: string;
  poster: Photo | null;
  createdAt: Timestamp;
  /** Set once it is live. */
  clipId: string | null;
};

export type LocalVideo = { uri: string; trimStartSeconds: number; trimEndSeconds: number };

export type UploadDetails = {
  /** Up to 150 characters. */
  caption: string;
  cityId: number;
  places: { placeId: string; atSecond: number }[];
  /** The uploader's word that they filmed it and that anyone shown close up agreed. */
  confirmsOwnership: true;
};

export type UploadSuggestions = { city: City | null; places: ClipPlace[] };

// ---------- Trips ----------

/** Home is only a word. The server never learns where it is (PRD rule 20). */
export type StartsFrom = { kind: 'home' } | { kind: 'city'; city: City };

export type TripPhase = 'forming' | 'planned' | 'under-way' | 'ended';

export type TripSummary = {
  id: string;
  name: string;
  destination: City;
  startsOn: Day | null;
  endsOn: Day | null;
  phase: TripPhase;
  members: Person[];
  openVotes: number;
  /** How many places are waiting in `ideas`. */
  ideaCount: number;
};

/** A place kept on a trip that has no dates or plan yet, so there is no day to put it on. */
export type TripIdea = { id: string; place: Place; clipId: string | null; addedBy: Person | 'strae' };

export type Trip = TripSummary & {
  /** Only the owner can change the dates. */
  ownerId: string;
  startsFrom: StartsFrom;
  straeMaySuggest: boolean;
  /** Each member's own choices. */
  mySettings: TripMemberSettings;
  /** Null until it is built, or started empty with nothing added yet. */
  plan: Plan | null;
  /** `buildPlan` draws on these first. One that didn't fit stays here. */
  ideas: TripIdea[];
};

export type TripMemberSettings = { voteNotifications: boolean; keepOffline: boolean };

export type TransportMode = 'walk' | 'transit' | 'train' | 'bus' | 'car' | 'boat' | 'plane';

/** A real journey the reveal travels, such as the train in (R38). */
export type JourneyLeg = {
  id: string;
  mode: TransportMode;
  from: StartsFrom;
  to: City;
  day: Day;
  departsAt: ClockTime;
  arrivesAt: ClockTime;
};

/** Only ever a plan that passed the validator (PRD rule 11). */
export type Plan = {
  checkedAt: Timestamp;
  journey: JourneyLeg[];
  days: PlanDay[];
};

export type PlanDay = { day: Day; stops: Stop[]; cost: Price | null };

export type Stop = {
  id: string;
  place: Place;
  startsAt: ClockTime;
  endsAt: ClockTime;
  /** From the stop before it. Null for the first of the day. */
  travel: { mode: TransportMode; minutes: number } | null;
  cost: Price | null;
  why: StopReason;
};

/** Why a stop is in the plan, in the group's own terms. */
export type StopReason = {
  text: string;
  clipId: string | null;
  likedBy: Person[];
  vote: { yes: number; no: number } | null;
};

export type NewTrip = {
  /** Null uses the destination's name. */
  name: string | null;
  cityId: number;
  startsOn: Day | null;
  endsOn: Day | null;
  startsFrom: { kind: 'home' } | { kind: 'city'; cityId: number };
  /** The clip or the Want to go entry it was started from. */
  startedFrom: { kind: 'clip'; clipId: string } | { kind: 'want-to-go'; wantToGoId: string } | null;
};

export type TripChanges = Partial<Pick<Trip, 'name' | 'startsOn' | 'endsOn' | 'straeMaySuggest'>> & {
  startsFrom?: NewTrip['startsFrom'];
};

/** The real counts on the building screen (R38). */
export type PlanCounts = { likedClips: number; places: number; days: number };

/** A solo trip changes at once. A group trip opens one vote per place (R28). */
export type PlanChange = { kind: 'done'; trip: Trip } | { kind: 'vote'; votes: Vote[] };

export type Invite = { url: string; expiresAt: Timestamp };

export type InvitePreview = {
  tripName: string;
  destination: City;
  invitedBy: Person;
  memberCount: number;
  startsOn: Day | null;
  endsOn: Day | null;
};

export type WantToGoReason =
  | { kind: 'clip'; clipId: string }
  | { kind: 'search' }
  | { kind: 'friend'; friend: Person };

export type WantToGo = { id: string; what: CityOrPlace; why: WantToGoReason; addedAt: Timestamp };

// ---------- Chat and votes ----------

export type Answer = 'yes' | 'no';

export type VoteResult =
  | { kind: 'placed'; day: Day; startsAt: ClockTime }
  /** It passed, but the trip has no dates yet, so it went to the trip's ideas. */
  | { kind: 'kept-as-idea' }
  /** It passed but no day has room. `couldReplace` is the swap on offer. */
  | { kind: 'no-room'; couldReplace: Stop | null }
  | { kind: 'removed' }
  | { kind: 'left-as-is' };

export type Vote = {
  id: string;
  tripId: string;
  change: { kind: 'add' } | { kind: 'remove'; stopId: string } | { kind: 'swap'; replaces: Stop };
  place: Place;
  /** Votes opened together from one clip share this. */
  clipId: string | null;
  proposedBy: Person | 'strae';
  /** One per member. Null has not voted yet. */
  ballots: { person: Person; answer: Answer | null }[];
  closesAt: Timestamp;
  /** Null while it is open. */
  result: VoteResult | null;
};

export type ChatItem = { id: string; sentAt: Timestamp } & (
  | { kind: 'message'; from: Person; text: string }
  | { kind: 'clip'; from: Person; clip: Clip }
  | { kind: 'vote'; vote: Vote }
  /** Strae's own card, for a day with free time. */
  | { kind: 'suggestion'; place: Place; day: Day; text: string; voteId: string | null }
  | { kind: 'joined'; person: Person }
);

/** The phone makes the ID, so a retry after a lost connection can't post twice. */
export type NewMessage = { id: string } & ({ kind: 'message'; text: string } | { kind: 'clip'; clipId: string });

// ---------- Rankings and boards ----------

export type Reaction = 'loved' | 'fine' | 'not-for-me';

export type RankSubject =
  | { kind: 'country'; countryCode: string; country: string }
  | { kind: 'city'; city: City }
  | { kind: 'trip'; pastTripId: string; name: string };

export type RankKind = RankSubject['kind'];

export type Ranked = {
  id: string;
  subject: RankSubject;
  reaction: Reaction;
  position: number;
  /** Out of 10, worked out from the position. Never typed. */
  score: number;
};

export type Been = { ranked: Ranked[]; notRanked: RankSubject[] };

export type ComparisonAnswer = 'new-one' | 'other-one' | 'too-close' | 'skip';

export type RankStep =
  | { kind: 'compare'; rankingId: string; with: Ranked; question: number; atMost: number }
  | { kind: 'done'; result: Ranked };

export type BoardMeasure = 'cities' | 'countries' | 'days-away' | 'flights';
export type BoardAudience = 'friends' | 'everyone';
export type BoardRow = { position: number; person: Person; value: number };

export type Board =
  | { kind: 'open'; rows: Page<BoardRow>; me: BoardRow | null }
  /** Everyone, under 18. */
  | { kind: 'locked'; opensOn: Day };

// ---------- Search ----------

export type SearchResults = {
  /** Always shown in this order: places, people, clips. */
  places: { what: CityOrPlace; myScore: number | null }[];
  people: Person[];
  clips: Clip[];
  didYouMean: string | null;
};

export type SearchStart = {
  savedThisWeek: CityOrPlace[];
  suggestions: { what: CityOrPlace; why: string }[];
};

/** Flight time from home is worked out on the phone, because home never leaves it. */
export type PlacePage = {
  what: CityOrPlace;
  photo: Photo | null;
  myScore: number | null;
  wantToGoId: string | null;
  friends: { person: Person; reaction: Reaction; score: number }[];
  clipCount: number;
};

// ---------- Notifications ----------

export type NotificationKind = 'vote' | 'plan-change' | 'message' | 'friend-request' | 'board' | 'suggestion';

export type NotificationTarget =
  | { kind: 'trip'; tripId: string }
  | { kind: 'chat'; tripId: string }
  | { kind: 'friends' }
  | { kind: 'board'; measure: BoardMeasure; audience: BoardAudience };

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  text: string;
  opens: NotificationTarget;
  createdAt: Timestamp;
  isRead: boolean;
};

/** Only votes start on. */
export type NotificationSettings = Record<NotificationKind, boolean>;
