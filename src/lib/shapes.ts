// The contract between screens and data (F3 in docs/phase-1.md). Screens call the functions in
// src/lib/data/ and get these shapes back, and never see a database row. Changing anything here
// is a "contract change": its own small pull request, agreed first.
//
// No shape may carry commission, revenue or creator earnings (PRD rule 1), or the user's home
// (rule 20: it stays on the phone).
//
// The last section lists what is left out on purpose.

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

/** A way along streets, rails or water, as an encoded polyline the map can draw. */
export type RouteLine = string;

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

/** `City` in src/lib/cities/ (B2), plus a region and a photo. The point is the city's, never a person's. */
export type City = {
  /** GeoNames ID. */
  id: number;
  name: string;
  /** Two-letter ISO code. */
  countryCode: string;
  country: string;
  /** State or region, to tell apart two cities with one name: Boston, Massachusetts. */
  region: string | null;
  latitude: number;
  longitude: number;
  /** Also the picture for a trip there. */
  photo: Photo | null;
};

/** The same list as `kinds` in pipeline/places/ (B2). Under 18, nightlife only ever comes as in `PlaceOr18Plus`. */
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

export type Weekday = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

/** Empty means closed. Two entries mean a midday break. Closing before opening means the next morning. */
export type DayHours = { opens: ClockTime; closes: ClockTime }[];
export type WeekHours = Record<Weekday, DayHours>;

/** The shape in docs/tables.md, "The shape of places.hours", plus where the hours came from. */
export type OpeningHours = {
  /** Never closes, such as a bridge. */
  always: boolean;
  /** Null when `always` is true. */
  weekly: WeekHours | null;
  /** First and last day without a year, "04-01". Outside every season, `weekly` applies. */
  seasons: { firstDay: string; lastDay: string; weekly: WeekHours }[];
  /** Such as holidays. These win over everything else. */
  exceptions: { day: Day; hours: DayHours }[];
  /** Minutes before closing. */
  lastEntry: number | null;
  /** OpenStreetMap needs its credit wherever its hours show. */
  source: { kind: 'openstreetmap' | 'venue'; url: string | null };
  checkedOn: Day;
};

/** A specific spot from our own `places` table (PRD rule 10). */
export type Place = {
  id: string;
  name: string;
  kind: PlaceKind;
  city: City;
  /** "Dorsoduro", shown before the city. */
  neighborhood: string | null;
  /** One line. */
  description: string | null;
  latitude: number;
  longitude: number;
  photo: Photo | null;
  /** Null means unknown, never closed. */
  hours: OpeningHours | null;
  /**
   * Only on a bar or club: the age the local rules ask for, shown as "18+" or "21+". A vote to add a
   * place that has it takes three answers. Never on a casino or adult venue. The database can't send
   * it until B13, so until then real bars and clubs have none and keep two answers.
   */
  minimumAge?: number;
  /**
   * True when the reader is under 18 and this is a bar or club in their own group's trip (PRD section
   * 6.3). The server sends its name, pin and `minimumAge`, and null for what 11.11 leaves out: its
   * photo, description and hours. It is a flag because a place can also just have no photo.
   */
  isNameOnly?: boolean;
};

/**
 * A place in a group's trip, for a reader who may be under 18. To them a bar or club has `isNameOnly`.
 * Null is "This place is 18+": a casino or adult venue and, until B13, every bar and club too. The
 * server leaves the row in, so votes and times still add up, and takes the name out of any text on it.
 */
export type PlaceOr18Plus = Place | null;

export type CityOrPlace = { kind: 'city'; city: City } | { kind: 'place'; place: Place };

/**
 * When to visit a city, researched once per city in the background and approved by a person (C12).
 * The trip agent reads the same answer and never makes up its own.
 */
export type BestMonths = {
  /** 1 to 12. */
  months: number[];
  /** One line, such as "Warm, dry and before the crowds". */
  why: string;
  sourceUrl: string;
  checkedOn: Day;
};

/** Everything that has a page. A country can be opened but not added to a trip or to Want to go. */
export type PageSubject = CityOrPlace | { kind: 'country'; countryCode: string; country: string };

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
  /** Private, and per day. A trip has its own budget: see `Trip.budget`. */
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

