/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
// Draws the page and passes on what the reviewer does. What it decides is in rules.ts. Saved text only ever goes
// in as text, never as HTML.

import type { ReviewQueue, QueueClip } from '../../../supabase/functions/_shared/review-clip.ts';
import type { LiveClip } from '../backend.ts';
import {
  addClips, approval, clock, type Draft, firstHole, isGone, isOld, isReason, isShort, isWatched, joinParts, lengthOf, lookFirst,
  MAX_CAPTION, MAX_REASON, neverBecause, newDraft, nightlifeLeft, nightlifeWords, plainWords, type Part, reasonsFor, safeLink,
  stillMissing, wordsOf,
} from './rules.ts';

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const video = get<HTMLVideoElement>('video');
const dialog = get<HTMLDialogElement>('dialog');

/** Load more when this few are left after the one on screen. */
const AHEAD = 5;

let tab: 'queue' | 'live' = 'queue';
let clips: QueueClip[] = [];
let count = 0;
let at = 0;
let live: LiveClip[] = [];
let hasMoreLive = false;
let isBusy = false;
const drafts = new Map<string, Draft>();
const loadedAt = new Map<string, number>();
let secondsLeft = 3600;

/** What the player holds. `renewed` stops it from asking for new links forever when a video just won't play. */
let playing: { id: string; draft: Draft; before: Part[]; loadedAt: number; renewed: boolean; hasFailed: boolean } | null = null;
/** Goes up when another clip or tab is opened, so an answer that comes too late is dropped. */
let turn = 0;

// ---------- Asking our server ----------

class Refused extends Error {}

async function ask<T = object>(path: string, body: object = {}): Promise<T> {
  const answer = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!answer) throw new Refused('no server');
  const read = (await answer.json().catch(() => ({}))) as T & { error?: string };
  if (answer.ok) return read;
  const error = read.error ?? 'failed';
  if (error === 'signed out' || error === 'not a reviewer') showSignIn();
  throw new Refused(error);
}

const codeOf = (error: unknown): string => (error instanceof Refused ? error.message : 'failed');
const say = (words: string) => (get('note').textContent = words);

/** Runs one thing at a time, and says what went wrong. */
async function run(work: () => Promise<void>): Promise<void> {
  if (isBusy) return;
  isBusy = true;
  update();
  try {
    await work();
  } catch (error) {
    if (!(error instanceof Refused)) console.error(error);
    say(plainWords(codeOf(error)));
  } finally {
    isBusy = false;
    update();
  }
}

// ---------- Making elements ----------

type Child = Node | string | null | false;
function make<K extends keyof HTMLElementTagNameMap>(tag: K, set: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), set);
  element.append(...children.filter((child): child is Node | string => child !== null && child !== false));
  return element;
}
const list = (items: Child[]) => make('ul', {}, ...items.map((item) => make('li', {}, item)));
const button = (text: string, onclick: () => void, set: Partial<HTMLButtonElement> = {}) => make('button', { type: 'button', textContent: text, onclick, ...set });

// ---------- Signing in ----------

function showSignIn(): void {
  turn += 1;
  stopVideo();
  clips = [];
  live = [];
  drafts.clear();
  if (dialog.open) dialog.close();
  get('main').hidden = true;
  get('tabs').hidden = true;
  get('code-form').hidden = true;
  get<HTMLInputElement>('code').value = '';
  get('sign-in').hidden = false;
}

get<HTMLFormElement>('email-form').onsubmit = (event) => {
  event.preventDefault();
  void run(async () => {
    await ask('code', { email: get<HTMLInputElement>('email').value });
    get('code-form').hidden = false;
    get('code').focus();
    say('Look in your email for the code.');
  });
};
get<HTMLFormElement>('code-form').onsubmit = (event) => {
  event.preventDefault();
  void run(async () => {
    await ask('sign-in', { email: get<HTMLInputElement>('email').value, code: get<HTMLInputElement>('code').value });
    await showQueue();
  });
};

// ---------- The video ----------

function stopVideo(): void {
  keepWatched();
  playing = null;
  video.pause();
  video.removeAttribute('src');
  video.removeAttribute('poster');
  video.load();
  get('video-note').textContent = '';
}

