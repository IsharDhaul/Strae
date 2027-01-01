// Stage 3 in PRD section 11: finds the clips there are, and then Claude writes the shot list for them. Its answer is checked here, and goes back
// once with the problems. If it is still wrong, the topic is dropped. A person still reads every
// short before it goes live, because no list of words can catch every fact or place.

import { join } from 'node:path';

import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';

import { normalizeName } from '../../places/clean.ts';
import { clipList, footage, quickClip, scriptModel, styled, styles } from '../config.ts';
import { isOfCity, listClips, listSearches } from '../lib/clip-list.ts';
import { ServiceError, ShortsError, TopicDropped } from '../lib/errors.ts';
import { saveJson } from '../lib/files.ts';
import { moodProblems, moodsToOffer, MOODS, MUSIC_FOLDER, type Mood } from '../lib/music.ts';
import { homeOf } from '../lib/other-place.ts';
import { choosePlaces, hasOurLetters, namesPlace, readCheckedPlaces, sightsOf, type PlaceChoice, type SavedPlaces } from '../lib/places.ts';
import { Tries } from '../lib/retry.ts';
import { readSetting } from '../lib/settings.ts';
import { chooseStyle, lookalikesFor, markStyle, rankingSize, type Style } from '../lib/styles.ts';
import { clipKey, recentlyUsed } from '../lib/used-clips.ts';
import { scriptCorrection, scriptRequest, scriptRules } from '../prompts/script.ts';
import { ShotList } from '../schema.ts';
import { searchPixabay } from '../sources/pixabay.ts';
import type { FoundClip } from '../sources/source.ts';
import type { ShortRequest, Stage, StageContext } from './stage.ts';

/** Words the prompt bans because they claim something about a place, and numbers written out. */
const CLAIMS =
  /\b(free|quiet|empty|cheap(est)?|famous|since|best|oldest|newest|tallest|highest|biggest|largest|smallest|longest|busiest|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|(twen|thir|for|fif|six|seven|eigh|nine)ty|hundreds?|thousands?|millions?)\b/i;
/** Capitalized in English, but not places. */
const DATES = /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)days?$|^(January|February|March|April|May|June|July|August|September|October|November|December)$/;

/** What Claude fills in. The rest of the shot list never changes for a quick clip, so our code adds it. */
const Draft = z.object({
  title: z.string(),
  mood: z.enum(MOODS),
  notCity: z.string().nullable().default(null),
  hook: z.string().nullable().default(null),
  caption: z.string().nullable().default(null),
  segments: z.array(
    z.object({
      screenText: z.string().nullable(),
      query: z.string(),
      backupQuery: z.string(),
      mustShow: z.string(),
      placeId: z.string().nullable(),
      /** Claude knows "Dumbo" is a place where our code would only see the start of a sentence. */
      placesNamed: z.array(z.string()),
      /** Numbers from the list of clips. */
      clips: z.array(z.number()),
    }),
  ),
});

/** `mood` picks the music. `clips` is what Claude chose from. `notCity` is only for the switch, and `hook` for the ranking and the pick. `caption` is a draft for the reviewer, and null if it broke a rule. Older shorts have none of these. */
export type ScriptResult = { shotList: ShotList; places: PlaceChoice[]; mood?: Mood; clips?: FoundClip[]; style?: Style; notCity?: string | null; hook?: string | null; caption?: string | null };

