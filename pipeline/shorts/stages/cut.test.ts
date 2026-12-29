import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { endCardSeconds, footage, quickClip, shotSeconds, video } from '../config.ts';
import { ClipUnavailable } from '../lib/errors.ts';
import { CROP, runFfmpeg, runFfprobe, videoFacts, type RunFfmpeg, type RunFfprobe } from '../lib/ffmpeg.ts';
import { readJson, saveJson } from '../lib/files.ts';
import { runShort } from '../run.ts';
import { cutArgs, cutStage, planOf, problemWith, type CutResult } from './cut.ts';

const ID = 'tower-20261228';
const GOOD = { width: 1080, height: 1920, fps: 30, frames: 105, hasSound: false };

/** What FFprobe prints for a shot that was cut right, unless changed. */
const probed = (change: object = {}, extra: object[] = []) =>
  JSON.stringify({
    streams: [{ codec_type: 'video', width: 1080, height: 1920, avg_frame_rate: '30/1', nb_read_frames: '105', ...change }, ...extra],
  });

/** A short whose footage is checked. By default FFmpeg and FFprobe are stand-ins. */
function setUp({
  lengths = [3.5, 3.5, 3.5],
  runFfmpeg = (async (args) => writeFileSync(args.at(-1)!, 'a video')) as RunFfmpeg,
  runFfprobe = (async () => probed()) as RunFfprobe,
} = {}) {
  const workFolder = mkdtempSync(join(tmpdir(), 'shorts-'));
  const folder = join(workFolder, ID);
  mkdirSync(join(folder, 'raw'), { recursive: true });
  saveJson(join(folder, 'request.json'), { id: ID, format: 'quick', topic: 'Tower', city: 'New York', areaId: null });
  saveJson(join(folder, 'footage-check.json'), {
    shots: lengths.map((seconds, i) => ({ seconds, file: join('raw', `${i + 1}.mp4`) })),
    checks: [],
  });
  const calls: string[][] = [];
  const setup = {
    workFolder,
    placesFolder: '',
    env: { SHORTS_MAX_USD_PER_SHORT: '0.50' },
    log: () => {},
    now: new Date(),
    fetch: (() => assert.fail('The cut needs no internet')) as typeof fetch,
    runFfmpeg: (async (args) => {
      calls.push(args);
      await runFfmpeg(args);
    }) as RunFfmpeg,
    runFfprobe,
  };
  return {
    folder, calls,
    run: () => runShort(['--resume', ID], setup, [cutStage]),
    result: () => readJson<CutResult>(join(folder, 'cut.json')),
  };
}

test('every number of shots gives a video of 8 to 15 seconds, end card included', () => {
  for (let shots = 1; shots <= quickClip.maxShots; shots += 1) {
    const { frames, endCardFrames, totalSeconds } = planOf(Array(shots).fill(shotSeconds[shots]));
    assert.equal(frames.length, shots);
    assert.ok(totalSeconds >= 8 && totalSeconds <= 15, `${shots} shots last ${totalSeconds} s`);
    assert.ok(Math.abs(totalSeconds - (shots * shotSeconds[shots] + endCardSeconds)) < 0.001);
    assert.equal(endCardFrames, 60);
  }
});

test('a video that would be too short or too long is refused before anything is cut', async () => {
  for (const [lengths, message] of [[[5.9], /would last 7.9 s/], [[4.4, 4.4, 4.4], /would last 15.2 s/]] as const) {
    const { run, calls } = setUp({ lengths: [...lengths] });
    await assert.rejects(run(), message);
    assert.equal(calls.length, 0);
  }
  assert.equal(planOf([6]).totalSeconds, 8);
  assert.equal(planOf([13]).totalSeconds, 15);
});