function keepWatched(): void {
  if (!playing) return;
  const parts = Array.from({ length: video.played.length }, (_, i): Part => [video.played.start(i), video.played.end(i)]);
  playing.draft.watched = joinParts(playing.before, parts);
  if (video.currentTime > 0) playing.draft.position = video.currentTime;
}

/** Null links show an empty player. The same clip again carries on where it was. */
function playVideo(id: string, draft: Draft, links: { video: string; picture: string } | null, linksFrom: number, isRenewed = false): void {
  stopVideo();
  if (!links) {
    get('video-note').textContent = 'This clip has no video.';
    return;
  }
  playing = { id, draft, before: draft.watched, loadedAt: linksFrom, renewed: isRenewed, hasFailed: false };
  if (video.canPlayType('application/vnd.apple.mpegurl') === '') {
    playing.hasFailed = true;
    get('video-note').textContent = 'Open this in Safari. This browser can’t play our videos.';
    return;
  }
  video.poster = links.picture;
  video.src = links.video;
}

video.onloadedmetadata = () => {
  if (playing && playing.draft.position > 0 && playing.draft.position < video.duration - 1) video.currentTime = playing.draft.position;
  // Only now is the length known, and with it whether an earlier look was a whole one.
  update();
};
video.ontimeupdate = video.onended = () => {
  keepWatched();
  update();
};
video.onplay = () => {
  if (playing && isOld(playing.loadedAt, secondsLeft, Date.now())) void renewLinks(true);
};
video.onerror = () => {
  if (!playing || !video.hasAttribute('src')) return;
  if (!playing.renewed) return void renewLinks(!video.paused);
  playing.hasFailed = true;
  get('video-note').textContent = 'This video won’t load. You can reject the clip, but not approve it.';
  update();
};

/** Links end after an hour. Everything the reviewer filled in stays, and the video goes on where it was. */
async function renewLinks(goOn: boolean): Promise<void> {
  if (!playing) return;
  const { id, draft } = playing;
  const mine = turn;
  playing.renewed = true;
  get('video-note').textContent = 'Getting the video again…';
  try {
    let links: { video: string; picture: string } | null;
    if (tab === 'live') links = await getLiveLinks(id);
    else {
      const fresh = await readQueue((found) => found.some((clip) => clip.id === id));
      // Decided or left meanwhile, so what was read may still have a clip that is gone.
      if (mine !== turn) return;
      const clip = fresh.find((one) => one.id === id);
      if (!clip) throw new Refused('not in review');
      clips = addClips(clips, fresh);
      links = clip.links;
    }
    if (mine !== turn) return;
    playVideo(id, draft, links, Date.now(), true);
    if (goOn) await video.play().catch(() => {});
  } catch (error) {
    if (mine !== turn) return;
    if (playing) playing.hasFailed = true;
    get('video-note').textContent = plainWords(codeOf(error));
  }
  update();
}

async function getLiveLinks(clipId: string) {
  const links = await ask<{ video: string; picture: string; secondsLeft: number }>('play', { clipId });
  secondsLeft = links.secondsLeft;
  return links;
}

// ---------- Waiting ----------

const draftOf = (clip: QueueClip): Draft => {
  if (!drafts.has(clip.id)) drafts.set(clip.id, newDraft(clip));
  return drafts.get(clip.id)!;
};

async function readPage(skip: number): Promise<QueueClip[]> {
  const page = await ask<ReviewQueue>('review', { action: 'list', skip });
  count = page.count;
  secondsLeft = page.secondsLeft;
  for (const { id } of page.clips) loadedAt.set(id, Date.now());
  return page.clips;
}

/** From the start, until there is enough or nothing is left. */
async function readQueue(isEnough: (found: QueueClip[]) => boolean): Promise<QueueClip[]> {
  let found: QueueClip[] = [];
  for (let skip = 0; ; ) {
    const page = await readPage(skip);
    found = addClips(found, page);
    skip += page.length;
    if (page.length === 0 || skip >= count || isEnough(found)) return found;
  }
}

async function showQueue(): Promise<void> {
  tab = 'queue';
  turn += 1;
  stopVideo();
  get('sign-in').hidden = true;
  get('main').hidden = false;
  get('tabs').hidden = false;
  get('right').replaceChildren('Loading…');
  clips = await readQueue(() => true);
  at = 0;
  say('');
  showClip();
}