export const scriptStage: Stage = {
  name: 'script',
  async run(context): Promise<ScriptResult> {
    const { request, folder, log } = context;
    // First, because without music there is no point in paying for a script.
    const moods = moodsToOffer(request, context.musicFolder ?? MUSIC_FOLDER);
    const saved = readCheckedPlaces(context.placesFolder, request.city, request.areaId);
    const places = choosePlaces(saved, request.topic, request.city);
    const tries = new Tries(log, context.retryWaitMs);
    const { clips, style, count } = await findClips(context, tries, saved);
    log(`Style: ${style}${request.style ? ', set by you' : ', the one used longest ago that this city has clips for'}.`);
    const offered = places.filter(({ name }) => clips.some(({ about }) => namesPlace(about, name)));
    const ask = scriptRequest(request, style, offered, moods, clips, count);

    let message = ask;
    for (let attempt = 1; ; attempt += 1) {
      const answer = await tries.call(() => askClaude(context, style, message));
      saveJson(join(folder, `script-answer-${attempt}.json`), answer);
      const { shotList, mood, notCity, hook, caption, problems, text } = readAnswer(answer, request, style, places, moods, clips, count);
      if (shotList && mood) {
        log(`Mood: ${mood}${request.mood ? ', set by you' : ', chosen by Claude'}.`);
        markStyle(request, style, context.workFolder);
        // The reviewer can write it, so a bad one is not worth paying for another answer or losing the topic.
        const wrong = captionProblems(caption, places, request.city);
        log(wrong.length > 0 ? `No caption was drafted, so the reviewer writes it: ${wrong.join('; ')}` : `Caption: ${caption}`);
        return { shotList, places, mood, clips, style, notCity, hook, caption: wrong.length > 0 ? null : caption };
      }
      const list = `\n- ${problems.join('\n- ')}`;
      if (attempt === 2) throw new TopicDropped(`Claude's shot list broke the rules twice, so this topic is dropped:${list}`);
      if (!tries.take()) throw new ShortsError(`Claude's shot list broke the rules, and no tries are left:${list}`);
      log(`The shot list broke ${problems.length} of our rules. Asking Claude to fix it.`);
      message = `${ask}\n\n${scriptCorrection(text, problems)}`;
    }
  },
};

async function findClips(context: StageContext, tries: Tries, { area }: SavedPlaces): Promise<{ clips: FoundClip[]; style: Style; count: number | null }> {
  const { request, workFolder, env, fetch, now, log } = context;
  const home = homeOf(area, request.city);
  const search = { env, fetch, now, cacheFolder: join(workFolder, 'searches') };
  const found: FoundClip[] = [];
  for (const query of listSearches(request.topic, home)) found.push(...(await tries.call(() => searchPixabay(query, search))));
  const used = recentlyUsed(join(workFolder, 'used-clips.json'), request, now);
  const clips = listClips(found, request.topic, home, sightsOf(area), used);
  const ofCity = clips.filter(isOfCity(home, sightsOf(area)));
  const longEnough = (seconds: number) => ofCity.filter((clip) => clip.seconds >= seconds + footage.spareSeconds).length;
  const style = chooseStyle(request, longEnough, workFolder);
  const count = style === 'ranking' ? rankingSize(request.count, longEnough(styles.ranking.seconds), request.city) : null;
  log(`Found ${clips.length} clips for Claude to choose from.`);
  return { clips, style, count };
}

async function askClaude({ env, fetch, spending }: StageContext, style: Style, content: string): Promise<Anthropic.Message> {
  const client = new Anthropic({
    apiKey: readSetting(env, 'ANTHROPIC_API_KEY'),
    // Set here so that settings of other tools on this computer can't send our key somewhere else.
    authToken: null,
    baseURL: 'https://api.anthropic.com',
    // Our own code counts tries and checks the cap before each one.
    maxRetries: 0,
    logLevel: 'off',
    timeout: 120_000,
    fetch,
  });
  const body: Anthropic.MessageCreateParamsNonStreaming = {
    model: scriptModel.name,
    max_tokens: scriptModel.maxOutputTokens,
    system: scriptRules(style),
    messages: [{ role: 'user', content }],
    output_config: { effort: scriptModel.effort, format: zodOutputFormat(Draft) },
  };
  return spending.pay('Claude, script', highestCost(body), async () => {
    try {
      const answer = await client.messages.create(body);
      return { answer, usd: costOf(answer.usage.input_tokens, answer.usage.output_tokens) };
    } catch (error) {
      throw new ServiceError('Claude', error instanceof Anthropic.APIError ? error.status : undefined);
    }
  });
}

