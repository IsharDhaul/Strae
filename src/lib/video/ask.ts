// Sends a request to one of the server functions, and says what went wrong in a way a screen
// can explain.

import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

import { DataError, type FailureReason } from '../shapes';
import { supabase } from '../supabase';

type ServerFunction = 'play-clip' | 'create-upload' | 'delete-upload' | 'delete-account' | 'booking-links';

export async function askFunction<T>(name: ServerFunction, body: object, timeout: number): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(name, { body, timeout });
  if (error || !data) throw new DataError(reasonFor(error));
  return data;
}

const REASON_BY_STATUS: Record<number, FailureReason> = {
  401: 'signed-out',
  403: 'not-allowed',
  404: 'not-found',
  429: 'too-many-tries',
};

function reasonFor(error: unknown): FailureReason {
  if (error instanceof FunctionsFetchError) return 'offline';
  if (!(error instanceof FunctionsHttpError)) return 'failed';
  return REASON_BY_STATUS[(error.context as Response).status] ?? 'failed';
}
