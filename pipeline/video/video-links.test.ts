import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keepLinks, spareSeconds, type LinkServer } from '../../src/lib/video/links.ts';

const hour = 60 * 60;
const longestClipSeconds = 90;

/** A server that numbers its links, and a clock that is moved by hand. */
function setUp() {
  const asked: (string | string[])[] = [];
  const clock = { seconds: 0 };
  const server: LinkServer = {
    video: async (clipId) => {
      const n = asked.push(clipId);
      return { video: `video-${n}`, picture: `picture-${n}`, secondsLeft: hour };
    },
    pictures: async (clipIds) => {
      const n = asked.push(clipIds);
      const shown = clipIds.filter((clipId) => clipId !== 'hidden');
      return { pictures: Object.fromEntries(shown.map((clipId) => [clipId, `${clipId}-${n}`])), secondsLeft: hour };
    },
  };
  return { asked, clock, server, links: keepLinks(server, () => clock.seconds * 1000) };
}

test('keeps a link until shortly before it ends', async () => {
  const { links, clock, asked } = setUp();
  assert.equal((await links.video('a')).video, 'video-1');
  clock.seconds = hour - spareSeconds - 1;
  assert.equal((await links.video('a')).video, 'video-1');
  clock.seconds = hour - spareSeconds;
  assert.equal((await links.video('a')).video, 'video-2');
  assert.equal(asked.length, 2);
  assert.ok(spareSeconds > longestClipSeconds);
});

test('counts the time from when it asked, not from when the answer came', async () => {
  const { server, clock } = setUp();
  const slow = keepLinks(
    {
      ...server,
      video: async (clipId) => {
        clock.seconds += 60;
        return server.video(clipId);
      },
    },
    () => clock.seconds * 1000,
  );
  await slow.video('a');
  clock.seconds = hour - spareSeconds;
  assert.equal((await slow.video('a')).video, 'video-2');
});

test('"Try again" gets a fresh link, and that one is kept', async () => {
  const { links } = setUp();
  await links.video('a');
  assert.equal((await links.video('a', { isFresh: true })).video, 'video-2');
  assert.equal((await links.video('a')).video, 'video-2');
});

test('two asking at once share one request', async () => {
  const { links, asked } = setUp();
  const [one, two] = await Promise.all([links.video('a'), links.video('a')]);
  assert.equal(one, two);
  assert.deepEqual(asked, ['a']);
});

test('a request that failed is not kept', async () => {
  const { server } = setUp();
  let isDown = true;
  const links = keepLinks({ ...server, video: (clipId) => (isDown ? Promise.reject(new Error('down')) : server.video(clipId)) });
  await assert.rejects(links.video('a'), /down/);
  isDown = false;
  assert.equal((await links.video('a')).video, 'video-1');
});

test('a list asks once, and only for the pictures it does not have', async () => {
  const { links, asked, clock } = setUp();
  assert.deepEqual(await links.pictures(['a', 'b', 'a', 'hidden']), { a: 'a-1', b: 'b-1' });
  assert.deepEqual(await links.pictures(['a', 'c']), { a: 'a-1', c: 'c-2' });
  assert.deepEqual(await links.pictures(['a', 'b', 'c']), { a: 'a-1', b: 'b-1', c: 'c-2' });
  assert.deepEqual(asked, [['a', 'b', 'hidden'], ['c']]);
  clock.seconds = hour;
  assert.deepEqual(await links.pictures(['a']), { a: 'a-3' });
});

test('signing out forgets every link', async () => {
  const { links, asked } = setUp();
  await links.video('a');
  await links.pictures(['a']);
  links.forget();
  await links.video('a');
  await links.pictures(['a']);
  assert.equal(asked.length, 4);
});

test('an answer that comes after signing out is thrown away', async () => {
  const { links } = setUp();
  const video = links.video('a');
  const pictures = links.pictures(['a']);
  links.forget();
  const next = links.video('a');
  await assert.rejects(video);
  await assert.rejects(pictures);
  assert.equal((await next).video, 'video-3');
  assert.equal((await links.video('a')).video, 'video-3');
});