/** A token is never shorter than a byte. The extra covers the instructions Anthropic adds for the format. */
function highestCost(body: Anthropic.MessageCreateParamsNonStreaming): number {
  return costOf(Buffer.byteLength(JSON.stringify(body)) + 2000, body.max_tokens);
}

function costOf(inputTokens: number, outputTokens: number): number {
  return (inputTokens * scriptModel.inputPrice + outputTokens * scriptModel.outputPrice) / 1_000_000;
}

/** Either a shot list that passes every rule, or what is wrong with it. */
export function readAnswer(
  answer: Pick<Anthropic.Message, 'content' | 'stop_reason'>,
  request: Pick<ShortRequest, 'id' | 'format' | 'city' | 'mood'>,
  style: Style,
  places: PlaceChoice[],
  moods: Mood[],
  clips: FoundClip[],
  count: number | null = null,
): { shotList: ShotList | null; mood?: Mood; notCity?: string | null; hook?: string | null; caption?: string | null; problems: string[]; text: string } {
  const text = answer.content.filter((block) => block.type === 'text').at(-1)?.text ?? '';
  if (answer.stop_reason === 'refusal') throw new TopicDropped('Claude refused to write about this topic.');
  // With any other stop reason the JSON can be cut short.
  if (answer.stop_reason !== 'end_turn') {
    return { shotList: null, problems: [`The answer was not finished (${answer.stop_reason})`], text };
  }
  const draft = Draft.safeParse(parseJson(text));
  if (!draft.success) return { shotList: null, problems: issuesOf(draft.error), text };

  const parsed = ShotList.safeParse({
    id: request.id,
    format: request.format,
    city: request.city,
    title: draft.data.title,
    segments: draft.data.segments.map(({ placesNamed: _, clips: numbers, ...segment }) => ({
      voice: null,
      ...segment,
      sourceUrl: null,
      clips: [...new Set(numbers)].flatMap((number) => (clips[number - 1] ? clipKey(clips[number - 1]) : [])),
    })),
  });
  if (!parsed.success) return { shotList: null, problems: issuesOf(parsed.error), text };
  // A person's choice always wins, so it isn't checked.
  const mood = request.mood ?? draft.data.mood;
  const { notCity, hook } = draft.data;
  const caption = draft.data.caption?.trim() || null;
  const problems = [
    ...(request.mood ? [] : moodRules(mood, moods, parsed.data, places)),
    ...quickClipProblems(parsed.data, places, style),
    ...styleProblems(parsed.data, style, notCity),
    ...(count !== null && parsed.data.segments.length !== count ? [`There are ${parsed.data.segments.length} shots, and this ranking has ${count}`] : []),
    ...hookProblems(hook, style, places, request.city),
    ...fallbackProblems(parsed.data, places, style),
    ...undeclaredPlaces(draft.data, request.city, places),
    ...clipProblems(parsed.data, places, clips, styles[style].seconds),
  ];
  return { shotList: problems.length === 0 ? parsed.data : null, mood, notCity, hook, caption, problems, text };
}

function moodRules(mood: Mood, offered: Mood[], { city, segments }: ShotList, places: PlaceChoice[]): string[] {
  if (!offered.includes(mood)) return [`The mood ${mood} was not offered. Choose from: ${offered.join(', ')}`];
  // Only what viewers see and read. A name such as "Miami Beach" doesn't mean there is a beach in the shot.
  const names = [city, ...places.map(({ name }) => name)];
  const withoutNames = (text: string) => names.reduce((rest, name) => rest.replaceAll(name, ''), text);
  return moodProblems(mood, segments.flatMap(({ screenText, mustShow }) => [screenText ?? '', mustShow]).map(withoutNames));
}