/**
 * The budget sliders, in US dollars. Steps grow with the amount, so common budgets are easy to land
 * on. A slider starts as "Not set", which is null and not 0. Tapping the number lets people type any
 * whole amount up to the highest.
 */
export const BUDGET_STEPS = [
  { upTo: 500, step: 10 },
  { upTo: 2000, step: 50 },
  { upTo: 10000, step: 250 },
] as const;
/** What each person spends over a whole trip. */
export const HIGHEST_TRIP_BUDGET = 10000;
/** For `TravelStyle.dailyBudget`, on the same steps. */
export const HIGHEST_DAILY_BUDGET = 1000;

/** The signed-in person's own account. Nobody else ever receives this shape. */
export type Account = {
  id: string;
  name: string;
  username: string;
  photo: Photo | null;
  birthDate: Day;
  isUnder18: boolean;
  /** For "376 miles since 19 November". */
  joinedOn: Day;
  /** How they sign in. Only ever shown back to them, and never sent to an AI model (PRD rule 17). */
  phone: string | null;
  email: string | null;
  connectedAccounts: ('apple' | 'google')[];
  phoneVerified: boolean;
  /**
   * Whether someone with their number in contacts can find them. Starts on for adults and off under
   * 18, and anyone can change it.
   */
  findableByPhone: boolean;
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
  Pick<
    Account,
    'name' | 'username' | 'visibility' | 'travelStyle' | 'onboardingStep' | 'allowsAiPlanning' | 'findableByPhone'
  >
>;

export type CodeAddress = { kind: 'phone'; phone: string } | { kind: 'email'; email: string };

export type SignInResult =
  | { kind: 'signed-in'; account: Account }
  /** A new person. Nothing is kept until `completeSignup` has checked their age. */
  | { kind: 'new'; suggestedName: string | null };

/** `not-eligible` is under 16. The screen must not say which age would have worked. */
export type SignupResult = { kind: 'created'; account: Account } | { kind: 'not-eligible' };

export type ConsentDocument = 'terms' | 'privacy-policy' | 'community-rules' | 'upload-terms' | 'ai-planning';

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
  /** "Someone is filmed who didn't agree". */
  | 'filmed-without-consent'
  | 'copyright'
  | 'other';

// ---------- People ----------

/** What anyone allowed to find a person can see: a name, a username and a photo. */
export type Person = { id: string; name: string; username: string; photo: Photo | null };

export type Relation = 'me' | 'friend' | 'request-sent' | 'request-received' | 'none';

/** `knows` is the friends you have in common: "Knows Maya and Tess". */
export type FriendRequest = { from: Person; knows: Person[] };

/** `counts` is null when their setting hides them. */
export type Friend = { person: Person; counts: { cities: number; countries: number } | null };

/** Someone else's counts. Miles are personal, so they are not here. */
export type PersonCounts = Omit<GlobeCounts, 'miles'>;

export type Friends = { requests: FriendRequest[]; sent: Person[]; friends: Friend[] };

export type PersonPage = {
  person: Person;
  relation: Relation;
  joinedIn: Month;
  /** You keep this friend off your own boards. They are not told. */
  isHiddenFromMyBoards: boolean;
  /** Null when their setting hides it. Cities, counts and scores: never dates or photos (PRD rule 21). */
  globe: {
    counts: PersonCounts;
    cities: City[];
    /** Best first. */
    topCities: { city: City; score: number }[];
    /** "You scored Kyoto 9.6, Tess gave it 8.2". Null where one of you has not ranked it. */
    bothBeen: { city: City; myScore: number | null; theirScore: number | null }[];
  } | null;
};

/** A person in search results. Only creators have a city: nobody else's is ever shown (PRD rule 20). */
export type FoundPerson = { person: Person; clipCount: number; livesIn: City | null };

export type Creator = {
  person: Person;
  hasCreatorBadge: boolean;
  bio: string | null;
  livesIn: City | null;
  postingSince: Month;
  clipCount: number;
  /** Different places in their clips. */
  placeCount: number;
  followerCount: number;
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
  /**
   * In order. `modes` says how they got to each city after the first, or null when nobody said. The
   * plane flies only the legs that are flights (`isFlight` in flights.ts).
   */
  routes: { pastTripId: string; name: string; cities: City[]; modes: (TransportMode | null)[] }[];
};

/** `mode` is how they got there from the stop before, or to the first stop. Null when nobody said. */
export type PastTripStop = { city: City; mode: TransportMode | null; days: number | null; score: number | null };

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

/** `mode` is how they travelled, "by train", or null when nobody said. `loggedOn` is when we learned of it. */
export type MilesLeg = { from: City; to: City; miles: number; mode: TransportMode | null; loggedOn: Day };

/**
 * From the user's main city to a trip's first city, or back from its last. The phone fills in the
 * distance. `mode` is always null on the way back, because nobody is asked. `month` is when they
 * traveled, so the phone can tell where they lived then. `journey` is the past trip's ID, or the day
 * it started when the app counted it by itself.
 */
export type MainCityLeg = {
  direction: 'out' | 'back';
  city: City;
  mode: TransportMode | null;
  loggedOn: Day;
  journey: string;
  month: Month | null;
};

/**
 * Lives on the phone and never goes to the server, because it hints at where home is (PRD rule 20).
 *
 * People can change it. `isChosen` is true when they did, and false when the phone worked it out.
 */
export type MainCity = { city: City; isChosen: boolean };

/**
 * Miles are never measured from home. A trip that says which city it starts from is measured from
 * there, such as the city a flight leaves from. Any other trip is measured from the user's main
 * city: the biggest city, by metro area, within 50 miles of home. The phone works that out and
 * never sends it, because it hints at where home is (PRD rule 20). So the server sends the
 * city-to-city legs, and the phone works out the first and last legs and adds them. Miles are personal and never on a board, so nobody else needs the full number.
 */
export type Miles = {
  /** City to city only. Add the main city legs before showing it. */
  total: number;
  legs: MilesLeg[];
  mainCityLegs: MainCityLeg[];
};

/**
 * `route` is the card that moves. It is kept here and in the table, and nothing makes it yet (PRD
 * section 6.6). `invite-tag` is for a trip still ahead, and `globe` and `place` belong to no trip.
 */
export type CardStyle =
  | 'boarding-pass'
  | 'receipt'
  | 'route'
  | 'in-four'
  | 'title-card'
  | 'contact-sheet'
  | 'invite-tag'
  | 'globe'
  | 'place';
/** `plan` is the five counts from planning in Strae: clips liked, made the plan, went, votes and passed. */
export type CardNumber = 'days' | 'cities' | 'photos' | 'miles' | 'score' | 'friends' | 'plan';

export type StoryCard = {
  id: string;
  /** Null for a card that is not about a finished trip: an invite tag, your globe or a place. */
  pastTripId: string | null;
  tripName: string | null;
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
  /** See `VIEW_SECONDS`. */
  viewCount: number;
  isLiked: boolean;
};

/**
 * A view is this many seconds watched, or the whole clip if it is shorter. Each person counts once per
 * clip. It is only a public number: how interested someone was is worked out from `WatchEvent`.
 */
export const VIEW_SECONDS = 3;

/** The clip something came from. `by` is a username, or null for one of Strae's own shorts. */
export type ClipCredit = { clipId: string; by: string | null };

export type FeedSource =
  | { kind: 'for-you' }
  | { kind: 'following' }
  | { kind: 'city'; cityId: number }
  | { kind: 'place'; placeId: string }
  | { kind: 'country'; countryCode: string }
  | { kind: 'creator'; personId: string };

/** One stay on a clip. `timesFinished` is 2 or more when they let it play again. */
export type WatchEvent = { clipId: string; secondsWatched: number; timesFinished: number };

/** A clip only our team can see yet (`team-only` in the database) reads as `in-review`. */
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
  /** The still frame they picked, counted from where the trimmed clip starts. Null uses the first. */
  coverSecond: number | null;
  /** The uploader's word that they filmed it and that anyone shown close up agreed. */
  confirmsOwnership: true;
};

