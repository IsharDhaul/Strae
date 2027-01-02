// Sign-in, the user's own account, their data, and reports. Real, except the function at the
// end, which says what it waits for.
// Home is not here: it stays on the phone (PRD rule 20).

import type { Session } from '@supabase/supabase-js';
import { openAuthSessionAsync } from 'expo-web-browser';

import type { Database } from '../database-types';
import { localDay } from '../dates';
import { forgetPerson } from '../forget-person';
import { removeHiddenDetails } from '../photo-privacy';
import { ask, askAuth, askCount, askStorage, authError, myId } from '../request';
import { PROFILE_PHOTOS, toProfilePhoto } from '../rows';
import {
  DataError,
  type Account,
  type AccountChanges,
  type CodeAddress,
  type ConsentDocument,
  type DataSummary,
  type Day,
  type ReportReason,
  type ReportTarget,
  type SignInResult,
  type SignupResult,
} from '../shapes';
import { supabase } from '../supabase';
import { askFunction } from '../video/ask';

type UserRow = Database['public']['Tables']['users']['Row'];
/** Supabase only comes back to addresses on its own list, so this one has to be there too. */
const AFTER_GOOGLE = 'strae://sign-in';
/** Photos, every table and the sign-in go one after the other. */
const DELETE_WAIT_MS = 30_000;

type UserChanges = Database['public']['Tables']['users']['Update'];

/** Null when signed out, and for someone who proved an email or phone but never finished signing up. */
export async function getAccount(): Promise<Account | null> {
  const { session } = await askAuth(supabase.auth.getSession());
  return session ? readAccount(session) : null;
}

/**
 * Sends a six-digit code. Phone numbers are US only for now. Someone with an account gets it to add
 * or change that address, and everyone else to sign in.
 */
export async function sendCode(to: CodeAddress): Promise<void> {
  const address = to.kind === 'phone' ? { phone: to.phone } : { email: to.email };
  if (await getAccount()) {
    await askAuth(supabase.auth.updateUser(address));
  } else {
    await askAuth(supabase.auth.signInWithOtp(address));
  }
}

export async function signInWithCode(to: CodeAddress, code: string): Promise<SignInResult> {
  return signedIn(
    await askAuth(
      supabase.auth.verifyOtp(
        to.kind === 'phone'
          ? { phone: to.phone, token: code, type: 'sms' }
          : { email: to.email, token: code, type: 'email' },
      ),
    ),
  );
}

export async function signInWithApple(identityToken: string): Promise<SignInResult> {
  return signedIn(await askAuth(supabase.auth.signInWithIdToken({ provider: 'apple', token: identityToken })));
}

/**
 * Opens Google's page over the app and waits for it to close. Null when the person changed their
 * mind. Phones only: a browser can't open the address it comes back to.
 */
export async function signInWithGoogle(): Promise<SignInResult | null> {
  const { url } = await askAuth(
    supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: AFTER_GOOGLE, skipBrowserRedirect: true },
    }),
  );
  const page = await openAuthSessionAsync(url, AFTER_GOOGLE);
  if (page.type !== 'success' || !('url' in page)) return null;

  // Supabase puts its answer after the #.
  const answer = new URLSearchParams(page.url.split('#')[1]);
  if (answer.get('error') === 'access_denied') return null;
  const accessToken = answer.get('access_token');
  const refreshToken = answer.get('refresh_token');
  if (!accessToken || !refreshToken) {
    throw new DataError('failed', answer.get('error_description') ?? 'Google sent no sign-in back');
  }
  return signedIn(
    await askAuth(supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })),
  );
}

/** Checks the age and stores the accepted terms. Under 16, nothing is kept. */
export async function completeSignup(birthDate: Day, termsVersion: string): Promise<SignupResult> {
  const answer = await ask(
    supabase.rpc('complete_signup', { birth_date: birthDate, terms_version: termsVersion }),
  );
  if (answer !== 'created') {
    // The server has already deleted the sign-in. This takes it off the phone.
    await signOut();
    return { kind: 'not-eligible' };
  }
  return { kind: 'created', account: await myAccount() };
}

/** On this phone only. Other phones stay signed in. */
export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw authError(error);
}

export async function isUsernameFree(username: string): Promise<boolean> {
  return ask(supabase.rpc('is_username_free', { username }));
}