/** Places Claude says its text names, apart from the one it gave the ID of and that one's city. */
function undeclaredPlaces({ segments }: z.infer<typeof Draft>, city: string, places: PlaceChoice[]): string[] {
  return segments.flatMap(({ placeId, placesNamed }, index) => {
    const place = places.find(({ id }) => id === placeId);
    const others = placesNamed.filter((name) => !place || (name !== place.name && name !== city));
    return others.length > 0 ? [`Shot ${index + 1}: placesNamed has a place without its placeId: ${others.join(', ')}`] : [];
  });
}

/** Details that only some clips have. A shot may ask for one if a clip it can use has it. */
const DETAILS = [
  { name: 'speed', words: /\b(fast|quick|quickly|speed\w*|racing|rushing)\b/i },
  { name: 'night or lights', words: /\b(night|nighttime|lit(?! by (\w+ )*sun)|lights|illuminated|glowing|neon)\b/i },
  { name: 'dusk or sunset', words: /\b(dusk|sunsets?|twilight|evening|golden (hour|light))\b/i },
  { name: 'dawn or sunrise', words: /\b(dawn|sunrise|morning)\b/i },
  { name: 'daylight', words: /\b(day|daylight|daytime|midday|noon|sunny|sunlight|sunlit)\b/i },
  ...['long-?\\s?tail(ed)?', 'speed-?\\s?boats?', 'motor-?\\s?boats?', 'sail-?\\s?boats?', 'ferry|ferries', 'yachts?', 'canoes?', 'kayaks?', 'paddle-?\\s?boats?', 'cruise', 'gondolas?', 'row-?\\s?boats?', 'catamarans?', 'wooden (\\w+ )?boats?'].map((words) => ({
    name: 'a type of boat',
    words: new RegExp(`\\b(${words})\\b`, 'i'),
  })),
];

/** What a style asks of its words, and how many shots it has. Only asked of a new script, because the footage check can leave shots and words out. */
export function styleProblems({ city, segments }: ShotList, style: Style, notCity: string | null): string[] {
  const { min, max } = styles[style].shots;
  const has = segments.map(({ screenText }) => Boolean(screenText?.trim()));
  const [first, last] = [has[0], has.at(-1)];
  const middle = has.slice(1, -1);
  const isSecond = (i: number) => i % 2 === 1;
  const startsWithOr = segments.map(({ screenText }) => /^or /i.test(screenText ?? ''));
  const lines = segments.flatMap(({ screenText }) => normalizeName(screenText ?? '') || []);
  const firstWords = segments.filter((_, i) => style !== 'pick' || !isSecond(i)).flatMap(({ screenText }) => normalizeName(screenText ?? '').split(' ')[0] || []);
  return [
    (segments.length < min || segments.length > max) && `There are ${segments.length} shots. This style has ${min} to ${max}`,
    style === 'switch' && has.includes(true) && 'Our code writes the words of this style, so every screenText has to be null',
    style === 'switch' && !lookalikesFor(city).includes(notCity ?? '') && `notCity has to be one of: ${lookalikesFor(city).join(', ')}`,
    style !== 'switch' && notCity !== null && 'notCity has to be null in this style',
    style === 'drop' && !(first && last) && 'The first and the last shot need words',
    style === 'drop' && middle.includes(true) && 'Only the first and the last shot have words',
    style === 'pick' && startsWithOr.some((starts, i) => starts !== isSecond(i)) && 'The second line of each pair starts with "Or", and no other line does',
    ['day', 'ranking', 'pick'].includes(style) && has.includes(false) && 'Every shot needs words',
    new Set(lines).size < lines.length && 'Two lines are the same',
    // A ranking compares things of one kind, so "Beach with palm trees" can follow "Beach at night".
    style !== 'ranking' && new Set(firstWords).size < firstWords.length && 'Two lines start with the same word',
  ].filter((problem) => problem !== false);
}

