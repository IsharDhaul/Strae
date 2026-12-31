import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { endCardSeconds, footage, quickClip, shotSeconds, styles, video } from '../config.ts';
import { ClipUnavailable } from '../lib/errors.ts';
import { CROP, runFfmpeg, runFfprobe, videoFacts, type RunFfmpeg, type RunFfprobe } from '../lib/ffmpeg.ts';
import { readJson, saveJson } from '../lib/files.ts';
import { readTracks } from '../lib/music.ts';
import { STYLES } from '../lib/styles.ts';
import { runShort } from '../run.ts';
import { cutArgs, cutStage, framesOf, planOf, problemWith, type CutResult } from './cut.ts';

const ID = 'tower-20261228';
const GOOD = { width: 1080, height: 1920, fps: 30, frames: 105, startsAt: 0, isHdr: false, hasSound: false };

/** What FFprobe prints for a shot that was cut right, unless changed. */
const probed = (change: object = {}, extra: object[] = []) =>
  JSON.stringify({
    streams: [{ codec_type: 'video', width: 1080, height: 1920, avg_frame_rate: '30/1', nb_read_frames: '105', ...change }, ...extra],
  });

/** A short whose footage is checked. By default FFmpeg and FFprobe are stand-ins. */
function setUp({
  lengths = [3.5, 3.5, 3.5],
  runFfmpeg = (async (args) => {
    writeFileSync(args.at(-1)!, 'a video');
    return '';
  }) as RunFfmpeg,
  runFfprobe = (async () => probed()) as RunFfprobe,
} = {}) {
  const workFolder = mkdtempSync(join(tmpdir(), 'shorts-'));
  const folder = join(workFolder, ID);
  mkdirSync(join(folder, 'raw'), { recursive: true });
  saveJson(join(folder, 'request.json'), { id: ID, format: 'quick', topic: 'Tower', city: 'New York', areaId: null });
  // From before styles.
  saveJson(join(folder, 'script.json'), {});
  saveJson(join(folder, 'footage-check.json'), {
    shots: lengths.map((seconds, i) => ({ seconds, clip: { source: 'pixabay', credit: { id: String(i + 1) } }, file: join('raw', `${i + 1}.mp4`) })),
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
      return runFfmpeg(args);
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
    shots: ['1', '2', '3'].map((name) => ({ clip: `pixabay-${name}`, file: join('build', `seg-0${name}.mp4`), frames: 105 })),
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
  assert.match(problemWith({ ...GOOD, startsAt: 0.033 }, 105)!, /starts 0.033 s late/);
  assert.match(problemWith({ ...GOOD, isHdr: true }, 105)!, /HDR/);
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
  const phone = await videoFacts(async () => probed({ color_transfer: 'arib-std-b67', start_time: '0.033333' }), 'a.mp4');
  assert.equal(phone.isHdr, true);
  assert.equal(phone.startsAt, 0.033333);
});

const hasFfmpeg = ['ffmpeg', 'ffprobe'].every((tool) => spawnSync(tool, ['-version']).status === 0);
const skip = hasFfmpeg ? false : 'FFmpeg is not installed here';
test('real cuts are right for wide, tall, slow, fast and uneven clips, and lose their sound', { skip }, async () => {
  // Three at a time, because a short has at most three shots.
  const groups = [
    ['testsrc=size=640x360:rate=50', 'testsrc=size=360x640:rate=24000/1001', 'testsrc=size=640x480:rate=60'],
    // The last has no frames from 0.4 to 1 second, which is where the cut starts.
    ['testsrc=size=640x360:rate=25', 'testsrc=size=640x360:rate=15', "testsrc=size=640x360:rate=30,select='lt(t,0.4)+gt(t,1)'"],
  ];
  await Promise.all(
    groups.map(async (sources) => {
      const { run, result, folder } = setUp({ runFfmpeg, runFfprobe });
      for (const [index, source] of sources.entries()) {
        const inputs = ['-f', 'lavfi', '-t', '5', '-i', source, '-f', 'lavfi', '-i', 'sine=duration=5'];
        await runFfmpeg([...inputs, '-fps_mode', 'vfr', '-pix_fmt', 'yuv420p', join(folder, 'raw', `${index + 1}.mp4`)]);
      }
      await run();
      for (const { file, frames } of result().shots) {
        assert.deepEqual(await videoFacts(runFfprobe, join(folder, file)), { ...GOOD, frames, fps: video.fps });
      }
    }),
  );
});

test('pixels that are not square keep their shape', { skip }, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'pixels-'));
  const [clip, out, middle] = ['clip.mp4', 'out.mp4', 'middle.gray'].map((name) => join(folder, name));
  // Shown twice as wide as stored: a white box over the middle half of a square picture.
  const box = 'color=black:size=180x360:rate=30,drawbox=x=45:y=90:w=90:h=180:color=white:t=fill,setsar=2';
  await runFfmpeg(['-f', 'lavfi', '-t', '1', '-i', box, '-pix_fmt', 'yuv420p', clip]);
  await runFfmpeg(cutArgs(clip, 2, out));
  await runFfmpeg(['-i', out, '-frames:v', '1', '-vf', 'scale=108:192,format=gray', '-f', 'rawvideo', middle]);
  const pixels = readFileSync(middle);
  const isWhite = (x: number, y: number) => pixels[y * 108 + x] > 128;
  const across = Array.from({ length: 108 }, (_, x) => isWhite(x, 96)).filter(Boolean).length;
  const down = Array.from({ length: 192 }, (_, y) => isWhite(54, y)).filter(Boolean).length;
  assert.ok(Math.abs(across - 96) <= 2 && Math.abs(down - 96) <= 2, `the box is ${across} by ${down}, not square`);
});