function showClip(): void {
  turn += 1;
  stopVideo();
  drawQueue();
  const clip = clips[at];
  if (!clip) return;
  const draft = draftOf(clip);
  playVideo(clip.id, draft, clip.links, loadedAt.get(clip.id) ?? 0);
  if (clip.links && isOld(loadedAt.get(clip.id) ?? 0, secondsLeft, Date.now())) void renewLinks(false);
  update();
}

async function go(to: number): Promise<void> {
  if (to >= clips.length) {
    // Others may have decided some meanwhile, so the end of the list is where to look at the queue again.
    const known = clips.length;
    clips = await readQueue((found) => found.length >= known);
    to = 0;
  } else if (clips.length < count && to >= clips.length - AHEAD) {
    clips = addClips(clips, await readPage(clips.length));
  }
  at = Math.max(0, to);
  showClip();
}

/** Takes a decided clip out, and shows the one after it. */
async function dropClip(id: string, words: string): Promise<void> {
  clips = clips.filter((clip) => clip.id !== id);
  drafts.delete(id);
  count = Math.max(0, count - 1);
  // Before loading more, so this never shows the clip again if that fails.
  if (at < clips.length) showClip();
  else {
    stopVideo();
    get('right').replaceChildren('Loading…');
  }
  say(words);
  try {
    await go(at);
  } catch (error) {
    // The decision itself went through, so that has to stay on the page.
    if (!(error instanceof Refused) || !get('sign-in').hidden) throw error;
    if (clips.length === 0) get('right').replaceChildren(button('Look again', () => void run(showQueue)));
    words += ` The next clips could not be loaded: ${plainWords(codeOf(error))}`;
  }
  say(words);
}

function drawQueue(): void {
  const right = get('right');
  const clip = clips[at];
  if (!clip) {
    right.replaceChildren(make('h2', { textContent: 'Nothing is waiting for review.' }), button('Look again', () => void run(showQueue)));
    return;
  }
  const draft = draftOf(clip);
  const never = neverBecause(clip);

  const caption = make('textarea', { id: 'caption', rows: 3, value: draft.caption });
  caption.oninput = () => {
    draft.caption = caption.value;
    update();
  };
  const nightlife = (value: boolean, text: string) => {
    const input = make('input', { type: 'radio', name: 'nightlife', checked: draft.showsNightlife === value });
    input.onchange = () => {
      draft.showsNightlife = value;
      update();
    };
    return make('label', {}, input, ` ${text}`);
  };
  const places = clip.places.map(({ id, name, kind, isClosed, atSecond }) => {
    const words = `${clock(atSecond)} · ${name} · ${kind}${isClosed ? ' · CLOSED' : ''}`;
    if (!isShort(clip)) return words;
    const input = make('input', { type: 'checkbox', checked: draft.removed.includes(id) });
    input.onchange = () => {
      draft.removed = input.checked ? [...draft.removed, id] : draft.removed.filter((one) => one !== id);
      update();
    };
    return make('span', {}, `${words} `, make('label', {}, input, ' Take off'));
  });

  right.replaceChildren(make('div', {},
    make('div', { className: 'row' },
      make('h2', { textContent: `${count} waiting · ${at + 1} of ${count}` }),
      button('Back', () => void run(() => go(at - 1)), { id: 'back' }),
      button('Skip for now', () => void run(() => go(at + 1)), { id: 'skip' })),
    never && make('p', { className: 'warning', textContent: never }),
    make('p', {}, isShort(clip) ? 'Strae short' : `Uploaded by @${clip.uploader ?? 'unknown'}${clip.source === 'creator-upload' ? ', a creator' : ''}`,
      ` · ${clip.city ? `${clip.city.name}, ${clip.city.country}` : 'no city'} · ${clip.seconds === null ? 'no length' : clock(clip.seconds)}`,
      ` · added ${new Date(clip.addedAt).toLocaleString()}`),
    make('p', { textContent: `License: ${clip.licenseVersion ?? 'none'}` }),
    !isShort(clip) && make('p', { textContent: `Caption: ${clip.caption || 'none'}` }),
    make('h3', { textContent: 'Places' }),
    places.length > 0 ? list(places) : 'It names no places.',
    clip.short && drawShort(clip.short),
    clip.tags && make('h3', { textContent: 'Tags' }),
    clip.tags && list(Object.entries(clip.tags).map(([name, value]) => `${name}: ${typeof value === 'string' ? value : JSON.stringify(value)}`)),
    make('div', { className: 'answers' },
      isShort(clip) && make('label', {}, 'Caption ', caption),
      isShort(clip) && clip.caption !== '' && make('p', { textContent: 'Claude drafted this caption. Check it against the video, and change it if you like.' }),
      isShort(clip) && make('span', { id: 'caption-count' }),
      make('div', { className: 'row' }, 'Does it show nightlife?', nightlife(true, 'Yes'), nightlife(false, 'No')),
      make('p', { id: 'nightlife-note', className: 'warning' }),
      make('div', { id: 'missing' }),
      make('div', { className: 'row' },
        button('Approve', () => void run(approve), { id: 'approve' }),
        button('Reject…', () => openDialog('reject', clip), { id: 'reject', className: 'danger' }))),
  ));
}