/** The opening line of the ranking and the pick. It is held to the same rules as the words of a shot that names no place. */
export function hookProblems(hook: string | null, style: Style | undefined, places: PlaceChoice[], city: string): string[] {
  if (style !== 'ranking' && style !== 'pick') return hook ? ['hook has to be null in this style'] : [];
  if (!hook?.trim()) return ['This style needs a hook'];
  // Without the word, a list could look like a fact instead of an opinion.
  const isOpinion = style !== 'ranking' || /\brank(ed|ing)\b/i.test(hook);
  return [...lineProblems('The hook', hook, places, city, style), ...(isOpinion ? [] : ['The hook of a ranking has to say "ranked" or "ranking"'])];
}

/** The draft of the line under the video. Without a style there is no limit on its words, only on its length. */
export function captionProblems(caption: string | null | undefined, places: PlaceChoice[], city: string): string[] {
  return caption ? lineProblems('The caption', caption, places, city) : ['Claude wrote none'];
}

/** Holds a line that belongs to no shot to the rules for the words of a shot that names no place. */
function lineProblems(name: string, line: string, places: PlaceChoice[], city: string, style?: Style): string[] {
  const shot = { voice: null, screenText: line, query: city, backupQuery: city, mustShow: city, placeId: null, sourceUrl: null };
  const problems = quickClipProblems({ id: 'line', format: 'quick', city, title: '', segments: [shot] }, places, style);
  return problems.map((problem) => problem.replace('Shot 1: screenText', name).replace('Shot 1: ', `${name}: `));
}

/** Whether the clips Claude was shown can fill its shots. `seconds` is how much of each clip is used. */
export function clipProblems({ city, segments }: ShotList, places: PlaceChoice[], found: FoundClip[], seconds: number): string[] {
  const needed = seconds + footage.spareSeconds;
  return segments.flatMap(({ clips = [], mustShow, backupQuery, placeId }, index) => {
    const listed = found.filter((clip) => clips.includes(clipKey(clip)));
    const texts = listed.filter(({ seconds }) => seconds >= needed).map(({ about }) => about);
    const place = places.find(({ id }) => id === placeId);
    const asked = DETAILS.filter(({ words }) => words.test(mustShow) && !texts.some((text) => words.test(text)));
    return [
      (listed.length === 0 || clips.length > clipList.perShot) && `clips needs 1 to ${clipList.perShot} numbers from the list`,
      listed.length > 0 && texts.length === 0 && `its clips are too short. One has to be at least ${needed} s long`,
      !includesName(backupQuery, city) && `backupQuery does not have the city, ${city}`,
      place && !texts.some((text) => namesPlace(text, place.name)) && `none of its clips names "${place.name}", so it can't be named`,
      ...asked.map(({ name, words }) => `mustShow asks for ${name} ("${words.exec(mustShow)![0]}"), and none of its clips has it`),
    ].flatMap((problem) => (problem ? [`Shot ${index + 1}: ${problem}`] : []));
  });
}

/** What a script needs so that the short still works when the footage check can't confirm a place. */
export function fallbackProblems({ segments }: ShotList, places: PlaceChoice[], style?: Style): string[] {
  const problems = segments.flatMap(({ mustShow, placeId }, index) => {
    // One word, such as a park called "Park", can also be an ordinary word. It counts if it is the
    // place of this shot, or has a capital that isn't the start of the sentence.
    const later = mustShow.split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(1);
    const named = places.filter(
      ({ id, name }) => includesName(mustShow, name) && (id === placeId || normalizeName(name).includes(' ') || later.includes(name)),
    );
    return named.map(({ name }) => `Shot ${index + 1}: mustShow names "${name}". Describe the kind of view instead`);
  });
  if (style !== 'switch' && !segments.some(({ screenText, placeId }) => screenText?.trim() && placeId === null)) {
    problems.push('No shot has text that names no place, so the clip could end up with no words');
  }
  return problems;
}

