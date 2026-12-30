import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';

import {
  type Clip,
  type ClipChange,
  type Clips,
  type ClipStatus,
  handleMessage,
  maxWaitMs,
  unreadable,
  wrongLength,
} from '../../supabase/functions/_shared/video-webhook.ts';
import assetCreated from './saved/upload-asset-created.json' with { type: 'json' };
import deleted from './saved/video-deleted.json' with { type: 'json' };
import errored from './saved/video-errored.json' with { type: 'json' };
import ready from './saved/video-ready.json' with { type: 'json' };

// Our broken test video failed after it arrived, so Mux sent no message about the upload itself.
// This one is put together from the saved message for an upload that worked.
const uploadErrored = {
  ...assetCreated,
  type: 'video.upload.errored',
  data: { ...assetCreated.data, status: 'errored', asset_id: undefined },
};

type Row = Clip & Omit<ClipChange, 'video_playback_id'>;
/** An uploaded clip whose details have not come yet. */
const row = (status: ClipStatus): Row => ({
  id: 'clip',
  source: 'user-upload',
  status,
  video_playback_id: null,
  confirmed_ownership_at: null,
});
const posted = { confirmed_ownership_at: '2026-12-29T12:00:00.123456+00:00' };
const saved = { video_asset_id: 'sample-asset', video_playback_id: 'sample-playback', duration_seconds: 6.066667 };

/** Stands in for the clips table, holding one clip. */
function table(clip: Row) {
  const fake = {
    clip,
    changes: 0,
    find: async (uploadId: string) => (uploadId === 'sample-upload' ? { ...fake.clip } : null),
    change: async (read: Clip, change: ClipChange) => {
      const same = ['status', 'video_playback_id', 'confirmed_ownership_at'] as const;
      if (same.some((field) => read[field] !== fake.clip[field])) return false;
      fake.clip = { ...fake.clip, ...change };
      fake.changes += 1;
      return true;
    },
  };
  return fake;
}

function send(message: object | string, clips: Clips, { secret = 'secret', waitMs = 1000 } = {}) {
  const text = typeof message === 'string' ? message : JSON.stringify(message);
  const now = new Date();
  const time = Math.floor(now.getTime() / 1000);
  const signed = createHmac('sha256', secret).update(`${time}.${text}`).digest('hex');
  return handleMessage({ text, signature: `t=${time},v1=${signed}` }, 'secret', clips, { now, waitMs });
}

const never: Clips = {
  find: () => assert.fail('the database was asked'),
  change: () => assert.fail('the database was changed'),
};

test('checks the signature before reading the message', async () => {
  assert.equal(await send(ready, never, { secret: 'wrong' }), 401);
  assert.equal(await send('not JSON', never, { secret: 'wrong' }), 401);
  assert.equal(await send('not JSON', never), 400);
});

test('a ready video is saved on its clip, which waits in processing for its details', async () => {
  const clips = table(row('uploading'));
  assert.equal(await send(ready, clips), 200);
  assert.deepEqual(clips.clip, { ...row('processing'), ...saved });
});

test('a clip whose details came first goes to review', async () => {
  const clips = table({ ...row('uploading'), ...posted });
  assert.equal(await send(ready, clips), 200);
  assert.deepEqual(clips.clip, { ...row('in-review'), ...posted, ...saved });
});

test('details that land while the message is being handled are not missed', async () => {
  const clips = table(row('uploading'));
  let reads = 0;
  const find = async (uploadId: string) => {
    const read = await clips.find(uploadId);
    if (reads++ === 0) clips.clip = { ...clips.clip, ...posted };
    return read;
  };
  assert.equal(await send(ready, { ...clips, find }), 200);
  assert.equal(clips.clip.status, 'in-review');
  assert.equal(reads, 2);
});

test('a short always stops at processing, whatever its length', async () => {
  for (const duration of [2, 30, 120]) {
    const clips = table({ ...row('uploading'), source: 'strae-short' });
    assert.equal(await send({ ...ready, data: { ...ready.data, duration } }, clips), 200);
    assert.equal(clips.clip.status, 'processing');
  }
});

test('an upload that is too short or too long is rejected, and keeps its video IDs', async () => {
  for (const [duration, isFine] of [[4.4, false], [4.5, true], [90.5, true], [90.6, false]] as const) {
    for (const details of [{}, posted]) {
      const clips = table({ ...row('uploading'), ...details });
      assert.equal(await send({ ...ready, data: { ...ready.data, duration } }, clips), 200);
      assert.equal(clips.clip.status, !isFine ? 'rejected' : 'confirmed_ownership_at' in details ? 'in-review' : 'processing');
      assert.equal(clips.clip.status_reason, isFine ? undefined : wrongLength);
      assert.equal(clips.clip.video_asset_id, 'sample-asset');
    }
  }
  const removed = table({ ...row('removed'), status_reason: 'The license ended' });
  await send({ ...ready, data: { ...ready.data, duration: 120 } }, removed);
  assert.equal(removed.clip.status, 'removed');
  assert.equal(removed.clip.status_reason, 'The license ended');
});