export type UploadSuggestions = { city: City | null; places: ClipPlace[] };

// ---------- Trips ----------

/** Home is only a word. The server never learns where it is (PRD rule 20). */
export type StartsFrom = { kind: 'home' } | { kind: 'city'; city: City };

/*
 * Where a `Person` in a trip can also be null, they have deleted their account. Show "Someone who left".
 */

export type TripPhase = 'forming' | 'planned' | 'under-way' | 'ended';

export type TripSummary = {
  id: string;
  name: string;
  destination: City;
  startsOn: Day | null;
  endsOn: Day | null;
  phase: TripPhase;
  /** In the order they joined. */
  members: Person[];
  openVotes: number;
  /** How many places are waiting in `ideas`. */
  ideaCount: number;
};

/** A place kept on a trip that has no dates or plan yet, so there is no day to put it on. */
export type TripIdea = { id: string; place: PlaceOr18Plus; clipId: string | null; addedBy: Person | 'strae' | null };

/** Both or neither: a trip never has only one. */
export type TripDates = { startsOn: Day; endsOn: Day };

export type Trip = TripSummary & {
  /** Can do everything below, and also delete the trip, hand it over, remove people and pick contributors. */
  ownerId: string;
  /** Members the owner picked to help. They can change the dates and the budget. */
  contributorIds: string[];
  /** When each member joined, by their ID. Shown when an owner picks who runs the trip next. */
  joinedAt: Record<string, Timestamp>;
  /** What each person spends over the whole trip, the same for everyone. Null is not set yet. */
  budget: Money | null;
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

/**
 * A real journey the reveal travels, such as the train in (R38). A boat across Venice is one too,
 * from Venice to Venice, told apart by its stops.
 */
export type JourneyLeg = {
  id: string;
  mode: TransportMode;
  from: StartsFrom;
  /** Home on the way back. */
  to: StartsFrom;
  day: Day;
  departsAt: ClockTime;
  arrivesAt: ClockTime;
  /** "Frecciarossa 9420", "Line 1". */
  serviceName: string | null;
  /** The station, pier or airport at each end. */
  fromStop: string | null;
  toStop: string | null;
  /** How many stops it makes on the way. */
  stopCount: number | null;
  distanceMeters: number | null;
  routeLine: RouteLine | null;
  /** For one person. */
  fare: Price | null;
  /** What the reveal calls this leg, such as "Down the Grand Canal". Left out, the ends name it. */
  title?: string;
  /** Places the line passes on the way, named on the reveal's map. */
  passes?: { name: string; latitude: number; longitude: number }[];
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
  place: PlaceOr18Plus;
  startsAt: ClockTime;
  endsAt: ClockTime;
  /** From the stop before it. Null for the first of the day. */
  travel: { mode: TransportMode; minutes: number; distanceMeters: number | null; routeLine: RouteLine | null } | null;
  cost: Price | null;
  /**
   * Show "Hours not confirmed" (X19). True when we don't know the place's hours, which is allowed
   * only for a place someone on the trip liked or saved.
   */
  hoursNotConfirmed: boolean;
  why: StopReason;
};

/** Why a stop is in the plan, in the group's own terms. */
export type StopReason = {
  text: string;
  clip: ClipCredit | null;
  likedBy: Person[];
  /** "3 yes, 1 no, on 20 Dec". `yes` counts both kinds of yes. */
  vote: { yes: number; no: number; closedAt: Timestamp } | null;
};

export type NewTrip = {
  /** Made on the phone, once for each trip, so a second try can't make a second trip. */
  id: string;
  /** Null uses the destination's name. */
  name: string | null;
  cityId: number;
  dates: TripDates | null;
  startsFrom: { kind: 'home' } | { kind: 'city'; cityId: number };
  /** Null starts from the person's own daily budget times the days, or stays empty with no dates. */
  budget: Money | null;
  /** The clip or the Want to go entry it was started from. */
  startedFrom: { kind: 'clip'; clipId: string } | { kind: 'want-to-go'; wantToGoId: string } | null;
};

export type TripChanges = Partial<Pick<Trip, 'name' | 'budget' | 'straeMaySuggest'>> & {
  /** Null takes the dates off. */
  dates?: TripDates | null;
  startsFrom?: NewTrip['startsFrom'];
};

/** "From clips the group liked". Only people on the trip can see who liked what. */
export type TripLikes = {
  /** Most liked first. Under 18, a place that is null or `isNameOnly` has nothing in `clips` (11.12). */
  places: { place: PlaceOr18Plus; likedBy: Person[]; clips: ClipCredit[] }[];
  /** How many of the trip's clips each member liked. */
  members: { person: Person; likedClips: number }[];
};

/** The real counts on the building screen (R38). */
export type PlanCounts = { likedClips: number; places: number; days: number };

/**
 * A solo trip changes at once. A group trip opens one vote per place (R28), and skips places already on
 * the trip, so there can be fewer votes than places, or none.
 */
export type PlanChange = { kind: 'done'; trip: Trip } | { kind: 'vote'; votes: Vote[] };

export type Invite = { url: string; expiresAt: Timestamp };

export type InvitePreview = {
  tripName: string;
  destination: City;
  /** Null when one of you has blocked the other. */
  invitedBy: Person | null;
  memberCount: number;
  startsOn: Day | null;
  endsOn: Day | null;
};

export type WantToGoReason =
  | { kind: 'clip'; clip: ClipCredit }
  | { kind: 'search' }
  | { kind: 'friend'; friend: Person | null };

/** What a screen sends. The names in `WantToGoReason` are filled in for it. */
export type NewWantToGoReason =
  | { kind: 'clip'; clipId: string }
  | { kind: 'search' }
  | { kind: 'friend'; friendId: string };

export type WantToGo = { id: string; what: CityOrPlace; why: WantToGoReason; addedAt: Timestamp };

// ---------- Chat and votes ----------

/**
 * Both kinds of yes count the same. `yes-without-me` is "Yes, go without me", and only for a vote to add
 * a place with a `minimumAge`. There, `yes` is "Yes, I'm in", which someone under 18 can't answer.
 */
export type Answer = 'yes' | 'yes-without-me' | 'no';

/** Every vote closes after this. Shown as a fact in trip settings, never as a choice. */
export const VOTE_HOURS = 48;

export type VoteResult =
  | { kind: 'placed'; day: Day; startsAt: ClockTime }
  /** It passed, but the trip has no dates or no planner yet (C8), so it went to the trip's ideas. */
  | { kind: 'kept-as-idea' }
  /** It passed but no day has room. `couldReplace` is the swap on offer. */
  | { kind: 'no-room'; couldReplace: Stop | null }
  | { kind: 'removed' }
  | { kind: 'left-as-is' };

export type Vote = {
  id: string;
  tripId: string;
  change: { kind: 'add' } | { kind: 'remove'; stopId: string } | { kind: 'swap'; replaces: Stop };
  place: PlaceOr18Plus;
  /** Votes opened together from one clip share this. */
  clipId: string | null;
  proposedBy: Person | 'strae' | null;
  /** One per member. Null has not voted yet. */
  ballots: { person: Person; answer: Answer | null }[];
  closesAt: Timestamp;
  /** Null while it is open. */
  result: VoteResult | null;
};

export type ChatItem = { id: string; sentAt: Timestamp } & (
  | { kind: 'message'; from: Person | null; text: string }
  | { kind: 'clip'; from: Person | null; clip: Clip }
  | { kind: 'vote'; vote: Vote }
  /** Strae's own card, for a day with free time. People tick the places they want to put to a vote. */
  | { kind: 'suggestion'; places: SuggestedPlace[]; day: Day; text: string }
  | { kind: 'joined'; person: Person }
);

/** `voteId` is the vote it was put to, or null if it wasn't. */
export type SuggestedPlace = { place: PlaceOr18Plus; price: Price | null; voteId: string | null };

/** Who still has to answer, across every open vote in a trip. */
export type WaitingFor = {
  openVotes: number;
  people: { person: Person; votesLeft: number }[];
  /** Null when nobody has been reminded about these votes. They get one reminder, not one each time. */
  nudgedAt: Timestamp | null;
};

/** The phone makes the ID, so a retry after a lost connection can't post twice. */
export type NewMessage = { id: string } & ({ kind: 'message'; text: string } | { kind: 'clip'; clipId: string });

// ---------- Rankings and boards ----------

export type Reaction = 'loved' | 'fine' | 'not-for-me';

export type RankSubject =
  /** "3 cities · 2025". Your own, so years are fine. Empty when none of the trips has a month. */
  | { kind: 'country'; countryCode: string; country: string; photo: Photo | null; cityCount: number; years: number[] }
  | { kind: 'city'; city: City }
  /** The photo is its first city's. */
  | { kind: 'trip'; pastTripId: string; name: string; photo: Photo | null };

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
/** `countries` and `daysAway` are the second line of a row, whatever the board measures. */
export type BoardRow = {
  position: number;
  person: Person;
  value: number;
  countries: number;
  daysAway: number | null;
};

export type Board =
  | {
      kind: 'open';
      rows: Page<BoardRow>;
      me: BoardRow | null;
      peopleCount: number;
      /** "Ahead of 71%". Null when you are not on the board, or alone on it. */
      aheadOfPercent: number | null;
    }
  /** Everyone, under 18. */
  | { kind: 'locked'; opensOn: Day };

// ---------- Search ----------

export type SearchResults = {
  /**
   * Always shown in this order: places, people, clips. Cities and countries are found on the phone, by
   * how well the name matches and how big the city is. Sights come from the database.
   */
  places: { what: PageSubject; myScore: number | null }[];
  people: FoundPerson[];
  clips: Clip[];
  didYouMean: string | null;
};

export type SearchStart = {
  /** How many people added each to Want to go this week, never who. */
  savedThisWeek: { what: CityOrPlace; peopleCount: number }[];
  suggestions: { what: CityOrPlace; why: string }[];
};

/** Flight time from home is worked out on the phone, because home never leaves it. */
export type PlacePage = {
  what: PageSubject;
  /** A country's is picked by an agent from photos we may use, and approved by a person (C12). */
  photo: Photo | null;
  /** Only for a city that has been researched. */
  bestMonths: BestMonths | null;
  myScore: number | null;
  wantToGoId: string | null;
  /** For a country, the cities there you have been to, and the years. Null for a city or a place. */
  myVisits: { cities: City[]; years: number[] } | null;
  /** Their scores, and never when they went (PRD rule 21). */
  friends: { person: Person; reaction: Reaction; score: number }[];
  /** How many people have it in Want to go. */
  savedCount: number;
  clipCount: number;
};

// ---------- Booking links ----------

export type BookingPartner = 'viator' | 'getyourguide';

/**
 * A partner's own page for a tour or ticket at a place (PRD section 6.10). Only ones a person has checked,
 * and at most one from each partner. It is never on a `Place`, a `Stop` or a `Plan`, so the feed and the
 * planner can't read that a place can be booked (rule 1). Nobody under 18 gets one.
 */
export type BookingLink = {
  id: string;
  /** Named on the button. */
  partner: BookingPartner;
  url: string;
  /** Shown as "from", for one person. Null when the partner gives none. Never part of a trip's cost. */
  fromPrice: Price | null;
  /** True shows "Strae may earn a commission" beside the button, before the tap. An ordinary link earns nothing. */
  isTracked: boolean;
};

/** Where a booking button is. Nowhere else has one. */
export type BookingSpot = { kind: 'stop'; stopId: string } | { kind: 'place'; placeId: string };

// ---------- Notifications ----------

export type NotificationKind = 'vote' | 'plan-change' | 'message' | 'friend-request' | 'suggestion';

export type NotificationTarget =
  | { kind: 'trip'; tripId: string }
  | { kind: 'chat'; tripId: string }
  | { kind: 'friends' };

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  text: string;
  /** Who did it, for the photo. Null when it was Strae or the group. */
  person: Person | null;
  trip: { id: string; name: string } | null;
  /** For a vote that is still open, so the row can show Yes and No. */
  vote: { id: string; closesAt: Timestamp; myAnswer: Answer | null } | null;
  /** For Accept on a friend request that is still waiting: pass it to `answerFriendRequest`. */
  friendRequestFromId: string | null;
  opens: NotificationTarget;
  createdAt: Timestamp;
  isRead: boolean;
};

/** Only votes start on. */
export type NotificationSettings = Record<NotificationKind, boolean>;

// ---------- Left out on purpose ----------
//
// Where the mock and the rules disagree:
//   * The year a friend scored a place, or any other date of theirs.
//   * "People your friends know": not in Phase 1.
//   * How long a vote stays open, as a setting. It is always `VOTE_HOURS`.
//   * "Hide trips until they end", as a switch. It is always so (PRD rule 15).
//   * Written notes under the trip calendar, such as Carnival: not in Phase 1.
//
// Notifications about rankings and boards are not in Phase 1. The database has a `board` kind, which
// nothing uses.