/** The rules for a quick clip that the shot list format itself doesn't hold. Shorts from before styles have none. */
export function quickClipProblems({ title, city, segments }: ShotList, places: PlaceChoice[], style?: Style): string[] {
  const problems: string[] = [];
  const most = style ? styles[style].shots.max : quickClip.maxShots;
  if (segments.length > most) problems.push(`There are ${segments.length} shots. The most is ${most}`);
  // A sight's own name can hold a number.
  const titleWithoutPlaces = places.reduce((text, { name }) => text.replaceAll(name, 'it'), title);
  if (/\p{N}/u.test(titleWithoutPlaces)) problems.push('The title has a number in it');

  segments.forEach(({ voice, sourceUrl, screenText, query, backupQuery, placeId }, index) => {
    const report = (problem: string) => problems.push(`Shot ${index + 1}: ${problem}`);
    if (voice !== null) report('a quick clip has no voice');
    if (sourceUrl !== null) report('a quick clip states no facts, so it has no source');
    for (const search of [query, backupQuery]) {
      if (search.length > quickClip.maxQueryLength) report(`a search is longer than ${quickClip.maxQueryLength} characters`);
    }

    const place = places.find(({ id }) => id === placeId);
    if (placeId !== null && !place) report('placeId is not in the list of places');
    if (screenText === null) {
      if (placeId !== null) report('placeId is set, but no text names the place');
      return;
    }
    if (screenText.trim() === '') report('screenText is empty. Use null for no text');
    if (screenText.length > quickClip.maxTextLength) report(`screenText is longer than ${quickClip.maxTextLength} characters`);
    if (style && screenText.trim().split(/\s+/).length > styled.maxWords) report(`screenText has more than ${styled.maxWords} words`);
    if (!hasOurLetters(screenText)) report('screenText has a character our font lacks, such as an emoji or an arrow');
    if (screenText.includes('!')) report('screenText has an exclamation mark');
    if (place && !screenText.includes(place.name)) report(`screenText does not name "${place.name}" exactly as listed`);

    // Once a sight is confirmed, its city is too. Without one, the city is a place like any other.
    const rest = place ? screenText.replaceAll(place.name, 'it').replaceAll(city, 'it') : screenText;
    if (/\p{N}/u.test(rest)) report('screenText has a number in it, which reads as a fact');
    const claim = CLAIMS.exec(rest)?.[0];
    if (claim) report(`"${claim}" in screenText reads as a fact`);
    // One word, such as a park called "Park" or a city called "Nice", can also be an ordinary word.
    const others = [...places.map(({ name }) => name), city].filter((name) => normalizeName(name).includes(' '));
    const named = [...others.filter((name) => includesName(rest, name)), ...capitalized(rest)];
    if (new RegExp(`(^|[^\\p{L}])${RegExp.escape(city)}([^\\p{L}]|$)`, 'u').test(rest)) named.push(city);
    if (named.length > 0) report(`screenText names a place without its placeId: ${[...new Set(named)].join(', ')}`);
  });
  return problems;
}

function includesName(text: string, name: string): boolean {
  return ` ${normalizeName(text)} `.includes(` ${normalizeName(name)} `);
}

/**
 * Words that look like names. Our text is in sentence case, so a capital anywhere but at the start
 * of a sentence is a name, and so is one inside a word. This catches places that are not on our list.
 */
function capitalized(text: string): string[] {
  let atStart = true;
  const names: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const letters = word.replace(/[^\p{L}'’]/gu, '');
    const isPronoun = /^I(['’]|$)/.test(letters);
    if (!isPronoun && !DATES.test(letters) && (/.\p{Lu}/u.test(letters) || (!atStart && /^\p{Lu}/u.test(letters)))) names.push(letters);
    atStart = /[.?…:]$/.test(word);
  }
  return names;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function issuesOf(error: z.ZodError): string[] {
  return error.issues.map((issue) => `${issue.path.join('.') || 'answer'}: ${issue.message}`);
}