/** A username someone else took in the meantime fails with `not-allowed`. */
export async function updateAccount(changes: AccountChanges): Promise<Account> {
  const id = await myId();
  const row: UserChanges = {
    name: changes.name,
    username: changes.username,
    visibility: changes.visibility,
    onboarding_step: changes.onboardingStep,
    allows_ai_planning: changes.allowsAiPlanning,
    findable_by_phone: changes.findableByPhone,
  };
  if (changes.travelStyle) {
    const { travelsFor, travelsWith, pace, dailyBudget } = changes.travelStyle;
    row.travels_for = travelsFor;
    row.travels_with = travelsWith;
    row.pace = pace;
    row.daily_budget_amount = dailyBudget?.amount ?? null;
    row.daily_budget_currency = dailyBudget?.currency ?? null;
  }
  // Fields left undefined are not sent. With none at all there is nothing to save.
  if (Object.values(row).some((value) => value !== undefined)) {
    await ask(supabase.from('users').update(row).eq('id', id).select('id').single());
  }
  if (changes.allowsAiPlanning === false) {
    await ask(
      supabase
        .from('consents')
        .update({ withdrawn_at: new Date().toISOString() })
        .eq('user_id', id)
        .eq('document', 'ai-planning')
        .is('withdrawn_at', null),
    );
  }
  return myAccount();
}

/** For an account that signed up another way and wants to post. Call `sendCode` first. */
export async function verifyPhone(phone: string, code: string): Promise<Account> {
  await askAuth(supabase.auth.verifyOtp({ phone, token: code, type: 'phone_change' }));
  return myAccount();
}

/** "Add an email" in Settings. Call `sendCode` first. */
export async function verifyEmail(email: string, code: string): Promise<Account> {
  await askAuth(supabase.auth.verifyOtp({ email, token: code, type: 'email_change' }));
  const account = await myAccount();
  if (account.email?.toLowerCase() !== email.toLowerCase()) {
    // Replacing an email, unlike adding a first one, also needs the code sent to the old address.
    throw new DataError('failed', 'The old address has to confirm too');
  }
  return account;
}

/** Every acceptance is stored with its version and time (R26). */
export async function acceptDocument(document: ConsentDocument, version: string): Promise<void> {
  const id = await myId();
  await ask(supabase.from('consents').insert({ user_id: id, document, version }));
}

export async function getDataSummary(): Promise<DataSummary> {
  const id = await myId();
  const [counts, pastTrips, trips, rankings, likes, clips, friends] = await Promise.all([
    ask(supabase.rpc('get_globe_counts', { person_id: id })),
    askCount(supabase.from('past_trips').select('*', { count: 'exact', head: true })),
    askCount(supabase.from('trips').select('*', { count: 'exact', head: true })),
    askCount(supabase.from('rankings').select('*', { count: 'exact', head: true })),
    askCount(supabase.from('interactions').select('*', { count: 'exact', head: true }).not('liked_at', 'is', null)),
    // Everyone can read live clips, so this one has to say whose.
    askCount(supabase.from('clips').select('id', { count: 'exact', head: true }).eq('uploader_id', id)),
    askCount(supabase.from('friendships').select('*', { count: 'exact', head: true }).eq('status', 'accepted')),
  ]);
  return { pastTrips, cities: counts[0]?.cities ?? 0, trips, rankings, likes, clips, friends };
}

/** "Download a copy" under Your data: everything we hold about them. The screen saves it as a file. */
export async function getDataCopy(): Promise<Record<string, unknown>> {
  // The database function always answers with an object. Its type only says "some JSON".
  return (await ask(supabase.rpc('export_my_data'))) as Record<string, unknown>;
}

export async function report(target: ReportTarget, reason: ReportReason, note: string | null): Promise<void> {
  const id = await myId();
  await ask(
    supabase.from('reports').insert({
      reporter_id: id,
      clip_id: target.kind === 'clip' ? target.clipId : null,
      person_id: target.kind === 'person' ? target.personId : null,
      message_id: target.kind === 'message' ? target.messageId : null,
      reason,
      note,
    }),
  );
}

/**
 * Takes a JPEG or PNG on the phone, from the system photo picker. Its place, date and other hidden
 * details are taken out before it leaves the phone. Up to 5 MB: ask the picker for a square at a
 * lower `quality`.
 */
