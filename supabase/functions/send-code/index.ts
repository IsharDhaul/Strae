// Texts a sign-in code, once our own limits allow it. Supabase makes the code and calls this instead
// of texting it (its "Send SMS" hook), so nobody can get round the limits by calling Supabase
// directly. Deploy it with --no-verify-jwt: Supabase signs its calls with the hook's secret instead.

import { createClient } from '@supabase/supabase-js';
import { Webhook } from 'standardwebhooks';

import { isUsNumber } from './us-numbers.ts';

const hookSecret = need('SEND_SMS_HOOK_SECRET').replace('v1,whsec_', '');
const twilioAccount = need('TWILIO_ACCOUNT_SID');
const twilioToken = need('TWILIO_AUTH_TOKEN');
const twilioService = need('TWILIO_VERIFY_SERVICE_SID');

const secretKeys = JSON.parse(need('SUPABASE_SECRET_KEYS'));
const database = createClient(need('SUPABASE_URL'), secretKeys.default, { auth: { persistSession: false } });

type Call = { sms: { phone: string; otp: string }; metadata?: { ip_address?: string } };

Deno.serve(async (request) => {
  const text = await request.text();
  let call: Call;
  try {
    call = new Webhook(hookSecret).verify(text, Object.fromEntries(request.headers)) as Call;
  } catch {
    return Response.json({}, { status: 401 });
  }

  const phone = `+${call.sms.phone.replace(/^\+/, '')}`;
  if (!isUsNumber(phone)) return refuse(403, 'Only US numbers for now');

  // Supabase tells us no more about the phone asking than its network address.
  const { data: requestId, error } = await database.rpc('start_code_request', {
    phone_hash: await scramble(phone),
    device_hash: await scramble(call.metadata?.ip_address ?? 'unknown'),
  });
  if (error) {
    console.error('Could not check the limits', error.code, error.message);
    return refuse(500, 'The code was not sent');
  }
  if (requestId === null) return refuse(429, 'Too many codes');

  const isSent = await send(phone, call.sms.otp);
  const { error: notSaved } = await database
    .from('code_requests')
    .update({ result: isSent ? 'sent' : 'failed' })
    .eq('id', requestId);
  if (notSaved) console.error('Could not save how it went', notSaved.code);
  return isSent ? Response.json({}) : refuse(500, 'The code was not sent');
});

async function send(phone: string, code: string): Promise<boolean> {
  try {
    const answer = await fetch(`https://verify.twilio.com/v2/Services/${twilioService}/Verifications`, {
      method: 'POST',
      headers: { Authorization: `Basic ${btoa(`${twilioAccount}:${twilioToken}`)}` },
      body: new URLSearchParams({ To: phone, Channel: 'sms', CustomCode: code }),
      // Supabase waits five seconds for all of this.
      signal: AbortSignal.timeout(3500),
    });
    if (answer.ok) return true;
    // Its number says what went wrong. The message can repeat the phone number, so it stays out of the logs.
    const { code: reason } = await answer.json().catch(() => ({ code: null }));
    console.error('Twilio did not send it', answer.status, reason);
  } catch (error) {
    console.error('Could not reach Twilio', error instanceof Error ? error.name : 'unknown');
  }
  return false;
}

/** Supabase passes this on to the app. It has to arrive as a 200, or Supabase hides the reason. */
function refuse(status: number, message: string): Response {
  return Response.json({ error: { http_code: status, message } });
}

/** The same number always gives the same letters, and nobody can turn them back without the secret. */
async function scramble(text: string): Promise<string> {
  const bytes = new TextEncoder();
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('raw', bytes.encode(hookSecret), algorithm, false, ['sign']);
  const signed = new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes.encode(text)));
  return Array.from(signed, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function need(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Set ${name}`);
  return value;
}