function drawShort(short: NonNullable<QueueClip['short']>): Node {
  const words = wordsOf(short);
  const footage = lookFirst(short.footage).map(({ author, url, checkByEye }) => {
    const href = safeLink(url);
    return make('span', {},
      checkByEye && make('b', { textContent: 'Check by eye: ' }),
      href ? make('a', { href, target: '_blank', rel: 'noopener noreferrer', textContent: author }) : `${author} (${url})`);
  });
  return make('div', {},
    make('h3', { textContent: 'Words on screen' }),
    typeof words === 'string' ? make('p', { textContent: words }) : list(words),
    make('h3', { textContent: 'Footage' }),
    make('p', { textContent: 'Open each one on Pixabay and look for its AI label. If it has one, reject the short.' }),
    list(footage),
    make('p', { textContent: `Music: ${short.music ?? 'none'}` }));
}

/** Everything that changes while the reviewer types, ticks and watches. */
function update(): void {
  for (const id of ['send-code', 'use-code', 'queue-tab', 'live-tab']) get<HTMLButtonElement>(id).disabled = isBusy;
  get('queue-tab').setAttribute('aria-pressed', String(tab === 'queue'));
  get('live-tab').setAttribute('aria-pressed', String(tab === 'live'));
  const clip = clips[at];
  if (tab !== 'queue' || !clip || !document.getElementById('approve')) return;

  const draft = draftOf(clip);
  const seconds = playing?.id === clip.id && !playing.hasFailed ? video.duration : NaN;
  const missing = stillMissing(clip, draft, seconds);
  get('missing').replaceChildren(missing.length > 0 && !neverBecause(clip) ? list(missing) : '');
  get('nightlife-note').textContent = nightlifeLeft(clip, draft) && draft.showsNightlife === null ? nightlifeWords(clip) : '';
  if (isShort(clip)) get('caption-count').textContent = `${lengthOf(draft.caption)} of ${MAX_CAPTION}`;
  get<HTMLButtonElement>('approve').disabled = isBusy || missing.length > 0;
  get<HTMLButtonElement>('reject').disabled = isBusy;
  get<HTMLButtonElement>('skip').disabled = isBusy;
  get<HTMLButtonElement>('back').disabled = isBusy || at === 0;
  if (playing && !playing.hasFailed && seconds > 0) {
    const hasSkipped = video.ended && !isWatched(draft.watched, seconds);
    get('video-note').textContent = hasSkipped ? `You skipped a part. Play it from ${clock(firstHole(draft.watched))}.` : '';
  }
}

async function approve(): Promise<void> {
  const clip = clips[at];
  await decide(clip.id, approval(clip, draftOf(clip)), 'Approved. It is live now.');
}

/** Someone may have decided it first. Then it leaves the list too, with words that say so. */
async function decide(id: string, request: object, done: string): Promise<void> {
  try {
    await ask('review', request);
  } catch (error) {
    if (!isGone(codeOf(error))) throw error;
    done = plainWords(codeOf(error));
  }
  // New links that are still on their way are for a clip that is decided now.
  turn += 1;
  if (tab === 'queue') return dropClip(id, done);
  live = live.filter((clip) => clip.id !== id);
  if (playing?.id === id) stopVideo();
  drawLive();
  say(done);
}

// ---------- Live ----------

async function loadLive(): Promise<void> {
  const page = (await ask<{ clips: LiveClip[] }>('live', { skip: live.length })).clips;
  live = addClips(live, page);
  hasMoreLive = page.length > 0;
}

