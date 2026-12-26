// Sign-in, the user's own account, their data, and reports. Sample data until B1 makes it real.
// Home is not here: it stays on the phone (PRD rule 20).

import type {
  Account,
  AccountChanges,
  CodeAddress,
  ConsentDocument,
  DataSummary,
  Day,
  ReportReason,
  ReportTarget,
  SignInResult,
  SignupResult,
} from '../shapes';
import { sampleAccount } from '../sample/people';
import { currentAccount, state } from '../sample/state';
import { dayFromNow, respond } from '../sample/tools';

/** Null when signed out. */
export async function getAccount(): Promise<Account | null> {
  return respond(state.account);
}

/** Sends a six-digit code. Phone numbers are US only for now. */
export async function sendCode(to: CodeAddress): Promise<void> {
  return respond(undefined);
}

export async function signInWithCode(to: CodeAddress, code: string): Promise<SignInResult> {
  return respond({ kind: 'new', suggestedName: null });
}

export async function signInWithProvider(provider: 'apple' | 'google', identityToken: string): Promise<SignInResult> {
  return respond({ kind: 'new', suggestedName: 'Your Sample' });
}

/** Checks the age and stores the accepted terms. Under 16, nothing is kept. */
export async function completeSignup(birthDate: Day, termsVersion: string): Promise<SignupResult> {
  const age = yearsSince(birthDate);
  if (age < 16) return respond({ kind: 'not-eligible' });
  const isUnder18 = age < 18;
  state.account = {
    ...sampleAccount,
    birthDate,
    isUnder18,
    joinedOn: dayFromNow(0),
    phone: null,
    connectedAccounts: [],
    phoneVerified: false,
    findableByPhone: !isUnder18,
    uploadTier: 'viewer',
    postingLockedBy: isUnder18 ? 'under-18' : 'no-verified-phone',
    visibility: 'only-me',
    onboardingStep: 'name',
  };
  return respond({ kind: 'created', account: state.account });
}

export async function signOut(): Promise<void> {
  state.account = null;
  return respond(undefined);
}

export async function isUsernameFree(username: string): Promise<boolean> {
  return respond(!username.startsWith('sample_'));
}

export async function updateAccount(changes: AccountChanges): Promise<Account> {
  state.account = { ...currentAccount(), ...changes };
  return respond(state.account);
}

/** Takes a file on the phone, from the system photo picker. */
export async function setProfilePhoto(uri: string): Promise<Account> {
  state.account = { ...currentAccount(), photo: { url: uri, credit: null } };
  return respond(state.account);
}

/** For an account that signed up another way and wants to post. Call `sendCode` first. */
export async function verifyPhone(phone: string, code: string): Promise<Account> {
  state.account = { ...currentAccount(), phone, phoneVerified: true };
  return respond(state.account);
}

/** "Add an email" in Settings. Call `sendCode` first. */
export async function verifyEmail(email: string, code: string): Promise<Account> {
  state.account = { ...currentAccount(), email };
  return respond(state.account);
}

/** The page to open for a document, such as the community rules, and the version to accept. */
export async function getDocument(document: ConsentDocument): Promise<{ url: string; version: string }> {
  return respond({ url: `https://example.com/sample-${document}`, version: 'sample-1' });
}

/** Every acceptance is stored with its version and time (R26). */
export async function acceptDocument(document: ConsentDocument, version: string): Promise<void> {
  return respond(undefined);
}

export async function getDataSummary(): Promise<DataSummary> {
  return respond({
    pastTrips: state.pastTrips.length,
    cities: new Set(state.pastTrips.flatMap((trip) => trip.stops.map((stop) => stop.city.id))).size,
    trips: state.trips.length,
    rankings: state.ranked.length,
    likes: state.clips.filter((clip) => clip.isLiked).length,
    clips: state.uploads.length,
    friends: state.friends.friends.length,
  });
}

/** "Download a copy" under Your data: everything we hold about them. The screen saves it as a file. */
export async function getDataCopy(): Promise<Record<string, unknown>> {
  return respond({ made_at: new Date().toISOString(), account: { name: currentAccount().name } });
}

export async function deleteAccount(): Promise<void> {
  state.account = null;
  return respond(undefined);
}

export async function report(target: ReportTarget, reason: ReportReason, note: string | null): Promise<void> {
  return respond(undefined);
}

function yearsSince(birthDate: Day): number {
  const [year, month, day] = birthDate.split('-').map(Number);
  const today = new Date();
  const hadBirthday =
    today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day);
  return today.getFullYear() - year - (hadBirthday ? 0 : 1);
}
