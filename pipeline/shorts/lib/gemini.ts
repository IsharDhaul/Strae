// The only file that talks to Gemini. On Google's free plan, Google may use what we send to improve
// its products, and people may read it (https://aistudio.google.com/docs/terms). So nothing personal
// goes here: only frames of stock footage and what the shot needs.
//
// Google doesn't publish the free plan's limits for our model. We keep to lower ones of our own, and
// if Google still says a limit is reached, the run stops and isn't tried again.

import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

import { z } from 'zod';

import { footageCheck } from '../config.ts';
import type { StageContext } from '../stages/stage.ts';
import { LimitReached, ServiceError, ShortsError } from './errors.ts';
import { fileExists, readJson, saveJson, withLock } from './files.ts';
import { readSetting } from './settings.ts';

const ADDRESS = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const DAY_MS = 86_400_000;

const Answer = z.object({
  status: z.string(),
  steps: z.array(
    z.object({ type: z.string(), content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional() }),
  ),
  usage: z.object({ total_input_tokens: z.number(), total_output_tokens: z.number(), total_thought_tokens: z.number() }),
});
export type GeminiAnswer = z.infer<typeof Answer>;

type Question = { rules: string; text: string; /** JPEG files, as base64. */ pictures: string[]; schema: object };

export async function askGemini(context: StageContext, what: string, question: Question): Promise<GeminiAnswer> {
  const key = readSetting(context.env, 'GEMINI_API_KEY');
  await waitForTurn(context);
  const { maxInputTokens, maxOutputTokens } = footageCheck;
  return context.spending.pay(what, costOf(maxInputTokens, maxOutputTokens), async () => {
    const answer = await send(context.fetch, key, question);
    const { total_input_tokens: input, total_output_tokens: output, total_thought_tokens: thought } = answer.usage;
    return { answer, usd: costOf(input, output + thought) };
  });
}

/** The JSON Gemini wrote, or undefined if its answer isn't finished. */
export function jsonOf({ status, steps }: GeminiAnswer): unknown {
  const text = steps.filter(({ type }) => type === 'model_output').flatMap(({ content }) => content ?? []).map((part) => part.text ?? '').join('');
  try {
    return status === 'completed' ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}

async function send(get: typeof fetch, key: string, { rules, text, pictures, schema }: Question): Promise<GeminiAnswer> {
  let answer: unknown;
  try {
    const response = await get(ADDRESS, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json', 'api-revision': '2026-05-20' },
      body: JSON.stringify({
        model: footageCheck.name,
        // Google otherwise keeps the question and answer for later.
        store: false,
        system_instruction: rules,
        input: [{ type: 'text', text }, ...pictures.map((data) => ({ type: 'image', data, mime_type: 'image/jpeg', resolution: 'high' }))],
        generation_config: { thinking_level: footageCheck.thinking, max_output_tokens: footageCheck.maxOutputTokens },
        response_format: { type: 'text', mime_type: 'application/json', schema },
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (response.status === 429) throw limitReached(await response.text());
    if (!response.ok) throw new ServiceError('Gemini', response.status);
    answer = await response.json();
  } catch (error) {
    throw error instanceof ShortsError ? error : new ServiceError('Gemini', undefined);
  }
  const parsed = Answer.safeParse(answer);
  if (!parsed.success) throw new ShortsError("Gemini's answer has changed shape, so lib/gemini.ts needs an update.");
  return parsed.data;
}

/** Google's own message can name our project, so only the kind of limit is taken from it. */
function limitReached(body: string): LimitReached {
  if (/quota_exceeded|PerDay/i.test(body)) {
    return new LimitReached("Gemini's limit for today is reached. It starts again at midnight Pacific time. Carry on with --resume after that.");
  }
  return new LimitReached("Gemini's limit is reached, most likely the one per minute. Wait a few minutes, then carry on with --resume.");
}

/**
 * Counts calls by every short together, because Google's limits are for the whole project. Another
 * short may call while this one waits, so the count is read again after each wait.
 */
async function waitForTurn({ workFolder, geminiCallsFile, log, geminiGapMs = 60_000 / footageCheck.callsPerMinute }: StageContext): Promise<void> {
  const file = geminiCallsFile ?? join(workFolder, 'gemini-calls.json');
  mkdirSync(dirname(file), { recursive: true });
  while (true) {
    const waitMs = await withLock(file, () => takeTurn(file, geminiGapMs));
    if (waitMs <= 0) return;
    log(`Waiting ${Math.ceil(waitMs / 1000)} s to stay inside Gemini's limits.`);
    await wait(waitMs);
  }
}

/** Counts this call if it can be made now. Otherwise says how many milliseconds to wait first. */
function takeTurn(file: string, gapMs: number): number {
  const now = Date.now();
  const calls = (fileExists(file) ? readJson<number[]>(file) : []).filter((time) => time > now - DAY_MS);
  if (calls.length >= footageCheck.callsPerDay) {
    const free = new Date(calls[calls.length - footageCheck.callsPerDay] + DAY_MS).toLocaleString('en-US');
    throw new ShortsError(`Our own limit of ${footageCheck.callsPerDay} Gemini calls in 24 hours is reached. Carry on with --resume after ${free}.`);
  }
  const waitMs = (calls.at(-1) ?? 0) + gapMs - now;
  if (waitMs <= 0) saveJson(file, [...calls, now]);
  return waitMs;
}

function costOf(inputTokens: number, outputTokens: number): number {
  if (footageCheck.plan === 'free') return 0;
  return (inputTokens * footageCheck.inputPrice + outputTokens * footageCheck.outputPrice) / 1_000_000;
}