test('moments become whole frames that add up, and a wrong length is refused', () => {
  const { frames, totalSeconds } = framesOf({ cuts: [1.017, 2.051, 5.5] }, 9.02);
  assert.deepEqual([frames, totalSeconds], [[31, 31, 103, 106], 271 / 30]);
  assert.throws(() => framesOf({ cuts: [] }, 7.9), /would last 7.9/);
  assert.throws(() => framesOf({ cuts: [] }, 15.1), /would last 15.1/);
});

test('each style is cut from the checked parts, with its words, and follows the track of its mood', { skip }, async () => {
  for (const style of STYLES) {
    const count = styles[style].shots.min;
    const [work, music] = ['work-', 'music-'].map((name) => mkdtempSync(join(tmpdir(), name)));
    const folder = join(work, ID);
    mkdirSync(join(folder, 'raw'), { recursive: true });
    const track = readTracks().find(({ mood }) => mood === 'epic')!;
    // Clicks twice a second, that get much louder after 12 seconds.
    const sound = "aevalsrc='if(lt(t,12),0.05,0.5)*if(lt(mod(t,0.5),0.05),sin(2*PI*900*t),0.2*sin(2*PI*200*t))':d=40";
    await runFfmpeg(['-f', 'lavfi', '-i', sound, '-c:a', 'pcm_s16le', '-f', 'wav', join(music, track.file)]);
    saveJson(join(folder, 'request.json'), { id: ID, format: 'quick', topic: 'Tower', city: 'New York', areaId: null });
    saveJson(join(folder, 'script.json'), { style, notCity: style === 'switch' ? 'Tokyo' : null, hook: 'Views, ranked', mood: 'epic' });
    const lines = Array.from({ length: count }, (_, i) => (style === 'switch' ? null : `Line ${i + 1}`));
    saveJson(join(folder, 'footage-check.json'), {
      shots: lines.map((screenText, i) => ({ seconds: styles[style].seconds, screenText, clip: { source: 'pixabay', credit: { id: String(i) } }, file: join('raw', `${i}.mp4`) })),
      checks: [],
      cityLabel: { text: 'New York', reason: '', proofs: [] },
    });
    const cuts: string[][] = [];
    const setup = {
      workFolder: work, musicFolder: music, placesFolder: '', env: { SHORTS_MAX_USD_PER_SHORT: '0.50' }, log: () => {}, now: new Date(),
      fetch: (() => assert.fail('The cut needs no internet')) as typeof fetch,
      runFfmpeg: (async (args) => {
        if (args.some((arg) => arg.includes('listen'))) return runFfmpeg(args);
        cuts.push(args);
        writeFileSync(args.at(-1)!, 'a video');
        return '';
      }) as RunFfmpeg,
      runFfprobe: (async () => probed({ nb_read_frames: cuts.at(-1)![cuts.at(-1)!.indexOf('-frames:v') + 1] })) as RunFfprobe,
    };
    await runShort(['--resume', ID], setup, [cutStage]);

    const result = readJson<CutResult>(join(folder, 'cut.json'));
    assert.equal(result.endCardFrames, 0);
    assert.equal(result.music?.file, track.file);
    assert.equal(result.shots.reduce((sum, { frames }) => sum + frames, 0), Math.round(result.totalSeconds * video.fps));
    assert.ok(result.totalSeconds >= video.minSeconds && result.totalSeconds <= video.maxSeconds, style);
    cuts.forEach((args, i) => {
      const start = Number(args[args.indexOf('-ss') + 1]);
      const end = start + result.shots[i].frames / video.fps;
      assert.ok(start >= footage.startSeconds && end <= footage.startSeconds + styles[style].seconds + 0.001, `${style} shows a part of picture ${i + 1} that was not checked`);
      assert.equal(result.shots[i].clip, `pixabay-${result.shots[i].of}`);
    });
    if (style === 'ranking' || style === 'pick') {
      // The first and the last clip go on without a jump while the words change.
      const startOf = (args: string[]) => Number(args[args.indexOf('-ss') + 1]);
      for (const i of [1, cuts.length - 1]) assert.ok(Math.abs(startOf(cuts[i - 1]) + result.shots[i - 1].frames / video.fps - startOf(cuts[i])) < 0.002, `${style} jumps at picture ${i + 1}`);
    }
    const drop = { switch: 6, drop: 1, ranking: count }[style as string];
    if (drop) {
      const seconds = result.shots.slice(0, drop).reduce((sum, { frames }) => sum + frames, 0) / video.fps;
      assert.equal(result.music?.hasDrop, true);
      assert.ok(Math.abs(result.music!.start + seconds - 12) < 0.06, `${style}: the drop is at ${result.music!.start + seconds}`);
    }
    assert.equal(result.shots.at(-1)!.text, { switch: 'New York', ranking: "What's your number 1?", pick: 'Send your answers' }[style as string] ?? `Line ${count}`);
  }
});