async function showLive(): Promise<void> {
  tab = 'live';
  turn += 1;
  stopVideo();
  live = [];
  get('right').replaceChildren('Loading…');
  await loadLive();
  say('');
  drawLive();
}

function drawLive(): void {
  get('right').replaceChildren(
    make('h2', { textContent: live.length > 0 ? 'Live clips, newest first' : 'No clip is live.' }),
    ...live.map((clip) =>
      make('div', { className: 'live' },
        make('p', {},
          make('b', { textContent: clip.caption || 'No caption' }),
          ` · ${clip.source === 'strae-short' ? 'Strae short' : `@${clip.uploader?.username ?? 'unknown'}`}`,
          ` · ${clip.city ? `${clip.city.name}, ${clip.city.country}` : 'no city'} · live since ${new Date(clip.published_at).toLocaleString()}`,
          clip.shows_nightlife && ' · nightlife'),
        clip.places.length > 0 && list([...clip.places].sort((a, b) => a.at_second - b.at_second).map(({ at_second, place }) =>
          `${clock(at_second)} · ${place ? `${place.name} · ${place.kind}${place.is_closed ? ' · CLOSED' : ''}` : 'a place you can’t see'}`)),
        make('div', { className: 'row' },
          button('Watch', () => void run(() => watchLive(clip.id))),
          button('Take down…', () => openDialog('take-down', clip), { className: 'danger' })))),
    hasMoreLive ? button('Load more', () => void run(async () => {
      await loadLive();
      drawLive();
    })) : '',
  );
}

async function watchLive(id: string): Promise<void> {
  const mine = ++turn;
  const links = await getLiveLinks(id);
  if (mine !== turn) return;
  playVideo(id, newDraft(), links, Date.now());
  await video.play().catch(() => {});
}

// ---------- Rejecting and taking down ----------

const reason = get<HTMLTextAreaElement>('reason');
const confirmButton = get<HTMLButtonElement>('confirm');
let deciding: { action: 'reject' | 'take-down'; id: string } | null = null;
let isSure = false;

function openDialog(action: 'reject' | 'take-down', clip: Pick<QueueClip, 'id' | 'source'>): void {
  deciding = { action, id: clip.id };
  reason.value = '';
  get('dialog-title').textContent = action === 'reject' ? 'Reject this clip' : 'Take this clip down';
  get('dialog-problem').textContent = '';
  get('reasons').replaceChildren(...reasonsFor(clip.source).map((text) => button(text, () => {
    reason.value = text;
    askAgain();
  })));
  askAgain();
  dialog.showModal();
}

/** A new reason has to be confirmed again. */
function askAgain(): void {
  isSure = false;
  drawDialog();
}

function drawDialog(): void {
  const isReject = deciding?.action === 'reject';
  get('reason-count').textContent = `${lengthOf(reason.value)} of ${MAX_REASON}. Whoever posted the clip can read this.`;
  get('sure').hidden = !isSure;
  get('sure').textContent = isReject ? 'Are you sure? A rejected clip can’t be approved later.' : 'Are you sure? It leaves the app at once and can’t come back.';
  confirmButton.textContent = `${isSure ? 'Yes, ' : ''}${isReject ? 'reject it' : 'take it down'}`;
  confirmButton.disabled = isBusy || !isReason(reason.value);
}

reason.oninput = askAgain;
get('cancel').onclick = () => dialog.close();
confirmButton.onclick = () => {
  if (!isSure) {
    isSure = true;
    drawDialog();
    return;
  }
  const { action, id } = deciding!;
  const text = reason.value.trim();
  dialog.close();
  void run(() => decide(id, { action, clipId: id, reason: text }, action === 'reject' ? 'Rejected.' : 'Taken down.'));
};

// ---------- Starting ----------

get('queue-tab').onclick = () => void run(showQueue);
get('live-tab').onclick = () => void run(showLive);
get('sign-out').onclick = () => void run(async () => {
  await ask('sign-out');
  showSignIn();
  say('You are signed out here. The app on your phone stays signed in.');
});

void run(async () => {
  const { isReal, isSignedIn } = await ask<{ isReal: boolean; isSignedIn: boolean }>('state');
  get('database').textContent = isReal ? 'REAL DATABASE' : 'Private database';
  get('database').classList.toggle('real', isReal);
  if (isSignedIn) await showQueue();
  else showSignIn();
});
