// Turns what goes wrong on the way to the server into the reasons a screen can explain. Every
// function in src/lib/data/ sends its requests through here.
import { isAuthError, StorageApiError } from '@supabase/supabase-js';

import { DataError, type FailureReason } from './shapes';
import { supabase } from './supabase';

type DatabaseAnswer<T> = { data: T; error: { message: string; code: string } | null; status: number };

/** Waits for a database request and returns its data, or throws a `DataError`. */
export async function ask<T>(request: PromiseLike<DatabaseAnswer<T>>): Promise<NonNullable<T>> {
  const { data, error, status } = await request;
  if (error) throw new DataError(databaseReason(error, status), error.message);
  // Only a request for one row that may be missing answers with nothing and no error.
  return data as NonNullable<T>;
}

/** For a request made with `{ count: 'exact', head: true }`, which answers with only a number. */
export function askCount(request: PromiseLike<Omit<DatabaseAnswer<unknown>, 'data'> & { count: number | null }>): Promise<number> {
  return ask(request.then(({ count, error, status }) => ({ data: count ?? 0, error, status })));
}

/** The same for Supabase's sign-in service. */
export async function askAuth<A extends { data: unknown; error: unknown }>(
  request: Promise<A>,
): Promise<Extract<A, { error: null }>['data']> {
  const { data, error } = await request;
  if (error) throw authError(error);
  return data;
}

/** The same for Supabase's file storage. */
export async function askStorage<A extends { data: unknown; error: unknown }>(
  request: Promise<A>,
): Promise<Extract<A, { error: null }>['data']> {
  const { data, error } = await request;
  if (error) throw new DataError(storageReason(error), error instanceof Error ? error.message : undefined);
  return data;
}

export function authError(error: unknown): DataError {
  return new DataError(authReason(error), error instanceof Error ? error.message : undefined);
}

/** The signed-in person's ID. Read from the phone, so it needs no connection. */
export async function myId(): Promise<string> {
  const { session } = await askAuth(supabase.auth.getSession());
  if (!session) throw new DataError('signed-out');
  return session.user.id;
}

// Our own database functions raise these words. Postgres's codes alone can't tell them apart.
const REASON_BY_MESSAGE: Record<string, FailureReason> = {
  'signed out': 'signed-out',
  expired: 'expired',
  'too many tries': 'too-many-tries',
  'trip is full': 'trip-full',
};

const REASON_BY_CODE: Record<string, FailureReason> = {
  // No permission, already taken, and not possible right now.
  '42501': 'not-allowed',
  '23505': 'not-allowed',
  '55000': 'not-allowed',
  P0002: 'not-found',
  // One row was asked for and there was none.
  PGRST116: 'not-found',
};

function databaseReason(error: { message: string; code: string }, status: number): FailureReason {
  if (status === 0) return 'offline';
  if (status === 401) return 'signed-out';
  return REASON_BY_MESSAGE[error.message] ?? REASON_BY_CODE[error.code] ?? 'failed';
}

function authReason(error: unknown): FailureReason {
  if (!isAuthError(error)) return 'failed';
  if (error.name === 'AuthRetryableFetchError') return error.status ? 'failed' : 'offline';
  if (error.name === 'AuthSessionMissingError') return 'signed-out';
  if (error.status === 429) return 'too-many-tries';
  switch (error.code) {
    // Supabase answers the same for a wrong code and an old one.
    case 'otp_expired':
      return 'expired';
    case 'session_not_found':
    case 'refresh_token_not_found':
    case 'user_not_found':
      return 'signed-out';
    case 'email_exists':
    case 'phone_exists':
    case 'signup_disabled':
    case 'email_provider_disabled':
    case 'phone_provider_disabled':
    case 'provider_disabled':
    case 'user_banned':
      return 'not-allowed';
    default:
      return 'failed';
  }
}

function storageReason(error: unknown): FailureReason {
  // Anything else means no answer came back at all.
  if (!(error instanceof StorageApiError)) return 'offline';
  // The real status is here. Storage may answer 400 for all of them.
  if (error.statusCode === '403') return 'not-allowed';
  return error.statusCode === '404' ? 'not-found' : 'failed';
}