export async function setProfilePhoto(uri: string): Promise<Account> {
  const id = await myId();
  const photo = removeHiddenDetails(new Uint8Array(await (await fetch(uri)).arrayBuffer()));
  if (!photo) throw new DataError('failed', 'A profile photo has to be a JPEG or a PNG');

  const photos = supabase.storage.from(PROFILE_PHOTOS);
  // A new address each time, because phones keep the picture they already have for an address.
  const name = `${Date.now()}-${Math.random().toString(36).slice(2)}.${photo.type === 'image/png' ? 'png' : 'jpg'}`;
  await askStorage(photos.upload(`${id}/${name}`, photo.bytes.buffer, { contentType: photo.type }));
  await ask(supabase.from('users').update({ photo_path: `${id}/${name}` }).eq('id', id));

  // The new photo is already in place, so a failure here is not theirs to fix. Next time gets the rest.
  const { data: kept } = await photos.list(id);
  const old = (kept ?? []).filter((file) => file.name !== name).map((file) => `${id}/${file.name}`);
  if (old.length > 0) await photos.remove(old);
  return myAccount();
}

/**
 * Deletes the account for good, then everything this phone keeps about it, and signs out. Ask "are you
 * sure" first. What they wrote in group chats stays without their name, and a clip that was reported or
 * removed is kept hidden for at least 30 days, so never promise that everything is erased right away.
 */
export async function deleteAccount(): Promise<void> {
  const id = await myId();
  await askFunction('delete-account', {}, DELETE_WAIT_MS);
  await forgetPerson(id);
  await signOut();
}

// ---------- Not real yet ----------

/**
 * The page to open for a document, such as the community rules, and the version to accept. Sample
 * until the website is published (B12): the pages have no address, and three are not written.
 */
export async function getDocument(document: ConsentDocument): Promise<{ url: string; version: string }> {
  return { url: `https://example.com/sample-${document}`, version: 'sample-1' };
}

// ---------- Helpers ----------

async function signedIn({ session }: { session: Session | null }): Promise<SignInResult> {
  if (!session) throw new DataError('failed');
  const account = await readAccount(session);
  if (account) return { kind: 'signed-in', account };
  const { full_name: fullName, name } = session.user.user_metadata;
  return { kind: 'new', suggestedName: fullName || name || null };
}

async function myAccount(): Promise<Account> {
  const account = await getAccount();
  if (!account) throw new DataError('signed-out');
  return account;
}

async function readAccount(session: Session): Promise<Account | null> {
  const { id, email, phone, app_metadata: login } = session.user;
  const [row, uploadTerms, creator] = await Promise.all([
    ask(supabase.from('users').select().eq('id', id).maybeSingle()) as Promise<UserRow | null>,
    getDocument('upload-terms').then(({ version }) =>
      askCount(
        supabase
          .from('consents')
          .select('*', { count: 'exact', head: true })
          .eq('document', 'upload-terms')
          .eq('version', version)
          .is('withdrawn_at', null),
      ),
    ),
    askCount(supabase.from('creators').select('*', { count: 'exact', head: true }).eq('user_id', id)),
  ]);
  if (!row) return null;

  const isUnder18 = !hasTurned18(row.birth_date);
  const phoneVerified = row.phone_verified_at !== null;
  return {
    id,
    // Null in the database only until the name step of onboarding.
    name: row.name ?? '',
    username: row.username ?? '',
    photo: toProfilePhoto(row.photo_path),
    birthDate: row.birth_date,
    isUnder18,
    joinedOn: localDay(row.created_at),
    // Supabase keeps numbers without the plus sign.
    phone: phone ? `+${phone}` : null,
    email: email || null,
    connectedAccounts: (['apple', 'google'] as const).filter((provider) => login.providers?.includes(provider)),
    phoneVerified,
    findableByPhone: row.findable_by_phone,
    uploadTier: row.upload_tier,
    // `strikes` joins this list once we decide how many strikes end posting (PRD section 6.7).
    postingLockedBy: isUnder18
      ? 'under-18'
      : !phoneVerified && creator === 0
        ? 'no-verified-phone'
        : uploadTerms === 0
          ? 'terms-not-accepted'
          : null,
    visibility: row.visibility,
    travelStyle: {
      travelsFor: row.travels_for,
      travelsWith: row.travels_with,
      pace: row.pace,
      dailyBudget:
        row.daily_budget_amount === null || row.daily_budget_currency === null
          ? null
          : { amount: row.daily_budget_amount, currency: row.daily_budget_currency },
    },
    onboardingStep: row.onboarding_step,
    allowsAiPlanning: row.allows_ai_planning,
  };
}

/** In UTC, like the database's own check, so the two never disagree on a birthday. */
function hasTurned18(birthDate: Day): boolean {
  const [year, monthAndDay] = [Number(birthDate.slice(0, 4)), birthDate.slice(4)];
  return `${year + 18}${monthAndDay}` <= new Date().toISOString().slice(0, 10);
}