test('a ready video never moves a clip backwards, or brings one back', async () => {
  for (const status of ['processing', 'in-review', 'team-only', 'rejected', 'removed'] as const) {
    const clips = table(row(status));
    assert.equal(await send(ready, clips), 200);
    assert.deepEqual(clips.clip, { ...row(status), ...saved });
  }
});

test('an error rejects a clip that is still waiting for its video', async () => {
  for (const message of [errored, uploadErrored]) {
    for (const status of ['uploading', 'processing', 'in-review'] as const) {
      const clips = table(row(status));
      assert.equal(await send(message, clips), 200);
      assert.deepEqual(clips.clip, { ...row('rejected'), status_reason: unreadable });
    }
  }
});

test('an error changes nothing once the video is ready, or the clip is settled', async () => {
  for (const clip of [
    { ...row('processing'), ...saved },
    { ...row('in-review'), ...saved },
    { ...row('live'), ...saved },
    { ...row('rejected'), status_reason: 'Not a travel clip' },
    { ...row('removed'), status_reason: 'The license ended' },
  ]) {
    const clips = table(clip);
    assert.equal(await send(errored, clips), 200);
    assert.deepEqual(clips.clip, clip);
    assert.equal(clips.changes, 0);
  }
});

test('the same message twice changes the clip once', async () => {
  for (const message of [ready, errored]) {
    const clips = table(row('uploading'));
    assert.equal(await send(message, clips), 200);
    const after = clips.clip;
    assert.equal(await send(message, clips), 200);
    assert.deepEqual(clips.clip, after);
    assert.equal(clips.changes, 1);
  }
});

test('two messages in the wrong order leave the first result standing', async () => {
  const wasReady = table(row('uploading'));
  await send(ready, wasReady);
  await send(errored, wasReady);
  assert.equal(wasReady.clip.status, 'processing');

  const hadFailed = table(row('uploading'));
  await send(errored, hadFailed);
  await send(ready, hadFailed);
  assert.equal(hadFailed.clip.status, 'rejected');
  assert.equal(hadFailed.clip.status_reason, unreadable);
});

test('a clip removed while its message is being handled stays removed', async () => {
  const clips = table(row('uploading'));
  let reads = 0;
  const find = async (uploadId: string) => {
    const read = await clips.find(uploadId);
    if (reads++ === 0) clips.clip = row('removed');
    return read;
  };
  assert.equal(await send(ready, { ...clips, find }), 200);
  assert.equal(clips.clip.status, 'removed');
  assert.equal(reads, 2);
});

test('a clip deleted while its message is being handled does not come back', async () => {
  let clip: Row | null = row('uploading');
  let changes = 0;
  const clips: Clips = {
    find: async () => clip,
    change: async () => {
      // Its uploader deletes it between the read and the save, so there is no row left to change.
      clip = null;
      changes += 1;
      return false;
    },
  };
  assert.equal(await send(ready, clips), 200);
  assert.equal(clip, null);
  assert.equal(changes, 1);
});

test('a video that is not in our database gets a 200 and changes nothing', async () => {
  const clips = table(row('uploading'));
  const other = { ...ready, data: { ...ready.data, upload_id: 'someone-elses' } };
  const noUpload = { ...ready, data: { ...ready.data, upload_id: undefined } };
  assert.equal(await send(other, clips), 200);
  assert.equal(await send(noUpload, clips), 200);
  assert.equal(clips.changes, 0);
});

test('other messages, and a video that is not private, are left alone', async () => {
  const open = { ...ready, data: { ...ready.data, playback_ids: [{ id: 'open', policy: 'public' }] } };
  for (const message of [assetCreated, deleted, open, null]) {
    assert.equal(await send(message === null ? '{}' : message, never), 200);
  }
});

test('stops waiting before Mux does, after five seconds', () => {
  assert.ok(maxWaitMs <= 4500);
});

test('a database that fails or is too slow gets a 500, so Mux sends the message again', async () => {
  const broken: Clips = { ...never, find: async () => { throw new Error('down'); } };
  const slow: Clips = { ...never, find: () => new Promise(() => {}) };
  const busy: Clips = { ...table(row('uploading')), change: async () => false };
  assert.equal(await send(ready, broken), 500);
  assert.equal(await send(ready, slow, { waitMs: 20 }), 500);
  assert.equal(await send(ready, busy), 500);
});