test('the cut takes the part and the crop that the footage check looked at', () => {
  const args = cutArgs('raw/1.mp4', 105, 'out.mp4');
  assert.equal(args[args.indexOf('-ss') + 1], String(footage.startSeconds));
  assert.ok(args.indexOf('-ss') < args.indexOf('-i'));
  assert.ok(args[args.indexOf('-vf') + 1].startsWith(`${CROP},`));
  assert.equal(args[args.indexOf('-frames:v') + 1], '105');
  assert.ok(args.includes('-an'));
});

test('each shot is cut from its own clip, and the result says where', async () => {
  const { run, calls, result, folder } = setUp();
  await run();
  assert.deepEqual(calls.map((args) => args[args.indexOf('-i') + 1]), ['1', '2', '3'].map((name) => join(folder, 'raw', `${name}.mp4`)));
  assert.deepEqual(result(), {
    shots: ['1', '2', '3'].map((name) => ({ file: join('build', `seg-0${name}.mp4`), frames: 105 })),
    endCardFrames: 60,
    totalSeconds: 12.5,
  });
  assert.deepEqual(readdirSync(join(folder, 'build')), ['seg-01.mp4', 'seg-02.mp4', 'seg-03.mp4']);
});

test('each thing that can be wrong with a cut is found', () => {
  assert.equal(problemWith(GOOD, 105), null);
  assert.match(problemWith({ ...GOOD, width: 1920 }, 105)!, /1920 × 1920/);
  assert.match(problemWith({ ...GOOD, height: 1080 }, 105)!, /1080 × 1080/);
  assert.match(problemWith({ ...GOOD, fps: 29.97 }, 105)!, /29.97 frames a second/);
  assert.match(problemWith({ ...GOOD, frames: 104 }, 105)!, /104 frames instead of 105/);
  assert.match(problemWith({ ...GOOD, hasSound: true }, 105)!, /sound/);
});

test('a clip that runs out too early stops the short, and so does one FFmpeg cannot read', async () => {
  const short = setUp({ runFfprobe: async () => probed({ nb_read_frames: '80' }) });
  await assert.rejects(short.run(), /Shot 1 was not cut right: it has 80 frames instead of 105/);
  assert.equal(existsSync(join(short.folder, 'build', 'seg-01.mp4')), false);
  assert.equal(existsSync(join(short.folder, 'cut.json')), false);

  const broken = setUp({ runFfmpeg: () => Promise.reject(new ClipUnavailable('FFmpeg could not read this video')) });
  await assert.rejects(broken.run(), /could not read/);
  assert.equal(existsSync(join(broken.folder, 'cut.json')), false);
});

test("FFprobe's answer is read right", async () => {
  assert.deepEqual(await videoFacts(async () => probed(), 'a.mp4'), GOOD);
  assert.equal((await videoFacts(async () => probed({}, [{ codec_type: 'audio' }]), 'a.mp4')).hasSound, true);
  assert.equal((await videoFacts(async () => probed({ avg_frame_rate: '24000/1001' }), 'a.mp4')).fps.toFixed(3), '23.976');
});

const hasFfmpeg = ['ffmpeg', 'ffprobe'].every((tool) => spawnSync(tool, ['-version']).status === 0);
test('real cuts are right for wide, tall, slow and fast clips, and lose their sound', { skip: hasFfmpeg ? false : 'FFmpeg is not installed here' }, async () => {
  const { run, result, folder } = setUp({ runFfmpeg, runFfprobe });
  for (const [index, source] of ['640x360:rate=50', '360x640:rate=24000/1001', '640x480:rate=60'].entries()) {
    const picture = ['-f', 'lavfi', '-i', `testsrc=size=${source}:duration=5`];
    const sound = ['-f', 'lavfi', '-i', 'sine=duration=5'];
    await runFfmpeg([...picture, ...sound, '-pix_fmt', 'yuv420p', join(folder, 'raw', `${index + 1}.mp4`)]);
  }
  await run();
  for (const { file, frames } of result().shots) {
    assert.deepEqual(await videoFacts(runFfprobe, join(folder, file)), { ...GOOD, frames, fps: video.fps });
  }
});
